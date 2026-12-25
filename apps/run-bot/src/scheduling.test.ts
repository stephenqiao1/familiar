import { afterEach, expect, it, vi } from "vitest";
import type { Skill, TickLog } from "@familiar/contracts";
import { createBrainLoop, createWorkspace } from "@familiar/core";
import { EchoEngine, EchoPlanner } from "@familiar/engine-echo";
import { createMemory } from "@familiar/memory";
import { createChestMemory } from "@familiar/minecraft";
import {
  createBondStore, createNoveltyMemory, createPersistence, createScorebook,
  DEFAULT_FOCUS, DEFAULT_NORADRENALINE, DEFAULT_PATIENCE, DEFAULT_PERSONALITY,
} from "@familiar/neuromodulators";
import { DEFAULT_BRAINSTEM } from "@familiar/region-brainstem";
import { fakeState, inView, type StatePatch } from "../../../packages/minecraft-brain/src/state.test-helper.js";
import { copyOnRead } from "../scripts/trace-readers.js";
import { createArbiter, createBrain } from "./brain.js";

afterEach(() => vi.useRealTimers());

// Use the actual scheduler. Only the external planner is replaced by goal
// changes at fixed ticks, so both runs receive the same decisions and times.
async function exercise(scheduled: boolean, reference = false) {
  vi.useFakeTimers();
  vi.setSystemTime(1_700_000_000_000);
  const workspace = createWorkspace();
  if (reference) copyOnRead(workspace);
  const ws = workspace.viewFor("prefrontal");
  const skills: Skill<null>[] = ["idle", "eat", "surface", "look_at", "speak", "go_to"].map(name => ({
    name, description: name, canRun: () => true, reflexOnly: name === "surface",
    run: async () => ({ status: "done" }),
  }));
  const bonds = createBondStore();
  const parts = {
    engine: new EchoEngine(), planner: new EchoPlanner(), skills, ctx: null, scorebook: createScorebook(),
    novelty: createNoveltyMemory(), bonds, selfName: "Ben",
    memory: createMemory(), storage: { chests: createChestMemory(), baseChest: null },
    personality: DEFAULT_PERSONALITY, patience: DEFAULT_PATIENCE, focus: DEFAULT_FOCUS,
    brainstem: DEFAULT_BRAINSTEM, noradrenaline: DEFAULT_NORADRENALINE,
    persistence: createPersistence({ patience: () => 0.5, chanceOf: () => 0.5, strength: 1 }),
  };
  const regions = createBrain(parts).filter(r => !r.everyMs);
  if (!scheduled) for (const region of regions) delete region.inputs;
  const logs: TickLog[] = [];
  const readings: unknown[] = [];
  function scene(t: number): StatePatch {
    if (t === 5) return { self: { inWater: true, air: 1 } };
    if (t === 7) return { self: { food: 7, foodItems: 1, inventory: { bread: 1 } } };
    if (t === 10) ws.setGoal({ text: "visit home", reason: "test", steps: [{ text: "return", skill: "go_to" }] });
    if (t === 13) ws.clearGoal();
    if (t === 31) return { nearby: { signs: [{ id: "sign", text: "danger here", position: { x: 2, y: 63, z: 0 }, dist: 2 }] } };
    if (t >= 50 && t <= 53) return { nearby: {
      players: [{ ...inView(), id: "entity:2", name: "Ada", type: "campmate", dist: 2 }],
      spoken: t === 50 ? [{ speaker: "Ada", text: "help food", pointingAt: null, at: Date.now() }] : [],
    } };
    if (t >= 80 && t < 85) return { time: { isNight: true, lightLevel: 0 }, self: { asleep: true } };
    if (t === 85) return { self: { asleep: true, inWater: true, air: 1 } };
    return {};
  }
  const loop = createBrainLoop({
    workspace, regions, arbiter: createArbiter(parts),
    getState: () => ({ ...fakeState(scene(logs.length), Date.now()), tick: logs.length }),
    onAction: () => {},
    onError: e => { throw e; },
    logger: { log(t) {
      logs.push(t);
      // Publication times and region durations may change. Compare the
      // actual inputs to subsequent decisions, including both reader views.
      readings.push(structuredClone({
        alongside: t.alongside, wants: ws.wants, damped: ws.damped,
        votes: t.regions.flatMap(r => r.proposals.map(p => [r.region, p])),
        winner: t.winner, action: t.action, goal: t.goal, needs: ws.needs,
        social: ws.social, language: ws.language, feeling: ws.feeling, attended: ws.attended,
        signals: Object.fromEntries(Object.entries(t.signals).map(([k, v]) => [k, [v.source, v.value]])),
        ports: Object.fromEntries(Object.entries(ws.cortex).map(([k, v]) => [k, [v.up, v.feedback, v.ask]])),
        instinct: ws.view("instinct"), planner: ws.view("prefrontal"), bonds: bonds.entries(),
      }));
    } },
  });
  loop.start();
  await vi.advanceTimersByTimeAsync(90 * 500);
  await loop.stop();
  expect(logs).toHaveLength(90);
  expect(logs.flatMap(t => t.regions.filter(r => r.error))).toEqual([]);
  return { logs, readings };
}

it("preserves the foreground brain across silence, danger, goals, speech, decay, sleep and waking", async () => {
  const control = await exercise(false);
  const { logs, readings } = await exercise(true);
  for (const [i, sample] of readings.entries()) expect(sample, `tick ${i}`).toEqual(control.readings[i]);
  const skipped = (tick: number) => logs[tick]!.regions.filter(r => r.trace?.skipped === "unchanged inputs").map(r => r.region);
  expect(skipped(3)).toEqual(expect.arrayContaining(["obligation", "oxytocin", "language", "tpj", "prefrontal-hold", "motor"]));
  for (const t of [5, 85]) expect(logs[t]!.winner).toMatchObject({ region: "reflex", action: { skill: "surface" } });
  expect(skipped(7)).not.toContain("obligation");
  expect(logs[10]!.regions.find(r => r.region === "motor")!.proposals[0]?.action).toMatchObject({ skill: "go_to" });
  expect(logs[13]!.regions.find(r => r.region === "motor")!.proposals).toEqual([]);
  const inner = (tick: number) => logs[tick]!.signals.inner_speech!.value;
  expect(inner(14)).toBeGreaterThan(inner(20));
  expect(inner(20)).toBeGreaterThan(0);
  expect(inner(26)).toBe(0);
  expect(logs[31]!.signals.comprehension!.value).toBeGreaterThan(0);
  expect(logs[31]!.regions.find(r => r.region === "tpj")!.trace?.heard).toBeTruthy();
  expect(logs[50]!.signals.care_demand!.value).toBeGreaterThan(0);
  expect(logs[54]!.signals.care_demand!.value).toBe(0);
  expect(skipped(83)).toContain("sensory");
  expect(skipped(85)).not.toContain("sensory");
});

it("preserves all 90 scheduled decisions and reader inputs when sharing published maps", async () => {
  const before = await exercise(true, true);
  const after = await exercise(true);
  expect(after.readings).toEqual(before.readings);
});
