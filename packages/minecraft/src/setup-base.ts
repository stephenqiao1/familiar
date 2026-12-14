import type { Bot } from "mineflayer";
import type { Vec3 } from "vec3";
import type { Base } from "./base.js";
import { DEFAULT_BASE_FILE, loadBase, loadPeerClaimedBeds, saveBase } from "./base-store.js";
import { bedHeadOf, isBedBlockName, isBedOccupied, sameBed } from "./bed-utils.js";
import { clearLine } from "./encode/bearing.js";
import { scanBlocks } from "./encode/scan-blocks.js";
import { isHearth } from "./encode/scan-useful-blocks.js";
import { doPlaceNearby } from "./primitives/place-block.js";

const SEARCH_RADIUS = 16;
const TOUCH_RANGE = 2.5;
const isChest = (name: string) => name === "chest";
const isBed = isBedBlockName;

/**
 * Finds or establishes the agent's base without throwing in a natural world:
 * keeps any saved chest/bed still there, scans visible blocks within 16 blocks, places from
 * inventory only if carried, and anchors `camp` to saved camp, visible lit hearth, chest, bed,
 * or current floored position.
 */
export async function setupBase(bot: Bot, file = DEFAULT_BASE_FILE): Promise<Base> {
  await bot.waitForChunksToLoad();
  const saved = await loadBase(file);
  const peerBeds = await loadPeerClaimedBeds(file);
  const takenByPeerOrSleeper = (pos: Vec3) =>
    isBedOccupied(bot, pos) || peerBeds.some((peerPos) => sameBed(bot, pos, peerPos));

  // A saved base too far away to see (its blocks are not loaded) is still the base: only a base
  // whose blocks can be seen to be gone (or whose bed is already claimed/occupied by a campmate) is replaced.
  const keptChest = saved?.chest && stillThere(bot, saved.chest, isChest) ? saved.chest : null;
  const rawKeptBed = saved?.bed && stillThere(bot, saved.bed, isBed) ? bedHeadOf(bot, saved.bed) : null;
  const keptBed = rawKeptBed && !takenByPeerOrSleeper(rawKeptBed) ? rawKeptBed : null;

  const chest = keptChest ?? findVisibleNear(bot, isChest) ?? (await placeFromInventory(bot, isChest, "chest"));
  const visibleFreeBed = findVisibleFreeBedNear(bot, takenByPeerOrSleeper);
  const placedBed = !keptBed && !visibleFreeBed ? await placeFromInventory(bot, isBed, "bed") : null;
  const bed = keptBed ?? visibleFreeBed ?? (placedBed ? bedHeadOf(bot, placedBed) : null);
  const camp = saved?.camp ?? findVisibleLitHearth(bot) ?? chest ?? bed ?? rawKeptBed ?? bot.entity.position.floored();

  const base: Base = { camp, chest, bed };
  await saveBase(base, file);
  return base;
}

/** True unless the block can be seen and is something else. */
function stillThere(bot: Bot, pos: Vec3, test: (name: string) => boolean): boolean {
  const block = bot.blockAt(pos);
  return block === null || test(block.name);
}

function blockIs(bot: Bot, pos: Vec3, test: (name: string) => boolean): boolean {
  const block = bot.blockAt(pos);
  return block !== null && test(block.name);
}

function isVisibleOrTouch(bot: Bot, pos: Vec3): boolean {
  return pos.distanceTo(bot.entity.position) <= TOUCH_RANGE || clearLine(bot, pos.offset(0.5, 0.5, 0.5));
}

function candidateBlocksNear(bot: Bot, test: (name: string) => boolean): Vec3[] {
  if (Array.isArray(bot.registry?.blocksArray) && typeof bot.world?.getBlockStateId === "function") {
    return scanBlocks(bot, test, SEARCH_RADIUS, 64);
  }
  const me = bot.entity.position;
  return (bot.findBlocks?.({ point: me, matching: (b) => test(b.name), maxDistance: SEARCH_RADIUS * 2, count: 64 }) ?? [])
    .filter((p) => p.distanceTo(me) <= SEARCH_RADIUS)
    .sort((a, b) => a.distanceTo(me) - b.distanceTo(me));
}

function findVisibleNear(bot: Bot, test: (name: string) => boolean): Vec3 | null {
  for (const pos of candidateBlocksNear(bot, test)) {
    if (isVisibleOrTouch(bot, pos)) return pos;
  }
  return null;
}

function findVisibleFreeBedNear(bot: Bot, isTaken: (pos: Vec3) => boolean): Vec3 | null {
  const seenHeads = new Set<string>();
  for (const pos of candidateBlocksNear(bot, isBed)) {
    if (!isVisibleOrTouch(bot, pos)) continue;
    const head = bedHeadOf(bot, pos);
    const key = `${head.x},${head.y},${head.z}`;
    if (seenHeads.has(key)) continue;
    seenHeads.add(key);
    if (!isTaken(head)) return head;
  }
  return null;
}

function findVisibleLitHearth(bot: Bot): Vec3 | null {
  for (const pos of candidateBlocksNear(bot, isHearth)) {
    const block = bot.blockAt(pos);
    if (!block || block.getProperties?.()?.lit === false) continue;
    if (isVisibleOrTouch(bot, pos)) return pos;
  }
  return null;
}

async function placeFromInventory(bot: Bot, test: (name: string) => boolean, what: "chest" | "bed"): Promise<Vec3 | null> {
  if (!bot.inventory.items().some((i) => test(i.name))) return null;
  const item = bot.inventory.items().find((i) => test(i.name));
  if (!item) return null;
  try {
    const pos = await doPlaceNearby(bot, item, what === "bed");
    return blockIs(bot, pos, test) ? pos : null;
  } catch {
    return null;
  }
}
