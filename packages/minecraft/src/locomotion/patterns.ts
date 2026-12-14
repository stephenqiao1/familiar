import type { Bot } from "mineflayer";
import type { Vec3 } from "vec3";
import { boatReachedDryShore, canEmbarkBoat, ridingBoat } from "./boat.js";
import { afloat, inLiquid } from "./swim.js";
import type { PatternName } from "./types.js";

/**
 * Chooses the pattern from what the body senses. An urgent journey always steers straight
 * (swimming if it is in liquid, dashing if not). Over open water (`>= 3` tiles) when carrying or
 * near a watercraft (`*_boat` / `*_chest_boat`), the bot embarks and rows (`"boat"`), disembarking
 * back to `"walk"` once it reaches dry shore.
 */
export function choosePattern(
  bot: Bot,
  urgent: boolean,
  current: PatternName | null,
  aim: Vec3 | null = null,
): PatternName {
  if (ridingBoat(bot)) {
    return boatReachedDryShore(bot, aim) ? "walk" : "boat";
  }
  if (urgent) return inLiquid(bot) ? "swim" : "dash";
  if (canEmbarkBoat(bot, aim) && (!aim || aim.distanceTo(bot.entity.position) >= 6)) {
    return "boat";
  }
  // Swimming ends on the ground, not in the air: a body thrown clear of the surface for a moment is still swimming.
  if (current === "swim") return inLiquid(bot) || !bot.entity.onGround ? "swim" : "walk";
  return afloat(bot) ? "swim" : "walk";
}
