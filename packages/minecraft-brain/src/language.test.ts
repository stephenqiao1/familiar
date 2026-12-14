import { describe, expect, it } from "vitest";
import { createWorkspace } from "@familiar/core";
import { createBondStore } from "@familiar/neuromodulators";
import { createGroundedLexicon, createLanguageRegion } from "@familiar/region-language";
import { comprehendUtterances, createBroca, formulateSpeech } from "@familiar/region-language";
import { playerLanguage, withLanguage } from "./language.js";
import { fakeState, inView } from "./state.test-helper.js";

describe("playerLanguage & withLanguage", () => {
  it("gates hostiles, blocks and peers by isPerceived / <= 24m earshot so occluded mobs never trigger threat warnings", () => {
    const store = createWorkspace();
    const bonds = createBondStore({
      Ada: { trust: 0.85, familiarity: 0.8, reciprocity: 0.7, lastSeen: 1_000 },
      VoiceOnly: { trust: 0.65, familiarity: 0.4, reciprocity: 0.2, lastSeen: 1_000 },
    });
    const readLang = playerLanguage(bonds).read;

    // Occluded zombie behind a stone wall (`seen: false`, dist 8) + silent hidden peer (`seen: false`, dist 9)
    // + out-of-earshot peer (`dist: 28`) vs audible speaking peer (`dist: 12, seen: false`) & seen peer (`Ada`).
    const walledState = fakeState(
      {
        self: {
          position: { x: 0, y: 64, z: 0 },
          gaze: { id: null, yaw: 0, pitch: 0 },
          inventory: { rotten_flesh: 6, spider_eye: 4 },
        },
        nearby: {
          mobs: [
            { id: "entity:10", type: "zombie", dist: 8, hostile: true, reachable: false, seen: false, bearing: { side: "ahead", angle: 0 }, closing: 0 },
          ],
          blocks: [
            { id: "pos:0,64,-6", type: "iron_ore", dist: 6, seen: false, bearing: { side: "ahead", angle: 0 }, closing: 0 },
          ],
          players: [
            { id: "entity:2", type: "player", dist: 4, name: "Ada", ...inView() },
            { id: "entity:3", type: "player", dist: 9, name: "HiddenSilent", seen: false, bearing: { side: "behind", angle: 180 }, closing: 0 },
            { id: "entity:4", type: "player", dist: 12, name: "VoiceOnly", seen: false, bearing: { side: "left", angle: 90 }, closing: 0 },
            { id: "entity:5", type: "player", dist: 28, name: "FarPeer", ...inView() },
          ],
          spoken: [
            { speaker: "VoiceOnly", text: "hello camp", pointingAt: "pos:0,64,-6", at: 4_800 },
          ],
        },
      },
      5_000,
    );

    store.update(walledState, null);
    const input = readLang(store.viewFor("language"))!;

    // Occluded zombie behind wall MUST NOT produce a threat warning!
    expect(input.threat).toBeNull();
    // Occluded iron_ore MUST NOT be in perceived OR resolved via pointingAtKind!
    expect(input.perceived).toEqual([]);
    expect(input.utterances[0]).toMatchObject({
      speaker: "VoiceOnly",
      pointingAt: null,
      pointingAtKind: null,
    });
    // Only perceived/audible peers within <= 24 blocks count in earshot.
    expect(input.peersInEarshot).toBe(2);
    expect(input.peers?.map((p) => p.name)).toEqual(["Ada", "VoiceOnly"]);
    // Harmful foods (rotten_flesh, spider_eye) MUST NOT be offered as surplusFood.
    expect(input.surplusFood).toBeNull();
  });

  it("resolves pointingAtKind for perceived blocks, mobs and players, computes cardinal directions, and dresses thalamic views", () => {
    const store = createWorkspace();
    const bonds = createBondStore({
      Ada: { trust: 0.85, familiarity: 0.9, reciprocity: 0.75, lastSeen: 1_000 },
    });
    const lexicon = createGroundedLexicon();
    const region = createLanguageRegion({
      ...playerLanguage(bonds),
      lexicon,
    });

    store.viewFor("prefrontal").setGoal({
      text: "Gather iron for camp",
      watchFor: ["iron_ore"],
      steps: [{ text: "spot iron ore", skill: "idle" }],
      reason: "test",
    });

    // Bot at (10, 64, 10) facing East (`yaw = 270`):
    // - Zombie straight ahead (`angle: 0`) -> East (`270 + 0 = 270`)
    // - Skeleton to the left (`angle: 90`) -> North (`270 + 90 = 360 -> 0`)
    // - Creeper behind (`angle: 180`, with `lastSeen` so perceived) -> West (`270 + 180 = 450 -> 90`)
    // - Iron ore at `pos:10,64,15` (`+z` from 10,64,10) -> South
    const state = fakeState(
      {
        self: {
          position: { x: 10, y: 64, z: 10 },
          gaze: { id: "pos:10,64,15", yaw: 270, pitch: 0 },
          foodItems: 4,
          inventory: { cooked_beef: 4, rotten_flesh: 5 },
        },
        nearby: {
          mobs: [
            { id: "entity:20", type: "zombie", dist: 6, hostile: true, reachable: true, ...inView({ bearing: { side: "ahead", angle: 0 } }) },
            { id: "entity:21", type: "skeleton", dist: 9, hostile: true, reachable: true, ...inView({ bearing: { side: "left", angle: 90 } }) },
          ],
          blocks: [
            { id: "pos:10,64,15", type: "iron_ore", dist: 5, ...inView({ bearing: { side: "right", angle: -90 } }) },
          ],
          players: [
            { id: "entity:2", type: "player", dist: 3, name: "Ada", lookingAt: "pos:10,64,15", ...inView() },
          ],
          spoken: [
            { speaker: "Ada", text: "Look, gleaming_ore here!", pointingAt: "pos:10,64,15", at: 9_600 },
            { speaker: "Ada", text: "Watch zombie!", pointingAt: "entity:20", at: 9_650 },
            { speaker: "Ada", text: "Hello friend", pointingAt: "entity:2", at: 9_700 },
          ],
        },
      },
      10_000,
    );

    store.update(state, null);
    const raw = playerLanguage(bonds).read(store.viewFor("language"))!;

    expect(raw.utterances.map((u) => u.pointingAtKind)).toEqual(["iron_ore", "zombie", "player"]);
    expect(raw.sharedTarget).toBe("pos:10,64,15");
    expect(raw.sharedKind).toBe("iron_ore");
    expect(raw.threat).toEqual({ id: "entity:20", kind: "zombie", direction: "east" });
    expect(raw.spottedWatch).toEqual({ id: "pos:10,64,15", kind: "iron_ore", direction: "south" });
    expect(raw.surplusFood).toEqual({ kind: "cooked_beef", count: 4 });

    // Check north & west cardinal angles as well
    const northWestState = fakeState(
      {
        self: { position: { x: 0, y: 64, z: 0 }, gaze: { id: null, yaw: 0, pitch: 0 } },
        nearby: {
          mobs: [{ id: "entity:30", type: "creeper", dist: 7, hostile: true, reachable: true, ...inView({ bearing: { side: "left", angle: 90 } }) }],
        },
      },
      11_000,
    );
    store.update(northWestState, null);
    expect(playerLanguage(bonds).read(store.viewFor("language"))!.threat).toEqual({
      id: "entity:30",
      kind: "creeper",
      direction: "west",
    });

    const northState = fakeState(
      {
        self: { position: { x: 0, y: 64, z: 0 }, gaze: { id: null, yaw: 180, pitch: 0 } },
        nearby: {
          mobs: [{ id: "entity:31", type: "spider", dist: 5, hostile: true, reachable: true, seen: false, lastSeen: { msAgo: 400, at: { x: 0, y: 64, z: -5 } }, bearing: { side: "behind", angle: 180 }, closing: 0 }],
        },
      },
      11_500,
    );
    store.update(northState, null);
    expect(playerLanguage(bonds).read(store.viewFor("language"))!.threat).toEqual({
      id: "entity:31",
      kind: "spider",
      direction: "north",
    });

    // Run full region on `state` and verify `withLanguage` view dressing
    store.update(state, null);
    const out = region.run(store.viewFor("language"), new AbortController().signal);
    expect("proposals" in out && out.proposals[0]?.action).toMatchObject({ skill: "speak" });
    expect(lexicon.resolve("gleaming")?.referent).toBe("iron_ore");

    const reading = store.language();
    expect(reading).not.toBeNull();
    expect(withLanguage(state, reading, 0)).toBe(state);
    const dressed = withLanguage(state, reading, 1);
    const langSummary = (dressed.data as Record<string, unknown>).language as Record<string, unknown>;
    expect(langSummary).toBeDefined();
    expect(langSummary.line).toContain("vocab");
    expect(Array.isArray(langSummary.heard)).toBe(true);
    expect(typeof langSummary.innerSpeech).toBe("string");
  });
});

describe("a thing needed, said to campmates", () => {
  const stateWith = (players: { name: string; dist: number }[]) =>
    fakeState({ self: { position: { x: 0, y: 64, z: 0 }, gaze: { id: null, yaw: 0, pitch: 0 } }, nearby: { players: players.map((p, i) => ({ id: `entity:${i + 2}`, type: "player", ...p, ...inView() })) } }, 10_000);
  const bonds = () => createBondStore({ Ada: { trust: 0.8, familiarity: 0.8, reciprocity: 0.7, lastSeen: 1_000 }, Rogue: { trust: 0.1, familiarity: 0.2, reciprocity: 0, lastSeen: 1_000 } });

  it("is said to trusted campmates within earshot, once for each gathering of them, and not to others", () => {
    const read = playerLanguage(bonds(), "Bea", { toAskFor: () => ["coal_ore"] }).read;
    const reportsTo = (players: { name: string; dist: number }[]) => {
      const store = createWorkspace();
      store.update(stateWith(players), null);
      return [read(store.viewFor("language"))?.displacedReport ?? []].flat();
    };
    expect(reportsTo([{ name: "Ada", dist: 5 }])).toMatchObject([{ key: "ask:coal_ore>Ada", words: ["need", "coalore"], speechAct: "request" }]);
    expect(reportsTo([{ name: "Rogue", dist: 5 }])).toEqual([]);
    expect(reportsTo([{ name: "Ada", dist: 40 }])).toEqual([]);
  });

  it("is said again when the words were never got out", () => {
    const lexicon = createGroundedLexicon();
    const broca = createBroca();
    const input = (now: number, didSpeak: boolean) => ({ now, strength: 1, peersInEarshot: 1, peers: [{ name: "Ada", dist: 5, trust: 0.8 }], comprehended: [], lexicon, displacedReport: [{ key: "k", words: ["need", "coal"], speechAct: "request" as const, reason: "" }], didSpeak: () => didSpeak });
    expect(broca.formulate(input(20_000, false)).utterance).not.toBeNull();
    expect(broca.formulate(input(22_000, false)).utterance).toBeNull(); // the wait ran out, unsaid
    expect(broca.formulate(input(40_000, false)).utterance?.text).toBe("need coal");
    expect(broca.formulate(input(40_500, true)).utterance).toBeNull(); // said
    expect(broca.formulate(input(60_000, false)).utterance).toBeNull();
  });
});
