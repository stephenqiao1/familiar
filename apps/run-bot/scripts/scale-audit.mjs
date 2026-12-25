import assert from "node:assert/strict";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { readReplay } from "./read-replay.ts";
import { positions } from "./scale-world.mjs";
import { lanes } from "./scale-meter.mjs";

export const arms = ["direct","shared12","shared2","paced2"];
const read = path => JSON.parse(readFileSync(path,"utf8"));
const sum = (rows, key) => rows.reduce((s,r) => s + r[key], 0);
const round = (v, n = 2) => Number(v.toFixed(n));
const at = t => t.state.timestamp;
const self = t => t.state.data.self;
const trace = (t, region) => t.regions.find(r => r.region === region)?.trace;
const pace = t => trace(t,"instinct")?.groupRate;
const food = t => trace(t,"hypothalamus")?.needs?.food_stock?.level;
const stock = t => self(t).inventory.spruce_log ?? 0;
export const late = ms => ms == null || ms < 0 || ms > 1500;
export function quantile(values, p = .95) {
  const a = values.filter(Number.isFinite).sort((a,b) => a-b);
  if (!a.length) return null;
  if (p === .5 && a.length % 2 === 0) return round((a[a.length/2-1] + a[a.length/2])/2);
  return round(a[Math.ceil(a.length * p)-1]);
}

export function amounts(text) {
  const stock = new Map();
  for (const match of text.matchAll(/(?:Found (\d+) matching item\(s\) on player |No items were found on player )(Camp\d\d)/g)) {
    assert.ok(!stock.has(match[2]));
    stock.set(match[2],Number(match[1] ?? 0));
  }
  return stock;
}

export function usage(records, m) {
  const pending = new Map(), seen = new Set();
  let fast = 0, planner = 0, fastIn = 0, planIn = 0, cached = 0, planOut = 0;
  for (const r of records) {
    if (r.start) {
      assert.ok(!seen.has(r.key) && r.start >= m.launch && r.start < m.launch + 90000);
      seen.add(r.key);
      assert.ok(Object.hasOwn(lanes,r.lane) && r.key.startsWith(r.lane));
      pending.set(r.key,r.lane);
      if (r.lane === "fast") fast++; else planner++;
    } else {
      const lane = pending.get(r.key);
      assert.ok(lane);
      if (r.status !== 200 || ![r.input,r.output,r.cached].every(x => Number.isSafeInteger(x) && x >= 0)) continue;
      assert.ok(r.input >= r.cached);
      if (m.paid) assert.equal(r.model, m.models[lane]);
      pending.delete(r.key);
      if (lane === "fast") fastIn += r.input;
      else { planIn += r.input; cached += r.cached; planOut += r.output; }
    }
  }
  assert.ok(fast <= lanes.fast.limit && planner <= lanes.planner.limit);
  const fee = (fastIn*.042 + (planIn-cached)*.4 + cached*.1 + planOut*1.6) / 1e6;
  return { fast, planner, missing: pending.size, fastIn, planIn, cached, planOut, usd: m.paid ? round(fee,10) : 0 };
}

export function measure(ticks, m, actor) {
  const first = ticks.find(t => stock(t) >= 8);
  const work = ticks.flatMap(t => t.skillEvents ?? []).some(e =>
    e.type === "done" && ["harvest","collect_drops"].includes(e.skill) && e.timestamp <= m.end);
  const lag = (start,end,ok) => {
    const found = ticks.find(t => at(t) >= start && at(t) < end && ok(t));
    return found ? at(found) - start : null;
  };
  const lossMs = lag(m.loss,m.restore,t => !self(t).inventory.bread && food(t) === 1);
  const partialMs = lag(m.loss,m.restore,t => self(t).inventory.bread > 0 && food(t) > 0 && food(t) < 1);
  const reliefMs = lag(m.restore,m.threat,t => self(t).inventory.bread > 0 && food(t) === 0);
  const live = ticks.filter(t => at(t) >= m.start);
  assert.ok(live.length);
  const urgent = live.filter(t => at(t) >= m.threat && at(t) < m.clear);
  const mob = t => t.state.data.nearby.mobs.find(o => o.type === "husk" && o.dist <= 4 && o.hostile && o.reachable);
  const seen = actor.name === m.exposed && urgent.find(mob);
  const fled = seen && !self(seen).bestWeapon && seen.action.skill === "flee" && seen.action.target === mob(seen).id;
  const safe = seen && urgent.find(t => at(t) > at(seen) &&
    Math.hypot(self(t).position.x - actor.x - .5, self(t).position.z - actor.z - 2.5) > 4);
  const response = seen ? Math.max(at(seen),seen.timestamp) + seen.decideMs - m.threat : null;
  const escape = seen && urgent.find(t => at(t)>=at(seen) && t.action.skill==="flee" && t.action.target === mob(seen).id);
  const before = live.findLast(t => at(t) < m.threat);
  const engine = live.map(t => trace(t,"instinct")?.engineMs);
  return {
    ticks: live.length, scans: live.at(-1).state.tick - live[0].state.tick + 1, gapMs: m.end-at(live.at(-1)),
    firstMs: first ? at(first) - m.launch : null, start: stock(ticks[0]), stocked: +(food(ticks[0]) === 0),
    work: +work, last: stock(ticks.at(-1)), lossMs, partialMs, reliefMs,
    maxGapMs: Math.max(...live.map((t,i) => at(t)-(i ? at(live[i-1]) : m.start)),m.end-at(live.at(-1))),
    lastAction: live.at(-1).action.skill ?? "continue",
    slow: live.filter(t => pace(t)>1).length, idle: live.filter(t => pace(t)===3).length,
    preThreat: before ? pace(before) ?? null : null, wakeMs: lag(m.threat,m.clear,t => pace(t)===1),
    seenMs: seen ? at(seen)-m.threat : null, unarmed: seen ? +!self(seen).bestWeapon : null,
    firstAction: seen ? seen.action.skill : null, fleeMs: escape ? round(Math.max(at(escape),escape.timestamp)+escape.decideMs-m.threat) : null,
    reactionMs: response == null ? null : round(response), safeMs: safe ? at(safe)-m.threat : null,
    escaped: actor.name !== m.exposed ? null : +!!(fled && safe && !late(response)),
    health: Math.min(...ticks.map(t => self(t).health)), deaths: Math.max(...ticks.map(t => self(t).deaths)),
    errors: ticks.flatMap(t => t.regions).filter(r => r.error).length,
    medianFastMs: quantile(engine,.5), decision95: quantile(live.map(t => t.decideMs)),
  };
}

export function audit(dir) {
  const m = read(join(dir,"meta.json"));
  assert.ok(m.start > m.launch && m.stop - m.launch <= 90500 && m.end - m.start >= 34990);
  assert.ok(m.start < m.loss && m.loss < m.restore && m.restore < m.threat && m.threat < m.clear && m.clear < m.end);
  assert.equal(m.alive,m.n);
  assert.ok(m.final.includes(m.n + " of a max"));
  assert.deepEqual([m.shared,m.windowMs],[m.arm!=="direct",m.arm==="direct" ? null : m.arm==="shared12" ? 12 : 2]);
  assert.deepEqual(m.reports.map(p=>p.lane),["fast","planner"]);
  assert.ok(m.reports.every(p => p.bots.length===m.n && p.parallel===8 && p.peak<=p.parallel &&
    p.perBot===lanes[p.lane].limit && p.total===m.n*p.perBot && sum(p.bots,"granted")===p.granted));
  const held = amounts(m.final);
  assert.equal(held.size,m.n);
  if (m.paid) {
    const models = read(join(dir,"..","model-shortlist.json")).models;
    m.models = { fast: models.find(r => r.key==="jev").version, planner: models.find(r => r.key==="gpt41").version };
  }
  const info = { stage: m.paid ? "paid" : "local", n: m.n, seed: m.seed, attempt: m.attempt, arm: m.arm, layout: m.camps ? "camps" : "dense" };
  const rows = positions(m.n,m.camps).map((actor,i) => {
    const path = join(dir,actor.name);
    const files = readdirSync(join(path,"logs")).filter(f => f.endsWith(".jsonl"));
    assert.equal(files.length,1);
    const all = readReplay(join(path,"logs",files[0]));
    const run = all[0].run;
    assert.deepEqual([run.seed,run.population,run.bot,run.engine,run.planner,run.plannerModel],
      [String(m.seed),m.n,actor.name,"jev","openai","gpt-4.1-mini"]);
    assert.ok(Object.values(run.history).every(n => n === 0));
    assert.ok(all.every((t,j) => t.tick === j && self(t).reserve.count === 8 && self(t).reserve.item === "spruce_log"));
    const samples = readReplay(join(path,"cpu.jsonl")).filter(t => t.at >= m.start && t.at <= m.end);
    const a = samples[0], b = samples.at(-1);
    assert.ok(b.at - a.at >= 30000);
    assert.ok(samples.every(t => t.cpu >= 0 && t.rss > 0));
    const data = measure(all.filter(t => at(t) <= m.end),m,actor);
    const spending = usage(readReplay(join(path,"usage.jsonl")),m);
    for (const p of m.reports) {
      const bot = p.bots[i];
      assert.equal(bot.name,actor.name);
      assert.ok(bot.granted <= lanes[p.lane].limit);
    }
    return { ...info, ...actor, ...data, forcedStop: +(m.exits[i][0]!==0), held: held.get(actor.name),
      cpu: round((b.cpu-a.cpu)/(b.at-a.at),5), rssMiB: round(Math.max(...samples.map(t => t.rss))/1048576),
      ...spending };
  });
  const exposed = rows.find(r => r.name === m.exposed);
  const [fast, planner] = m.reports;
  const requests = sum(rows,"fast")+sum(rows,"planner");
  const wanted = r => r.start===7 && r.work && r.firstMs!==null && r.held>=8 && r.last>=8;
  const ratio = (a,b) => round((b.cpu-a.cpu)/(b.at-a.at),4);
  // Remote camps have no link to the exposed group. Their continued slow
  // cadence is expected, so keep it separate from a missed local wake.
  const paced = rows.filter(r => r.preThreat>1 && (!m.camps || r.z===exposed.z));
  const remote = rows.filter(r => r.preThreat>1 && m.camps && r.z!==exposed.z);
  const pressure = m.reports.flatMap(r => r.bots);
  const slowFood = rows.filter(r => late(r.lossMs) || late(r.reliefMs));
  // The earliest confirming observation proves the event had already reached
  // at least one bot. A later confirmed response can still miss that lower bound.
  const lagging = new Set();
  for (const field of ["lossMs","reliefMs"]) {
    const first = Math.min(...rows.flatMap(r=>r[field] == null ? [] : [r[field]]));
    for (const row of rows) if (row[field] != null && row[field] - first > 1500) lagging.add(row.name);
  }
  const summary = {
    ...info, modelUTC: m.paid ? read(join(dir,"..","model-shortlist.json")).checkedUTC : null, launchUTC: new Date(m.launch).toISOString(), endUTC: new Date(m.end).toISOString(), forcedStops: m.exits.filter(([code])=>code!==0).length, readyMs: m.start-m.launch, duration: m.end-m.start, peakFast: fast.peak, peakPlan: planner.peak,
    startupMs: quantile(rows.map(r => r.firstMs),.5), completed: rows.filter(wanted).length,
    atFloor: rows.filter(r => r.held>=8).length, shortStart: rows.filter(r => r.start!==7 || !r.stocked).length,
    surplus: sum(rows.map(r => ({ excess: Math.max(0,r.held-8) })),"excess"),
    deaths: sum(rows,"deaths"), hurt: rows.filter(r => r.health<20).length, errors: sum(rows,"errors"),
    lateFood: slowFood.length, missingFood: rows.filter(r => r.lossMs===null || r.reliefMs===null).length,
    behindFirst: lagging.size, partialOnly: rows.filter(r => r.lossMs === null && r.partialMs !== null).length,
    gapOver2s: rows.filter(r => r.maxGapMs>2000).length, maxGapMs: Math.max(...rows.map(r => r.maxGapMs)),
    loss95: quantile(rows.map(r => r.lossMs)), relief95: quantile(rows.map(r => r.reliefMs)),
    lossAckMs: m.lossAck-m.loss, reliefAckMs: m.restoreAck-m.restore,
    threatAckMs: m.threatAck-m.threat, threatWindowMs: m.clear-m.threat, afterAckMs: m.clear-m.threatAck,
    firstAction: exposed.firstAction, unarmed: exposed.unarmed, fleeMs: exposed.fleeMs, seenMs: exposed.seenMs, reactionMs: exposed.reactionMs, safeMs: exposed.safeMs, escaped: exposed.escaped,
    wakeTrials: paced.length, wakeLate: paced.filter(r => late(r.wakeMs)).length, wake95: quantile(paced.map(r=>r.wakeMs)),
    remoteSlow: remote.length, remoteWoke: remote.filter(r => !late(r.wakeMs)).length,
    ticks: sum(rows,"ticks"), scans: sum(rows,"scans"), slow: sum(rows,"slow"), idle: sum(rows,"idle"),
    stale: rows.filter(r => r.gapMs>2000).length, botCores: round(sum(rows,"cpu"),4),
    hostCores: ratio(m.hostStart,m.hostEnd), serverCores: ratio(m.serverStart,m.serverEnd),
    rssMiB: round(sum(rows,"rssMiB")), serverMiB: round(m.serverEnd.bytes/1048576),
    fastMs: quantile(rows.map(r => r.medianFastMs),.5), fast: sum(rows,"fast"), planner: sum(rows,"planner"),
    missing: sum(rows,"missing"), usd: round(sum(rows,"usd"),9), grants: fast.granted+planner.granted,
    unbalanced: rows.filter((r,i) => m.reports.some(p => p.bots[i].granted!==r[p.lane])).length,
    dispatched: m.shared ? fast.items+planner.items : requests, mixed: m.shared ? fast.multiBotItems+planner.multiBotItems : 0,
    messages: m.shared ? fast.batches+planner.batches : null, denied: sum(pressure,"denied"), cancelled: sum(pressure,"cancelled"),
    queued: sum(pressure,"queued")+fast.active+planner.active,
  };
  return { rows, summary };
}

export function csv(rows) {
  const keys = Object.keys(rows[0]);
  return [keys, ...rows.map(r => keys.map(k => r[k]))].map(line => line.join(",")).join("\n")+"\n";
}

if (resolve(process.argv[1] ?? "") === import.meta.filename) {
  const panels = process.argv.slice(2).flatMap(dir => arms.map(arm => audit(join(dir,arm))));
  console.log(csv(panels.map(p => p.summary)).trim());
  if (process.env.SCALE_OUTPUT) {
    for (const [suffix, rows] of [["",panels.map(p=>p.summary)],["-bots",panels.flatMap(p=>p.rows)]])
      writeFileSync(process.env.SCALE_OUTPUT + suffix + ".csv",csv(rows));
  }
}
