import type { Skill } from "@familiar/contracts";
import type { Bot } from "mineflayer";
import { bedHeadOf } from "../bed-utils.js";
import { blockLightAt, lightAt } from "../encode/bearing.js";
import { posId } from "../encode/scan-blocks.js";
import { isBedBlock, isContainer, isHearth } from "../encode/scan-useful-blocks.js";
import { findPlacementSpot } from "../placement.js";
import { doPlaceNearby } from "../primitives/place-block.js";
import { watched } from "../primitives/watch.js";
import type { MinecraftCtx } from "../skill-context.js";
import { isPerceivedBlockPos, parseItemNameTarget, scanMatchingBlocks } from "./survival-helpers.js";

type InventoryItem = ReturnType<Bot["inventory"]["items"]>[number];

const RAW_FURNACE_NEEDS = new Set([
  "raw_iron",
  "raw_copper",
  "raw_gold",
  "iron_ore",
  "copper_ore",
  "gold_ore",
  "beef",
  "porkchop",
  "mutton",
  "chicken",
  "salmon",
  "cod",
  "potato",
]);

const LIGHT_BLOCKS = new Set(["torch", "wall_torch", "soul_torch", "soul_wall_torch", "lantern", "soul_lantern"]);
const FURNACE_BLOCKS = new Set(["furnace", "smoker", "blast_furnace"]);

function hasPerceivedBlockNear(bot: Bot, test: (name: string) => boolean, radius: number, extra?: (pos: ReturnType<Bot["entity"]["position"]["floored"]>) => boolean): boolean {
  const hits = scanMatchingBlocks(bot, test, radius, 32);
  return hits.some((pos) => isPerceivedBlockPos(bot, pos) && (!extra || extra(pos)));
}

function needsLightHere(bot: Bot): boolean {
  const feet = bot.entity.position.floored();
  const feetBlock = bot.blockAt(feet);
  const skyLight = feetBlock?.skyLight ?? 15;
  const blockLight = blockLightAt(bot, feet);
  const effective = bot.time ? lightAt(bot, bot.entity.position) : Math.max(blockLight, skyLight);
  const isDuskOrNight = bot.time
    ? !bot.time.isDay || (typeof bot.time.timeOfDay === "number" && bot.time.timeOfDay >= 11_800 && bot.time.timeOfDay <= 23_600)
    : false;
  if (effective >= 9 && blockLight >= 9) return false;
  if (!isDuskOrNight && skyLight >= 6) return false;
  if (effective >= 9) return false;
  return !hasPerceivedBlockNear(bot, (n) => LIGHT_BLOCKS.has(n), 5);
}

function findCarriedFixture(bot: Bot, match: (name: string) => boolean): InventoryItem | null {
  return bot.inventory.items().find((i) => match(i.name)) ?? null;
}

const EXPLICIT_FIXTURE_NAMES = new Set([
  "torch",
  "soul_torch",
  "lantern",
  "soul_lantern",
  "campfire",
  "soul_campfire",
  "chest",
  "barrel",
  "furnace",
  "smoker",
  "blast_furnace",
  "crafting_table",
  "lectern",
  "stonecutter",
  "anvil",
  "chipped_anvil",
  "damaged_anvil",
  "smithing_table",
]);

function isSupportedFixtureName(name: string): boolean {
  return name === "bed" || isBedBlock(name) || EXPLICIT_FIXTURE_NAMES.has(name);
}

function chooseExplicitFixture(bot: Bot, name: string): { item: InventoryItem; isBed: boolean } | null {
  if (name === "bed" || isBedBlock(name)) {
    const item = findCarriedFixture(bot, (n) => (name === "bed" ? isBedBlock(n) : n === name));
    return item && findPlacementSpot(bot, true) !== null ? { item, isBed: true } : null;
  }
  if (EXPLICIT_FIXTURE_NAMES.has(name)) {
    const item = findCarriedFixture(bot, (n) => n === name);
    return item && findPlacementSpot(bot, false) !== null ? { item, isBed: false } : null;
  }
  return null;
}

function chooseAutoFixture(ctx: MinecraftCtx): { item: InventoryItem; isBed: boolean } | null {
  const { bot } = ctx;
  const hasFlat1 = findPlacementSpot(bot, false) !== null;
  const hasFlatBed = findPlacementSpot(bot, true) !== null;

  // 1. Campfire when no lit hearth within 12 blocks.
  const campfire = findCarriedFixture(bot, isHearth);
  if (
    campfire &&
    hasFlat1 &&
    !hasPerceivedBlockNear(bot, isHearth, 12, (pos) => bot.blockAt(pos)?.getProperties?.()?.lit !== false)
  ) {
    return { item: campfire, isBed: false };
  }

  // 2. Bed when base has no bed and no bed within 16 blocks.
  const bed = findCarriedFixture(bot, isBedBlock);
  if (bed && hasFlatBed && !ctx.base.bed && !hasPerceivedBlockNear(bot, isBedBlock, 16)) {
    return { item: bed, isBed: true };
  }

  // 3. Chest when base has no chest and no container within 12 blocks.
  const chest = findCarriedFixture(bot, (n) => n === "chest");
  if (chest && hasFlat1 && !ctx.base.chest && !hasPerceivedBlockNear(bot, isContainer, 12)) {
    return { item: chest, isBed: false };
  }

  // 4. Furnace / smoker / blast_furnace when carrying raw ore/meat and none within 12 blocks.
  const furnace = findCarriedFixture(bot, (n) => FURNACE_BLOCKS.has(n));
  if (
    furnace &&
    hasFlat1 &&
    bot.inventory.items().some((i) => RAW_FURNACE_NEEDS.has(i.name)) &&
    !hasPerceivedBlockNear(bot, (n) => n === furnace.name, 12)
  ) {
    return { item: furnace, isBed: false };
  }

  // 4b. Crafting table when carried and none within 12 blocks (unlocks 3x3 tinkering and crafting at camp).
  const table = findCarriedFixture(bot, (n) => n === "crafting_table");
  if (table && hasFlat1 && !hasPerceivedBlockNear(bot, (n) => n === "crafting_table", 12)) {
    return { item: table, isBed: false };
  }

  // 5. Torch / lantern when dark at dusk/night or underground and no torch within 5 blocks.
  const light = findCarriedFixture(bot, (n) => n === "torch" || n === "soul_torch" || n === "lantern" || n === "soul_lantern");
  if (light && hasFlat1 && needsLightHere(bot)) {
    return { item: light, isBed: false };
  }

  return null;
}

function chooseFixture(ctx: MinecraftCtx, target: string | undefined): { item: InventoryItem; isBed: boolean } | null {
  if (target === undefined) return chooseAutoFixture(ctx);
  const name = parseItemNameTarget(target);
  return name ? chooseExplicitFixture(ctx.bot, name) : null;
}

/** Places a carried camp or light block on clear flat ground nearby and adopts camp/bed/chest into `ctx.base`. */
export const placeFixture: Skill<MinecraftCtx> = {
  name: "place_fixture",
  description:
    "Place a carried camp, light, or workstation block (item:torch, item:campfire, item:bed, item:chest, item:furnace, item:crafting_table, item:lectern, item:stonecutter, item:blast_furnace, item:anvil, or auto-pick what is needed here).",
  parts: ["legs", "hands", "head"],
  effects: { inventory: "remove", movesAgent: false, world: true },

  canRun(ctx, target) {
    return chooseFixture(ctx, target) !== null;
  },

  whyBlocked(ctx, target) {
    if (!ctx?.bot || this.canRun(ctx, target)) return null;
    if (target !== undefined) {
      const name = parseItemNameTarget(target);
      if (!name || !isSupportedFixtureName(name)) {
        return `place_fixture only places camp/light/workstation fixtures (use target "item:<fixture_name>"), not "${target}"`;
      }
      const carried = findCarriedFixture(ctx.bot, (n) => (name === "bed" ? isBedBlock(n) : n === name));
      if (!carried) return `not carrying ${name} to place`;
      return `no clear flat ground nearby to place ${name}`;
    }
    return "no carried camp/light/workstation fixture is needed or placeable right here";
  },

  validateStep(_ctx, target, doneWhen) {
    if (target !== undefined) {
      const name = parseItemNameTarget(target);
      if (!name || !isSupportedFixtureName(name)) {
        return `place_fixture target must be a supported fixture like "item:chest", "item:furnace", "item:crafting_table", "item:torch", or "item:lectern" (got "${target}")`;
      }
    }
    if (typeof doneWhen === "string") {
      for (const m of doneWhen.matchAll(/\bnot\s+carrying\s+(?:\d+\s+|any\s+)?([a-z0-9_]+)\b/gi)) {
        const item = m[1]!.toLowerCase();
        if (!isSupportedFixtureName(item)) {
          return `place_fixture cannot place "${item}" — it only places camp/light/workstation fixtures`;
        }
      }
    }
    return null;
  },

  async run(ctx, target, signal) {
    const { bot } = ctx;
    const chosen = chooseFixture(ctx, target);
    if (!chosen) {
      return { status: "failed", reason: target ? `cannot place "${target}" here` : "no fixture needed or no flat ground nearby" };
    }
    if (signal.aborted) return { status: "interrupted" };

    try {
      const placedPos = await watched(bot, "place_block", {}, () => doPlaceNearby(bot, chosen.item, chosen.isBed), signal);
      const name = chosen.item.name;
      const homeAnchor = ctx.base.camp ?? ctx.base.chest ?? ctx.base.bed ?? null;
      const nearHome = !homeAnchor || placedPos.distanceTo(homeAnchor) <= 16;
      if (isBedBlock(name)) {
        const headPos = bedHeadOf(bot, placedPos);
        if (!ctx.base.bed || nearHome) {
          ctx.base.bed ??= headPos;
        }
        ctx.base.camp ??= headPos;
      } else if (isHearth(name)) {
        if (!ctx.base.camp || nearHome) {
          ctx.base.camp = placedPos;
        }
      } else if (name === "chest" || name === "barrel") {
        // Record every placed container in chest memory; only adopt as primary home chest when none exists yet!
        if (typeof ctx.chests?.remember === "function") {
          ctx.chests.remember(posId(placedPos), {}, Date.now());
        }
        if (!ctx.base.chest) {
          ctx.base.chest = placedPos;
        }
        ctx.base.camp ??= placedPos;
      } else if (
        FURNACE_BLOCKS.has(name) ||
        name === "crafting_table" ||
        name === "lectern" ||
        name === "stonecutter" ||
        name === "anvil" ||
        name === "chipped_anvil" ||
        name === "damaged_anvil" ||
        name === "smithing_table"
      ) {
        ctx.base.camp ??= placedPos;
      }
      return { status: "done", aimedAt: posId(placedPos), changes: { placed: name } };
    } catch (error) {
      if (signal.aborted) return { status: "interrupted" };
      return { status: "failed", reason: error instanceof Error ? error.message : String(error) };
    }
  },
};
