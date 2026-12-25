import { isBedBlock, isTreeLog } from "./encode/scan-useful-blocks.js";

/** Only unambiguous resource aliases. Never infer a family from an unknown suffix. */
export function resourceName(name: string): string {
  switch (name) {
    case "tree_log":
    case "tree":
    case "logs":
    case "wood": return "log";
    case "plank": return "planks";
    default: return name;
  }
}

const COOKED_FOOD_ITEMS = new Set([
  "cooked_beef",
  "cooked_porkchop",
  "cooked_mutton",
  "cooked_chicken",
  "cooked_cod",
  "cooked_salmon",
  "baked_potato",
  "bread",
]);
const RAW_FOOD_ITEMS = new Set(["beef", "porkchop", "mutton", "chicken", "cod", "salmon", "potato"]);
const TOOL_FAMILIES = new Set(["pickaxe", "axe", "sword", "shovel", "hoe"]);

export function matchesItemFamily(itemName: string, wanted: string): boolean {
  wanted = resourceName(wanted);
  if (itemName === wanted) return true;
  if (wanted === "log") return isTreeLog(itemName);
  if (wanted === "planks") return itemName.endsWith("_planks");
  if (TOOL_FAMILIES.has(wanted)) return itemName.endsWith(`_${wanted}`);
  if (wanted === "bed") return isBedBlock(itemName);
  if (wanted === "coal") return itemName === "coal" || itemName === "charcoal";
  if (wanted === "cooked_food" || wanted === "cooked_meat") return COOKED_FOOD_ITEMS.has(itemName);
  if (wanted === "raw_food" || wanted === "raw_meat") return RAW_FOOD_ITEMS.has(itemName);
  if (wanted === "armor") {
    return (
      itemName === "shield" ||
      itemName.endsWith("_helmet") ||
      itemName.endsWith("_chestplate") ||
      itemName.endsWith("_leggings") ||
      itemName.endsWith("_boots")
    );
  }
  return false;
}

/** Either side may specify a family while the other names a concrete item. */
export function compatibleItem(a: string, b: string) {
  return matchesItemFamily(a, b) || matchesItemFamily(b, a);
}

export function carriedFamilyCount(inv: Record<string, number>, wanted: string): number {
  let total = 0;
  for (const [name, count] of Object.entries(inv)) {
    if (matchesItemFamily(name, wanted)) total += count;
  }
  return total;
}
