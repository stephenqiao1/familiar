import { expect, it } from "vitest";
import type { Candidate, Skill } from "@familiar/contracts";
import { createWorkspace } from "@familiar/core";
import { followUp, playerTpj, remainingWork, shortfall } from "@familiar/minecraft-brain";
import { createBondStore, createScorebook, DEFAULT_PATIENCE, DEFAULT_PERSONALITY } from "@familiar/neuromodulators";
import { createAssociations, harmOf } from "@familiar/region-amygdala";
import { createRootLexicon, createTpjRegion } from "@familiar/region-tpj";
import { fakeState, inView } from "../../../packages/minecraft-brain/src/state.test-helper.js";
import { cue, delayMs, experience } from "../scripts/experience.js";
import { createArbiter } from "./brain.js";

const last = 10_000_000;
const reserve = { item: "spruce_log", count: 8 };
const peer = { ...inView(), id: "entity:2", name: "Helper", type: "player", dist: 2 };
const harvest = { skill: "harvest", target: "nearest:spruce_log" };
const skills: Skill<null>[] = ["harvest", "share_food", "gather_at_hearth"].map(name => ({
  name, description: name, canRun: () => true, run: async () => ({ status: "done" }),
}));
const arbiter = () => createArbiter({ scorebook: createScorebook(), personality: DEFAULT_PERSONALITY,
  patience: DEFAULT_PATIENCE, skills, ctx: null });

it("learns independently and changes a later joint choice only for the partner who kept promises", async () => {
  for (const harm of [false, true]) for (const kept of [false, true]) {
    const history = experience("Learner", peer.name, harm, kept, last);
    const bonds = createBondStore(history.bonds.entries());
    const associations = createAssociations(history.associations.entries());
    const [first, second, third] = history.trajectory;
    expect(first!.trust).toBe(kept ? 0.48 : 0);
    if (kept) expect(third!.trust).toBeGreaterThan(second!.trust);
    expect(bonds.get(peer.name).commitments?.map(c => c.status)).toEqual(Array(3).fill(kept ? "kept" : "broken"));
    const later = last + delayMs;
    const fear = harmOf(associations.get(cue), null, later);
    if (harm) {
      expect(second!.fear).toBeGreaterThan(first!.fear);
      expect(third!.fear).toBeGreaterThan(second!.fear);
      expect(fear).toBeLessThan(third!.fear);
      expect(fear).toBeGreaterThan(0.6);
    } else expect(fear).toBe(0);
    expect(harmOf(associations.get("kind:sheep"), null, later)).toBe(0);
    const invite = async (name: string, now: number) => {
      const store = createWorkspace(), ws = store.viewFor("obligation");
      const target = "pos:3,63,0";
      store.update(fakeState({
        self: { inventory: { spruce_log: 8 }, reserve, demand: [reserve] },
        nearby: { players: [{ ...peer, name, lookingAt: target }],
          blocks: [{ ...inView(), id: target, type: "campfire", dist: 3 }],
          spoken: [{ speaker: name, text: "hearth", pointingAt: target, at: now }] },
      }, now), null);
      const tpj = createTpjRegion({ ...playerTpj(bonds), lexicon: createRootLexicon() });
      await tpj.run(store.viewFor("tpj"), new AbortController().signal);
      const votes = followUp(ws, () => true, bonds, "Learner").map(p => ({ ...p, layer: 1, region: "obligation" }));
      return arbiter().choose!(votes, store.viewFor("arbiter")).winner?.action;
    };
    expect(await invite(peer.name, later)).toEqual(kept ? { skill: "gather_at_hearth", target: "pos:3,63,0" } : undefined);
    expect(await invite("Stranger", later)).toBeUndefined();
    expect(await invite(peer.name, last + 24 * 3600_000)).toBeUndefined();
  }
});

it("revalues the same harvest as the shortfall closes, a delivery competes, and stock is spent", () => {
  const bonds = createBondStore();
  bonds.recordPromise({ promisor: "Learner", promisee: peer.name, topic: "bread", createdAt: 1000, dueAt: 9000 });
  const decide = (logs: number, reachable: boolean, required = reserve.count) => {
    const inventory = { spruce_log: logs, bread: 4 };
    const store = createWorkspace(), ws = store.viewFor("arbiter");
    const want = { ...reserve, count: required };
    store.update(fakeState({ self: { reserve, inventory, demand: [want] }, nearby: { players: [peer] } }, 6000), null);
    const votes: Candidate[] = [{ action: harvest, region: "instinct", urgency: 0.8, layer: 1, reason: "timber" }];
    for (const p of followUp(ws, name => name === "share_food" && reachable, bonds, "Learner"))
      votes.push({ ...p, region: "obligation", layer: 1 });
    const winner = arbiter().choose!(votes, ws).winner;
    return [shortfall(inventory, want), remainingWork(skills[0]!, harvest.target, ws), winner?.action];
  };
  const gift = { skill: "share_food", target: peer.id };
  expect(decide(0, true)).toEqual([8, 1, harvest]);
  expect(decide(7, true)).toEqual([1, 1 / 8, gift]);
  expect(decide(7, false)).toEqual([1, 1 / 8, harvest]);
  expect(decide(8, true)).toEqual([0, 0, gift]);
  expect(decide(8, false)).toEqual([0, 0, undefined]);
  expect(decide(8, false, 10)).toEqual([2, 0.2, harvest]);
  expect(decide(7, false)).toEqual([1, 1 / 8, harvest]);
});

it("acknowledges a concurrent glance once without crediting main work or hiding a new invitation", async () => {
  const { bonds } = experience("Learner", peer.name, false, true, last);
  const target = "pos:1,63,5";
  const store = createWorkspace();
  const extras = { lastSideLook: { target, at: last } };
  const tpj = createTpjRegion({ ...playerTpj(bonds, extras), lexicon: createRootLexicon() });
  const look = async (offset: number, invited = false) => {
    const now = last + delayMs + offset;
    store.update(fakeState({ nearby: {
      players: [{ ...peer, lookingAt: target }],
      spoken: invited ? [{ speaker: peer.name, text: "gather", pointingAt: target, at: now }] : [],
    } }, now), null);
    const out = await tpj.run(store.viewFor("tpj"), new AbortController().signal);
    return out.proposals[0]?.action;
  };
  const action = { skill: "look_at", target };
  expect(await look(0)).toEqual(action);
  extras.lastSideLook = { target: "entity:3", at: last + delayMs + 10 };
  expect(await look(20)).toEqual(action);
  extras.lastSideLook = { target, at: last + delayMs + 30 };
  expect(await look(40)).toBeUndefined();
  expect(await look(5000)).toBeUndefined();
  expect(store.viewFor("motor").recentEvents).toEqual([]);
  expect(await look(6000, true)).toEqual(action);
});
