/** Blocks the bot must never break: its base and other player-built storage and workstations. */
export function isProtectedBlock(name: string): boolean {
  return PROTECTED.has(name) || name.endsWith("_bed");
}

/**
 * Broader set of architectural & camp-structure blocks that structure-safe escape pathing
 * (`rules.escape`) must never break while pillaring or staircasing out of a natural pit/crater.
 */
export function isCampStructureBlock(name: string): boolean {
  if (isProtectedBlock(name)) return true;
  if (STRUCTURE_EXACT.has(name)) return true;
  return STRUCTURE_SUFFIXES.some((s) => name.endsWith(s));
}

const PROTECTED = new Set([
  "chest",
  "trapped_chest",
  "barrel",
  "crafting_table",
  "furnace",
  "blast_furnace",
  "smoker",
  "campfire",
  "soul_campfire",
  "lectern",
  "stonecutter",
  "anvil",
  "chipped_anvil",
  "damaged_anvil",
  "smithing_table",
  "grindstone",
  "composter",
  "cauldron",
  "water_cauldron",
  "lava_cauldron",
  "powder_snow_cauldron",
  "chiseled_bookshelf",
  "bookshelf",
  "bell",
  "hopper",
  "piston",
  "sticky_piston",
  "dispenser",
  "dropper",
  "daylight_detector",
  "redstone_lamp",
]);

const STRUCTURE_EXACT = new Set([
  "glass",
  "rail",
  "powered_rail",
  "detector_rail",
  "activator_rail",
  "bricks",
  "stone_bricks",
  "iron_bars",
  "chain",
  "lever",
  "tripwire_hook",
]);

const STRUCTURE_SUFFIXES = [
  "_planks",
  "_bricks",
  "_wall",
  "_stairs",
  "_slab",
  "_fence",
  "_fence_gate",
  "_trapdoor",
  "_door",
  "_glass",
  "_pane",
  "_sign",
  "_banner",
  "_concrete",
  "_concrete_powder",
] as const;
