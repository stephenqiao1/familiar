import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";
import type { Base } from "./base.js";
import { clearLine } from "./encode/bearing.js";
import { posId, scanBlocks } from "./encode/scan-blocks.js";
import {
  isBedBlock,
  isContainer,
  isHearth,
  isMineableStone,
  isOre,
  isRipeCrop,
  isTreeLog,
  isWorkstation,
  USEFUL_BLOCK_RADIUS,
} from "./encode/scan-useful-blocks.js";
import { neighbour } from "./facing.js";
import type { Block, Entity } from "./mc-types.js";
import type { Target } from "./target.js";

const BLOCK_FAMILY_ALIASES = new Set([
  "log",
  "logs",
  "tree",
  "wood",
  "ore",
  "stone",
  "bed",
  "furnace",
  "hearth",
  "fire",
  "container",
  "chest",
  "crop",
  "crops",
  "planks",
  "plank",
  "door",
  "slab",
  "workstation",
]);

/** True when `query` is a semantic block-family alias shared across cortical conditions and skill targets. */
export function isBlockFamilyQuery(query: string): boolean {
  return BLOCK_FAMILY_ALIASES.has(query);
}

/** Matches either an exact block name (`"spruce_log"`) or a semantic block family (`"log"`, `"tree"`, `"ore"`, `"bed"`, etc.). */
export function matchesBlockFamily(blockName: string, query: string): boolean {
  if (blockName === query) return true;
  switch (query) {
    case "log":
    case "logs":
    case "tree":
    case "wood":
      return isTreeLog(blockName);
    case "ore":
      return isOre(blockName);
    case "stone":
      return isMineableStone(blockName);
    case "bed":
      return isBedBlock(blockName);
    case "furnace":
      return blockName === "furnace" || blockName === "smoker" || blockName === "blast_furnace";
    case "hearth":
    case "fire":
      return isHearth(blockName);
    case "container":
    case "chest":
      return isContainer(blockName);
    case "crop":
    case "crops":
      return isRipeCrop(blockName);
    case "planks":
    case "plank":
      return blockName.endsWith("_planks");
    case "door":
      return blockName.endsWith("_door");
    case "slab":
      return blockName.endsWith("_slab");
    case "workstation":
      return isWorkstation(blockName);
    default:
      return false;
  }
}

/**
 * Normalizes cortical named-place targets (`"base"`, `"camp"`, `"base chest"`, `"bed"`, `"base bed"`)
 * into canonical `pos:x,y,z` target strings from `base` (or `undefined` when referring to a missing base chest).
 */
export function normalizeBasePlaceTarget(
  base: Base | undefined,
  target: string | undefined,
  prefer: "any" | "container" | "bed" = "any",
): string | undefined {
  if (!target) return target;
  const trimmed = target.trim();
  // Strip natural "<place> at (pos:)x,y,z" phrasing copied from situation lines (e.g. "base chest at 93,64,-178")
  const atCoord = /\bat\s+(?:pos:)?(-?\d+)\s*,\s*(-?\d+)\s*,\s*(-?\d+)\b/i.exec(trimmed);
  if (atCoord) {
    return `pos:${atCoord[1]},${atCoord[2]},${atCoord[3]}`;
  }
  if (/^discovery:/i.test(trimmed)) {
    return `nearest:${trimmed.slice("discovery:".length).trim()}`;
  }
  const key = trimmed.toLowerCase().replace(/^the\s+/, "").replace(/_/g, " ").replace(/\s+/g, " ");
  if (key === "nearest lit campfire" || key === "lit campfire" || key === "nearest campfire") {
    return "nearest:campfire";
  }
  if (key === "base chest" || (prefer === "container" && (key === "base" || key === "camp" || key === "chest"))) {
    return base?.chest ? posId(base.chest) : "nearest:chest";
  }
  if (key === "bed" || key === "base bed" || (prefer === "bed" && (key === "base" || key === "camp"))) {
    return base?.bed ? posId(base.bed) : "nearest:bed";
  }
  if (key === "base" || key === "camp") {
    const anchor = base?.camp ?? base?.chest ?? base?.bed ?? null;
    return anchor ? posId(anchor) : target;
  }
  return target;
}

export type ResolvedTarget =
  | { kind: "block"; block: Block }
  | { kind: "entity"; entity: Entity }
  | { kind: "position"; position: Vec3 }
  /** An item by name (it need not be carried). */
  | { kind: "item"; name: string };

const NEAREST_BLOCK_RANGE = USEFUL_BLOCK_RADIUS;
const NEAREST_ENTITY_RANGE = 24;
const TOUCH_RANGE = 2.5;
/** How far the bot's arm reaches, in blocks. */
export const REACH = 4;

/**
 * Places the body set out for and could not get to, each until a time. "The nearest" of a kind
 * means the nearest that is not one of these: a thing that cannot be got to is not gone for
 * again and again while another stands a little further off. Forgotten after a while (the way
 * may have opened, or the body may stand somewhere better).
 */
const OUT_OF_REACH = { ms: 180_000, around: 3 };
const outOfReach = new WeakMap<Bot, { at: Vec3; until: number }[]>();
export function markOutOfReach(bot: Bot, at: Vec3, now = Date.now()): void {
  outOfReach.set(bot, [...(outOfReach.get(bot) ?? []).filter((o) => o.until > now), { at: at.clone(), until: now + OUT_OF_REACH.ms }]);
}
/** A try at getting to a thing that has gone on this long and was cut off without arriving counts as not getting there. */
const LONG_TRY_MS = 20_000;
/** Told how a walk to a thing ended: one that failed, or went on long and was cut off, leaves the thing out of reach for a while. */
export function noteWalkTo(bot: Bot, at: Vec3, status: string, began: number, now = Date.now()): void {
  if (status === "failed" || (status !== "done" && now - began >= LONG_TRY_MS)) markOutOfReach(bot, at, now);
}
export function isOutOfReach(bot: Bot, at: Vec3, now = Date.now()): boolean {
  return (outOfReach.get(bot) ?? []).some((o) => o.until > now && o.at.distanceTo(at) <= OUT_OF_REACH.around);
}

/** Finds what a target points at right now, or null if it isn't there (or isn't loaded, or is out of reach). */
export function resolveTarget(bot: Bot, target: Target): ResolvedTarget | null {
  switch (target.kind) {
    case "nearest": {
      const me = bot.entity.position;
      if (bot.registry.blocksByName[target.name] || isBlockFamilyQuery(target.name)) {
        const match = (name: string) => matchesBlockFamily(name, target.name);
        const candidates =
          Array.isArray(bot.registry.blocksArray) && typeof bot.world?.getBlockStateId === "function"
            ? scanBlocks(bot, match, NEAREST_BLOCK_RANGE, 64)
            : (bot.findBlocks?.({ point: me, matching: (b) => match(b.name), maxDistance: NEAREST_BLOCK_RANGE * 2, count: 64 }) ?? [])
                .filter((p) => p.distanceTo(me) <= NEAREST_BLOCK_RANGE)
                .sort((a, b) => a.distanceTo(me) - b.distanceTo(me));
        const pos = candidates.find((p) => !isOutOfReach(bot, p) && (p.distanceTo(me) <= TOUCH_RANGE || clearLine(bot, p.offset(0.5, 0.5, 0.5))));
        const block = pos && bot.blockAt(pos);
        return block ? { kind: "block", block } : null;
      }
      if (bot.entities) {
        const entity = Object.values(bot.entities)
          .filter((e) => e !== bot.entity && e.id !== bot.entity.id && e.name === target.name && e.position.distanceTo(me) <= NEAREST_ENTITY_RANGE)
          .sort((a, b) => a.position.distanceTo(me) - b.position.distanceTo(me))
          .find((e) => e.position.distanceTo(me) <= TOUCH_RANGE || clearLine(bot, e.position.offset(0, (e.height ?? 1) / 2, 0)));
        return entity ? { kind: "entity", entity } : null;
      }
      const entity = bot.nearestEntity((e) => e.name === target.name && e.position.distanceTo(me) <= NEAREST_ENTITY_RANGE);
      return entity && { kind: "entity", entity };
    }
    case "pos":
      return { kind: "position", position: new Vec3(target.x, target.y, target.z) };
    case "entity": {
      const entity = bot.entities[target.id];
      return entity ? { kind: "entity", entity } : null;
    }
    case "player": {
      const entity = bot.players[target.username]?.entity;
      return entity ? { kind: "entity", entity } : null;
    }
    case "ahead":
      return lookedAt(bot);
    case "dir": {
      const position = neighbour(bot.entity, target.dir);
      const block = bot.blockAt(position);
      return block && block.boundingBox !== "empty" ? { kind: "block", block } : { kind: "position", position };
    }
    case "held":
      return bot.heldItem ? { kind: "item", name: bot.heldItem.name } : null;
    case "item":
      return bot.registry.itemsByName[target.name] ? { kind: "item", name: target.name } : null;
  }
}

/** The entity or block the bot is looking at within reach (the entity, if it is in front of the block). */
function lookedAt(bot: Bot): ResolvedTarget | null {
  const eye = bot.entity.position.offset(0, bot.entity.height, 0);
  const entity = bot.entityAtCursor(REACH);
  const block = bot.blockAtCursor(REACH);
  if (entity && (!block || entity.position.distanceTo(eye) <= block.position.offset(0.5, 0.5, 0.5).distanceTo(eye))) return { kind: "entity", entity };
  return block ? { kind: "block", block } : null;
}
