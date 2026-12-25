// M5. The lock is created from complete live panels. The only billable command
// consumes the final split once. Verification never makes a model call.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { arms, ceiling, p95, panel, table } from "./gameplay-audit.mjs";
import { directory, inputOf, score, verify } from "./decision-set.ts";
import { compatible, reflex, role } from "./comparison.ts";
import { client } from "./comparison-hosted.mjs";
import { thresholds } from "./model-comparison.mjs";
import { prepareComparison } from "./model-shortlist.ts";

const docs = resolve(import.meta.dirname, "../../../docs");
const lockFile = join(docs, "gameplay-lock.json");
const ledger = join(docs, "gameplay-final.jsonl");
const report = join(docs, "gameplay.csv");
const hash = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");
const json = (file) => JSON.parse(readFileSync(file, "utf8"));
const sum = (rows, f) => rows.reduce((n, r) => n + Number(f(r)), 0);
const round = (n) => Number(n.toFixed(9));
const code = [
  "comparison.ts",
  "comparison-hosted.mjs",
  "decision-set.ts",
  "gameplay-final.mjs",
  "gameplay-audit.mjs",
  "gameplay-trials.mjs",
  "staged-bot.mjs",
  "experience-meter.mjs",
  "staged-world.mjs",
  "model-comparison.mjs",
  "../src/brain.ts",
  "../src/loop-mode.ts",
  "../src/create-engine.ts",
  "../../../scripts/live.mjs",
  "../../../packages/minecraft-brain/src/decision-view.ts",
  "../../../packages/minecraft-brain/src/work.ts",
  "../../../packages/minecraft-brain/src/reflexes.ts",
  "../../../packages/engine-openai/src/openai-planner.ts",
  "../../../packages/engine-openai/dist/openai-planner.js",
];
function configuration() {
  return {
    dataset: hash(join(directory, "manifest.json")),
    trials: hash(report),
    code: Object.fromEntries(code.map((file) => [file, hash(join(import.meta.dirname, file))])),
    candidate: "hybrid",
    actions: "local",
    planning: "gpt-6-luna",
    recovery: "gpt-6-luna",
    social: "gpt-6-luna",
    fallback: "Continue valid local work and reflexes during planner backoff. No automatic provider switch.",
    effort: "none",
    role,
    ceiling,
    thresholds,
    observations: 70,
    maxAttempts: 70,
  };
}

export function select(local, paid) {
  const check = (rows, arm) => {
    const group = rows.filter((r) => r.arm === arm);
    assert.deepEqual(group.map((r) => r.seed).sort(), [43601, 43602, 43603]);
    return {
      arm,
      passed: sum(group, (r) => r.passes),
      hourly: round((sum(group, (r) => r.usd) * 3600000) / sum(group, (r) => r.duration)),
    };
  };
  assert.equal(local.length, 3);
  assert.equal(check(local, "scripted").passed, 3);
  assert.equal(paid.length, 12);
  assert.ok(
    paid.every((r) => r.accounted === 1),
    "Confirm usage for every control",
  );
  assert.ok(
    [...local, ...paid].every((r) => r.unarmed === 1 && !r.otherChoices),
    "Check exposure and control isolation",
  );
  const ranking = arms.map((arm) => check(paid, arm)).sort((a, b) => a.hourly - b.hourly);
  assert.equal(ranking.find((r) => r.passed === 3 && r.hourly <= ceiling)?.arm, "hybrid", "No verified hybrid selection");
  return ranking;
}

function lock(roots) {
  assert.ok(!existsSync(lockFile) && !existsSync(ledger));
  const rounds = roots.map(panel);
  const [local, paid] = rounds.slice(-2);
  assert.ok([...local, ...paid].every((r) => r.round === paid[0].round && r.huskZ === 2.5));
  const ranking = select(local, paid);
  const live = json(join(roots.at(-1), "model-shortlist.json"));
  const model = live.models.find((m) => m.key === "luna");
  assert.equal(model.version, "gpt-6-luna");
  for (const row of paid) {
    const expected = live.models.find((m) => m.key === (row.arm === "baseline" ? "gpt41" : "luna"));
    assert.equal(row.plannerModel, expected.version);
    if (row.jev) assert.equal(row.jevModel, live.models.find((m) => m.key === "jev").version);
  }
  writeFileSync(report, table(rounds.flat()), { flag: "wx" });
  const settings = configuration();
  assert.equal(settings.dataset, "3168ed989aeb0d0cabe92cba34d712ec7baa0b7d046b97d1d4ffa7dae8b799f9");
  const result = { lockedUTC: new Date().toISOString(), settings, ranking, checkedUTC: live.checkedUTC, model };
  writeFileSync(lockFile, JSON.stringify(result, null, 2) + "\n", { flag: "wx" });
  console.log(result.lockedUTC, ranking);
}

// A fresh client for each remote decision. Pass only the request projection,
// without IDs, categories, histories or answer keys. A timeout remains a miss.
export async function evaluate(cases, file, send) {
  assert.ok(cases.length > 0 && cases.length <= 70);
  writeFileSync(file, "", { flag: "wx" });
  for (const [index, c] of cases.entries()) {
    const { id, ...input } = inputOf(c);
    const start = performance.now();
    const local = reflex(input);
    let reserved = false;
    const action =
      local ??
      (await client(
        "luna",
        () => {
          assert.ok(!reserved);
          reserved = true;
        },
        send,
      )(input));
    assert.equal(reserved, !local);
    const ms = performance.now() - start;
    appendFileSync(file, JSON.stringify({ id, ...action, ms }) + "\n");
    if ((index + 1) % 10 === 0) console.log(index + 1, "decisions recorded");
  }
}

export function grade(cases, rows, model) {
  const urgent = [];
  let incompatible = 0;
  assert.equal(cases.length, rows.length);
  for (const [i, c] of cases.entries()) {
    const r = rows[i],
      input = inputOf(c),
      local = reflex(input);
    assert.equal(input.id, r.id);
    assert.ok(Number.isFinite(r.ms) && r.ms >= 0);
    if (local) {
      assert.deepEqual({ skill: r.skill, target: r.target }, local);
      assert.ok(!("status" in r) && !("usage" in r));
    } else {
      assert.ok(Number.isInteger(r.status));
      if (r.usage) {
        const u = r.usage;
        assert.equal(u.model, model.version);
        assert.equal(u.calls, 1);
        for (const n of [u.inputTokens, u.outputTokens, u.cacheReadTokens, u.cacheWriteTokens])
          assert.ok(Number.isSafeInteger(n) && n >= 0);
        const cost =
          (u.inputTokens + u.cacheReadTokens * 0.1 + u.cacheWriteTokens * 1.25) * model.input + u.outputTokens * model.output;
        assert.ok(Math.abs(cost / 1e6 - u.costUsd) < 1e-9);
      }
    }
    if (!compatible(input, r)) incompatible++;
    if (c.category === "danger" && c.view.mobs.some((m) => m.hostile)) urgent.push(r.ms);
  }
  const result = score(cases, rows);
  const remote = rows.filter((r) => "status" in r);
  const failures = remote.filter((r) => r.status !== 200 || !r.usage).length;
  const ms = p95(rows.map((r) => r.ms)),
    urgentMs = p95(urgent);
  const passed =
    !failures &&
    result.correct >= rows.length * thresholds.correct &&
    result.breakdown.every((b) => b.correct >= b.cases * thresholds.category) &&
    incompatible <= thresholds.invalid &&
    result.missed <= thresholds.urgentMisses &&
    urgentMs !== null &&
    urgentMs <= thresholds.urgentP95Ms &&
    ms <= thresholds.plannerP95Ms;
  return {
    ...result,
    incompatible,
    remote: remote.length,
    failures,
    usd: round(sum(remote, (r) => r.usage?.costUsd ?? 0)),
    p95: round(ms),
    urgentP95: round(urgentMs),
    passed,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const [mode, ...args] = process.argv.slice(2);
  if (mode === "lock") lock(args);
  else {
    assert.ok(mode === "verify" || mode === "--paid");
    assert.equal(args.length, 0);
    const locked = json(lockFile);
    assert.deepEqual(locked.settings, configuration(), "Configuration changed after lock");
    if (mode === "--paid") {
      assert.ok(!existsSync(ledger), "This version has already been used");
      process.loadEnvFile();
      assert.ok(process.env.OPENAI_API_KEY);
      delete process.env.FAMILIAR_LLM_INPUT_PER_MTOK;
      delete process.env.FAMILIAR_LLM_OUTPUT_PER_MTOK;
      const current = await prepareComparison(["luna"]);
      assert.deepEqual(current.models, [locked.model]);
    }
    const cases = verify().panels.get("final");
    assert.equal(cases.length, locked.settings.observations);
    if (mode === "--paid") await evaluate(cases, ledger);
    const rows = readFileSync(ledger, "utf8").trim().split("\n").map(JSON.parse);
    const result = grade(cases, rows, locked.model);
    console.log(JSON.stringify(result, null, 2));
    assert.ok(result.passed, "Final thresholds missed. Do not repeat this split.");
  }
}
