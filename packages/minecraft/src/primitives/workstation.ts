import type { Bot } from "mineflayer";
import type { Block } from "../mc-types.js";
import { doOpenFurnace, doPutFurnaceFuel, doPutFurnaceInput, doTakeFurnaceOutput } from "./furnace.js";
import { doLookAt } from "./look-at.js";
import { doClose, rememberOpen, type OpenContainer } from "./windows.js";

/** Whether a block is a thermal smelting/cooking station (`furnace`, `smoker`, `blast_furnace`). */
export function isThermalStationBlock(name: string): boolean {
  return name === "furnace" || name === "smoker" || name === "blast_furnace";
}

/** Whether a block is a usable anvil (`anvil`, `chipped_anvil`, `damaged_anvil`). */
export function isAnvilBlock(name: string): boolean {
  return name === "anvil" || name === "chipped_anvil" || name === "damaged_anvil";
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

async function openWorkstationWindow(bot: Bot, block: Block, signal?: AbortSignal): Promise<OpenContainer | null> {
  await doLookAt(bot, block.position.offset(0.5, 0.5, 0.5));
  if (signal?.aborted) return null;
  const opener =
    typeof (bot as unknown as { openBlock?: (b: Block) => Promise<OpenContainer> }).openBlock === "function"
      ? (bot as unknown as { openBlock: (b: Block) => Promise<OpenContainer> }).openBlock(block)
      : bot.openContainer(block);
  const win = await raceAbort(opener, signal);
  if (!win) {
    opener.then((late) => bot.closeWindow(late), () => {});
    return null;
  }
  rememberOpen(bot, win);
  return win;
}

/**
 * Doorway primitive for loading fuel & input into a `furnace`, `smoker`, or `blast_furnace`
 * (and collecting any already-finished output), then closing cleanly.
 */
export async function doLoadThermalStation(
  bot: Bot,
  stationBlock: Block,
  options: { inputItem?: string; inputCount?: number; fuelItem?: string; fuelCount?: number; takeOutput?: boolean },
  signal?: AbortSignal,
): Promise<{ loadedInput: number; loadedFuel: number; tookOutput: string | null } | null> {
  if (signal?.aborted || !isThermalStationBlock(stationBlock.name)) return null;
  await doLookAt(bot, stationBlock.position.offset(0.5, 0.5, 0.5));
  const furnace = await doOpenFurnace(bot, stationBlock, signal);
  if (!furnace) return null;

  let loadedInput = 0;
  let loadedFuel = 0;
  let tookOutput: string | null = null;
  try {
    if (options.takeOutput !== false) {
      tookOutput = await doTakeFurnaceOutput(furnace);
    }
    if (options.fuelItem) {
      const stack = bot.inventory.items().find((i) => i.name === options.fuelItem);
      const qty = stack ? Math.min(options.fuelCount ?? 1, stack.count) : 0;
      if (stack && qty > 0) {
        await doPutFurnaceFuel(furnace, stack.type, qty);
        loadedFuel = qty;
      }
    }
    if (options.inputItem) {
      const stack = bot.inventory.items().find((i) => i.name === options.inputItem);
      const qty = stack ? Math.min(options.inputCount ?? 1, stack.count) : 0;
      if (stack && qty > 0) {
        await doPutFurnaceInput(furnace, stack.type, qty);
        loadedInput = qty;
      }
    }
    return { loadedInput, loadedFuel, tookOutput };
  } finally {
    await doClose(bot);
  }
}

/**
 * Doorway primitive for cutting stone/copper/brick in a `stonecutter` block:
 * moves `count` of `inputItemName` into input slot `0`, selects `recipeIndex` via Minecraft's
 * container button packet, shift-clicks output slot `1`, and closes the window cleanly.
 */
export async function doStonecut(
  bot: Bot,
  stonecutterBlock: Block,
  inputItemName: string,
  recipeIndex: number,
  count = 1,
  signal?: AbortSignal,
): Promise<{ output: string | null; inputConsumed: number } | null> {
  if (signal?.aborted || stonecutterBlock.name !== "stonecutter") return null;
  const inputStack = bot.inventory.items().find((i) => i.name === inputItemName);
  const qty = inputStack ? Math.min(count, inputStack.count) : 0;
  if (!inputStack || qty <= 0) return null;

  const win = await openWorkstationWindow(bot, stonecutterBlock, signal);
  if (!win) return null;

  try {
    const winAny = win as unknown as {
      id: number;
      slots?: ({ name: string; count: number; type: number } | null)[];
      selectRecipe?: (idx: number) => Promise<void> | void;
      deposit?: (itemType: number, metadata: number | null, count: number) => Promise<void>;
    };

    if (typeof winAny.deposit === "function") {
      await winAny.deposit(inputStack.type, null, qty);
    } else if (typeof bot.transfer === "function") {
      await bot.transfer({
        window: win,
        itemType: inputStack.type,
        metadata: null,
        count: qty,
        sourceStart: win.inventoryStart,
        sourceEnd: win.inventoryEnd,
        destStart: 0,
        destEnd: 1,
      });
    } else {
      return null;
    }

    if (signal?.aborted) return null;

    if (typeof winAny.selectRecipe === "function") {
      await winAny.selectRecipe(recipeIndex);
    } else {
      const client = (bot as unknown as { _client?: { write?: (name: string, params: Record<string, unknown>) => void } })._client;
      if (typeof client?.write === "function") {
        client.write("enchant_item", { windowId: winAny.id, enchantment: recipeIndex });
      }
    }

    const outSlot = winAny.slots?.[1] ?? null;
    await bot.clickWindow(1, 0, 1);
    return { output: outSlot?.name ?? null, inputConsumed: qty };
  } finally {
    await doClose(bot);
  }
}

/**
 * Doorway primitive for combining/repairing or renaming items at an `anvil` via Mineflayer's `openAnvil`.
 */
export async function doAnvilCombine(
  bot: Bot,
  anvilBlock: Block,
  firstItemName: string,
  secondItemName: string | null,
  options: { rename?: string } = {},
  signal?: AbortSignal,
): Promise<{ combined: boolean; first: string; second: string | null } | null> {
  if (signal?.aborted || !isAnvilBlock(anvilBlock.name)) return null;
  const items = bot.inventory.items();
  const first = items.find((i) => i.name === firstItemName);
  if (!first) return null;
  const second =
    secondItemName !== null
      ? items.find((i) => i.name === secondItemName && i !== first) ?? null
      : null;
  if (secondItemName !== null && !second) return null;

  await doLookAt(bot, anvilBlock.position.offset(0.5, 0.5, 0.5));
  if (signal?.aborted) return null;

  type AnvilWindow = OpenContainer & {
    combine(itemOne: typeof first, itemTwo: typeof first, name?: string): Promise<void>;
    rename(item: typeof first, name: string): Promise<void>;
  };
  const openAnvilFn = (bot as unknown as { openAnvil?: (b: Block) => Promise<AnvilWindow> }).openAnvil;
  if (typeof openAnvilFn !== "function") return null;

  const opening = openAnvilFn.call(bot, anvilBlock);
  const anvil = await raceAbort(opening, signal);
  if (!anvil) {
    opening.then((late) => bot.closeWindow(late), () => {});
    return null;
  }

  rememberOpen(bot, anvil);
  try {
    if (second) {
      await anvil.combine(first, second, options.rename);
    } else if (options.rename) {
      await anvil.rename(first, options.rename);
    } else {
      return null;
    }
    return { combined: true, first: first.name, second: second?.name ?? null };
  } finally {
    await doClose(bot);
  }
}

/**
 * Doorway primitive for forging/upgrading/trimming gear at a `smithing_table`:
 * places optional template (slot `0`), base gear (slot `1`), and addition ingot/material (slot `2`),
 * then shift-clicks output slot `3` and closes cleanly.
 */
export async function doSmith(
  bot: Bot,
  smithingBlock: Block,
  templateName: string | null,
  baseName: string,
  additionName: string,
  signal?: AbortSignal,
): Promise<{ output: string | null } | null> {
  if (signal?.aborted || smithingBlock.name !== "smithing_table") return null;
  const items = bot.inventory.items();
  const templateItem = templateName ? items.find((i) => i.name === templateName) : null;
  if (templateName && !templateItem) return null;
  const baseItem = items.find((i) => i.name === baseName);
  const additionItem = items.find((i) => i.name === additionName);
  if (!baseItem || !additionItem) return null;

  const win = await openWorkstationWindow(bot, smithingBlock, signal);
  if (!win) return null;

  try {
    if (typeof bot.transfer !== "function") return null;
    if (templateItem) {
      await bot.transfer({
        window: win,
        itemType: templateItem.type,
        metadata: null,
        count: 1,
        sourceStart: win.inventoryStart,
        sourceEnd: win.inventoryEnd,
        destStart: 0,
        destEnd: 1,
      });
    }
    await bot.transfer({
      window: win,
      itemType: baseItem.type,
      metadata: null,
      count: 1,
      sourceStart: win.inventoryStart,
      sourceEnd: win.inventoryEnd,
      destStart: 1,
      destEnd: 2,
    });
    await bot.transfer({
      window: win,
      itemType: additionItem.type,
      metadata: null,
      count: 1,
      sourceStart: win.inventoryStart,
      sourceEnd: win.inventoryEnd,
      destStart: 2,
      destEnd: 3,
    });
    if (signal?.aborted) return null;
    const outSlot = (win as unknown as { slots?: ({ name: string } | null)[] }).slots?.[3] ?? null;
    await bot.clickWindow(3, 0, 1);
    return { output: outSlot?.name ?? null };
  } finally {
    await doClose(bot);
  }
}
