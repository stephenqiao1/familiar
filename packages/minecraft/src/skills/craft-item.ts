import type { Lack, Skill } from "@familiar/contracts";
import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";
import { sleepFor } from "../abort.js";
import { compatibleItem, matchesItemFamily } from "../resources.js";
import { spendableInventory, spendableStacks } from "../reserve.js";
import { countByName } from "../encode/encode-self.js";
import { posId } from "../encode/scan-blocks.js";
import { isHearth, isWorkstation } from "../encode/scan-useful-blocks.js";
import { foodValue } from "../foods.js";
import type { Block } from "../mc-types.js";
import { findPlacementSpot } from "../placement.js";
import { REACH } from "../primitives/aim.js";
import { doClose } from "../primitives/close.js";
import { availableRecipe, doCraft } from "../primitives/craft.js";
import { doMoveItem } from "../primitives/move-item.js";
import { doOpen } from "../primitives/open.js";
import { doPlaceNearby } from "../primitives/place-block.js";
import { doCraftKnownGrid } from "../primitives/tinker-grid.js";
import { watched } from "../primitives/watch.js";
import {
  ingredientsOfGrid,
  instantiateRecipeGrid,
  isInterchangeableIngredient,
  type DiscoveredRecipe,
  type RecipeBook,
} from "../recipe-book.js";
import type { MinecraftCtx } from "../skill-context.js";
import { bestCarriedToolTier } from "../tools.js";
import { atContainer, containerAt } from "./storage.js";
import { carriedCount, isPerceivedBlockPos, parseItemNameTarget, scanMatchingBlocks } from "./survival-helpers.js";

const TABLE_SCAN_RADIUS = 16;
const REMEMBERED_TABLE_RADIUS = 24;
const TABLE_WALK_RANGE = 3;
const rememberedTables = new WeakMap<object, Vec3>();

const STONE_CRAFT_MATS = ["cobblestone", "cobbled_deepslate", "blackstone"] as const;
const RAW_SMELT_ITEMS = new Set([
  "raw_iron",
  "raw_copper",
  "raw_gold",
  "iron_ore",
  "copper_ore",
  "gold_ore",
  "beef",
  "porkchop",
  "mutton",
  "chicken",
  "salmon",
  "cod",
  "potato",
]);

const BED_COLORS = [
  "white",
  "light_gray",
  "gray",
  "black",
  "brown",
  "red",
  "orange",
  "yellow",
  "lime",
  "green",
  "cyan",
  "light_blue",
  "blue",
  "purple",
  "magenta",
  "pink",
] as const;

interface SurvivalRecipeSpec {
  requiresTable: boolean;
  planks?: number;
  sticks?: number;
  logsSameItem?: number;
  anyOf?: readonly { names: readonly string[]; count: number }[];
}

interface CraftPlan {
  targetName: string;
  targetId: number;
  requiresTable: boolean;
  /** Ordered 2x2 crafts to perform first (plank conversions in legacy path). */
  logConversions: string[];
  /** Number of 2-plank -> 4-stick crafts to perform (legacy path when `ctx.recipes` is omitted). */
  stickBatches: number;
  /** Whether a crafting_table must be crafted before placing. */
  craftTableFirst: boolean;
  /** True when planned purely from the bot's personal `RecipeBook` without `bot.recipesFor`. */
  fromBook?: boolean;
  /** Concrete 2x2 grids to execute in order when `fromBook` is true. */
  prereqGrids?: { output: string; grid: (string | null)[] }[];
  /** Concrete final 2x2 or 3x3 grid to execute when `fromBook` is true. */
  finalGrid?: (string | null)[];
  /** Exact missing ingredients to draw from nearby workshop chest(s) before crafting. */
  chestWithdrawals?: { chestId: string; items: { item: string; count: number }[] }[];
}

function plankNameForLog(name: string): string | null {
  const clean = name.startsWith("stripped_") ? name.slice("stripped_".length) : name;
  if (clean.endsWith("_log")) return `${clean.slice(0, -4)}_planks`;
  if (clean.endsWith("_stem")) return `${clean.slice(0, -5)}_planks`;
  return null;
}

function recipeSpecFor(name: string): SurvivalRecipeSpec | null {
  switch (name) {
    case "stick":
      return { requiresTable: false, planks: 2 };
    case "crafting_table":
      return { requiresTable: false, planks: 4 };
    case "torch":
      return { requiresTable: false, sticks: 1, anyOf: [{ names: ["coal", "charcoal"], count: 1 }] };
    case "wooden_pickaxe":
    case "wooden_axe":
      return { requiresTable: true, planks: 3, sticks: 2 };
    case "wooden_sword":
      return { requiresTable: true, planks: 2, sticks: 1 };
    case "wooden_shovel":
      return { requiresTable: true, planks: 1, sticks: 2 };
    case "wooden_hoe":
      return { requiresTable: true, planks: 2, sticks: 2 };
    case "stone_pickaxe":
    case "stone_axe":
      return { requiresTable: true, sticks: 2, anyOf: [{ names: STONE_CRAFT_MATS, count: 3 }] };
    case "stone_sword":
      return { requiresTable: true, sticks: 1, anyOf: [{ names: STONE_CRAFT_MATS, count: 2 }] };
    case "stone_shovel":
      return { requiresTable: true, sticks: 2, anyOf: [{ names: STONE_CRAFT_MATS, count: 1 }] };
    case "stone_hoe":
      return { requiresTable: true, sticks: 2, anyOf: [{ names: STONE_CRAFT_MATS, count: 2 }] };
    case "iron_pickaxe":
    case "iron_axe":
      return { requiresTable: true, sticks: 2, anyOf: [{ names: ["iron_ingot"], count: 3 }] };
    case "iron_sword":
      return { requiresTable: true, sticks: 1, anyOf: [{ names: ["iron_ingot"], count: 2 }] };
    case "iron_shovel":
      return { requiresTable: true, sticks: 2, anyOf: [{ names: ["iron_ingot"], count: 1 }] };
    case "diamond_pickaxe":
    case "diamond_axe":
      return { requiresTable: true, sticks: 2, anyOf: [{ names: ["diamond"], count: 3 }] };
    case "diamond_sword":
      return { requiresTable: true, sticks: 1, anyOf: [{ names: ["diamond"], count: 2 }] };
    case "diamond_shovel":
      return { requiresTable: true, sticks: 2, anyOf: [{ names: ["diamond"], count: 1 }] };
    case "shield":
      return { requiresTable: true, planks: 6, anyOf: [{ names: ["iron_ingot"], count: 1 }] };
    case "iron_chestplate":
      return { requiresTable: true, anyOf: [{ names: ["iron_ingot"], count: 8 }] };
    case "iron_leggings":
      return { requiresTable: true, anyOf: [{ names: ["iron_ingot"], count: 7 }] };
    case "iron_helmet":
      return { requiresTable: true, anyOf: [{ names: ["iron_ingot"], count: 5 }] };
    case "iron_boots":
      return { requiresTable: true, anyOf: [{ names: ["iron_ingot"], count: 4 }] };
    case "diamond_chestplate":
      return { requiresTable: true, anyOf: [{ names: ["diamond"], count: 8 }] };
    case "diamond_leggings":
      return { requiresTable: true, anyOf: [{ names: ["diamond"], count: 7 }] };
    case "diamond_helmet":
      return { requiresTable: true, anyOf: [{ names: ["diamond"], count: 5 }] };
    case "diamond_boots":
      return { requiresTable: true, anyOf: [{ names: ["diamond"], count: 4 }] };
    case "bucket":
      return { requiresTable: true, anyOf: [{ names: ["iron_ingot"], count: 3 }] };
    case "shears":
      return { requiresTable: false, anyOf: [{ names: ["iron_ingot"], count: 2 }] };
    case "bread":
      return { requiresTable: true, anyOf: [{ names: ["wheat"], count: 3 }] };
    case "campfire":
      return { requiresTable: true, logsSameItem: 3, sticks: 3, anyOf: [{ names: ["coal", "charcoal"], count: 1 }] };
    case "furnace":
      return { requiresTable: true, anyOf: [{ names: STONE_CRAFT_MATS, count: 8 }] };
    case "chest":
      return { requiresTable: true, planks: 8 };
    default:
      if (name.endsWith("_bed")) {
        const color = name.slice(0, -4);
        return { requiresTable: true, planks: 3, anyOf: [{ names: [`${color}_wool`], count: 3 }] };
      }
      return null;
  }
}

export function rememberCraftingTable(bot: object, pos: Vec3): void {
  rememberedTables.set(bot, pos.clone());
}

export function rememberedCraftingTable(bot: Bot): Vec3 | null {
  const remembered = rememberedTables.get(bot);
  if (
    remembered &&
    remembered.distanceTo(bot.entity.position) <= REMEMBERED_TABLE_RADIUS &&
    bot.blockAt(remembered)?.name === "crafting_table"
  ) {
    return remembered;
  }
  return null;
}

function nearestPerceivedTable(bot: Bot, radius = TABLE_SCAN_RADIUS): Vec3 | null {
  const hits = scanMatchingBlocks(bot, (name) => name === "crafting_table", radius, 32);
  const seen = hits.find((pos) => isPerceivedBlockPos(bot, pos)) ?? null;
  if (seen) {
    rememberCraftingTable(bot, seen);
    return seen;
  }
  return rememberedCraftingTable(bot);
}

function tableInReach(bot: Bot): Block | null {
  const eyes = bot.entity.position.offset(0, bot.entity.height ?? 1.62, 0);
  const hits = scanMatchingBlocks(bot, (name) => name === "crafting_table", REACH + 1, 16);
  for (const pos of hits) {
    if (eyes.distanceTo(pos.offset(0.5, 0.5, 0.5)) <= REACH + 0.5) {
      const b = bot.blockAt(pos);
      if (b?.name === "crafting_table") return b;
    }
  }
  return null;
}

function botKnowsRecipe(bot: Bot, itemId: number, requiresTable: boolean): boolean {
  if (typeof bot.recipesAll === "function") {
    return bot.recipesAll(itemId, null, requiresTable ? true : null).length > 0;
  }
  return true;
}

/**
 * Plans a craft purely from the bot's own discovered `RecipeBook` (recursively resolving any
 * 2x2 intermediates like planks, sticks, and crafting_table that the bot has ALSO discovered,
 * and substituting interchangeable material-family items like `birch_planks` for `oak_planks`),
 * without ever consulting `bot.recipesFor` or hardcoded recipe tables.
 */
function planFromRecipeBook(
  bot: Bot,
  itemName: string,
  book: RecipeBook,
  extraInv?: Record<string, number>,
): (CraftPlan & { extraConsumed?: Record<string, number> }) | null {
  const targetRec = book.get(itemName);
  if (!targetRec) return null;

  const pocketInv = spendableInventory(bot);
  const startInv: Record<string, number> = { ...pocketInv };
  if (extraInv) {
    for (const [k, c] of Object.entries(extraInv)) {
      if (c > 0) startInv[k] = (startInv[k] ?? 0) + c;
    }
  }
  let inv: Record<string, number> = { ...startInv };
  let minInv: Record<string, number> = { ...startInv };
  const recordMin = (k: string) => {
    const cur = inv[k] ?? 0;
    if (cur < (minInv[k] ?? 0)) minInv[k] = cur;
  };
  const prereqGrids: { output: string; grid: (string | null)[] }[] = [];
  const nearTable = nearestPerceivedTable(bot, TABLE_SCAN_RADIUS);
  const canPlaceTable = findPlacementSpot(bot, false) !== null;
  const requiresTable = targetRec.size === 3;

  const consumeGrid = (grid: readonly (string | null)[]) => {
    for (const [k, c] of Object.entries(ingredientsOfGrid(grid))) {
      inv[k] = (inv[k] ?? 0) - c;
      recordMin(k);
    }
  };

  const countEquiv = (mat: string, output: string): number =>
    Object.entries(inv).reduce((s, [k, c]) => (c > 0 && isInterchangeableIngredient(mat, output, k) ? s + c : s), 0);

  const all2x2 = book.list().filter((r) => r.size === 2);

  const ensureRecipeGrid = (rec: DiscoveredRecipe, depth = 0): (string | null)[] | null => {
    for (let pass = 0; pass < 10; pass++) {
      const ready = instantiateRecipeGrid(rec, inv);
      if (ready) return ready;
      if (depth >= 4) return null;

      // Pick the first deficient ingredient class (or any 2x2-producible ingredient class if two slots share one pool).
      const entries = Object.entries(rec.ingredients);
      const deficient =
        entries.find(([mat, needed]) => countEquiv(mat, rec.output) < needed) ??
        entries.find(([mat]) => all2x2.some((sub) => isInterchangeableIngredient(mat, rec.output, sub.output)));
      if (!deficient) return null;

      const [mat] = deficient;
      let produced = false;
      for (const sub of all2x2) {
        if (!isInterchangeableIngredient(mat, rec.output, sub.output)) continue;
        const snapInv = { ...inv };
        const snapMin = { ...minInv };
        const snapLen = prereqGrids.length;
        const subGrid = ensureRecipeGrid(sub, depth + 1);
        if (subGrid) {
          consumeGrid(subGrid);
          inv[sub.output] = (inv[sub.output] ?? 0) + sub.makes;
          prereqGrids.push({ output: sub.output, grid: subGrid });
          produced = true;
          break;
        }
        inv = snapInv;
        minInv = snapMin;
        prereqGrids.length = snapLen;
      }
      if (!produced) return null;
    }
    return instantiateRecipeGrid(rec, inv);
  };

  if (requiresTable && nearTable === null) {
    if (!canPlaceTable) return null;
    const neededTables = itemName === "crafting_table" ? 2 : 1;
    while ((inv.crafting_table ?? 0) < neededTables) {
      const tableRec = book.get("crafting_table");
      if (!tableRec || tableRec.size !== 2) return null;
      const tGrid = ensureRecipeGrid(tableRec, 1);
      if (!tGrid) return null;
      consumeGrid(tGrid);
      inv.crafting_table = (inv.crafting_table ?? 0) + tableRec.makes;
      prereqGrids.push({ output: tableRec.output, grid: tGrid });
    }
    inv.crafting_table = (inv.crafting_table ?? 0) - 1;
    recordMin("crafting_table");
  }

  const finalGrid = ensureRecipeGrid(targetRec, 0);
  if (!finalGrid) return null;
  consumeGrid(finalGrid);

  let extraConsumed: Record<string, number> | undefined;
  if (extraInv) {
    const needed: Record<string, number> = {};
    for (const [k, startCount] of Object.entries(startInv)) {
      const usedFromStart = Math.max(0, startCount - (minInv[k] ?? startCount));
      const deficit = Math.max(0, usedFromStart - (pocketInv[k] ?? 0));
      if (deficit > 0) needed[k] = deficit;
    }
    if (Object.keys(needed).length > 0) extraConsumed = needed;
  }

  return {
    targetName: itemName,
    targetId: 0,
    requiresTable,
    logConversions: prereqGrids.map((p) => p.output),
    stickBatches: 0,
    craftTableFirst: false,
    fromBook: true,
    prereqGrids,
    finalGrid,
    ...(extraConsumed ? { extraConsumed } : {}),
  };
}

/** Nearby remembered workshop chests within `TABLE_SCAN_RADIUS` (16 blocks), nearest first. */
function nearbyWorkshopChests(ctx: MinecraftCtx): { id: string; block: Block; contents: Record<string, number> }[] {
  const me = ctx.bot.entity?.position;
  if (!me || !ctx.chests) return [];
  const out: { id: string; block: Block; contents: Record<string, number>; dist: number }[] = [];
  for (const [id, rec] of Object.entries(ctx.chests.entries())) {
    const block = containerAt(ctx.bot, id);
    if (!block) continue;
    const dist = block.position.distanceTo(me);
    if (dist > TABLE_SCAN_RADIUS) continue;
    out.push({ id, block, contents: rec.contents, dist });
  }
  out.sort((a, b) => a.dist - b.dist);
  return out.map(({ id, block, contents }) => ({ id, block, contents }));
}

function allocateChestWithdrawals(
  chests: readonly { id: string; contents: Record<string, number> }[],
  deficit: Record<string, number>,
): { chestId: string; items: { item: string; count: number }[] }[] {
  const left = { ...deficit };
  const withdrawals: { chestId: string; items: { item: string; count: number }[] }[] = [];
  for (const ch of chests) {
    const items: { item: string; count: number }[] = [];
    for (const [item, need] of Object.entries(left)) {
      if (need <= 0) continue;
      const have = ch.contents[item] ?? 0;
      if (have <= 0) continue;
      const take = Math.min(need, have);
      items.push({ item, count: take });
      left[item] = need - take;
    }
    if (items.length > 0) withdrawals.push({ chestId: ch.id, items });
  }
  return withdrawals;
}

/** Plans a craft using pocket inventory first, falling back to nearby workshop chests (`<= 16` blocks) when `ctx.recipes` is present. */
function planCraftWithWorkshop(ctx: MinecraftCtx, itemName: string): CraftPlan | null {
  const direct = planCraftItem(ctx.bot, itemName, ctx.recipes);
  if (direct) return direct;
  if (!ctx.recipes) return null;
  const workshopChests = nearbyWorkshopChests(ctx);
  if (workshopChests.length === 0) return null;
  const combinedExtra: Record<string, number> = {};
  for (const ch of workshopChests) {
    for (const [item, count] of Object.entries(ch.contents)) {
      if (count > 0) combinedExtra[item] = (combinedExtra[item] ?? 0) + count;
    }
  }
  const withChest = planFromRecipeBook(ctx.bot, itemName, ctx.recipes, combinedExtra);
  if (!withChest) return null;
  const chestWithdrawals = withChest.extraConsumed ? allocateChestWithdrawals(workshopChests, withChest.extraConsumed) : undefined;
  return {
    ...withChest,
    ...(chestWithdrawals?.length ? { chestWithdrawals } : {}),
  };
}

/** Computes a verified multi-step craft plan for `itemName`, or null if unknown in `recipes` or ingredients/table/space are lacking. */
export function planCraftItem(bot: Bot, itemName: string, recipes?: RecipeBook): CraftPlan | null {
  if (recipes) return planFromRecipeBook(bot, itemName, recipes);
  const entry = bot.registry?.itemsByName?.[itemName];
  if (!entry) return null;

  // 1. Directly craftable right now in 2x2 inventory grid.
  if (availableRecipe(bot, entry.id, null)) {
    return { targetName: itemName, targetId: entry.id, requiresTable: false, logConversions: [], stickBatches: 0, craftTableFirst: false };
  }

  const nearTable = nearestPerceivedTable(bot, TABLE_SCAN_RADIUS);
  const carriedTables = carriedCount(bot, "crafting_table") - (itemName === "crafting_table" ? 1 : 0);
  const canPlaceTable = findPlacementSpot(bot, false) !== null;

  // 2. Directly craftable right now at an existing or carried 3x3 crafting table.
  if ((nearTable !== null || (carriedTables >= 1 && canPlaceTable)) && availableRecipe(bot, entry.id, true)) {
    return { targetName: itemName, targetId: entry.id, requiresTable: true, logConversions: [], stickBatches: 0, craftTableFirst: false };
  }

  // 3. Multi-step Survival prerequisite conversion (logs -> planks -> sticks / crafting_table).
  const spec = recipeSpecFor(itemName);
  if (!spec || !botKnowsRecipe(bot, entry.id, spec.requiresTable)) return null;

  if (spec.anyOf) {
    for (const req of spec.anyOf) {
      if (!req.names.some((n) => carriedCount(bot, n) >= req.count)) return null;
    }
  }

  interface WoodSpecies {
    plankName: string;
    planks: number;
    convertibleLogs: { logName: string; count: number }[];
  }
  const speciesMap = new Map<string, WoodSpecies>();
  const ensureSpecies = (plankName: string): WoodSpecies => {
    let s = speciesMap.get(plankName);
    if (!s) {
      s = { plankName, planks: 0, convertibleLogs: [] };
      speciesMap.set(plankName, s);
    }
    return s;
  };

  const rawLogs: { logName: string; plankName: string | null; count: number }[] = [];
  for (const item of spendableStacks(bot)) {
    if (item.name.endsWith("_planks")) {
      ensureSpecies(item.name).planks += item.count;
      continue;
    }
    const plankName = plankNameForLog(item.name);
    if (plankName) {
      rawLogs.push({ logName: item.name, plankName, count: item.count });
    }
  }

  // Reserve raw logs first if the final recipe consumes logs directly (e.g. campfire = 3 logs).
  if (spec.logsSameItem) {
    const logSlot = rawLogs.find((l) => l.count >= spec.logsSameItem!);
    if (!logSlot) return null;
    logSlot.count -= spec.logsSameItem;
  }

  for (const l of rawLogs) {
    if (l.count <= 0 || !l.plankName) continue;
    const plankEntry = bot.registry?.itemsByName?.[l.plankName];
    if (!plankEntry || !availableRecipe(bot, plankEntry.id, null)) continue;
    ensureSpecies(l.plankName).convertibleLogs.push({ logName: l.logName, count: l.count });
  }

  const speciesList = [...speciesMap.values()];
  const logConversions: string[] = [];
  const totalAvailable = (s: WoodSpecies) => s.planks + 4 * s.convertibleLogs.reduce((sum, l) => sum + l.count, 0);

  const consumePlanks = (needed: number): boolean => {
    speciesList.sort((a, b) => totalAvailable(b) - totalAvailable(a));
    const best = speciesList[0];
    if (!best || totalAvailable(best) < needed) return false;
    while (best.planks < needed) {
      const src = best.convertibleLogs.find((l) => l.count > 0);
      if (!src) return false;
      src.count--;
      best.planks += 4;
      logConversions.push(best.plankName);
    }
    best.planks -= needed;
    return true;
  };

  let craftTableFirst = false;
  if (spec.requiresTable && nearTable === null && !(carriedTables >= 1 && canPlaceTable)) {
    const tableEntry = bot.registry?.itemsByName?.["crafting_table"];
    if (!canPlaceTable || !tableEntry || !botKnowsRecipe(bot, tableEntry.id, false)) return null;
    const hadNoConversions = logConversions.length === 0;
    if (!consumePlanks(4)) return null;
    if (hadNoConversions && logConversions.length === 0 && !availableRecipe(bot, tableEntry.id, null)) return null;
    craftTableFirst = true;
  }

  let stickBatches = 0;
  const neededSticks = Math.max(0, (spec.sticks ?? 0) - carriedCount(bot, "stick"));
  if (neededSticks > 0) {
    const stickEntry = bot.registry?.itemsByName?.["stick"];
    if (!stickEntry || !botKnowsRecipe(bot, stickEntry.id, false)) return null;
    stickBatches = Math.ceil(neededSticks / 4);
    const hadNoConversions = logConversions.length === 0;
    for (let i = 0; i < stickBatches; i++) {
      if (!consumePlanks(2)) return null;
    }
    if (hadNoConversions && logConversions.length === 0 && !availableRecipe(bot, stickEntry.id, null)) return null;
  }

  if ((spec.planks ?? 0) > 0 && !consumePlanks(spec.planks!)) return null;

  if (logConversions.length === 0 && stickBatches === 0 && !availableRecipe(bot, entry.id, spec.requiresTable ? true : null)) {
    return null;
  }

  return {
    targetName: itemName,
    targetId: entry.id,
    requiresTable: spec.requiresTable,
    logConversions,
    stickBatches,
    craftTableFirst,
  };
}

function candidateNamesForTarget(bot: Bot, name: string): string[] {
  switch (name) {
    case "planks": {
      const names: string[] = [];
      for (const item of spendableStacks(bot)) {
        const plank = plankNameForLog(item.name);
        if (plank && !names.includes(plank)) names.push(plank);
      }
      return names.length > 0 ? names : ["oak_planks"];
    }
    case "bed": {
      const beds = BED_COLORS.map((c) => `${c}_bed`);
      const matchingWool = BED_COLORS.filter((c) => carriedCount(bot, `${c}_wool`) >= 3).map((c) => `${c}_bed`);
      return [...matchingWool, ...beds.filter((b) => !matchingWool.includes(b))];
    }
    case "pickaxe":
      return ["netherite_pickaxe", "diamond_pickaxe", "iron_pickaxe", "stone_pickaxe", "wooden_pickaxe"];
    case "sword":
      return ["netherite_sword", "diamond_sword", "iron_sword", "stone_sword", "wooden_sword"];
    case "axe":
      return ["netherite_axe", "diamond_axe", "iron_axe", "stone_axe", "wooden_axe"];
    case "shovel":
      return ["netherite_shovel", "diamond_shovel", "iron_shovel", "stone_shovel", "wooden_shovel"];
    default:
      return [name];
  }
}

function hasGearOrCarried(bot: Bot, predicate: (name: string) => boolean): boolean {
  if (bot.inventory.items().some((i) => predicate(i.name))) return true;
  const slots = bot.inventory.slots;
  if (!slots) return false;
  for (const idx of [5, 6, 7, 8, 45]) {
    const eq = slots[idx];
    if (eq && predicate(eq.name)) return true;
  }
  return false;
}

function hasArmorTierAtLeast(bot: Bot, suffix: "_helmet" | "_chestplate" | "_leggings" | "_boots", minTier: number): boolean {
  const tiers: Record<string, number> = { leather: 0, golden: 1, chainmail: 2, iron: 3, diamond: 4, netherite: 5 };
  return hasGearOrCarried(bot, (name) => {
    if (!name.endsWith(suffix)) return false;
    const mat = name.slice(0, -suffix.length);
    return (tiers[mat] ?? -1) >= minTier;
  });
}

function hasLitHearthWithin(bot: Bot, radius: number): boolean {
  const hits = scanMatchingBlocks(bot, isHearth, radius, 16);
  return hits.some((pos) => {
    const b = bot.blockAt(pos);
    return Boolean(b && b.getProperties?.()?.lit !== false && isPerceivedBlockPos(bot, pos));
  });
}

function hasFurnaceWithin(bot: Bot, radius: number): boolean {
  const hits = scanMatchingBlocks(bot, (n) => isWorkstation(n) && n !== "crafting_table", radius, 16);
  return hits.some((pos) => isPerceivedBlockPos(bot, pos));
}

function accessibleItemsOf(ctx: MinecraftCtx): { name: string; count: number }[] {
  const counts = countByName(ctx.bot.inventory.items());
  if (ctx.chests) {
    for (const rec of Object.values(ctx.chests.entries())) {
      for (const [name, count] of Object.entries(rec.contents)) {
        if (count > 0) counts[name] = (counts[name] ?? 0) + count;
      }
    }
  }
  return Object.entries(counts).map(([name, count]) => ({ name, count }));
}

function chooseAutoCraftPlan(ctx: MinecraftCtx): CraftPlan | null {
  const { bot } = ctx;
  const items = bot.inventory.items();
  const accessible = accessibleItemsOf(ctx);
  const accessibleCount = (name: string): number =>
    accessible.reduce((sum, i) => (i.name === name ? sum + i.count : sum), 0);

  // 1. Goal wants that we can craft right now (using pockets or nearby workshop chests).
  for (const want of ctx.wants()) {
    if (carriedCount(bot, name => matchesItemFamily(name, want.item)) >= want.count) continue;
    for (const candidate of candidateNamesForTarget(bot, want.item)) {
      const plan = planCraftWithWorkshop(ctx, candidate);
      if (plan) return plan;
    }
  }

  const tryPick = (name: string): CraftPlan | null => planCraftWithWorkshop(ctx, name);

  // 2. wooden_pickaxe (if no pickaxe in pockets OR remembered chests).
  const pickTier = bestCarriedToolTier(accessible, "pickaxe");
  if (pickTier < 0) {
    const p = tryPick("wooden_pickaxe");
    if (p) return p;
  }

  // 3. stone_pickaxe (if no stone+ pickaxe).
  if (pickTier < 1) {
    const p = tryPick("stone_pickaxe");
    if (p) return p;
  }

  // 4. stone_sword (if no stone+ sword).
  const swordTier = bestCarriedToolTier(accessible, "sword");
  if (swordTier < 1) {
    const p = tryPick("stone_sword");
    if (p) return p;
  }

  // 5. Iron progression: iron_pickaxe -> iron_sword -> shield -> iron armor.
  if (accessibleCount("iron_ingot") >= 1) {
    if (pickTier < 2) {
      const p = tryPick("iron_pickaxe");
      if (p) return p;
    }
    if (swordTier < 2) {
      const p = tryPick("iron_sword");
      if (p) return p;
    }
    if (!hasGearOrCarried(bot, (n) => n === "shield")) {
      const p = tryPick("shield");
      if (p) return p;
    }
    const ironArmor: [string, "_chestplate" | "_leggings" | "_helmet" | "_boots"][] = [
      ["iron_chestplate", "_chestplate"],
      ["iron_leggings", "_leggings"],
      ["iron_helmet", "_helmet"],
      ["iron_boots", "_boots"],
    ];
    for (const [armorName, suffix] of ironArmor) {
      if (!hasArmorTierAtLeast(bot, suffix, 3)) {
        const p = tryPick(armorName);
        if (p) return p;
      }
    }
  }

  // 6. stone_axe (if no stone+ axe), then wooden_sword / wooden_axe fallback when no stone/iron is available yet.
  const axeTier = bestCarriedToolTier(accessible, "axe");
  if (axeTier < 1) {
    const p = tryPick("stone_axe");
    if (p) return p;
  }
  if (swordTier < 0) {
    const p = tryPick("wooden_sword");
    if (p) return p;
  }
  if (axeTier < 0) {
    const p = tryPick("wooden_axe");
    if (p) return p;
  }

  // 7. torch (if < 12 torches).
  if (carriedCount(bot, "torch") < 12) {
    const p = tryPick("torch");
    if (p) return p;
  }

  // 8. bread (if < 6 food items and >= 3 wheat).
  const foodItems = items.filter((i) => foodValue(bot, i.name) !== null).reduce((sum, i) => sum + i.count, 0);
  if (foodItems < 6) {
    const p = tryPick("bread");
    if (p) return p;
  }

  // 9. campfire (if !ctx.base.camp or no lit hearth within 16m, and carrying < 1 campfire).
  if (carriedCount(bot, (n) => n === "campfire" || n === "soul_campfire") < 1 && (!ctx.base.camp || !hasLitHearthWithin(bot, 16))) {
    const p = tryPick("campfire");
    if (p) return p;
  }

  // 10. furnace (if carrying < 1 furnace, no furnace within 16m, >= 8 cobblestone, and carrying raw ore or raw meat).
  if (
    carriedCount(bot, (n) => n === "furnace" || n === "smoker" || n === "blast_furnace") < 1 &&
    !hasFurnaceWithin(bot, 16) &&
    items.some((i) => RAW_SMELT_ITEMS.has(i.name))
  ) {
    const p = tryPick("furnace");
    if (p) return p;
  }

  // 11. bed (if !ctx.base.bed and carrying < 1 bed).
  if (!ctx.base.bed && !hasGearOrCarried(bot, (n) => n.endsWith("_bed"))) {
    for (const bedName of candidateNamesForTarget(bot, "bed")) {
      const p = tryPick(bedName);
      if (p) return p;
    }
  }

  // 12. chest (bootstrap camp storage when !ctx.base.chest, carrying < 1 chest, and pockets hold surplus bulk).
  const totalCarried = items.reduce((s, i) => s + i.count, 0);
  if (!ctx.base.chest && carriedCount(bot, "chest") < 1 && totalCarried >= 16) {
    const p = tryPick("chest");
    if (p) return p;
  }

  // 12. chest (if !ctx.base.chest, carrying < 1 chest, and basic tools already made).
  if (!ctx.base.chest && carriedCount(bot, "chest") < 1 && pickTier >= 0) {
    const p = tryPick("chest");
    if (p) return p;
  }

  return null;
}

function isAutoPickTarget(target: string | undefined): boolean {
  if (target === undefined) return true;
  const clean = target.trim().toLowerCase();
  return (
    clean === "" ||
    clean === "none" ||
    clean === "auto" ||
    clean.startsWith("auto-pick") ||
    clean.startsWith("auto pick") ||
    clean.startsWith("best ")
  );
}

function chooseCraftPlan(ctx: MinecraftCtx, target: string | undefined): CraftPlan | null {
  if (isAutoPickTarget(target)) return chooseAutoCraftPlan(ctx);
  const itemName = parseItemNameTarget(target);
  if (!itemName) return null;
  for (const candidate of candidateNamesForTarget(ctx.bot, itemName)) {
    const plan = planCraftWithWorkshop(ctx, candidate);
    if (plan) return plan;
  }
  return null;
}

async function craftOnce2x2(bot: Bot, itemName: string, signal: AbortSignal): Promise<void> {
  const entry = bot.registry.itemsByName[itemName];
  if (!entry) throw new Error(`unknown item "${itemName}"`);
  for (let attempt = 0; attempt < 2; attempt++) {
    const before = carriedCount(bot, itemName);
    const recipe = availableRecipe(bot, entry.id, null);
    if (!recipe) throw new Error(`missing 2x2 ingredients for "${itemName}"`);
    await watched(bot, "craft", {}, () => doCraft(bot, recipe, null), signal);
    if (carriedCount(bot, itemName) > before) return;
    await sleepFor(100, signal);
  }
}

/**
 * What crafting the target lacks in hand, by the recipes the bot has discovered: each ingredient it
 * is short of, followed down through any discovered recipe that makes it to the things none makes
 * (short of sticks with a recipe for sticks and no planks, with a recipe for planks and no log: a log).
 * Empty: no item is named, its recipe is not discovered, or nothing nameable is lacking.
 */
function craftLacks(ctx: MinecraftCtx, target: string | undefined): Lack[] {
  const wanted = isAutoPickTarget(target) ? null : parseItemNameTarget(target);
  const book = ctx.recipes;
  if (!wanted || !book || chooseCraftPlan(ctx, target) !== null) return [];
  const inv = spendableInventory(ctx.bot);
  const lacking = new Map<string, Lack>();
  const recipes = book.list();
  const need = (mat: string, output: string, count: number, depth: number) => {
    let left = count;
    for (const [item, held] of Object.entries(inv)) {
      if (!held || !isInterchangeableIngredient(mat, output, item)) continue;
      const used = Math.min(left, held);
      inv[item] = held - used;
      left -= used;
      if (!left) return;
    }
    const makes = depth < 4 && recipes.find(r => r.size === 2 && r.output !== output && isInterchangeableIngredient(mat, output, r.output));
    if (makes && makes.makes > 0) {
      const batches = Math.ceil(left / makes.makes);
      for (const [ingredient, n] of Object.entries(makes.ingredients)) need(ingredient, makes.output, n * batches, depth + 1);
      inv[makes.output] = (inv[makes.output] ?? 0) + batches * makes.makes - left;
    } else {
      const prior = lacking.get(mat);
      lacking.set(mat, { item: mat, count: (prior?.count ?? 0) + count, have: (prior?.have ?? 0) + count - left });
    }
  };
  const rec = book.get(wanted);
  if (!rec) return [];
  if (rec.size === 3 && !nearestPerceivedTable(ctx.bot, TABLE_SCAN_RADIUS) && wanted !== "crafting_table") {
    need("crafting_table", wanted, 1, 0);
  }
  for (const [mat, n] of Object.entries(rec.ingredients)) need(mat, rec.output, n, 0);
  return [...lacking.values()];
}

/** Crafts something the bot has discovered the recipe for, handling the recipes that make its ingredients and crafting_table placement automatically. */
export const craftItem: Skill<MinecraftCtx> = {
  name: "craft_item",
  effects: {
    inventory: "both",
    canSupply(item, target) {
      const result = isAutoPickTarget(target) ? null : parseItemNameTarget(target);
      return result ? compatibleItem(result, item) : undefined;
    },
  },
  description: "Craft something you have discovered the recipe for (item:<name>, or auto-pick the best craftable upgrade; makes the ingredients it has recipes for, and uses or places a crafting_table automatically).",
  parts: ["legs", "hands", "head"],
  demanding: true,

  // The ingredients can leave inventory a tick before the output arrives.
  // Describe an explicit product without trying to start a second batch.
  work(ctx, target) {
    const item = isAutoPickTarget(target) ? null : parseItemNameTarget(target);
    if (!item) return null;
    return { subject: "item:" + item, effect: "produce", item, distance: () => 0,
      valid: () => ctx.shortage?.(item, true) !== 0 };
  },

  canRun(ctx, target) {
    return chooseCraftPlan(ctx, target) !== null;
  },

  lacks: craftLacks,

  async run(ctx, target, signal) {
    // What the run gave is the thing it set out to make: planks left over from a part made on the way are not what making a pickaxe gives.
    const hadAtStart = countByName(ctx.bot.inventory.items());
    const made = (name: string) => ({ crafted: name, gained: { [name]: (countByName(ctx.bot.inventory.items())[name] ?? 0) - (hadAtStart[name] ?? 0) } });
    const { bot } = ctx;
    const plan = chooseCraftPlan(ctx, target);
    if (!plan) {
      return { status: "failed", reason: target ? `cannot craft "${target}" with current materials` : "no craftable Survival upgrade needed" };
    }

    try {
      // 0. Draw exact missing ingredients from nearby workshop chest(s) when planned from workshop storage.
      if (plan.chestWithdrawals?.length) {
        for (const draw of plan.chestWithdrawals) {
          if (signal.aborted) return { status: "interrupted" };
          const chestBlock = containerAt(bot, draw.chestId);
          if (!chestBlock) return { status: "failed", reason: `workshop chest ${draw.chestId} is no longer reachable` };
          const drawResult = await atContainer(chestBlock, async () => {
            const walk = await ctx.locomotion.goTo(chestBlock.position, { see: true }, signal);
            if (walk.status !== "done") return walk;
            const liveBlock = bot.blockAt(chestBlock.position);
            if (!liveBlock || liveBlock.name !== chestBlock.name) {
              return { status: "failed" as const, reason: `workshop chest ${draw.chestId} missing` };
            }
            const window = await watched(bot, "open", { block: liveBlock.position }, () => doOpen(bot, liveBlock, signal), signal);
            if (!window) return { status: "interrupted" as const };
            try {
              if (!("withdraw" in window)) return { status: "failed" as const, reason: "workshop container cannot be withdrawn from" };
              for (const need of draw.items) {
                if (signal.aborted) return { status: "interrupted" as const };
                const stacks = window.containerItems().filter((i) => i.name === need.item);
                const qty = Math.min(need.count, stacks.reduce((s, i) => s + i.count, 0));
                if (qty <= 0) continue;
                await watched(bot, "move_item", {}, () => doMoveItem(window, stacks[0]!.type, qty, "out"), signal);
              }
              ctx.chests.remember(posId(liveBlock.position), countByName(window.containerItems()), Date.now());
              return { status: "done" as const };
            } finally {
              await watched(bot, "close", {}, () => doClose(bot));
            }
          });
          if (drawResult.status !== "done") return drawResult;
        }
      }

      // 1. Convert planned 2x2 prerequisites (logs -> planks, or full discovered 2x2 chain when `fromBook` is true).
      if (plan.fromBook && plan.prereqGrids) {
        for (const prereq of plan.prereqGrids) {
          if (signal.aborted) return { status: "interrupted" };
          const ok = await watched(bot, "craft", {}, () => doCraftKnownGrid(bot, 2, prereq.grid, null, signal), signal);
          if (!ok) return { status: "failed", reason: `could not craft prerequisite "${prereq.output}"` };
        }
      } else {
        for (const prereqName of plan.logConversions) {
          if (signal.aborted) return { status: "interrupted" };
          await craftOnce2x2(bot, prereqName, signal);
        }
      }

      // 2. Convert planned planks -> sticks (legacy path when `ctx.recipes` is omitted).
      for (let i = 0; i < plan.stickBatches; i++) {
        if (signal.aborted) return { status: "interrupted" };
        await craftOnce2x2(bot, "stick", signal);
      }

      // 3. Ensure 3x3 crafting_table in reach if needed.
      let tableBlock: Block | null = null;
      if (plan.requiresTable) {
        tableBlock = tableInReach(bot);
        if (!tableBlock) {
          const nearPos = nearestPerceivedTable(bot, TABLE_SCAN_RADIUS);
          if (nearPos) {
            const walk = await ctx.locomotion.goTo(nearPos, { range: TABLE_WALK_RANGE }, signal);
            if (signal.aborted) return { status: "interrupted" };
            if (walk.status === "done") tableBlock = tableInReach(bot) ?? bot.blockAt(nearPos);
          }
        }
        if (!tableBlock || tableBlock.name !== "crafting_table") {
          if (plan.craftTableFirst && carriedCount(bot, "crafting_table") < 1) {
            if (signal.aborted) return { status: "interrupted" };
            await craftOnce2x2(bot, "crafting_table", signal);
          } else if (plan.fromBook && ctx.recipes && carriedCount(bot, "crafting_table") < 1) {
            // Fallback when a distant perceived crafting_table turned out unreachable: craft one on the spot if excess planks/logs remain.
            const fallbackTable = planFromRecipeBook(bot, "crafting_table", ctx.recipes);
            if (fallbackTable?.finalGrid) {
              for (const pr of fallbackTable.prereqGrids ?? []) {
                if (signal.aborted) return { status: "interrupted" };
                await watched(bot, "craft", {}, () => doCraftKnownGrid(bot, 2, pr.grid, null, signal), signal);
              }
              if (signal.aborted) return { status: "interrupted" };
              await watched(bot, "craft", {}, () => doCraftKnownGrid(bot, 2, fallbackTable.finalGrid!, null, signal), signal);
            }
          }
          const tableItem = bot.inventory.items().find((i) => i.name === "crafting_table");
          if (!tableItem) return { status: "failed", reason: "no crafting_table in reach or carried" };
          const placedAt = await watched(bot, "place_block", {}, () => doPlaceNearby(bot, tableItem, false), signal);
          rememberedTables.set(bot, placedAt.clone());
          ctx.base.camp ??= placedAt;
          await sleepFor(150, signal).catch(() => {});
          tableBlock = bot.blockAt(placedAt) ?? tableInReach(bot);
          if (!tableBlock || tableBlock.name !== "crafting_table") {
            await sleepFor(200, signal).catch(() => {});
            tableBlock = bot.blockAt(placedAt) ?? tableInReach(bot);
          }
          if (!tableBlock || tableBlock.name !== "crafting_table") {
            return { status: "failed", reason: "placed crafting_table was not found within reach" };
          }
        }
      }

      if (signal.aborted) return { status: "interrupted" };
      if (plan.fromBook && ctx.recipes) {
        const targetRec = ctx.recipes.get(plan.targetName);
        if (!targetRec) return { status: "failed", reason: `recipe for "${plan.targetName}" not yet discovered` };
        const gridToCraft = plan.finalGrid ?? instantiateRecipeGrid(targetRec, spendableInventory(bot)) ?? targetRec.grid;
        const ok = await watched(
          bot,
          "craft",
          tableBlock ? { block: tableBlock.position } : {},
          () => doCraftKnownGrid(bot, targetRec.size, gridToCraft, tableBlock, signal),
          signal,
        );
        if (bot.currentWindow) await doClose(bot).catch(() => {});
        return ok
          ? { status: "done", changes: made(plan.targetName) }
          : { status: "failed", reason: `could not craft "${plan.targetName}" from discovered layout` };
      }

      const recipe = availableRecipe(bot, plan.targetId, plan.requiresTable ? tableBlock : null);
      if (!recipe) {
        return { status: "failed", reason: `no recipe ready for "${plan.targetName}"` };
      }

      await watched(
        bot,
        "craft",
        tableBlock ? { block: tableBlock.position } : {},
        () => doCraft(bot, recipe, recipe.requiresTable ? tableBlock : null),
        signal,
      );
      if (bot.currentWindow) await doClose(bot).catch(() => {});
      return { status: "done", changes: made(plan.targetName) };
    } catch (error) {
      if (bot.currentWindow) await doClose(bot).catch(() => {});
      if (signal.aborted) return { status: "interrupted" };
      return { status: "failed", reason: error instanceof Error ? error.message : String(error) };
    }
  },
};
