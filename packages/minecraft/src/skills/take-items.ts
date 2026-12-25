import type { ItemWant, Skill } from "@familiar/contracts";
import { countByName } from "../encode/encode-self.js";
import { posId } from "../encode/scan-blocks.js";
import { foodValue } from "../foods.js";
import { withJourney } from "../locomotion/index.js";
import type { Block } from "../mc-types.js";
import { doClose } from "../primitives/close.js";
import { doMoveItem } from "../primitives/move-item.js";
import { doOpen } from "../primitives/open.js";
import { watched } from "../primitives/watch.js";
import type { MinecraftCtx } from "../skill-context.js";
import {
  atContainer,
  chosenContainer,
  containerAt,
  deriveStorageDraw,
  itemTargetOf,
  stillWanted,
} from "./storage.js";

import { carriedFamilyCount, compatibleItem, matchesItemFamily } from "../resources.js";

const ANY_SAFE_FOOD = "__any_safe_food__";

function resolveMissingForChest(ctx: MinecraftCtx, target: string | undefined, chest: Block | null): ItemWant[] {
  const carried = countByName(ctx.bot.inventory.items());
  const specificItem = itemTargetOf(target);
  if (specificItem) {
    const shortage = ctx.shortage?.(specificItem);
    if (shortage !== undefined) return shortage ? [{ item: specificItem, count: shortage }] : [];
    const explicit = ctx.wants().find((w) => w.item === specificItem);
    const desired = explicit ? explicit.count : carriedFamilyCount(carried, specificItem) + 8;
    return stillWanted([{ item: specificItem, count: desired }], carried);
  }
  if (ctx.wants().length > 0) {
    return stillWanted(ctx.wants(), carried);
  }
  const known = chest ? ctx.chests.recall(posId(chest.position)) : undefined;
  return deriveStorageDraw(ctx, known?.contents ?? null);
}

/**
 * Withdraws needed items from a chest: either what the active goal `wants` carried, a specific `item:<name>`,
 * or the bot's travel ration (`FIELD_SHARE` = 50% of `provisionTarget`) when running low—leaving the rest of the
 * shared camp larder intact for campmates. Remembers what the chest held on close.
 */
export const takeItems: Skill<MinecraftCtx> = {
  name: "take_items",
  effects: {
    inventory: "add",
    canSupply(item, target) {
      const requested = itemTargetOf(target);
      return requested ? compatibleItem(requested, item) : undefined;
    },
  },
  description:
    "Draw needed travel rations, tools, or goal-wanted items from a chest (pos:x,y,z, base chest, item:<name>, or omit for auto-pick).",
  demanding: true,

  canRun(ctx, target) {
    if (ctx.bot.inventory.emptySlotCount() === 0) return false;
    const containerTarget = itemTargetOf(target) !== null ? undefined : target;
    const probeMissing = resolveMissingForChest(ctx, target, null);
    if (probeMissing.length === 0) return false;
    const chest = containerTarget === undefined ? pickChest(ctx, probeMissing) : chosenContainer(ctx, containerTarget);
    if (!chest) return false;
    const known = ctx.chests.recall(posId(chest.position));
    if (!known) return true; // uninspected chest: worth opening once to check!
    const exactMissing = resolveMissingForChest(ctx, target, chest);
    return exactMissing.length > 0 && holdsAny(ctx, known.contents, exactMissing);
  },

  /** Why it cannot start, by the same steps as `canRun`: said in full, since "not in reach" reads as "walk closer" and it never is that. */
  whyBlocked(ctx, target) {
    if (ctx.bot.inventory.emptySlotCount() === 0) return "no free slot to carry anything more — deposit something first";
    const containerTarget = itemTargetOf(target) !== null ? undefined : target;
    const probeMissing = resolveMissingForChest(ctx, target, null);
    if (probeMissing.length === 0) return "you already carry all that would be taken";
    const chest = containerTarget === undefined ? pickChest(ctx, probeMissing) : chosenContainer(ctx, containerTarget);
    if (!chest) return containerTarget === undefined ? null : `no chest is known at ${containerTarget}`;
    const known = ctx.chests.recall(posId(chest.position));
    if (!known) return null;
    const exactMissing = resolveMissingForChest(ctx, target, chest);
    if (exactMissing.length > 0 && holdsAny(ctx, known.contents, exactMissing)) return null;
    const holds = Object.entries(known.contents).filter(([, count]) => count > 0).map(([item, count]) => `${count} ${item}`);
    const wanted = exactMissing.map((w) => w.item).filter((item) => !item.startsWith("__"));
    return `the chest holds ${wanted.length ? `no ${wanted.join(" or ")}` : "nothing you are short of"} (it holds ${holds.length ? holds.slice(0, 8).join(", ") : "nothing"}) — being nearer will not help; get ${wanted.length ? "it" : "what you need"} another way`;
  },

  async run(ctx, target, signal) {
    const { bot } = ctx;
    const containerTarget = itemTargetOf(target) !== null ? undefined : target;
    const initialMissing = resolveMissingForChest(ctx, target, null);
    if (initialMissing.length === 0) return { status: "done", reason: "already carrying enough" };
    const chest = containerTarget === undefined ? pickChest(ctx, initialMissing) : chosenContainer(ctx, containerTarget);
    if (!chest) return { status: "failed", reason: `no chest at ${target ?? "base"}` };

    return atContainer(chest, async () => {
      ctx.log(`take_items: heading for ${chest.name} at ${chest.position}`);
      const walk = await ctx.locomotion.goTo(chest.position, { see: true }, signal);
      if (walk.status !== "done") return walk;

      const block = bot.blockAt(chest.position);
      if (!block || block.name !== chest.name) return withJourney({ status: "failed", reason: `no chest at ${chest.position}` }, walk);
      const window = await watched(bot, "open", { block: block.position }, () => doOpen(bot, block, signal), signal);
      if (!window) return withJourney({ status: "interrupted" }, walk);
      const taken: ItemWant[] = [];
      try {
        if (!("withdraw" in window)) return withJourney({ status: "failed", reason: "container cannot be taken from" }, walk);
        // Re-evaluate against the live container contents just opened!
        const liveContents = countByName(window.containerItems());
        ctx.chests.remember(posId(chest.position), liveContents, Date.now());
        const liveMissing = resolveMissingForChest(ctx, target, chest);

        for (const want of liveMissing) {
          if (signal.aborted) return withJourney({ status: "interrupted" }, walk);
          if (want.item === ANY_SAFE_FOOD) {
            let left = want.count;
            const foodStacks = window
              .containerItems()
              .filter((i) => foodValue(bot, i.name) !== null)
              .sort((a, b) => (foodValue(bot, b.name) ?? 0) - (foodValue(bot, a.name) ?? 0));
            for (const stack of foodStacks) {
              if (left <= 0 || signal.aborted) break;
              const count = Math.min(left, stack.count);
              await watched(bot, "move_item", {}, () => doMoveItem(window, stack.type, count, "out"), signal);
              taken.push({ item: stack.name, count });
              left -= count;
            }
            continue;
          }
          try {
            let left = want.count;
            for (const stack of window.containerItems()) {
              if (left <= 0 || signal.aborted) break;
              if (!matchesItemFamily(stack.name, want.item)) continue;
              // Earlier withdrawals may already have filled an overlapping family target.
              const count = Math.min(left, stack.count, ctx.shortage?.(stack.name, true) ?? left);
              if (count === 0) continue;
              await watched(bot, "move_item", {}, () => doMoveItem(window, stack.type, count, "out"), signal);
              taken.push({ item: stack.name, count });
              left -= count;
            }
          } catch (error) {
            // Withdraw throws when the inventory is full: keep what was taken.
            ctx.log(`take_items: stopped at ${want.item}: ${error instanceof Error ? error.message : error}`);
            break;
          }
        }
        ctx.chests.remember(posId(chest.position), countByName(window.containerItems()), Date.now());
      } finally {
        await watched(bot, "close", {}, () => doClose(bot));
      }
      ctx.log(`take_items: took ${taken.length ? describe(taken) : "nothing"}`);
      return withJourney({ status: "done", changes: { taken } }, walk);
    });
  },
};

/** The nearest remembered chest holding something wanted, else the base/nearby chest. */
function pickChest(ctx: MinecraftCtx, missing: ItemWant[]): Block | null {
  const me = ctx.bot.entity.position;
  const known = Object.entries(ctx.chests.entries())
    .filter(([, record]) => holdsAny(ctx, record.contents, missing))
    .map(([id]) => containerAt(ctx.bot, id))
    .filter((block): block is Block => block !== null)
    .sort((a, b) => a.position.distanceTo(me) - b.position.distanceTo(me));
  return known[0] ?? chosenContainer(ctx, undefined);
}

function holdsAny(ctx: MinecraftCtx, contents: Record<string, number>, wants: ItemWant[]): boolean {
  return wants.some((w) => {
    if (w.item === ANY_SAFE_FOOD) {
      return Object.entries(contents).some(([name, c]) => c > 0 && foodValue(ctx.bot, name) !== null);
    }
    return carriedFamilyCount(contents, w.item) > 0;
  });
}

function describe(wants: ItemWant[]): string {
  return wants.map((w) => `${w.count} ${w.item}`).join(", ");
}
