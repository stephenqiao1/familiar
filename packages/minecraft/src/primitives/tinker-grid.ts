import { checkSpend } from "../reserve.js";
import { ingredientsOfGrid } from "../recipe-book.js";
// Doorway helpers for physically placing items into the 2x2 inventory grid or an open 3x3
// crafting_table window, syncing with the 1.21+ server to inspect output slot 0, and either
// claiming a genuine discovery or returning all items to inventory with zero material loss.

import type { Bot } from "mineflayer";
import type { Block } from "../mc-types.js";
import { rememberOpen, type OpenContainer } from "./windows.js";

type AnyWindow = NonNullable<Bot["currentWindow"]>;

export interface GridProbeOutcome {
  /** Output item name seen in slot 0, or null if the layout produced nothing. */
  output: string | null;
  /** Output stack count seen in slot 0 (0 when `output` is null). */
  makes: number;
  /** Whether slot 0 was claimed into the bot's inventory. */
  claimed: boolean;
}

async function syncWin(bot: Bot, win: AnyWindow): Promise<void> {
  await (bot as unknown as { _syncWindow?: (w: unknown) => Promise<void> })._syncWindow?.(win);
}

/** Syncs `bot.inventory` (window 0) ONLY when no external container window is currently open. */
export async function syncPlayerInventory(bot: Bot): Promise<void> {
  if (bot.currentWindow) return;
  await syncWin(bot, bot.inventory as unknown as AnyWindow);
}

/** Counts player-inventory items directly from an open container window's `inventoryStart..inventoryEnd` slots. */
export function countWindowInventory(bot: Bot, win: AnyWindow | null): Record<string, number> {
  if (!win) {
    const counts: Record<string, number> = {};
    for (const item of bot.inventory.items()) {
      counts[item.name] = (counts[item.name] ?? 0) + item.count;
    }
    return counts;
  }
  const start = win.inventoryStart ?? 10;
  const end = win.inventoryEnd ?? 46;
  const counts: Record<string, number> = {};
  for (let s = start; s < end; s++) {
    const stack = win.slots[s];
    if (stack && stack.count > 0) {
      counts[stack.name] = (counts[stack.name] ?? 0) + stack.count;
    }
  }
  return counts;
}

/** Opens a 3x3 `crafting_table` block window (remembered so `doClose` cleans it up). */
export async function doOpenCraftingTable(bot: Bot, tableBlock: Block, signal?: AbortSignal): Promise<AnyWindow | null> {
  if (signal?.aborted) return null;
  const opening = bot.openBlock(tableBlock);
  let onAbort = () => {};
  const aborted = new Promise<null>((resolve) => {
    onAbort = () => resolve(null);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
  try {
    const win = await Promise.race([opening, aborted]);
    if (win) rememberOpen(bot, win as unknown as OpenContainer);
    else opening.then((late) => bot.closeWindow(late), () => {});
    return win;
  } finally {
    signal?.removeEventListener("abort", onAbort);
  }
}

async function clearCraftingGrid(bot: Bot, win: AnyWindow, gridCells: number): Promise<void> {
  for (let slot = 1; slot <= gridCells; slot++) {
    if (win.slots[slot]) {
      await bot.putAway(slot);
    }
  }
  await syncWin(bot, win);
}

/**
 * Physically places `grid` (length 4 for 2x2 `bot.inventory`, length 9 for an open 3x3 crafting table)
 * into slots `1..N`, syncs with the server to inspect slot `0` without consulting any recipe table,
 * claims slot `0` when `claimIfValid` is true and slot `0` is non-empty, and otherwise puts every item back.
 */
export async function doProbeCraftingGrid(
  bot: Bot,
  size: 2 | 3,
  grid: readonly (string | null)[],
  tableWindow: AnyWindow | null,
  claimIfValid = true,
): Promise<GridProbeOutcome> {
  const costs = claimIfValid ? ingredientsOfGrid(grid) : null;
  if (costs) checkSpend(bot, costs);
  // Support lightweight unit-test fake bots that simulate workbench probing directly.
  const sim = (bot as unknown as { _simulateGridProbe?: (size: 2 | 3, grid: readonly (string | null)[], claim: boolean) => Promise<GridProbeOutcome> })._simulateGridProbe;
  if (typeof sim === "function") {
    return sim(size, grid, claimIfValid);
  }

  const win: AnyWindow = size === 3 ? tableWindow! : (bot.inventory as unknown as AnyWindow);
  if (!win) throw new Error("no crafting window open for 3x3 probe");

  const gridCells = size * size;
  await syncWin(bot, win);
  await clearCraftingGrid(bot, win, gridCells);
  // A pending placement or another inventory update may have consumed the
  // surplus. Check the refreshed slots before moving anything in either grid.
  if (costs) checkSpend(bot, costs, countWindowInventory(bot, tableWindow));

  // Group target cells by item name so each stack is picked up once and right-clicked across its cells.
  const cellsByItem = new Map<string, number[]>();
  for (let idx = 0; idx < gridCells; idx++) {
    const itemName = grid[idx];
    if (!itemName) continue;
    const list = cellsByItem.get(itemName) ?? [];
    list.push(1 + idx);
    cellsByItem.set(itemName, list);
  }

  const invStart = win.inventoryStart ?? (size === 3 ? 10 : 9);
  const invEnd = win.inventoryEnd ?? (size === 3 ? 46 : 45);

  try {
    for (const [itemName, destSlots] of cellsByItem) {
      let remaining = [...destSlots];
      while (remaining.length > 0) {
        let sourceSlot = -1;
        for (let s = invStart; s < invEnd; s++) {
          const stack = win.slots[s];
          if (stack && stack.name === itemName && stack.count > 0) {
            sourceSlot = s;
            break;
          }
        }
        if (sourceSlot < 0) {
          await clearCraftingGrid(bot, win, gridCells);
          return { output: null, makes: 0, claimed: false };
        }

        // Pick up source stack onto cursor
        await bot.clickWindow(sourceSlot, 0, 0);
        const batch = remaining.slice(0, win.selectedItem?.count ?? remaining.length);
        remaining = remaining.slice(batch.length);

        for (const destSlot of batch) {
          await bot.clickWindow(destSlot, 1, 0);
        }
        // Put any leftover cursor items back into `sourceSlot`
        if (win.selectedItem) {
          await bot.clickWindow(sourceSlot, 0, 0);
        }
      }
    }

    // Round-trip window state with the server so `win.slots[0]` holds the real server crafting preview!
    await syncWin(bot, win);
    const preview = win.slots[0] ?? null;

    if (!preview) {
      await clearCraftingGrid(bot, win, gridCells);
      return { output: null, makes: 0, claimed: false };
    }

    const output = preview.name;
    const makes = preview.count;
    if (claimIfValid) {
      await bot.putAway(0);
      await syncWin(bot, win);
      await clearCraftingGrid(bot, win, gridCells);
      return { output, makes, claimed: true };
    }

    await clearCraftingGrid(bot, win, gridCells);
    return { output, makes, claimed: false };
  } catch (error) {
    await clearCraftingGrid(bot, win, gridCells).catch(() => {});
    throw error;
  }
}

/**
 * Executes 1 craft of a previously discovered `grid` (`size` 2 or 3) directly through `doProbeCraftingGrid`
 * so `craft_item` reproduces the bot's own learned configuration without consulting `bot.recipesFor`.
 */
export async function doCraftKnownGrid(
  bot: Bot,
  size: 2 | 3,
  grid: readonly (string | null)[],
  tableBlock: Block | null,
  signal?: AbortSignal,
): Promise<boolean> {
  if (size === 2) {
    const res = await doProbeCraftingGrid(bot, 2, grid, null, true);
    return res.claimed;
  }
  if (!tableBlock) return false;
  const win = await doOpenCraftingTable(bot, tableBlock, signal);
  if (!win) return false;
  try {
    const res = await doProbeCraftingGrid(bot, 3, grid, win, true);
    return res.claimed;
  } finally {
    if (bot.currentWindow) {
      bot.closeWindow(win);
      await syncWin(bot, bot.inventory as unknown as AnyWindow).catch(() => {});
    }
  }
}
