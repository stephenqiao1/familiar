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
} from "../encode/scan-useful-blocks.js";
import { matchesItemFamily, resourceName } from "../resources.js";
import { gatheringWants, standingReserve } from "../reserve.js";
import { atEdge } from "../safety.js";
import { bestRecovery, gatherHarvest, pickupFooting, travelEffort, type Recovery } from "./collect-drops.js";
import { craftItem } from "./craft-item.js";
import { foodValue } from "../foods.js";
import type { Block } from "../mc-types.js";
import { postureCheck } from "../posture/check.js";
import { doBreak } from "../primitives/break-block.js";
import { doEquip } from "../primitives/equip.js";
import { doPlace } from "../primitives/place-block.js";
import { doUseOnBlock } from "../primitives/use-on.js";
import { watched } from "../primitives/watch.js";
import { canSupplyDrop, isOutOfReach, markOutOfReach, matchesBlockFamily, noteWalkTo } from "../resolve-target.js";
import type { MinecraftCtx } from "../skill-context.js";
import { parseTarget } from "../target.js";
import { bestCarriedToolTier, bestToolForBlock, canHarvestBlock, minPickaxeTierByName } from "../tools.js";
import { carriedCount, isPerceivedBlockPos, scanMatchingBlocks } from "./survival-helpers.js";

const HARVEST_RADIUS = 16;
const WALK_RANGE = 3;
const TRUNK_REACH = 4.5;
const DROP_WAIT_MS = 350;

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

function inReach(bot: Bot, block: Block): boolean {
  const eyes = bot.entity.position.offset(0, bot.entity.height ?? 1.62, 0);
  return eyes.distanceTo(block.position.offset(0.5, 0.5, 0.5)) <= TRUNK_REACH &&
    (typeof bot.canDigBlock !== "function" || bot.canDigBlock(block));
}

/** A high block needs direct reach. A walking destination at trunk height alone
 * says nothing about being able to dig it. Use this for every spelling of a target. */
function harvestable(bot: Bot, pos: Vec3): Block | null {
  const feet = bot.entity.position.floored();
  if (pos.equals(feet.offset(0, -1, 0)) || isOutOfReach(bot, pos)) return null;
  const block = bot.blockAt(pos);
  if (!block || !canHarvestBlock(bot, block) || !isRipeIfCrop(block) || !isPerceivedBlockPos(bot, pos)) return null;
  if (pos.y > feet.y + 2 && !inReach(bot, block)) return null;
  return postureCheck(bot, "harvest", { kind: "break", at: pos, planned: true }) ? null : block;
}

function harvestTarget(rawTarget: string) {
  const trimmed = rawTarget.trim();
  const normalized = !trimmed.includes(":") && /^[a-z0-9_]+$/.test(trimmed) && trimmed !== "ahead" && trimmed !== "held" ? `nearest:${trimmed}` : trimmed;
  return parseTarget(normalized);
}

function resolveExplicitHarvestBlock(bot: Bot, rawTarget: string): Block | null {
  const parsed = harvestTarget(rawTarget);
  if (!parsed) return null;

  const me = bot.entity.position;
  if (parsed.kind === "pos") {
    const pos = new Vec3(parsed.x, parsed.y, parsed.z).floored();
    if (pos.distanceTo(me) > HARVEST_RADIUS) return null;
    return harvestable(bot, pos);
  }
  return parsed.kind === "nearest" ? findCandidate(bot, name => matchesBlockFamily(name, parsed.name)) : null;
}

// Only direct sources. A crafting ingredient or an uncertain drop is not a substitute.
const SOURCES = new Map<string, readonly string[]>([
  ["cobblestone", ["stone", "cobblestone"]], ["coal", ["coal_ore", "deepslate_coal_ore"]],
  ["raw_iron", ["iron_ore", "deepslate_iron_ore"]], ["raw_copper", ["copper_ore", "deepslate_copper_ore"]],
  ["raw_gold", ["gold_ore", "deepslate_gold_ore"]], ["diamond", ["diamond_ore", "deepslate_diamond_ore"]],
  ["carrot", ["carrots"]], ["potato", ["potatoes"]], ["beetroot", ["beetroots"]],
  ["sweet_berries", ["sweet_berry_bush"]], ["wheat", ["wheat"]],
]);

function blockMatchesWant(blockName: string, wantedItem: string): boolean {
  wantedItem = resourceName(wantedItem);
  if (blockName === wantedItem) return true;
  if (isTreeLog(wantedItem)) return false;
  if (
    wantedItem === "log" || wantedItem === "planks" ||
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
  // Products can motivate gathering an ingredient, but only a direct source
  // can replace a lost item without another processing step.
  if (wantedItem === "furnace" || wantedItem.startsWith("stone_")) wantedItem = "cobblestone";
  if (wantedItem === "flint") return blockName === "gravel";
  if (wantedItem === "torch") wantedItem = "coal";
  if (["shield", "bucket", "shears"].includes(wantedItem) || wantedItem.startsWith("iron_")) wantedItem = "raw_iron";
  if (wantedItem === "copper_ingot") wantedItem = "raw_copper";
  if (wantedItem === "gold_ingot") wantedItem = "raw_gold";
  if (wantedItem.startsWith("diamond_")) wantedItem = "diamond";
  if (wantedItem === "bread" || wantedItem === "wheat_seeds") wantedItem = "wheat";
  if (wantedItem === "baked_potato") wantedItem = "potato";
  if (wantedItem === "beetroot_seeds") wantedItem = "beetroot";
  return SOURCES.get(wantedItem)?.includes(blockName) ?? false;
}

function findCandidate(bot: Bot, nameMatch: (name: string) => boolean, radius = HARVEST_RADIUS): Block | null {
  const me = bot.entity.position;
  const feetY = Math.floor(me.y);
  const score = (p: Vec3) =>
    p.distanceTo(me) + Math.max(0, p.y - feetY) * 0.75 + Math.max(0, feetY - p.y) * 2.5;
  const positions = scanMatchingBlocks(bot, nameMatch, radius, 96).sort((a, b) => score(a) - score(b));
  let fallback: Block | null = null;
  for (const pos of positions) {
    const block = harvestable(bot, pos);
    if (!block) continue;
    if (isTreeLog(block.name) ? hasOpenHorizontalFace(bot, pos) :
        !(isOre(block.name) || isMineableStone(block.name)) || hasExposedFace(bot, pos)) return block;
    fallback ??= block;
  }
  return fallback;
}

function chooseAutoHarvestBlock(ctx: MinecraftCtx): Block | null {
  const { bot } = ctx;
  const items = bot.inventory.items();

  // 1. Goal wants that are unmet.
  for (const want of gatheringWants(bot, ctx.wants())) {
    if (carriedCount(bot, name => matchesItemFamily(name, want.item)) >= want.count) continue;
    // An unmet product is not itself evidence of missing materials. Consult known recipes
    // on spendable inventory, so a reserved stack cannot masquerade as free ingredients.
    if (ctx.recipes?.has(want.item)) {
      const missing = craftItem.lacks?.(ctx, "item:" + want.item) ?? [];
      const source = missing.length && findCandidate(bot, name => missing.some(m => blockMatchesWant(name, m.item)));
      if (source) return source;
      continue;
    }
    const wantedBlock = findCandidate(bot, (name) => blockMatchesWant(name, want.item));
    if (wantedBlock) return wantedBlock;
  }

  // 2. Ripe crops when low on food (< 8).
  const foodItems = items.filter((i) => foodValue(bot, i.name) !== null).reduce((sum, i) => sum + i.count, 0);
  if (foodItems < 8) {
    const crop = findCandidate(bot, (name) => PRIORITY_CROPS.has(name));
    if (crop) return crop;
  }

  // 3. Iron ore (stone+ pickaxe) or coal ore (wooden+ pickaxe and torches < 16 or coal < 8).
  const pickTier = bestCarriedToolTier(items, "pickaxe");
  const torches = carriedCount(bot, "torch");
  const coal = carriedCount(bot, (n) => n === "coal" || n === "charcoal");
  if (pickTier >= 1) {
    const iron = findCandidate(bot, (name) => name === "iron_ore" || name === "deepslate_iron_ore");
    if (iron) return iron;
  }
  if (pickTier >= 0 && (torches < 16 || coal < 8)) {
    const coalOre = findCandidate(bot, (name) => name === "coal_ore" || name === "deepslate_coal_ore");
    if (coalOre) return coalOre;
  }

  // 4. Tree logs when wood reserve (logs + planks / 4) < 8.
  const logs = carriedCount(bot, isTreeLog);
  const planks = carriedCount(bot, (n) => n.endsWith("_planks"));
  const floor = standingReserve(bot);
  if (floor?.item !== "log" && logs + planks / 4 < 8) {
    const log = findCandidate(bot, isTreeLog);
    if (log) return log;
  }

  // 5. Stone / cobblestone when carrying wooden+ pickaxe and cobblestone < 16 (scan 6m first so nearby outcrop wins).
  const cobble = carriedCount(bot, (n) => n === "cobblestone" || n === "cobbled_deepslate");
  if (pickTier >= 0 && cobble < 16) {
    const isStoneOrCobble = (name: string) => name === "stone" || name === "cobblestone";
    const stone = findCandidate(bot, isStoneOrCobble, 6) ?? findCandidate(bot, isStoneOrCobble, HARVEST_RADIUS);
    if (stone) return stone;
  }

  return null;
}

function missingSpecies(ctx: MinecraftCtx) {
  return ctx.wants().find(w => isTreeLog(w.item) && carriedCount(ctx.bot, w.item) < w.count);
}

function chooseHarvestBlock(ctx: MinecraftCtx, target: string | undefined): Block | null {
  if (target === "nearest:log" && ctx.shortage) {
    const specific = missingSpecies(ctx);
    if (specific) target = "nearest:" + specific.item;
  }
  const block = target === undefined ? chooseAutoHarvestBlock(ctx) : resolveExplicitHarvestBlock(ctx.bot, target);
  return block && ctx.shortage?.(block.name) === 0 ? null : block;
}

function directSources(item: string) {
  return item === "log" || isTreeLog(item) ? [item] : SOURCES.get(item) ?? [];
}

/** Compare against the block the harvest skill would actually select. Prefer
 * recovery on ties and small differences to avoid unnecessary block destruction. */
function replacement(ctx: MinecraftCtx, item: string, pickup: Recovery | null) {
  const { bot } = ctx;
  let best = pickup ? pickup.effort / 1.2 : Infinity;
  if (best <= 3) return;
  const sources = directSources(item);
  let target: string | undefined;
  for (const source of sources) {
    const aim = "nearest:" + source;
    const block = chooseHarvestBlock(ctx, aim);
    if (!block) continue;
    const pos = block.position;
    const tool = bestToolForBlock(bot, block);
    if (tool?.enchants?.some(e => e.name === "silk_touch") && source !== item && !isTreeLog(block.name)) continue;
    const beside = pickupFooting(bot, pos.offset(0.5, 0, 0.5)) ??
      (inReach(bot, block) && !atEdge(bot, bot.entity.position.floored()) ? bot.entity.position : null);
    if (!beside) continue;
    const work = !tool && isTreeLog(block.name) ? 10 : 3;
    const effort = travelEffort(bot, beside) + work + (atEdge(bot, pos) ? 4 : 0);
    if (effort < best) { best = effort; target = aim; }
  }
  return target;
}

/** Local demand policy. Call only where both skills belong to the bot's repertoire. */
export function acquisition(ctx: MinecraftCtx, item: string, missing: number): { skill: "harvest" | "collect_drops" | "look_for"; target: string } | null {
  item = resourceName(item);
  missing = Math.min(missing, ctx.shortage?.(item) ?? missing);
  if (missing <= 0) return null;
  if (item === "log") {
    const exact = missingSpecies(ctx);
    if (exact) {
      item = exact.item;
      missing = Math.min(missing, exact.count - carriedCount(ctx.bot, item));
    }
  }
  const pickup = bestRecovery(ctx, item, missing);
  const target = replacement(ctx, item, pickup);
  if (target) return { skill: "harvest", target };
  if (pickup) return { skill: "collect_drops", target: "item:" + item };
  // Local supply exhausted. Only seek a known direct source we could mine.
  // The ordinary search gate checks sight, route availability and the home leash.
  if (!ctx.whereToLook) return null;
  const tier = bestCarriedToolTier(ctx.bot.inventory.items(), "pickaxe");
  const source = directSources(item).find(name => minPickaxeTierByName(name) <= tier);
  return source ? { skill: "look_for", target: "nearest:" + source } : null;
}

async function dig(ctx: MinecraftCtx, block: Block, signal: AbortSignal) {
  const { bot } = ctx;
  const at = block.position;
  const started = Date.now();
  const duration = bot.digTime(block);
  const finish = ctx.materialLeg?.("dig", at, () => !signal.aborted && Date.now() - started < duration &&
    !!bot.targetDigBlock?.position.equals(at) && bot.blockAt(at)?.name === block.name && ctx.shortage?.(block.name, true) !== 0, posId(at), block.name);
  try {
    return await watched(bot, "break_block", { block: at }, () => doBreak(bot, block, signal), signal);
  } finally {
    finish?.();
  }
}

/** Harvests a perceived tree log, stone, ore, or ripe crop with the proper tool, replants crops, and gathers drops. */
export const harvest: Skill<MinecraftCtx> = {
  name: "harvest",
  strictTarget: true,
  effects: {
    inventory: "both", // Replanting can also spend seeds.
    canSupply: (item, target) => canSupplyDrop(target ? harvestTarget(target) : null, item),
  },
  seeks: true,
  description: "Harvest a nearby tree log, stone, ore, or ripe crop with the right tool and pick up its drops (pos:x,y,z, nearest:<block>, or auto-pick what is needed).",
  parts: ["legs", "hands", "head"],
  demanding: true,

  work(ctx, target) {
    const block = chooseHarvestBlock(ctx, target);
    if (!block) return null;
    const { position, name } = block;
    return { subject: posId(position), effect: "harvest", item: name, ready: inReach(ctx.bot, block),
      distance: () => ctx.bot.entity.position.distanceTo(position),
      valid: () => ctx.bot.blockAt(position)?.name === name && ctx.shortage?.(name, true) !== 0 };
  },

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
    if (!inReach(bot, chosen)) {
      const walkDest = new Vec3(targetPos.x, Math.min(targetPos.y, Math.floor(bot.entity.position.y) + 1), targetPos.z);
      const began = Date.now();
      const lost = new AbortController();
      const changed = (_before: Block | null, after: Block) => {
        if (after.position.equals(targetPos) && after.name !== blockName) lost.abort();
      };
      bot.on("blockUpdate", changed);
      const finish = ctx.materialLeg?.("approach", walkDest, () => !signal.aborted && !lost.signal.aborted &&
        bot.blockAt(targetPos)?.name === blockName && ctx.shortage?.(blockName, true) !== 0, posId(targetPos), blockName);
      try {
        const walk = await ctx.locomotion.goTo(walkDest, { range: WALK_RANGE }, AbortSignal.any([signal, lost.signal]));
        if (signal.aborted) return { status: "interrupted" };
        if (lost.signal.aborted) return { status: "failed", reason: `target changed at ${posId(targetPos)}` };
        noteWalkTo(bot, targetPos, walk.status, began);
        if (walk.status !== "done") return walk;
      } finally {
        finish?.();
        bot.off("blockUpdate", changed);
      }
    }
    if (signal.aborted) return { status: "interrupted" };

    // Beside a cliff, get within pickup distance before loose logs can fall away.
    // Only try a short walk from digging range. Never dig a path through the trunk.
    if (isTreeLog(blockName) && atEdge(bot, targetPos)) {
      const beside = pickupFooting(bot, targetPos.offset(0.5, 0, 0.5));
      if (beside && !beside.floored().equals(bot.entity.position.floored()) && beside.distanceTo(bot.entity.position) <= TRUNK_REACH) {
        await ctx.locomotion.goTo(beside, { range: 0, walkOnly: true }, AbortSignal.any([signal, AbortSignal.timeout(1_500)])).catch(() => {});
        if (signal.aborted) return { status: "interrupted" };
      }
    }
    const live = bot.blockAt(targetPos);
    if (!live || live.name !== blockName || !canHarvestBlock(bot, live)) {
      return { status: "failed", reason: `block at ${posId(targetPos)} is no longer harvestable` };
    }

    // A promise may have expired, or another action may have supplied the item on the way.
    const needed = ctx.shortage?.(blockName, true);
    if (needed === 0) return { status: "interrupted", reason: "material demand ended" };
    // A path ending near the block does not guarantee that the arm can reach it.
    if (!inReach(bot, live) || !isPerceivedBlockPos(bot, targetPos) ||
        targetPos.equals(bot.entity.position.floored().offset(0, -1, 0))) {
      markOutOfReach(bot, targetPos);
      return { status: "failed", reason: "no safe reach from this approach" };
    }
    const before = carriedCount(bot, blockName);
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

        const progress = await dig(ctx, live, signal);
        if (progress === 1) ctx.depleted?.(blockName, targetPos);
        if (progress < 1 || signal.aborted) return { status: "interrupted" };
        ctx.progress?.(posId(targetPos));
        broken = 1;

        // Tree trunk follow-through: break up to 3 vertically stacked logs directly above within reach.
        if (isTreeLog(blockName)) {
          for (let dy = 1; dy <= 3 && broken < (needed ?? Infinity); dy++) {
            if (signal.aborted) break;
            const abovePos = targetPos.offset(0, dy, 0);
            const above = bot.blockAt(abovePos);
            if (!above || above.name !== blockName || !canHarvestBlock(bot, above) || ctx.shortage?.(above.name, true) === 0) break;
            if (!inReach(bot, above)) break;
            if (postureCheck(bot, "harvest", { kind: "break", at: abovePos })) break;

            try {
              const nextTool = bestToolForBlock(bot, above);
              if (nextTool && bot.heldItem?.name !== nextTool.name) {
                await watched(bot, "equip", {}, () => doEquip(bot, nextTool), signal);
              }
              const nextProgress = await dig(ctx, above, signal);
              if (nextProgress === 1) ctx.depleted?.(above.name, abovePos);
              if (nextProgress < 1 || signal.aborted) break;
              ctx.progress?.(posId(abovePos));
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

    // Let the items spawn and settle. Never walk blindly to the trunk at our own elevation.
    const logs = isTreeLog(blockName);
    const gained = () => Math.max(0, carriedCount(bot, blockName) - before);
    const remaining = () => logs ? broken - gained() : Infinity;
    const enough = () => remaining() <= 0;
    if (!signal.aborted && !enough()) {
      await sleepFor(DROP_WAIT_MS, signal).catch(() => {});
      // A drop can still be falling when the first pickup scan runs. Stop as soon
      // as inventory or a reachable landing gives us evidence, even on a tall cut.
      for (let i = 0; logs && i < 7 && !signal.aborted && !enough(); i++) {
        if (bestRecovery(ctx, blockName, remaining(), targetPos)) break;
        await sleepFor(100, signal).catch(() => {});
      }
      await gatherHarvest(ctx, targetPos.offset(0.5, 0.5, 0.5), signal, logs ? blockName : undefined, remaining,
        pickup => logs && needed !== undefined && !!replacement(ctx, blockName, pickup));
    }
    // The inventory packet can arrive before the pickup walker unwinds.
    // Switching tasks then cannot undo a confirmed break and full receipt.
    if (signal.aborted && !enough()) return { status: "interrupted" };
    const changes = { harvested: blockName, count: broken, ...(logs && { collected: gained() }) };
    if (needed !== undefined && logs && !enough()) {
      return { status: "interrupted", reason: "harvested logs missing from inventory", aimedAt: posId(targetPos), changes };
    }
    return { status: "done", aimedAt: posId(targetPos), changes };
  },
};
