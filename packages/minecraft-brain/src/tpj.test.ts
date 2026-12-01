import { describe, expect, it } from "vitest";
import { createWorkspace } from "@familiar/core";
import { createBondStore, createOxytocinRegion } from "@familiar/neuromodulators";
import { createTpjRegion } from "@familiar/region-tpj";
import { socialNeeds } from "./needs.js";
import { fakeState } from "./state.test-helper.js";
import { atHearthOf, playerOxytocinMoment, playerTpj, withSocial } from "./tpj.js";
import { minecraftDataOf } from "./read-state.js";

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

    expect(bonds.trustOf("Ada", 10_000)).toBeGreaterThan(0.25);
    expect(store.social()?.sharedTarget).toBe("pos:1,64,1");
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
});
