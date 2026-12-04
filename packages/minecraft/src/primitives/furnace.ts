import type { Bot } from "mineflayer";
import type { Block } from "../mc-types.js";
import { rememberOpen, type OpenContainer } from "./windows.js";

/** An open furnace, smoker, or blast furnace window returned by `bot.openFurnace`. */
export type OpenFurnace = Awaited<ReturnType<Bot["openFurnace"]>>;

/**
 * Opens a furnace/smoker/blast_furnace block and returns it, left open. Close it with `doClose`.
 * Returns null if stopped first so a stuck server response never blocks reflexes.
 */
export async function doOpenFurnace(bot: Bot, block: Block, signal?: AbortSignal): Promise<OpenFurnace | null> {
  if (signal?.aborted) return null;
  const opening = bot.openFurnace(block);
  let stop = () => {};
  const stopped = new Promise<null>((resolve) => {
    stop = () => resolve(null);
    signal?.addEventListener("abort", stop, { once: true });
  });
  try {
    const furnace = await Promise.race([opening, stopped]);
    if (furnace) rememberOpen(bot, furnace as unknown as OpenContainer);
    else opening.then((late) => bot.closeWindow(late), () => {});
    return furnace;
  } finally {
    signal?.removeEventListener("abort", stop);
  }
}

/** Places `count` of `itemType` into the open furnace's input slot. */
export async function doPutFurnaceInput(furnace: OpenFurnace, itemType: number, count: number): Promise<void> {
  await furnace.putInput(itemType, null, count);
}

/** Places `count` of `itemType` into the open furnace's fuel slot. */
export async function doPutFurnaceFuel(furnace: OpenFurnace, itemType: number, count: number): Promise<void> {
  await furnace.putFuel(itemType, null, count);
}

/** Takes all smelted output from the open furnace, returning its item name (or null if empty). */
export async function doTakeFurnaceOutput(furnace: OpenFurnace): Promise<string | null> {
  const out = furnace.outputItem();
  if (!out) return null;
  await furnace.takeOutput();
  return out.name;
}
