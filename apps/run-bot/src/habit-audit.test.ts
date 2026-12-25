import type { SkillEvent } from "@familiar/contracts";
import { expect, it } from "vitest";
import { fakeState } from "../../../packages/minecraft-brain/src/state.test-helper.js";
import { auditHabits } from "../scripts/habit-audit.ts";

const action = { skill: "harvest", target: "nearest:spruce_log" };
const event = (timestamp: number, type: SkillEvent["type"], by = "striatum"): SkillEvent =>
  ({ ...action, timestamp, type, by });
function tick(timestamp: number, logs: number, skillEvents: SkillEvent[], asking = false, region = "striatum") {
  return {
    state: fakeState({ self: { inventory: { spruce_log: logs } } }, timestamp),
    timestamp, skillEvents,
    winner: { region, layer: 0, action, urgency: 0.6, reason: "test" },
    signals: { habit: { source: "striatum", at: timestamp, value: asking ? 0 : 0.9 } },
    regions: [
      { region: "striatum", layer: 0, ms: 0, proposals: [], trace: { asking, use: true } },
      { region: "instinct", layer: 1, ms: 0, proposals: [], trace: asking ? { engine: "echo" } : { paused: true } },
    ],
  };
}

it("requires the habit to win and launch without supervision, with inventory confirmed separately", () => {
  const ticks = [
    tick(0, 0, [event(1, "started", "motor")], false, "motor"),
    tick(2, 0, [event(3, "done", "motor"), event(3, "started")], true),
    tick(4, 1, [event(4, "done"), event(5, "started")]),
    tick(6, 1, [{ ...event(7, "failed"), alongside: true }]),
    tick(8, 1, [event(9, "done")]),
    tick(10, 2, [event(11, "started")]),
    tick(12, 2, [event(12, "done")]),
  ];
  expect(auditHabits(ticks, "log")).toMatchObject({ calls: 1, wins: 6, supervised: 1, independent: 2,
    done: 2, gained: 1, failed: 0, unresolved: 0 });
});

it("distinguishes failures, interventions and missing or incompatible results", () => {
  const ticks = [
    tick(0, 0, [event(0, "started")]),
    tick(2, 0, [event(1, "failed"), event(3, "started")]),
    tick(4, 0, [event(4, "interrupted"), event(5, "started")]),
    tick(6, 1, [{ ...event(6, "done"), target: "nearest:oak_log" }]),
  ];
  expect(auditHabits(ticks, "log")).toMatchObject({ independent: 3, failed: 1, interrupted: 1, unresolved: 1, gained: 0 });
});
