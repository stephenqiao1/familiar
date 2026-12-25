// Offline. No credentials, server, learned data files or network requests.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import type { Candidate, PlannerUsage, Skill, SkillEvent, TickLog } from "@familiar/contracts";
import { createWorkspace } from "@familiar/core";
import { splitStaticPlannerPrompt } from "@familiar/engine-claude";
import { EchoEngine, EchoPlanner } from "@familiar/engine-echo";
import { createMemory, type Memory } from "@familiar/memory";
import { createChestMemory } from "@familiar/minecraft";
import { developmentalMaturityOf, rememberedThings } from "@familiar/minecraft-brain";
import { createBondStore, createNoveltyMemory, createPersistence, createScorebook, DEFAULT_FOCUS, DEFAULT_NORADRENALINE, DEFAULT_PATIENCE, DEFAULT_PERSONALITY } from "@familiar/neuromodulators";
import { DEFAULT_BRAINSTEM } from "@familiar/region-brainstem";
import { fakeState, inView } from "../../../packages/minecraft-brain/src/state.test-helper.ts";
import { createArbiter, createBrain } from "../dist/brain.js";
import { compactTick } from "../dist/tick-log.js";

const seed = 42;
const ticks = 120;
const warmup = 20;
const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
function timing(samples: number[]) {
  samples.sort((a, b) => a - b);
  const percentile = (p: number) => Number(samples[Math.floor(samples.length * p)]!.toFixed(4));
  return { medianMs: percentile(0.5), p95Ms: percentile(0.95) };
}

async function scenario(features: number, mode: "scan" | "counter" | "reload") {
  const initial = createScorebook(Array.from({ length: features }, (_, i) => ({
    feature: `go_to | area-${i}`, expected: 0, benefit: 1, cost: 1,
  })));
  if (features) for (let i = 0; i < 80; i++) initial.record("day", "go_to", true);
  const scorebook = mode === "reload" ? createScorebook(JSON.parse(JSON.stringify(initial.entries()))) : initial;
  const maturity = () => developmentalMaturityOf(mode === "scan"
    ? scorebook.entries().reduce((n, e) => n + e.runs, 0) : scorebook.totalRuns());
  const skills: Skill<null>[] = ["idle", "eat", "share_food", "surface", "look_at", "go_to"].map((name) => ({
    name, description: name, canRun: () => true, reflexOnly: name === "surface",
    run: async () => { throw new Error("offline benchmark cannot execute skills"); },
  }));
  const store = createWorkspace();
  const parts = {
    engine: new EchoEngine(), planner: new EchoPlanner(), skills, ctx: null, scorebook,
    novelty: createNoveltyMemory(), bonds: createBondStore(), selfName: "Bench", tpjExtras: { maturity },
    memory: createMemory(), storage: { chests: createChestMemory(), baseChest: null },
    personality: DEFAULT_PERSONALITY, patience: DEFAULT_PATIENCE, focus: DEFAULT_FOCUS,
    brainstem: DEFAULT_BRAINSTEM, noradrenaline: DEFAULT_NORADRENALINE,
    persistence: createPersistence({ patience: () => 0.5, chanceOf: () => 0.5, strength: 1 }),
  };
  const signal = new AbortController().signal;
  const regions = createBrain(parts).filter((r) => !r.everyMs);
  const arbiter = createArbiter(parts);
  const outcomes = createHash("sha256");
  const actions: Record<string, number> = {};
  const samples: number[] = [];
  const clock = Date.now;
  try {
    for (let tick = 0; tick < ticks; tick++) {
      const now = 1_700_000_000_000 + tick * 500;
      Date.now = () => now;
      const phase = (tick + seed) % 40;
      const underwater = phase < 5;
      const state = fakeState({
        time: { isNight: phase >= 20, lightLevel: phase >= 20 ? 3 : 15 },
        self: { food: phase < 15 ? 6 : 20, inventory: { bread: 2 }, foodItems: 2, inWater: underwater, air: underwater ? 1 : 20 },
        nearby: { players: phase >= 20 ? [{ ...inView(), id: "entity:2", name: "Ada", type: "campmate", dist: 2, trauma: 0.8 }] : [] },
      }, now);
      store.update({ ...state, tick }, null);
      if (tick % 4 === 0) scorebook.record("day", "eat", phase >= 5);
      const candidates: Candidate[] = [];
      const start = performance.now();
      for (const r of regions) {
        const output = await r.run(store.viewFor(r.name), signal);
        for (const p of output.proposals) candidates.push({ ...p, region: r.name, layer: r.layer });
      }
      const action = arbiter.choose!(candidates, store.viewFor("arbiter")).winner?.action;
      if (tick >= warmup) samples.push(performance.now() - start);
      const name = action && "skill" in action ? action.skill : "continue";
      actions[name] = (actions[name] ?? 0) + 1;
      outcomes.update(JSON.stringify([maturity(), store.needs(), store.social(), candidates, action]));
    }
  } finally {
    Date.now = clock;
  }
  return { ...timing(samples), regions: regions.length, actions, digest: outcomes.digest("hex") };
}

function lookup(size: number) {
  const memories: Memory[] = Array.from({ length: size }, (_, i) => ({
    id: String(i), kind: "reward", involved: ["chest"], summary: "found food",
    strength: 0.3 + (i % 5) / 10, strengthAt: 0, time: i, outcome: { feeling: "good", value: 1 },
    place: { dimension: "overworld", x: (i * 83 + seed) % 401 - 200, y: 63, z: Math.floor(i / 401) },
  }));
  const memory = createMemory({ capacity: size, saved: { memories } });
  const blocks = memories.map(({ place: p }) => ({ kind: "chest", id: `pos:${p.x},63,${p.z}` }));
  const nearest = rememberedThings(() => blocks);
  const recallMs: number[] = [], nearestMs: number[] = [];
  for (let i = 0; i < ticks; i++) {
    const place = { dimension: "overworld", x: i - seed, y: 63, z: 0 };
    const state = fakeState({ self: { position: place } });
    const start = performance.now();
    memory.recall({ place, limit: 10, touch: false }, 10_000 + i);
    const middle = performance.now();
    const found = nearest(state);
    const end = performance.now();
    if (i >= warmup) {
      recallMs.push(middle - start);
      nearestMs.push(end - middle);
    }
    if (i % 20 === 0) {
      const d = (m: Memory) => Math.hypot(m.place.x - place.x, m.place.z);
      const sorted = [...memories].sort((a, b) => d(a) - d(b)).slice(0, 16);
      assert.deepEqual(found.map((b) => b.id), sorted.map((m) => blocks[Number(m.id)]!.id));
    }
  }
  return { size, recall: timing(recallMs), nearestBlocks: timing(nearestMs) };
}

async function recordings(files: string[]) {
  let full = 0, compact = 0, elapsed = 0, records = 0;
  let allFull = true;
  const runs = [];
  for (const file of files) {
    let first: number | undefined, last = 0;
    let run, resources;
    const latency: number[] = [];
    const events: Record<SkillEvent["type"], number> = { started: 0, done: 0, failed: 0, interrupted: 0 };
    const plannerModels = new Set<string>();
    const byMenu: Record<string, { calls: number; batches: number; batchesWithReads: number; readTokens: number; writeTokens: number; costUsd: number }> = {};
    let previousMenu: string | undefined;
    let errors = 0, plannerCalls = 0, engineAnswers = 0, reportedCostUsd = 0;
    for await (const line of createInterface({ input: createReadStream(file), crlfDelay: Infinity })) {
      if (!line.trim()) continue;
      const tick = JSON.parse(line) as TickLog & { logDetail?: string; run?: unknown; resources?: unknown };
      run ??= tick.run;
      resources = tick.resources ?? resources;
      latency.push(tick.decideMs);
      for (const event of tick.skillEvents ?? []) events[event.type]++;
      for (const region of tick.regions) {
        if (region.error) errors++;
        if (region.trace?.engine && !region.trace.paused) engineAnswers++;
        const usage = region.trace?.usage as PlannerUsage | undefined;
        if (usage) {
          plannerModels.add(usage.model);
          plannerCalls += usage.calls;
          reportedCostUsd += usage.costUsd;
          // Older full traces predate menuState. Never infer a cache hit from matching menus.
          const trace = region.trace!;
          let group = typeof trace.menuState === "string" ? trace.menuState : "other";
          if (!trace.menuState && typeof trace.situation === "string") {
            const names = splitStaticPlannerPrompt(trace.situation).abilityNames;
            if (names.length) {
              const key = JSON.stringify(names);
              group = previousMenu === undefined ? "first" : previousMenu === key ? "stable" : "changed";
              previousMenu = key;
            }
          }
          const totals = byMenu[group] ??= { calls: 0, batches: 0, batchesWithReads: 0, readTokens: 0, writeTokens: 0, costUsd: 0 };
          totals.batches++;
          totals.calls += usage.calls;
          totals.batchesWithReads += Number(usage.cacheReadTokens > 0);
          totals.readTokens += usage.cacheReadTokens;
          totals.writeTokens += usage.cacheWriteTokens;
          totals.costUsd += usage.costUsd;
        }
      }
      first ??= tick.timestamp;
      last = tick.timestamp;
      if (tick.logDetail === "compact") {
        allFull = false;
        compact += Buffer.byteLength(line) + 1;
      } else {
        full += Buffer.byteLength(line) + 1;
        compact += Buffer.byteLength(JSON.stringify(compactTick(tick))) + 1;
      }
      records++;
    }
    assert(first !== undefined && last > first, "each log needs a positive duration");
    elapsed += last - first;
    runs.push({ run: run ?? null, lastResourceSample: resources ?? null, ticks: latency.length, decision: timing(latency),
      events, errors, engineAnswers, plannerModels: [...plannerModels], plannerCalls, reportedCostUsd, byMenu });
  }
  const hours = elapsed / 3_600_000;
  return { runs, records, botHours: hours, fullBytesPerBotHour: allFull ? Math.round(full / hours) : null, compactBytesPerBotHour: Math.round(compact / hours) };
}

const files = process.argv.slice(2).filter((f) => f !== "--");
const histories = [];
// Give the first measured variant the same chance to warm V8 as later runs.
await scenario(0, "counter");
const startCpu = process.cpuUsage();
const start = performance.now();
for (const features of [0, 20_000]) {
  const scan = await scenario(features, "scan");
  const counter = await scenario(features, "counter");
  const reload = await scenario(features, "reload");
  assert.equal(counter.digest, scan.digest, "experience counter changed behaviour");
  assert.equal(reload.digest, scan.digest, "reload changed behaviour");
  histories.push({ initialLabels: features, initialRuns: features ? 80 : 0, scan, counter, reload });
}
const lookups = [50, 500, 5000].map(lookup);
const cpu = process.cpuUsage(startCpu);
const resources = { wallMs: performance.now() - start, cpuMs: (cpu.user + cpu.system) / 1000, peakRssKiB: process.resourceUsage().maxRSS };
console.log(JSON.stringify({
  revision: git("rev-parse", "HEAD"), dirty: !!git("status", "--porcelain"), node: process.version, arch: process.arch,
  track: "offline-fixture-v1", seed, population: 1, models: { engine: "echo", planner: "disabled" },
  ticks, warmup, histories, lookups, resources, logComparison: files.length ? await recordings(files) : undefined,
}, null, 2));
