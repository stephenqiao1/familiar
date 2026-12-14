import type { Bot } from "mineflayer";
import type { Block } from "../mc-types.js";
import { doEquip } from "./equip.js";
import { doLookAt } from "./look-at.js";
import { doClose, rememberOpen, type OpenContainer } from "./windows.js";

/** Minecraft's physical writable_book limits. */
export const MAX_BOOK_PAGES = 100;
export const MAX_BOOK_PAGE_CHARS = 256;
export const MAX_BOOK_TITLE_CHARS = 32;

export interface BookContents {
  title: string | null;
  author: string | null;
  pages: string[];
}

export interface LecternBookData extends BookContents {
  itemName: string | null;
  empty: boolean;
}

function unwrapJsonText(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("{") && !trimmed.startsWith('"')) return raw;
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (typeof parsed === "string") return parsed;
    if (parsed && typeof parsed === "object") {
      const obj = parsed as { text?: unknown; extra?: unknown[] };
      const head = typeof obj.text === "string" ? obj.text : "";
      const tail = Array.isArray(obj.extra)
        ? obj.extra
            .map((e) => (typeof e === "string" ? e : e && typeof e === "object" && typeof (e as { text?: unknown }).text === "string" ? (e as { text: string }).text : ""))
            .join("")
        : "";
      return head + tail;
    }
  } catch {
    // Plain text that merely starts with `{` or `"`
  }
  return raw;
}

function extractPageString(entry: unknown): string | null {
  if (typeof entry === "string") return unwrapJsonText(entry);
  if (entry && typeof entry === "object") {
    const obj = entry as { raw?: unknown; filtered?: unknown; value?: unknown; text?: unknown };
    if (typeof obj.raw === "string") return unwrapJsonText(obj.raw);
    if (typeof obj.filtered === "string") return unwrapJsonText(obj.filtered);
    if (typeof obj.text === "string") return unwrapJsonText(obj.text);
    if (typeof obj.value === "string") return unwrapJsonText(obj.value);
  }
  return null;
}

/**
 * Extracts pages, title, and author from a Mineflayer book item across both
 * Minecraft 1.20.5+/1.21 `components` (`writable_book_content` / `written_book_content`)
 * and legacy `nbt` (`pages`, `title`, `author`).
 */
export function extractBookContents(item: unknown): BookContents {
  if (!item || typeof item !== "object") return { title: null, author: null, pages: [] };
  const rec = item as {
    components?: unknown;
    componentMap?: Map<string, unknown>;
    nbt?: { value?: Record<string, { value?: unknown }> };
  };

  // 1. Minecraft 1.20.5+/1.21 component formats (`components` array/object or `componentMap`)
  const findComponent = (key: string): unknown => {
    if (rec.componentMap instanceof Map) {
      return rec.componentMap.get(key) ?? rec.componentMap.get(`minecraft:${key}`);
    }
    if (Array.isArray(rec.components)) {
      const hit = rec.components.find(
        (c) => c && typeof c === "object" && ((c as { type?: string }).type === key || (c as { type?: string }).type === `minecraft:${key}`),
      ) as { data?: unknown } | undefined;
      return hit?.data;
    }
    if (rec.components && typeof rec.components === "object") {
      const obj = rec.components as Record<string, unknown>;
      return obj[key] ?? obj[`minecraft:${key}`];
    }
    return undefined;
  };

  const writtenComp = findComponent("written_book_content") as
    | { title?: unknown; author?: unknown; pages?: unknown[] }
    | undefined;
  if (writtenComp && typeof writtenComp === "object") {
    const title = extractPageString(writtenComp.title);
    const author = typeof writtenComp.author === "string" ? writtenComp.author : null;
    const pages = Array.isArray(writtenComp.pages)
      ? writtenComp.pages.map(extractPageString).filter((p): p is string => p !== null)
      : [];
    return { title, author, pages };
  }

  const writableComp = findComponent("writable_book_content") as { pages?: unknown[] } | undefined;
  if (writableComp && typeof writableComp === "object") {
    const pages = Array.isArray(writableComp.pages)
      ? writableComp.pages.map(extractPageString).filter((p): p is string => p !== null)
      : [];
    return { title: null, author: null, pages };
  }

  // 2. Legacy NBT (`item.nbt.value.{title, author, pages}`)
  const nbtVal = rec.nbt?.value;
  if (nbtVal && typeof nbtVal === "object") {
    const title = typeof nbtVal.title?.value === "string" ? nbtVal.title.value : null;
    const author = typeof nbtVal.author?.value === "string" ? nbtVal.author.value : null;
    const rawPages = nbtVal.pages?.value as { value?: unknown[] } | unknown[] | undefined;
    const list = Array.isArray(rawPages) ? rawPages : Array.isArray(rawPages?.value) ? rawPages.value : [];
    const pages = list.map(extractPageString).filter((p): p is string => p !== null);
    return { title, author, pages };
  }

  return { title: null, author: null, pages: [] };
}

async function raceAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T | null> {
  if (signal?.aborted) return null;
  let stop = () => {};
  const stopped = new Promise<null>((resolve) => {
    stop = () => resolve(null);
    signal?.addEventListener("abort", stop, { once: true });
  });
  try {
    return await Promise.race([promise, stopped]);
  } finally {
    signal?.removeEventListener("abort", stop);
  }
}

/**
 * Doorway primitive for reading a `writable_book` or `written_book` placed on a Minecraft `lectern`.
 * Opens the lectern window, extracts slot 0's pages/metadata, and closes cleanly.
 * Returns `null` if aborted or if `lecternBlock` is not a lectern.
 */
export async function doReadLectern(
  bot: Bot,
  lecternBlock: Block,
  signal?: AbortSignal,
): Promise<LecternBookData | null> {
  if (signal?.aborted || lecternBlock.name !== "lectern") return null;
  const props = lecternBlock.getProperties?.();
  if (props?.has_book === false) {
    return { itemName: null, title: null, author: null, pages: [], empty: true };
  }

  await doLookAt(bot, lecternBlock.position.offset(0.5, 0.75, 0.5));
  if (signal?.aborted) return null;

  const opener =
    typeof (bot as unknown as { openBlock?: (b: Block) => Promise<OpenContainer> }).openBlock === "function"
      ? (bot as unknown as { openBlock: (b: Block) => Promise<OpenContainer> }).openBlock(lecternBlock)
      : bot.openContainer(lecternBlock);

  const win = await raceAbort(opener, signal);
  if (!win) {
    opener.then((late) => bot.closeWindow(late), () => {});
    return null;
  }

  rememberOpen(bot, win);
  try {
    const slot0 =
      (win as unknown as { slots?: (unknown | null)[] }).slots?.[0] ??
      (typeof win.containerItems === "function" ? win.containerItems()[0] : null) ??
      null;
    if (!slot0) {
      return { itemName: null, title: null, author: null, pages: [], empty: true };
    }
    const contents = extractBookContents(slot0);
    const itemName = typeof (slot0 as { name?: unknown }).name === "string" ? (slot0 as { name: string }).name : null;
    return { itemName, ...contents, empty: false };
  } finally {
    await doClose(bot);
  }
}

/**
 * Doorway primitive for writing (and optionally signing) a carried `writable_book` using Mineflayer's
 * `writeBook` / `signBook` protocol, clamping pages to Minecraft's physical limits (`100` pages × `256` chars).
 */
export async function doWriteBook(
  bot: Bot,
  pages: readonly string[],
  options: { slot?: number; sign?: { title: string; author: string } } = {},
): Promise<boolean> {
  const bookItem =
    options.slot !== undefined
      ? bot.inventory.slots?.[options.slot]
      : bot.inventory.items().find((i) => i.name === "writable_book");
  if (!bookItem || bookItem.name !== "writable_book") return false;

  const slot = options.slot ?? bookItem.slot ?? 0;
  // Mineflayer's `writeBook` expects a hotbar/inventory slot index (0-8 for hotbar or window slot depending on version; pass the item's slot).
  const sanitized = pages.slice(0, MAX_BOOK_PAGES).map((p) => String(p).slice(0, MAX_BOOK_PAGE_CHARS));

  const bookBot = bot as unknown as {
    writeBook?: (slot: number, pages: string[]) => Promise<void>;
    signBook?: (slot: number, pages: string[], author: string, title: string) => Promise<void>;
  };

  if (options.sign) {
    if (typeof bookBot.signBook !== "function") return false;
    const title = options.sign.title.slice(0, MAX_BOOK_TITLE_CHARS);
    await bookBot.signBook(slot, sanitized, options.sign.author, title);
    return true;
  }

  if (typeof bookBot.writeBook !== "function") return false;
  await bookBot.writeBook(slot, sanitized);
  return true;
}

/**
 * Doorway primitive for placing a carried `writable_book` or `written_book` onto an empty `lectern`.
 */
export async function doPlaceBookOnLectern(bot: Bot, lecternBlock: Block): Promise<boolean> {
  if (lecternBlock.name !== "lectern") return false;
  const bookItem = bot.inventory.items().find((i) => i.name === "writable_book" || i.name === "written_book");
  if (!bookItem) return false;
  await doEquip(bot, bookItem);
  await doLookAt(bot, lecternBlock.position.offset(0.5, 0.75, 0.5));
  await bot.activateBlock(lecternBlock);
  return true;
}
