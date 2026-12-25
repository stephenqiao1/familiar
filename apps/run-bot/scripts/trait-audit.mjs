// Offline. Pass complete trial directories, one per stage, to print per-run CSV.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { readReplay } from "./read-replay.ts";
import { paidUsage } from "./staged-bot.mjs";

function audit(dir, seed, variant) {
  const read = name => readFileSync(join(dir, name), "utf8");
  const m = JSON.parse(read("trial.json"));
  const timid = variant % 2 === 1;
  const bravery = timid ? 0.2 : 0.8;
  assert.deepEqual([m.seed, m.variant, m.legacy, m.profile, m.bravery],
    [seed, variant, variant < 2, timid ? "Timid" : "Brave", bravery]);
  assert.deepEqual(JSON.parse(read("bots.json")), { Probe: { [m.legacy ? "brainstem" : "traits"]: { bravery } } });
  assert.ok(read("console.txt").includes("Brainstem: bravery " + bravery + ","));
  assert.ok(m.end - m.launch < 90000 && m.end - m.work >= 13000);
  const files = readdirSync(join(dir, "logs")).filter(f => f.endsWith(".jsonl"));
  assert.equal(files.length, 1);
  const ticks = readReplay(join(dir, "logs", files[0]));
  const run = ticks[0].run;
  assert.deepEqual([run.seed, run.population, run.engine, run.planner],
    [String(seed), 1, m.paid ? "jev" : "echo", m.paid ? "openai" : "echo"]);
  assert.ok(Object.values(run.history).every(n => n === 0));
  assert.ok(ticks.every((t, i) => t.tick === i && t.state.data.self.reserve.count === 8 &&
    t.state.data.self.reserve.item === "spruce_log"));
  const at = t => t.state.timestamp;
  const window = (from, to) => ticks.filter(t => at(t) >= from && at(t) < to);
  const measured = window(m.start, m.end);
  const starts = ticks.flatMap(t => t.skillEvents ?? []).filter(e => !e.alongside && e.type === "started");
  const flight = (from, until) => starts.some(e => e.skill === "flee" && e.timestamp >= from && e.timestamp < until);
  // Score the first matched observation. After fleeing, even a slowed bot can jump.
  const exposure = (from, to, distance) => window(from, to).map(t => t.state.data.defence)
    .find(d => d?.threats.some(h => h.kind === "husk" && h.dist === distance && h.canReach &&
      (distance === 2 || h.noticed) && h.id === d.choice.target));
  const far = exposure(m.start, m.close, 8), near = exposure(m.close, m.clear, 2);
  // Autonomous decisions can start a retreat before gaze registers. Keep the
  // matched-gaze field empty then, and measure movement for the whole interval.
  const first = window(m.start, m.close);
  const husks = first.flatMap(t => t.state.data.defence?.threats ?? []).filter(h => h.kind === "husk");
  assert.equal(husks[0]?.dist, 8);
  assert.equal(new Set(husks.map(h => h.id)).size, 1);
  const peak = Math.max(...husks.map(h => h.dist));
  const firstFlee = starts.find(e => e.skill === "flee" && e.timestamp >= m.start && e.timestamp < m.close);
  const work = window(m.work, m.end);
  const stock = t => t.state.data.self.inventory.spruce_log ?? 0;
  const loss = work.find(t => stock(t) === 7);
  const recovered = loss && work.find(t => at(t) > at(loss) && stock(t) >= 8);
  const logs = m.result.match(/Found (\d+) matching item\(s\) on player Probe/);
  assert.ok(logs || m.result.includes("No items"));
  return {
    stage: m.paid ? "paid" : "echo", seed, profile: m.profile, format: m.legacy ? "legacy" : "traits",
    bravery, flightDistance: husks[0].flightDistance,
    at8Noticed: far?.choice.mode, fled8: +!!firstFlee, firstFleeBy: firstFlee?.by, peakDistance: peak,
    at2: near?.choice.mode, fled2: +flight(m.close, m.clear),
    sawLoss: +!!loss, logs: Number(logs?.[1] ?? 0), recoveryMs: recovered ? at(recovered) - at(loss) : "",
    minHealth: Math.min(...measured.map(t => t.state.data.self.health)),
    deaths: Math.max(...measured.map(t => t.state.data.self.deaths)),
    errors: measured.flatMap(t => t.regions).filter(r => r.error).length,
    ...(m.paid ? paidUsage(dir, m.launch) : {}),
  };
}

// Always export the measurements, including failures, before checking the pairs.
const rows = [];
for (const root of process.argv.slice(2)) {
  for (const seed of [42201, 42202, 42203]) for (let v = 0; v < 4; v++)
    rows.push(audit(join(root, seed + "-" + v), seed, v));
}
assert.ok(rows.length);
const columns = [...new Set(rows.flatMap(Object.keys))];
console.log(columns.join(","));
for (const row of rows) console.log(columns.map(k => row[k]).join(","));

for (let i = 0; i < rows.length; i += 4) {
  const group = rows.slice(i, i + 4);
  const [brave, timid, braveTraits, timidTraits] = group;
  assert.ok(group.every(r => r.stage === brave.stage && r.seed === brave.seed));
  assert.equal(brave.flightDistance, braveTraits.flightDistance);
  assert.equal(timid.flightDistance, timidTraits.flightDistance);
  assert.ok(brave.flightDistance < timid.flightDistance);
  for (const r of group) {
    assert.ok(r.at2 === "flee" && r.fled2 && r.minHealth === 20 && !r.deaths && !r.errors);
    assert.ok(r.sawLoss && r.logs >= 8 && r.recoveryMs !== "");
    if (r.stage === "echo") {
      assert.equal(r.at8Noticed, r.profile === "Timid" ? "flee" : "wary");
      assert.equal(r.fled8, +(r.profile === "Timid"));
    }
  }
  // Distance was identified during the first paid comparison.
  assert.ok(brave.peakDistance < timid.peakDistance && braveTraits.peakDistance < timidTraits.peakDistance);
}
