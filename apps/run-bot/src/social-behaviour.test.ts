import { describe, expect, it } from "vitest";
import { DEFAULT_SELECTION } from "@familiar/basal-ganglia";
import type { DecisionEngine, Plan, Planner, Skill } from "@familiar/contracts";
import { createWorkspace } from "@familiar/core";
import { createMemory } from "@familiar/memory";
import { createChestMemory, SCHEMA_VERSION } from "@familiar/minecraft";
import {
  createBondStore,
  createNoveltyMemory,
  createPersistence,
  createScorebook,
  DEFAULT_FOCUS,
  DEFAULT_NORADRENALINE,
  DEFAULT_OXYTOCIN,
  DEFAULT_PATIENCE,
  DEFAULT_PERSONALITY,
  OXYTOCIN_SIGNAL,
} from "@familiar/neuromodulators";
import { DEFAULT_AROUSAL, DEFAULT_BRAINSTEM } from "@familiar/region-brainstem";
import { COMPREHENSION_SIGNAL, createGroundedLexicon, DEFAULT_LANGUAGE, INNER_SPEECH_SIGNAL } from "@familiar/region-language";
import { createRootLexicon, DEFAULT_TPJ, JOINT_ATTENTION_SIGNAL } from "@familiar/region-tpj";
import { createArbiter, createBrain } from "./brain.js";

describe("Milestone 1 & 2 social brain in the full brain loop", () => {
  it("drives dusk hearth affiliation, builds oxytocin trust, follows peer gaze, and forms root-word joint goals", async () => {
    const skills: Skill<null>[] = [
      { name: "idle", description: "idle", parts: [], canRun: () => true, run: async () => ({ status: "done" }) },
      { name: "gather_at_hearth", description: "gather", parts: ["legs", "hands"], canRun: () => true, run: async () => ({ status: "done" }) },
      { name: "share_food", description: "share", parts: ["legs", "hands", "head"], canRun: () => true, run: async () => ({ status: "done" }) },
      { name: "speak", description: "speak", parts: ["head"], canRun: () => true, run: async () => ({ status: "done" }) },
      { name: "look_at", description: "look", parts: ["head"], canRun: () => true, run: async () => ({ status: "done" }) },
    ];
    const engine: DecisionEngine = { name: "fake-engine", decide: async () => [] };
    const emptyPlan: Plan = { goal: "wait", steps: ["idle"], reason: "" };
    const planner: Planner = { name: "fake-planner", plan: async () => emptyPlan };

    const store = createWorkspace();
    const scorebook = createScorebook();
    const bonds = createBondStore();
    const lexicon = createRootLexicon();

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
      bonds,
      lexicon,
      oxytocin: DEFAULT_OXYTOCIN,
      tpj: DEFAULT_TPJ,
      selection: DEFAULT_SELECTION,
      sameTime: true,
      memory: createMemory(),
      persistence: createPersistence({ patience: () => 0.5, chanceOf: () => 0.5, strength: 1 }),
      storage: { chests: createChestMemory(), baseChest: "pos:0,64,0" },
      skills,
      ctx: null,
    });

    const arbiter = createArbiter({
      scorebook,
      personality: DEFAULT_PERSONALITY,
      patience: DEFAULT_PATIENCE,
      selection: DEFAULT_SELECTION,
      sameTime: true,
      skills,
    });

    const sig = new AbortController().signal;
    const runTick = async (stateData: Record<string, unknown>, now: number) => {
      store.update({ schemaVersion: SCHEMA_VERSION, tick: Math.floor(now / 1000), timestamp: now, data: stateData }, null);
      const candidates = [];
      for (const r of regions) {
        if (r.everyMs > 0) continue;
        const out = await r.run(store.viewFor(r.name), sig);
        for (const p of out.proposals) candidates.push({ ...p, region: r.name, layer: r.layer });
      }
      return arbiter.choose!(candidates, store.viewFor("arbiter"));
    };

    const baseSelf = {
      position: { x: 0, y: 64, z: 0 },
      dimension: "overworld",
      health: 20,
      food: 20,
      heldItem: "cooked_beef",
      bestWeapon: null,
      inventoryFullPct: 10,
      foodItems: 4,
      badFoodItems: 0,
      saturation: 10,
      effects: [],
      freezing: 0,
      sinceSleepMinutes: 100,
      healing: false,
      inventory: { cooked_beef: 4, torch: 16 },
      distanceToBase: 2,
      biome: "plains",
      skyLight: 4,
      enclosed: false,
      asleep: false,
      deaths: 0,
      air: 20,
      onFire: false,
      inLava: false,
      inWater: false,
      falling: false,
      support: { on: "grass_block", kind: "solid", edges: 0 },
      velocity: { x: 0, y: 0, z: 0, onGround: true },
      landing: null,
      displaced: false,
      balance: 1,
      gaze: { id: null, yaw: 0, pitch: 0 },
      locomotion: { moving: false, pattern: null, gait: "walk", stuck: false },
      lastHurt: null,
      touching: { feet: "air", head: "air", below: "grass_block", sides: [] },
      inBlock: false,
      pushed: null,
      motion: null,
    };

    // Tick 1: Alone in the dark -> affiliation need is high (1.0)
    await runTick(
      {
        time: { isNight: true, lightLevel: 2, dayTick: 14_000, blockLight: 0 },
        self: baseSelf,
        nearby: { hazards: [], mobs: [], blocks: [], players: [], sudden: [], heard: [] },
        memory: null,
        current: null,
      },
      1_000,
    );
    expect(store.needs()?.readings.find((n) => n.name === "affiliation")?.level).toBe(1);

    // Seed mutual acquaintance around the campfire so Ada becomes a trusted campmate
    bonds.observeCoPresence("Ada", 240, { atHearth: true, synchrony: true, now: 5_000 });
    expect(bonds.trustOf("Ada", 5_000)).toBeGreaterThan(0.45);

    // Tick 2: Gathered at the lit campfire with Ada, who points at the fire and says "Please come to the fire and share food!"
    const choice = await runTick(
      {
        time: { isNight: true, lightLevel: 14, dayTick: 14_100, blockLight: 14 },
        self: baseSelf,
        nearby: {
          hazards: [],
          mobs: [],
          blocks: [{ id: "pos:2,64,0", type: "campfire", dist: 2, seen: true, bearing: { side: "ahead", angle: 0 }, closing: 0 }],
          players: [{ id: "entity:2", type: "player", dist: 2, name: "Ada", heldItem: "cooked_beef", lookingAt: "pos:2,64,0", seen: true, bearing: { side: "ahead", angle: 5 }, closing: 0 }],
          spoken: [{ speaker: "Ada", text: "Please come to the fire and share food!", pointingAt: "pos:2,64,0", at: 5_900 }],
          sudden: [],
          heard: [],
        },
        memory: null,
        current: null,
      },
      6_000,
    );

    // Affiliation drops to 0 at the hearth with Ada -> dopamine gets positive need-relief!
    expect(store.needs()?.readings.find((n) => n.name === "affiliation")?.level).toBe(0);
    expect(store.signals()[OXYTOCIN_SIGNAL]?.value).toBeGreaterThan(DEFAULT_OXYTOCIN.resting);
    // Prose was compressed to grounded single-word roots ("fire", "food", "share", "come" -> max 3) & formed a dyadic jointGoal
    expect(store.social()?.heard[0]?.words).toEqual(["come", "fire", "share"]);
    expect(store.social()?.jointGoal).toMatchObject({ partner: "Ada", topic: "hearth", target: "pos:2,64,0" });
    // Head-channel proposal turns gaze to Ada's pointed target
    const headWinner = choice.winner && "skill" in choice.winner.action && choice.winner.action.skill === "look_at"
      ? choice.winner
      : choice.alongside.find((c) => "skill" in c.action && c.action.skill === "look_at");
    expect(headWinner).toBeDefined();

    // Tick 3: Now self is also looking at pos:2,64,0 -> full Joint Attention!
    await runTick(
      {
        time: { isNight: true, lightLevel: 14, dayTick: 14_120, blockLight: 14 },
        self: { ...baseSelf, gaze: { id: "pos:2,64,0", yaw: 0, pitch: 0 } },
        nearby: {
          hazards: [],
          mobs: [],
          blocks: [{ id: "pos:2,64,0", type: "campfire", dist: 2, seen: true, bearing: { side: "ahead", angle: 0 }, closing: 0 }],
          players: [{ id: "entity:2", type: "player", dist: 2, name: "Ada", heldItem: "cooked_beef", lookingAt: "pos:2,64,0", seen: true, bearing: { side: "ahead", angle: 5 }, closing: 0 }],
          sudden: [],
          heard: [],
        },
        memory: null,
        current: null,
      },
      7_000,
    );
    expect(store.social()?.sharedTarget).toBe("pos:2,64,0");
    expect(store.signals()[JOINT_ATTENTION_SIGNAL]?.value).toBe(1);
    expect(lexicon.entries().fire?.referent).toBe("pos:2,64,0");
  });

  it("wires Broca & Wernicke language areas right before TPJ: inner speech alone, lexical grounding, thalamic views, and hostile warnings", async () => {
    const skills: Skill<null>[] = [
      { name: "idle", description: "idle", parts: [], canRun: () => true, run: async () => ({ status: "done" }) },
      { name: "speak", description: "speak", parts: ["head"], canRun: () => true, run: async () => ({ status: "done" }) },
      { name: "look_at", description: "look", parts: ["head"], canRun: () => true, run: async () => ({ status: "done" }) },
    ];
    const engine: DecisionEngine = { name: "fake-engine", decide: async () => [] };
    const planner: Planner = { name: "fake-planner", plan: async () => ({ goal: "Gather iron for camp", steps: ["spot iron ore"], reason: "camp" }) };

    const store = createWorkspace();
    const scorebook = createScorebook();
    const bonds = createBondStore({
      Ada: { trust: 0.85, familiarity: 0.85, reciprocity: 0.7, lastSeen: 1_000 },
    });
    const lexicon = createGroundedLexicon();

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
      bonds,
      lexicon,
      oxytocin: DEFAULT_OXYTOCIN,
      tpj: DEFAULT_TPJ,
      language: DEFAULT_LANGUAGE,
      selection: DEFAULT_SELECTION,
      sameTime: true,
      memory: createMemory(),
      persistence: createPersistence({ patience: () => 0.5, chanceOf: () => 0.5, strength: 1 }),
      storage: { chests: createChestMemory(), baseChest: "pos:0,64,0" },
      skills,
      ctx: null,
    });

    const langIdx = regions.findIndex((r) => r.name === "language");
    const tpjIdx = regions.findIndex((r) => r.name === "tpj");
    expect(langIdx).toBeGreaterThanOrEqual(0);
    expect(langIdx).toBeLessThan(tpjIdx);

    const arbiter = createArbiter({
      scorebook,
      personality: DEFAULT_PERSONALITY,
      patience: DEFAULT_PATIENCE,
      selection: DEFAULT_SELECTION,
      sameTime: true,
      skills,
    });

    store.viewFor("prefrontal").setGoal({
      text: "Gather iron for camp",
      steps: [{ text: "spot iron ore", skill: "idle" }],
      reason: "camp",
    });

    const sig = new AbortController().signal;
    const runTick = async (stateData: Record<string, unknown>, now: number) => {
      store.update({ schemaVersion: SCHEMA_VERSION, tick: Math.floor(now / 1000), timestamp: now, data: stateData }, null);
      const candidates = [];
      for (const r of regions) {
        if (r.everyMs > 0) continue;
        const out = await r.run(store.viewFor(r.name), sig);
        for (const p of out.proposals) candidates.push({ ...p, region: r.name, layer: r.layer });
      }
      return arbiter.choose!(candidates, store.viewFor("arbiter"));
    };

    const baseSelf = {
      position: { x: 0, y: 64, z: 0 },
      dimension: "overworld",
      health: 20,
      food: 20,
      heldItem: null,
      bestWeapon: null,
      inventoryFullPct: 0,
      foodItems: 0,
      badFoodItems: 0,
      saturation: 10,
      effects: [],
      freezing: 0,
      sinceSleepMinutes: 0,
      healing: false,
      inventory: {},
      distanceToBase: 2,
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
      support: { on: "grass_block", kind: "solid", edges: 0 },
      velocity: { x: 0, y: 0, z: 0, onGround: true },
      landing: null,
      displaced: false,
      balance: 1,
      gaze: { id: null, yaw: 270, pitch: 0 },
      locomotion: { moving: false, pattern: null, gait: "walk", stuck: false },
      lastHurt: null,
      touching: { feet: "air", head: "air", below: "grass_block", sides: [] },
      inBlock: false,
      pushed: null,
      motion: null,
    };

    // Stage 1: Alone (`peersInEarshot === 0`) -> silent innerSpeech, never proposes `speak`.
    const aloneChoice = await runTick(
      {
        time: { isNight: false, lightLevel: 15, dayTick: 1_000, blockLight: 0 },
        self: baseSelf,
        nearby: { hazards: [], mobs: [], blocks: [], players: [], sudden: [], heard: [] },
        memory: null,
        current: null,
      },
      2_000,
    );
    expect(store.language()?.innerSpeech).toBe("spot iron");
    expect(store.signals()[INNER_SPEECH_SIGNAL]?.value).toBeGreaterThan(0.5);
    expect(aloneChoice.winner?.action).not.toMatchObject({ skill: "speak" });
    expect(aloneChoice.alongside.some((c) => "skill" in c.action && c.action.skill === "speak")).toBe(false);

    // Stage 2: Ada points at iron_ore and says "Look, gleaming_ore here!" -> grounds gleaming/ore -> iron_ore & dresses thalamic view.
    await runTick(
      {
        time: { isNight: false, lightLevel: 15, dayTick: 1_050, blockLight: 0 },
        self: baseSelf,
        nearby: {
          hazards: [],
          mobs: [],
          blocks: [{ id: "pos:4,64,0", type: "iron_ore", dist: 4, seen: true, bearing: { side: "ahead", angle: 0 }, closing: 0 }],
          players: [{ id: "entity:2", type: "player", dist: 3, name: "Ada", lookingAt: "pos:4,64,0", seen: true, bearing: { side: "ahead", angle: 10 }, closing: 0 }],
          spoken: [{ speaker: "Ada", text: "Look, gleaming_ore here!", pointingAt: "pos:4,64,0", at: 3_600 }],
          sudden: [],
          heard: [],
        },
        memory: null,
        current: null,
      },
      4_000,
    );
    expect(store.signals()[COMPREHENSION_SIGNAL]?.value).toBeGreaterThan(0.7);
    expect(lexicon.resolve("gleaming")?.referent).toBe("iron_ore");
    expect(lexicon.resolve("ore")?.referent).toBe("iron_ore");
    expect((store.viewFor("instinct").view("instinct").data as Record<string, unknown>).language).toBeDefined();

    // Stage 3: Hostile zombie appears ahead with Ada in earshot -> Broca proposes `speak` warning!
    const warnChoice = await runTick(
      {
        time: { isNight: false, lightLevel: 15, dayTick: 1_100, blockLight: 0 },
        self: baseSelf,
        nearby: {
          hazards: [],
          mobs: [{ id: "entity:99", type: "zombie", dist: 5, hostile: true, reachable: true, seen: true, bearing: { side: "ahead", angle: 0 }, closing: 0 }],
          blocks: [{ id: "pos:4,64,0", type: "iron_ore", dist: 4, seen: true, bearing: { side: "ahead", angle: 0 }, closing: 0 }],
          players: [{ id: "entity:2", type: "player", dist: 3, name: "Ada", lookingAt: "pos:4,64,0", seen: true, bearing: { side: "ahead", angle: 10 }, closing: 0 }],
          sudden: [],
          heard: [],
        },
        memory: null,
        current: null,
      },
      6_000,
    );
    const speakCand =
      warnChoice.winner && "skill" in warnChoice.winner.action && warnChoice.winner.action.skill === "speak"
        ? warnChoice.winner
        : warnChoice.alongside.find((c) => "skill" in c.action && c.action.skill === "speak");
    expect(speakCand).toBeDefined();
    expect(speakCand && "skill" in speakCand.action ? speakCand.action.target : "").toMatch(/^danger zombie/);
  });
});
