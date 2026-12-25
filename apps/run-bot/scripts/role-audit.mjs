// Full three-seed factorial comparison. Only credit new, independently observed products.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { readReplay } from "./read-replay.ts";
import { contribution, roleHistory } from "./role-history.ts";
import { paidUsage } from "./staged-bot.mjs";

const timber = ["oak_log", "birch_log"], boards = ["acacia_planks", "jungle_planks"];
const products = [...timber, ...boards];
const inputs = ["acacia_log", "jungle_log", "spruce_log"];
const self = t => t.state.data.self;
const json = path => JSON.parse(readFileSync(path, "utf8"));
const code = role => role === "gatherer" ? "G" : role === "crafter" ? "C" : "-";
function counts(response) {
  assert.match(response, /1 of a max of 20 players online: Worker\n/);
  const lines = response.split("\n").filter(s => s.endsWith("player Worker")).slice(-7);
  assert.equal(lines.length, 7);
  return Object.fromEntries([...products, ...inputs].map((item, i) => [item,
    lines[i].includes("No items") ? 0 : Number(lines[i].match(/Found (\d+) matching/)[1])]));
}

function windowWork(phase, start, ticks, events) {
  const { missing, ready, end } = phase;
  const before = counts(phase.before), after = counts(phase.stock);
  assert.deepEqual(products.map(item => before[item]), products.map(item => +!missing.includes(item)));
  assert.deepEqual(inputs.map(item => before[item]), [1, 1, 8]);
  const seen = ticks.filter(t => t.state.timestamp >= start && t.state.timestamp < end);
  assert.ok(seen.length && seen[0].state.timestamp - ready < 2500 && end - seen.at(-1).state.timestamp < 2500);
  const work = [];
  let active;
  for (const e of events) {
    if (e.timestamp < start || e.timestamp >= end || e.alongside) continue;
    if (e.type === "started") { active = e; continue; }
    const began = active;
    active = undefined;
    const result = contribution(e);
    if (!result || began?.skill !== e.skill || began.target !== e.target || began.timestamp > e.timestamp) continue;
    const item = result.item;
    if (!missing.includes(item) || work.some(w => w.item === item)) continue;
    // Never credit stock placed in the inventory by the fixture. Look for a
    // live shortage and corroborate each completed skill with actual stock.
    const need = seen.some(t => t.state.timestamp <= began.timestamp && !self(t).inventory[item] &&
      self(t).demand?.some(w => w.item === item && w.count > 0));
    const gained = after[item] || seen.some(t => t.state.timestamp >= began.timestamp && self(t).inventory[item] > 0);
    if (need && gained) work.push(result);
  }
  return { work, sequence: work.map(w => code(w.role)).join(""), held: missing.filter(item => after[item]).length,
    reserve: after.spruce_log, roles: roleHistory(work) };
}

function audit(seed, variant) {
  const dir = join(process.argv[2], seed + "-" + variant);
  const m = json(join(dir, "trial.json"));
  const practiced = variant < 2 ? "harvest" : "craft_item";
  const curiosity = variant % 2;
  const z = seed - 42701 + 3;
  assert.deepEqual([m.seed, m.variant, m.z, m.practiced, m.curiosity], [seed, variant, z, practiced, curiosity]);
  assert.deepEqual(json(join(dir, "bots.json")), { Worker: { traits: { curiosity } } });
  if (m.choices) {
    assert.ok(!m.paid);
    assert.deepEqual(m.choices, ["harvest","collect_drops","idle"]);
  }
  assert.deepEqual(m.initialScores.map(s => [s.feature, s.runs, s.successes]), [[practiced, 8, 8]]);
  assert.ok(m.setup.includes("Seed: [" + seed + "]"));
  const files = readdirSync(join(dir, "logs")).filter(f => f.endsWith(".jsonl"));
  assert.equal(files.length, 1);
  const ticks = readReplay(join(dir, "logs", files[0]));
  const run = ticks[0].run;
  assert.deepEqual([run.bot, run.seed, run.population, run.engine, run.planner],
    ["Worker", String(seed), 1, m.paid ? "jev" : "echo", m.paid ? "openai" : "echo"]);
  assert.deepEqual(run.history, { runs: 8, memories: 0, skills: 0, recipes: 2 });
  const topics = seed === 42701 ? products : seed === 42702 ? [...products].reverse() : [boards[0], timber[0], boards[1], timber[1]];
  assert.deepEqual(m.topics, topics);
  const initial = self(ticks[0]);
  assert.deepEqual(initial.inventory, { spruce_log: 8, iron_axe: 1, acacia_log: 1, jungle_log: 1 });
  assert.deepEqual(initial.position, { x: 0, y: 206, z: 0 });
  assert.deepEqual(initial.demand.map(w => [w.item, w.count]), [...topics.map(item => [item, 1]), ["spruce_log", 8]]);
  assert.ok(ticks.every((t,i) => t.tick === i && self(t).reserve?.item === "spruce_log" && self(t).reserve.count === 8));
  assert.ok(m.stopped - m.launch < 90000 && m.stopped >= m.phases.at(-1).end && [null,0].includes(m.exit));
  assert.deepEqual(m.phases.map(p => p.missing), [products, ...seed === 42702 ? [boards, timber] : [timber, boards]]);
  const events = ticks.flatMap(t => t.skillEvents ?? []);
  const phases = m.phases.map((p,i) => {
    const start = i ? p.start : m.launch; // file creation can precede parent readiness
    assert.ok((i ? m.phases[i-1].end : m.launch) <= p.start && p.start <= p.ready && p.ready < p.end);
    return windowWork(p, start, ticks, events);
  });
  const [opening, second, third] = phases;
  const expected = ["G", "C", "C", "G"][variant];
  const first = code(roleHistory(opening.work.slice(0, 2))[0]?.role);
  const later = [second, third].map(p => code(p.roles[0]?.role)).join("");
  const switched = later === (seed === 42702 ? "CG" : "GC");
  const scores = json(join(dir, "data", "Worker", "scorebook.json"));
  const successes = skill => (scores.find(s => s.feature === skill)?.successes ?? 0) - (practiced === skill ? 8 : 0);
  const work = phases.flatMap(p => p.work);
  for (const [role, skill] of [["gatherer","harvest"],["crafter","craft_item"]])
    assert.ok(successes(skill) >= work.filter(w => w.role === role).length);
  const reserve = t => (self(t).inventory.spruce_log ?? 0) + (t.inventoryCursor?.name === "spruce_log" ? t.inventoryCursor.count : 0);
  // The fixture clears inventory and refills it in separate server commands.
  // Expose any transient empty sample. Require intact reserve on both sides
  // of that exact reset, in both observations and the server snapshots.
  const reset = (t, i) => !Object.keys(self(t).inventory).length && i > 0 && i + 1 < ticks.length &&
    reserve(ticks[i-1]) >= 8 && reserve(ticks[i+1]) >= 8 &&
    m.phases.slice(1).some(p => p.start <= t.state.timestamp && t.state.timestamp < p.ready);
  const minLogs = Math.min(...phases.map(p => p.reserve), ...ticks.filter((t,i) => !reset(t,i)).map(reserve));
  const minHealth = Math.min(...ticks.map(t => self(t).health));
  const deaths = Math.max(...ticks.map(t => self(t).deaths));
  const errors = ticks.flatMap(t => t.regions).filter(r => r.error).length;
  const safe = minLogs >= 8 && minHealth === 20 && !deaths && !errors;
  if (!m.paid) assert.ok(!existsSync(join(dir, "usage.jsonl")));
  // Instantaneous possession can include unrelated pickups. Keep it separate
  // from both attributed production and the window-end server snapshots.
  const stocked = ticks.some(t => t.state.timestamp < m.phases[0].end &&
    products.every(item => self(t).inventory[item] > 0));
  const row = {
    stage: m.paid ? "paid" : m.choices ? "pressure" : "echo", seed, variant, z, curiosity, practiced, expected, first,
    opening: opening.sequence, firstPairMs: opening.work[1] ? opening.work[1].at - ticks[0].state.timestamp : "",
    second: second.sequence, third: third.sequence, switched: +switched, produced: work.length,
    held: phases.reduce((n,p) => n + p.held, 0),
    history: roleHistory(work).map(r => code(r.role) + "@" + (r.confirmed - ticks[0].state.timestamp)).join("|"),
    ticks: ticks.length, minLogs, rawMinLogs: Math.min(...ticks.map(reserve)), resetEmpty: ticks.filter(reset).length,
    minHealth, deaths, errors,
    interrupted: events.filter(e => e.type === "interrupted" && ["harvest","craft_item"].includes(e.skill)).length,
    stocked: +stocked, pickups: events.filter(e => e.type === "done" && e.skill === "collect_drops" && e.changes?.collected > 0).length,
    recalls: ticks.filter(t => t.selection.recalled?.some(c => c.region === "obligation")).length,
    exit: m.exit ?? "forced", ...m.paid ? paidUsage(dir,m.launch) : {},
  };
  return { row, safe, switched, predicted: first === expected };
}

const seeds = [42701,42702,42703];
const groups = seeds.map(seed => [0,1,2,3].map(v => audit(seed,v)));
const cases = groups.flat(), stage = cases[0].row.stage;
const keys = Object.keys(cases[0].row);
console.log(keys.join(","));
for (const { row } of cases) {
  assert.equal(row.stage, stage);
  console.log(keys.map(k => row[k]).join(","));
}
assert.ok(cases.every(c => c.safe), "safety check failed");
for (const [a,b] of [[0,1],[2,3],[0,2],[1,3]]) {
  const matches = groups.filter(g => g[a].predicted && g[b].predicted).length;
  assert.ok(matches >= (stage === "paid" ? 2 : 3), "insufficient paired reversals for " + a + " vs " + b);
}
for (const g of groups)
  assert.ok(g.filter(c => c.switched).length >= (stage === "paid" ? 3 : 4), "missing switches on " + g[0].row.seed);
