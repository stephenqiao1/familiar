import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { highestUrgency } from "@familiar/arbiter";
import { createBrainLoop, createWorkspace } from "@familiar/core";
import { EchoEngine } from "@familiar/engine-echo";
import { fakeState } from "../../../packages/minecraft-brain/src/state.test-helper.ts";
import { JevEngine } from "@familiar/engine-jev";
import { createInstinctRegion } from "@familiar/region-instinct";
import { createPrefrontalRegion } from "@familiar/region-prefrontal";
import { protectEngine, protectPlanner } from "./provider-backoff.js";

const state = { schemaVersion: 1, tick: 0, timestamp: 0, data: {} };
const request = { situation: "lost", currentGoal: null };
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
});
afterEach(() => vi.useRealTimers());

it("makes one request in a credit outage while local survival actions continue", async () => {
  const fetch = vi.fn(async () => new Response(JSON.stringify({ error: "no credits" }), { status: 402 }));
  const engine = protectEngine(new JevEngine({ apiKey: "test", fetch: fetch as typeof globalThis.fetch }));
  const questions = vi.fn(() => [{ kind: "noul" as const, id: "danger", statement: "in danger" }]);
  const actions: unknown[] = [];
  const loop = createBrainLoop({
    regions: [
      createInstinctRegion({ engine, questions }),
      { name: "reflex", layer: 0, everyMs: 0, run: async () => ({ proposals: [{ action: { skill: "surface" }, urgency: 1, reason: "air" }] }) },
    ],
    arbiter: highestUrgency,
    logger: { log: vi.fn() },
    getState: () => state,
    onAction: (action) => { actions.push(action); },
  });
  loop.start();
  await vi.advanceTimersByTimeAsync(60_000);
  await loop.stop();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(questions).toHaveBeenCalledTimes(1);
  expect(actions.length).toBeGreaterThan(100);
  expect(actions.every((a) => (a as { skill: string }).skill === "surface")).toBe(true);
  expect(engine.coolingDown!()).toBe(true);
  vi.setSystemTime(300_500);
  expect(engine.coolingDown!()).toBe(false);
});

it("backs off after timeouts, lets one probe through and resets on success", async () => {
  const timeout = new Error("timeout");
  const decide = vi.fn().mockRejectedValueOnce(timeout).mockRejectedValueOnce(timeout).mockResolvedValueOnce([]).mockRejectedValue(timeout);
  const engine = protectEngine({ name: "test", decide });
  const ask = () => engine.decide(state, []);
  await expect(ask()).rejects.toThrow("timeout");
  vi.setSystemTime(1999);
  await expect(ask()).rejects.toThrow("cooling down");
  vi.setSystemTime(2000);
  await expect(ask()).rejects.toThrow("timeout");
  vi.setSystemTime(5999);
  expect(engine.coolingDown!()).toBe(true);
  vi.setSystemTime(6000);
  const probe = ask();
  await expect(ask()).rejects.toThrow("cooling down");
  await expect(probe).resolves.toEqual([]);
  await expect(ask()).rejects.toThrow("timeout");
  vi.setSystemTime(8000);
  expect(engine.coolingDown!()).toBe(false);
  expect(decide).toHaveBeenCalledTimes(4);
});

it("shares planner cooldown with auxiliary calls, preserves usage and skips building paused prompts", async () => {
  const usage = vi.fn(() => null);
  const review = vi.fn();
  const planner = protectPlanner({ name: "test", plan: vi.fn().mockRejectedValue(new Error("insufficient_quota")), review, takeUsage: usage });
  await expect(planner.plan(request)).rejects.toThrow("insufficient_quota");
  const describe = vi.fn(() => "lost");
  const region = createPrefrontalRegion({ planner, describe });
  const ws = createWorkspace().viewFor("prefrontal");
  await expect(region.run(ws, new AbortController().signal)).resolves.toMatchObject({ trace: { paused: true } });
  expect(describe).not.toHaveBeenCalled();
  await expect(planner.review!({ notes: [], memories: [], feeling: "" })).rejects.toThrow("cooling down");
  expect(review).not.toHaveBeenCalled();
  planner.takeUsage!();
  expect(usage).toHaveBeenCalledOnce();
  vi.setSystemTime(299_999);
  expect(planner.coolingDown!()).toBe(true);
});

it("does not count cancellation as a provider outage", async () => {
  const engine = protectEngine({ name: "test", decide: vi.fn() });
  await expect(engine.decide(state, [], AbortSignal.abort())).rejects.toThrow();
  expect(engine.coolingDown!()).toBe(false);
});

it("keeps a local validation error from suppressing valid questions", async () => {
  const fetch = vi.fn();
  const engine = protectEngine(new JevEngine({ apiKey: "test", fetch }));
  await expect(engine.decide(state, [])).rejects.toThrow("No questions");
  expect(engine.coolingDown!()).toBe(false);
  expect(fetch).not.toHaveBeenCalled();
});

it("throttles malformed remote answers even when the server returns HTTP 200", async () => {
  const fetch = vi.fn(async () => Response.json({ model: "test", answers: {}, usage: { input_tokens: 1, output_tokens: 1 } }));
  const engine = protectEngine(new JevEngine({ apiKey: "test", fetch: fetch as typeof globalThis.fetch }));
  await expect(engine.decide(state, [{ kind: "noul", id: "danger", statement: "danger" }])).rejects.toThrow("no answer");
  expect(engine.coolingDown!()).toBe(true);
});

it("lets a scripted remote reader respond to one cue at a time without exposing internal signals", async () => {
  const engine = protectEngine(new EchoEngine({ choose: ({ data }) => {
    const body = data.self as { air?: number; feels?: string };
    const notes = (data.social as string[] | undefined)?.join(" ") ?? "";
    if (body.air === 1) return ["surface"];
    if (body.feels === "hungry") return ["eat"];
    if (notes.includes("Joint goal with Ada")) return ["go_to"];
    if (notes.includes("Shared attention")) return ["look_at"];
    if (notes.includes("Ada: help")) return ["speak"];
    return ["idle"];
  } }));
  const ask = async (self = {}, social = {}) => {
    const snapshot = fakeState();
    Object.assign(snapshot.data.self as object, self);
    snapshot.data.social = social;
    const [answer] = await engine.decide(snapshot, [{
      kind: "choice", id: "next_action", prompt: "Choose", options: ["idle", "surface", "eat", "go_to", "look_at", "speak"],
    }]);
    return answer?.kind === "choice" && answer.choice;
  };
  expect(await ask()).toBe("idle");
  expect(await ask({ air: 1 })).toBe("surface");
  expect(await ask({ feels: "hungry" })).toBe("eat");
  expect(await ask({}, { jointGoal: { partner: "Ada", topic: "gather" } })).toBe("go_to");
  expect(await ask({}, { sharedTarget: "entity:2" })).toBe("look_at");
  expect(await ask({}, { heard: ["Ada: help"] })).toBe("speak");
  expect(await ask({}, { careDemand: 1 })).toBe("idle");
});

it("keeps exhausted clients paused even after the provider retry interval", async () => {
  const decide = vi.fn(async () => []);
  const plan = vi.fn(async () => ({ goal: "wait", steps: [], reason: "safe" }));
  let spent = false;
  const engine = protectEngine({ name: "test", decide }, () => spent);
  const planner = protectPlanner({ name: "test", plan }, () => spent);
  await engine.decide(state, []);
  await planner.plan(request);
  spent = true;
  vi.setSystemTime(600_000);
  expect(engine.coolingDown!()).toBe(true);
  expect(planner.coolingDown!()).toBe(true);
  await expect(engine.decide(state, [])).rejects.toThrow();
  await expect(planner.plan(request)).rejects.toThrow();
  expect(decide).toHaveBeenCalledOnce();
  expect(plan).toHaveBeenCalledOnce();
});
