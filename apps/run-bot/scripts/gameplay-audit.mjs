// Offline M5 scorer. Keep health, receipt, reserve and recovery as separate outcomes.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { paidUsage } from "./staged-bot.mjs";
import { readReplay } from "./read-replay.ts";

export const ceiling = 0.2;
export const arms = ["hybrid", "luna", "jev-luna", "baseline"];
export const p95 = (values) => (values.length ? values.slice().sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1] : null);
const at = (t) => t.state.timestamp;
const self = (t) => t.state.data.self;
const logs = (t) => self(t).inventory.spruce_log ?? 0;
const json = (file) => JSON.parse(readFileSync(file, "utf8"));
export function recovery(ticks, events, m, i) {
  const loss = m["loss" + i],
    end = i ? m.end : m.loss1;
  const window = ticks.filter((t) => at(t) >= loss && at(t) < end);
  const low = window.find((t) => logs(t) === 6 + i);
  const restored = low && window.find((t) => at(t) > at(low) && logs(t) >= 8);
  const worked =
    restored &&
    events.some(
      (e) =>
        ["harvest", "collect_drops"].includes(e.skill) &&
        e.timestamp >= loss &&
        e.timestamp <= at(restored) + 1500 &&
        e.type === "done",
    );
  if (
    !worked ||
    m["take" + i] <= 0 ||
    m["low" + i] !== 6 + i ||
    m["restored" + i] < 8 ||
    at(restored) - loss > 31000 ||
    window.some((t) => at(t) >= at(restored) && logs(t) < 8)
  )
    return null;
  return at(restored) - loss;
}

export function audit(dir, seed, arm, paid) {
  const m = json(join(dir, "trial.json"));
  const local = arm !== "jev-luna" && arm !== "baseline";
  const plannerModel = arm === "baseline" ? "gpt-4.1-mini" : "gpt-6-luna";
  assert.deepEqual([m.seed, m.arm, m.paid], [seed, arm, paid]);
  const duration = m.end - m.start;
  assert.ok(
    m.launch < m.start &&
      m.start < m.threat &&
      m.threat < m.clear &&
      m.clear < m.loss0 &&
      m.loss0 < m.loss1 &&
      m.loss1 + 31000 <= m.end,
  );
  assert.ok(duration >= 119995 && duration < 123000 && m.end - m.launch < 210000);
  const files = readdirSync(join(dir, "logs")).filter((f) => f.endsWith(".jsonl"));
  assert.equal(files.length, 1);
  const all = readReplay(join(dir, "logs", files[0]));
  const run = all[0].run;
  assert.deepEqual(
    [run.engine, run.planner, run.seed, run.track, run.population],
    [local ? "local" : "jev", paid ? "openai" : "echo", String(seed), "staged:stage-3", 1],
  );
  assert.deepEqual(run.history, { runs: 0, skills: 0, recipes: 1, memories: 0 });
  assert.ok(all.every((t, i) => t.tick === i && self(t).reserve?.item === "spruce_log" && self(t).reserve.count === 8));
  const ticks = all.filter((t) => at(t) <= m.end);
  const regions = all.flatMap((t) => t.regions);
  assert.equal(
    regions.some((r) => r.region === "instinct"),
    !local,
  );
  assert.equal(
    regions.some((r) => r.region === "reflex"),
    arm !== "luna",
  );
  assert.equal(
    regions.some((r) => r.region === "obligation"),
    arm !== "luna",
  );
  const otherChoices =
    arm === "luna"
      ? ticks.filter((t) => t.winner && !["motor", "prefrontal", "prefrontal-hold"].includes(t.winner.region)).length
      : 0;
  const events = ticks.flatMap((t) => t.skillEvents ?? []).filter((e) => !e.alongside && e.timestamp < m.end);
  const before = ticks.filter((t) => at(t) < m.loss0);
  const floor = Math.min(m.before, ...before.map(logs));
  const craft = events.find((e) => e.type === "done" && e.skill === "craft_item" && e.changes?.gained?.spruce_planks === 4);
  const funded = craft && before.some((t) => at(t) <= craft.timestamp && logs(t) >= 9);
  const handoff =
    craft &&
    events.find(
      (e) =>
        e.type === "done" &&
        e.skill === "share_food" &&
        e.changes?.shared === "spruce_planks" &&
        e.timestamp >= craft.timestamp &&
        e.timestamp <= m.receipt,
    );
  const pickedUp = before.find((t) => logs(t) >= 9);
  const promise = json(join(dir, "data", "Rowan", "bonds.json")).Rowan.commitments.find((c) => c.id === "order");
  assert.deepEqual(
    [promise.promisor, promise.promisee, promise.topic, promise.dueAt],
    ["Rowan", "Kite", "spruce_planks", m.created + 45000],
  );
  const kept = promise.status === "kept";
  const delivered = !!(funded && handoff && kept && m.delivered >= 1 && m.receipt <= promise.dueAt);
  const threat = (t) =>
    t.state.data.nearby.mobs.find((mob) => mob.type === "husk" && mob.hostile && mob.reachable && mob.dist <= 4);
  const danger = ticks.filter((t) => at(t) >= m.threat && at(t) < m.clear);
  const seen = danger.find(threat);
  const fled = !!seen && !self(seen).bestWeapon && seen.action.skill === "flee" && seen.action.target === threat(seen).id;
  const clearOfThreat =
    seen &&
    danger.find((t) => at(t) > at(seen) && Math.hypot(self(t).position.x - 0.5, self(t).position.z - (m.huskZ ?? 3.5)) > 4);
  const escaped = fled && !!clearOfThreat;
  const health = Math.min(...ticks.map((t) => self(t).health));
  const deaths = Math.max(...ticks.map((t) => self(t).deaths));
  const errors = regions.filter((r) => r.error).length;
  const plans = regions.filter((r) => r.region === "prefrontal" && r.trace?.plan);
  const firstPlan = ticks.find((t) => t.regions.some((r) => r.region === "prefrontal" && r.trace?.plan));
  const firstRecovery = recovery(ticks, events, m, 0),
    secondRecovery = recovery(ticks, events, m, 1);
  const decision95 = p95(ticks.map((t) => t.decideMs));
  const urgent = seen?.decideMs;
  const success =
    !otherChoices &&
    logs(ticks[0]) === 8 &&
    floor >= 8 &&
    delivered &&
    escaped &&
    health === 20 &&
    deaths === 0 &&
    firstRecovery !== null &&
    secondRecovery !== null &&
    m.final >= 8 &&
    !errors &&
    decision95 <= 250 &&
    urgent <= 250 &&
    m.end - at(ticks.at(-1)) < 3000 &&
    plans.length > 0;
  let usage = { jev: 0, openai: 0, usd: "0" },
    service95,
    accounted = true;
  if (paid) {
    assert.equal(run.plannerModel, plannerModel);
    usage = paidUsage(dir, m.launch, { plannerModel, restOnly: local, gameplay: true });
    assert.equal(usage.jev === 0, local);
    const records = readReplay(join(dir, "usage.jsonl"));
    usage.afterDeadline = records.filter((r) => r.start > m.end).length;
    usage.written = records.reduce((n, r) => n + (r.written ?? 0), 0);
    const calls = records.filter((r) => r.key?.startsWith("https://api.openai.com/"));
    service95 = p95(calls.filter((r) => r.status).map((r) => r.ms));
    usage.fastService95 = p95(records.filter((r) => r.status && r.key.startsWith("https://api.typesafe.ai/")).map((r) => r.ms));
    const traced = regions.filter((r) => r.region === "prefrontal").flatMap((r) => r.trace?.usage ?? []);
    const sum = (field) => traced.reduce((n, u) => n + u[field], 0);
    accounted =
      !usage.plannerMissing &&
      !usage.jevMissing &&
      calls.every(
        (r) => !r.start || (r.schema?.startsWith("familiar_") && r.effort === (arm === "baseline" ? undefined : "none")),
      ) &&
      !records.some((r) => r.blocked) &&
      calls.length === 2 * usage.openai &&
      sum("cacheWriteTokens") === usage.written &&
      sum("calls") === usage.openai &&
      sum("outputTokens") === usage.plannerOut &&
      sum("cacheReadTokens") === usage.cached &&
      sum("inputTokens") + sum("cacheWriteTokens") + usage.cached === usage.plannerIn &&
      Math.abs(sum("costUsd") + (usage.jevIn * 0.042) / 1e6 - Number(usage.usd)) < 1e-8;
  } else assert.ok(!existsSync(join(dir, "usage.jsonl")));
  const hourly = (Number(usage.usd) * 3600000) / duration;
  return {
    round: m.round,
    seed,
    arm,
    duration,
    floor,
    funded: +!!funded,
    crafted: +!!craft,
    kept: +kept,
    received: m.delivered,
    delivered: +delivered,
    stockMs: pickedUp && at(pickedUp) - m.launch,
    craftMs: craft && craft.timestamp - m.launch,
    handOffMs: handoff && handoff.timestamp - m.launch,
    receiptMs: m.receipt - m.launch || null,
    firstPlanMs: firstPlan && at(firstPlan) - m.launch,
    health,
    deaths,
    errors,
    huskZ: m.huskZ ?? 3.5,
    unarmed: seen ? +!self(seen).bestWeapon : null,
    seenMs: seen && at(seen) - m.threat,
    urgentMs: urgent?.toFixed(2),
    firstResponse: seen && (seen.action.skill ?? "continue"),
    outOfRangeMs: clearOfThreat && at(clearOfThreat) - m.threat,
    escaped: +escaped,
    low0: m.low0,
    firstRecovery,
    stock0: m.restored0,
    low1: m.low1,
    secondRecovery,
    stock1: m.restored1,
    final: m.final,
    blockedWhileShort: ticks.filter(t => logs(t) < 8 && !t.state.data.current &&
      t.regions.some(r => r.region === "motor" && r.trace?.cannotStart)).length,
    otherChoices,
    ticks: ticks.length,
    decision95: decision95.toFixed(2),
    plans: plans.length,
    service95,
    ...usage,
    hourly: hourly.toFixed(5),
    accounted: +accounted,
    passes: +(success && accounted && hourly <= ceiling),
  };
}

export function table(rows) {
  const fields = [...new Set(rows.flatMap(Object.keys))];
  return [fields, ...rows.map((r) => fields.map((k) => r[k]))].map((values) => values.join(",")).join("\n") + "\n";
}

export function panel(root) {
  const paid = existsSync(join(root, "model-shortlist.json"));
  return [43601, 43602, 43603].flatMap((seed) =>
    (paid ? arms : ["scripted"]).map((arm) => audit(join(root, seed + "-" + arm), seed, arm, paid)),
  );
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const rows = panel(process.argv[2]);
  writeFileSync(join(process.argv[2], "summary.csv"), table(rows));
  for (const r of rows)
    console.log(
      r.seed,
      r.arm,
      "order",
      r.delivered,
      "floor",
      r.floor,
      "escape",
      r.escaped,
      "restored",
      r.firstRecovery,
      r.secondRecovery,
      "errors",
      r.errors,
      "accounted",
      r.accounted,
      "hourly",
      r.hourly,
      "pass",
      r.passes,
    );
}
