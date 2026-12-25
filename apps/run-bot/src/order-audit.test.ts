import { expect, it } from "vitest";
import type { SkillEvent } from "@familiar/contracts";
import { fakeState } from "../../../packages/minecraft-brain/src/state.test-helper.js";
import { auditOrder } from "../scripts/order-audit.ts";

const want = { item: "log", count: 12 };
const cut = (timestamp: number, target: string, type: SkillEvent["type"]): SkillEvent =>
  ({ skill: "harvest", target, timestamp, type });
function sample(at: number, logs: number, ...skillEvents: SkillEvent[]) {
  return { state: fakeState({ self: { inventory: { spruce_log: logs } } }, at), skillEvents, regions: [] };
}

it("separates an unproductive interruption, a rejected launch and a failed new target", () => {
  const report = auditOrder([
    sample(0, 0, cut(1, "a", "started")),
    sample(2, 0, cut(3, "a", "interrupted"), { ...cut(3, "b", "failed"), reason: "cannot run" }),
    sample(4, 0, cut(5, "c", "started")),
    sample(6, 0, cut(7, "c", "interrupted"), { ...cut(7, "other", "started"), alongside: true }, cut(7, "d", "started")),
    sample(8, 0, { ...cut(9, "d", "failed"), reason: "unreachable" }),
    sample(10, 0),
  ], want);
  expect(report).toMatchObject({ completed: false, harvestStarts: 3, retargets: 1, noGainRetargets: 1,
    rejectedRetargets: 1, failedReplacements: 1, interruptedReplacements: 0 });
});

it("credits pickups observed after a switch and excludes later starts and work past completion", () => {
  const report = auditOrder([
    sample(0, 0, cut(1, "a", "started")),
    sample(2, 0, cut(3, "a", "interrupted"), cut(3, "b", "started")),
    sample(4, 4, cut(5, "b", "interrupted")),
    sample(6, 4, cut(7, "c", "started")),
    sample(8, 12, cut(9, "c", "interrupted"), cut(9, "d", "started")),
  ], want);
  expect(report).toMatchObject({ completed: true, harvestStarts: 3, retargets: 1, noGainRetargets: 0, failedReplacements: 0 });
});

it("counts a delivery vote once per observation and distinguishes active gathering", () => {
  const gift = { action: { skill: "share_food", target: "entity:2" }, urgency: 0.7, reason: "food" };
  const ticks = ["harvest", "collect_drops", "idle", "harvest"].map((skill, at) => ({
    state: fakeState({ current: { skill, target: null, secondsRunning: 1 } }, at),
    regions: [{ region: "obligation", ms: 1, layer: 1, proposals: [gift, gift] }],
  }));
  expect(auditOrder(ticks, want)).toMatchObject({ deliveryVotes: 3, competing: 2, offers: 0 });
});

it("requires an inventory gain after an offer to count resumed progress", () => {
  const gift = { skill: "share_food", target: "entity:2" };
  const start = { ...sample(0, 4, { ...gift, type: "started", timestamp: 1 }),
    regions: [{ region: "obligation", ms: 1, layer: 1, proposals: [{ action: gift, urgency: 0.7, reason: "food" }] }] };
  const ticks = [start, sample(2, 4, { ...gift, type: "done", changes: { shared: "bread" }, timestamp: 3 }), sample(4, 4)];
  expect(auditOrder(ticks, want)).toMatchObject({ deliveryVotes: 1, deliveryStarts: 1, offers: 1, resumed: false });
  expect(auditOrder([...ticks, sample(6, 12)], want).resumed).toBe(true);
});
