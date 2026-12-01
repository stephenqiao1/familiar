import type { EncodableBot } from "./encodable-bot.js";
import { posId, scanBlocks } from "./scan-blocks.js";
import { DEFAULT_LIMIT } from "./scan-mobs.js";
import type { Nearby } from "./state-data.js";

/** How far off a useful block is sensed. */
export const USEFUL_BLOCK_RADIUS = 16;
/** Blocks that store items. */
export const CONTAINERS = new Set(["chest", "trapped_chest", "barrel"]);
/** Lit campfires that serve as shared hearths for cooking, warmth and dusk gathering. */
export const HEARTHS = new Set(["campfire", "soul_campfire"]);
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
/** Whether a block is a storage container the bot can put items in and take items from. */
export const isContainer = (name: string) => CONTAINERS.has(name) || name.endsWith("shulker_box");
/** Whether a block is a hearth block. */
export const isHearth = (name: string) => HEARTHS.has(name);
/** Whether a block is an ore vein block. */
export const isOre = (name: string) => ORES.has(name);
/** Each crop's top growth stage (its "age" when ripe), from minecraft-data. */
const RIPE_AGE: Record<string, number> = {
  wheat: 7,
  carrots: 7,
  potatoes: 7,
  beetroots: 3,
  nether_wart: 3,
  cocoa: 2,
  sweet_berry_bush: 3,
};

const FACES = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
] as const;

/** The kinds of block the scan lists. */
export const isUsefulBlock = (name: string) => isContainer(name) || isHearth(name) || isOre(name) || name in RIPE_AGE || name === "bell";

/** Chests, lit campfires, exposed ores, ripe crops and bells (a sign of a village) within 16 blocks, the nearest `limit`. */
export function scanUsefulBlocks(bot: EncodableBot, limit = DEFAULT_LIMIT): Nearby[] {
  const me = bot.entity.position;
  const candidates = scanBlocks(bot, isUsefulBlock, USEFUL_BLOCK_RADIUS, limit * 4);
  const found: Nearby[] = [];
  for (const pos of candidates) {
    const block = bot.blockAt(pos);
    if (!block) continue;
    const props = block.getProperties?.();
    if (block.name in RIPE_AGE && !isRipe(block.name, props)) continue;
    if (isHearth(block.name) && props?.lit === false) continue;
    if (isOre(block.name) && !FACES.some(([dx, dy, dz]) => bot.blockAt(pos.offset(dx, dy, dz))?.boundingBox !== "block")) continue;
    found.push({ id: posId(pos), type: block.name, dist: Math.round(pos.distanceTo(me)) });
    if (found.length === limit) break;
  }
  return found;
}

function isRipe(crop: string, properties: Record<string, unknown> | undefined): boolean {
  return properties?.age === RIPE_AGE[crop];
}
