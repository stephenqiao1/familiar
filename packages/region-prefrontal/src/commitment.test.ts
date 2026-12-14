// Commitment: a plan is given time to act before the planner is asked again, longer the less asking has got done.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Plan, Planner, Step } from "@familiar/contracts";
import { createWorkspace } from "@familiar/core";
import { createCommitment, REST_MS, restFor, STEP_TOOK_MS } from "./commitment.js";
import { createPrefrontalRegion, fruitlessNote, type PrefrontalOptions } from "./prefrontal-region.js";

const signal = new AbortController().signal;
const walk: Step = { text: "walk to the chest", skill: "go_to", target: "pos:1,2,3", doneWhen: "within 3 of chest" };
const chop: Step = { text: "chop a tree", skill: "harvest", target: "nearest:log", doneWhen: "carrying 4 log" };
const plan: Plan = { goal: "g", steps: [walk, chop], reason: "" };

function setUp(more: Partial<PrefrontalOptions> = {}, plans: (Plan | Error)[] = [plan]) {
  let calls = 0;
  const planner: Planner = {
    name: "fixed",
    plan: async () => {
      const next = plans[Math.min(calls++, plans.length - 1)]!;
      if (next instanceof Error) throw next;
      return next;
    },
  };
  const store = createWorkspace();
  const ws = store.viewFor("prefrontal");
  const region = createPrefrontalRegion({ planner, describe: () => "s", wake: () => true, commitment: 1, checkable: (s) => s.doneWhen !== undefined, ...more });
  return { store, ws, region, calls: () => calls, due: () => region.dueNow!(ws), plan: () => region.run(ws, signal) };
}

beforeEach(() => void vi.useFakeTimers({ now: 1_000_000 }));
afterEach(() => void vi.useRealTimers());

describe("the rest after an answer that got nothing done", () => {
  it("is 5 s, doubling for each in a row, up to 80 s", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 20].map(restFor)).toEqual([0, 5_000, 10_000, 20_000, 40_000, 80_000, 80_000, 80_000]);
  });

  it("a planner wanted all the time is asked less and less while no step gets finished", async () => {
    const p = setUp();
    expect(p.due()).toBe(true);
    await p.plan();
    // The waits between one answer and the next time it may be asked.
    const waits: number[] = [];
    for (let i = 0; i < 6; i++) {
      let waited = 0;
      while (!p.due()) {
        vi.advanceTimersByTime(1000);
        waited += 1000;
      }
      waits.push(waited);
      await p.plan();
    }
    expect(waits).toEqual([5_000, 10_000, 20_000, 40_000, 80_000, 80_000]);
    expect(p.calls()).toBe(7);
  });

  it("a plan in its usual turn rests too, and says so", async () => {
    const p = setUp();
    await p.plan();
    const { trace } = await p.plan();
    expect(trace).toEqual({ resting: { ms: REST_MS.first, fruitless: 1 } });
    expect(p.calls()).toBe(1);
  });

  it("a finished step ends the run: the planner may be asked at once", async () => {
    const p = setUp();
    await p.plan();
    vi.advanceTimersByTime(REST_MS.first);
    await p.plan();
    expect(p.due()).toBe(false);
    // The step under way is finished after a while at it.
    vi.advanceTimersByTime(STEP_TOOK_MS);
    p.ws.finishStep();
    expect(p.due()).toBe(true);
    await p.plan();
    // And the run starts again from the first rest.
    expect(p.due()).toBe(false);
    vi.advanceTimersByTime(REST_MS.first);
    expect(p.due()).toBe(true);
  });

  it("a step that was true the moment it began is not progress", async () => {
    const p = setUp();
    await p.plan();
    expect(p.due()).toBe(false);
    p.ws.finishStep();
    expect(p.due()).toBe(false);
    vi.advanceTimersByTime(REST_MS.first);
    expect(p.due()).toBe(true);
  });

  it("a step finished while the planner was thinking counts for the answer before", async () => {
    let finish: (() => void) | null = null;
    const p = setUp();
    await p.plan();
    expect(p.due()).toBe(false);
    vi.advanceTimersByTime(REST_MS.first);
    const slow: Planner = { name: "slow", plan: async () => (finish?.(), plan) };
    const region = createPrefrontalRegion({ planner: slow, describe: () => "s", wake: () => true, commitment: 1, checkable: () => true });
    await region.run(p.ws, signal);
    region.dueNow!(p.ws);
    vi.advanceTimersByTime(REST_MS.first);
    finish = () => p.ws.finishStep();
    await region.run(p.ws, signal);
    // The same steps came back with one finished: the answer that stands starts a new run, so its rest is the first one.
    vi.advanceTimersByTime(REST_MS.first);
    expect(region.dueNow!(p.ws)).toBe(true);
  });

  it("a call that fails rests as an answer that got nothing done does", async () => {
    const p = setUp({}, [new Error("no answer"), new Error("no answer"), plan]);
    await expect(p.plan()).rejects.toThrow("no answer");
    expect(p.due()).toBe(false);
    vi.advanceTimersByTime(REST_MS.first);
    expect(p.due()).toBe(true);
    await expect(p.plan()).rejects.toThrow("no answer");
    vi.advanceTimersByTime(REST_MS.first);
    expect(p.due()).toBe(false);
    vi.advanceTimersByTime(REST_MS.first);
    expect(p.due()).toBe(true);
  });

  it("holds an urgent reason as it holds any other, and gives its note when the rest is over", async () => {
    let stuck: { key: number; note: string } | null = null;
    const p = setUp({ wake: () => false, urgent: () => stuck });
    stuck = { key: 1, note: "stuck" };
    await p.plan();
    stuck = { key: 2, note: "stuck again" };
    vi.advanceTimersByTime(REST_MS.first - 1);
    expect(p.due()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(p.due()).toBe(true);
    expect(await p.plan()).toMatchObject({ trace: { woken: "stuck again" } });
  });

  it("the trace of a plan says how many answers before it got nothing done", async () => {
    const p = setUp();
    await p.plan();
    vi.advanceTimersByTime(REST_MS.first);
    expect((await p.plan()).trace).toMatchObject({ commitment: { fruitless: 1, restMs: 10_000 } });
  });

  it("from the second plan in a row that got nothing done, the planner is told so; a finished step ends that too", async () => {
    const shown: string[] = [];
    const p = setUp({ describe: () => "s" });
    const region = createPrefrontalRegion({ planner: { name: "p", plan: async (request) => (shown.push(request.situation), plan) }, describe: () => "s", commitment: 1, checkable: () => true });
    for (let i = 0; i < 4; i++) {
      await region.run(p.ws, signal);
      region.dueNow!(p.ws);
      vi.advanceTimersByTime(REST_MS.most);
    }
    expect(shown.map((s) => s.includes("got no step finished"))).toEqual([false, false, true, true]);
    expect(shown[3]).toContain(fruitlessNote(3));
    p.ws.finishStep();
    region.dueNow!(p.ws);
    await region.run(p.ws, signal);
    await region.run(p.ws, signal);
    expect(shown.at(-1)).toBe("s");
  });

  it("at strength 0, or left out, the planner is asked whenever it is wanted", async () => {
    for (const p of [setUp({ commitment: 0 }), setUp({ commitment: undefined })]) {
      await p.plan();
      expect(p.due()).toBe(true);
      await p.plan();
      expect(p.calls()).toBe(2);
    }
  });

  it("the strength scales the rest", () => {
    const half = createCommitment(0.5);
    half.landed(0);
    expect(half.restLeft(0)).toBe(REST_MS.first / 2);
  });
});
