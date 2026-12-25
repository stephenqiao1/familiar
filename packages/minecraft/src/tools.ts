import type { Bot } from "mineflayer";
import { isOre, isRipeCrop, isTreeLog } from "./encode/scan-useful-blocks.js";
import type { Block } from "./mc-types.js";
import { isProtectedBlock } from "./protected.js";

export type ToolKind = "pickaxe" | "axe" | "sword" | "shovel";
type InventoryItem = ReturnType<Bot["inventory"]["items"]>[number];
type NamedItem = { name: string };

/** Mining speed preference from lowest to highest (golden mines stone/wood faster than stone/iron when eligible). */
const SPEED_RANK: Record<string, number> = {
  wooden: 0,
  stone: 1,
  golden: 2,
  iron: 3,
  diamond: 4,
  netherite: 5,
};

/** Harvest tier index (-1 none, 0 wooden/golden, 1 stone, 2 iron, 3 diamond, 4 netherite). */
const HARVEST_TIER: Record<string, number> = {
  wooden: 0,
  golden: 0,
  stone: 1,
  iron: 2,
  diamond: 3,
  netherite: 4,
};

const UNBREAKABLE = new Set(["bedrock", "barrier", "end_portal_frame", "spawner", "reinforced_deepslate", "command_block"]);
const DIAMOND_PICKAXE_BLOCKS = new Set(["obsidian", "crying_obsidian", "ancient_debris", "respawn_anchor"]);
const IRON_PICKAXE_BLOCKS = new Set([
  "diamond_ore",
  "deepslate_diamond_ore",
  "gold_ore",
  "deepslate_gold_ore",
  "emerald_ore",
  "deepslate_emerald_ore",
  "redstone_ore",
  "deepslate_redstone_ore",
]);
const STONE_PICKAXE_BLOCKS = new Set([
  "iron_ore",
  "deepslate_iron_ore",
  "copper_ore",
  "deepslate_copper_ore",
  "lapis_ore",
  "deepslate_lapis_ore",
  "raw_iron_block",
  "raw_copper_block",
  "iron_block",
  "copper_block",
  "lapis_block",
]);

/** Highest carried harvest tier for `kind` (-1 none, 0 wooden/golden, 1 stone, 2 iron, 3 diamond, 4 netherite). */
export function bestCarriedToolTier(items: readonly NamedItem[], kind: ToolKind): number {
  let best = -1;
  const suffix = `_${kind}`;
  for (const item of items) {
    if (!item.name.endsWith(suffix)) continue;
    const mat = item.name.slice(0, -suffix.length);
    const tier = HARVEST_TIER[mat];
    if (tier !== undefined && tier > best) best = tier;
  }
  return best;
}

/** Minimum pickaxe harvest tier needed when `block.canHarvest` is absent (e.g. in unit-test fake worlds), or -1 if hand-harvestable. */
export function minPickaxeTierByName(name: string): number {
  if (DIAMOND_PICKAXE_BLOCKS.has(name)) return 3;
  if (IRON_PICKAXE_BLOCKS.has(name)) return 2;
  if (STONE_PICKAXE_BLOCKS.has(name)) return 1;
  if (
    name === "stone" ||
    name === "cobblestone" ||
    name === "deepslate" ||
    name === "cobbled_deepslate" ||
    name === "andesite" ||
    name === "diorite" ||
    name === "granite" ||
    name === "sandstone" ||
    name === "coal_ore" ||
    name === "deepslate_coal_ore" ||
    name === "nether_gold_ore" ||
    name === "nether_quartz_ore" ||
    name.endsWith("_bricks") ||
    name.includes("stone_") ||
    isOre(name)
  ) {
    return 0;
  }
  return -1;
}

function preferredToolKind(block: Block): ToolKind | null {
  const mat = block.material ?? "";
  if (mat.includes("pickaxe")) return "pickaxe";
  if (mat.includes("axe")) return "axe";
  if (mat.includes("shovel")) return "shovel";

  const name = block.name;
  if (
    minPickaxeTierByName(name) >= 0 ||
    name === "furnace" ||
    name === "smoker" ||
    name === "blast_furnace" ||
    name.includes("brick") ||
    name.includes("terracotta") ||
    name.includes("basalt") ||
    name.includes("blackstone")
  ) {
    return "pickaxe";
  }
  if (
    isTreeLog(name) ||
    name.startsWith("stripped_") ||
    name.endsWith("_planks") ||
    name.endsWith("_wood") ||
    name.endsWith("_hyphae") ||
    name.endsWith("_fence") ||
    name.endsWith("_stairs") && !name.includes("stone") && !name.includes("brick")
  ) {
    return "axe";
  }
  if (
    name === "dirt" ||
    name === "coarse_dirt" ||
    name === "rooted_dirt" ||
    name === "grass_block" ||
    name === "podzol" ||
    name === "mycelium" ||
    name === "mud" ||
    name === "clay" ||
    name === "sand" ||
    name === "red_sand" ||
    name === "gravel" ||
    name === "soul_sand" ||
    name === "soul_soil" ||
    name === "snow_block" ||
    name === "snow"
  ) {
    return "shovel";
  }
  return null;
}

function toolRank(itemName: string, kind: ToolKind, minHarvestTier: number): number {
  const suffix = `_${kind}`;
  if (!itemName.endsWith(suffix)) return -1;
  const mat = itemName.slice(0, -suffix.length);
  const harvestTier = HARVEST_TIER[mat];
  if (harvestTier === undefined || harvestTier < minHarvestTier) return -1;
  return SPEED_RANK[mat] ?? -1;
}

/**
 * Finds the best carried tool in `bot.inventory.items()` for `block`: checks `block.harvestTools`
 * when defined, and matches tool kind (`pickaxe`, `axe`, `shovel`) ranked by
 * `netherite > diamond > iron > golden > stone > wooden`.
 */
export function bestToolForBlock(bot: Bot, block: Block): InventoryItem | null {
  const items = bot.inventory.items();
  if (items.length === 0) return null;

  const harvestTools = (block as { harvestTools?: Record<string, boolean> | undefined }).harvestTools;
  const kind = preferredToolKind(block);
  const minTier = kind === "pickaxe" ? Math.max(0, minPickaxeTierByName(block.name)) : 0;

  let best: InventoryItem | null = null;
  let bestScore = -1;

  for (const item of items) {
    if (harvestTools && !harvestTools[String(item.type)]) continue;
    if (kind) {
      const rank = toolRank(item.name, kind, harvestTools ? 0 : minTier);
      if (rank > bestScore) {
        best = item;
        bestScore = rank;
      }
    } else if (harvestTools && harvestTools[String(item.type)]) {
      const parts = item.name.split("_");
      const rank = SPEED_RANK[parts[0] ?? ""] ?? 0;
      if (rank > bestScore) {
        best = item;
        bestScore = rank;
      }
    }
  }

  return best;
}

/** Whether `bot` can legally break and harvest drops from `block` with the tools it currently carries. */
export function canHarvestBlock(bot: Bot, block: Block | null | undefined): block is Block {
  if (!block) return false;
  if (isProtectedBlock(block.name) || UNBREAKABLE.has(block.name)) return false;
  if (block.boundingBox === "empty" && !isRipeCrop(block.name)) return false;
  const raw = block as { diggable?: boolean; hardness?: number | null; canHarvest?: (itemType: number | null) => boolean };
  if (raw.diggable === false) return false;
  if (typeof raw.hardness === "number" && raw.hardness < 0) return false;

  const tool = bestToolForBlock(bot, block);
  if (typeof raw.canHarvest === "function") {
    return Boolean(raw.canHarvest(tool ? tool.type : null));
  }
  const neededTier = minPickaxeTierByName(block.name);
  if (neededTier >= 0) {
    return bestCarriedToolTier(bot.inventory.items(), "pickaxe") >= neededTier;
  }
  return true;
}
