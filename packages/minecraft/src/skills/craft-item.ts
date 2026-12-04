import type { Skill } from "@familiar/contracts";
import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";
import { sleepFor } from "../abort.js";
import { isHearth, isWorkstation } from "../encode/scan-useful-blocks.js";
import { foodValue } from "../foods.js";
import type { Block } from "../mc-types.js";
import { findPlacementSpot } from "../placement.js";
import { REACH } from "../primitives/aim.js";
import { doClose } from "../primitives/close.js";
import { doCraft } from "../primitives/craft.js";
import { doPlaceNearby } from "../primitives/place-block.js";
import { watched } from "../primitives/watch.js";
import type { MinecraftCtx } from "../skill-context.js";
import { bestCarriedToolTier } from "../tools.js";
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
  /** Plank item names to craft from carried logs (1 craft = 4 planks each), in order. */
  logConversions: string[];
  /** Number of 2-plank -> 4-stick crafts to perform. */
  stickBatches: number;
  /** Whether a crafting_table must be crafted from planks before placing. */
  craftTableFirst: boolean;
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

function nearestPerceivedTable(bot: Bot, radius = TABLE_SCAN_RADIUS): Vec3 | null {
  const hits = scanMatchingBlocks(bot, (name) => name === "crafting_table", radius, 32);
  const seen = hits.find((pos) => isPerceivedBlockPos(bot, pos)) ?? null;
  if (seen) {
    rememberedTables.set(bot, seen.clone());
    return seen;
  }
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

/** Computes a verified multi-step craft plan for `itemName`, or null if ingredients/table/space are lacking. */
export function planCraftItem(bot: Bot, itemName: string): CraftPlan | null {
  const entry = bot.registry?.itemsByName?.[itemName];
  if (!entry) return null;

  // 1. Directly craftable right now in 2x2 inventory grid.
  if (bot.recipesFor(entry.id, null, 1, null).length > 0) {
    return { targetName: itemName, targetId: entry.id, requiresTable: false, logConversions: [], stickBatches: 0, craftTableFirst: false };
  }

  const nearTable = nearestPerceivedTable(bot, TABLE_SCAN_RADIUS);
  const carriedTables = carriedCount(bot, "crafting_table") - (itemName === "crafting_table" ? 1 : 0);
  const canPlaceTable = findPlacementSpot(bot, false) !== null;

  // 2. Directly craftable right now at an existing or carried 3x3 crafting table.
  if ((nearTable !== null || (carriedTables >= 1 && canPlaceTable)) && bot.recipesFor(entry.id, null, 1, true).length > 0) {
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
  for (const item of bot.inventory.items()) {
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
    if (!plankEntry || bot.recipesFor(plankEntry.id, null, 1, null).length === 0) continue;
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
    if (hadNoConversions && logConversions.length === 0 && bot.recipesFor(tableEntry.id, null, 1, null).length === 0) return null;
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
    if (hadNoConversions && logConversions.length === 0 && bot.recipesFor(stickEntry.id, null, 1, null).length === 0) return null;
  }

  if ((spec.planks ?? 0) > 0 && !consumePlanks(spec.planks!)) return null;

  if (logConversions.length === 0 && stickBatches === 0 && bot.recipesFor(entry.id, null, 1, spec.requiresTable ? true : null).length === 0) {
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
      for (const item of bot.inventory.items()) {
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

function chooseAutoCraftPlan(ctx: MinecraftCtx): CraftPlan | null {
  const { bot } = ctx;
  const items = bot.inventory.items();

  // 1. Goal wants that we can craft right now.
  for (const want of ctx.wants()) {
    if (carriedCount(bot, want.item) >= want.count) continue;
    for (const candidate of candidateNamesForTarget(bot, want.item)) {
      const plan = planCraftItem(bot, candidate);
      if (plan) return plan;
    }
  }

  const tryPick = (name: string): CraftPlan | null => planCraftItem(bot, name);

  // 2. wooden_pickaxe (if no pickaxe at all).
  const pickTier = bestCarriedToolTier(items, "pickaxe");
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
  const swordTier = bestCarriedToolTier(items, "sword");
  if (swordTier < 1) {
    const p = tryPick("stone_sword");
    if (p) return p;
  }

  // 5. Iron progression: iron_pickaxe -> iron_sword -> shield -> iron armor.
  if (carriedCount(bot, "iron_ingot") >= 1) {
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

  // 6. stone_axe (if no stone+ axe).
  if (bestCarriedToolTier(items, "axe") < 1) {
    const p = tryPick("stone_axe");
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

  // 12. chest (if !ctx.base.chest, carrying < 1 chest, and basic tools already made).
  if (!ctx.base.chest && carriedCount(bot, "chest") < 1 && pickTier >= 0) {
    const p = tryPick("chest");
    if (p) return p;
  }

  return null;
}

function chooseCraftPlan(ctx: MinecraftCtx, target: string | undefined): CraftPlan | null {
  if (target === undefined) return chooseAutoCraftPlan(ctx);
  const itemName = parseItemNameTarget(target);
  if (!itemName) return null;
  for (const candidate of candidateNamesForTarget(ctx.bot, itemName)) {
    const plan = planCraftItem(ctx.bot, candidate);
    if (plan) return plan;
  }
  return null;
}

async function craftOnce2x2(bot: Bot, itemName: string, signal: AbortSignal): Promise<void> {
  const entry = bot.registry.itemsByName[itemName];
  if (!entry) throw new Error(`unknown item "${itemName}"`);
  for (let attempt = 0; attempt < 2; attempt++) {
    const before = carriedCount(bot, itemName);
    const recipe = bot.recipesFor(entry.id, null, 1, null)[0];
    if (!recipe) throw new Error(`missing 2x2 ingredients for "${itemName}"`);
    await watched(bot, "craft", {}, () => doCraft(bot, recipe, null), signal);
    if (carriedCount(bot, itemName) > before) return;
    await sleepFor(100, signal);
  }
}

/** Crafts a Survival tool, weapon, shield, armor piece, torch, bread, or camp block, handling log/stick prerequisites and crafting_table placement automatically. */
export const craftItem: Skill<MinecraftCtx> = {
  name: "craft_item",
  description: "Craft a tool, weapon, shield, armor, torch, bread, or camp block (item:<name>, or auto-pick the best craftable Survival upgrade; uses or places a crafting_table automatically).",
  parts: ["legs", "hands", "head"],
  demanding: true,

  canRun(ctx, target) {
    return chooseCraftPlan(ctx, target) !== null;
  },

  async run(ctx, target, signal) {
    const { bot } = ctx;
    const plan = chooseCraftPlan(ctx, target);
    if (!plan) {
      return { status: "failed", reason: target ? `cannot craft "${target}" with current materials` : "no craftable Survival upgrade needed" };
    }

    try {
      // 1. Convert planned logs -> planks.
      for (const plankName of plan.logConversions) {
        if (signal.aborted) return { status: "interrupted" };
        await craftOnce2x2(bot, plankName, signal);
      }

      // 2. Convert planned planks -> sticks.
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
          }
          const tableItem = bot.inventory.items().find((i) => i.name === "crafting_table");
          if (!tableItem) return { status: "failed", reason: "no crafting_table in reach or carried" };
          const placedAt = await watched(bot, "place_block", {}, () => doPlaceNearby(bot, tableItem, false), signal);
          rememberedTables.set(bot, placedAt.clone());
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
      const recipe = bot.recipesFor(plan.targetId, null, 1, plan.requiresTable ? tableBlock : null)[0];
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
      return { status: "done", changes: { crafted: plan.targetName } };
    } catch (error) {
      if (bot.currentWindow) await doClose(bot).catch(() => {});
      if (signal.aborted) return { status: "interrupted" };
      return { status: "failed", reason: error instanceof Error ? error.message : String(error) };
    }
  },
};
