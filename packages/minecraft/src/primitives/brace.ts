import { sleepFor } from "../abort.js";
import { pointOf } from "./aim.js";
import { doLookAt } from "./look-at.js";
import { primitive } from "./primitive.js";

const FULL = 0.6;
const HOLD_MS = { from: 250, to: 500 };
const holdMsOf = (m: number) => Math.round(HOLD_MS.from + (HOLD_MS.to - HOLD_MS.from) * Math.min(1, Math.max(0, (Number.isFinite(m) ? m - FULL : -FULL) / (1 - FULL))));

/** Stops moving and faces a point for a moment: the body's answer to a full startle. The bigger the startle, the longer the hold (250 to 500 ms). */
export const brace = primitive({
  name: "brace",
  effects: { inventory: "none" },
  description: "Stop moving and face a target (or just stop) for a moment.",
  parts: ["legs", "head"],
  expects: [],
  settleMs: 0,

  canRun() {
    return true;
  },

  async run(ctx, target, signal) {
    const { bot } = ctx;
    // Ends any journey and lets go of every key.
    ctx.locomotion.stop();
    const point = pointOf(bot, target);
    if (point) await doLookAt(bot, point);
    await sleepFor(holdMsOf(ctx.level?.("startle") ?? 0), signal);
    return { status: "done" };
  },
});
