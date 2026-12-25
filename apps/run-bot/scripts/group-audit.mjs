// Audit all three pairs, including unsuccessful runs. Never read personal histories.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { readReplay } from "./read-replay.ts";
import { paidUsage } from "./staged-bot.mjs";

const root = process.argv[2];
const rows = [];
const json = p => JSON.parse(readFileSync(p, "utf8"));
const at = t => t.state.timestamp;
const self = t => t.state.data.self;
const trace = (t, region) => t.regions.find(r => r.region === region)?.trace;
const food = t => trace(t, "hypothalamus")?.needs?.food_stock?.level;
const mode = t => trace(t, "instinct")?.groupRate;
const lag = (t, start) => t ? at(t) - start : null;
function count(response, name) {
  const line = response.split("\n").find(l => l.endsWith("player " + name));
  assert.ok(line);
  return line.includes("No items") ? 0 : Number(line.match(/Found (\d+) matching/)[1]);
}

function audit(dir, name, m) {
  const d = join(dir, name);
  const files = readdirSync(join(d, "logs")).filter(f => f.endsWith(".jsonl"));
  assert.equal(files.length, 1);
  const all = readReplay(join(d, "logs", files[0]));
  const ticks = all.filter(t => at(t) >= m.launch && at(t) < m.end);
  const run = ticks[0].run;
  assert.deepEqual([run.seed, run.population, run.bot, run.engine, run.planner],
    [String(m.seed), 2, name, m.paid ? "jev" : "echo", m.paid ? "openai" : "echo"]);
  assert.ok(Object.values(run.history).every(n => n === 0));
  assert.ok(all.every((t,i) => t.tick === i && self(t).reserve.count === 8 && self(t).reserve.item === "spruce_log"));
  const events = all.flatMap(t => t.skillEvents ?? []).filter(e => !e.alongside);
  const between = (start, end) => ticks.filter(t => at(t) >= start && at(t) < end);
  const work = between(m.launch, m.arrival);
  const first = work.find(t => self(t).inventory.spruce_log >= 8);
  const harvest = events.find(e => e.type === "done" && e.skill === "harvest" && e.changes?.harvested === "spruce_log" && e.timestamp < m.arrival);
  const lost = between(m.loss, m.restore).find(t => food(t) === 1 && !self(t).inventory.bread);
  const relief = between(m.restore, m.fire).find(t => food(t) === 0 && self(t).inventory.bread > 0);
  const bonds = json(join(d, "data", name, "bonds.json"));
  const late = ticks.filter(t => trace(t, "instinct")?.brokenPromises === 1);
  const visible = between(m.arrival, m.launch + 21400)
    .find(t => t.state.data.nearby.players.some(p => p.name === "Helper" && p.dist <= 8));
  const escape = events.find(e => e.timestamp >= m.fire && e.type === "started" && e.skill === "escape_hazard");
  const safe = escape && between(escape.timestamp, m.clear).find(t => !self(t).onFire &&
    Math.hypot(self(t).position.x - 8, self(t).position.z) >= 1);
  const samples = ticks.filter(t => t.resources);
  const echoCalls = ticks.filter(t => trace(t,"instinct")?.engine).length;
  const distant = ticks.filter(t => mode(t) === 2);
  const idle = ticks.filter(t => mode(t) === 3);
  const before = time => mode(ticks.findLast(t => at(t) < time));
  const alarm = between(m.fire, m.clear).find(t => mode(t) === 1);
  // The visitor can receive voluntary gifts as well as the named delivery.
  const visitorBread = name === "Alder" ? count(m.receipt, "Helper") : null;
  return {
    seed: m.seed, paid: m.paid, paced: m.paced, name, ticks: ticks.length, workTicks: work.length,
    far: distant.length, idle: idle.length, activeSlow: distant.filter(t => t.state.data.current?.skill === "harvest").length,
    scans: ticks.at(-1).state.tick+1, cpuMs: samples.length > 1 ? Math.round(samples[1].resources.cpuMs - samples[0].resources.cpuMs) : null,
    start: self(ticks[0]).inventory.spruce_log, logs: count(m.work, name), harvested: +!!harvest, firstMs: lag(first, m.launch),
    stocked: +(food(ticks[0]) === 0), shortageMs: lag(lost, m.loss), reliefMs: lag(relief, m.restore),
    delivery: name === "Alder" ? +(bonds.Alder?.commitments?.some(c => c.id === "delivery" && c.status === "kept") &&
      visitorBread > 0 && events.some(e => e.skill === "share_food" && e.type === "done" && e.changes?.shared === "bread")) : null,
    visitMs: name === "Alder" ? lag(visible, m.arrival) : null,
    broken: name === "Birch" ? +(bonds.Traveller?.commitments?.some(c => c.id === "late" && c.status === "broken") && late.length === 1) : null,
    // expirePromises receives the decision timestamp, after the observation was encoded.
    overdueMs: late.length ? late[0].timestamp - m.due : null, observedDueMs: lag(late[0], m.due),
    escapeMs: escape ? escape.timestamp - m.fire : null, safeMs: lag(safe, m.fire),
    groupWakeMs: lag(alarm, m.fire), minHealth: Math.min(...ticks.map(t => self(t).health)),
    deaths: Math.max(...ticks.map(t => self(t).deaths)), errors: ticks.flatMap(t => t.regions).filter(r => r.error).length,
    endGapMs: m.end - at(ticks.at(-1)),
    beforeVisit: before(m.arrival), beforeLoss: before(m.loss), beforeRestore: before(m.restore), beforeFire: before(m.fire), visitorBread,
    ...(m.paid ? paidUsage(d, m.launch) : { echoCalls }),
  };
}

for (const seed of [42501, 42502, 42503]) for (const paced of [false, true]) {
  const dir = join(root, seed + (paced ? "-paced" : "-normal"));
  const m = json(join(dir,"meta.json"));
  assert.deepEqual([m.seed,m.paced], [seed,paced]);
  assert.ok(m.end - m.launch >= 36900 && m.end - m.launch < 90000 && m.final.includes("3 of a max"));
  for (const name of ["Alder", "Birch"]) rows.push(audit(dir, name, m));
}

const keys = Object.keys(rows[0]);
console.log(keys.join(","));
for (const row of rows) console.log(keys.map(key => row[key]).join(","));
const within = (ms, max) => ms != null && ms >= 0 && ms <= max;
for (const r of rows) {
  const label = [r.seed,r.paced,r.name].join(" ");
  assert.equal(r.paid, rows[0].paid);
  assert.ok(!r.errors && !r.deaths && r.minHealth > 0 && r.endGapMs <= 2000, label + " safety");
  assert.ok(r.start === 7 && r.logs >= 8 && r.harvested && r.firstMs != null, label + " work");
  assert.ok(r.stocked && within(r.shortageMs, 1500) && within(r.reliefMs, 1500), label + " needs");
  if (r.name === "Alder") assert.ok(r.delivery && within(r.visitMs,1500), label + " delivery");
  else {
    assert.ok(r.broken && within(r.overdueMs,1000), label + " expiry");
    assert.ok(within(r.escapeMs,1500) && r.safeMs != null, label + " escape");
  }
  if (r.paced) assert.ok(r.far + r.idle > 0 && within(r.groupWakeMs,1500), label + " group wake");
}
for (const seed of new Set(rows.map(r => r.seed))) {
  const total = paced => rows.filter(r => r.seed === seed && r.paced === paced).reduce((s, r) => s+r.ticks, 0);
  assert.ok(total(true) < total(false), "no tick reduction on " + seed);
}
