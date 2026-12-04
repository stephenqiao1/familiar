import type { Skill } from "@familiar/contracts";
import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";
import { sleepFor } from "../abort.js";
import { posId } from "../encode/scan-blocks.js";
import { isHearth, isTreeLog } from "../encode/scan-useful-blocks.js";
import type { Block } from "../mc-types.js";
import { doClose } from "../primitives/close.js";
import { doEquip } from "../primitives/equip.js";
import { doOpenFurnace, doPutFurnaceFuel, doPutFurnaceInput, doTakeFurnaceOutput } from "../primitives/furnace.js";
import { doUseOnBlock } from "../primitives/use-on.js";
import { watched } from "../primitives/watch.js";
import type { MinecraftCtx } from "../skill-context.js";
import { parseTarget } from "../target.js";
import { isPerceivedBlockPos, parseItemNameTarget, scanMatchingBlocks } from "./survival-helpers.js";

type InventoryItem = ReturnType<Bot["inventory"]["items"]>[number];

const SMELT_RADIUS = 16;
const WALK_RANGE = 3;
const POLL_MS = 500;
const MS_PER_ITEM = 14_000;

const ORE_INPUTS = ["raw_iron", "raw_copper", "raw_gold", "iron_ore", "copper_ore", "gold_ore"] as const;
const FOOD_INPUTS = ["beef", "porkchop", "mutton", "chicken", "salmon", "cod", "potato"] as const;
const ALL_INPUTS = [...ORE_INPUTS, ...FOOD_INPUTS] as const;

const ORE_SET = new Set<string>(ORE_INPUTS);
const FOOD_SET = new Set<string>(FOOD_INPUTS);
const FURNACE_KINDS = new Set(["furnace", "smoker", "blast_furnace"]);

interface SmeltChoice {
  kind: "furnace" | "campfire";
  block: Block;
  input: InventoryItem;
  fuel?: InventoryItem;
}

function acceptsInput(stationName: string, itemName: string): boolean {
  if (stationName === "furnace") return ORE_SET.has(itemName) || FOOD_SET.has(itemName);
  if (stationName === "blast_furnace") return ORE_SET.has(itemName);
  if (stationName === "smoker") return FOOD_SET.has(itemName);
  if (isHearth(stationName)) return FOOD_SET.has(itemName);
  return false;
}

function bestInputForStation(bot: Bot, stationName: string, filterItem?: string): InventoryItem | null {
  const items = bot.inventory.items();
  for (const name of ALL_INPUTS) {
    if (filterItem && name !== filterItem) continue;
    if (!acceptsInput(stationName, name)) continue;
    const found = items.find((i) => i.name === name && i.count > 0);
    if (found) return found;
  }
  return null;
}

/** Fuel priority: coal -> charcoal -> planks -> stick -> logs. Returns a stack with enough units to smelt >= 1 item. */
function bestFuel(bot: Bot): { item: InventoryItem; itemsPerUnit: number } | null {
  const items = bot.inventory.items();
  const coal = items.find((i) => i.name === "coal" && i.count >= 1);
  if (coal) return { item: coal, itemsPerUnit: 8 };
  const charcoal = items.find((i) => i.name === "charcoal" && i.count >= 1);
  if (charcoal) return { item: charcoal, itemsPerUnit: 8 };
  const planks = items.find((i) => i.name.endsWith("_planks") && i.count >= 1);
  if (planks) return { item: planks, itemsPerUnit: 1 };
  const sticks = items.find((i) => i.name === "stick" && i.count >= 2);
  if (sticks) return { item: sticks, itemsPerUnit: 0.5 };
  const logs = items.find((i) => isTreeLog(i.name) && i.count >= 1);
  if (logs) return { item: logs, itemsPerUnit: 1 };
  return null;
}

function choiceForBlock(bot: Bot, block: Block | null, filterItem?: string): SmeltChoice | null {
  if (!block || !isPerceivedBlockPos(bot, block.position)) return null;
  if (FURNACE_KINDS.has(block.name)) {
    const input = bestInputForStation(bot, block.name, filterItem);
    const fuel = bestFuel(bot);
    if (!input || !fuel) return null;
    return { kind: "furnace", block, input, fuel: fuel.item };
  }
  if (isHearth(block.name) && block.getProperties?.()?.lit !== false) {
    const input = bestInputForStation(bot, block.name, filterItem);
    if (!input) return null;
    return { kind: "campfire", block, input };
  }
  return null;
}

function chooseAutoSmelt(bot: Bot, filterItem?: string): SmeltChoice | null {
  const furnaces = scanMatchingBlocks(bot, (n) => FURNACE_KINDS.has(n), SMELT_RADIUS, 32);
  for (const pos of furnaces) {
    const choice = choiceForBlock(bot, bot.blockAt(pos), filterItem);
    if (choice) return choice;
  }
  const campfires = scanMatchingBlocks(bot, isHearth, SMELT_RADIUS, 32);
  for (const pos of campfires) {
    const choice = choiceForBlock(bot, bot.blockAt(pos), filterItem);
    if (choice) return choice;
  }
  return null;
}

function chooseSmelt(ctx: MinecraftCtx, target: string | undefined): SmeltChoice | null {
  const { bot } = ctx;
  if (target === undefined) return chooseAutoSmelt(bot);

  const itemName = parseItemNameTarget(target);
  if (itemName) {
    if (FURNACE_KINDS.has(itemName) || isHearth(itemName)) {
      const hits = scanMatchingBlocks(bot, (n) => n === itemName, SMELT_RADIUS, 32);
      for (const pos of hits) {
        const c = choiceForBlock(bot, bot.blockAt(pos));
        if (c) return c;
      }
      return null;
    }
    return chooseAutoSmelt(bot, itemName);
  }

  const parsed = parseTarget(target);
  if (parsed?.kind === "pos") {
    const pos = new Vec3(parsed.x, parsed.y, parsed.z).floored();
    if (pos.distanceTo(bot.entity.position) > SMELT_RADIUS) return null;
    return choiceForBlock(bot, bot.blockAt(pos));
  }
  if (parsed?.kind === "nearest") {
    const hits = scanMatchingBlocks(bot, (n) => n === parsed.name, SMELT_RADIUS, 32);
    for (const pos of hits) {
      const c = choiceForBlock(bot, bot.blockAt(pos));
      if (c) return c;
    }
  }
  return null;
}

function fuelNeededFor(fuelName: string, batchCount: number, available: number): number {
  if (fuelName === "coal" || fuelName === "charcoal") {
    return Math.min(available, Math.max(1, Math.ceil(batchCount / 8)));
  }
  if (fuelName === "stick") {
    return Math.min(available, batchCount * 2);
  }
  return Math.min(available, batchCount);
}

/** Smelts raw ore or cooks raw food in a nearby furnace/smoker/blast_furnace, or cooks raw meat on a lit campfire. */
export const smelt: Skill<MinecraftCtx> = {
  name: "smelt",
  description: "Smelt raw ore or cook raw food in a nearby furnace/smoker, or cook raw meat on a lit campfire.",
  parts: ["legs", "hands", "head"],
  demanding: true,

  canRun(ctx, target) {
    return chooseSmelt(ctx, target) !== null;
  },

  async run(ctx, target, signal) {
    const { bot } = ctx;
    const chosen = chooseSmelt(ctx, target);
    if (!chosen) return { status: "failed", reason: "no reachable furnace/campfire with matching input and fuel" };

    const stationPos = chosen.block.position.clone();
    if (bot.entity.position.distanceTo(stationPos.offset(0.5, 0.5, 0.5)) > WALK_RANGE + 0.5) {
      const walk = await ctx.locomotion.goTo(stationPos, { range: WALK_RANGE }, signal);
      if (walk.status !== "done") return walk;
    }
    if (signal.aborted) return { status: "interrupted" };

    const live = bot.blockAt(stationPos);
    if (!live) return { status: "failed", reason: `nothing at ${posId(stationPos)}` };

    if (chosen.kind === "campfire") {
      if (!isHearth(live.name) || live.getProperties?.()?.lit === false) {
        return { status: "failed", reason: "campfire is not lit" };
      }
      const meatName = chosen.input.name;
      let placed = 0;
      for (let i = 0; i < 2; i++) {
        if (signal.aborted) return { status: "interrupted" };
        const stack = bot.inventory.items().find((it) => it.name === meatName && it.count > 0);
        if (!stack) break;
        if (bot.heldItem?.name !== stack.name) {
          await watched(bot, "equip", {}, () => doEquip(bot, stack), signal);
        }
        await watched(bot, "use_on", { block: stationPos }, () => doUseOnBlock(bot, live), signal);
        placed++;
      }
      return placed > 0
        ? { status: "done", aimedAt: posId(stationPos), changes: { cooking: meatName, count: placed } }
        : { status: "failed", reason: "no raw food left to cook" };
    }

    // Furnace / smoker / blast_furnace flow.
    const furnace = await watched(bot, "open", { block: stationPos }, () => doOpenFurnace(bot, live, signal), signal);
    if (!furnace) return { status: "interrupted" };

    try {
      let smelted = await doTakeFurnaceOutput(furnace);

      const inputStack = bot.inventory.items().find((i) => i.name === chosen.input.name && i.count > 0);
      const fuelInfo = bestFuel(bot);
      if (inputStack && (fuelInfo || furnace.fuelItem() || furnace.fuel > 0)) {
        const maxByFuel = fuelInfo
          ? Math.max(1, Math.floor(fuelInfo.item.count * fuelInfo.itemsPerUnit))
          : 4;
        const batchCount = Math.min(4, inputStack.count, maxByFuel);

        if (!furnace.fuelItem() && !(furnace.fuel > 0) && fuelInfo) {
          const fuelCount = fuelNeededFor(fuelInfo.item.name, batchCount, fuelInfo.item.count);
          if (fuelCount > 0) await doPutFurnaceFuel(furnace, fuelInfo.item.type, fuelCount);
        }

        const existingIn = furnace.inputItem();
        if (!existingIn || existingIn.type === inputStack.type) {
          await doPutFurnaceInput(furnace, inputStack.type, batchCount);
        }

        const maxWaitMs = MS_PER_ITEM * Math.max(1, batchCount);
        let elapsed = 0;
        while (furnace.inputItem() !== null && elapsed < maxWaitMs) {
          if (elapsed >= MS_PER_ITEM && !furnace.outputItem() && furnace.fuel === 0 && !furnace.fuelItem()) break;
          await sleepFor(POLL_MS, signal);
          elapsed += POLL_MS;
        }
        const freshOut = await doTakeFurnaceOutput(furnace);
        if (freshOut) smelted = freshOut;
      }

      return smelted
        ? { status: "done", aimedAt: posId(stationPos), changes: { smelted } }
        : { status: "failed", reason: "nothing finished smelting in time" };
    } catch (error) {
      if (signal.aborted) return { status: "interrupted" };
      return { status: "failed", reason: error instanceof Error ? error.message : String(error) };
    } finally {
      await watched(bot, "close", {}, () => doClose(bot)).catch(() => {});
    }
  },
};
