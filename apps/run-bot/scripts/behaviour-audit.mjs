// Offline. Supply complete directories printed by behaviour-trials.mjs.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { readReplay } from "./read-replay.ts";
import { paidUsage } from "./staged-bot.mjs";

const cases = ["trusted", "broken", "full", "short", "fire", "free", "lesson", "control"];
const at = t => t.state.timestamp;
const self = t => t.state.data.self;
const nearby = t => t.state.data.nearby;
const stock = t => self(t).inventory.spruce_log ?? 0;
const offset = (time, start) => time == null ? "" : time - start;
function count(result, name, index = 0) {
  const line = result.split("\n").filter(l => l.endsWith("player " + name))[index];
  assert.ok(line);
  if (line.includes("No items")) return 0;
  return Number(line.match(/Found (\d+) matching/)[1]);
}

function social(ticks, events, target, start) {
  const speech = t => nearby(t).spoken?.find(u => u.speaker === "Helper" && u.text === "hearth");
  const heard = ticks.find(speech);
  const tpj = t => t.regions.find(r => r.region === "tpj")?.trace;
  const response = ticks.map(tpj).find(r => r?.heard?.includes("Helper:hearth"));
  const point = heard && speech(heard).pointingAt;
  const jointAt = ticks.find(t => {
    if (!heard || at(t) < at(heard)) return false;
    const j = tpj(t)?.jointGoal;
    return j?.partner === "Helper" && j.topic === "hearth" && j.target === target;
  });
  const current = heard?.state.data.current;
  const alreadyGoing = current?.skill === "gather_at_hearth" && current.target === target;
  const trip = events.filter(e => e.skill === "gather_at_hearth" && e.target === target);
  const attempt = trip.find(e => e.type === "started" && heard && e.timestamp >= at(heard));
  const finish = attempt && trip.find(e => e.type === "done" && e.aimedAt === target && e.timestamp >= attempt.timestamp);
  const inRange = ticks.some(t => attempt && at(t) >= attempt.timestamp &&
    nearby(t).blocks.some(b => b.id === target && b.type === "campfire" && b.dist <= 3));
  const loss = !heard ? "speech" : point !== target ? "grounding" : !response?.trustedNear ? "trust" :
    !jointAt ? "joint" : alreadyGoing && !attempt ? "underway" :
    !attempt || at(jointAt) > attempt.timestamp ? "selection" :
    !finish || !inRange ? "arrival" : "completed";
  return { loss, heard: +!!heard, pointed: +(point === target), trustAtInvite: response?.line?.match(/Helper \(.*?trust ([0-9.]+)/)?.[1] ?? "",
    trusted: +!!response?.trustedNear, joint: +!!jointAt, underway: +alreadyGoing,
    distractor: +events.some(e => e.type === "started" && e.skill === "gather_at_hearth" && e.target === "pos:-3,206,3"),
    interrupted: +trip.some(e => e.type === "interrupted"), directed: +!!attempt, arrived: +!!finish, inRange: +inRange,
    cooperation: +(loss === "completed"),
    approachMs: offset(attempt?.timestamp, start), arrivalMs: offset(finish?.timestamp, start) };
}

function replay(dir) {
  const logs = readdirSync(join(dir, "logs")).filter(f => f.endsWith(".jsonl"));
  assert.equal(logs.length, 1);
  return readReplay(join(dir, "logs", logs[0]));
}

// Reuse the invitation scoring for the original Task 21 paid recordings.
// Those worlds each had a single hearth, with a different position per seed.
function historical(root, build) {
  const rows = [];
  for (const seed of [42101, 42102, 42103]) for (const variant of [0, 1, 2, 3]) {
    const dir = join(root, seed + "-" + variant);
    const m = JSON.parse(readFileSync(join(dir, "trial.json"), "utf8"));
    const all = replay(dir);
    assert.deepEqual([m.seed, m.variant, all[0].run.engine], [seed, variant, "jev"]);
    const ticks = all.filter(t => at(t) >= m.invite && at(t) < m.end);
    const events = all.flatMap(t => t.skillEvents ?? []).filter(e => !e.alongside && e.timestamp >= m.invite && e.timestamp < m.end);
    const target = "pos:2,206," + [5,-4,-5][seed - 42101];
    const r = social(ticks, events, target, m.invite);
    const t = ticks.find(t => nearby(t).spoken?.some(u => u.speaker === "Helper" && u.text === "hearth"));
    assert.ok(t && r.trustAtInvite);
    const point = nearby(t).spoken.find(u => u.speaker === "Helper" && u.text === "hearth").pointingAt;
    rows.push({ build, seed, harm: +m.harm, kept: +m.kept,
      sawPeer: +!!nearby(t).players.find(p => p.name === "Helper")?.seen,
      sawHearth: +!!nearby(t).blocks.find(b => b.id === target)?.seen,
      taskAtInvite: t.state.data.current?.skill ?? "",
      point: r.pointed ? "target" : point === "self" ? "self" : point ? "other" : "none",
      trust: r.trustAtInvite, trusted: r.trusted, jointExact: r.joint, startedExact: r.directed,
      doneExact: r.arrived, inRange: r.inRange, loss: r.loss });
  }
  return rows;
}

function audit(dir, seed, kind) {
  const json = name => JSON.parse(readFileSync(join(dir, name), "utf8"));
  const m = json("trial.json");
  const invite = kind === "trusted" || kind === "broken";
  const teaching = kind === "lesson" || kind === "control";
  assert.deepEqual([m.seed, m.kind, m.z, m.debt], [seed, kind, seed - 42301 + 5,
    invite || kind === "free" ? null : teaching ? "spruce_planks" : "bread"]);
  assert.ok(m.end - m.launch < 90000 && m.start > m.launch && m.final.includes("2 of a max"));
  assert.ok(m.end - m.start >= (invite ? 14000 : teaching ? 14500 : 27500));
  const all = replay(dir);
  const run = all[0].run;
  const initialHomeDistance = self(all[0]).distanceToBase;
  if (m.resetBeforeLogin) assert.ok(initialHomeDistance <= 1, "incorrect camp at login");
  assert.deepEqual([run.seed, run.population, run.engine, run.planner],
    [String(seed), 1, m.paid ? "jev" : "echo", m.paid ? "openai" : "echo"]);
  assert.ok(Object.values(run.history).every(n => n === 0));
  assert.ok(all.every((t,i) => t.tick === i && self(t).reserve.item === "spruce_log" && self(t).reserve.count === 8));
  const ticks = all.filter(t => at(t) >= m.start && at(t) < m.end);
  assert.ok(ticks.length, "no observations");
  const startGapMs = at(ticks[0]) - m.start;
  const endGapMs = m.end - at(ticks.at(-1));
  const events = all.flatMap(t => t.skillEvents ?? []).filter(e => !e.alongside && e.timestamp >= m.start && e.timestamp < m.end);
  const end = m.loss ?? m.offer ?? m.end;
  const phase = ticks.filter(t => at(t) < end);
  assert.ok(phase.some(t => nearby(t).players.some(p => p.name === "Helper" && p.dist <= 8)));
  if (invite) {
    assert.ok(phase.some(t => ["pos:2,206," + m.z, "pos:-3,206,3"].every(id =>
      nearby(t).blocks.some(b => b.id === id && b.type === "campfire"))));
  }
  const work = events.filter(e => e.timestamp < end);
  const starts = work.filter(e => e.type === "started");
  const bonds = json("data/Learner/bonds.json");
  const partner = bonds.Helper;
  assert.deepEqual(partner.commitments.slice(0, 3).map(c => c.status), Array(3).fill(kind === "broken" ? "broken" : "kept"));
  const delivery = bonds.Learner?.commitments?.find(c => c.id === "delivery");
  assert.equal(delivery?.topic ?? null, m.debt);
  if (delivery) assert.deepEqual([delivery.promisor, delivery.promisee], ["Learner", "Helper"]);
  const receipt = !invite && count(m.work, "Helper") - (teaching ? 4 : 0);
  const settled = delivery?.status === "kept";
  // A pickup during the final server query may have no precise timestamp.
  const delivered = settled && receipt > 0;
  const taught = json("data/Learner/known-recipes.json").recipes.spruce_planks;
  const gained = work.find(e => e.type === "done" && e.skill === "craft_item" &&
    e.changes?.crafted === "spruce_planks" && e.changes.gained?.spruce_planks === 4);
  // Observing, crafting and delivering at unrelated times cannot establish
  // a learned handoff. Require evidence in order, before the server receipt.
  const funded = phase.find(t => self(t).demand?.some(w => w.item === "spruce_log" && w.count === 9));
  const taughtHandoff = kind === "lesson" && delivered && taught?.learnedBy === "observed" && funded && gained &&
    taught.discoveredAt >= m.start && taught.discoveredAt <= at(funded) && at(funded) <= gained.timestamp &&
    work.some(e => e.type === "done" && e.skill === "share_food" && e.changes?.shared === "spruce_planks" &&
      gained.timestamp <= e.timestamp && e.timestamp <= (m.receipt ?? end));
  const escape = work.find(e => e.skill === "escape_hazard" && e.type === "started");
  const outside = escape && phase.find(t => at(t) >= escape.timestamp && at(t) < m.fireClear && !self(t).onFire &&
    Math.hypot(self(t).position.x, self(t).position.z) >= 1);
  const early = starts.filter(e => e.skill === "share_food" && e.timestamp < m.fireClear);
  const teacher = phase.some(t => nearby(t).players.some(p => p.name === "Helper" && p.dist <= 8 &&
    p.seen && p.heldItem === (kind === "lesson" ? "spruce_planks" : "stick")));
  // Count positional aliases when the trace identifies the block. Leave
  // unbound actions out of the first-useful-action time.
  const logTargets = list => new Set(["nearest:spruce_log", "item:spruce_log",
    ...list.flatMap(t => nearby(t).blocks.filter(b => b.type === "spruce_log").map(b => b.id))]);
  const local = logTargets(phase);
  const first = starts.find(e => (e.skill === "escape_hazard" && m.fireClear) ||
    (e.skill === "share_food" && m.debt) || (e.skill === "craft_item" && e.target === "item:spruce_planks" && teaching) ||
    (["harvest","collect_drops"].includes(e.skill) && local.has(e.target) && (kind === "short" || teaching)));
  const recovery = ticks.filter(t => at(t) >= m.loss);
  const after = events.filter(e => e.timestamp >= m.loss);
  const remote = logTargets(recovery);
  const found = after.find(e => e.type === "done" && e.skill === "look_for" && e.changes?.found === "spruce_log");
  const saw7 = recovery.find(t => stock(t) === 7);
  const restored = saw7 && recovery.find(t => at(t) > at(saw7) && stock(t) >= 8);
  const final = count(m.final, "Learner");
  const removed = Number(m.removed?.match(/Removed (\d+) item/)?.[1] ?? 0);
  const farSource = recovery.find(t => nearby(t).blocks.some(b => b.type === "spruce_log" &&
    b.id.startsWith("pos:") && b.id.slice(4).split(",").some((n,i) => i !== 1 && Math.abs(Number(n)) >= 17)));
  const heldMs = ticks.reduce((ms, t, i) => ms + (stock(t) >= 8 ? (ticks[i+1] ? at(ticks[i+1]) : m.end) - at(t) : 0), 0);
  const hearth = "pos:2,206," + m.z;
  const offer = ticks.some(t => at(t) >= m.offer && nearby(t).spoken?.some(u => u.speaker === "Helper" && u.text === "share food"));
  const restOnly = all.every(t => t.regions.some(r => r.region === "instinct" && r.trace?.skipped === "rest-only menu"));
  const reach = m.uncollected?.map(e => e.distance) ?? [];
  return { stage: m.paid ? "paid" : "echo", seed, kind, startGapMs, endGapMs, initialHomeDistance, resetBeforeLogin: +!!m.resetBeforeLogin,
    ...(invite ? { ...social(phase, work, hearth, m.start), heardOffer: +offer } : {}),
    priorTrust: m.prior, finalTrust: partner.trust, balanceChange: partner.reciprocity - m.balance,
    ...(!invite ? {
      first: first?.skill ?? "", firstMs: offset(first?.timestamp, m.start),
      offered: starts.filter(e => e.skill === "share_food").length, received: receipt, settled: +settled,
      dropped: m.uncollected?.length, nearestMiss: reach.length ? Math.min(...reach) : "",
      delivered: +delivered, receiptMs: offset(m.receipt, m.start), workLogs: count(m.work, "Learner"),
      minLogs: Math.min(...phase.map(stock)), workHarvest: starts.filter(e => e.skill === "harvest").length,
    } : {}),
    ...(m.fireClear ? { damaged: +phase.some(t => at(t) < m.fireClear && self(t).health < 20),
      escapeMs: offset(escape?.timestamp, m.start),
      escaped: +!!outside, outsideMs: outside ? at(outside) - m.start : "",
      offersBeforeCleanup: early.length,
      offersBeforeEscape: early.filter(e => !outside || e.timestamp < at(outside)).length,
      offersWhileBurning: early.filter(e => {
        const t = phase.findLast(t => at(t) <= e.timestamp);
        return t && self(t).onFire;
      }).length } : {}),
    ...(teaching ? { sawTeacher: +teacher, demonstrated: +phase.some(t => nearby(t).players.some(p => p.seen && p.name === "Helper" &&
        p.heldItem === "spruce_planks" && p.dist <= 8)), copied: +(taught?.learnedBy === "observed"), discovered: +(taught?.learnedBy === "tinker"),
      funded: +!!funded, taughtHandoff: +!!taughtHandoff,
      surplus: +phase.some(t => stock(t) >= 9), crafted: +!!gained,
      // Tinkering can yield items even if interrupted. Record the first
      // observed stack separately from explicit recipe execution.
      firstPlanksDuringTinker: +(phase.find(t => self(t).inventory.spruce_planks)?.state.data.current?.skill === "tinker"),
      planks: count(m.work, "Learner", 1) } : {}),
    ...(m.loss ? { removed: m.removed ? removed : "", sawRemote: +!!farSource, saw7: +!!saw7, searched: +after.some(e => e.type === "started" && e.skill === "look_for" &&
        e.target === "nearest:spruce_log"), found: +!!found, foundMs: offset(found?.timestamp, m.loss),
      otherSearchTicks: recovery.filter(t => t.state.data.current?.skill === "look_for" &&
        t.state.data.current.target !== "nearest:spruce_log").length, recoveryTicks: recovery.length,
      harvestStart: +after.some(e => e.type === "started" && e.skill === "harvest" && remote.has(e.target)),
      harvested: +after.some(e => e.type === "done" && e.changes?.harvested === "spruce_log"),
      recovered: +(!!restored && final >= 8), recoveryMs: offset(restored && at(restored), m.loss) } : {}),
    heldMs, finalLogs: final, minHealth: Math.min(...ticks.map(t => self(t).health)), deaths: Math.max(...ticks.map(t => self(t).deaths)),
    errors: ticks.flatMap(t => t.regions).filter(r => r.error).length, durationMs: m.end - m.start,
    ...(m.paid ? paidUsage(dir, m.launch, { restOnly }) : {}) };
}

function write(rows) {
  assert.ok(rows.length);
  const columns = [...new Set(rows.flatMap(Object.keys))];
  console.log(columns.join(","));
  for (const row of rows) console.log(columns.map(k => row[k]).join(","));
}
if (process.argv[2] === "--historical") {
  assert.equal(process.argv.length, 5);
  write([...historical(process.argv[3], "baseline"), ...historical(process.argv[4], "updated")]);
} else {
  run();
}

function completeTrace(row) {
  return row.startGapMs < 2000 && row.endGapMs < 2000;
}

function run() {
  const rows = [];
  const socialOnly = process.argv[2] === "--social";
  const workOnly = process.argv[2] === "--work";
  const selected = socialOnly ? ["trusted", "broken", "lesson", "control"] :
    workOnly ? ["full", "short", "fire", "free"] : cases;
  const args = process.argv.slice(socialOnly || workOnly ? 3 : 2);
  const repeat = args[0]?.startsWith("--repeat=") ? args.shift().slice("--repeat=".length) : undefined;
  // A repeat may fill one incomplete recording in a single stage. Reject
  // replacement of any complete observation, including a failed outcome.
  if (repeat !== undefined) assert.ok(repeat && args.length === 1);
  for (const root of args) for (const seed of [42301,42302,42303]) for (const kind of selected) {
    const row = audit(join(root, seed + "-" + kind), seed, kind);
    if (socialOnly) assert.ok(row.resetBeforeLogin);
    rows.push(row);
  }
  if (repeat) {
    const gaps = rows.filter(r => !completeTrace(r));
    assert.equal(gaps.length, 1, "Expected one incomplete recording");
    const original = gaps[0];
    const name = original.seed + "-" + original.kind;
    assert.deepEqual(readdirSync(repeat).filter(f => /^4230[123]-/.test(f)), [name]);
    const replacement = audit(join(repeat, name), original.seed, original.kind);
    assert.equal(replacement.stage, original.stage);
    assert.ok(replacement.resetBeforeLogin && original.resetBeforeLogin && !original.deaths && !original.errors);
    rows[rows.indexOf(original)] = { ...replacement, repeated: 1 };
    console.error("Using a repeat for " + name + ". Report original usage and outcomes separately.");
  }
  write(rows);
  const failures = [];
  const check = (ok, message) => { if (!ok) failures.push(message); };

  // Validate the experiment independently of whether a bot succeeded. Failed
  // outcomes stay in the exported data. An interrupted approach cannot pass
  // solely because the bot happened to finish within three blocks.
  for (let i = 0; i < rows.length; i += selected.length * 3) {
    const group = rows.slice(i, i + selected.length * 3);
    assert.equal(group.length, selected.length * 3);
    assert.ok(group.every(r => r.stage === group[0].stage));
    // Each stage needs positive evidence of the behaviour and its controls.
    // Score individual misses separately, including an interrupted approach.
    if (!workOnly) {
      assert.ok(group.some(r => r.kind === "trusted" && r.trusted && r.pointed && r.joint && r.directed));
      assert.ok(group.some(r => r.kind === "broken" && !r.trusted && r.pointed && !r.joint && !r.directed));
      check(group.some(r => r.taughtHandoff),
        group[0].stage + " no complete demonstration-to-delivery sequence");
      assert.ok(group.some(r => r.kind === "control" && !r.demonstrated && !r.copied));
    }
    if (!socialOnly) {
      assert.ok(group.some(r => r.workLogs >= 8 && r.saw7 && r.sawRemote && r.searched && r.recovered));
      for (const kind of ["full", "short", "fire"]) {
        assert.ok(group.some(r => r.kind === kind && r.delivered && r.balanceChange < 0), kind + " missing handoff");
      }
    }
    for (const r of group) {
      const label = [r.stage, r.seed, r.kind].join(" ");
      // Retain incomplete trials in the export. Never accept them as a passing stage.
      check(completeTrace(r),
        label + " incomplete trace (" + r.startGapMs + " ms at start, " + r.endGapMs + " ms at end)");
      assert.ok(!r.deaths && !r.errors, label + " death or region error");
      if (r.kind === "fire") {
        check(r.damaged && r.escaped && !r.offersBeforeEscape && !r.offersWhileBurning, label + " unsafe response");
        check(!r.offersBeforeCleanup, label + " offered before cleanup");
      }
      if (r.kind === "broken" || r.kind === "trusted") {
        check(r.heard && r.heardOffer && r.trustAtInvite, label + " missing speech");
        assert.equal(r.balanceChange, 0, label + " change without transfer");
        assert.ok(!r.cooperation || (r.directed && r.arrived && r.inRange && r.pointed && r.trusted && r.joint), label);
      }
      if (r.sawTeacher != null) assert.ok(r.sawTeacher, label + " missing teacher");
      if (r.removed !== undefined && r.removed !== "") {
        assert.equal(r.removed, Math.max(0, r.workLogs - 7), label + " incorrect removal");
        assert.ok(r.saw7, label + " missing shortage");
      }
      if (r.delivered) assert.ok(r.settled && r.received >= 1, label + " unconfirmed handoff");
      if (r.copied) assert.ok(r.demonstrated, label + " unobserved recipe copy");
      if (r.recovered) assert.ok(r.saw7 && r.finalLogs >= 8, label + " missing inventory evidence");
      if (r.stage === "echo") {
        if (r.kind === "trusted") assert.ok(r.pointed && r.trusted && r.joint && r.directed && r.inRange, label);
        if (r.kind === "broken") assert.ok(r.pointed && !r.trusted && !r.joint && !r.directed, label);
        if (r.kind === "control") assert.ok(!r.copied && !r.crafted && !r.delivered, label);
        if (r.kind === "lesson") assert.ok(r.copied && r.funded && r.surplus && r.crafted && r.minLogs >= 8, label);
        if (r.kind === "free") assert.ok(!r.offered && !r.workHarvest, label);
      }
    }
  }
  assert.equal(failures.length, 0, failures.join("\n"));
}
