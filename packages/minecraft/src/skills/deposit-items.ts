import { checkSpend, retain, retainReserve } from "../reserve.js";
import type { Skill } from "@familiar/contracts";
import { countByName } from "../encode/encode-self.js";
import { posId } from "../encode/scan-blocks.js";
import { withJourney } from "../locomotion/index.js";
import { doClose } from "../primitives/close.js";
import { doMoveItem } from "../primitives/move-item.js";
import { doOpen } from "../primitives/open.js";
import { watched } from "../primitives/watch.js";
import type { MinecraftCtx } from "../skill-context.js";
import {
  atContainer,
  chosenContainer,
  deriveWorkingKit,
  hasSpareToolToShare,
  itemTargetOf,
  MIN_SURPLUS_TO_BANK,
} from "./storage.js";

type Deposit = { type: number; name: string; count: number };

const ENCUMBERED_SLOTS = 9; // 25% of 36 slots

/**
 * Banks surplus items into a storage container while retaining the bot's dynamic working kit
 * (cortical `goal.wants` when set, else 1 best capability tool/weapon + `FIELD_SHARE` travel buffer).
 * Also accepts `item:<name>` to bank a specific item type, and updates `ctx.chests` memory on close.
 */
export const depositItems: Skill<MinecraftCtx> = {
  name: "deposit_items",
  description:
    "Bank surplus bulk and duplicate tools into a chest while keeping your 1 best tool of each kind and travel ration (use target item:<name> only if you specifically want to store one item type).",
  demanding: true,
  effects: { inventory: "remove", movesAgent: true, world: true },

  canRun(ctx, target) {
    return chosenContainer(ctx, target) !== null && toDeposit(ctx, target).length > 0;
  },

  whyBlocked(ctx, target) {
    if (!ctx?.bot || this.canRun(ctx, target)) return null;
    if (chosenContainer(ctx, target) === null) return `no reachable chest for ${target ?? "base"}`;
    return "nothing surplus to deposit — your active tools and survival kit stay equipped on you (only duplicate tools or excess bulk are deposited)";
  },

  validateStep(ctx, target, doneWhen) {
    if (target?.trim().toLowerCase().startsWith("item:") || typeof doneWhen !== "string") return null;
    const items = ctx?.bot?.inventory?.items?.() ?? [];
    const inv = countByName(items);
    for (const m of doneWhen.matchAll(/\bnot\s+carrying\s+(?:1\s+)?([a-z]+_(?:sword|pickaxe|axe|shovel|hoe))\b/gi)) {
      const toolName = m[1]!.toLowerCase();
      if ((inv[toolName] ?? 0) === 1) {
        return `general deposit_items keeps your 1 best ${toolName} on you, so "${doneWhen}" can never become true (only surplus bulk or duplicate tools are deposited; use target "item:${toolName}" to store a specific tool)`;
      }
    }
    return null;
  },

  async run(ctx, target, signal) {
    const { bot } = ctx;
    if (toDeposit(ctx, target).length === 0) return { status: "done", reason: "nothing to store" };
    const chest = chosenContainer(ctx, target);
    if (!chest) return { status: "failed", reason: `no chest at ${target ?? "base"}` };
    return atContainer(chest, async () => {
      ctx.log(`deposit_items: heading for ${chest.name} at ${chest.position}`);
      const walk = await ctx.locomotion.goTo(chest.position, { see: true }, signal);
      if (walk.status !== "done") return walk;

      const block = bot.blockAt(chest.position);
      if (!block || block.name !== chest.name) return withJourney({ status: "failed", reason: `no chest at ${chest.position}` }, walk);
      const window = await watched(bot, "open", { block: block.position }, () => doOpen(bot, block, signal), signal);
      if (!window) return withJourney({ status: "interrupted" }, walk);
      const stored: Record<string, number> = {};
      try {
        if (!("deposit" in window)) return withJourney({ status: "failed", reason: "container cannot be stored in" }, walk);
        for (const item of toDeposit(ctx, target)) {
          if (signal.aborted) return withJourney({ status: "interrupted" }, walk);
          try {
            checkSpend(bot, { [item.name]: item.count });
            await watched(bot, "move_item", {}, () => doMoveItem(window, item.type, item.count, "in"), signal);
            stored[item.name] = (stored[item.name] ?? 0) + item.count;
          } catch (error) {
            return withJourney({ status: "failed", reason: `could not store ${item.name}: ${error instanceof Error ? error.message : error}` }, walk);
          }
        }
        ctx.chests.remember(posId(chest.position), countByName(window.containerItems()), Date.now());
      } finally {
        await watched(bot, "close", {}, () => doClose(bot));
      }
      ctx.log(`deposit_items: stored ${Object.entries(stored).map(([k, v]) => `${v} ${k}`).join(", ") || "items"}`);
      return withJourney({ status: "done", changes: { stored } }, walk);
    });
  },
};

/** What to store right now: respects explicit `item:<name>`, explicit `goal.wants`, or dynamic working-kit surplus. */
export function toDeposit(ctx: MinecraftCtx, target?: string): Deposit[] {
  const items = ctx.bot.inventory.items();
  if (items.length === 0) return [];

  const specificItem = itemTargetOf(target);
  if (specificItem) {
    const wantedKeep: Record<string, number> = {};
    const counts = countByName(items);
    for (const w of ctx.wants()) retain(counts, w, wantedKeep);
    retainReserve(ctx.bot, counts, wantedKeep);
    return excessOver(
      items.filter((i) => i.name === specificItem),
      { [specificItem]: wantedKeep[specificItem] ?? 0 },
    );
  }

  const explicitWants = ctx.wants();
  const workingKit = deriveWorkingKit(ctx);
  if (explicitWants.length > 0) {
    return excessOver(items, workingKit);
  }

  // Autonomous central-place surplus: keep dynamic working kit, bank surplus once meaningful bulk/slots/spare tools accumulate!
  const surplus = excessOver(items, workingKit);
  if (surplus.length === 0) return [];
  const totalSurplusItems = surplus.reduce((s, d) => s + d.count, 0);
  const encumbered = items.length >= ENCUMBERED_SLOTS;
  if (totalSurplusItems >= MIN_SURPLUS_TO_BANK || encumbered || hasSpareToolToShare(items, workingKit)) {
    return surplus;
  }
  return [];
}

/** Stacks beyond what to keep of each item name, by item type. */
export function excessOver(items: Deposit[], keep: Record<string, number>): Deposit[] {
  const left = { ...keep };
  const byType = new Map<number, Deposit>();
  for (const item of items) {
    const kept = Math.min(item.count, left[item.name] ?? 0);
    left[item.name] = (left[item.name] ?? 0) - kept;
    const count = item.count - kept;
    if (count === 0) continue;
    const entry = byType.get(item.type) ?? { type: item.type, name: item.name, count: 0 };
    entry.count += count;
    byType.set(item.type, entry);
  }
  return [...byType.values()];
}
