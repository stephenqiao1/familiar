// Offline audit. Every lesson and control must have a complete study and restart.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual as equal } from "node:util";
import { readReplay } from "./read-replay.ts";
import { paidUsage } from "./staged-bot.mjs";

const product = "spruce_planks", input = "spruce_log";
const self = t => t.state.data.self;
const peers = t => t.state.data.nearby.players;
const at = t => t.state.timestamp;
const logs = t => self(t).inventory[input] ?? 0;
function cursorLogs(t) {
  const stack = t.inventoryCursor;
  if (stack?.name !== input) return 0;
  assert.ok(Number.isInteger(stack.count) && stack.count > 0 && stack.count <= 64);
  return stack.count;
}
const funded = t => self(t).demand?.some(w => w.item === input && w.count === 9);
const players = response => response.match(/players online: (.+)/)[1].split(", ").sort();
function count(response, name) {
  const line = response.split("\n").find(l => l.endsWith("player " + name));
  assert.ok(line);
  return line.includes("No items") ? 0 : Number(line.match(/Found (\d+) matching/)[1]);
}

function readPhase(dir, session, m) {
  const files = readdirSync(join(dir, "logs")).filter(f => f.endsWith(".jsonl"));
  assert.equal(files.length, 1);
  const all = readReplay(join(dir, "logs", files[0]));
  const run = all[0].run;
  assert.deepEqual([run.bot, run.seed, run.population, run.engine, run.planner],
    ["Learner", String(m.seed), 1, m.paid ? "jev" : "echo", m.paid ? "openai" : "echo"]);
  assert.ok(all.every((t,i) => t.tick === i && self(t).reserve?.item === input && self(t).reserve.count === 8));
  assert.ok(session.launch <= session.start && session.start < session.end && session.end <= session.stopped &&
    session.stopped - session.launch < 90000);
  const ticks = all.filter(t => at(t) >= session.launch && at(t) < session.end);
  assert.ok(ticks.length && at(ticks[0]) - session.start < 2000 && session.end - at(ticks.at(-1)) < 2000);
  assert.ok(self(ticks[0]).distanceToBase <= 1 && logs(ticks[0]) === 8 && !self(ticks[0]).inventory[product]);
  const restOnly = all.every(t => t.regions.some(r => r.region === "instinct" && r.trace?.skipped === "rest-only menu"));
  if (!m.paid) assert.ok(!existsSync(join(dir, "usage.jsonl")));
  const events = all.flatMap(t => t.skillEvents ?? []).filter(e => !e.alongside &&
    e.timestamp >= session.launch && e.timestamp < session.end);
  return { ticks, history: run.history,
    events: events.filter(e => e.type === "done"),
    // One experiment can discover several recipes before another skill takes over.
    discoveries: events.filter(e => e.skill === "tinker" && (e.type === "done" || e.type === "interrupted") &&
      e.changes?.discovered?.length),
    startOf: done => done && events.findLast(e => e.type === "started" && e.skill === done.skill &&
      e.target === done.target && e.timestamp <= done.timestamp),
    usage: m.paid ? paidUsage(dir, session.launch, { restOnly }) : null };
}

function audit(dir, seed, kind) {
  const json = path => JSON.parse(readFileSync(join(dir, path), "utf8"));
  const m = json("trial.json");
  const lesson = kind === "lesson";
  const label = seed + " " + kind;
  assert.equal(m.seed, seed);
  assert.equal(m.kind, kind);
  assert.ok(m.setup.includes("Seed: [" + seed + "]") && m.reset.includes("The time is 1\n"));
  const a = readPhase(join(dir, "study"), m.study, m);
  const b = readPhase(join(dir, "recall"), m.recall, m);
  assert.deepEqual(players(m.study.present), ["Inventor", "Learner"]);
  assert.deepEqual(players(m.alone), ["Learner"]);
  for (const roster of [m.recall.present, m.final]) assert.deepEqual(players(roster), ["Customer", "Learner"]);
  assert.deepEqual(m.peers, ["Learner"]);
  assert.ok(!existsSync(join(dir, "recall/data/Inventor")) && !existsSync(join(dir, "recall/data/Customer")));
  assert.ok(m.study.pid > 0 && m.recall.pid > 0 && m.study.pid !== m.recall.pid && m.display <= m.study.launch &&
    m.study.start < m.departed && m.departed + 2900 <= m.study.end &&
    m.study.stopped < m.order && m.order <= m.recall.launch && m.recall.end - m.recall.start >= 20000);
  assert.ok(Object.values(a.history).every(v => v === 0));
  assert.ok(a.ticks.some(t => at(t) >= m.departed) && a.ticks.every(t => !funded(t) && !self(t).inventory[product] &&
    (at(t) < m.departed || !peers(t).some(p => p.name === "Inventor"))));
  assert.ok(b.ticks.every(t => !peers(t).some(p => p.name === "Inventor")));
  const source = json("study/data/Inventor/known-recipes.json").recipes[product];
  assert.ok(m.probe.status === "done" && m.probe.changes.discovered.includes(product) &&
    source.output === product && source.learnedBy === "tinker" && source.discoveredAt <= m.display && source.makes === 4 &&
    source.size === 2 && equal(source.grid, [input,null,null,null]) && equal(source.ingredients, { [input]: 1 }));
  assert.ok(m.batch.status === "done" && m.batch.changes.crafted === product && m.batch.changes.gained[product] === 4);
  const displays = item => a.ticks.find(t => at(t) < m.departed && peers(t).some(p =>
    p.name === "Inventor" && p.seen && p.dist <= 8 && p.heldItem === item));
  const shown = displays(lesson ? product : "flint");
  const before = m.beforeDeparture?.recipes[product];
  const last = json("recall/data/Learner/known-recipes.json").recipes[product];
  const copied = before?.learnedBy === "observed" && shown && at(shown) <= before.discoveredAt &&
    before.discoveredAt < m.departed && equal(before, { ...source, learnedBy: "observed", discoveredAt: before.discoveredAt });
  assert.deepEqual(m.reloaded, m.saved);
  const retained = copied && equal(m.saved.recipes, { [product]: before }) && b.history.recipes === 1 && equal(last, before);
  const discovered = b.discoveries.find(e => e.changes.discovered.includes(product));
  const experiment = b.startOf(discovered);
  const firstProduct = b.ticks.find(t => self(t).inventory[product] > 0);
  const independent = last?.learnedBy === "tinker" && !!experiment && !!firstProduct &&
    experiment.timestamp <= last.discoveredAt && last.discoveredAt <= discovered.timestamp &&
    experiment.timestamp <= at(firstProduct) && at(firstProduct) <= discovered.timestamp &&
    equal(last, { ...source, discoveredAt: last.discoveredAt });
  const clean = !displays(product) && !before && !Object.keys(m.saved.recipes).length &&
    b.history.recipes === 0 && ((!last && !discovered && !firstProduct) || independent);

  const customer = b.ticks.flatMap(peers).find(p => p.name === "Customer" && p.dist <= 8);
  const need = b.ticks.find(t => funded(t) && self(t).demand.some(w => w.item === product && w.count === 1));
  const harvest = b.events.find(e => e.skill === "harvest" && e.changes?.harvested === input);
  const supply = b.ticks.find(t => logs(t) >= 9);
  // A craft may resolve its target from the book. Require both the actual
  // output and an inventory observation of the batch before the handoff.
  const craft = b.events.find(e => e.skill === "craft_item" &&
    e.changes?.crafted === product && e.changes.gained?.[product] === 4);
  const offers = b.events.filter(e => e.skill === "share_food" && e.aimedAt === customer?.id &&
    e.changes?.shared === product && e.changes.awaitingReceipt);
  const gift = offers.find(e => e.timestamp <= m.receipt);
  const bond = json("recall/data/Learner/bonds.json").Learner?.commitments?.find(c => c.id === "new-order");
  assert.deepEqual([bond?.topic, bond?.promisor, bond?.promisee, bond?.createdAt], [product, "Learner", "Customer", m.order]);
  assert.ok(customer && count(m.empty, "Customer") === 0);
  const received = count(m.final, "Customer");
  const delivered = bond.status === "kept" && received > 0 && !!gift && m.receipt < m.recall.end;
  // The inventory packet can arrive while craft_item is still cleaning up.
  // Both the confirmed craft and the visible batch must precede the next offer.
  const craftStart = b.startOf(craft), offerStart = b.startOf(gift);
  const batch = craftStart && offerStart && b.ticks.find(t => craftStart.timestamp <= at(t) && at(t) <= offerStart.timestamp &&
    self(t).inventory[product] === 4);
  const applied = retained && !discovered && need && harvest && supply && batch && delivered &&
    m.order <= at(need) && at(need) <= harvest.timestamp && harvest.timestamp <= craftStart.timestamp &&
    at(need) <= at(supply) && at(supply) <= craftStart.timestamp && craft.timestamp <= offerStart.timestamp;
  const ticks = [...a.ticks, ...b.ticks];
  const row = {
    stage: m.paid ? "paid" : "echo", seed, kind, z: m.z, studyTicks: a.ticks.length, recallTicks: b.ticks.length,
    sawDisplay: +!!shown, copied: +!!copied, retained: +!!retained, independent: +independent,
    discoveryEnd: discovered?.type ?? "",
    funded: +!!need, harvested: +!!harvest, surplus: +!!supply, crafted: +!!craft,
    offers: offers.length, pickupAttempts: m.pickups?.length ?? "", received, delivered: +delivered,
    batchSeen: +!!batch, batchVsCraftEndMs: batch ? at(batch) - craft.timestamp : "",
    retainedUse: +!!applied, minPocketLogs: Math.min(...ticks.map(logs)),
    logCursorTicks: ticks.filter(t => cursorLogs(t) > 0).length,
    minLogs: Math.min(...ticks.map(t => logs(t) + cursorLogs(t))), finalLogs: count(m.final, "Learner"),
    craftAfterDepartureMs: craft ? craft.timestamp - m.departed : "", receiptAfterOrderMs: m.receipt ? m.receipt - m.order : "",
    minHealth: Math.min(...ticks.map(t => self(t).health)), deaths: Math.max(...ticks.map(t => self(t).deaths)),
    errors: ticks.flatMap(t => t.regions).filter(r => r.error).length,
    studyExit: m.study.exit ?? "forced", recallExit: m.recall.exit ?? "forced",
  };
  for (const [phase, session] of [["study",a],["recall",b]]) {
    for (const [key,value] of Object.entries(session.usage ?? {})) row[phase + "_" + key] = value;
  }
  const pass = shown && !row.deaths && !row.errors && row.minHealth === 20 && row.minLogs >= 8 && row.finalLogs >= 8 &&
    (lesson ? applied : clean && ((!craft && !received) || (m.paid && independent)));
  row.pass = +!!pass;
  return { label, row, pass };
}

const cases = [];
for (const seed of [42601,42602,42603]) {
  const pair = ["lesson","control"].map(kind => audit(join(process.argv[2], seed + "-" + kind), seed, kind));
  assert.equal(pair[0].row.z, pair[1].row.z);
  cases.push(...pair);
}
const keys = Object.keys(cases[0].row);
console.log(keys.join(","));
for (const { row } of cases) {
  assert.equal(row.stage, cases[0].row.stage);
  console.log(keys.map(k => row[k]).join(","));
}
assert.deepEqual(cases.filter(c => !c.pass).map(c => c.label), [], "failed retention checks");
