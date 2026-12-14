// Stage 3 Pillar 3 & Pillar 4: Productive Capital Rationing, `hay_block` Grain Compaction & `decorated_pot` Storage.
// Treats reproductive seed stock (`wheat_seeds`, `potato`, `carrot`, `beetroot_seeds`) and woodlot saplings
// (`*_sapling`) as protected productive capital rather than immediate consumables, compacts abundant grain
// (`9 wheat -> hay_block`) when known in `RecipeBook`, and stores surplus grain directly into ceramic `decorated_pot`s.

import {
  carriedCount,
  craftItem,
  doEquip,
  doUseOnBlock,
  scanBlocks,
  sleepFor,
  watched,
  type MinecraftCtx,
} from "@familiar/minecraft";
import type { Vec3 } from "vec3";

export const DEFAULT_SEED_RESERVE = 8;
export const DEFAULT_SAPLING_RESERVE = 4;

const SEED_CAPITAL_ITEMS = new Set(["wheat_seeds", "potato", "carrot", "beetroot_seeds"]);
const POT_STORABLE_GRAIN = new Set(["wheat", "wheat_seeds", "potato", "carrot", "beetroot_seeds"]);

/**
 * Returns the untouchable productive capital floor for `item`:
 *   - `8` for reproductive seeds & seed-tubers (`wheat_seeds`, `potato`, `carrot`, `beetroot_seeds`)
 *   - `4` for woodlot saplings (`*_sapling`)
 *   - `0` for ordinary consumables and materials
 */
export function defaultCapitalReserve(item: string): number {
  if (SEED_CAPITAL_ITEMS.has(item)) return DEFAULT_SEED_RESERVE;
  if (item.endsWith("_sapling")) return DEFAULT_SAPLING_RESERVE;
  return 0;
}

/**
 * Stage 3 marginal item valuation:
 *   - Seed stock at or below `defaultCapitalReserve(item)` has marginal utility `0.95` (never bartered away!).
 *   - Agricultural tools (`*_hoe`, `shears`, `bucket`, `water_bucket`) and durable Neolithic vessels/bales
 *     carry elevated utility when scarce.
 */
export function stage3MarginalItemValue(item: string, baseValue: number, carried: number): number {
  const reserve = defaultCapitalReserve(item);
  if (reserve > 0 && carried <= reserve) {
    return Math.max(baseValue, 0.95);
  }
  if (item.endsWith("_hoe") || item === "shears" || item === "bucket" || item === "water_bucket") {
    return carried === 0 ? Math.max(baseValue, 0.88) : carried === 1 ? Math.max(baseValue, 0.72) : baseValue * 0.4;
  }
  if (item === "decorated_pot" || item === "loom" || item === "composter" || item === "barrel") {
    return carried === 0 ? Math.max(baseValue, 0.75) : baseValue * 0.45;
  }
  if (item === "hay_block") {
    return Math.max(baseValue, 0.68);
  }
  if (item === "bricks" || item === "mud_bricks" || item === "brick" || item === "clay_ball") {
    return carried < 16 ? Math.max(baseValue, 0.62) : baseValue;
  }
  return baseValue;
}

/**
 * Compacts abundant wheat harvest (`>= 18 wheat`, keeping `9+` loose wheat for bread/fodder) into `hay_block`
 * bales via `craftItem` (if `hay_block` has been discovered in `ctx.recipes`), and inserts surplus grain/seeds
 * above `capitalReserve` into a nearby ceramic `decorated_pot` (`1.20.3+ / 1.21.11` direct right-click storage).
 */
export async function compactAndStoreGrainCapital(
  ctx: MinecraftCtx,
  signal: AbortSignal,
): Promise<{ balesCrafted: number; potInserted: number }> {
  const { bot } = ctx;
  let balesCrafted = 0;
  let potInserted = 0;

  // 1. Compact surplus `9 wheat -> hay_block` while preserving loose wheat (`>= 9`) for baking & breeding!
  while (!signal.aborted && carriedCount(bot, "wheat") >= 18 && ctx.recipes?.has("hay_block")) {
    if (!craftItem.canRun(ctx, "item:hay_block")) break;
    const beforeBales = carriedCount(bot, "hay_block");
    const res = await craftItem.run(ctx, "item:hay_block", signal);
    const afterBales = carriedCount(bot, "hay_block");
    if (res.status !== "done" || afterBales <= beforeBales) break;
    balesCrafted += afterBales - beforeBales;
  }

  // 2. Store surplus grain/seeds above `capitalReserve` inside a nearby `decorated_pot`!
  const pots: Vec3[] = scanBlocks(bot, (n) => n === "decorated_pot", 14, 4);
  const potPos = pots[0];
  if (potPos && !signal.aborted) {
    const surplusStack = bot.inventory.items().find((i) => {
      if (!POT_STORABLE_GRAIN.has(i.name)) return false;
      const keep = Math.max(defaultCapitalReserve(i.name), i.name === "wheat" ? 6 : 0);
      return i.count > keep;
    });
    if (surplusStack) {
      if (bot.entity.position.offset(0, 1.62, 0).distanceTo(potPos.offset(0.5, 0.5, 0.5)) > 4.0) {
        await ctx.locomotion.goTo(potPos, { range: 2 }, signal).catch(() => {});
      }
      const potBlock = bot.blockAt(potPos);
      if (potBlock?.name === "decorated_pot") {
        const keep = Math.max(defaultCapitalReserve(surplusStack.name), surplusStack.name === "wheat" ? 6 : 0);
        const toInsert = Math.min(8, surplusStack.count - keep);
        for (let k = 0; k < toInsert; k++) {
          if (signal.aborted) break;
          const cur = bot.inventory.items().find((x) => x.name === surplusStack.name && x.count > keep);
          if (!cur) break;
          const beforeCount = carriedCount(bot, cur.name);
          if (bot.heldItem?.name !== cur.name) {
            await watched(bot, "equip", {}, () => doEquip(bot, cur), signal).catch(() => {});
          }
          await watched(bot, "use_on", { block: potPos }, () => doUseOnBlock(bot, potBlock), signal).catch(() => {});
          await sleepFor(70, signal).catch(() => {});
          const afterCount = carriedCount(bot, cur.name);
          if (afterCount < beforeCount) {
            potInserted += beforeCount - afterCount;
          } else {
            // Pot is full or holds a different item type
            break;
          }
        }
      }
    }
  }

  return { balesCrafted, potInserted };
}
