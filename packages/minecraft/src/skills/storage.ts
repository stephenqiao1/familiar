import type { ItemWant, SkillResult } from "@familiar/contracts";
import type { Bot } from "mineflayer";
import { countByName } from "../encode/encode-self.js";
import { posId } from "../encode/scan-blocks.js";
import { isContainer } from "../encode/scan-useful-blocks.js";
import { retain, retainReserve } from "../reserve.js";
import { carriedFamilyCount } from "../resources.js";
import { foodValue } from "../foods.js";
import type { Block } from "../mc-types.js";
import { blockOf } from "../primitives/aim.js";
import { normalizeBasePlaceTarget } from "../resolve-target.js";
import type { MinecraftCtx } from "../skill-context.js";
import { parseTarget } from "../target.js";
import { generateTinkerHypotheses } from "../tinker-templates.js";
import { bestCarriedToolTier, type ToolKind } from "../tools.js";
import { bestWeaponOf } from "../weapons.js";

// General storage helpers shared by `deposit_items` and `take_items`.
// Working-kit retention is derived dynamically from cortical `wants`, registry capabilities (1 best tool/weapon per role),
// active `tinker` hypotheses, and the hypothalamus's learned `provisionTarget` travel share (`FIELD_SHARE = 0.5`).

export const FIELD_SHARE = 0.5;
export const DRAW_SHARE = 0.35;
export const MIN_SURPLUS_TO_BANK = 6;
type CapabilityTool = ToolKind | "hoe";
const CAPABILITY_KINDS: readonly CapabilityTool[] = ["pickaxe", "axe", "shovel", "hoe"];
const RANGED_WEAPONS = ["crossbow", "bow", "trident"] as const;
const UTILITY_SINGLETONS = new Set(["shield", "flint_and_steel", "bucket", "water_bucket", "shears", "fishing_rod", "leather_boots"]);
const LIGHT_ITEMS = ["torch", "soul_torch", "lantern"] as const;

const CONTAINER_KEYWORDS = new Set(["base", "camp", "chest", "barrel", "container", "bed", "ahead", "held"]);

/** Parses an `item:<name>` target (or bare item name like `"wooden_pickaxe"`), returning `<name>` or null if `target` names a container/position instead. */
export function itemTargetOf(target: string | undefined): string | null {
  if (!target) return null;
  const parsed = parseTarget(target);
  if (parsed?.kind === "item") return parsed.name;
  if (parsed !== null) return null;
  const clean = target.trim().toLowerCase();
  if (/^[a-z0-9_]+$/.test(clean) && !CONTAINER_KEYWORDS.has(clean)) {
    return clean;
  }
  return null;
}

/** What the goal wants that the bot doesn't carry yet. */
export function stillWanted(wants: readonly ItemWant[], carried: Record<string, number>): ItemWant[] {
  return wants.map((w) => ({ item: w.item, count: w.count - carriedFamilyCount(carried, w.item) })).filter((w) => w.count > 0);
}

/** The container block a target points at (pos:x,y,z, nearest:chest, ahead, ...), or null if the target is not one. */
export function containerAt(bot: Bot, target: string): Block | null {
  const block = blockOf(bot, target);
  return block && isContainer(block.name) ? block : null;
}

/** The target's container, or with no container target the base chest (falling back to a visible nearby chest). */
export function chosenContainer(ctx: MinecraftCtx, target: string | undefined): Block | null {
  const rawContainerTarget = itemTargetOf(target) !== null ? undefined : target;
  const containerTarget = normalizeBasePlaceTarget(ctx.base, rawContainerTarget, "container");
  if (containerTarget) return containerAt(ctx.bot, containerTarget);
  if (ctx.base?.chest) {
    const baseBlock = containerAt(ctx.bot, posId(ctx.base.chest));
    if (baseBlock) return baseBlock;
  }
  const near = containerAt(ctx.bot, "nearest:chest");
  if (near && ctx.base && !ctx.base.chest) {
    ctx.base.chest = near.position.clone();
    ctx.base.camp ??= near.position.clone();
  }
  return near;
}

/** Does a storage skill's work at the container it chose, and reports that container as what the run was aimed at. */
export async function atContainer(chest: Block, work: () => Promise<SkillResult>): Promise<SkillResult> {
  return { ...(await work()), aimedAt: posId(chest.position) };
}

function bestToolItemOfKind(items: { name: string; count: number }[], kind: CapabilityTool): string | null {
  const tierRank = ["wooden", "golden", "stone", "iron", "diamond", "netherite"];
  let best: { name: string; rank: number } | null = null;
  for (const i of items) {
    if (!i.name.endsWith(`_${kind}`)) continue;
    const mat = i.name.slice(0, -(kind.length + 1));
    const rank = tierRank.indexOf(mat);
    if (!best || rank > best.rank) best = { name: i.name, rank };
  }
  return best?.name ?? null;
}

/**
 * Derives the bot's on-body working kit (`item -> maxCountToKeep`):
 *   1. Always retains 1 best item per physical capability (weapon, pickaxe, axe, shovel, hoe, utility),
 *      ingredients for any untried `tinker` hypothesis, and `FIELD_SHARE` (50%) of hypothalamic provision targets.
 *   2. Overlays any cortical `ctx.wants()` additively (`Math.max(baseline, want.count)`) so task-specific
 *      `wants` never strip the bot's active tool belt or survival ration during `deposit_items`.
 */
export function deriveWorkingKit(ctx: MinecraftCtx): Record<string, number> {
  const { bot } = ctx;
  const items = bot.inventory.items();
  const inv = countByName(items);
  const keep: Record<string, number> = {};
  const retainAtLeast = (name: string | null | undefined, count: number) => {
    if (!name || count <= 0) return;
    keep[name] = Math.max(keep[name] ?? 0, count);
  };

  // 1. Capability retention: 1 best melee weapon + 1 best ranged weapon & ammo + 1 best tool per physical capability + utility/watercraft/exogram kit.
  retainAtLeast(bestWeaponOf(items)?.name, 1);
  const bestRanged = RANGED_WEAPONS.find((w) => (inv[w] ?? 0) > 0);
  if (bestRanged) {
    retainAtLeast(bestRanged, 1);
    if ((inv.arrow ?? 0) > 0) retainAtLeast("arrow", Math.min(inv.arrow!, 32));
    if ((inv.spectral_arrow ?? 0) > 0) retainAtLeast("spectral_arrow", Math.min(inv.spectral_arrow!, 32));
  }
  for (const kind of CAPABILITY_KINDS) {
    retainAtLeast(bestToolItemOfKind(items, kind), 1);
  }
  for (const u of UTILITY_SINGLETONS) {
    if ((inv[u] ?? 0) > 0) retainAtLeast(u, 1);
  }
  const boatItem = Object.keys(inv).find((n) => (n.endsWith("_boat") || n.endsWith("_chest_boat")) && (inv[n] ?? 0) > 0);
  if (boatItem) retainAtLeast(boatItem, 1);
  const signItem = Object.keys(inv).find((n) => n.endsWith("_sign") && (inv[n] ?? 0) > 0);
  if (signItem) retainAtLeast(signItem, Math.min(inv[signItem]!, 3));
  const trapdoorItem = Object.keys(inv).find((n) => n.endsWith("_trapdoor") && !n.startsWith("iron_") && (inv[n] ?? 0) > 0);
  if (trapdoorItem) retainAtLeast(trapdoorItem, Math.min(inv[trapdoorItem]!, 2));

  // Retain untouchable reproductive seed/sapling capital when `ctx.capitalReserve` is active!
  if (ctx.capitalReserve) {
    for (const [name, have] of Object.entries(inv)) {
      const floor = ctx.capitalReserve(name);
      if (floor > 0 && have > 0) retainAtLeast(name, Math.min(have, floor));
    }
  }
  if ((inv.crafting_table ?? 0) > 0 && containerAt(bot, "nearest:crafting_table") === null) {
    retainAtLeast("crafting_table", 1);
  }

  // 2. Active zero-knowledge invention reserve: don't bank materials needed for an untried `tinker` hypothesis!
  if (ctx.recipes) {
    const hyps = generateTinkerHypotheses(inv, ctx.recipes, true, 2);
    for (const h of hyps) {
      const counts: Record<string, number> = {};
      for (const cell of h.grid) if (cell) counts[cell] = (counts[cell] ?? 0) + 1;
      for (const [mat, c] of Object.entries(counts)) retainAtLeast(mat, c);
    }
  }

  // 3. Hypothalamic travel buffer (`FIELD_SHARE` of live learned `provisionTarget`):
  //    - Edible items ranked highest nutritional value first from the item registry.
  const foodTarget = ctx.provisionTarget?.("food_stock") ?? 8;
  let foodBudget = Math.max(2, Math.ceil(FIELD_SHARE * foodTarget));
  const edibleStacks = Object.entries(inv)
    .map(([name, count]) => ({ name, count, points: foodValue(bot, name) }))
    .filter((e): e is { name: string; count: number; points: number } => e.points !== null && e.count > 0)
    .sort((a, b) => b.points - a.points);
  for (const e of edibleStacks) {
    if (foodBudget <= 0) break;
    const take = Math.min(e.count, foodBudget);
    retainAtLeast(e.name, take);
    foodBudget -= take;
  }

  //    - Light sources (`torches` provision target).
  const torchTarget = ctx.provisionTarget?.("carried_light") ?? 16;
  let lightBudget = Math.max(4, Math.ceil(FIELD_SHARE * torchTarget));
  for (const lightName of LIGHT_ITEMS) {
    const have = inv[lightName] ?? 0;
    if (have <= 0 || lightBudget <= 0) continue;
    const take = Math.min(have, lightBudget);
    retainAtLeast(lightName, take);
    lightBudget -= take;
  }

  // 4. Cortical task overlay: retain at least every item/count requested by `plan.wants` on top of the survival kit.
  for (const w of ctx.wants()) retain(inv, w, keep);
  retainReserve(bot, inv, keep);
  return keep;
}

/** Whether carried items include a spare tool/weapon beyond the single best capability item. */
export function hasSpareToolToShare(items: { name: string; count: number }[], keep: Record<string, number>): boolean {
  for (const i of items) {
    const isToolOrWeapon =
      i.name.endsWith("_pickaxe") ||
      i.name.endsWith("_sword") ||
      i.name.endsWith("_axe") ||
      i.name.endsWith("_shovel");
    if (isToolOrWeapon && i.count > (keep[i.name] ?? 0)) return true;
  }
  return false;
}

/**
 * Derives what an under-provisioned bot needs to draw from storage when `ctx.wants()` is empty:
 * never asks for more than `FIELD_SHARE` (50% of `provisionTarget`), leaving camp reserves intact for campmates!
 */
export function deriveStorageDraw(
  ctx: MinecraftCtx,
  availableInChest?: Record<string, number> | null,
): ItemWant[] {
  const explicit = ctx.wants();
  const items = ctx.bot.inventory.items();
  const carried = countByName(items);
  if (explicit.length > 0) return stillWanted(explicit, carried);

  const { bot } = ctx;
  const draws: ItemWant[] = [];

  // 1. Travel food ration when below `DRAW_SHARE` (or hungry with 0 food in pockets).
  const foodTarget = ctx.provisionTarget?.("food_stock") ?? 8;
  const drawTrigger = Math.max(2, Math.floor(DRAW_SHARE * foodTarget));
  const rationCap = Math.max(3, Math.ceil(FIELD_SHARE * foodTarget));
  const carriedFood = items
    .filter((i) => foodValue(bot, i.name) !== null)
    .reduce((s, i) => s + i.count, 0);

  if (carriedFood < drawTrigger || (carriedFood === 0 && bot.food < 18)) {
    let needed = rationCap - carriedFood;
    if (availableInChest) {
      const chestFoods = Object.entries(availableInChest)
        .map(([name, count]) => ({ name, count, points: foodValue(bot, name) }))
        .filter((e): e is { name: string; count: number; points: number } => e.points !== null && e.count > 0)
        .sort((a, b) => b.points - a.points);
      for (const cf of chestFoods) {
        if (needed <= 0) break;
        const take = Math.min(cf.count, needed);
        draws.push({ item: cf.name, count: take });
        needed -= take;
      }
    } else {
      // Uninspected chest: return a sentinel `__any_safe_food__` resolved live once opened!
      draws.push({ item: "__any_safe_food__", count: needed });
    }
  }

  // 2. Travel torch ration when below 25% of `torches` target.
  const torchTarget = ctx.provisionTarget?.("carried_light") ?? 16;
  const torchCap = Math.max(4, Math.ceil(FIELD_SHARE * torchTarget));
  const carriedTorches = carried.torch ?? 0;
  if (carriedTorches < Math.floor(0.25 * torchTarget)) {
    const needTorches = torchCap - carriedTorches;
    if (!availableInChest || (availableInChest.torch ?? 0) > 0) {
      draws.push({ item: "torch", count: availableInChest ? Math.min(needTorches, availableInChest.torch ?? 0) : needTorches });
    }
  }

  // 3. Missing core tool (`pickaxe` or `sword`) when a spare sits in the chest!
  for (const kind of ["pickaxe", "sword"] as const) {
    if (bestCarriedToolTier(items, kind) >= 0) continue;
    if (availableInChest) {
      const chestItems = Object.entries(availableInChest)
        .filter(([, c]) => c > 0)
        .map(([name, count]) => ({ name, count }));
      const best = bestToolItemOfKind(chestItems, kind);
      if (best) draws.push({ item: best, count: 1 });
    }
  }

  return draws.filter((d) => d.count > 0);
}
