import type { Skill } from "@familiar/contracts";
import { sleepFor } from "../abort.js";
import { feetInWater } from "../body.js";
import { treadWater } from "../primitives/jump.js";
import type { MinecraftCtx } from "../skill-context.js";

const PAUSE_MS = 1000;

/**
 * Stands still (or treads water when floating in water so passive pauses never sink the bot).
 * Runs until aborted. Uses no part of the body, so anything may run beside it.
 */
export const idle: Skill<MinecraftCtx> = {
  name: "idle",
  description: "Stand still and look around. Never finishes on its own.",
  parts: [],
  effects: { inventory: "none", movesAgent: false, world: false, terminates: false },

  canRun() {
    return true;
  },

  async run(ctx, _target, signal) {
    try {
      while (true) {
        if (ctx?.bot && feetInWater(ctx.bot)) await treadWater(ctx.bot, signal);
        else await sleepFor(PAUSE_MS, signal);
      }
    } catch (error) {
      if (signal.aborted) return { status: "interrupted" };
      throw error;
    }
  },
};
