import { describe, expect, it } from "vitest";
import { createWorkspace } from "@familiar/core";
import { createBondStore, createOxytocinRegion } from "@familiar/neuromodulators";
import { createTpjRegion } from "@familiar/region-tpj";
import { socialNeeds } from "./needs.js";
import { fakeState } from "./state.test-helper.js";
import { atHearthOf, playerOxytocinMoment, playerTpj, relationFrom, withSocial } from "./tpj.js";
import { minecraftDataOf } from "./read-state.js";

describe("who a player is to the bot", () => {
  it("comes from the bond: trusted is a campmate, distrusted a rival, anyone else (or nameless) a stranger", () => {
    const bonds = createBondStore({
      Ada: { trust: 0.85, familiarity: 0.8, reciprocity: 1, lastSeen: 1_000 },
      Mal: { trust: 0.05, familiarity: 0.5, reciprocity: -3, lastSeen: 1_000 },
    });
    const who = relationFrom(bonds);
    expect(who("Ada", 1_000)).toBe("campmate");
    expect(who("Mal", 1_000)).toBe("rival");
    expect(who("Newcomer", 1_000)).toBe("stranger");
    expect(who(undefined, 1_000)).toBe("stranger");
  });
});

describe("social translators (affiliation, oxytocin moment, TPJ)", () => {
  it("affiliation need rises alone at night and drops to 0 beside a trusted campmate at a lit campfire", () => {
    const bonds = createBondStore({ Ada: { trust: 0.85, familiarity: 0.8, reciprocity: 1, lastSeen: 1_000 } });
    const [aff] = socialNeeds(1, bonds);
    const aloneNight = fakeState({ time: { isNight: true, lightLevel: 2, blockLight: 0 }, nearby: { players: [], blocks: [] } }, 5_000);
    const hearthWithAda = fakeState(
      {
        time: { isNight: true, lightLevel: 14, blockLight: 14 },
        nearby: {
          players: [{ id: "entity:2", type: "player", dist: 2, name: "Ada" }],
          blocks: [{ id: "pos:1,64,1", type: "campfire", dist: 2 }],
        },
      },
      6_000,
    );

    const ctx = { signal: () => undefined, target: 0, clock: null };
    expect(aff!.level(aloneNight, ctx)).toBe(1);
    expect(aff!.level(hearthWithAda, ctx)).toBe(0);
    expect(atHearthOf(minecraftDataOf(hearthWithAda)!)).toBe(true);
  });

  it("wires Minecraft state through oxytocin and TPJ into ws.social and thalamic views", () => {
    const store = createWorkspace();
    const bonds = createBondStore();
    const oxytocin = createOxytocinRegion({ bonds, moment: playerOxytocinMoment(bonds) });
    const tpj = createTpjRegion({ ...playerTpj(bonds) });

    const state = fakeState(
      {
        time: { isNight: true, lightLevel: 14, blockLight: 14 },
        self: { gaze: { id: "pos:1,64,1", yaw: 0, pitch: 0 } },
        nearby: {
          players: [{ id: "entity:2", type: "player", dist: 2, name: "Ada", heldItem: "cooked_beef", lookingAt: "pos:1,64,1" }],
          blocks: [{ id: "pos:1,64,1", type: "campfire", dist: 2 }],
          spoken: [{ speaker: "Ada", text: "share food", pointingAt: "pos:1,64,1", at: 9_800 }],
        },
      },
      10_000,
    );

    store.update(state, null);
    const sig = new AbortController().signal;
    oxytocin.run(store.viewFor("oxytocin"), sig);
    tpj.run(store.viewFor("tpj"), sig);

    expect(bonds.get("Ada", 10_000).reciprocity).toBe(0);
    expect(store.social()?.sharedTarget).toBe("pos:1,64,1");
    expect(store.social()?.jointGoal).toBeNull();

    // The same words can support a joint goal once a real exchange has built trust.
    bonds.recordAct("Ada", "received", 10_100);
    store.update({ ...state, timestamp: 10_200, tick: 1 }, null);
    oxytocin.run(store.viewFor("oxytocin"), sig);
    tpj.run(store.viewFor("tpj"), sig);
    expect(bonds.get("Ada", 10_200).reciprocity).toBe(1);
    expect(store.social()?.jointGoal).toMatchObject({ partner: "Ada", topic: "share" });

    const decorated = withSocial(state, store.social(), 1);
    expect((decorated.data as Record<string, unknown>).social).toBeDefined();
  });

  it("excludes unseen silent peers and blocks at dist 8 while keeping seen, touching (dist <= 2), and speaking peers", () => {
    const store = createWorkspace();
    const bonds = createBondStore();
    const readTpj = playerTpj(bonds).read;
    const readOxytocin = playerOxytocinMoment(bonds);

    const hiddenState = fakeState(
      {
        nearby: {
          players: [
            { id: "entity:1", type: "player", dist: 8, seen: false, name: "HiddenWallPeer" },
            { id: "entity:2", type: "player", dist: 5, seen: true, name: "SeenPeer" },
            { id: "entity:3", type: "player", dist: 2, seen: false, name: "ClosePeer" },
            { id: "entity:4", type: "player", dist: 8, seen: false, name: "SpeakingPeer" },
          ],
          blocks: [{ id: "pos:4,64,0", type: "campfire", dist: 4, seen: false }],
          spoken: [{ speaker: "SpeakingPeer", text: "hello there", pointingAt: null, at: 900 }],
        },
      },
      1_000,
    );

    store.update(hiddenState, null);
    const tpjInput = readTpj(store.viewFor("tpj"))!;
    expect(tpjInput.atHearth).toBe(false);
    expect(tpjInput.peers.map((p) => p.name)).toEqual(["SeenPeer", "ClosePeer", "SpeakingPeer"]);
    expect(readOxytocin(store.viewFor("oxytocin")).peers.map((p) => p.name)).toEqual(["SeenPeer", "ClosePeer", "SpeakingPeer"]);

    const seenCampfire = fakeState({ nearby: { blocks: [{ id: "pos:4,64,0", type: "campfire", dist: 4, seen: true }] } }, 1_500);
    expect(atHearthOf(minecraftDataOf(seenCampfire)!)).toBe(true);
  });

  it("infers vanilla-honest peer distress, drives bond-weighted care need, and pays prosocial dopamine on relief", () => {
    const bonds = createBondStore({
      Novice: { trust: 0.85, familiarity: 0.8, reciprocity: 0.5, lastSeen: 1_000 },
      Stranger: { trust: 0.15, familiarity: 0.1, reciprocity: 0, lastSeen: 1_000 },
    });
    const [, care] = socialNeeds(1, bonds, () => 0.8);
    const ctx = { signal: () => undefined, target: 0, clock: null };

    // Bonded novice visibly hurt (`trauma = 0.6`) and bare-handed (`heldItem: null`) raises equipped Elder's `care` need strongly.
    const hurtNovice = fakeState(
      {
        self: { foodItems: 4, inventory: { wooden_pickaxe: 2, cooked_beef: 4 } },
        nearby: {
          players: [{ id: "entity:2", type: "player", dist: 3, seen: true, name: "Novice", trauma: 0.6, heldItem: null, armorPieces: 0 }],
        },
      },
      2_000,
    );
    // Untrusted stranger with identical visible trauma barely registers on parochial `care`.
    const hurtStranger = fakeState(
      {
        self: { foodItems: 4, inventory: { wooden_pickaxe: 2, cooked_beef: 4 } },
        nearby: {
          players: [{ id: "entity:3", type: "player", dist: 3, seen: true, name: "Stranger", trauma: 0.6, heldItem: null, armorPieces: 0 }],
        },
      },
      2_000,
    );
    // After sharing food & a spare pickaxe and Novice eating (`trauma = 0.1`, `heldItem = "wooden_pickaxe"`), `care` drops!
    const relievedNovice = fakeState(
      {
        self: { foodItems: 3, inventory: { wooden_pickaxe: 1, cooked_beef: 3 } },
        nearby: {
          players: [{ id: "entity:2", type: "player", dist: 3, seen: true, name: "Novice", trauma: 0.1, heldItem: "wooden_pickaxe", armorPieces: 0 }],
        },
      },
      4_000,
    );

    const beforeCare = care!.level(hurtNovice, ctx) ?? 0;
    const strangerCare = care!.level(hurtStranger, ctx) ?? 0;
    const afterCare = care!.level(relievedNovice, ctx) ?? 0;

    expect(beforeCare).toBeGreaterThan(0.55);
    expect(strangerCare).toBeLessThan(0.2);
    expect(afterCare).toBeLessThan(0.15);
    expect(beforeCare - afterCare).toBeGreaterThan(0.4);
  });

  it("anneals developmentalMaturityOf smoothly from newborn juvenile (0) to experienced elder (~1)", async () => {
    const { developmentalMaturityOf } = await import("./needs.js");
    const newborn = developmentalMaturityOf(0, 0, 0);
    const mid = developmentalMaturityOf(20, 2, 1);
    const elder = developmentalMaturityOf(300, 15, 6);

    expect(newborn).toBe(0);
    expect(mid).toBeGreaterThan(0.35);
    expect(mid).toBeLessThan(0.75);
    expect(elder).toBeGreaterThan(0.95);
  });

  it("compiles watched trusted-peer multi-step sequences into motor Chunks via MirrorLearner while ignoring untrusted strangers", async () => {
    const { createChunks } = await import("@familiar/region-motor");
    const { createMirrorLearner } = await import("./mirror-imitation.js");
    const { playerConditions } = await import("./conditions.js");

    const store = createWorkspace();
    const bonds = createBondStore({
      Elder: { trust: 0.85, familiarity: 0.8, reciprocity: 0.5, lastSeen: 1_000 },
      Stranger: { trust: 0.1, familiarity: 0.05, reciprocity: 0, lastSeen: 1_000 },
    });
    const observedBatch: { actor: string; skill: string; targetKind?: string; doneWhen?: string; at: number }[] = [];
    const tpj = createTpjRegion({
      ...playerTpj(bonds, {
        maturity: () => 0, // newborn juvenile -> heightened imitation plasticity
        senses: { peerActions: () => observedBatch },
      }),
    });

    const chunks = createChunks();
    const conditions = playerConditions();
    const priorSeeded: string[] = [];
    const mirror = createMirrorLearner({
      chainableSkills: new Set(["harvest", "place_fixture", "craft_item"]),
      isValidCondition: (dw) => conditions.parse(dw) !== null,
      recordChain: (dw, links) => chunks.finished(dw, [...links]),
      seedSkillPrior: (skill) => priorSeeded.push(skill),
      maturity: () => 0,
    });

    const sig = new AbortController().signal;

    // 1. Untrusted stranger actions are filtered out by TPJ (`trust < 0.3`).
    observedBatch.splice(
      0,
      observedBatch.length,
      { actor: "Stranger", skill: "harvest", targetKind: "oak_log", doneWhen: "carrying 1 oak_log", at: 1_100 },
      { actor: "Stranger", skill: "place_fixture", targetKind: "crafting_table", doneWhen: "within 3 of crafting_table", at: 1_800 },
    );
    store.update(
      fakeState({ nearby: { players: [{ id: "entity:9", type: "player", dist: 4, seen: true, name: "Stranger" }] } }, 2_000),
      null,
    );
    tpj.run(store.viewFor("tpj"), sig);
    mirror.observe(store.viewFor("run-bot"));
    expect(chunks.entries()).toHaveLength(0);

    // 2. Trusted Elder demonstrates `harvest oak_log` -> `place_fixture` twice while juvenile Novice watches.
    observedBatch.splice(
      0,
      observedBatch.length,
      { actor: "Elder", skill: "harvest", targetKind: "oak_log", doneWhen: "carrying 1 oak_log", at: 3_100 },
      { actor: "Elder", skill: "place_fixture", targetKind: "crafting_table", doneWhen: "within 3 of crafting_table", at: 3_900 },
    );
    store.update(
      fakeState({ nearby: { players: [{ id: "entity:2", type: "player", dist: 4, seen: true, name: "Elder" }] } }, 4_000),
      null,
    );
    tpj.run(store.viewFor("tpj"), sig);
    mirror.observe(store.viewFor("run-bot"));

    observedBatch.splice(
      0,
      observedBatch.length,
      { actor: "Elder", skill: "harvest", targetKind: "oak_log", doneWhen: "carrying 1 oak_log", at: 16_000 },
      { actor: "Elder", skill: "place_fixture", targetKind: "crafting_table", doneWhen: "within 3 of crafting_table", at: 16_800 },
    );
    store.update(
      fakeState({ nearby: { players: [{ id: "entity:2", type: "player", dist: 4, seen: true, name: "Elder" }] } }, 17_000),
      null,
    );
    tpj.run(store.viewFor("tpj"), sig);
    mirror.observe(store.viewFor("run-bot"));

    expect(priorSeeded).toContain("harvest");
    expect(priorSeeded).toContain("place_fixture");
    const ready = chunks.ready();
    expect(ready.length).toBeGreaterThanOrEqual(1);
    expect(ready[0]).toMatchObject({
      doneWhen: "within 3 of crafting_table",
      links: [{ skill: "harvest", target: "nearest:oak_log" }, { skill: "place_fixture" }],
    });
  });

  it("learns block:cactus fear vicariously via amygdala when watching a peer get hurt without self losing health", async () => {
    const { createAmygdalaRegion, createAssociations } = await import("@familiar/region-amygdala");
    const { playerAmygdala } = await import("./player-amygdala.js");

    const store = createWorkspace();
    const associations = createAssociations();
    const harms: { cueKey: string; size: number; what: string; at: number }[] = [];
    const amygdala = playerAmygdala({
      bot: { entities: {}, registry: { entitiesByName: {}, foodsByName: {} } },
      store: associations,
      innateThreats: [],
      innateHurts: [],
      innateBadFoods: [],
      gut: { lastMeal: () => null, knowsBad: () => false },
      pain: { knows: () => false },
      threats: { isThreat: () => false, danger: () => 0, shoots: () => false },
      memory: { signs: () => [] },
      hostile: () => false,
      vicariousHarms: () => harms,
    });
    const region = createAmygdalaRegion(amygdala.options);
    const sig = new AbortController().signal;

    // Tick 1: Novice at 20/20 HP, nothing harmful known yet.
    store.update(fakeState({ self: { health: 20 } }, 1_000), null);
    region.run(store.viewFor("amygdala"), sig);
    expect(amygdala.knowsHurt("cactus")).toBe(false);

    // Tick 2: Novice still at 20/20 HP, but watches Elder get pricked by cactus!
    harms.push({ cueKey: "block:cactus", size: 0.6, what: "saw Elder hurt by cactus", at: 1_800 });
    store.update(
      fakeState(
        {
          self: { health: 20 },
          nearby: { players: [{ id: "entity:2", type: "player", dist: 4, seen: true, name: "Elder", trauma: 0.45 }] },
        },
        2_000,
      ),
      null,
    );
    region.run(store.viewFor("amygdala"), sig);

    expect(amygdala.knowsHurt("cactus")).toBe(true);
  });
});
