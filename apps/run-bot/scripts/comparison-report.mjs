// Offline verification and compact export. Never connects to model providers.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";
import { candidates, caps, compatible, loads, reflex, schedule } from "./comparison.ts";
import { configuration, folder, readPanel, thresholds } from "./model-comparison.mjs";
import { directory, inputOf, score, verify } from "./decision-set.ts";

const digest = data => createHash("sha256").update(data).digest("hex");
const sum = values => values.reduce((a, b) => a + b, 0);
const round = (n, places = 3) => +n.toFixed(places);
function percentile(values, p = 0.95) {
  return values.length ? round([...values].sort((a, b) => a - b)[Math.ceil(p * values.length) - 1], 5) : null;
}
const read = path => JSON.parse(readFileSync(path, "utf8"));
const groups = [0, ...loads];
const provider = arm => arm === "hybrid" ? "luna" : arm;

function collect(root) {
  const lock = read(join(root, "lock.json"));
  assert.deepEqual(lock.configuration, configuration(root));
  const attempts = Object.fromEntries(Object.keys(caps).map(key =>
    [key, readdirSync(join(root, "attempts", key)).length]));
  const runs = groups.map(width => {
    const dir = folder(root, width);
    return { width, snapshot: read(join(dir, "model-shortlist.json")),
      panels: Object.fromEntries(candidates.map(arm => [arm, readPanel(dir, arm)])) };
  });
  return { lock, attempts, runs };
}

function checkUsage(usage, model) {
  assert.equal(usage.model, model.version);
  const { inputTokens, cacheReadTokens = 0, cacheWriteTokens = 0, outputTokens } = usage;
  for (const n of [inputTokens, cacheReadTokens, cacheWriteTokens, outputTokens])
    assert.ok(Number.isInteger(n) && n >= 0);
  assert.ok(inputTokens + cacheReadTokens + cacheWriteTokens < 100000);
  const cost = model.input * (inputTokens + cacheReadTokens * 0.1 + cacheWriteTokens * 1.25)
    + model.output * outputTokens;
  assert.ok(Math.abs(cost / 1e6 - usage.costUsd) < 1e-9, "Price mismatch");
}

export function summarize(cases, width, arm, panel, snapshot) {
  const { rows, elapsedMs, systemMW } = panel;
  const inputs = cases.map(inputOf);
  const expected = schedule(inputs, width || 1).flat();
  const model = snapshot.models.find(m => m.key === provider(arm));
  const byId = new Map(cases.map((r, i) => [inputs[i].id, r]));
  const urgent = [], results = [];
  assert.equal(rows.length, expected.length);
  let invalid = 0;
  for (const [i, r] of rows.entries()) {
    const input = expected[i];
    assert.equal(r.id, input.id);
    assert.equal(r.lane, i % (width || 1));
    assert.equal(r.round, Math.floor(i / (width || 1)));
    assert.ok(r.ms >= r.queueMs && r.queueMs >= 0);
    const local = (arm === "hybrid" || arm === "rules") && reflex(input);
    if (arm === "rules" || local)
      assert.deepEqual({ skill: r.skill, target: r.target }, local || { skill: "idle", target: null });
    const paid = Object.hasOwn(caps, provider(arm)) && !local;
    assert.equal(Object.hasOwn(r, "status"), paid);
    if (r.usage) {
      assert.ok(paid);
      checkUsage(r.usage, model);
    }
    if (arm === "q4" || arm === "q9") {
      assert.ok(r.confidence >= 0 && r.confidence <= 1 && r.tokens > 0 && r.peak > 0 && r.rss > 0);
      assert.ok(r.serviceMs > 0 && r.serviceMs <= r.ms + 1);
    }
    if (!compatible(input, r)) invalid++;
    const row = byId.get(r.id);
    if (row.category === "danger" && row.view.mobs.some(m => m.hostile)) urgent.push(r.ms);
  }
  for (let lane = 0; lane < (width || 1); lane++)
    results.push(score(cases, rows.filter(row => row.lane === lane)));
  const counts = results.map(r => r.correct);
  const categories = Object.fromEntries(results[0].breakdown.map(({ category }, i) =>
    [category, sum(results.map(r => r.breakdown[i].correct))]));
  const wrongTargets = sum(results.flatMap(r => r.breakdown.map(b => b.wrongTarget)));
  const calls = rows.filter(r => "status" in r);
  const tokens = field => sum(rows.map(r => r.usage?.[field] ?? 0));
  const usd = tokens("costUsd");
  const urgentP95 = percentile(urgent);
  const p95 = percentile(rows.map(r => r.ms));
  const missed = sum(results.map(r => r.missed));
  const exact = sum(counts);
  const peak = field => Math.max(...rows.map(r => r[field] || 0));
  const meanMW = sum(systemMW) / systemMW.length;
  const quality = exact >= thresholds.correct * rows.length && invalid <= thresholds.invalid &&
    missed <= thresholds.urgentMisses && Object.values(categories).every(n =>
      n >= thresholds.category * rows.length / Object.keys(categories).length);
  return {
    split: width ? "comparison" : "dev", arm, width: width || 1, decisions: rows.length, exact, wrongTargets,
    worstLane: Math.min(...counts), bestLane: Math.max(...counts), invalid, ...categories,
    urgent: urgent.length, missed, urgentP95, p50: percentile(rows.map(r => r.ms), 0.5), p95,
    queueP95: percentile(rows.map(r => r.queueMs)), serviceP95: percentile(rows.map(r => r.serviceMs).filter(Boolean)),
    setupMs: round(panel.initMs), seconds: round(elapsedMs / 1000, 6), decisionsPerSec: round(rows.length * 1000 / elapsedMs),
    clientMiB: round(panel.clientPeakKiB / 1024), workerMiB: round(peak("rss") / 2 ** 20),
    mlxMiB: round(peak("peak") / 2 ** 20), systemWh: systemMW.length ? round(meanMW * elapsedMs / 3.6e9, 5) : null,
    loadSamples: systemMW.length, distinctLoads: new Set(systemMW).size,
    calls: calls.length, httpFailures: calls.filter(r => r.status !== 200).length,
    unpriced: calls.filter(r => !r.usage).length, localTokens: sum(rows.map(r => r.tokens || 0)),
    input: tokens("inputTokens"), read: tokens("cacheReadTokens"), write: tokens("cacheWriteTokens"),
    output: tokens("outputTokens"), usd: round(usd, 9),
    usdPer240: round(usd * thresholds.plannerPerHour / rows.length, 6),
    usdPerTickHour: round(usd * thresholds.fastPerHour / rows.length, 6),
    quality, fast: quality && p95 <= thresholds.fastP95Ms && urgentP95 <= thresholds.urgentP95Ms,
    plannerWithReflex: quality && p95 <= thresholds.plannerP95Ms && urgentP95 <= thresholds.urgentP95Ms,
  };
}

export function audit({ lock, attempts, runs }) {
  const config = lock.configuration;
  const { panels } = verify();
  assert.equal(digest(readFileSync(join(directory, "manifest.json"))), config.dataset);
  assert.deepEqual(config.thresholds, thresholds);
  assert.deepEqual(config.candidates, candidates);
  assert.deepEqual(config.loads, loads);
  assert.deepEqual(config.caps, caps);
  assert.deepEqual(runs.map(r => r.width), groups);
  const totals = [], locked = Date.parse(lock.lockedUTC);
  let end = 0;
  for (const { width, snapshot, panels: batch } of runs) {
    assert.deepEqual(snapshot.models, config.models);
    const checked = Date.parse(snapshot.checkedUTC);
    assert.ok(checked >= end && (!width || checked >= locked));
    assert.deepEqual(Object.keys(batch), [...candidates]);
    assert.ok(batch.q4.end <= batch.q9.started && batch.luna.end <= batch.hybrid.started);
    for (const arm of candidates) {
      const data = batch[arm];
      assert.ok(data.started >= checked && data.end >= data.started && Math.abs(data.end - data.started - data.elapsedMs) < 100);
      end = Math.max(end, data.end);
      const stats = summarize(panels.get(width ? "comparison" : "dev"), width, arm, data, snapshot);
      if (!width) {
        assert.ok(data.end <= locked);
        const hash = digest(data.rows.map(row => JSON.stringify(row) + "\n").join(""));
        assert.deepEqual(config.development[arm], { digest: hash, correct: stats.exact, missed: stats.missed });
      }
      totals.push(stats);
    }
  }
  for (const key of Object.keys(caps)) {
    assert.equal(attempts[key], sum(totals.filter(r => provider(r.arm) === key).map(r => r.calls)));
    assert.ok(attempts[key] <= caps[key]);
  }
  return totals;
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const [mode, root] = process.argv.slice(2);
  assert.ok(mode === "verify" || mode === "export");
  const prefix = join(import.meta.dirname, "../../../docs/model-comparison");
  const file = prefix + ".json.gz";
  const bundle = mode === "export" ? collect(root) : JSON.parse(gunzipSync(readFileSync(file)));
  const stats = audit(bundle);
  const csv = [Object.keys(stats[0]), ...stats.map(s => Object.values(s))].map(row => row.join(",") + "\n").join("");
  if (mode === "export") {
    writeFileSync(file, gzipSync(JSON.stringify(bundle), { level: 9 }), { flag: "wx" });
    writeFileSync(prefix + ".csv", csv, { flag: "wx" });
  } else assert.equal(readFileSync(prefix + ".csv", "utf8"), csv);
  console.log({ attempts: bundle.attempts, panels: stats.length, decisions: sum(stats.map(s => s.decisions)),
    comparisons: sum(stats.filter(s => s.split === "comparison").map(s => s.decisions)),
    unpriced: sum(stats.map(s => s.unpriced)), totalUSD: round(sum(stats.map(s => s.usd)), 9) });
}
