import type { Skill } from "@familiar/contracts";
import type { Bot } from "mineflayer";
import type { Vec3 } from "vec3";
import { sleepFor } from "../abort.js";
import { surveyApproach } from "../exploration.js";
import type { Entity } from "../mc-types.js";
import { isSafeToStand, touchesHurt } from "../safety.js";
import type { MinecraftCtx } from "../skill-context.js";
import { parseTarget } from "../target.js";
import { droppedItemNameOf } from "../senses.js";
import { matchesItemFamily } from "../resources.js";
import { carriedCount, hasEmptySlot, visibleDropsNear } from "./survival-helpers.js";

const COLLECT_RADIUS = 12;
const MAX_ITEMS = 4;
const PER_ITEM_MS = 3_500;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const misses = new WeakMap<Entity, { at: Vec3; until: number; delay: number }>();

/** The item may be under a low ceiling or up on a ledge. Stand beside it if necessary.
 * Avoid dropping into a shaft with no step back out. Keep these checks local. */
export function pickupFooting(bot: Bot, pos: Vec3, previous?: Vec3): Vec3 | null {
  const base = pos.floored();
  const me = bot.entity.position;
  let best: Vec3 | null = null;
  let cost = Infinity;
  for (const dy of [0, -1]) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    const feet = base.offset(dx, dy, dz);
    const center = feet.offset(0.5, 0, 0.5);
    if (previous?.equals(center) || Math.abs(center.x - pos.x) > 1.25 || Math.abs(center.z - pos.z) > 1.25) continue;
    if (!isSafeToStand(bot, feet) || touchesHurt(bot, feet)) continue;
    if (feet.y < Math.floor(me.y) && !SIDES.some(([x, z]) =>
      isSafeToStand(bot, feet.offset(x, 0, z)) || isSafeToStand(bot, feet.offset(x, 1, z)))) continue;
    const effort = center.distanceTo(me) + 1.5 * center.distanceTo(pos);
    if (effort < cost) { best = center; cost = effort; }
  }
  return best;
}

function available(bot: Bot, drop: Entity, wanted?: string): boolean {
  const name = droppedItemNameOf(drop);
  if (wanted && (!name || !matchesItemFamily(name, wanted))) return false;
  if (!hasEmptySlot(bot) && !bot.inventory.items().some(i => i.name === name && i.count < i.stackSize)) return false;
  const miss = misses.get(drop);
  return !miss || miss.until <= Date.now() || !miss.at.equals(drop.position.floored());
}

/** Relative walking effort, in blocks on level ground. Count the climb back out too. */
export function travelEffort(bot: Bot, to: Vec3): number {
  const me = bot.entity.position;
  return me.distanceTo(to) * surveyApproach(bot, to).cost + 2 * Math.abs(to.y - me.y);
}

export interface Recovery {
  drop: Entity;
  effort: number;
}

/** Compare only visible, carryable stacks with somewhere to stand. Extra units beyond
 * the outstanding order cannot justify a longer trip. */
export function bestRecovery(ctx: MinecraftCtx, wanted?: string, missing = 1, origin?: Vec3, id?: number): Recovery | null {
  const { bot } = ctx;
  if (missing <= 0) return null;
  let best: Recovery | null = null;
  let evaluated = 0;
  const nearby = visibleDropsNear(bot, origin ?? bot.entity.position, origin ? 5.5 : COLLECT_RADIUS);
  for (const drop of nearby) {
    if (ctx.giftsInTransit?.size && [...ctx.giftsInTransit.values()].some(g => g.drop === drop)) continue;
    if ((id !== undefined && drop.id !== id) || !available(bot, drop, wanted)) continue;
    // Bound expensive terrain checks in a field of drops. The list is nearest first.
    if (evaluated++ === 12) break;
    const to = pickupFooting(bot, drop.position);
    if (!to) continue;
    let units = 1;
    if (wanted && missing > 1) {
      try { units = Math.max(1, Math.min(missing, drop.getDroppedItem?.()?.count ?? 1)); }
      catch { /* Item metadata may still be arriving. */ }
    }
    const effort = (1 + travelEffort(bot, to)) / units;
    if (!best || effort < best.effort) best = { drop, effort };
  }
  return best;
}

function resolveDrop(ctx: MinecraftCtx, target?: string) {
  const parsed = target ? parseTarget(target) : null;
  if (parsed?.kind === "item") return bestRecovery(ctx, parsed.name, ctx.shortage?.(parsed.name) || 1)?.drop;
  if (parsed?.kind === "entity") return bestRecovery(ctx, undefined, 1, undefined, parsed.id)?.drop;
  if (target === undefined || target.trim() === "item" || (parsed?.kind === "nearest" && parsed.name === "item"))
    return bestRecovery(ctx)?.drop;
}

/** Share one time budget across a first approach and one correction. Recheck the
 * entity after movement. An item disappearing can also mean another player took it. */
async function pickUpDrop(ctx: MinecraftCtx, drop: Entity, signal: AbortSignal): Promise<boolean> {
  const { bot } = ctx;
  const name = droppedItemNameOf(drop);
  const count = () => carriedCount(bot, name ?? (() => true));
  const before = count();
  const present = () => bot.entities[drop.id] === drop && drop.isValid !== false;
  const limit = AbortSignal.any([signal, AbortSignal.timeout(PER_ITEM_MS)]);
  let previous: Vec3 | undefined;
  let attempted: Vec3 | undefined;
  for (let attempt = 0; attempt < 2 && !limit.aborted && present(); attempt++) {
    const at = drop.position.floored();
    const to = pickupFooting(bot, drop.position, attempted?.equals(at) ? previous : undefined);
    if (!to) break;
    previous = to;
    attempted = at;
    const until = () => !present() || count() > before || !at.equals(drop.position.floored()) ||
      bot.entity.position.distanceTo(to) < 0.45;
    const finish = ctx.materialLeg?.("pickup", to, () => !limit.aborted && !until() &&
      !!name && droppedItemNameOf(drop) === name && ctx.shortage?.(name, true) !== 0, "entity:" + drop.id, name ?? undefined);
    try {
      await ctx.locomotion.goTo(to, { range: 0, walkOnly: true, until }, limit).catch(() => {});
    } finally {
      finish?.();
    }
    if (signal.aborted) return false;
    if (count() <= before) await sleepFor(250, signal).catch(() => {});
    if (count() > before) return true;
  }
  // Do not mark a new landing as failed if the stack bounced again on the last approach.
  if (!signal.aborted && present() && attempted?.equals(drop.position.floored())) {
    const last = misses.get(drop);
    const delay = last?.at.equals(attempted) ? Math.min(last.delay * 2, 60_000) : 5_000;
    misses.set(drop, { at: attempted, until: Date.now() + delay, delay });
  }
  return false;
}

/** Picking up a different matching stack en route need not remove the one we aimed at.
 * Re-scan after each gain. Failed approaches are suppressed per entity, never per material. */
async function gather(ctx: MinecraftCtx, signal: AbortSignal, nextDrop: () => Entity | undefined, stop: () => boolean) {
  let collected = 0;
  let aimedAt: string | undefined;
  for (let i = 0; i < MAX_ITEMS && !signal.aborted; i++) {
    const next = nextDrop();
    if (!next) break;
    aimedAt ??= `entity:${next.id}`;
    if (await pickUpDrop(ctx, next, signal)) {
      collected++;
      ctx.progress?.();
      if (stop()) break;
    }
  }
  return { collected, aimedAt };
}

export async function gatherHarvest(ctx: MinecraftCtx, origin: Vec3, signal: AbortSignal, wanted: string | undefined,
    remaining: () => number, replace: (recovery: Recovery) => boolean) {
  if (remaining() <= 0) return;
  await gather(ctx, signal, () => {
    const pickup = bestRecovery(ctx, wanted, remaining(), origin);
    return pickup && !replace(pickup) ? pickup.drop : undefined;
  }, () => remaining() <= 0);
}

export const collectDrops: Skill<MinecraftCtx> = {
  name: "collect_drops",
  description: "Pick up nearby drops within 12 blocks, optionally only item:<name>.",
  parts: ["legs", "head"],

  work(ctx, target) {
    const drop = resolveDrop(ctx, target);
    const item = drop && droppedItemNameOf(drop);
    if (!drop || !item) return null;
    return { subject: "entity:" + drop.id, effect: "collect", item,
      distance: () => ctx.bot.entity.position.distanceTo(drop.position),
      valid: () => ctx.bot.entities[drop.id] === drop && drop.isValid !== false &&
        droppedItemNameOf(drop) === item && ctx.shortage?.(item, true) !== 0 };
  },

  canRun(ctx, target) {
    return resolveDrop(ctx, target) !== undefined;
  },

  async run(ctx, target, signal) {
    const parsed = target ? parseTarget(target) : null;
    const { collected, aimedAt } = await gather(ctx, signal, () => resolveDrop(ctx, target),
      () => parsed?.kind === "item" || parsed?.kind === "entity");
    if (signal.aborted) return { status: "interrupted" };
    if (!aimedAt) return { status: "failed", reason: "no reachable dropped items nearby" };
    if (!collected) return { status: "failed", aimedAt, reason: "no matching pickup reached inventory" };
    return { status: "done", aimedAt, changes: { collected } };
  },
};
