import { afterEach, expect, it, vi } from "vitest";
import type { Candidate, Skill } from "@familiar/contracts";
import { createWorkspace } from "@familiar/core";
import { EchoEngine, EchoPlanner } from "@familiar/engine-echo";
import { createMemory } from "@familiar/memory";
import { createChestMemory } from "@familiar/minecraft";
import {
  createBondStore, createNoveltyMemory, createPersistence, createScorebook,
  DEFAULT_FOCUS, DEFAULT_NORADRENALINE, DEFAULT_PATIENCE, DEFAULT_PERSONALITY,
} from "@familiar/neuromodulators";
import { createAssociations, DEFAULT_AMYGDALA } from "@familiar/region-amygdala";
import { DEFAULT_BRAINSTEM } from "@familiar/region-brainstem";
import { fakeState, inView, type StatePatch } from "../../../packages/minecraft-brain/src/state.test-helper.js";
import { copyOnRead, traceReaders } from "../scripts/trace-readers.js";
import { createArbiter, createBrain } from "./brain.js";

afterEach(() => vi.useRealTimers());

const peer = { ...inView(), id: "entity:2", name: "Ada", type: "campmate", dist: 2 };
const reserve = { item: "spruce_log", count: 3 };
const harvest = { skill: "harvest", target: "nearest:spruce_log" } as const;

// Hold the world, time and policy fixed. Compare a normal vote with the
// counterfactual where a local reserve proposal replaces the fast decision.
async function play(mode: "copy" | "share" | "trace" | "replaceStart" | "replaceAlternative") {
  vi.useFakeTimers();
  vi.setSystemTime(100_000);
  const store = createWorkspace();
  if (mode === "copy") copyOnRead(store);
  const ws = store.viewFor("prefrontal");
  const audit = mode === "trace" ? traceReaders(store) : undefined;
  const bonds = createBondStore();
  let choice = "harvest";
  const skills: Skill<null>[] = ["idle", "harvest", "go_to", "share_food", "surface", "flee", "attack", "look_at"].map(name => ({
    name, description: name, canRun: () => true, reflexOnly: name === "surface",
    run: async () => ({ status: "done" }),
  }));
  let fearful = false;
  const parts = {
    skills, ctx: null, selfName: "Ben", bonds,
    engine: new EchoEngine({ choose: () => [choice] }), planner: new EchoPlanner(),
    acquire: () => harvest, scorebook: createScorebook(), novelty: createNoveltyMemory(),
    memory: createMemory(), storage: { chests: createChestMemory(), baseChest: null },
    personality: DEFAULT_PERSONALITY, patience: DEFAULT_PATIENCE, focus: DEFAULT_FOCUS,
    brainstem: DEFAULT_BRAINSTEM, noradrenaline: DEFAULT_NORADRENALINE,
    amygdala: {
      store: createAssociations({ wolf: { harm: 0.9, good: 0, sure: 1, at: Date.now() } }),
      settings: DEFAULT_AMYGDALA, outcomes: () => [],
      cues: () => fearful ? [{ key: "wolf", salience: 1 }] : [],
    },
    persistence: createPersistence({ patience: () => 0.5, chanceOf: () => 0.5, strength: 1 }),
  };
  const regions = createBrain(parts).filter(r => !r.everyMs);
  const arbiter = createArbiter(parts);
  const signal = new AbortController().signal;
  async function tick(patch: StatePatch = {}, replace = false) {
    vi.advanceTimersByTime(500);
    store.update(fakeState({ ...patch, self: { reserve, demand: [reserve], ...patch.self } }, Date.now()), null);
    const votes: Candidate[] = [];
    for (const region of regions) {
      if (replace && region.name === "instinct") {
        const [vote, other] = votes.filter(v => v.region === "obligation");
        const action = vote?.action;
        if (vote && !other && action && "skill" in action && action.skill === harvest.skill &&
            action.target === harvest.target && !ws.goal?.protected && !ws.needs?.desperate &&
            !patch.nearby?.spoken?.length && !patch.nearby?.mobs?.some(m => m.hostile) &&
            (patch.self?.inventory?.spruce_log ?? 0) < reserve.count &&
            !votes.some(v => v !== vote && v.urgency >= vote.urgency)) continue;
      }
      const out = await region.run(store.viewFor(region.name), signal);
      votes.push(...out.proposals.map(p => ({ ...p, region: region.name, layer: region.layer })));
    }
    const result = arbiter.choose!(votes, store.viewFor("arbiter"));
    return structuredClone({ ...result, votes, signals: ws.signals, feeling: ws.feeling, attended: ws.attended,
      needs: ws.needs, goal: ws.goal, social: ws.social, wants: ws.wants, damped: ws.damped,
      instinct: ws.view("instinct"), planner: ws.view("prefrontal") });
  }
  const start = await tick({}, mode === "replaceStart");
  choice = "go_to";
  const alternative = await tick({}, mode === "replaceAlternative");
  ws.setGoal({ text: "meet Ada", protected: true, steps: [{ text: "meet", skill: "go_to", target: peer.id }], reason: "new task" });
  const changed = await tick({ nearby: { players: [peer] } });
  ws.clearGoal();
  choice = "harvest";
  const air = await tick({ self: { inWater: true, air: 1 } });
  fearful = true;
  const learned = await tick({ nearby: { mobs: [{ ...inView(), id: "entity:1", type: "wolf", hostile: false, reachable: true, dist: 8 }] } });
  fearful = false;
  const danger = await tick({ nearby: { mobs: [{ ...inView(), id: "entity:1", type: "husk", hostile: true, reachable: true, dist: 2 }] } });
  const met = await tick({ self: { inventory: { spruce_log: 3 } } });
  bonds.recordPromise({ promisor: "Ben", promisee: peer.name, topic: "bread", createdAt: Date.now() - 5000, dueAt: Date.now() + 600 });
  const delivery = await tick({ self: { inventory: { spruce_log: 2, bread: 4 }, foodItems: 4 },
    nearby: { players: [peer], spoken: [{ speaker: peer.name, text: "help food", pointingAt: null, at: Date.now() }] } });
  if (audit) {
    for (const edge of ["insula,fear,amygdala", "noradrenaline,fear,amygdala", "thalamus,focus,acetylcholine",
      "thalamus,@attended,workspace", "thalamus,@feeling,workspace", "obligation,@needs,workspace",
      "arbiter,dopamine,dopamine", "arbiter,threat,brainstem", "instinct,search,noradrenaline"])
      expect(audit.reads.get(edge), edge).toBeGreaterThan(0);
    expect(audit.counts.snapshots).toBeLessThan(audit.counts.gets);
  }
  return { start, alternative, changed, air, learned, danger, met, delivery };
}

it("keeps attention, emotion, reserve work and competition unchanged across publications", async () => {
  const before = await play("copy");
  const after = await play("share");
  expect(after).toEqual(before);
  expect(await play("trace")).toEqual(before);
  expect(after.start.votes).toContainEqual(expect.objectContaining({ region: "obligation", action: harvest }));
  expect(after.air.winner?.action).toMatchObject({ skill: "surface" });
  expect(after.learned.signals.fear?.value).toBeGreaterThan(0);
  expect(after.learned.signals.threat?.value).toBe(0);
  expect(after.danger.signals.fear?.value).toBe(0);
  expect(after.danger.signals.threat?.value).toBeGreaterThan(0);
  for (const t of [after.changed, after.air, after.danger, after.met])
    expect(t.votes.some(v => v.region === "obligation")).toBe(false);
  expect(after.delivery.votes).toContainEqual(expect.objectContaining({ region: "obligation", action: { skill: "share_food", target: peer.id } }));
});

it("does not treat the availability of reserve work as proof of the fast reader's choice", async () => {
  const full = await play("share");
  const first = await play("replaceStart");
  const second = await play("replaceAlternative");
  expect(full.start.winner?.action).toEqual({ skill: "harvest" });
  expect(first.start.winner?.action).toEqual(harvest);
  expect(second.start).toEqual(full.start);
  expect(full.alternative.winner?.action).toEqual({ skill: "go_to" });
  expect(second.alternative.winner?.action).toEqual(harvest);
});
