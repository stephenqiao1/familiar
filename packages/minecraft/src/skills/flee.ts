import type { Skill } from "@familiar/contracts";
import { homeOf } from "../base.js";
import { hasLineOfSight } from "../line-of-sight.js";
import type { Entity } from "../mc-types.js";
import { isStillThere, resolveMobTarget } from "../mobs.js";
import type { MinecraftCtx } from "../skill-context.js";

/** How far is safe from a threat the bot knows nothing about; one it has sized up is safe at its learned disengagement distance. */
const SAFE_DISTANCE = 16;
const MAX_RESOLVE_DISTANCE = 48;
const safeFrom = (ctx: MinecraftCtx, threat: Entity) => ctx.threats?.safeDistance(threat) ?? SAFE_DISTANCE;

/**
 * Whether the threat is after the bot, by the defence circuit's own sizing up: it has noticed the
 * bot and can get to it. Such a one keeps coming whether or not it can be seen, so losing sight
 * of it is not safety. With no threat sense, nothing is known to be after the bot.
 */
const afterMe = (ctx: MinecraftCtx, threat: Entity) => ctx.threats?.latest()?.threats.some((t) => t.id === `entity:${threat.id}` && t.noticed && t.canReach) ?? false;

/** Runs from a mob (or the nearest hostile) until safely far, or out of the sight of one that is not after it, preferring home only when home lies away from the threat. */
export const flee: Skill<MinecraftCtx> = {
  name: "flee",
  description: "Run away from a mob (default: the nearest hostile), heading toward base when possible.",
  parts: ["legs", "hands"],
  effects: { inventory: "none", movesAgent: true, world: false },

  canRun(ctx, target) {
    // Nothing to flee from, or already safe from it: fleeing would end at once.
    const threat = resolveMobTarget(ctx.bot, target, MAX_RESOLVE_DISTANCE);
    return threat !== null && !isSafe(ctx, threat, safeFrom(ctx, threat));
  },

  async run(ctx, target, signal) {
    const { bot } = ctx;
    const threat = resolveMobTarget(bot, target, MAX_RESOLVE_DISTANCE);
    if (!threat) return { status: "failed", reason: "nothing to flee from" };
    const safe = safeFrom(ctx, threat);
    const home = homeOf(ctx.base);
    // Only bias escape toward home when home actually increases separation from the pursuer;
    // if the pursuer is at/near camp, run straight away into open ground to break its aggro lock.
    const preferHome =
      home && home.distanceTo(threat.position) > bot.entity.position.distanceTo(threat.position) + 4 ? home : undefined;
    ctx.log(`flee: running from ${threat.name ?? "entity"} ${threat.id} until ${Math.round(safe)} blocks away`);
    return ctx.locomotion.awayFrom(threat, { distance: safe, prefer: preferHome, until: () => isSafe(ctx, threat, safe) }, signal);
  },
};

function isSafe(ctx: MinecraftCtx, threat: Entity, distance: number): boolean {
  const { bot } = ctx;
  if (!isStillThere(bot, threat)) return true;
  return threat.position.distanceTo(bot.entity.position) >= distance || (!hasLineOfSight(bot, threat) && !afterMe(ctx, threat));
}
