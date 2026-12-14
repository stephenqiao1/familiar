import type { Vec3 } from "vec3";
import { airOf, effectsOf, freezingOf, isBurning } from "../body.js";
import type { Hurt } from "../pain.js";
import { foodValue, isBadFood, isFood } from "../foods.js";
import { bestWeaponOf } from "../weapons.js";
import type { EncodableBot, EncodableItem } from "./encodable-bot.js";
import { isEnclosed, shelterCoverOf } from "./scan-enclosure.js";
import { BIG_DROP, isOpen } from "./scan-hazards.js";
import type { MinecraftStateData } from "./state-data.js";

const INVENTORY_SLOTS = 36;
/** A hurt older than this is no longer reported. */
const HURT_MEMORY_MS = 60_000;
const BURNING = new Set(["fire", "soul_fire"]);
/** Within camp reach (<= 8 blocks), a chest's contents are 100% accessible (moving pocket <-> chest conserves wealth). */
export const CHEST_FULL_REACH_BLOCKS = 8;
/** Beyond `CHEST_FULL_REACH_BLOCKS`, accessibility decays smoothly with travel distance (`1 / (1 + (d - 8) / 32)`). */
export const CHEST_HALF_REACH_SPAN = 32;

export interface StoredContainerView {
  position: { x: number; y: number; z: number };
  /** Acetylcholine memory trust in `[0, 1]` (`1` just inspected, decaying with age). */
  trust: number;
  contents: Record<string, number>;
}

/** Accessibility factor `Reach(C)` in `(0, 1]`: `1` within camp (`<= 8` blocks), `1 / (1 + (d - 8) / 32)` further out. */
export function chestReachFactor(distBlocks: number): number {
  if (distBlocks <= CHEST_FULL_REACH_BLOCKS) return 1;
  return 1 / (1 + (distBlocks - CHEST_FULL_REACH_BLOCKS) / CHEST_HALF_REACH_SPAN);
}

/**
 * Universal accessible possession across pockets and all remembered containers:
 *   `Accessible(X) = Pocket(X) + Σ Trust(C) * Reach(C) * Chest_C(X)`
 * Applies identically to every item in the game without per-item special cases.
 */
export function accessibleInventoryOf(
  pocket: Record<string, number>,
  selfPos: { x: number; y: number; z: number },
  containers: readonly StoredContainerView[],
): Record<string, number> {
  const out: Record<string, number> = { ...pocket };
  for (const c of containers) {
    const trust = Math.max(0, Math.min(1, c.trust));
    if (trust <= 0) continue;
    const dist = Math.hypot(c.position.x - selfPos.x, c.position.y - selfPos.y, c.position.z - selfPos.z);
    const weight = trust * chestReachFactor(dist);
    for (const [item, count] of Object.entries(c.contents)) {
      if (count > 0) {
        out[item] = Math.round(((out[item] ?? 0) + weight * count) * 100) / 100;
      }
    }
  }
  return out;
}

export function encodeSelf(
  bot: EncodableBot,
  base: Vec3,
  deaths: number,
  lastHurt: Hurt | null = null,
  now = Date.now(),
  storedContainers?: readonly StoredContainerView[],
): Omit<MinecraftStateData["self"], "locomotion" | "touching" | "inBlock" | "pushed" | "motion" | "sinceSleepMinutes" | "healing" | "support" | "velocity" | "landing" | "displaced" | "balance" | "gaze"> {
  const items = bot.inventory.items();
  const pocket = countByName(items);
  const here = bot.blockAt(bot.entity.position.floored());
  const feet = bot.entity.position.floored();
  const { x, y, z } = feet;
  const around = [here?.name, bot.blockAt(feet.offset(0, 1, 0))?.name];
  const inWater = around.includes("water");
  const nonEmptyStored = (storedContainers ?? []).filter(
    (c) => c.trust > 0 && Object.values(c.contents).some((n) => n > 0),
  );
  const accessible = nonEmptyStored.length > 0 ? accessibleInventoryOf(pocket, { x, y, z }, nonEmptyStored) : undefined;
  const accessibleFoodItems = accessible
    ? Math.round(
        Object.entries(accessible).reduce((sum, [name, n]) => (foodValue(bot, name) !== null ? sum + n : sum), 0) * 100,
      ) / 100
    : undefined;
  const shelterCover = shelterCoverOf(bot);
  return {
    position: { x, y, z },
    dimension: bot.game.dimension,
    health: Math.round(bot.health),
    food: Math.round(bot.food),
    heldItem: bot.heldItem?.name ?? null,
    bestWeapon: bestWeaponOf(items)?.name ?? null,
    inventoryFullPct: Math.round((items.length / INVENTORY_SLOTS) * 100),
    foodItems: count(items, (name) => foodValue(bot, name) !== null),
    badFoodItems: count(items, (name) => isFood(bot, name) && isBadFood(bot, name)),
    saturation: Math.round((bot.foodSaturation ?? 0) * 10) / 10,
    effects: effectsOf(bot.entity, (id) => bot.registry.effects?.[id]?.name).sort(),
    freezing: Math.round(freezingOf(bot.entity) * 100) / 100,
    inventory: pocket,
    ...(accessible ? { accessible, accessibleFoodItems } : {}),
    distanceToBase: Math.round(bot.entity.position.distanceTo(base)),
    biome: (here?.biome && (bot.registry.biomes?.[here.biome.id]?.name || here.biome.name)) || null,
    skyLight: here?.skyLight ?? 0,
    enclosed: isEnclosed(bot),
    ...(shelterCover > 0 ? { shelterCover } : {}),
    asleep: bot.isSleeping,
    deaths,
    air: airOf(bot.entity),
    onFire: isBurning(bot.entity) || BURNING.has(here?.name ?? ""),
    inLava: around.includes("lava"),
    inWater,
    falling: bot.entity.onGround === false && !inWater && dropBelow(bot, feet) >= BIG_DROP,
    lastHurt: lastHurt && now - lastHurt.at <= HURT_MEMORY_MS ? { msAgo: Math.max(0, now - lastHurt.at), by: lastHurt.by, kind: lastHurt.kind, at: lastHurt.where } : null,
  };
}

/** How many open blocks lie straight below the feet, counted up to a big drop. */
function dropBelow(bot: EncodableBot, feet: Vec3): number {
  let depth = 0;
  while (depth < BIG_DROP && isOpen(bot, feet.offset(0, -1 - depth, 0))) depth++;
  return depth;
}

/** Item name → total count, summed across stacks. */
export function countByName(items: { name: string; count: number }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const i of items) out[i.name] = (out[i.name] ?? 0) + i.count;
  return out;
}

function count(items: EncodableItem[], test: (name: string) => boolean): number {
  return items.reduce((sum, i) => (test(i.name) ? sum + i.count : sum), 0);
}
