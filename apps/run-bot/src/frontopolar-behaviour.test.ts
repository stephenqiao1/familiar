import { createHabits, DEFAULT_SELECTION } from "@familiar/basal-ganglia";
import type { DecisionEngine, Plan, Planner, Skill, State } from "@familiar/contracts";
import { createWorkspace } from "@familiar/core";
import { createMemory } from "@familiar/memory";
import { createChestMemory, SCHEMA_VERSION, type MinecraftStateData } from "@familiar/minecraft";
import { createPlayerStriatum, DEFAULT_DEFENCE, playerConditions, situationOf } from "@familiar/minecraft-brain";
import { DEFAULT_CORTEX } from "@familiar/neocortex";
import {
  createNoveltyMemory,
  createPersistence,
  createScorebook,
  DEFAULT_FOCUS,
  DEFAULT_NORADRENALINE,
  DEFAULT_PATIENCE,
  DEFAULT_PERSONALITY,
} from "@familiar/neuromodulators";
import { DEFAULT_AROUSAL, DEFAULT_BRAINSTEM, DEFAULT_COLLICULUS } from "@familiar/region-brainstem";
import { DEFAULT_CINGULATE } from "@familiar/region-cingulate";
import { DEFAULT_FRONTOPOLAR } from "@familiar/region-frontopolar";
import { DEFAULT_DRIVES } from "@familiar/region-hypothalamus";
import { DEFAULT_INSULA } from "@familiar/region-insula";
import { DEFAULT_THALAMUS } from "@familiar/region-thalamus";
import { describe, expect, it } from "vitest";
import { createArbiter, createBrain, createGoalGate, createGoalStacking } from "./brain.js";

const signal = new AbortController().signal;

function worldState(ms: number, blocks: MinecraftStateData["nearby"]["blocks"] = [], inventory: Record<string, number> = {}): State {
  const data: MinecraftStateData = {
    time: { isNight: false, lightLevel: 15 },
    self: {
      position: { x: 0, y: 64, z: 0 },
      dimension: "overworld",
      health: 20,
      food: 20,
      heldItem: null,
      bestWeapon: null,
      inventoryFullPct: 0,
      foodItems: 4,
      badFoodItems: 0,
      saturation: 5,
      effects: [],
      freezing: 0,
      sinceSleepMinutes: 0,
      healing: false,
      inventory,
      distanceToBase: 0,
      biome: "plains",
      skyLight: 15,
      enclosed: false,
      asleep: false,
      deaths: 0,
      air: 20,
      onFire: false,
      inLava: false,
      inWater: false,
      falling: false,
      lastHurt: null,
      touching: { feet: "air", head: "air", below: "stone", sides: ["air", "air", "air", "air"] },
      inBlock: false,
      pushed: null,
      motion: null,
      support: { on: "stone", kind: "solid", edges: 0 },
      velocity: { x: 0, y: 0, z: 0, onGround: true },
      landing: null,
      displaced: false,
      balance: 1,
      gaze: { id: null, yaw: 0 },
      locomotion: { moving: false, pattern: null, gait: "walk", stuck: false },
    },
    nearby: {
      hazards: [],
      mobs: [],
      blocks,
      players: [],
      sudden: [],
      heard: [],
    },
    memory: null,
    current: null,
  };
  return { schemaVersion: SCHEMA_VERSION, tick: Math.floor(ms / 500), timestamp: ms, data: { ...data } };
}

describe("frontopolar cortex in the full brain", () => {
  it("fires a paused goal's deferred ifThen intention during a detour, and prunes a paused goal once its doneWhen holds", async () => {
    const skills: Skill<null>[] = [
      { name: "idle", description: "idle", parts: [], canRun: () => true, run: async () => ({ status: "done" }) },
      { name: "go_to", description: "walk", parts: ["legs"], canRun: () => true, run: async () => ({ status: "done" }) },
      { name: "take_items", description: "take", parts: ["hands"], canRun: () => true, run: async () => ({ status: "done" }) },
      { name: "look_at", description: "look", parts: ["head"], canRun: () => true, run: async () => ({ status: "done" }) },
    ];
    const cortex = { ...DEFAULT_CORTEX, stack: 1 };
    const conditions = playerConditions();
    const store = createWorkspace({
      goalGate: createGoalGate(cortex, conditions),
      ...createGoalStacking(cortex, conditions),
    });

    const engine: DecisionEngine = { name: "fake-engine", decide: async () => [] };
    const emptyPlan: Plan = { goal: "wait", steps: ["idle"], reason: "" };
    const planner: Planner = { name: "fake-planner", plan: async () => emptyPlan };
    const scorebook = createScorebook();
    const habits = createHabits();
    const striatum = createPlayerStriatum({
      habits,
      selection: DEFAULT_SELECTION,
      skills,
      check: (s, target) => s.canRun(null, target),
      deliberate: DEFAULT_FRONTOPOLAR.readers.habit,
    });

    const regions = createBrain({
      engine,
      planner,
      scorebook,
      novelty: createNoveltyMemory(),
      personality: DEFAULT_PERSONALITY,
      patience: DEFAULT_PATIENCE,
      noradrenaline: DEFAULT_NORADRENALINE,
      focus: DEFAULT_FOCUS,
      brainstem: DEFAULT_BRAINSTEM,
      arousal: { ...DEFAULT_AROUSAL, bedtime: 0, sleepPressure: 0 },
      colliculus: DEFAULT_COLLICULUS,
      defence: DEFAULT_DEFENCE,
      drives: DEFAULT_DRIVES,
      thalamus: DEFAULT_THALAMUS,
      selection: DEFAULT_SELECTION,
      cortex,
      insula: DEFAULT_INSULA,
      cingulate: DEFAULT_CINGULATE,
      frontopolar: DEFAULT_FRONTOPOLAR,
      conditions,
      striatum,
      memory: createMemory(),
      persistence: createPersistence({ patience: () => 0.5, chanceOf: () => 0.5, strength: 1 }),
      storage: { chests: createChestMemory(), baseChest: "pos:0,64,0" },
      skills,
      ctx: null,
    });
    const arbiter = createArbiter({ scorebook, personality: DEFAULT_PERSONALITY, patience: DEFAULT_PATIENCE, skills, selection: DEFAULT_SELECTION, cortex });

    // Set main goal with deferred `ifThen` ("if chest appears, take_items") and `doneWhen: "carrying 3 raw_iron"`, then detour `under: true`
    store.update(worldState(1_000), null);
    const preView = store.viewFor("prefrontal");
    preView.setGoal({
      text: "stock iron",
      steps: ["mine iron"],
      priority: 0.6,
      doneWhen: "carrying 3 raw_iron",
      watchFor: ["iron_ore"],
      ifThen: [{ when: "chest", skill: "take_items" }],
      reason: "",
    });
    preView.setGoal({
      text: "gather wood",
      steps: ["chop oak"],
      priority: 0.5,
      under: true,
      reason: "",
    });
    expect(store.goals().map((g) => g.text)).toEqual(["gather wood", "stock iron"]);

    // Tick 1: empty ground (primes seen set and arms prospective watchFor: ["iron_ore"])
    for (const r of regions.filter((x) => x.everyMs === 0)) await r.run(store.viewFor(r.name), signal);
    expect(store.frontopolar()?.watchFor).toEqual(["iron_ore"]);

    // Tick 2 (after PROSPECTIVE_GAP_MS): a chest enters view during the wood detour -> frontopolar wins with take_items!
    store.update(worldState(7_000, [{ id: "pos:3,64,0", type: "chest", dist: 3 }]), null);
    const candidates = [];
    for (const r of regions.filter((x) => x.everyMs === 0)) {
      const out = await r.run(store.viewFor(r.name), signal);
      for (const p of out.proposals) candidates.push({ ...p, region: r.name, layer: r.layer });
    }
    const choice = arbiter.choose!(candidates, store.viewFor("arbiter"));
    expect(choice.winner).toMatchObject({
      region: "frontopolar",
      action: { skill: "take_items", target: "pos:3,64,0" },
    });

    // Tick 3: bot now carries 3 raw_iron while still on the wood detour -> frontopolar prunes the already-satisfied "stock iron" branch!
    store.update(worldState(8_000, [], { raw_iron: 3 }), null);
    for (const r of regions.filter((x) => x.everyMs === 0)) await r.run(store.viewFor(r.name), signal);
    expect(store.goals().map((g) => g.text)).toEqual(["gather wood"]);

    // Also verify striatum habits yield when frontopolar deliberation rises
    const s = worldState(9_000);
    for (let i = 0; i < 14; i++) habits.won(situationOf(s), "go_to", { urgency: 0.7, drive: null }, 9_000);
    store.viewFor("frontopolar").setFrontopolar({
      overrun: 0,
      satisfiedAside: [],
      watchFor: [],
      cue: null,
      explore: 0,
      note: null,
      deliberate: 0.8,
      reliability: { plan: 0.85, habit: 0.2 },
    });
    const stOut = await striatum.region.run(store.viewFor("striatum"), signal);
    expect(stOut.proposals).toEqual([]);
  });
});
