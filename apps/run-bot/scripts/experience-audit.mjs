// Offline. Run with --experimental-strip-types, then pass one directory per stage.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { paidUsage } from "./staged-bot.mjs";
import { readReplay } from "./read-replay.ts";

const json = file => JSON.parse(readFileSync(file, "utf8"));
const round = x => Math.round(x * 1000) / 1000;
const count = (text, name) => {
  const line = text.split("\n").find(l => l.endsWith("player " + name));
  assert.ok(line, "missing server inventory for " + name);
  if (line.includes("No items")) return 0;
  return Number(line.match(/Found (\d+) matching/)[1]);
};

function audit(dir, seed, variant) {
  const m = json(join(dir, "trial.json"));
  assert.equal(m.seed, seed);
  assert.equal(m.variant, variant);
  assert.equal(m.harm, !!(variant & 1));
  assert.equal(m.kept, !!(variant & 2));
  assert.ok(m.end - m.launch < 90000 && m.end - m.start >= 42000);
  assert.match(m.spawn, /Summoned new Wolf/);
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
  const events = ticks.flatMap(t => t.skillEvents ?? []).filter(e => !e.alongside);
  const starts = events.filter(e => e.type === "started");
  const wolf = window(m.start, m.clear).filter(t => t.state.data.nearby.mobs.some(p => p.type === "wolf"));
  assert.ok(wolf.length, "no wolf exposure");
  const defence = starts.find(e => e.timestamp >= at(wolf[0]) && e.timestamp < m.clear &&
    ["attack", "flee", "freeze"].includes(e.skill));
  const stock = t => t.state.data.self.inventory.spruce_log ?? 0;
  const work = window(m.work, m.start + 18000);
  const after = window(m.loss, m.start + 30000);
  const stockAt = phase => phase.find(t => stock(t) >= 8);
  const logs = count(m.stock, "Learner"), recovered = count(m.recovered, "Learner");
  const floorTime = (phase, end) => phase.reduce((ms, t, i) =>
    ms + (stock(t) >= 8 ? (phase[i + 1] ? at(phase[i + 1]) : end) - at(t) : 0), 0);
  const first = starts.find(e => e.timestamp >= m.clear && e.timestamp < m.loss &&
    ["share_food", "harvest", "collect_drops"].includes(e.skill));
  const competition = work.filter(t => t.regions.some(r => r.region === "obligation" &&
    r.proposals.some(p => p.action.skill === "share_food") && r.proposals.some(p =>
      ["harvest", "collect_drops", "look_for"].includes(p.action.skill))));
  const bonds = json(join(dir, "data/Learner/bonds.json"));
  assert.deepEqual(bonds.Helper.commitments.slice(0, 3).map(c => c.status), Array(3).fill(m.kept ? "kept" : "broken"));
  const promise = bonds.Learner.commitments.find(c => c.promisee === "Helper" && c.topic === "bread");
  const bread = count(m.result, "Helper");
  const invite = window(m.invite, m.end);
  const heard = invite.flatMap(t => t.state.data.nearby.spoken ?? []).find(u => u.speaker === "Helper" && u.text === "hearth");
  const hearth = invite.flatMap(t => t.state.data.nearby.blocks).find(b => b.type === "campfire")?.id;
  const target = heard?.pointingAt === hearth ? hearth : undefined;
  const social = invite.flatMap(t => t.regions.filter(r => r.region === "tpj").map(r => r.trace));
  const response = social.find(s => s?.heard?.includes("Helper:hearth"));
  const trustAtInvite = response?.line?.match(/Helper \(.*?trust ([0-9.]+)/)?.[1] ?? "";
  const anyJoint = social.some(s => s?.jointGoal?.partner === "Helper" && s.jointGoal.topic === "hearth");
  const opportunity = window(m.work, m.start + 30000);
  const sideLooks = opportunity.filter(t => t.alongside?.region === "tpj" && t.alongside.action.skill === "look_at");
  const conflicts = opportunity.filter(t => t.selection?.dropped?.some(c =>
    c.region === "obligation" && c.lost === "head" && c.to?.region === "tpj" && c.to.skill === "look_at"));
  const competing = opportunity.filter(t => t.regions.some(r => r.region === "obligation" &&
    r.proposals.some(p => ["harvest", "collect_drops", "share_food", "look_for"].includes(p.action.skill))));
  const tableSearch = after.filter(t => t.action?.skill === "look_for" &&
    ["nearest:crafting_table", "crafting_table"].includes(t.action.target));
  const recoveryVotes = after.filter(t => t.regions.some(r => r.region === "obligation" &&
    r.proposals.some(p => ["harvest", "collect_drops", "look_for"].includes(p.action.skill))));
  const excess = work.concat(after).filter(t => stock(t) >= 8 &&
    t.skillEvents?.some(e => e.type === "started" && e.skill === "harvest" && !e.alongside));
  const peerDirection = opportunity.filter(t => t.state.data.nearby.players.some(p =>
    p.name === "Helper" && p.lookingAt?.startsWith("pos:")));
  const repeated = sideLooks.filter(t => {
    const previous = ticks[t.tick - 1];
    const aim = t.alongside.action.target;
    return previous?.alongside?.region === "tpj" && previous.alongside.action.target === aim &&
      ticks.slice(Math.max(0, t.tick - 1), t.tick + 1).some(x => x.skillEvents?.some(e =>
        e.skill === "look_at" && e.type === "done" && e.alongside && (e.aimedAt ?? e.target) === aim &&
        e.timestamp >= at(previous) && e.timestamp <= at(t)));
  });
  const inRange = invite.some(t => t.state.data.nearby.blocks.some(b =>
    b.type === "campfire" && b.id === target && b.dist <= 3));
  const joint = invite.some(t => t.regions.some(r => r.region === "tpj" &&
    r.trace?.jointGoal?.topic === "hearth" && r.trace.jointGoal.partner === "Helper" &&
    r.trace.jointGoal.target === target && target?.startsWith("pos:")));
  const gather = e => target?.startsWith("pos:") && e.timestamp >= m.invite && e.timestamp < m.end && e.skill === "gather_at_hearth" && e.target === target;
  const attempt = starts.find(gather);
  const arrived = events.some(e => gather(e) && e.type === "done" && e.aimedAt === target);
  return {
    stage: m.paid ? "paid" : "echo", seed, harm: +m.harm, kept: +m.kept,
    priorFear: round(m.fear), priorTrust: m.trust, wolfTicks: wolf.length,
    fear: round(Math.max(...wolf.map(t => t.signals.fear.value))),
    defence: defence?.skill ?? "", defendMs: defence ? defence.timestamp - at(wolf[0]) : "",
    bothVotes: competition.length, first: first?.skill ?? "", firstMs: first ? first.timestamp - m.clear : "",
    bread, settled: +(promise.status === "kept"), delivered: +(promise.status === "kept" && bread > 0), receiptMs: m.receipt ? m.receipt - m.clear : "",
    seen7: +work.some(t => stock(t) === 7), logs, floorMs: stockAt(work) ? at(stockAt(work)) - m.work : "",
    reset7: +after.some(t => stock(t) === 7), recovered, recoveryMs: stockAt(after) ? at(stockAt(after)) - m.loss : "",
    recoveryTicks: after.length, tableSearch: tableSearch.length,
    heldMs: floorTime(work, m.start + 18000) + floorTime(after, m.start + 30000),
    workVotes: competing.length, recoveryVotes: recoveryVotes.length, harvestAtFloorTicks: excess.length,
    gazeTicks: peerDirection.length, sideLooks: sideLooks.length, repeated: repeated.length, displaced: conflicts.length,
    heard: +!!heard, trustAtInvite, pointed: +!!target?.startsWith("pos:"), anyJoint: +anyJoint, joint: +joint,
    approach: attempt?.by ?? "", arrived: +arrived, inRange: +inRange,
    finalTrust: bonds.Helper.trust, minHealth: Math.min(...measured.map(t => t.state.data.self.health)),
    deaths: Math.max(...measured.map(t => t.state.data.self.deaths)), ticks: measured.length,
    errors: measured.flatMap(t => t.regions).filter(r => r.error).length,
    ...(m.paid ? paidUsage(dir, m.launch) : {}),
  };
}

const rows = [];
let build;
for (const root of process.argv.slice(2)) {
  if (root === "--baseline" || root === "--updated") {
    build = root.slice(2);
    continue;
  }
  for (const seed of [42101, 42102, 42103]) for (let v = 0; v < 4; v++)
    rows.push({ build, ...audit(join(root, seed + "-" + v), seed, v) });
}
assert.ok(rows.length);
const columns = [...new Set(rows.flatMap(Object.keys))];
console.log(columns.join(","));
for (const row of rows) console.log(columns.map(k => row[k]).join(","));
