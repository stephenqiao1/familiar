// Offline. node apps/run-bot/scripts/region-audit.ts <trial directory> > results.csv
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { SkillEvent, TickLog } from "@familiar/contracts";
import { DEFENCE_SKILL, minecraftDataOf } from "@familiar/minecraft-brain";
import { areaOf } from "@familiar/neocortex";
import { readReplay } from "./read-replay.ts";

type Trial = {
  seed: number; size: number; off: string; order: number; names: string[]; active: string[];
  startSetup: string; pulse: string; clear: string; result: string;
  start: number; alarm: number; safe: number; end: number;
};
type RecordedTick = TickLog & { run?: {
  seed: string; population: number; track: string; bot: string; engine: string; planner: string;
  revision: string; dirty: boolean; history: Record<string, number>;
} };

const defences = new Set<string>(Object.values(DEFENCE_SKILL));

// An immediate startle can precede the fight, flight or freeze response.
// Measure starts, not votes. A blank latency means the action never began.
export function reactions(events: SkillEvent[], first: number, gone: number) {
  const starts = events.filter(e => e.type === "started" && !e.alongside && e.timestamp >= first && e.timestamp < gone);
  const latency = (e?: SkillEvent) => e ? e.timestamp - first : "";
  return {
    braceMs: latency(starts.find(e => e.skill === "brace")),
    defenceMs: latency(starts.find(e => defences.has(e.skill))),
  };
}

const roster = (dir: string, name: string) => {
  const consoleLog = readFileSync(join(dir, name + ".txt"), "utf8");
  const match = consoleLog.match(/^Regions: (.+)\. Engine: echo\. Planner: echo\.$/m);
  assert.ok(match, "Missing Echo roster for " + name);
  return match[1]!.split(", ");
};

// A background area's hold and update belong to one switch. Check the actual
// logged runs as well as the command and the roster printed by the launcher.
export function verifyOmission(full: string[], off: string, active: string[], loaded: string[], ticks: Pick<TickLog, "regions">[]) {
  const expected = full.filter(name => areaOf(name) !== off);
  if (off !== "full") assert.ok(expected.length < full.length, "Omission is not a mechanism");
  assert.deepEqual(active, off === "full" ? [] : [...new Set(expected.map(areaOf))]);
  assert.deepEqual(loaded, expected);
  const seen = new Set<string>();
  for (const tick of ticks) for (const r of tick.regions) {
    assert.ok(!r.error, r.region + " " + r.error);
    assert.ok(expected.includes(r.region), "Unexpected activity in " + r.region);
    if (r.trace?.skipped !== "unchanged inputs") seen.add(r.region);
  }
  assert.deepEqual(seen, new Set(expected));
}

function measure(dir: string, trial: Trial, name: string, full: string[]) {
  const file = readdirSync(join(dir, "logs")).filter(f => f.startsWith(name.toLowerCase() + "-") && f.endsWith(".jsonl"));
  assert.equal(file.length, 1);
  const ticks = readReplay<RecordedTick>(join(dir, "logs", file[0]!));
  const run = ticks[0]?.run;
  const { seed, size, off, start, end } = trial;
  assert.ok(run && run.bot === name && run.seed === String(seed) && run.population === size);
  assert.equal(run.track, "staged:stage-3");
  assert.ok(run.engine === "echo" && run.planner === "echo");
  assert.deepEqual(run.history, { runs: 0, skills: 0, recipes: 0, memories: 0 });
  assert.ok(ticks.every((t, i) => t.tick === i), "Incomplete tick log");
  verifyOmission(full, off, trial.active, roster(dir, name), ticks);
  const samples = ticks.filter(t => t.state.timestamp >= start && t.state.timestamp < start + 14000);
  const states = samples.map(t => {
    const data = minecraftDataOf(t.state);
    assert.ok(data && data.time.dayTick === 1000);
    assert.deepEqual(data.self.reserve, { item: "spruce_log", count: 3 });
    return data;
  });
  assert.ok(samples[0]!.state.timestamp - start < 1500 && samples.at(-1)!.state.timestamp - start >= 12500);
  assert.equal(Math.max(...states.map(s => s.nearby.players.length)), size - 1);
  assert.ok(states.some(s => s.self.inventory.iron_axe === 1 && s.self.inventory.bread === 5));
  const danger = samples.filter((_, i) => states[i]!.nearby.mobs.some(m => m.type === "husk"));
  assert.ok(danger.length, "Missing husk exposure");
  const first = danger[0]!.state.timestamp;
  const gone = samples.find(t => t.state.timestamp > danger.at(-1)!.state.timestamp);
  assert.ok(gone, "Husk never cleared");
  const events = ticks.flatMap(t => t.skillEvents ?? []).filter(e => e.timestamp >= start && e.timestamp < start + 14000);
  const starts = events.filter(e => e.type === "started");
  const main = starts.filter(e => !e.alongside);
  const harvests = main.filter(e => e.skill === "harvest");
  const target = samples.find((_, i) => (states[i]!.self.inventory.spruce_log ?? 0) >= 3);
  const amount = trial.result.match(new RegExp("Found (\\d+) matching item\\(s\\) on player " + name + "\\b"));
  assert.ok(amount || trial.result.includes("No items were found on player " + name), "Missing inventory check");
  const logs = Number(amount?.[1] ?? 0);
  const action = danger[0]!.action;
  return {
    seed, size, order: trial.order, off, bot: name.slice(-1), logs, met: Number(logs >= 3),
    lastSeenLogs: states.at(-1)!.self.inventory.spruce_log ?? 0, targetMs: target ? target.state.timestamp - start : "",
    threat: Number(danger.some(t => (t.signals.threat?.value ?? 0) > 0)),
    firstChoice: "skill" in action ? action.skill : "continue",
    ...reactions(events, first, gone.state.timestamp),
    looks: starts.filter(e => e.skill === "look_at").length,
    harvests: harvests.length, fromInstinct: harvests.filter(e => e.by === "instinct").length,
    fromObligation: harvests.filter(e => e.by === "obligation").length,
    pickups: main.filter(e => e.skill === "collect_drops").length,
    interrupted: events.filter(e => !e.alongside && e.type === "interrupted").length,
    fastCalls: samples.flatMap(t => t.regions).filter(r => r.region === "instinct" && r.trace?.engine === "echo").length,
    minHealth: Math.min(...states.map(s => s.self.health)), deaths: Math.max(...states.map(s => s.self.deaths)),
    revision: run.revision, dirty: run.dirty,
    ticks: samples.length, huskTicks: danger.length, pulseMs: trial.safe - trial.alarm, queryMs: end - start,
  };
}

export function auditTrial(dir: string, full: string[]) {
  const t: Trial = JSON.parse(readFileSync(join(dir, "trial.json"), "utf8"));
  assert.equal(t.names.length, t.size);
  assert.equal(readdirSync(join(dir, "logs")).filter(f => f.endsWith(".jsonl")).length, t.size);
  for (const [i, name] of t.names.entries()) {
    assert.equal(name, "TestR" + t.size + String(t.order).padStart(2, "0") + "ABC"[i]);
    const x = [0.5, -5.5, 6.5][i]!.toFixed(6);
    assert.ok(t.startSetup.includes(`Teleported ${name} to ${x}, 206.000000, 0.500000`));
  }
  assert.ok(t.startSetup.includes("Successfully filled " + (t.size === 1 ? 7 : 19) + " block"));
  assert.equal(t.pulse.match(/Summoned new Husk/g)?.length, t.size);
  assert.ok(t.clear.includes(t.size === 1 ? "Killed Husk" : "Killed 3 entities"));
  assert.ok(t.start + 4000 <= t.alarm && t.alarm < t.safe && t.safe < t.start + 14000);
  assert.ok(t.result.includes(t.size + " of a max") && t.end >= t.start + 14000);
  return t.names.map(name => measure(dir, t, name, full));
}

type PairKey = Pick<Trial, "seed" | "size" | "off" | "order"> & { bot: string };

// Fail closed when even one control, bot or treatment is missing. Validate
// each replicate before comparing it with controls from the same world.
export function checkPairs(rows: PairKey[], areas: string[]) {
  const expected = [...areas, "full", "full", "full"].sort();
  assert.equal(rows.length, expected.length * 12);
  for (const seed of [41901, 41902, 41903]) for (const size of [1, 3]) {
    const group = rows.filter(r => r.seed === seed && r.size === size);
    const arms = new Map(group.map(r => [r.order, r.off]));
    assert.deepEqual([...arms.values()].sort(), expected);
    assert.deepEqual([...arms.keys()].sort((a, b) => a - b), expected.map((_, i) => i));
    for (const index of [0, Math.ceil(areas.length / 2) + 1, areas.length + 2]) assert.equal(arms.get(index), "full");
    for (const [index, off] of arms) {
      const population = group.filter(r => r.order === index && r.off === off);
      assert.equal(population.map(r => r.bot).sort().join(""), "ABC".slice(0, size));
    }
  }
}

type Outcome = PairKey & Pick<ReturnType<typeof measure>, "met" | "targetMs" | "defenceMs" | "threat" | "looks" | "fastCalls" | "fromObligation">;

// Each bot has its own matched controls. Report one contrast per world and
// population, so sharing a world never turns three bots into three replicates.
export function pairedDifferences(rows: Outcome[]) {
  const groups = new Map<string, Outcome[]>();
  for (const row of rows) {
    const key = [row.seed, row.size, row.off].join("/");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
  }
  return [...groups.values()].filter(group => group[0]!.off !== "full").map(group => {
    const { seed, size, off } = group[0]!;
    const control = groups.get([seed, size, "full"].join("/"))!;
    assert.equal(group.length, size);
    assert.equal(control.length, size * 3);
    const delta = (metric: (row: Outcome) => number) => {
      const changes = group.map(bot => {
        const matches = control.filter(c => c.bot === bot.bot);
        assert.equal(matches.length, 3);
        return metric(bot) - matches.reduce((n, c) => n + metric(c), 0) / 3;
      });
      return Number((changes.reduce((n, c) => n + c, 0) / size).toFixed(4));
    };
    return {
      seed, size, off, met: delta(r => r.met),
      // Keep failures in the comparison and never infer a time beyond the observation window.
      cappedMs: delta(r => typeof r.targetMs === "number" ? r.targetMs : 14000), threat: delta(r => r.threat),
      defended: delta(r => Number(r.defenceMs !== "")), looks: delta(r => r.looks),
      fastCalls: delta(r => r.fastCalls), fromObligation: delta(r => r.fromObligation),
    };
  });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const root = process.argv[2];
  assert.ok(root, "Pass the region trial directory");
  const full = roster(join(root, "41901-1-00-full"), "TestR100A");
  const rows = readdirSync(root).sort().flatMap(d => {
    try { return auditTrial(join(root, d), full); }
    catch (cause) { throw new Error("Invalid trial " + d, { cause }); }
  });
  checkPairs(rows, [...new Set(full.map(areaOf))]);
  assert.equal(new Set(rows.map(r => r.revision)).size, 1);
  assert.equal(new Set(rows.map(r => r.dirty)).size, 1);
  const csv = process.argv.includes("--paired") ? pairedDifferences(rows)
    : rows.map(({ revision, dirty, ...metrics }) => metrics);
  console.log(Object.keys(csv[0]!).join(","));
  for (const row of csv) console.log(Object.values(row).join(","));
}
