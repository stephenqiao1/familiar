import { afterEach, expect, it, vi } from "vitest";
import { createWorkspace } from "@familiar/core";
import { OpenAIPlanner } from "@familiar/engine-openai";
import { createPrefrontalRegion } from "@familiar/region-prefrontal";
import { protectPlanner } from "./provider-backoff.js";

const signal = new AbortController().signal;
const request = { situation: "Day", currentGoal: null, abilityNames: ["harvest"] };
const model = "gpt-6-luna";
function reply(target: string, skill = "harvest") {
  const content = JSON.stringify({
    goal: target, steps: [{ text: "Gather", skill, target, doneWhen: null, giveUpWhen: null }],
    reason: "Reserve", stepsDone: 0, watchFor: [], ifThen: [], detail: [], holdBack: [], wants: [],
  });
  return Response.json({ model, choices: [{ finish_reason: "stop", message: { content } }],
    usage: { prompt_tokens: 1500, prompt_tokens_details: { cached_tokens: 1000, cache_write_tokens: 400 },
      completion_tokens: 50, completion_tokens_details: { reasoning_tokens: 10 } } });
}
function client(fetch: typeof globalThis.fetch) {
  return protectPlanner(new OpenAIPlanner({ model, apiKey: "offline", fetch, extras: { steps: true } }));
}
afterEach(() => vi.useRealTimers());

it.each([true, false])("rechecks a poor plan just once and bills both responses (valid retry %s)", async valid => {
  const fetch = vi.fn().mockResolvedValueOnce(reply("far")).mockResolvedValueOnce(reply("near", valid ? "harvest" : "invented"));
  const planner = client(fetch);
  const workspace = createWorkspace();
  const region = createPrefrontalRegion({ planner, describe: () => ({ ...request, staticContext: "Harvest wood" }),
    learned: { worth: () => [], sendBack: 1, check: (_, steps) => steps[0]?.target === "far" ? {
      steps: [{ step: 0, skill: "harvest", seconds: null, chance: 0, harm: null, poor: "unreachable" }],
      overall: "", poor: "step 1 unreachable",
    } : null } });
  const { trace } = await region.run(workspace.viewFor("prefrontal"), signal);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(JSON.parse(fetch.mock.calls[1]![1].body).messages.at(-1).content).toContain("unreachable");
  expect(workspace.goal()?.text).toBe(valid ? "near" : "far");
  expect(trace).toMatchObject({ usage: { model, calls: 2, inputTokens: 200, cacheReadTokens: 2000,
    cacheWriteTokens: 800, outputTokens: 100, costUsd: 0.00019 } });
  expect(planner.coolingDown?.()).toBe(!valid);
  expect(planner.takeUsage?.()).toBeNull();
});

it("keeps the current goal through a 429 and a 503, then admits a single recovery probe", async () => {
  vi.useFakeTimers();
  const fetch = vi.fn().mockResolvedValueOnce(reply("old"))
    .mockResolvedValueOnce(Response.json({ error: { code: "rate_limit_exceeded" } }, { status: 429 }))
    .mockResolvedValueOnce(new Response("unavailable", { status: 503 }))
    .mockResolvedValueOnce(reply("new"));
  const planner = client(fetch);
  const store = createWorkspace();
  const region = createPrefrontalRegion({ planner, describe: () => "Day" });
  const ask = () => region.run(store.viewFor("prefrontal"), signal);
  await ask();
  await expect(ask()).rejects.toMatchObject({ status: 429 });
  vi.advanceTimersByTime(1999);
  expect((await ask()).trace).toMatchObject({ skipped: "provider cooldown" });
  vi.advanceTimersByTime(1);
  await expect(ask()).rejects.toMatchObject({ status: 503 });
  vi.advanceTimersByTime(3999);
  expect((await ask()).trace).toMatchObject({ paused: true });
  expect(store.goal()?.text).toBe("old");
  vi.advanceTimersByTime(1);
  const probe = ask();
  expect((await ask()).trace).toMatchObject({ paused: true });
  expect((await probe).trace).toMatchObject({ usage: { calls: 1 } });
  expect(store.goal()?.text).toBe("new");
  expect(fetch).toHaveBeenCalledTimes(4);
  expect(planner.coolingDown?.()).toBe(false);
});

it("stops before dispatch on cancellation or a missing API key", async () => {
  const fetch = vi.fn();
  const planner = client(fetch);
  await expect(planner.plan(request, AbortSignal.abort())).rejects.toMatchObject({ name: "AbortError" });
  expect(planner.coolingDown?.()).toBe(false);
  const missing = protectPlanner(new OpenAIPlanner({ model, apiKey: "", fetch }));
  await expect(missing.plan(request)).rejects.toThrow("OPENAI_API_KEY");
  expect(missing.coolingDown?.()).toBe(true);
  expect(fetch).not.toHaveBeenCalled();
});
