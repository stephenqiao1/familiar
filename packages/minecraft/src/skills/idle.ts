import type { Skill } from "@familiar/contracts";
import type { Bot } from "mineflayer";
import { sleepFor } from "../abort.js";
import type { MinecraftCtx } from "../skill-context.js";

const PAUSE_MS = 1000;
const BUOYANCY_POLL_MS = 200;

function botInWater(bot: Bot): boolean {
  if (!bot.entity) return false;
  if ((bot.entity as unknown as { isInWater?: boolean }).isInWater) return true;
  const feet = bot.entity.position?.floored?.();
  return Boolean(feet && bot.blockAt?.(feet)?.name === "water");
}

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
    let treading = false;
    try {
      while (true) {
        const wet = Boolean(ctx?.bot && botInWater(ctx.bot));
        if (wet !== treading && typeof ctx?.bot?.setControlState === "function") {
          ctx.bot.setControlState("jump", wet);
          treading = wet;
        }
        await sleepFor(wet ? BUOYANCY_POLL_MS : PAUSE_MS, signal);
      }
    } catch (error) {
      if (signal.aborted) return { status: "interrupted" };
      throw error;
    } finally {
      if (treading && typeof ctx?.bot?.setControlState === "function") {
        ctx.bot.setControlState("jump", false);
      }
    }
  },
};
