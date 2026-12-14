// Stage 3 Pillar 2b: Animal Husbandry, Pasture Penning, Breeding & Non-Lethal Renewable Yields.
// Replaces opportunistic Paleolithic slaughter with:
//   - Fenced pasture enclosures (`*_fence` / `*_wall` perimeter + `*_fence_gate`) via declarative diffing.
//   - Non-lethal luring & penning of wild `sheep`, `cow`, `pig`, and `chicken` using carried fodder.
//   - Feeding adult pairs into love mode (`doUseOnEntity`), shearing `sheep` (`shears` -> `*_wool`),
//     milking `cow`s (`bucket` -> `milk_bucket`), gathering `egg`s, and culling ONLY surplus adults
//     when species count exceeds `MIN_BREEDING_HERD_FLOOR = 4` (preserving at least 2 breeding pairs).

import type { Skill } from "@familiar/contracts";
import {
  carriedCount,
  collectDrops,
  doEquip,
  doPlace,
  doUseOnBlock,
  doUseOnEntity,
  parseTarget,
  posId,
  sleepFor,
  watched,
  type Block,
  type Entity,
  type MinecraftCtx,
} from "@familiar/minecraft";
import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";

type InventoryItem = ReturnType<Bot["inventory"]["items"]>[number];

export const MIN_BREEDING_HERD_FLOOR = 4;

export const DOMESTICABLE_SPECIES = new Set(["sheep", "cow", "mooshroom", "pig", "chicken"]);

const SPECIES_FODDER: Record<string, readonly string[]> = {
  sheep: ["wheat"],
  cow: ["wheat"],
  mooshroom: ["wheat"],
  pig: ["carrot", "potato", "beetroot"],
  chicken: ["wheat_seeds", "beetroot_seeds", "melon_seeds", "pumpkin_seeds"],
};

export interface PastureTile {
  pos: Vec3;
  kind: "fence" | "gate";
}

export interface PasturePlan {
  origin: Vec3;
  width: number;
  length: number;
  center: Vec3;
  gatePos: Vec3;
  tiles: PastureTile[];
}

export function fodderForSpecies(species: string): readonly string[] {
  return SPECIES_FODDER[species] ?? [];
}

/** Generates a rectangular fenced pasture perimeter (`width >= 5, length >= 5`) with 1 swinging gate. */
export function planPastureEnclosure(origin: Vec3, width = 5, length = 5): PasturePlan {
  const base = origin.floored();
  const w = Math.max(5, Math.floor(width));
  const l = Math.max(5, Math.floor(length));
  const gateDx = Math.floor(w / 2);
  const gatePos = base.offset(gateDx, 1, 0);
  const center = base.offset(Math.floor(w / 2), 1, Math.floor(l / 2));

  const tiles: PastureTile[] = [];
  for (let dx = 0; dx < w; dx++) {
    for (let dz = 0; dz < l; dz++) {
      if (dx !== 0 && dx !== w - 1 && dz !== 0 && dz !== l - 1) continue;
      const pos = base.offset(dx, 1, dz);
      tiles.push({
        pos,
        kind: pos.equals(gatePos) ? "gate" : "fence",
      });
    }
  }
  return { origin: base, width: w, length: l, center, gatePos, tiles };
}

function isFenceOrWallBlock(name: string): boolean {
  return name.endsWith("_fence") || name.endsWith("_wall");
}

export function diffPastureEnclosure(bot: Bot, plan: PasturePlan): PastureTile[] {
  return plan.tiles.filter((t) => {
    const b = bot.blockAt(t.pos);
    if (!b) return true;
    return t.kind === "gate" ? !b.name.endsWith("_fence_gate") : !isFenceOrWallBlock(b.name);
  });
}

export function isInsidePasture(pos: Vec3, plan: PasturePlan): boolean {
  return (
    pos.x > plan.origin.x + 0.5 &&
    pos.x < plan.origin.x + plan.width - 0.5 &&
    pos.z > plan.origin.z + 0.5 &&
    pos.z < plan.origin.z + plan.length - 0.5
  );
}

function nearbyLivestock(bot: Bot, maxDist = 22): Entity[] {
  const me = bot.entity.position;
  return Object.values(bot.entities ?? {}).filter(
    (e): e is Entity =>
      Boolean(e && e !== bot.entity && e.name && DOMESTICABLE_SPECIES.has(e.name) && e.position.distanceTo(me) <= maxDist),
  );
}

/** Counts nearby individuals of the same species within local pasture range to enforce the `N > 4` breeding-pair capital floor. */
export function localSpeciesCount(bot: Bot, species: string, maxDist = 16): number {
  return nearbyLivestock(bot, maxDist).filter((e) => e.name === species).length;
}

/** Returns `true` when `entity` belongs to a domesticable herd at or below the protected breeding floor (`<= 4`). */
export function isProtectedBreedingAnimal(bot: Bot, entity: Entity, minFloor = MIN_BREEDING_HERD_FLOOR): boolean {
  const species = entity.name ?? "";
  if (!DOMESTICABLE_SPECIES.has(species)) return false;
  return localSpeciesCount(bot, species, 16) <= minFloor;
}

function carriedFenceItem(bot: Bot): InventoryItem | null {
  return (
    bot.inventory
      .items()
      .find((i) => i.count > 0 && (i.name.endsWith("_fence") || i.name.endsWith("_wall"))) ?? null
  );
}

function carriedGateItem(bot: Bot): InventoryItem | null {
  return bot.inventory.items().find((i) => i.count > 0 && i.name.endsWith("_fence_gate")) ?? null;
}

function carriedFodderFor(ctx: MinecraftCtx, species: string, neededCount = 1): InventoryItem | null {
  const names = fodderForSpecies(species);
  for (const name of names) {
    const total = carriedCount(ctx.bot, name);
    // Do not dip into the last 2 emergency seed-tubers if feeding pigs, unless abundant (`> 4`)!
    const minKeep = name === "wheat" ? 0 : Math.min(2, ctx.capitalReserve?.(name) ?? 0);
    if (total - minKeep >= neededCount) {
      const stack = ctx.bot.inventory.items().find((i) => i.name === name && i.count > 0);
      if (stack) return stack;
    }
  }
  return null;
}

function choosePasturePlan(ctx: MinecraftCtx, target: string | undefined): PasturePlan {
  if (target) {
    const parsed = parseTarget(target);
    if (parsed?.kind === "pos") {
      return planPastureEnclosure(new Vec3(parsed.x, parsed.y, parsed.z));
    }
  }
  const saved = ctx.sites?.list().find((s) => s.kind === "pasture");
  if (saved) {
    return planPastureEnclosure(new Vec3(saved.x - 2, saved.y - 1, saved.z - 2));
  }
  const base = (ctx.base.camp ?? ctx.bot.entity.position).floored();
  return planPastureEnclosure(base.offset(-7, -1, 2), 5, 5);
}

async function moveWithinReachClear(ctx: MinecraftCtx, pos: Vec3, signal: AbortSignal): Promise<boolean> {
  const { bot } = ctx;
  const navSig = AbortSignal.any([signal, AbortSignal.timeout(3_000)]);
  const feet = bot.entity.position.floored();
  if (feet.equals(pos)) {
    await ctx.locomotion.goTo(pos.offset(2, 0, 0), { range: 1 }, navSig).catch(() => {});
  }
  if (bot.entity.position.offset(0, 1.62, 0).distanceTo(pos.offset(0.5, 0.5, 0.5)) > 4.0) {
    await ctx.locomotion.goTo(pos, { range: 2 }, navSig).catch(() => {});
  }
  return (
    !bot.entity.position.floored().equals(pos) &&
    bot.entity.position.offset(0, 1.62, 0).distanceTo(pos.offset(0.5, 0.5, 0.5)) <= 4.5
  );
}

/**
 * `tend_herd`: Stage 3 Animal Husbandry, Penning, Breeding & Non-Lethal Renewable Harvesting skill.
 */
export const tendHerd: Skill<MinecraftCtx> = {
  name: "tend_herd",
  description:
    "Build or repair a fenced livestock pasture with a gate, lure wild sheep/cows/pigs/chickens inside with fodder, breed adult pairs, shear sheep for wool, milk cows, and gather eggs without slaughtering breeding stock.",
  parts: ["legs", "hands", "head"],
  demanding: true,

  canRun(ctx, target) {
    const { bot } = ctx;
    const plan = choosePasturePlan(ctx, target);
    const missingFence = diffPastureEnclosure(bot, plan);
    if (
      missingFence.some((t) => (t.kind === "gate" ? carriedGateItem(bot) !== null : carriedFenceItem(bot) !== null))
    ) {
      return true;
    }

    const animals = nearbyLivestock(bot, 22);
    if (animals.length === 0) return false;

    // Shearing sheep with `shears`
    if (carriedCount(bot, "shears") > 0 && animals.some((a) => a.name === "sheep")) return true;
    // Milking cow with `bucket`
    if (carriedCount(bot, "bucket") > 0 && carriedCount(bot, "milk_bucket") === 0 && animals.some((a) => a.name === "cow")) {
      return true;
    }
    // Luring unpenned animals or breeding pairs with fodder
    for (const sp of DOMESTICABLE_SPECIES) {
      const group = animals.filter((a) => a.name === sp);
      if (group.length >= 2 && carriedFodderFor(ctx, sp, 2) !== null) return true;
      if (group.some((a) => !isInsidePasture(a.position, plan)) && carriedFodderFor(ctx, sp, 1) !== null) return true;
    }
    return false;
  },

  async run(ctx, target, signal) {
    const { bot } = ctx;
    const plan = choosePasturePlan(ctx, target);
    let fencesPlaced = 0;
    let lured = 0;
    let bredPairs = 0;
    let sheared = 0;
    let milked = 0;

    // 1. Build or repair missing pasture fence & gate tiles!
    for (const tile of diffPastureEnclosure(bot, plan)) {
      if (signal.aborted) return { status: "interrupted" };
      const item = tile.kind === "gate" ? carriedGateItem(bot) : carriedFenceItem(bot);
      if (!item) continue;
      const below = bot.blockAt(tile.pos.offset(0, -1, 0)) as Block | null;
      if (!below || below.boundingBox !== "block") continue;
      if (!(await moveWithinReachClear(ctx, tile.pos, signal))) continue;
      try {
        if (bot.heldItem?.name !== item.name) {
          await watched(bot, "equip", {}, () => doEquip(bot, item), signal);
        }
        await watched(bot, "place_block", { block: tile.pos }, () => doPlace(bot, below, new Vec3(0, 1, 0)), signal);
        await sleepFor(80, signal).catch(() => {});
        fencesPlaced++;
      } catch {
        // Continue remaining perimeter
      }
    }

    // 2. Lure unpenned wild livestock into the pasture while holding their favorite fodder!
    const wildOutside = nearbyLivestock(bot, 20).filter((a) => !isInsidePasture(a.position, plan));
    if (wildOutside.length > 0 && diffPastureEnclosure(bot, plan).length <= 2) {
      const targetAnimal = wildOutside[0]!;
      const fodder = carriedFodderFor(ctx, targetAnimal.name ?? "", 1);
      if (fodder) {
        await watched(bot, "equip", {}, () => doEquip(bot, fodder), signal).catch(() => {});
        // Open the pasture gate first so the animal can walk right through!
        const gateBlock = bot.blockAt(plan.gatePos);
        if (gateBlock?.name.endsWith("_fence_gate") && gateBlock.getProperties?.()?.open === false) {
          if (await moveWithinReachClear(ctx, plan.gatePos, signal)) {
            await watched(bot, "use_on", { block: plan.gatePos }, () => doUseOnBlock(bot, gateBlock), signal).catch(() => {});
          }
        }
        // Approach the animal within 3m (`once: true` so follow resolves upon arrival!), then lead it into `plan.center`!
        const approachSig = AbortSignal.any([signal, AbortSignal.timeout(4_000)]);
        await ctx.locomotion.follow(targetAnimal, { range: 3, once: true }, approachSig).catch(() => {});
        await sleepFor(350, signal).catch(() => {});
        await ctx.locomotion.goTo(plan.center, { range: 1 }, AbortSignal.any([signal, AbortSignal.timeout(4_000)])).catch(() => {});
        await sleepFor(600, signal).catch(() => {});
        if (isInsidePasture(targetAnimal.position, plan)) {
          lured++;
        }
        // Step outside or close the gate behind penned livestock!
        const gateAfter = bot.blockAt(plan.gatePos);
        if (gateAfter?.name.endsWith("_fence_gate") && gateAfter.getProperties?.()?.open === true) {
          if (await moveWithinReachClear(ctx, plan.gatePos, signal)) {
            await watched(bot, "use_on", { block: plan.gatePos }, () => doUseOnBlock(bot, gateAfter), signal).catch(() => {});
          }
        }
      }
    }

    // 3. Non-lethal wool harvesting (`shears` on `sheep`)!
    const shears = bot.inventory.items().find((i) => i.name === "shears" && i.count > 0);
    if (shears) {
      const sheepList = nearbyLivestock(bot, 14).filter((a) => a.name === "sheep");
      for (const sheep of sheepList.slice(0, 3)) {
        if (signal.aborted) return { status: "interrupted" };
        await ctx.locomotion.follow(sheep, { range: 2.5, once: true }, AbortSignal.any([signal, AbortSignal.timeout(4_000)])).catch(() => {});
        const curShears = bot.inventory.items().find((i) => i.name === "shears");
        if (!curShears) break;
        if (bot.heldItem?.name !== "shears") {
          await watched(bot, "equip", {}, () => doEquip(bot, curShears), signal).catch(() => {});
        }
        const woolBefore = bot.inventory
          .items()
          .filter((i) => i.name.endsWith("_wool"))
          .reduce((s, i) => s + i.count, 0);
        await watched(bot, "use_on", { entity: sheep }, () => doUseOnEntity(bot, sheep), signal).catch(() => {});
        await sleepFor(180, signal).catch(() => {});
        await collectDrops.run(ctx, undefined, signal).catch(() => {});
        const woolAfter = bot.inventory
          .items()
          .filter((i) => i.name.endsWith("_wool"))
          .reduce((s, i) => s + i.count, 0);
        if (woolAfter > woolBefore) {
          sheared++;
        }
      }
    }

    // 4. Non-lethal dairy harvesting (`bucket` on `cow` -> `milk_bucket`)!
    if (carriedCount(bot, "bucket") > 0 && carriedCount(bot, "milk_bucket") === 0) {
      const cow = nearbyLivestock(bot, 14).find((a) => a.name === "cow" || a.name === "mooshroom");
      const emptyBucket = bot.inventory.items().find((i) => i.name === "bucket" && i.count > 0);
      if (cow && emptyBucket) {
        await ctx.locomotion.follow(cow, { range: 2.5, once: true }, AbortSignal.any([signal, AbortSignal.timeout(4_000)])).catch(() => {});
        await watched(bot, "equip", {}, () => doEquip(bot, emptyBucket), signal).catch(() => {});
        await watched(bot, "use_on", { entity: cow }, () => doUseOnEntity(bot, cow), signal).catch(() => {});
        await sleepFor(120, signal).catch(() => {});
        if (carriedCount(bot, "milk_bucket") > 0) {
          milked++;
        }
      }
    }

    // 5. Feed adult pairs into love mode (`>= 2` individuals + `>= 2` fodder)!
    for (const sp of DOMESTICABLE_SPECIES) {
      if (signal.aborted) return { status: "interrupted" };
      const group = nearbyLivestock(bot, 14).filter((a) => a.name === sp);
      if (group.length < 2) continue;
      const fodder = carriedFodderFor(ctx, sp, 2);
      if (!fodder) continue;

      const [parentA, parentB] = group;
      if (!parentA || !parentB) continue;

      for (const animal of [parentA, parentB]) {
        const stack = carriedFodderFor(ctx, sp, 1);
        if (!stack) break;
        await ctx.locomotion.follow(animal, { range: 2.5, once: true }, AbortSignal.any([signal, AbortSignal.timeout(4_000)])).catch(() => {});
        if (bot.heldItem?.name !== stack.name) {
          await watched(bot, "equip", {}, () => doEquip(bot, stack), signal).catch(() => {});
        }
        await watched(bot, "use_on", { entity: animal }, () => doUseOnEntity(bot, animal), signal).catch(() => {});
        await sleepFor(120, signal).catch(() => {});
      }
      bredPairs++;
      break;
    }

    // Gather any dropped eggs / wool nearby!
    await collectDrops.run(ctx, undefined, signal).catch(() => {});

    const totalYield = sheared + milked + bredPairs;
    if (fencesPlaced === 0 && lured === 0 && totalYield === 0) {
      return { status: "failed", reason: "no pasture work, luring, shearing, milking, or breeding succeeded" };
    }

    const now = Date.now();
    const site = ctx.sites?.register({
      kind: "pasture",
      x: plan.center.x,
      y: plan.center.y,
      z: plan.center.z,
      mechanism: "fenced_pasture",
      builtAt: now,
      lastCheckedAt: now,
    });
    if (site && totalYield > 0) {
      ctx.sites?.recordCheck(site.id, totalYield, now);
    }

    return {
      status: "done",
      aimedAt: posId(plan.center),
      changes: {
        fencesPlaced,
        lured,
        bredPairs,
        sheared,
        milked,
      },
    };
  },
};
