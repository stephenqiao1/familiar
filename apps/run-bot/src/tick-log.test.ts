import { expect, it } from "vitest";
import type { TickLog } from "@familiar/contracts";
import { compactTick, fullTraceFor, inventoryCursor, recordTicks } from "./tick-log.js";

it("selects full file traces per bot", () => {
  expect(fullTraceFor("Beta", "alpha, BETA")).toBe(true);
  expect(fullTraceFor("Alpha", "*")).toBe(true);
  expect(fullTraceFor("Alpha", "Alpha2")).toBe(false);
});

it("records a lifted stack only in the full file trace, outside the deciding state", () => {
  const stack = { name: "spruce_log", count: 10 };
  const bot = { currentWindow: null, inventory: { selectedItem: stack } };
  const cursor = inventoryCursor(bot);
  stack.count = 9;
  expect(cursor).toEqual({ name: "spruce_log", count: 10 });
  expect(inventoryCursor({ ...bot, currentWindow: {} })).toBeUndefined();
  expect(inventoryCursor({ ...bot, inventory: { selectedItem: null } })).toBeUndefined();
  const tick: TickLog = {
    timestamp: 1, tick: 1, encodeMs: 1, decideMs: 2, regions: [], signals: {},
    state: { timestamp: 1, tick: 1, schemaVersion: 1, data: {} },
    winner: null, goal: null, action: { skill: "idle" }, skillEvents: [],
  };
  const record = (full: boolean) => recordTicks(full, "Ann", { name: "echo", decide: async () => [] },
    { name: "fixed", plan: async () => ({ goal: "rest", reason: "tired", steps: [] }) },
    { runs: 0, skills: 0, recipes: 0, memories: 0 })(tick, cursor);
  expect(record(true)).toHaveProperty("inventoryCursor", cursor);
  expect(record(false)).not.toHaveProperty("inventoryCursor");
  expect(tick).not.toHaveProperty("inventoryCursor");
  expect(tick.state.data).toEqual({});
});

it("keeps outcomes, region errors, usage and broadcast readings without mutating a replay", () => {
  const usage = { model: "test", calls: 1, costUsd: 0.001 };
  const engineUsage = { model: "jev-resolved", inputTokens: 12, outputTokens: 1 };
  const base = { layer: 1, ms: 1, proposals: [] };
  const tick: TickLog = {
    timestamp: 1, tick: 1, encodeMs: 1, decideMs: 2,
    state: { timestamp: 1, tick: 1, schemaVersion: 1, data: {} },
    winner: null, goal: null, action: { skill: "eat" },
    skillEvents: [{ timestamp: 1, skill: "eat", type: "failed", reason: "empty" }],
    signals: { alarm: { value: 1, source: "alarm", at: 1 } },
    selection: { scores: [1] },
    regions: [
      { ...base, region: "prefrontal", trace: { planner: "openai", menuState: "changed", situation: "long", usage } },
      { ...base, region: "instinct", trace: { commitment: "new-leg", engineUsage }, error: "timeout" },
      { ...base, region: "reflex", trace: { errors: ["missing"], rules: [] } },
      { ...base, region: "insula", trace: { line: "hungry" } },
    ],
  };
  const history = { runs: 3, skills: 1, recipes: 0, memories: 2 };
  const record = recordTicks(true, "Alpha", { name: "echo", decide: async () => [] },
    { name: "fixed", model: "test", plan: async () => ({ goal: "eat", reason: "hungry", steps: [] }) }, history);
  expect(record(tick)).toMatchObject({ ...tick, run: { bot: "Alpha", plannerModel: "test", history }, resources: { cpuMs: expect.any(Number) } });
  expect(record({ ...tick, timestamp: 10 })).toEqual({ ...tick, timestamp: 10 });
  expect(record({ ...tick, timestamp: 30_001 })).toHaveProperty("resources");
  const compact = compactTick(tick);
  expect(compact).toMatchObject({ action: tick.action, signals: tick.signals, skillEvents: tick.skillEvents, logDetail: "compact" });
  expect(compact.regions.map((r) => r.trace)).toEqual([{ planner: "openai", menuState: "changed", usage }, { commitment: "new-leg", engineUsage }, { errors: ["missing"] }, { line: "hungry" }]);
  expect(compact.regions[1]?.error).toBe("timeout");
  expect(compact.selection).toBeUndefined();
  expect(tick.regions[0]?.trace?.situation).toBe("long");
  expect(tick.selection).toBeDefined();
});
