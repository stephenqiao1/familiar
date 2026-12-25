import type { Skill } from "@familiar/contracts";
import type { Bot } from "mineflayer";
import type { Vec3 } from "vec3";
import { bedHeadOf, isBedBlockName, isBedOccupied } from "../bed-utils.js";
import { clearLine } from "../encode/bearing.js";
import { scanBlocks } from "../encode/scan-blocks.js";
import { withJourney } from "../locomotion/index.js";
import { nearestHostile } from "../mobs.js";
import { doUseOnBlock, doWake } from "../primitives/use-on.js";
import { watched } from "../primitives/watch.js";
import type { MinecraftCtx } from "../skill-context.js";

const HOSTILE_RANGE = 8;
/** A bed further off than this is not in reach: the night would be spent walking to it. */
const BED_REACH = 64;
const ALT_BED_SCAN_RADIUS = 24;
/** After the game refuses sleep (dawn, monsters near, occupied), it is not tried again for this long. */
const REFUSED_MS = 30_000;
const refusedAt = new WeakMap<Bot, { at: number; reason: string }>();

function scanAlternativeBeds(bot: Bot): Vec3[] {
  const me = bot.entity.position;
  let raw: Vec3[] = [];
  if (Array.isArray(bot.registry?.blocksArray) && typeof bot.world?.getBlockStateId === "function") {
    raw = scanBlocks(bot, isBedBlockName, ALT_BED_SCAN_RADIUS, 32);
  } else if (typeof bot.findBlocks === "function") {
    raw = bot
      .findBlocks({ point: me, matching: (b) => isBedBlockName(b.name), maxDistance: ALT_BED_SCAN_RADIUS, count: 32 })
      .filter((p) => p.distanceTo(me) <= ALT_BED_SCAN_RADIUS)
      .sort((a, b) => a.distanceTo(me) - b.distanceTo(me));
  }
  const heads: Vec3[] = [];
  const seen = new Set<string>();
  for (const pos of raw) {
    if (pos.distanceTo(me) > 2.5 && typeof bot.world?.raycast === "function" && !clearLine(bot, pos.offset(0.5, 0.5, 0.5))) {
      continue;
    }
    const head = bedHeadOf(bot, pos);
    const key = `${head.x},${head.y},${head.z}`;
    if (!seen.has(key)) {
      seen.add(key);
      heads.push(head);
    }
  }
  return heads;
}

/**
 * Resolves the best unoccupied bed for `ctx`:
 *   1. Uses `ctx.base.bed` when in reach and unoccupied (or unloaded far away within `BED_REACH`).
 *   2. If `ctx.base.bed` is occupied, missing, or broken, searches within 24 blocks for an unoccupied second bed.
 *   3. Reports `allOccupied: true` when at least one bed is nearby/known, and every one of them is occupied.
 */
export function resolveAvailableBed(ctx: MinecraftCtx): { bedPos: Vec3 | null; allOccupied: boolean } {
  const { bot, base } = ctx;
  const me = bot.entity.position;
  let sawOccupiedBed = false;

  if (base?.bed && me.distanceTo(base.bed) <= BED_REACH) {
    const blk = bot.blockAt(base.bed);
    if (blk && isBedBlockName(blk.name)) {
      if (!isBedOccupied(bot, base.bed)) {
        return { bedPos: bedHeadOf(bot, base.bed), allOccupied: false };
      }
      sawOccupiedBed = true;
    } else if (blk === null || typeof bot.world?.raycast !== "function") {
      // Unloaded far chunk (or bare unit-test fakeBot without block world): trust saved base.bed
      return { bedPos: base.bed, allOccupied: false };
    }
  }

  for (const candidate of scanAlternativeBeds(bot)) {
    if (!isBedOccupied(bot, candidate)) {
      return { bedPos: candidate, allOccupied: false };
    }
    sawOccupiedBed = true;
  }

  return { bedPos: null, allOccupied: sawOccupiedBed };
}

/** Why the bot cannot go to bed right now, or null if it can. */
export function sleepProblem(ctx: MinecraftCtx, now = Date.now()): string | null {
  const { bot } = ctx;
  if (bot.isSleeping) return "already asleep";
  if (bot.time.isDay) return "it is day";
  const { bedPos, allOccupied } = resolveAvailableBed(ctx);
  if (allOccupied) return "all nearby beds are occupied";
  if (!bedPos) return "no bed in reach";
  if (nearestHostile(bot, HOSTILE_RANGE) !== null) return "a hostile is near";
  const refusal = refusedAt.get(bot);
  if (refusal && now - refusal.at < REFUSED_MS) {
    return refusal.reason.toLowerCase().includes("occupied")
      ? "the bed is occupied"
      : "sleep was refused a moment ago";
  }
  return null;
}

/** Walks to an unoccupied bed (base bed or a nearby spare bed) and sleeps until morning. */
export const sleep: Skill<MinecraftCtx> = {
  name: "sleep",
  effects: { inventory: "none" },
  description: "Go to an unoccupied bed and sleep through the night.",

  canRun(ctx) {
    return sleepProblem(ctx) === null;
  },

  async run(ctx, _target, signal) {
    const { bot, base } = ctx;
    let { bedPos, allOccupied } = resolveAvailableBed(ctx);
    if (!bedPos) {
      return { status: "failed", reason: allOccupied ? "the bed is occupied" : "no bed known" };
    }
    // Adopt an unoccupied spare bed if our base had none or its old bed was occupied
    if (base && (!base.bed || !bedHeadOf(bot, base.bed).equals(bedPos))) {
      base.bed = bedPos;
    }

    ctx.log(`sleep: heading for bed at ${bedPos}`);
    const walk = await ctx.locomotion.goTo(bedPos, { range: 2 }, signal);
    if (walk.status !== "done") return walk;

    // Re-check occupancy on arrival in case a campmate claimed it while we walked over
    if (isBedOccupied(bot, bedPos)) {
      const fallback = resolveAvailableBed(ctx);
      if (!fallback.bedPos) {
        refusedAt.set(bot, { at: Date.now(), reason: "the bed is occupied" });
        return withJourney({ status: "failed", reason: "the bed is occupied" }, walk);
      }
      bedPos = fallback.bedPos;
      if (base) base.bed = bedPos;
      const walk2 = await ctx.locomotion.goTo(bedPos, { range: 2 }, signal);
      if (walk2.status !== "done") return walk2;
    }

    const bed = bot.blockAt(bedPos);
    if (!bed || !bot.isABed(bed)) return withJourney({ status: "failed", reason: `no bed at ${bedPos}` }, walk);

    try {
      await watched(bot, "use_on", { block: bed.position }, () => doUseOnBlock(bot, bed), signal);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      refusedAt.set(bot, { at: Date.now(), reason });
      return withJourney({ status: "failed", reason }, walk);
    }
    return withJourney(await untilWake(bot, signal), walk);
  },
};

/** Resolves "done" when the bot wakes; on abort, gets out of bed and resolves "interrupted". */
function untilWake(bot: Bot, signal: AbortSignal): Promise<{ status: "done" | "interrupted" }> {
  return new Promise((resolve) => {
    const onWake = () => {
      signal.removeEventListener("abort", onAbort);
      resolve({ status: "done" });
    };
    const onAbort = () => {
      bot.off("wake", onWake);
      void doWake(bot).catch(() => {});
      resolve({ status: "interrupted" });
    };
    bot.once("wake", onWake);
    if (signal.aborted) return onAbort();
    signal.addEventListener("abort", onAbort, { once: true });
  });
}
