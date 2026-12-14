import type { Skill } from "@familiar/contracts";
import type { Bot } from "mineflayer";
import { airOf } from "../body.js";
import { nearestSpot } from "../safety.js";
import type { MinecraftCtx } from "../skill-context.js";

const SEARCH_RADIUS = 8;
const SHORE_SEARCH_RADIUS = 16;
const GIVE_UP_MS = 20_000;
const SHORE_EXIT_MS = 10_000;
/** Breath to get back before Phase 1 counts as done (strictly above medulla's `need_air` threshold of 12). */
const ENOUGH_AIR = 14;

/**
 * Swims up to air (Phase 1) until breath recovers, then climbs onto the nearest dry shore tile (Phase 2)
 * so the bot does not stop floating in mid-water and immediately sink again. Reflex-only.
 */
export const surface: Skill<MinecraftCtx> = {
  name: "surface",
  description: "Swim up to the nearest air, recover breath, and exit onto dry shore.",
  reflexOnly: true,

  canRun(ctx) {
    return headInWater(ctx.bot) || airOf(ctx.bot.entity) < ENOUGH_AIR;
  },

  async run(ctx, _target, signal) {
    const { bot } = ctx;
    ctx.log(`surface: swimming up (air ${airOf(bot.entity)}/20)`);

    // Phase 1: Reach open water surface and recover breath
    const top = () => {
      if (!headInWater(bot)) return null;
      const spot = nearestSpot(
        bot,
        SEARCH_RADIUS,
        (pos) =>
          bot.blockAt(pos)?.name === "water" &&
          bot.blockAt(pos.offset(0, 1, 0))?.boundingBox === "empty" &&
          bot.blockAt(pos.offset(0, 1, 0))?.name !== "water",
      );
      return spot?.offset(0.5, 0, 0.5) ?? null;
    };
    const tooLong = AbortSignal.timeout(GIVE_UP_MS);
    const breathResult = await ctx.locomotion.goTo(
      top,
      { urgent: true, until: () => !headInWater(bot) && airOf(bot.entity) >= ENOUGH_AIR },
      AbortSignal.any([signal, tooLong]),
    );
    if (breathResult.status === "interrupted" && !signal.aborted) {
      return { ...breathResult, status: "failed", reason: "no air reached in 20 s" };
    }
    if (breathResult.status !== "done" || signal.aborted) return breathResult;

    // Phase 2: If still floating in water, swim to the nearest dry standable shore block so we don't sink back down
    if (!isInWater(bot)) return breathResult;
    const shore = findNearestDryShore(bot, SHORE_SEARCH_RADIUS);
    if (!shore) return breathResult;

    const shoreTimeout = AbortSignal.timeout(SHORE_EXIT_MS);
    await ctx.locomotion.goTo(
      shore,
      { until: () => !isInWater(bot) },
      AbortSignal.any([signal, shoreTimeout]),
    );
    return signal.aborted ? { status: "interrupted" } : { status: "done" };
  },
};

function headInWater(bot: Bot): boolean {
  return bot.blockAt(bot.entity.position.offset(0, bot.entity.height * 0.9, 0))?.name === "water";
}

function isInWater(bot: Bot): boolean {
  if ((bot.entity as unknown as { isInWater?: boolean })?.isInWater) return true;
  const feet = bot.entity.position.floored();
  return bot.blockAt(feet)?.name === "water" || headInWater(bot);
}

function findNearestDryShore(bot: Bot, radius: number) {
  const spot = nearestSpot(bot, radius, (pos) => {
    const below = bot.blockAt(pos.offset(0, -1, 0));
    const feet = bot.blockAt(pos);
    const head = bot.blockAt(pos.offset(0, 1, 0));
    return (
      below?.boundingBox === "block" &&
      feet?.boundingBox === "empty" &&
      feet?.name !== "water" &&
      feet?.name !== "lava" &&
      head?.boundingBox === "empty" &&
      head?.name !== "water"
    );
  });
  return spot?.offset(0.5, 0, 0.5) ?? null;
}
