import type { Vec3 } from "vec3";
import type { EncodableBot } from "./encodable-bot.js";
import { isBedBlockName } from "../bed-utils.js";
import { posId, scanBlockGroups } from "./scan-blocks.js";
import { DEFAULT_LIMIT } from "./scan-mobs.js";
import type { Nearby } from "./state-data.js";

/** How far off a useful block is sensed. */
export const USEFUL_BLOCK_RADIUS = 16;
const MAX_LOGS = 3;
const MAX_STONES = 2;
const MAX_BEDS = 2;

/** Blocks that store items. */
export const CONTAINERS = new Set(["chest", "trapped_chest", "barrel"]);
/** Lit campfires that serve as shared hearths for cooking, warmth and dusk gathering. */
export const HEARTHS = new Set(["campfire", "soul_campfire"]);
/** Workstations for crafting, smelting, masonry, smithing, and civic reading/writing. */
const WORKSTATIONS = new Set([
  "crafting_table",
  "furnace",
  "smoker",
  "blast_furnace",
  "stonecutter",
  "smithing_table",
  "anvil",
  "chipped_anvil",
  "damaged_anvil",
  "grindstone",
  "cartography_table",
  "lectern",
  "chiseled_bookshelf",
  "cauldron",
  "water_cauldron",
  "hopper",
]);
/** Exposed mineral ores worth spotting, pointing out, and mining. */
const ORES = new Set([
  "coal_ore",
  "deepslate_coal_ore",
  "iron_ore",
  "deepslate_iron_ore",
  "copper_ore",
  "deepslate_copper_ore",
  "gold_ore",
  "deepslate_gold_ore",
  "diamond_ore",
  "deepslate_diamond_ore",
  "emerald_ore",
  "deepslate_emerald_ore",
  "lapis_ore",
  "deepslate_lapis_ore",
  "redstone_ore",
  "deepslate_redstone_ore",
]);

/** Each crop's top growth stage (its "age" when ripe), from minecraft-data. */
export const RIPE_AGE: Record<string, number> = {
  wheat: 7,
  carrots: 7,
  potatoes: 7,
  beetroots: 3,
  nether_wart: 3,
  cocoa: 2,
  sweet_berry_bush: 3,
};

/** Whether a block is a storage container the bot can put items in and take items from. */
export const isContainer = (name: string): boolean => CONTAINERS.has(name) || name.endsWith("shulker_box");
/** Whether a block is a hearth block. */
export const isHearth = (name: string): boolean => HEARTHS.has(name);
/** Whether a block is a crafting or smelting workstation. */
export const isWorkstation = (name: string): boolean => WORKSTATIONS.has(name);
/** Whether a block is a bed block. */
export const isBedBlock = isBedBlockName;
/** Whether a block is an ore vein block. */
export const isOre = (name: string): boolean => ORES.has(name);
/** Whether a block is an unstripped tree log or Nether stem. */
export const isTreeLog = (name: string): boolean => (name.endsWith("_log") || name.endsWith("_stem")) && !name.startsWith("stripped_");
/** Whether a block is harvestable stone, cobblestone, or gravel. */
export const isMineableStone = (name: string): boolean => name === "stone" || name === "cobblestone" || name === "gravel";
/** Whether a block is a crop tracked for ripeness. */
export const isRipeCrop = (name: string): boolean => name in RIPE_AGE;

const FACES = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
] as const;

const HORIZ_FACES = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 0, 1],
  [0, 0, -1],
] as const;

const OPEN_TRUNK_NEIGHBOURS = new Set(["air", "cave_air", "short_grass", "tall_grass", "snow"]);

const isPriorityUseful = (name: string): boolean =>
  isContainer(name) || isHearth(name) || isWorkstation(name) || isBedBlock(name) || isOre(name) || isRipeCrop(name) || name === "bell";

export const isUsefulBlock = (name: string): boolean => isPriorityUseful(name) || isTreeLog(name) || isMineableStone(name);

export function usefulBlockQueries(bot: EncodableBot, limit: number) {
  const inv = bot.inventory?.items?.() ?? [];
  const hasPickaxe = inv.some((i) => i.name.endsWith("_pickaxe")) || Boolean(bot.heldItem?.name.endsWith("_pickaxe"));
  const cobbleCount = inv.reduce((s, i) => (i.name === "cobblestone" || i.name === "cobbled_deepslate" ? s + i.count : s), 0);
  const flintCount = inv.reduce((s, i) => (i.name === "flint" ? s + i.count : s), 0);
  const wantsStoneKind = (name: string): boolean =>
    name === "gravel" ? flintCount < 4 : (name === "stone" || name === "cobblestone") && hasPickaxe && cobbleCount < 24;
  return {
    priority: { test: isPriorityUseful, radius: USEFUL_BLOCK_RADIUS, limit: Math.max(64, limit * 8) },
    logs: { test: isTreeLog, radius: USEFUL_BLOCK_RADIUS, limit: 128 },
    stone: { test: wantsStoneKind, radius: USEFUL_BLOCK_RADIUS, limit: 128 },
  };
}

/**
 * Chests, lit campfires, workstations, beds, exposed ores, ripe crops, bells, plus quota-capped
 * accessible tree logs (at most 3) and exposed stone/cobblestone/gravel (at most 2) within 16 blocks.
 */
export function scanUsefulBlocks(
  bot: EncodableBot,
  limit = DEFAULT_LIMIT,
  hits?: { priority: Vec3[]; logs: Vec3[]; stone: Vec3[] },
): Nearby[] {
  if (limit <= 0) return [];
  hits ??= scanBlockGroups(bot, usefulBlockQueries(bot, limit));
  const me = bot.entity.position;
  const feetBelow = me.floored().offset(0, -1, 0);
  const selected: { pos: Vec3; name: string; d: number }[] = [];

  // 1. Priority blocks (chests, hearths, workstations, beds, ores, ripe crops, bells) — never crowded out by abundant stone/trees.
  let beds = 0;
  for (const pos of hits.priority) {
    const block = bot.blockAt(pos);
    if (!block) continue;
    const props = block.getProperties?.();
    if (isRipeCrop(block.name) && !isRipe(block.name, props)) continue;
    if (isHearth(block.name) && props?.lit === false) continue;
    if (isOre(block.name) && !hasExposedFace(bot, pos)) continue;
    if (isBedBlock(block.name)) {
      if (isDuplicateBedHead(bot, pos, block.name, props)) continue;
      if (beds >= MAX_BEDS) continue;
      beds++;
    }
    selected.push({ pos, name: block.name, d: pos.distanceTo(me) });
  }

  // 2. Quota-capped accessible tree trunks (at most 3 nearest).
  let logs = 0;
  for (const pos of hits.logs) {
    const block = bot.blockAt(pos);
    if (!block || !isTreeLog(block.name)) continue;
    if (!hasOpenHorizontalFace(bot, pos)) continue;
    selected.push({ pos, name: block.name, d: pos.distanceTo(me) });
    if (++logs >= MAX_LOGS) break;
  }

  // 3. Quota-capped exposed stone/cobblestone/gravel (at most 2 nearest; stone requires a pickaxe, never under feet).
  let stones = 0;
  for (const pos of hits.stone) {
    if (pos.equals(feetBelow)) continue;
    const block = bot.blockAt(pos);
    if (!block || !isMineableStone(block.name) || !hasExposedFace(bot, pos)) continue;
    selected.push({ pos, name: block.name, d: pos.distanceTo(me) });
    if (++stones >= MAX_STONES) break;
  }

  return selected
    .sort((a, b) => a.d - b.d)
    .slice(0, limit)
    .map(({ pos, name, d }) => ({ id: posId(pos), type: name, dist: Math.round(d) }));
}

export function hasExposedFace(bot: EncodableBot, pos: Vec3): boolean {
  return FACES.some(([dx, dy, dz]) => bot.blockAt(pos.offset(dx, dy, dz))?.boundingBox !== "block");
}

export function hasOpenHorizontalFace(bot: EncodableBot, pos: Vec3): boolean {
  return HORIZ_FACES.some(([dx, dy, dz]) => {
    const adj = bot.blockAt(pos.offset(dx, dy, dz));
    return adj !== null && (OPEN_TRUNK_NEIGHBOURS.has(adj.name) || adj.boundingBox === "empty");
  });
}

function isDuplicateBedHead(bot: EncodableBot, pos: Vec3, name: string, props: Record<string, unknown> | undefined): boolean {
  if (props?.part !== "head") return false;
  return HORIZ_FACES.some(([dx, dy, dz]) => {
    const adj = bot.blockAt(pos.offset(dx, dy, dz));
    return adj?.name === name && adj.getProperties?.()?.part !== "head";
  });
}

export function isRipe(crop: string, properties: Record<string, unknown> | undefined): boolean {
  return properties?.age === RIPE_AGE[crop];
}
