import type { Bot } from "mineflayer";
import type { Vec3 } from "vec3";
import { clearLine } from "../encode/bearing.js";
import { scanBlocks } from "../encode/scan-blocks.js";
import type { Entity } from "../mc-types.js";

export const TOUCH_RANGE = 2.5;

/** Whether the bot has at least one empty main-inventory/hotbar slot. */
export function hasEmptySlot(bot: Bot): boolean {
  if (typeof bot.inventory.emptySlotCount === "function") return bot.inventory.emptySlotCount() > 0;
  return bot.inventory.items().length < 36;
}

/** Whether a block position is within touch range or clear line of sight of the bot's eyes (checking block center and bot-facing surface). */
export function isPerceivedBlockPos(bot: Bot, pos: Vec3): boolean {
  const me = bot.entity.position;
  if (pos.distanceTo(me) <= TOUCH_RANGE) return true;
  const center = pos.offset(0.5, 0.5, 0.5);
  if (clearLine(bot, center)) return true;
  const eyes = me.offset(0, bot.entity.height ?? 1.62, 0);
  const toEyes = eyes.minus(center);
  const len = Math.hypot(toEyes.x, toEyes.y, toEyes.z);
  return len > 0.01 && clearLine(bot, center.offset((toEyes.x / len) * 0.46, (toEyes.y / len) * 0.46, (toEyes.z / len) * 0.46));
}

/** Whether an entity is within touch range or clear line of sight of the bot's eyes. */
export function isPerceivedEntity(bot: Bot, entity: Entity): boolean {
  const me = bot.entity.position;
  return entity.position.distanceTo(me) <= TOUCH_RANGE || clearLine(bot, entity.position.offset(0, (entity.height ?? 0.5) / 2, 0));
}

/** Scans blocks matching `test` within `radius`, nearest first, supporting both chunk-state worlds and simple `findBlocks` mocks. */
export function scanMatchingBlocks(bot: Bot, test: (name: string) => boolean, radius: number, limit = 64): Vec3[] {
  const me = bot.entity.position;
  if (Array.isArray(bot.registry?.blocksArray) && bot.registry.blocksArray.length > 0 && typeof bot.world?.getBlockStateId === "function") {
    return scanBlocks(bot, test, radius, limit);
  }
  return (bot.findBlocks?.({ point: me, matching: (b) => test(b.name), maxDistance: radius * 2, count: limit }) ?? [])
    .filter((p) => p.distanceTo(me) <= radius)
    .sort((a, b) => a.distanceTo(me) - b.distanceTo(me))
    .slice(0, limit);
}

/** Perceived dropped item entities within `radius` of `origin`, sorted nearest to the bot first. */
export function visibleDropsNear(bot: Bot, origin: Vec3, radius: number): Entity[] {
  const entities = bot.entities ? Object.values(bot.entities) : [];
  const me = bot.entity.position;
  return entities
    .filter((e): e is Entity => Boolean(e && e.name === "item" && e.isValid !== false && e.position.distanceTo(origin) <= radius && isPerceivedEntity(bot, e)))
    .sort((a, b) => a.position.distanceTo(me) - b.position.distanceTo(me));
}

/** Total count of carried items matching a name or predicate. */
export function carriedCount(bot: Bot, match: string | ((name: string) => boolean)): number {
  const pred = typeof match === "string" ? (name: string) => name === match : match;
  let total = 0;
  for (const item of bot.inventory.items()) {
    if (pred(item.name)) total += item.count;
  }
  return total;
}

/** Extracts an item name from `"item:<name>"` or bare `"<name>"`, returning null for position/entity/direction targets. */
export function parseItemNameTarget(target: string | undefined): string | null {
  if (target === undefined) return null;
  const trimmed = target.trim();
  if (trimmed.startsWith("item:")) {
    const rest = trimmed.slice(5).trim();
    return /^[a-z0-9_]+$/.test(rest) ? rest : null;
  }
  if (/^[a-z0-9_]+$/.test(trimmed) && trimmed !== "ahead" && trimmed !== "held") {
    return trimmed;
  }
  return null;
}
