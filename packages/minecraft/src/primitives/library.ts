import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";
import type { Block } from "../mc-types.js";
import { doEquip } from "./equip.js";
import { doLookAt } from "./look-at.js";
import { doUseOnBlock } from "./use-on.js";

const BOOKSHELF_BOOK_NAMES = new Set(["writable_book", "written_book", "book", "enchanted_book"]);

export function isChiseledBookshelfBlock(name: string): boolean {
  return name === "chiseled_bookshelf";
}

export function isQuenchCauldronBlock(name: string): boolean {
  return name === "water_cauldron" || name === "cauldron";
}

/**
 * Returns the indices (`0..5`) of occupied book slots on a Minecraft 1.20+/1.21 `chiseled_bookshelf`
 * from its block state properties (`slot_0_occupied` .. `slot_5_occupied`).
 */
export function occupiedBookshelfSlots(block: Block | null | undefined): number[] {
  if (!block || block.name !== "chiseled_bookshelf") return [];
  const props = block.getProperties?.() ?? {};
  const occupied: number[] = [];
  for (let i = 0; i < 6; i++) {
    const val = props[`slot_${i}_occupied`];
    if (val === true || val === "true") occupied.push(i);
  }
  return occupied;
}

function frontAimOffset(block: Block): Vec3 {
  const facing = String(block.getProperties?.()?.facing ?? "north");
  switch (facing) {
    case "south":
      return new Vec3(0.5, 0.5, 0.95);
    case "east":
      return new Vec3(0.95, 0.5, 0.5);
    case "west":
      return new Vec3(0.05, 0.5, 0.5);
    default:
      return new Vec3(0.5, 0.5, 0.05);
  }
}

/**
 * Equips a carried book (`writable_book` / `written_book` / `book`) and inserts it into
 * a nearby `chiseled_bookshelf` block via its front face.
 */
export async function doShelveBook(bot: Bot, shelfBlock: Block, preferredItemName?: string): Promise<boolean> {
  if (!isChiseledBookshelfBlock(shelfBlock.name)) return false;
  if (occupiedBookshelfSlots(shelfBlock).length >= 6) return false;
  const items = bot.inventory.items();
  const book =
    (preferredItemName ? items.find((i) => i.name === preferredItemName && BOOKSHELF_BOOK_NAMES.has(i.name)) : undefined) ??
    items.find((i) => i.name === "written_book" || i.name === "writable_book") ??
    items.find((i) => BOOKSHELF_BOOK_NAMES.has(i.name));
  if (!book) return false;
  await doEquip(bot, book);
  const aim = shelfBlock.position.plus(frontAimOffset(shelfBlock));
  await doLookAt(bot, aim);
  await bot.activateBlock(shelfBlock);
  return true;
}

/**
 * Switches off any held book item and interacts with a `chiseled_bookshelf` front face
 * to pull an occupied volume into inventory.
 */
export async function doUnshelveBook(bot: Bot, shelfBlock: Block): Promise<boolean> {
  if (!isChiseledBookshelfBlock(shelfBlock.name)) return false;
  if (occupiedBookshelfSlots(shelfBlock).length === 0) return false;
  if (bot.heldItem && BOOKSHELF_BOOK_NAMES.has(bot.heldItem.name)) {
    const nonBook = bot.inventory.items().find((i) => !BOOKSHELF_BOOK_NAMES.has(i.name));
    if (nonBook) await doEquip(bot, nonBook);
    else await bot.unequip("hand");
  }
  const aim = shelfBlock.position.plus(frontAimOffset(shelfBlock));
  await doLookAt(bot, aim);
  await bot.activateBlock(shelfBlock);
  return true;
}

/** Rings a civic forum `bell` within reach to convene an assembly. */
export async function doRingBell(bot: Bot, bellBlock: Block): Promise<boolean> {
  if (bellBlock.name !== "bell") return false;
  await doUseOnBlock(bot, bellBlock);
  return true;
}

/** Quenches freshly forged iron/steel gear at a `water_cauldron` (or fills a dry `cauldron` if holding `water_bucket`). */
export async function doQuenchAtCauldron(bot: Bot, cauldronBlock: Block): Promise<boolean> {
  if (!isQuenchCauldronBlock(cauldronBlock.name)) return false;
  if (cauldronBlock.name === "cauldron") {
    const bucket = bot.inventory.items().find((i) => i.name === "water_bucket");
    if (bucket) {
      await doEquip(bot, bucket);
      await doUseOnBlock(bot, cauldronBlock);
      return true;
    }
  }
  await doUseOnBlock(bot, cauldronBlock);
  return true;
}
