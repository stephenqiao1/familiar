import type { Skill } from "@familiar/contracts";
import { posId } from "../encode/scan-blocks.js";
import { withinFollowRange, withinPlaceRange } from "../locomotion/journeys.js";
import { normalizeBasePlaceTarget, noteWalkTo, resolveTarget, type ResolvedTarget } from "../resolve-target.js";
import type { MinecraftCtx } from "../skill-context.js";
import { parseTarget } from "../target.js";

const RANGE = 2;

function isResolvedWithinRange(ctx: MinecraftCtx, resolved: ResolvedTarget): boolean {
  const me = ctx.bot.entity?.position;
  if (!me) return false;
  switch (resolved.kind) {
    case "position":
    case "block":
      return withinPlaceRange(ctx.bot, resolved.kind === "position" ? resolved.position : resolved.block.position, RANGE);
    case "entity":
      return withinFollowRange(me, resolved.entity.position, RANGE);
    case "item":
      return false;
  }
}

/** Whether the bot is already within `go_to` arrival range (`<= 2` blocks) of `target`. */
export function isAlreadyAtGoToTarget(ctx: MinecraftCtx, target: string | undefined): boolean {
  const resolved = resolve(ctx, target);
  return resolved !== null && resolved.kind !== "item" && isResolvedWithinRange(ctx, resolved);
}

/** Walks to within 2 blocks of a position, block, entity or player. */
export const goTo: Skill<MinecraftCtx> = {
  name: "go_to",
  description: "Walk to within 2 blocks of a target (nearest:<name>, pos:x,y,z, entity:<id>, player:<name>).",
  // Walking may dig its way through, so it uses the hands too; the head is free to look around.
  parts: ["legs", "hands"],
  effects: { inventory: "none", movesAgent: true, world: false },

  work(ctx, target) {
    const aim = resolve(ctx, target);
    if (!aim || aim.kind === "item") return null;
    const point = () => aim.kind === "entity" ? aim.entity.position :
      aim.kind === "block" ? aim.block.position : aim.position;
    return {
      subject: aim.kind === "entity" ? "entity:" + aim.entity.id : posId(point().floored()),
      effect: "approach",
      distance: () => ctx.bot.entity.position.distanceTo(point()),
      valid: () => aim.kind !== "entity" || aim.entity.isValid !== false,
    };
  },

  canRun(ctx, target) {
    const resolved = resolve(ctx, target);
    return resolved !== null && resolved.kind !== "item" && !isResolvedWithinRange(ctx, resolved);
  },

  async run(ctx, target, signal) {
    const resolved = resolve(ctx, target);
    if (!resolved) return { status: "failed", reason: `target "${target}" not found` };

    ctx.log(`go_to: heading for ${target}`);
    const { locomotion } = ctx;
    switch (resolved.kind) {
      case "position":
        return locomotion.goTo(resolved.position, { range: RANGE }, signal);
      case "block": {
        // Set out for it and did not get there (no way, or a long try cut off): it is out of reach for a while (resolve-target.ts).
        const began = Date.now();
        const went = await locomotion.goTo(resolved.block.position, { range: RANGE }, signal);
        noteWalkTo(ctx.bot, resolved.block.position, went.status, began);
        return went;
      }
      case "entity":
        // Follows the entity if it moves; done once within range.
        return locomotion.follow(resolved.entity, { range: RANGE, once: true }, signal);
      case "item":
        return { status: "failed", reason: `"${target}" is not somewhere to walk to` };
    }
  },
};

function resolve(ctx: MinecraftCtx, target: string | undefined): ResolvedTarget | null {
  const normalized = normalizeBasePlaceTarget(ctx.base, target);
  const parsed = normalized === undefined ? null : parseTarget(normalized);
  return parsed && resolveTarget(ctx.bot, parsed);
}
