import { pointOf, PRIMITIVE_MS } from "./aim.js";
import { primitive } from "./primitive.js";

/** One step covers at most this many blocks. */
const STEP_BLOCKS = 3;

/**
 * Takes a few steps toward a target, then stops. Not a journey: call it again to keep going.
 * It travels through the locomotion controller, whose walking also turns the head.
 */
export const stepToward = primitive({
  name: "step_toward",
  effects: { inventory: "none" },
  description: "Take a few steps (up to 3 blocks) toward a target.",
  parts: ["legs", "head"],
  expects: ["moved"],
  settleMs: 0,

  canRun(ctx, target) {
    return pointOf(ctx.bot, target) !== null;
  },

  async run(ctx, target, signal) {
    const { bot } = ctx;
    const point = pointOf(bot, target);
    if (!point) return { status: "failed", reason: `target "${target}" not found` };
    const me = bot.entity.position;
    const gap = point.minus(me);
    const distance = Math.hypot(gap.x, gap.z);
    const spot = distance <= STEP_BLOCKS ? point : me.plus(gap.scaled(STEP_BLOCKS / distance));
    // The time limit ends the step, which is not a failure.
    const result = await ctx.locomotion.goTo(spot, { range: 1 }, AbortSignal.any([signal, AbortSignal.timeout(PRIMITIVE_MS)]));
    return signal.aborted ? { status: "interrupted" } : result.status === "failed" ? { status: "failed", ...(result.reason ? { reason: result.reason } : {}) } : { status: "done" };
  },
});
