import type { Skill } from "@familiar/contracts";
import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";
import { sleepFor } from "../abort.js";
import { posId } from "../encode/scan-blocks.js";
import {
  hasExposedFace,
  hasOpenHorizontalFace,
  isMineableStone,
  isOre,
  isRipe,
  isRipeCrop,
  isTreeLog,
  RIPE_AGE,
} from "../encode/scan-useful-blocks.js";
import { foodValue } from "../foods.js";
import type { Block } from "../mc-types.js";
import { postureCheck } from "../posture/check.js";
import { doBreak } from "../primitives/break-block.js";
import { doEquip } from "../primitives/equip.js";
import { doPlace } from "../primitives/place-block.js";
import { doUseOnBlock } from "../primitives/use-on.js";
import { watched } from "../primitives/watch.js";
import { isOutOfReach, markOutOfReach, matchesBlockFamily, noteWalkTo } from "../resolve-target.js";
import type { MinecraftCtx } from "../skill-context.js";
import { parseTarget } from "../target.js";
import { bestCarriedToolTier, bestToolForBlock, canHarvestBlock } from "../tools.js";
import { carriedCount, hasEmptySlot, isPerceivedBlockPos, scanMatchingBlocks, visibleDropsNear } from "./survival-helpers.js";

const HARVEST_RADIUS = 16;
const WALK_RANGE = 3;
const TRUNK_REACH = 4.5;
const DROP_WAIT_MS = 350;
const DROP_PICKUP_RADIUS = 5.5;
const DROP_PICKUP_MS = 2_000;

const REPLANT_SEED: Record<string, string> = {
  wheat: "wheat_seeds",
  carrots: "carrot",
  potatoes: "potato",
  beetroots: "beetroot_seeds",
};

const PRIORITY_CROPS = new Set(["wheat", "carrots", "potatoes", "sweet_berry_bush", "beetroots"]);

function isRipeIfCrop(block: Block): boolean {
  if (!isRipeCrop(block.name)) return true;
  if (typeof block.getProperties !== "function") return true;
  return isRipe(block.name, block.getProperties());
}

function isValidExplicitHarvestBlock(bot: Bot, block: Block | null | undefined): block is Block {
  if (!block || !canHarvestBlock(bot, block)) return false;
  if (!isRipeIfCrop(block)) return false;
  return isPerceivedBlockPos(bot, block.position);
}

function resolveExplicitHarvestBlock(bot: Bot, rawTarget: string): Block | null {
  const trimmed = rawTarget.trim();
  const normalized = !trimmed.includes(":") && /^[a-z0-9_]+$/.test(trimmed) && trimmed !== "ahead" && trimmed !== "held" ? `nearest:${trimmed}` : trimmed;
  const parsed = parseTarget(normalized);
  if (!parsed) return null;

  const me = bot.entity.position;
  if (parsed.kind === "pos") {
    const pos = new Vec3(parsed.x, parsed.y, parsed.z).floored();
    if (pos.distanceTo(me) > HARVEST_RADIUS) return null;
    const block = bot.blockAt(pos);
    return isValidExplicitHarvestBlock(bot, block) ? block : null;
  }

  if (parsed.kind === "nearest") {
    const feetY = Math.floor(me.y);
    const feetBelow = me.floored().offset(0, -1, 0);
    const score = (p: Vec3) =>
      p.distanceTo(me) + Math.max(0, p.y - feetY) * 0.75 + (p.y < feetY ? (feetY - p.y) * 2.5 : 0);
    // (What the body could not get to a little while ago is not the nearest to work on: resolve-target.ts.)
    const positions = scanMatchingBlocks(bot, (name) => matchesBlockFamily(name, parsed.name), HARVEST_RADIUS, 96).filter((p) => !isOutOfReach(bot, p)).sort(
      (a, b) => score(a) - score(b),
    );
    // Prefer open horizontal trunks for logs (within reach height) and bench-level exposed faces for stone/ores (never directly underfoot).
    const preferred = positions.find((pos) => {
      if (pos.equals(feetBelow)) return false;
      const block = bot.blockAt(pos);
      if (!isValidExplicitHarvestBlock(bot, block)) return false;
      if (isTreeLog(block.name) && (pos.y > feetY + 2 || !hasOpenHorizontalFace(bot, pos))) return false;
      if ((isOre(block.name) || isMineableStone(block.name)) && !hasExposedFace(bot, pos)) return false;
      return true;
    });
    if (preferred) return bot.blockAt(preferred);

    const any = positions.find((pos) => {
      if (pos.equals(feetBelow)) return false;
      const block = bot.blockAt(pos);
      if (!isValidExplicitHarvestBlock(bot, block)) return false;
      if (isTreeLog(block.name) && pos.y > feetY + 2) return false;
      return true;
    });
    return any ? bot.blockAt(any) : null;
  }

  return null;
}

function blockMatchesWant(blockName: string, wantedItem: string): boolean {
  if (blockName === wantedItem) return true;
  if (
    isTreeLog(wantedItem) ||
    wantedItem.endsWith("_planks") ||
    wantedItem === "stick" ||
    wantedItem === "crafting_table" ||
    wantedItem === "chest" ||
    wantedItem === "campfire" ||
    wantedItem === "charcoal" ||
    wantedItem.startsWith("wooden_")
  ) {
    return isTreeLog(blockName);
  }
  if (wantedItem === "cobblestone" || wantedItem === "furnace" || wantedItem.startsWith("stone_")) {
    return blockName === "stone" || blockName === "cobblestone";
  }
  if (wantedItem === "flint" || wantedItem === "gravel") {
    return blockName === "gravel";
  }
  if (wantedItem === "coal" || wantedItem === "torch") {
    return blockName === "coal_ore" || blockName === "deepslate_coal_ore";
  }
  if (
    wantedItem === "raw_iron" ||
    wantedItem === "iron_ingot" ||
    wantedItem === "shield" ||
    wantedItem === "bucket" ||
    wantedItem === "shears" ||
    wantedItem.startsWith("iron_")
  ) {
    return blockName === "iron_ore" || blockName === "deepslate_iron_ore";
  }
  if (wantedItem === "raw_copper" || wantedItem === "copper_ingot") {
    return blockName === "copper_ore" || blockName === "deepslate_copper_ore";
  }
  if (wantedItem === "raw_gold" || wantedItem === "gold_ingot") {
    return blockName === "gold_ore" || blockName === "deepslate_gold_ore";
  }
  if (wantedItem === "diamond" || wantedItem.startsWith("diamond_")) {
    return blockName === "diamond_ore" || blockName === "deepslate_diamond_ore";
  }
  if (wantedItem === "wheat" || wantedItem === "bread" || wantedItem === "wheat_seeds") return blockName === "wheat";
  if (wantedItem === "carrot") return blockName === "carrots";
  if (wantedItem === "potato" || wantedItem === "baked_potato") return blockName === "potatoes";
  if (wantedItem === "beetroot" || wantedItem === "beetroot_seeds") return blockName === "beetroots";
  if (wantedItem === "sweet_berries") return blockName === "sweet_berry_bush";
  return false;
}

function findAutoCandidate(bot: Bot, nameMatch: (name: string) => boolean, radius = HARVEST_RADIUS): Block | null {
  const me = bot.entity.position;
  const feetY = Math.floor(me.y);
  const feetBelow = me.floored().offset(0, -1, 0);
  // Strongly prefer bench-level / horizontal faces (`y >= feetY`) over floor blocks below feet to avoid digging vertical pits.
  const score = (p: Vec3) =>
    p.distanceTo(me) + Math.max(0, p.y - feetY) * 0.75 + (p.y < feetY ? (feetY - p.y) * 2.5 : 0);
  const positions = scanMatchingBlocks(bot, nameMatch, radius, 96).filter((p) => !isOutOfReach(bot, p)).sort((a, b) => score(a) - score(b));
  for (const pos of positions) {
    if (pos.equals(feetBelow)) continue;
    const block = bot.blockAt(pos);
    if (!isValidExplicitHarvestBlock(bot, block)) continue;
    if (isTreeLog(block.name) && (pos.y > feetY + 2 || !hasOpenHorizontalFace(bot, pos))) continue;
    if ((isOre(block.name) || isMineableStone(block.name)) && !hasExposedFace(bot, pos)) continue;
    return block;
  }
  return null;
}

function chooseAutoHarvestBlock(ctx: MinecraftCtx): Block | null {
  const { bot } = ctx;
  const items = bot.inventory.items();

  // 1. Goal wants that are unmet.
  for (const want of ctx.wants()) {
    if (carriedCount(bot, want.item) >= want.count) continue;
    const wantedBlock = findAutoCandidate(bot, (name) => blockMatchesWant(name, want.item));
    if (wantedBlock) return wantedBlock;
  }

  // 2. Ripe crops when low on food (< 8).
  const foodItems = items.filter((i) => foodValue(bot, i.name) !== null).reduce((sum, i) => sum + i.count, 0);
  if (foodItems < 8) {
    const crop = findAutoCandidate(bot, (name) => PRIORITY_CROPS.has(name));
    if (crop) return crop;
  }

  // 3. Iron ore (stone+ pickaxe) or coal ore (wooden+ pickaxe and torches < 16 or coal < 8).
  const pickTier = bestCarriedToolTier(items, "pickaxe");
  const torches = carriedCount(bot, "torch");
  const coal = carriedCount(bot, (n) => n === "coal" || n === "charcoal");
  if (pickTier >= 1) {
    const iron = findAutoCandidate(bot, (name) => name === "iron_ore" || name === "deepslate_iron_ore");
    if (iron) return iron;
  }
  if (pickTier >= 0 && (torches < 16 || coal < 8)) {
    const coalOre = findAutoCandidate(bot, (name) => name === "coal_ore" || name === "deepslate_coal_ore");
    if (coalOre) return coalOre;
  }

  // 4. Tree logs when wood reserve (logs + planks / 4) < 8.
  const logs = carriedCount(bot, isTreeLog);
  const planks = carriedCount(bot, (n) => n.endsWith("_planks"));
  if (logs + planks / 4 < 8) {
    const log = findAutoCandidate(bot, isTreeLog);
    if (log) return log;
  }

  // 5. Stone / cobblestone when carrying wooden+ pickaxe and cobblestone < 16 (scan 6m first so nearby outcrop wins).
  const cobble = carriedCount(bot, (n) => n === "cobblestone" || n === "cobbled_deepslate");
  if (pickTier >= 0 && cobble < 16) {
    const isStoneOrCobble = (name: string) => name === "stone" || name === "cobblestone";
    const stone = findAutoCandidate(bot, isStoneOrCobble, 6) ?? findAutoCandidate(bot, isStoneOrCobble, HARVEST_RADIUS);
    if (stone) return stone;
  }

  return null;
}

function chooseHarvestBlock(ctx: MinecraftCtx, target: string | undefined): Block | null {
  return target === undefined ? chooseAutoHarvestBlock(ctx) : resolveExplicitHarvestBlock(ctx.bot, target);
}

/** Harvests a perceived tree log, stone, ore, or ripe crop with the proper tool, replants crops, and gathers drops. */
export const harvest: Skill<MinecraftCtx> = {
  name: "harvest",
  seeks: true,
  description: "Harvest a nearby tree log, stone, ore, or ripe crop with the right tool and pick up its drops (pos:x,y,z, nearest:<block>, or auto-pick what is needed).",
  parts: ["legs", "hands", "head"],
  demanding: true,

  canRun(ctx, target) {
    return chooseHarvestBlock(ctx, target) !== null;
  },

  // (A reason of its own: going to the creature or looking for one would never make this able to start.)
  whyBlocked(ctx, target) {
    const kind = target?.trim().replace(/^nearest:/, "").toLowerCase();
    return kind && kind in ctx.bot.registry.entitiesByName && !(kind in ctx.bot.registry.blocksByName) ? `harvest works on blocks and crops, and a ${kind} is a creature: hunt it with attack or forage` : null;
  },

  async run(ctx, target, signal) {
    const { bot } = ctx;
    const chosen = chooseHarvestBlock(ctx, target);
    if (!chosen) return { status: "failed", reason: target ? `cannot harvest "${target}"` : "nothing needed to harvest nearby" };

    const targetPos = chosen.position.clone();
    const blockName = chosen.name;
    const eyes0 = bot.entity.position.offset(0, bot.entity.height ?? 1.62, 0);
    const inImmediateReach = eyes0.distanceTo(targetPos.offset(0.5, 0.5, 0.5)) <= 3.8 && (typeof bot.canDigBlock !== "function" || bot.canDigBlock(chosen));

    if (!inImmediateReach) {
      const walkDest = new Vec3(targetPos.x, Math.min(targetPos.y, Math.floor(bot.entity.position.y) + 1), targetPos.z);
      const began = Date.now();
      const walk = await ctx.locomotion.goTo(walkDest, { range: WALK_RANGE }, signal);
      noteWalkTo(bot, targetPos, walk.status, began);
      if (walk.status !== "done") return walk;
    }
    if (signal.aborted) return { status: "interrupted" };

    const live = bot.blockAt(targetPos);
    if (!live || !canHarvestBlock(bot, live)) {
      return { status: "failed", reason: `block at ${posId(targetPos)} is no longer harvestable` };
    }

    let broken = 0;
    try {
      if (live.name === "sweet_berry_bush") {
        await watched(bot, "use_on", { block: targetPos }, () => doUseOnBlock(bot, live), signal);
        broken = 1;
      } else {
        const unsteady = postureCheck(bot, "harvest", { kind: "break", at: targetPos });
        // (Where it stands it is not to be broken: left out of "the nearest" for a while, so another of its kind is worked on.)
        if (unsteady) {
          markOutOfReach(bot, targetPos);
          return { status: "failed", reason: unsteady };
        }

        const tool = bestToolForBlock(bot, live);
        if (tool && bot.heldItem?.name !== tool.name) {
          await watched(bot, "equip", {}, () => doEquip(bot, tool), signal);
        }

        const progress = await watched(bot, "break_block", { block: targetPos }, () => doBreak(bot, live, signal), signal);
        if (progress < 1 || signal.aborted) return { status: "interrupted" };
        broken = 1;

        // Tree trunk follow-through: break up to 3 vertically stacked logs directly above within reach.
        if (isTreeLog(blockName)) {
          for (let dy = 1; dy <= 3; dy++) {
            if (signal.aborted) break;
            const abovePos = targetPos.offset(0, dy, 0);
            const above = bot.blockAt(abovePos);
            if (!above || !isTreeLog(above.name) || !canHarvestBlock(bot, above)) break;
            const eyes = bot.entity.position.offset(0, bot.entity.height ?? 1.62, 0);
            if (eyes.distanceTo(abovePos.offset(0.5, 0.5, 0.5)) > TRUNK_REACH) break;
            if (typeof bot.canDigBlock === "function" && !bot.canDigBlock(above)) break;
            if (postureCheck(bot, "harvest", { kind: "break", at: abovePos })) break;

            try {
              const nextTool = bestToolForBlock(bot, above);
              if (nextTool && bot.heldItem?.name !== nextTool.name) {
                await watched(bot, "equip", {}, () => doEquip(bot, nextTool), signal);
              }
              const nextProgress = await watched(bot, "break_block", { block: abovePos }, () => doBreak(bot, above, signal), signal);
              if (nextProgress < 1) break;
              broken++;
            } catch {
              break;
            }
          }
        }

        // Crop replanting: replant matching seed on farmland below if carried.
        const seedName = REPLANT_SEED[blockName];
        if (seedName && !signal.aborted) {
          const farmland = bot.blockAt(targetPos.offset(0, -1, 0));
          const seed = bot.inventory.items().find((i) => i.name === seedName);
          if (farmland?.name === "farmland" && seed) {
            await watched(bot, "equip", {}, () => doEquip(bot, seed), signal).catch(() => {});
            await watched(bot, "place_block", { block: targetPos }, () => doPlace(bot, farmland, new Vec3(0, 1, 0)), signal).catch(() => {});
          }
        }
      }
    } catch (error) {
      if (signal.aborted) return { status: "interrupted" };
      if (broken === 0) return { status: "failed", reason: error instanceof Error ? error.message : String(error) };
    }

    // Collect all spawned drops near the harvested block (walking over base spot unless it would drop into a below-foot hole).
    if (!signal.aborted && (hasEmptySlot(bot) || bot.inventory.items().some((i) => i.count < 64))) {
      await sleepFor(DROP_WAIT_MS, signal).catch(() => {});
      const feetY = Math.floor(bot.entity.position.y);
      const groundSpot = new Vec3(targetPos.x, feetY, targetPos.z);
      const intoHole = targetPos.y < feetY && bot.blockAt(targetPos)?.boundingBox === "empty" && bot.blockAt(targetPos.offset(0, -1, 0))?.boundingBox === "empty";
      if (!signal.aborted && !intoHole) {
        await ctx.locomotion
          .goTo(groundSpot, { range: 0 }, AbortSignal.any([signal, AbortSignal.timeout(DROP_PICKUP_MS)]))
          .catch(() => {});
      }
      const triedDrops = new Set<number>();
      for (let i = 0; i < 5 && !signal.aborted; i++) {
        const nextDrop = visibleDropsNear(bot, targetPos.offset(0.5, 0.5, 0.5), DROP_PICKUP_RADIUS).find((d) => !triedDrops.has(d.id));
        if (!nextDrop) break;
        triedDrops.add(nextDrop.id);
        await ctx.locomotion
          .goTo(nextDrop.position.clone(), { range: 0 }, AbortSignal.any([signal, AbortSignal.timeout(DROP_PICKUP_MS)]))
          .catch(() => {});
      }
    }

    if (signal.aborted) return { status: "interrupted" };
    return { status: "done", aimedAt: posId(targetPos), changes: { harvested: blockName, count: broken } };
  },
};
