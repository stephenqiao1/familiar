// Passive Delayed-Return Snares (`set_trap`) & Active Riverine/Marine Line Fishing (`fish`).
// Notice: `set_trap` contains NO hardcoded trap-block list — it queries the agent's own learned/innate
// hazard memory (`isDangerousBlock(placedBlockName, bot) || ctx.pain.knows(placedBlockName)`) to weaponize
// whatever contact-hurt block the agent has personally or vicariously learned hurts!

import type { Skill } from "@familiar/contracts";
import {
  bestToolForBlock,
  carriedCount,
  collectDrops,
  doBreak,
  doCastFishingLine,
  doEquip,
  doPlace,
  doUseOnBlock,
  foodValue,
  hasEmptySlot,
  isContainer,
  isDangerousBlock,
  isHearth,
  isPerceivedBlockPos,
  isWorkstation,
  posId,
  scanBlocks,
  scanMatchingBlocks,
  sleepFor,
  watched,
  type MinecraftCtx,
} from "@familiar/minecraft";
import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";

type InventoryItem = ReturnType<Bot["inventory"]["items"]>[number];

const DIGGABLE_TRAP_SOIL = new Set(["grass_block", "dirt", "coarse_dirt", "podzol", "rooted_dirt", "mud", "mycelium", "sand", "red_sand"]);
const PLANTABLE_ON_DIRT = new Set(["grass_block", "dirt", "coarse_dirt", "podzol", "farmland", "mud", "moss_block"]);

/** Maps an inventory item to the block it places in the world (e.g. `sweet_berries` plants `sweet_berry_bush`). */
function placedBlockNameOf(bot: Bot, itemName: string): string | null {
  if (itemName === "sweet_berries") return "sweet_berry_bush";
  if (bot.registry?.blocksByName?.[itemName]) return itemName;
  return null;
}

interface HazardTrapItem {
  item: InventoryItem;
  placedBlock: string;
}

/** Finds a carried item that places a contact hazard the bot's own pain/amygdala memory knows hurts! */
export function findKnownHurtTrapItem(ctx: MinecraftCtx): HazardTrapItem | null {
  const { bot, pain } = ctx;
  for (const item of bot.inventory.items()) {
    if (item.count <= 0) continue;
    const placedBlock = placedBlockNameOf(bot, item.name);
    if (!placedBlock || placedBlock === "lava" || placedBlock === "fire" || placedBlock === "soul_fire") continue;
    if (isDangerousBlock(placedBlock, bot) || pain.knows(placedBlock)) {
      return { item, placedBlock };
    }
  }
  return null;
}

function chooseTrapSite(ctx: MinecraftCtx, placedBlock: string): { pitTop: Vec3; standRim: Vec3 } | null {
  const { bot, sites } = ctx;
  const existing = sites?.list() ?? [];
  if (existing.filter((s) => s.kind === "snare").length >= 3) return null;

  const campCenter = ctx.base.camp ?? ctx.base.chest ?? ctx.base.bed ?? null;
  const feet = bot.entity.position.floored();

  for (let r = 5; r <= 12; r++) {
    for (const [ux, uz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
      const candSurface = feet.offset(ux * r, 0, uz * r);
      for (const dy of [0, -1, 1]) {
        const pitTop = candSurface.offset(0, dy, 0);
        if (campCenter && pitTop.distanceTo(campCenter) < 4.5) continue;
        if (existing.some((s) => Math.hypot(s.x - pitTop.x, s.z - pitTop.z) < 8)) continue;

        const topSoil = bot.blockAt(pitTop);
        const subFloor = bot.blockAt(pitTop.offset(0, -1, 0));
        const airAbove = bot.blockAt(pitTop.offset(0, 1, 0));
        if (!topSoil || !subFloor || !airAbove) continue;
        if (!DIGGABLE_TRAP_SOIL.has(topSoil.name)) continue;
        if (subFloor.boundingBox !== "block" || airAbove.boundingBox === "block") continue;
        if (placedBlock === "sweet_berry_bush" && !PLANTABLE_ON_DIRT.has(subFloor.name)) continue;
        if (placedBlock === "cactus" && subFloor.name !== "sand" && subFloor.name !== "red_sand") continue;

        // Avoid camp stations and ensure a safe rim block beside `pitTop` to dig & arm the snare from!
        const nearFixture = scanBlocks(
          bot,
          (n) => isHearth(n) || isContainer(n) || isWorkstation(n),
          14,
          8,
        ).some((p) => p.distanceTo(pitTop) < 3.5);
        if (nearFixture) continue;

        for (const [rx, rz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const rimFeet = pitTop.offset(rx, 1, rz);
          const rimGround = bot.blockAt(rimFeet.offset(0, -1, 0));
          const rimAir0 = bot.blockAt(rimFeet);
          const rimAir1 = bot.blockAt(rimFeet.offset(0, 1, 0));
          if (
            rimGround?.boundingBox === "block" &&
            rimAir0?.boundingBox === "empty" &&
            rimAir1?.boundingBox === "empty"
          ) {
            return { pitTop, standRim: rimFeet };
          }
        }
      }
    }
  }
  return null;
}

/**
 * Constructs a passive delayed-return pitfall snare (`set_trap`) using a contact hazard block
 * the bot's own pain/amygdala memory knows hurts (e.g. `sweet_berry_bush` from `sweet_berries`,
 * `cactus`, `magma_block`, `pointed_dripstone`), plus an open `*_trapdoor` lure lip if carried,
 * and registers the site in `ctx.sites` so `forage` checks it periodically for passive harvests!
 */
export const setTrap: Skill<MinecraftCtx> = {
  name: "set_trap",
  description:
    "Dig and arm a passive pitfall snare along game trails using a carried hazard block known to hurt (plus optional trapdoor lip) for delayed-return foraging.",
  parts: ["legs", "hands", "head"],
  demanding: true,

  canRun(ctx) {
    const hazard = findKnownHurtTrapItem(ctx);
    return hazard !== null && chooseTrapSite(ctx, hazard.placedBlock) !== null;
  },

  async run(ctx, _target, signal) {
    const { bot } = ctx;
    const hazard = findKnownHurtTrapItem(ctx);
    if (!hazard) return { status: "failed", reason: "carrying no hazard material known to hurt" };
    const site = chooseTrapSite(ctx, hazard.placedBlock);
    if (!site) return { status: "failed", reason: "no suitable soil spot away from camp for a snare" };

    const { pitTop, standRim } = site;
    if (bot.entity.position.distanceTo(standRim.offset(0.5, 0, 0.5)) > 1.3) {
      const walk = await ctx.locomotion.goTo(standRim, { range: 1 }, signal);
      if (walk.status !== "done" && bot.entity.position.distanceTo(standRim.offset(0.5, 0, 0.5)) > 2.5) {
        return walk;
      }
    }
    if (signal.aborted) return { status: "interrupted" };

    const placedDef = bot.registry?.blocksByName?.[hazard.placedBlock];
    const isSolidDeadfall = placedDef?.boundingBox === "block";
    // Solid contact hazards (`magma_block`, `cactus`) sit in a 1-block dug socket `pitTop` so their top surface is flush with the trail (`y = pitTop.y + 1`);
    // pass-through brush snares (`sweet_berry_bush`, `cobweb`) sit directly on top of `pitTop` (`snarePos = pitTop + (0,1,0)`) so game walks straight through
    // and dropped meat/wool stays flush with the rim's safe magnetic pickup height!
    const snarePos = isSolidDeadfall ? pitTop : pitTop.offset(0, 1, 0);

    const existingAtTarget = bot.blockAt(snarePos);
    if (existingAtTarget && (isSolidDeadfall ? existingAtTarget.boundingBox === "block" : existingAtTarget.name !== "air")) {
      const tool = bestToolForBlock(bot, existingAtTarget);
      if (tool && bot.heldItem?.name !== tool.name) {
        await watched(bot, "equip", {}, () => doEquip(bot, tool), signal);
      }
      await watched(bot, "break_block", { block: snarePos }, () => doBreak(bot, existingAtTarget, signal), signal).catch(() => {});
      await sleepFor(120, signal).catch(() => {});
    }

    const supportFloor = bot.blockAt(snarePos.offset(0, -1, 0));
    const freshHazardItem = bot.inventory.items().find((i) => i.name === hazard.item.name && i.count > 0);
    if (!supportFloor || supportFloor.boundingBox !== "block" || !freshHazardItem) {
      return { status: "failed", reason: "snare support floor or hazard item unavailable" };
    }
    await watched(bot, "equip", {}, () => doEquip(bot, freshHazardItem), signal);
    try {
      await watched(bot, "place_block", { block: snarePos }, () => doPlace(bot, supportFloor, new Vec3(0, 1, 0)), signal);
    } catch (error) {
      return { status: "failed", reason: error instanceof Error ? error.message : String(error) };
    }
    await sleepFor(150, signal).catch(() => {});

    // Optional open trapdoor lip beside/above the snare!
    let trapdoorPlaced = false;
    const trapdoorItem = bot.inventory.items().find((i) => i.name.endsWith("_trapdoor") && i.count > 0);
    const lipPos = isSolidDeadfall ? pitTop.offset(0, 1, 0) : snarePos.offset(pitTop.x - standRim.x, 0, pitTop.z - standRim.z);
    if (trapdoorItem && !signal.aborted && bot.blockAt(lipPos)?.name === "air") {
      const lipFloor = bot.blockAt(lipPos.offset(0, -1, 0));
      if (lipFloor && lipFloor.boundingBox === "block") {
        try {
          await watched(bot, "equip", {}, () => doEquip(bot, trapdoorItem), signal);
          await watched(bot, "place_block", { block: lipPos }, () => doPlace(bot, lipFloor, new Vec3(0, 1, 0)), signal);
          await sleepFor(120, signal).catch(() => {});
          const tdBlock = bot.blockAt(lipPos);
          if (tdBlock && tdBlock.name.endsWith("_trapdoor")) {
            trapdoorPlaced = true;
            if (tdBlock.getProperties?.()?.open !== true) {
              await watched(bot, "use_on", { block: lipPos }, () => doUseOnBlock(bot, tdBlock), signal).catch(() => {});
            }
          }
        } catch {}
      }
    }

    const now = Date.now();
    const record = ctx.sites?.register({
      x: snarePos.x,
      y: snarePos.y,
      z: snarePos.z,
      kind: "snare",
      mechanism: hazard.placedBlock,
      builtAt: now,
      lastCheckedAt: now,
    });
    ctx.log(
      `set_trap: armed ${hazard.placedBlock} snare${trapdoorPlaced ? " with open trapdoor guide" : ""} at (${snarePos.x}, ${snarePos.y}, ${snarePos.z})`,
    );

    return {
      status: "done",
      aimedAt: posId(pitTop),
      changes: {
        trapBuilt: hazard.placedBlock,
        trapdoorLip: trapdoorPlaced,
        ...(record ? { siteId: record.id } : {}),
      },
    };
  },
};

function findFishingWater(bot: Bot): { water: Vec3; bank: Vec3 } | null {
  const waters = scanMatchingBlocks(bot, (n) => n === "water", 20, 48);
  for (const w of waters) {
    const above = bot.blockAt(w.offset(0, 1, 0));
    if (!above || above.name !== "air") continue;
    if (!isPerceivedBlockPos(bot, w) && !isPerceivedBlockPos(bot, w.offset(0, 1, 0))) continue;
    // Prefer open water with neighboring water blocks so bobber splashes cleanly!
    let openWaterNeighbors = 0;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      if (bot.blockAt(w.offset(dx, 0, dz))?.name === "water") openWaterNeighbors++;
    }
    if (openWaterNeighbors < 1) continue;

    for (let r = 1; r <= 3; r++) {
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const bankFeet = w.offset(dx * r, 1, dz * r);
        const ground = bot.blockAt(bankFeet.offset(0, -1, 0));
        const air0 = bot.blockAt(bankFeet);
        const air1 = bot.blockAt(bankFeet.offset(0, 1, 0));
        if (
          ground &&
          ground.boundingBox === "block" &&
          ground.name !== "water" &&
          air0?.boundingBox === "empty" &&
          air0.name !== "water" &&
          air1?.boundingBox === "empty"
        ) {
          return { water: w, bank: bankFeet };
        }
      }
    }
  }
  return null;
}

/** Active riverine / marine line fishing (`fish`) using a carried `fishing_rod`. */
export const fish: Skill<MinecraftCtx> = {
  name: "fish",
  description: "Cast a fishing_rod into nearby open water to catch fish (cod, salmon) and aquatic resources.",
  parts: ["legs", "hands", "head"],
  demanding: true,

  canRun(ctx) {
    const { bot } = ctx;
    if (!hasEmptySlot(bot)) return false;
    const hasRod = bot.inventory.items().some((i) => i.name === "fishing_rod");
    if (!hasRod) return false;
    const foodCount = carriedCount(bot, (n) => foodValue(bot, n) !== null);
    if (foodCount >= 12 && bot.food >= 19) return false;
    return findFishingWater(bot) !== null;
  },

  async run(ctx, _target, signal) {
    const { bot } = ctx;
    const rod = bot.inventory.items().find((i) => i.name === "fishing_rod");
    if (!rod) return { status: "failed", reason: "no fishing_rod carried" };
    const spot = findFishingWater(bot);
    if (!spot) return { status: "failed", reason: "no reachable open water bank" };

    if (bot.entity.position.distanceTo(spot.bank.offset(0.5, 0, 0.5)) > 1.8) {
      const walk = await ctx.locomotion.goTo(spot.bank, { range: 1.5 }, signal);
      if (walk.status !== "done" && bot.entity.position.distanceTo(spot.water) > 6) return walk;
    }
    if (signal.aborted) return { status: "interrupted" };

    await watched(bot, "equip", {}, () => doEquip(bot, rod), signal);
    const beforeTotal = bot.inventory.items().reduce((s, i) => s + i.count, 0);
    ctx.log(`fish: casting line into water at (${spot.water.x}, ${spot.water.y}, ${spot.water.z})`);

    const caught = await watched(
      bot,
      "use_item",
      { block: spot.water },
      () => doCastFishingLine(bot, spot.water, 32_000, signal),
      signal,
    );
    if (signal.aborted) return { status: "interrupted" };
    if (!caught) return { status: "failed", reason: "no bite before timeout" };

    await sleepFor(350, signal).catch(() => {});
    await collectDrops.run(ctx, undefined, signal).catch(() => {});
    const gained = Math.max(0, bot.inventory.items().reduce((s, i) => s + i.count, 0) - beforeTotal);

    const now = Date.now();
    const site = ctx.sites?.register({
      x: spot.water.x,
      y: spot.water.y,
      z: spot.water.z,
      kind: "fish_spot",
      mechanism: "fishing_rod",
      builtAt: now,
      lastCheckedAt: now,
    });
    if (site) ctx.sites?.recordCheck(site.id, Math.max(1, gained), now);

    return {
      status: "done",
      aimedAt: posId(spot.water),
      changes: { fished: Math.max(1, gained) },
    };
  },
};
