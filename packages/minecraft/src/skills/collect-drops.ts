import type { Skill } from "@familiar/contracts";
import type { Bot } from "mineflayer";
import type { Entity } from "../mc-types.js";
import type { MinecraftCtx } from "../skill-context.js";
import { parseTarget } from "../target.js";
import { hasEmptySlot, visibleDropsNear } from "./survival-helpers.js";

const COLLECT_RADIUS = 12;
const MAX_ITEMS = 4;
const PER_ITEM_MS = 3_500;

function resolveDropTargets(bot: Bot, target: string | undefined): Entity[] {
  if (!hasEmptySlot(bot)) return [];
  const all = visibleDropsNear(bot, bot.entity.position, COLLECT_RADIUS);
  if (target === undefined || target.trim() === "nearest:item" || target.trim() === "item") return all;
  const parsed = parseTarget(target);
  if (parsed?.kind === "entity") {
    const specific = all.find((e) => e.id === parsed.id);
    if (!specific) return [];
    return [specific, ...all.filter((e) => e.id !== specific.id)];
  }
  if (parsed?.kind === "nearest" && parsed.name === "item") return all;
  return [];
}

function totalItemCount(bot: Bot): number {
  let sum = 0;
  for (const item of bot.inventory.items()) sum += item.count;
  return sum;
}

/** Walks over up to 4 nearby visible dropped item entities to pick them up. */
export const collectDrops: Skill<MinecraftCtx> = {
  name: "collect_drops",
  description: "Walk over nearby dropped items within 12 blocks to pick them up.",
  parts: ["legs", "head"],

  canRun(ctx, target) {
    return resolveDropTargets(ctx.bot, target).length > 0;
  },

  async run(ctx, target, signal) {
    const { bot } = ctx;
    const initial = resolveDropTargets(bot, target);
    if (initial.length === 0) return { status: "failed", reason: "no reachable dropped items nearby" };

    let collected = 0;
    const triedIds = new Set<number>();
    const firstAim = `entity:${initial[0]!.id}`;

    for (let i = 0; i < MAX_ITEMS; i++) {
      if (signal.aborted) return { status: "interrupted" };
      if (!hasEmptySlot(bot)) break;

      const candidates =
        i === 0
          ? initial
          : visibleDropsNear(bot, bot.entity.position, COLLECT_RADIUS).filter((e) => !triedIds.has(e.id));
      const next = candidates.find((e) => !triedIds.has(e.id));
      if (!next) break;
      triedIds.add(next.id);

      const beforeCount = totalItemCount(bot);
      const pos = next.position.clone();
      await ctx.locomotion
        .goTo(pos, { range: 0 }, AbortSignal.any([signal, AbortSignal.timeout(PER_ITEM_MS)]))
        .catch(() => ({ status: "failed" as const }));
      if (signal.aborted) return { status: "interrupted" };

      const picked = !bot.entities?.[next.id] || next.isValid === false || totalItemCount(bot) > beforeCount;
      if (picked) collected++;
    }

    return { status: "done", aimedAt: firstAim, changes: { collected } };
  },
};
