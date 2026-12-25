import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DecisionEngine, Plan, Planner, PlanRequest, Skill, State } from "@familiar/contracts";
import { createChainSkill, createWorkspace } from "@familiar/core";
import { createMemory } from "@familiar/memory";
import { createChestMemory, depositItems, equipGear, goTo, idle, placeFixture, SCHEMA_VERSION, type MinecraftCtx } from "@familiar/minecraft";
import {
  DEFAULT_DEFENCE,
  playerConditions,
} from "@familiar/minecraft-brain";
import { DEFAULT_CORTEX } from "@familiar/neocortex";
import {
  createNoveltyMemory,
  createPersistence,
  createScorebook,
  DEFAULT_FOCUS,
  DEFAULT_NORADRENALINE,
  DEFAULT_PATIENCE,
  DEFAULT_PERSONALITY,
  REPLAN_SIGNAL,
} from "@familiar/neuromodulators";
import { DEFAULT_AROUSAL, DEFAULT_BRAINSTEM, DEFAULT_COLLICULUS } from "@familiar/region-brainstem";
import { DEFAULT_CINGULATE } from "@familiar/region-cingulate";
import { DEFAULT_LANGUAGE } from "@familiar/region-language";
import { DEFAULT_THALAMUS } from "@familiar/region-thalamus";
import { checkSkillStepContract, createArbiter, createBrain, createGoalStacking } from "./brain.js";

function makeState(timestamp: number, over: Record<string, unknown> = {}): State {
  return {
    schemaVersion: SCHEMA_VERSION,
    tick: Math.floor(timestamp / 500),
    timestamp,
    data: {
      self: {
        position: { x: 0, y: 64, z: 0 },
        dimension: "overworld",
        health: 20,
        food: 20,
        heldItem: null,
        bestWeapon: null,
        inventoryFullPct: 10,
        foodItems: 2,
        badFoodItems: 0,
        saturation: 5,
        effects: [],
        freezing: 0,
        inventory: { bread: 2 },
        distanceToBase: 2,
        biome: "plains",
        skyLight: 15,
        enclosed: false,
        shelterCover: 0,
        asleep: false,
        deaths: 0,
        air: 20,
        onFire: false,
        inLava: false,
        inWater: false,
        falling: false,
        lastHurt: null,
        locomotion: { moving: false, pattern: null, gait: "walk", stuck: false },
        touching: { feet: "air", head: "air", below: "grass_block", sides: ["air", "air", "air", "air"] },
        inBlock: false,
        pushed: null,
        motion: null,
        sinceSleepMinutes: 10,
        healing: false,
        support: { on: "grass_block", kind: "solid", edges: 0 },
        velocity: { x: 0, y: 0, z: 0, onGround: true },
        landing: null,
        balance: 1,
        displaced: false,
        gaze: { id: null, yaw: 0 },
        ...((over.self as Record<string, unknown>) ?? {}),
      },
      time: {
        timeOfDay: 4000,
        isDay: true,
        isNight: false,
        lightLevel: 15,
        ...((over.time as Record<string, unknown>) ?? {}),
      },
      nearby: {
        mobs: [],
        blocks: [],
        drops: [],
        hazards: [],
        players: [],
        sudden: [],
        heard: [],
        ...((over.nearby as Record<string, unknown>) ?? {}),
      },
      memory: null,
      current: null,
    },
  };
}

const simpleSkill = (name: string, available = true): Skill<null> => ({
  name, description: name, canRun: () => available, run: async () => ({ status: "done" }),
});
const grass = createChainSkill({
  name: "gather_grass", description: "", doneWhen: "carrying 1 grass_block",
  steps: [{ primitive: "harvest", target: "nearest:oak_leaves" }, { primitive: "harvest", target: "nearest:grass_block" }],
}, [simpleSkill("harvest")]);

describe("task commitment", () => {
  const target = "pos:5,64,0";
  function choose({ aim = target, lost = false, stuck = false, age = 400, changed = false, escape = false, skill = "harvest" } = {}) {
    const store = createWorkspace();
    const persistence = createPersistence({ patience: () => 0.5, chanceOf: () => 0.5, strength: 1 });
    persistence.observe({ type: "started", skill, target, timestamp: 100 });
    store.update(makeState(100 + age, { self: { locomotion: { stuck } } }), { skill, target, startedAt: 100 });
    if (changed) store.viewFor("prefrontal").setGoal({ text: "help", steps: [], reason: "called" });
    const arbiter = createArbiter({ scorebook: createScorebook(), personality: DEFAULT_PERSONALITY, patience: DEFAULT_PATIENCE,
      skills: [simpleSkill("harvest", !lost), simpleSkill("go_to"), simpleSkill("surface")], ctx: null, persistence, now: () => 100 + age });
    return arbiter.choose!([
      { action: { skill, target }, region: "instinct", layer: 1, urgency: 0.2, reason: "continue" },
      { action: { skill: "go_to", target: aim }, region: "acetylcholine", layer: 0, urgency: 0.6, reason: "spotted" },
      ...(escape ? [{ action: { skill: "surface" }, region: "reflex", layer: 0, urgency: 1, reason: "low air" }] : []),
    ], store.viewFor("arbiter")).winner?.action;
  }

  it("uses spare attention for a scan without discounting the last needed item", () => {
    const store = createWorkspace();
    store.update(makeState(1000, { self: { inventory: { spruce_log: 7 }, reserve: { item: "spruce_log", count: 8 } } }), null);
    const pick = (incidental: true | undefined, working: boolean) => {
      const arbiter = createArbiter({ scorebook: createScorebook(), personality: DEFAULT_PERSONALITY, patience: DEFAULT_PATIENCE,
        skills: [simpleSkill("harvest"), { ...simpleSkill("look_at"), parts: ["head"] }], ctx: null });
      return arbiter.choose!([
        { action: { skill: "look_at", target: "pos:0,65,-8" }, region: "colliculus", layer: 0, urgency: 0.35, reason: "look", incidental },
        ...(working ? [{ action: { skill: "harvest", target: "nearest:spruce_log" }, region: "obligation", layer: 1, urgency: 0.5, reason: "needed" }] : []),
      ], store.viewFor("arbiter")).winner?.region;
    };
    expect(pick(true, true)).toBe("obligation");
    expect(pick(true, false)).toBe("colliculus");
    expect(pick(undefined, true)).toBe("colliculus");
  });

  it("removes only the redundant approach while a concrete harvest is viable", () => {
    expect(choose()).toEqual({ skill: "harvest", target });
    for (const opts of [{ aim: "pos:6,64,0" }, { lost: true }, { stuck: true }, { changed: true }, { age: 15_000 }]) {
      expect(choose(opts)).toMatchObject({ skill: "go_to" });
    }
    expect(choose({ escape: true })).toEqual({ skill: "surface" });
  });

  it("lets a feasible pickup beat an ongoing search and same-resource cues without blocking other needs", () => {
    const store = createWorkspace();
    const ws = store.viewFor("arbiter");
    const want = { item: "spruce_log", count: 4 };
    const search = { skill: "look_for", target: "nearest:spruce_log" };
    const collect = { skill: "collect_drops", target: "item:spruce_log" };
    const persistence = createPersistence({ patience: () => 0.5, chanceOf: () => 0.5, strength: 1 });
    persistence.observe({ type: "started", ...search, timestamp: 100 });
    const pickup = { action: collect, region: "obligation", layer: 1, urgency: 0.75, reason: "pickup" };
    const motor = { action: search, region: "motor", layer: 1, urgency: 0.69, reason: "search" };
    const cue = { action: { skill: "go_to", target }, region: "acetylcholine", layer: 0, urgency: 0.9, reason: "cue" };
    const observe = (kind: string, amount = 3, hazards: object[] = []) => store.update(makeState(500, {
      self: { demand: [want], inventory: { spruce_log: amount } },
      nearby: { blocks: [{ id: target, type: kind }], hazards },
    }), { ...search, startedAt: 100 });
    const pick = (available = true) => createArbiter({
      scorebook: createScorebook(), personality: DEFAULT_PERSONALITY, patience: DEFAULT_PATIENCE,
      skills: [simpleSkill("look_for"), simpleSkill("collect_drops", available), simpleSkill("go_to"), simpleSkill("surface")],
      ctx: null, persistence, now: () => 500,
    });
    observe("spruce_log");
    expect(pick().choose!([motor, pickup], ws).winner?.action).toEqual(collect);
    expect(pick().choose!([motor, pickup, cue], ws).winner?.action).toEqual(collect);
    expect(pick(false).choose!([motor, pickup], ws).winner?.action).toEqual(search);
    expect(pick().choose!([motor, pickup, { ...cue, action: { skill: "surface" }, region: "reflex", urgency: 1 }], ws)
      .winner?.action).toEqual({ skill: "surface" });
    expect(pick().choose!([motor, pickup, { ...cue, action: { skill: "go_to", target: "player:Ada" } }], ws)
      .winner?.action).toEqual({ skill: "go_to", target: "player:Ada" });
    observe("oak_log");
    expect(pick().choose!([cue, pickup], ws).winner?.action).toEqual(cue.action);
    observe("spruce_log", 4);
    expect(pick().choose!([cue, pickup], ws).winner?.action).toEqual(cue.action);
    observe("spruce_log", 3, [{ type: "drop", dist: 1 }]);
    expect(pick().choose!([cue, pickup], ws).winner?.action).toEqual(cue.action);
  });

  it("keeps a progressing named harvest through a passing cue, but releases it for danger, speech or lost demand", () => {
    const harvest = { skill: "harvest", target: "nearest:spruce_log" };
    const move = { skill: "go_to", target: "entity:44" };
    const want = { item: "spruce_log", count: 4 };
    const pick = (nearby = {}, count = 0, age = 400, cue = move) => {
      const store = createWorkspace();
      const persistence = createPersistence({ patience: () => 0.5, chanceOf: () => 0.5, strength: 1 });
      const state = (time: number) => makeState(time, { self: { inventory: { spruce_log: count }, demand: [want] }, nearby });
      store.update(state(50), null);
      store.viewFor("prefrontal").setGoal({ text: "timber", reason: "", wants: [want], steps: [{ ...harvest, text: "cut" }] });
      persistence.observe({ type: "started", ...harvest, timestamp: 100 });
      store.update(state(100 + age), { ...harvest, startedAt: 100 });
      const arbiter = createArbiter({ scorebook: createScorebook(), personality: DEFAULT_PERSONALITY, patience: DEFAULT_PATIENCE,
        skills: [simpleSkill("harvest"), simpleSkill("go_to")], ctx: null, persistence, now: () => 100 + age });
      return arbiter.choose!([
        { action: harvest, region: "motor", layer: 1, urgency: 0.2, reason: "continue" },
        { action: cue, region: "acetylcholine", layer: 0, urgency: 0.6, reason: "spotted" },
      ], store.viewFor("arbiter")).winner?.action;
    };
    expect(pick()).toEqual(harvest);
    const block = { ...move, target };
    const cliff = { blocks: [{ id: target, type: "spruce_log" }], hazards: [{ type: "drop", dist: 4 }] };
    expect(pick(cliff, 2, 400, block)).toEqual(harvest);
    expect(pick(cliff, 2)).toEqual(move);
    expect(pick({ ...cliff, hazards: [{ type: "drop", dist: 1 }] }, 2, 400, block)).toEqual(block);
    expect(pick({ spoken: [{ text: "help" }] })).toEqual(move);
    expect(pick({ mobs: [{ hostile: true }] })).toEqual(move);
    expect(pick({}, 4)).toEqual(move);
    expect(pick({}, 0, 15_000)).toEqual(move);
  });

  it("checks what the steps can achieve and allows incremental gains, families and uncertain drops", () => {
    const check = (s: Skill<null>, condition: string) => checkSkillStepContract(s, null, undefined, condition);
    expect(check(grass, "carrying 2 oak_log")).toContain("no step supplies oak_log");
    expect(check(grass, "carrying 1 oak_leaves")).toBeNull();
    expect(check(grass, "not carrying 1 oak_log")).toBeNull();
    const harvest = (block: string, outcome: string) => createChainSkill({ name: "get", description: "", doneWhen: outcome,
      steps: [{ primitive: "harvest", target: "nearest:" + block }] }, [simpleSkill("harvest")]);
    expect(check(harvest("oak_log", "carrying 1 oak_log"), "carrying 2 oak_log")).toBeNull();
    expect(check(harvest("oak_log", "carrying 1 oak_log"), "carrying 2 logs")).toBeNull();
    expect(check(harvest("stone", "carrying 1 stone"), "carrying 1 cobblestone")).toBeNull();
    expect(check(harvest("oak_log", "carrying 1 stick"), "carrying 1 oak_log")).toBeNull();
  });
});

describe("Event-Driven Prefrontal Scheduling", () => {
  const signal = new AbortController().signal;

  beforeEach(() => {
    vi.useFakeTimers({ now: 1_000_000 });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function buildHarness(
    nextPlan: () => Plan,
    whyNoSleepOrOpts: (() => string | null) | { whyNoSleep?: () => string | null; extraSkills?: Skill<null>[] } = () => null,
    local?: { productiveDig?: () => boolean },
  ) {
    const whyNoSleep = typeof whyNoSleepOrOpts === "function" ? whyNoSleepOrOpts : (whyNoSleepOrOpts.whyNoSleep ?? (() => null));
    const extraSkills = typeof whyNoSleepOrOpts === "function" ? [] : (whyNoSleepOrOpts.extraSkills ?? []);
    const store = createWorkspace();
    let planCalls = 0;
    let lastRequest: PlanRequest | null = null;
    const engine: DecisionEngine = { name: "echo", decide: async () => [] };
    const planner: Planner = {
      name: "test-planner",
      plan: async (req) => {
        planCalls++;
        lastRequest = req;
        return nextPlan();
      },
    };
    const defaultSkills: Skill<null>[] = [
      { name: "forage", description: "Gather logs.", canRun: () => true, run: async () => ({ status: "done" }) },
      { name: "sleep", description: "Sleep in bed.", canRun: () => whyNoSleep() === null, run: async () => ({ status: "done" }) },
      { name: "idle", description: "Rest.", parts: [], canRun: () => true, run: async () => ({ status: "done" }) },
    ];
    const overrideNames = new Set(extraSkills.map((s) => s.name));
    const skills: Skill<null>[] = [...defaultSkills.filter((s) => !overrideNames.has(s.name)), ...extraSkills];
    const regions = createBrain({
      engine: local ? null : engine,
      productiveDig: local?.productiveDig,
      planner,
      scorebook: createScorebook(),
      novelty: createNoveltyMemory(),
      personality: DEFAULT_PERSONALITY,
      patience: DEFAULT_PATIENCE,
      noradrenaline: DEFAULT_NORADRENALINE,
      focus: DEFAULT_FOCUS,
      brainstem: DEFAULT_BRAINSTEM,
      colliculus: DEFAULT_COLLICULUS,
      thalamus: { ...DEFAULT_THALAMUS, gate: 0, fieldOfView: 0 },
      defence: DEFAULT_DEFENCE,
      arousal: DEFAULT_AROUSAL,
      // Commitment (the rest after a plan that got nothing done) has its own tests: here every wake is looked at by itself.
      cortex: { ...DEFAULT_CORTEX, commit: 0 },
      conditions: playerConditions(),
      cingulate: DEFAULT_CINGULATE,
      language: DEFAULT_LANGUAGE,
      whyNoSleep,
      memory: createMemory(),
      persistence: createPersistence({ patience: () => 0.5, chanceOf: () => 0.5, strength: 1 }),
      storage: { chests: createChestMemory(), baseChest: null },
      skills,
      ctx: null,
    });

    const perTick = regions.filter((r) => r.everyMs <= 0);
    const prefrontal = regions.find((r) => r.name === "prefrontal")!;
    let now = 1_000_000;

    async function stepTick(advanceMs = 500, patch: Record<string, unknown> = {}, runningSkill: string | null = null) {
      now += advanceMs;
      vi.advanceTimersByTime(advanceMs);
      store.update(
        makeState(now, patch),
        runningSkill ? { skill: runningSkill, target: undefined, startedAt: now - Math.min(advanceMs, 5_000) } : null,
      );
      for (const r of perTick) {
        await r.run(store.viewFor(r.name), signal);
      }
      return prefrontal.dueNow?.(store.viewFor("prefrontal")) ?? false;
    }

    /** Simulates a healthy `durationMs` run of `skill` (e.g. chopping one tree during a multi-tree forage step). */
    async function runHealthySkillCycle(skill: string, durationMs: number, patch: Record<string, unknown> = {}) {
      const startAt = now + 500;
      store.addEvent({ type: "started", skill, timestamp: startAt, by: "motor" });
      await stepTick(durationMs, patch, skill);
      store.addEvent({ type: "done", skill, timestamp: now, by: "motor" });
      return prefrontal.dueNow?.(store.viewFor("prefrontal")) ?? false;
    }

    async function runPrefrontal() {
      await prefrontal.run(store.viewFor("prefrontal"), signal);
    }

    return {
      store,
      regions,
      prefrontal,
      stepTick,
      runHealthySkillCycle,
      runPrefrontal,
      getPlanCalls: () => planCalls,
      getLastRequest: () => lastRequest,
    };
  }

  it("runs unarmed defence locally and resumes planning when the danger clears", async () => {
    const h = buildHarness(() => ({ goal: "Stay safe", steps: [], reason: "safe" }),
      { extraSkills: [simpleSkill("flee")] }, {});
    expect(h.regions.some(r => r.name === "instinct")).toBe(false);
    const mob = { type: "zombie", id: "entity:55", hostile: true, reachable: true, dist: 3 };
    h.store.update(makeState(1_000_000, { nearby: { mobs: [mob] } }), null);
    const reflex = h.regions.find(r => r.name === "reflex")!;
    const result = await reflex.run(h.store.viewFor("reflex"), signal);
    expect(result.proposals).toContainEqual(expect.objectContaining({
      action: { skill: "flee", target: mob.id }, urgency: 1,
    }));
    await h.runPrefrontal();
    expect(h.getPlanCalls()).toBe(0);
    h.store.update(makeState(1_001_000), null);
    expect(h.prefrontal.dueNow?.(h.store.viewFor("prefrontal"))).toBe(true);
    await h.runPrefrontal();
    expect(h.getPlanCalls()).toBe(1);
  });

  it.each([{ inWater: true, air: 3 }, { onFire: true }])("keeps a local emergency off the planner %j", async self => {
    const h = buildHarness(() => ({ goal: "Stay safe", steps: [], reason: "safe" }), {}, {});
    h.store.update(makeState(1_000_000, { self }), null);
    await h.runPrefrontal();
    expect(h.getPlanCalls()).toBe(0);
    h.store.update(makeState(1_001_000), null);
    await h.runPrefrontal();
    expect(h.getPlanCalls()).toBe(1);
  });

  it("leaves passive, distant, unreachable and armed encounters to normal defence", async () => {
    const h = buildHarness(() => ({ goal: "Stay safe", steps: [], reason: "safe" }),
      { extraSkills: [simpleSkill("flee")] }, {});
    const mob = { type: "zombie", id: "entity:55", hostile: true, reachable: true, dist: 3 };
    const reflex = h.regions.find(r => r.name === "reflex")!;
    for (const [self, patch] of [[{}, { hostile: false }], [{}, { dist: 5 }], [{}, { reachable: false }],
      [{ bestWeapon: "iron_sword" }, {}]] as const) {
      h.store.update(makeState(1_000_000, { self, nearby: { mobs: [{ ...mob, ...patch }] } }), null);
      const result = await reflex.run(h.store.viewFor("reflex"), signal);
      expect(result.trace?.fired).not.toContain("unarmed_escape");
      expect(result.trace?.errors).toBeUndefined();
    }
  });

  it("defers a routine planning call only while the live dig is still productive", async () => {
    let digging = true;
    const h = buildHarness(() => ({ goal: "Gather", steps: [], reason: "stock" }), {}, {
      productiveDig: () => digging,
    });
    h.store.update(makeState(1_000_000), null);
    await h.runPrefrontal();
    expect(h.getPlanCalls()).toBe(0);
    digging = false;
    await h.runPrefrontal();
    expect(h.getPlanCalls()).toBe(1);
  });

  it("requests another plan for a contradictory routine even when the first action can run", async () => {
    const h = buildHarness(() => ({ goal: "Gather wood", reason: "camp", priority: 0.6,
      steps: [{ text: "Collect logs", skill: grass.name, doneWhen: "carrying 2 oak_log" }] }), { extraSkills: [grass] });
    await h.stepTick();
    await h.runPrefrontal();
    expect(await h.stepTick(6000)).toBe(true);
    await h.runPrefrontal();
    expect(h.getLastRequest()?.woken).toContain("no step supplies oak_log");
  });

  it("uses a slow 5.5-minute heartbeat and suppresses 45s polling while checkable Motor steps run with trouble < 0.3", async () => {
    let currentPlan: Plan = {
      goal: "Gather timber for camp",
      steps: [
        { text: "Chop 4 oak logs", skill: "forage", doneWhen: "carrying 4 oak_log" },
        { text: "Chop 8 oak logs", skill: "forage", doneWhen: "carrying 8 oak_log" },
      ],
      reason: "Need wood",
      priority: 0.6,
    };
    const h = buildHarness(() => currentPlan);

    // Slow 5.5-minute (330_000 ms) fallback heartbeat
    expect(h.prefrontal.everyMs).toBe(330_000);

    // 1. Null goal on startup -> wakes immediately!
    expect(await h.stepTick(500)).toBe(true);
    await h.runPrefrontal();
    expect(h.getPlanCalls()).toBe(1);
    expect(h.store.goal()?.stepsDone).toBe(0);

    // 2. Across 240s (4 minutes, >5x the old 45s timer!) of healthy 24s `forage` runs with trouble < 0.3 -> 45s polling is suppressed!
    for (let i = 0; i < 10; i++) {
      expect(await h.runHealthySkillCycle("forage", 24_000)).toBe(false);
    }

    // 3. Motor finishes step 1 (4 oak_log) -> advances to step 2 (still checkable!) -> still does NOT poll!
    expect(await h.stepTick(1_000, { self: { inventory: { bread: 2, oak_log: 4 } } })).toBe(false);
    expect(h.store.goal()?.stepsDone).toBe(1);

    // 4. Motor finishes final step 2 (8 oak_log, stepsDone === 2 === steps.length) -> wakes IMMEDIATELY!
    expect(await h.stepTick(1_000, { self: { inventory: { bread: 2, oak_log: 8 } } })).toBe(true);
    expect(h.store.goal()?.stepsDone).toBe(2);

    // 5. Fallback: if the planner sets an uncheckable prose step (no `doneWhen`), 45s fallback polling remains active
    currentPlan = {
      goal: "Survey the valley",
      steps: [{ text: "Look around camp and judge the terrain" }],
      reason: "Reconnaissance",
      priority: 0.5,
    };
    await h.runPrefrontal();
    expect(h.getPlanCalls()).toBe(2);
    expect(await h.stepTick(20_000)).toBe(false);
    expect(await h.stepTick(26_000)).toBe(true);
  });

  it("wakes Prefrontal mid-plan on stuck step (e.g. occupied bed), REPLAN_SIGNAL, broken expectation, or campmate speech", async () => {
    let bedIssue: string | null = null;
    let daytimePlan = false;
    const h = buildHarness(
      () =>
        daytimePlan
          ? {
              goal: "Gather timber for camp",
              steps: [{ text: "Chop 4 oak logs", skill: "forage", doneWhen: "carrying 4 oak_log" }],
              reason: "Daytime work",
              priority: 0.6,
            }
          : {
              goal: "Sleep through the night",
              steps: [{ text: "Sleep in bed", skill: "sleep", doneWhen: "time is day" }],
              expect: [{ what: "carrying 2 bread" }],
              reason: "Nighttime",
              priority: 0.6,
            },
      () => bedIssue,
    );

    await h.stepTick(500, { time: { isDay: false, isNight: true } });
    await h.runPrefrontal();
    expect(h.getPlanCalls()).toBe(1);

    // Quiet after 10s while bed is free and expectation holds
    expect(await h.stepTick(10_000, { time: { isDay: false, isNight: true } })).toBe(false);

    // 1. Campmate takes the only bed -> Motor flags blockedWhy("sleep") -> Cingulate/Motor wakes Prefrontal immediately!
    bedIssue = "all nearby beds are occupied";
    expect(await h.stepTick(500, { time: { isDay: false, isNight: true } })).toBe(true);
    await h.runPrefrontal();
    expect(h.getPlanCalls()).toBe(2);

    // 2. Reset to clean checkable plan, then fire REPLAN_SIGNAL -> wakes immediately!
    bedIssue = null;
    await h.stepTick(6_000, { time: { isDay: false, isNight: true } });
    await h.runPrefrontal();
    expect(await h.stepTick(6_000, { time: { isDay: false, isNight: true } })).toBe(false);

    h.store.viewFor("noradrenaline").setSignal(REPLAN_SIGNAL, 1);
    expect(h.prefrontal.dueNow?.(h.store.viewFor("prefrontal"))).toBe(true);
    await h.runPrefrontal();
    h.store.viewFor("noradrenaline").setSignal(REPLAN_SIGNAL, 0);

    // 3. Sensory broken expectation (`carrying 2 bread` broken when bread is gone) -> wakes immediately!
    expect(await h.stepTick(8_000, { time: { isDay: false, isNight: true } })).toBe(false);
    daytimePlan = true;
    expect(await h.stepTick(6_000, { time: { isDay: false, isNight: true }, self: { inventory: {} } })).toBe(true);
    await h.runPrefrontal();

    // 4. Daytime checkable plan running quietly -> campmate speaks an actionable request -> wakes immediately AND preserves `woken` note!
    expect(await h.stepTick(10_000, { time: { isDay: true, isNight: false } })).toBe(false);
    h.store.viewFor("language").setLanguage({
      comprehended: [],
      latest: null,
      innerSpeech: null,
      utterance: null,
      vocabularySize: 4,
      maxWords: 2,
      note: 'Alpha (request about oak_log): "need oak_log"',
      line: 'heard Alpha (request oak_log)',
    });
    expect(h.prefrontal.dueNow?.(h.store.viewFor("prefrontal"))).toBe(true);
    await h.runPrefrontal();
    expect(h.getLastRequest()?.woken).toContain('Heard from a campmate — Alpha (request about oak_log): "need oak_log"');
  });

  it("reports non-regenerating hurt metabolism, wakes once with a polarity note on a 0-tick vacuous doneWhen, and suppresses repeat 3s spin-loops", async () => {
    const vacuousPlan: Plan = {
      goal: "Stand still and heal",
      steps: [{ text: "Wait to heal", skill: "idle", doneWhen: "not need health below 0.5" }],
      reason: "Hurt at 6/20 HP",
      priority: 0.8,
    };
    const h = buildHarness(() => vacuousPlan);

    // Wounded at 6/20 HP and 15/20 food (`healing: false`) -> startup wakes Prefrontal & reports non-regenerating metabolism.
    expect(await h.stepTick(500, { self: { health: 6, food: 15, healing: false } })).toBe(true);
    await h.runPrefrontal();
    expect(h.getPlanCalls()).toBe(1);
    expect(h.getLastRequest()?.situation).toContain("Metabolism: wounded and NOT regenerating health right now");

    // Next tick: Motor evaluates `not need health below 0.5` -> true immediately on tick 1 (`0` actions run)!
    // First occurrence wakes once (after URGENT_GAP_MS = 5s) with an explicit `woken` diagnostic explaining the vacuous doneWhen.
    expect(await h.stepTick(1_000, { self: { health: 6, food: 15, healing: false } })).toBe(false);
    expect(h.store.goal()?.stepsDone).toBe(1);
    expect(await h.stepTick(5_000, { self: { health: 6, food: 15, healing: false } })).toBe(true);
    await h.runPrefrontal();
    expect(h.getPlanCalls()).toBe(2);
    expect(h.getLastRequest()?.woken).toContain("finished in 0 ticks without running any skill");
    expect(h.getLastRequest()?.woken).toContain("not need health below 0.5");

    // Stubborn planner repeats the exact same vacuous plan -> 3s/5s spin-loop is SUPPRESSED across 35s (falls back to 45s timer)!
    expect(await h.stepTick(6_000, { self: { health: 6, food: 15, healing: false } })).toBe(false);
    expect(await h.stepTick(10_000, { self: { health: 6, food: 15, healing: false } })).toBe(false);
    expect(await h.stepTick(15_000, { self: { health: 6, food: 15, healing: false } })).toBe(false);
    expect(h.getPlanCalls()).toBe(2);
  });

  it("reports stuck quickly via general blockedWhy when eat only has toxic bad food or any skill's preconditions stay false for 4s", async () => {
    let phase: "eat_bad" | "blocked_forage" = "eat_bad";
    const eatSkill: Skill<unknown> = {
      name: "eat",
      description: "Eat safe food",
      parts: ["hands"],
      canRun: () => false,
      run: async () => ({ status: "done" }),
    };
    const blockedForage: Skill<unknown> = {
      name: "forage",
      description: "Forage food",
      parts: ["legs", "hands"],
      canRun: () => false,
      run: async () => ({ status: "done" }),
    };
    const h = buildHarness(
      () =>
        phase === "eat_bad"
          ? {
              goal: "Eat rotten flesh to heal",
              steps: [{ text: "Eat rotten flesh", skill: "eat", doneWhen: "need hunger below 0.1" }],
              reason: "Try eating",
              priority: 0.8,
            }
          : {
              goal: "Forage when blocked",
              steps: [{ text: "Forage nearby", skill: "forage", doneWhen: "carrying 4 bread" }],
              reason: "Try foraging",
              priority: 0.7,
            },
      { extraSkills: [eatSkill as Skill<null>, blockedForage as Skill<null>] },
    );

    // 1. Initial plan sets `skill: "eat"` while carrying 0 safe food & 3 toxic bad food -> blockedWhy fires immediately!
    const badFoodSelf = { health: 8, food: 15, foodItems: 0, badFoodItems: 3 };
    expect(await h.stepTick(500, { self: badFoodSelf })).toBe(true);
    await h.runPrefrontal();
    expect(h.getPlanCalls()).toBe(1);

    // Next tick after URGENT_GAP_MS (5s): Motor flags stuck immediately with toxic bad-food explanation instead of waiting 90s!
    expect(await h.stepTick(6_000, { self: badFoodSelf })).toBe(true);
    phase = "blocked_forage";
    await h.runPrefrontal();
    expect(h.getPlanCalls()).toBe(2);
    expect(h.getLastRequest()?.woken).toContain("carrying 0 safe edible food");

    // 2. Arbitrary skill (`forage`) with `canRun() === false` -> quiet during 2s grace window, then reports stuck at >= 4s (not 90s)!
    expect(await h.stepTick(2_000, { self: badFoodSelf })).toBe(false);
    expect(await h.stepTick(4_000, { self: badFoodSelf })).toBe(true);
    await h.runPrefrontal();
    expect(h.getPlanCalls()).toBe(3);
    expect(h.getLastRequest()?.woken).toContain("preconditions not met to start forage");
  });
});

describe("Generic Skill Effect Contracts & whyBlocked", () => {
  const mockCtx = (items: Array<{ name: string; count: number }>): MinecraftCtx =>
    ({
      bot: {
        inventory: {
          items: () => items,
          slots: [],
        },
        entity: { position: { x: 0, y: 64, z: 0 } },
        blockAt: () => null,
        registry: { itemsByName: {} },
      },
    }) as unknown as MinecraftCtx;

  it("rejects impossible doneWhen predicates via declarative SkillEffects", () => {
    const ctx = mockCtx([{ name: "wooden_pickaxe", count: 1 }]);
    // equip_gear cannot change inventory or move the agent
    expect(
      checkSkillStepContract(equipGear, ctx, undefined, "not carrying 1 wooden_pickaxe and not carrying 1 wooden_axe"),
    ).toContain("does not add or remove inventory items");
    expect(checkSkillStepContract(equipGear, ctx, undefined, undefined)).toBeNull();

    // idle cannot finish without a doneWhen (`terminates: false`), wait for resources (`sees coal_ore`),
    // make a nearby player vanish, relieve provisioning needs, change inventory, or move the agent
    expect(checkSkillStepContract(idle, ctx, undefined, undefined)).toContain("never finishes on its own");
    expect(checkSkillStepContract(idle, ctx, undefined, "sees coal_ore")).toContain("neither moves you nor changes the world");
    expect(checkSkillStepContract(idle, ctx, undefined, "not sees player")).toContain("neither moves you nor changes the world");
    expect(checkSkillStepContract(idle, ctx, undefined, "need food_stock below 0.2")).toContain("purely passive");
    expect(checkSkillStepContract(idle, ctx, undefined, "within 3 of pos:1,64,1")).toContain("does not move you");
    expect(checkSkillStepContract(idle, ctx, undefined, "is day")).toBeNull();

    // go_to moves the agent (so `within` is fine) but does not change inventory
    expect(checkSkillStepContract(goTo, ctx, "pos:10,64,10", "within 3 of pos:10,64,10")).toBeNull();
    expect(checkSkillStepContract(goTo, ctx, "pos:10,64,10", "carrying 4 oak_log")).toContain("does not add or remove inventory items");
  });

  it("delegates skill-specific invariants to validateStep and preconditions to whyBlocked", () => {
    const ctxWithSingleTool = mockCtx([{ name: "wooden_pickaxe", count: 1 }]);
    expect(checkSkillStepContract(depositItems, ctxWithSingleTool, undefined, "not carrying 1 wooden_pickaxe")).toContain(
      "keeps your 1 best wooden_pickaxe on you",
    );
    expect(checkSkillStepContract(depositItems, ctxWithSingleTool, "item:wooden_pickaxe", "not carrying 1 wooden_pickaxe")).toBeNull();

    // equip_gear reports whyBlocked when carrying only hand tools (no armor/shield upgrades)
    expect(equipGear.whyBlocked?.(ctxWithSingleTool, undefined)).toContain("no unequipped armor or off-hand shield/lantern");
    // equip_gear is unblocked when carrying an actual armor upgrade
    const ctxWithArmor = mockCtx([{ name: "iron_chestplate", count: 1 }]);
    expect(equipGear.whyBlocked?.(ctxWithArmor, undefined)).toBeNull();

    // place_fixture rejects non-fixture items like oak_trapdoor or invalid targets like "base chest", while allowing Stage 4 workstations
    expect(checkSkillStepContract(placeFixture, ctxWithSingleTool, "base chest", "not carrying 2 oak_trapdoor")).toContain(
      "place_fixture target must be a supported fixture",
    );
    expect(checkSkillStepContract(placeFixture, ctxWithSingleTool, undefined, "not carrying 1 oak_trapdoor")).toContain(
      'place_fixture cannot place "oak_trapdoor"',
    );
    expect(checkSkillStepContract(placeFixture, ctxWithSingleTool, "item:lectern", "not carrying 1 lectern")).toBeNull();
  });
});

describe("post-completion selection", () => {
  it("retires an explicitly met goal while preserving an unreadable one", () => {
    const workspace = createWorkspace(createGoalStacking(DEFAULT_CORTEX, playerConditions()));
    const ws = workspace.viewFor("prefrontal");
    workspace.update(makeState(100, { self: { inventory: { oak_log: 7 } } }), null);
    ws.setGoal({ text: "wood", reason: "", doneWhen: "carrying 8 log", steps: ["get more"] });
    workspace.update(makeState(200, { self: { inventory: { oak_log: 7 } } }), null);
    expect(ws.goal?.text).toBe("wood");
    workspace.update(makeState(300, { self: { inventory: { oak_log: 8 } } }), null);
    expect(ws.goal).toBeNull();
    ws.setGoal({ text: "work", reason: "", doneWhen: "unknown condition", steps: [] });
    workspace.update(makeState(400), null);
    expect(ws.goal?.text).toBe("work");
  });

  it("lets an urgent delivery outrank marginal harvesting while preserving replenishment and reflexes", () => {
    const harvest = simpleSkill("harvest");
    const timber = createChainSkill({ name: "timber", description: "", doneWhen: "carrying 2 log",
      steps: [{ primitive: "harvest", target: "nearest:log" }] }, [harvest]);
    const choose = (count: number, priority: number) => {
      const arb = createArbiter({ scorebook: createScorebook(), personality: DEFAULT_PERSONALITY, patience: DEFAULT_PATIENCE,
        skills: [timber, simpleSkill("share_food"), harvest], ctx: null });
      const store = createWorkspace(), ws = store.viewFor("arbiter");
      store.update(makeState(500, { self: { inventory: { oak_log: count }, reserve: { item: "log", count: 8 } } }), null);
      return arb.choose!([
        { action: { skill: "timber" }, urgency: 0.8, reason: "wood", region: "instinct", layer: 1 },
        { action: { skill: "share_food" }, urgency: priority, reason: "delivery", region: "obligation", layer: 1 },
      ], ws).winner?.action;
    };
    expect(choose(0, 0.65)).toMatchObject({ skill: "timber" });
    expect(choose(7, 0.65)).toMatchObject({ skill: "share_food" });
    expect(choose(8, 0.2)).toMatchObject({ skill: "share_food" });
    expect(choose(0, 1)).toMatchObject({ skill: "share_food" });
  });
});
