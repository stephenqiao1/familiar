// Stage 3 Pillar 2a: Land Clearance, Hydrology/Irrigation, Soil Tilling, Crop Cycles, Composting & Woodlots.
// Operates from general physical principles:
//   - Vanilla hydration rule: `farmland` at `(x, y, z)` hydrates iff `water` exists within Chebyshev distance <= 4
//     at `y` or `y + 1`. Agents exploit natural riverbanks, cut a 1-block irrigation ditch from nearby water,
//     or scoop/pour a `water_bucket` into a 1-block irrigation basin.
//   - Clears wild grass/brush (`wheat_seeds` yield), tills soil with best `*_hoe`, plants seeds/tubers,
//     harvests ONLY mature crops (`age >= maxAge`) and immediately replants, recycles surplus organics above
//     `capitalReserve` in a `composter` -> `bone_meal` fertilizer, and replants spare `*_sapling`s in a woodlot.

import { definePlannedSkill, type Skill } from "@familiar/contracts";
import {
  bestToolForBlock,
  carriedCount,
  collectDrops,
  doBreak,
  doEquip,
  doLookAt,
  doPlace,
  doPlaceNearby,
  doUseItem,
  doUseOnBlock,
  parseTarget,
  posId,
  scanBlocks,
  sleepFor,
  watched,
  type Block,
  type MinecraftCtx,
} from "@familiar/minecraft";
import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";

type InventoryItem = ReturnType<Bot["inventory"]["items"]>[number];

export interface CropSpec {
  seedItem: string;
  cropBlock: string;
  maxAge: number;
}

export const CROP_SPECS: readonly CropSpec[] = [
  { seedItem: "wheat_seeds", cropBlock: "wheat", maxAge: 7 },
  { seedItem: "potato", cropBlock: "potatoes", maxAge: 7 },
  { seedItem: "carrot", cropBlock: "carrots", maxAge: 7 },
  { seedItem: "beetroot_seeds", cropBlock: "beetroots", maxAge: 3 },
];

const SEED_BY_CROP = new Map(CROP_SPECS.map((c) => [c.cropBlock, c]));
const CROP_BY_SEED = new Map(CROP_SPECS.map((c) => [c.seedItem, c]));

const TILLABLE_SOIL = new Set(["grass_block", "dirt", "coarse_dirt", "rooted_dirt"]);
const WILD_BRUSH = new Set(["short_grass", "tall_grass", "fern", "large_fern", "dead_bush", "short_dry_grass", "tall_dry_grass"]);
const COMPOSTABLE_EXTRAS = new Set([
  "wheat_seeds",
  "beetroot_seeds",
  "melon_seeds",
  "pumpkin_seeds",
  "short_grass",
  "tall_grass",
  "fern",
  "kelp",
  "sweet_berries",
]);

/** Checks vanilla Minecraft farmland hydration (`ChebyshevDist(x,z) <= 4` and `wy in {soil.y, soil.y + 1}`). */
export function isHydratedSoilAt(bot: Bot, soilPos: Vec3): boolean {
  const sx = Math.floor(soilPos.x);
  const sy = Math.floor(soilPos.y);
  const sz = Math.floor(soilPos.z);
  for (let dx = -4; dx <= 4; dx++) {
    for (let dz = -4; dz <= 4; dz++) {
      for (const dy of [0, 1]) {
        const b = bot.blockAt(new Vec3(sx + dx, sy + dy, sz + dz));
        if (!b) continue;
        if (b.name === "water" || b.getProperties?.()?.waterlogged === true) {
          return true;
        }
      }
    }
  }
  return false;
}

/** Reads crop maturity from either `getProperties().age` (live 1.21+) or `metadata` (test doubles). */
export function isMatureCropBlock(block: Block | null): boolean {
  if (!block) return false;
  const spec = SEED_BY_CROP.get(block.name);
  if (!spec) return false;
  const rawAge = block.getProperties?.()?.age ?? block.metadata ?? 0;
  return Number(rawAge) >= spec.maxAge;
}

export function isImmatureCropBlock(block: Block | null): boolean {
  if (!block) return false;
  return SEED_BY_CROP.has(block.name) && !isMatureCropBlock(block);
}

function bestCarriedHoe(bot: Bot): InventoryItem | null {
  const rank = (n: string) =>
    n.startsWith("diamond_") ? 0 : n.startsWith("iron_") ? 1 : n.startsWith("stone_") ? 2 : 3;
  return (
    bot.inventory
      .items()
      .filter((i) => i.count > 0 && i.name.endsWith("_hoe"))
      .sort((a, b) => rank(a.name) - rank(b.name))[0] ?? null
  );
}

function carriedSeeds(bot: Bot): InventoryItem[] {
  return bot.inventory
    .items()
    .filter((i) => i.count > 0 && CROP_BY_SEED.has(i.name))
    .sort((a, b) => b.count - a.count);
}

function carriedSaplings(bot: Bot): InventoryItem[] {
  return bot.inventory.items().filter((i) => i.count > 0 && i.name.endsWith("_sapling"));
}

async function ensureNear(ctx: MinecraftCtx, pos: Vec3, signal: AbortSignal, maxDist = 4.0): Promise<boolean> {
  if (ctx.bot.entity.position.offset(0, 1.62, 0).distanceTo(pos.offset(0.5, 0.5, 0.5)) <= maxDist) return true;
  await ctx.locomotion.goTo(pos, { range: 2 }, AbortSignal.any([signal, AbortSignal.timeout(3_000)])).catch(() => {});
  return ctx.bot.entity.position.offset(0, 1.62, 0).distanceTo(pos.offset(0.5, 0.5, 0.5)) <= maxDist + 0.6;
}

/**
 * Ensures water is available to hydrate `fieldCenter`:
 *   1. Already hydrated (`isHydratedSoilAt`) -> `true`.
 *   2. Empty `bucket` + nearby `water` source -> scoops `water_bucket`, then excavates a 1-block central basin and pours water!
 *   3. Carried `water_bucket` -> excavates a 1-block central basin (`fieldCenter`) with solid sides/floor and pours water!
 *   4. Nearby `water` within `5..6` blocks horizontally at the same `y` -> cuts a 1-block irrigation ditch adjacent to the water!
 */
async function ensureFieldIrrigation(ctx: MinecraftCtx, fieldCenter: Vec3, signal: AbortSignal): Promise<boolean> {
  const { bot } = ctx;
  if (isHydratedSoilAt(bot, fieldCenter)) return true;

  // Scoop water first if holding an empty bucket and a source block is within 18m!
  if (carriedCount(bot, "water_bucket") === 0 && carriedCount(bot, "bucket") > 0) {
    const sources = scanBlocks(bot, (n) => n === "water", 18, 24).filter((p) => {
      const wb = bot.blockAt(p);
      const level = Number(wb?.getProperties?.()?.level ?? wb?.metadata ?? 0);
      return level === 0;
    });
    const src = sources[0];
    if (src && (await ensureNear(ctx, src, signal, 4.0))) {
      const bucket = bot.inventory.items().find((i) => i.name === "bucket");
      if (bucket) {
        await watched(bot, "equip", {}, () => doEquip(bot, bucket), signal).catch(() => {});
        await doLookAt(bot, src.offset(0.5, 0.5, 0.5));
        await doUseItem(bot, signal, 500).catch(() => false);
      }
    }
  }

  // Place water_bucket into a contained 1-block irrigation basin near `fieldCenter`!
  const waterBucket = bot.inventory.items().find((i) => i.name === "water_bucket");
  if (waterBucket) {
    const cardinals = [new Vec3(1, 0, 0), new Vec3(-1, 0, 0), new Vec3(0, 0, 1), new Vec3(0, 0, -1)];
    let basin: Vec3 | null = null;
    for (const [ox, oz] of [
      [0, 0],
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [-1, -1],
    ] as const) {
      for (const oy of [0, -1, 1]) {
        const cand = fieldCenter.offset(ox, oy, oz).floored();
        const bAt = bot.blockAt(cand);
        const bBelow = bot.blockAt(cand.offset(0, -1, 0));
        if (!bAt || !TILLABLE_SOIL.has(bAt.name)) continue;
        if (!bBelow || bBelow.boundingBox !== "block") continue;
        if (cardinals.every((d) => bot.blockAt(cand.plus(d))?.boundingBox === "block")) {
          basin = cand;
          break;
        }
      }
      if (basin) break;
    }

    if (basin) {
      const stand = basin.offset(2, 1, 0);
      await ctx.locomotion.goTo(stand, { range: 1 }, AbortSignal.any([signal, AbortSignal.timeout(3_000)])).catch(() => {});
      // Ensure the bot is not standing directly on `basin`!
      if (bot.entity.position.floored().x === basin.x && bot.entity.position.floored().z === basin.z) {
        await ctx.locomotion.goTo(basin.offset(2, 1, 0), { range: 0 }, AbortSignal.any([signal, AbortSignal.timeout(2_500)])).catch(() => {});
      }
      // Clear any grass/snow directly above `basin` so raycast enters `basin` unobstructed!
      const aboveBasin = bot.blockAt(basin.offset(0, 1, 0));
      if (aboveBasin && aboveBasin.name !== "air") {
        await watched(bot, "break_block", { block: basin.offset(0, 1, 0) }, () => doBreak(bot, aboveBasin, signal), signal).catch(() => {});
      }
      const cur = bot.blockAt(basin);
      if (cur && cur.name !== "air" && cur.name !== "water") {
        const shovel = bestToolForBlock(bot, cur);
        if (shovel) await watched(bot, "equip", {}, () => doEquip(bot, shovel), signal).catch(() => {});
        await watched(bot, "break_block", { block: basin }, () => doBreak(bot, cur, signal), signal).catch(() => {});
      }
      const afterDig = bot.blockAt(basin);
      if (afterDig && afterDig.name !== "water" && afterDig.boundingBox !== "block") {
        const wbNow = bot.inventory.items().find((i) => i.name === "water_bucket");
        if (wbNow) {
          await watched(bot, "equip", {}, () => doEquip(bot, wbNow), signal).catch(() => {});
          // Aim at the opposite inner side wall of `basin` from the bot's eye so the ray clears the rim cleanly!
          const eye = bot.entity.position.offset(0, 1.62, 0);
          const dxEye = eye.x - (basin.x + 0.5);
          const dzEye = eye.z - (basin.z + 0.5);
          const aimPoint =
            Math.abs(dxEye) >= Math.abs(dzEye)
              ? new Vec3(dxEye >= 0 ? basin.x + 0.05 : basin.x + 0.95, basin.y + 0.78, basin.z + 0.5)
              : new Vec3(basin.x + 0.5, basin.y + 0.78, dzEye >= 0 ? basin.z + 0.05 : basin.z + 0.95);
          await doLookAt(bot, aimPoint);
          await sleepFor(80, signal).catch(() => {});
          await doUseItem(bot, signal, 500).catch(() => false);
          await sleepFor(200, signal).catch(() => {});
          if (!isHydratedSoilAt(bot, basin)) {
            const belowBlk = bot.blockAt(basin.offset(0, -1, 0));
            const wbRetry = bot.inventory.items().find((i) => i.name === "water_bucket");
            if (belowBlk && wbRetry) {
              await watched(bot, "equip", {}, () => doEquip(bot, wbRetry), signal).catch(() => {});
              await watched(bot, "use_on", { block: belowBlk.position }, () => doUseOnBlock(bot, belowBlk), signal).catch(() => {});
              await sleepFor(200, signal).catch(() => {});
            }
          }
          if (isHydratedSoilAt(bot, fieldCenter)) return true;
        }
      }
    }
  }

  // Otherwise, try cutting an open 1-block irrigation channel adjacent to nearby river/pond water at `fieldCenter.y`!
  for (let dx = -6; dx <= 6; dx++) {
    for (let dz = -6; dz <= 6; dz++) {
      const wPos = new Vec3(fieldCenter.x + dx, fieldCenter.y, fieldCenter.z + dz);
      if (bot.blockAt(wPos)?.name !== "water") continue;
      const stepX = dx === 0 ? 0 : dx > 0 ? -1 : 1;
      const stepZ = dz === 0 ? 0 : dz > 0 ? -1 : 1;
      const ditchPos = wPos.offset(stepX, 0, stepZ);
      const ditchBlock = bot.blockAt(ditchPos);
      if (ditchBlock && TILLABLE_SOIL.has(ditchBlock.name) && (await ensureNear(ctx, ditchPos, signal, 4.0))) {
        const shovel = bestToolForBlock(bot, ditchBlock);
        if (shovel) await watched(bot, "equip", {}, () => doEquip(bot, shovel), signal).catch(() => {});
        await watched(bot, "break_block", { block: ditchPos }, () => doBreak(bot, ditchBlock, signal), signal).catch(() => {});
        await sleepFor(250, signal).catch(() => {});
        if (isHydratedSoilAt(bot, ditchPos.offset(stepX, 0, stepZ))) return true;
      }
    }
  }

  return isHydratedSoilAt(bot, fieldCenter);
}

function chooseFieldCenter(ctx: MinecraftCtx, target: string | undefined): Vec3 {
  const { bot } = ctx;
  if (target) {
    const parsed = parseTarget(target);
    if (parsed?.kind === "pos") return new Vec3(parsed.x, parsed.y, parsed.z).floored();
  }

  // 1. Reuse existing `"crop_field"` site if registered!
  const knownField = ctx.sites?.list().find((s) => s.kind === "crop_field");
  if (knownField) return new Vec3(knownField.x, knownField.y, knownField.z);

  // 2. Existing farmland within 18m!
  const existingFarmland = scanBlocks(bot, (n) => n === "farmland", 18, 8);
  if (existingFarmland[0]) return existingFarmland[0].floored();

  // 3. Natural riverbank soil already hydrated within 4 blocks of water!
  const waters = scanBlocks(bot, (n) => n === "water", 18, 24);
  for (const w of waters) {
    for (const [dx, dz] of [
      [2, 0],
      [-2, 0],
      [0, 2],
      [0, -2],
    ] as const) {
      const cand = w.offset(dx, 0, dz).floored();
      const soil = bot.blockAt(cand);
      const above = bot.blockAt(cand.offset(0, 1, 0));
      if (soil && TILLABLE_SOIL.has(soil.name) && above && (above.name === "air" || WILD_BRUSH.has(above.name))) {
        return cand;
      }
    }
  }

  // 4. Flat soil near camp/bot (ready for `water_bucket` irrigation well)!
  const base = (ctx.base.camp ?? bot.entity.position).floored();
  return base.offset(-4, -1, 0);
}

const BRUSH_SCAN_RADIUS = 14;
const CROP_SCAN_RADIUS = 18;
const YOUNG_CROP_SCAN_RADIUS = 14;
const SAPLING_OFFSETS = [new Vec3(6, 0, 0), new Vec3(6, 0, 3), new Vec3(-6, 0, 0)] as const;

interface CultivateWorkPlan {
  center: Vec3;
  ripeCrops: Vec3[];
  brushTargets: Vec3[];
  hasTillableOrPlantable: boolean;
  canIrrigateNewPlot: boolean;
  youngCrops: Vec3[];
  canCompost: boolean;
  saplingSpots: Vec3[];
}

function planCultivate(ctx: MinecraftCtx, target: string | undefined): CultivateWorkPlan | null {
  const { bot } = ctx;
  const center = chooseFieldCenter(ctx, target);

  // 1. Mature crops ready to harvest
  const ripeCrops = scanBlocks(bot, (n) => SEED_BY_CROP.has(n), CROP_SCAN_RADIUS, 32).filter((p) =>
    isMatureCropBlock(bot.blockAt(p)),
  );

  // 2. Wild grass/brush to clear for wild seeds (same radius `BRUSH_SCAN_RADIUS = 14` used by execute!)
  const hasSeeds = carriedSeeds(bot).length > 0;
  const brushTargets = !hasSeeds ? scanBlocks(bot, (n) => WILD_BRUSH.has(n), BRUSH_SCAN_RADIUS, 6) : [];

  // 3. Actionable hydrated tillable soil (with hoe) or empty hydrated farmland (with seeds) around `center`
  const hasHoe = bestCarriedHoe(bot) !== null;
  let hasTillableOrPlantable = false;
  if (hasHoe || hasSeeds) {
    for (let dx = -2; dx <= 2 && !hasTillableOrPlantable; dx++) {
      for (let dz = -2; dz <= 2 && !hasTillableOrPlantable; dz++) {
        const soilPos = center.offset(dx, 0, dz).floored();
        const soil = bot.blockAt(soilPos);
        if (!soil || soil.name === "water" || !isHydratedSoilAt(bot, soilPos)) continue;
        const above = bot.blockAt(soilPos.offset(0, 1, 0));
        if (!above) continue;
        if (hasHoe && TILLABLE_SOIL.has(soil.name) && (above.name === "air" || WILD_BRUSH.has(above.name))) {
          hasTillableOrPlantable = true;
        } else if (hasSeeds && soil.name === "farmland" && (above.name === "air" || WILD_BRUSH.has(above.name))) {
          hasTillableOrPlantable = true;
        }
      }
    }
  }
  const canIrrigateNewPlot =
    hasHoe &&
    !isHydratedSoilAt(bot, center) &&
    (carriedCount(bot, "water_bucket") > 0 ||
      (carriedCount(bot, "bucket") > 0 && scanBlocks(bot, (n) => n === "water", 18, 4).length > 0));

  // 4. Bone meal on immature crops (same radius `YOUNG_CROP_SCAN_RADIUS = 14` used by execute!)
  const youngCrops =
    carriedCount(bot, "bone_meal") > 0
      ? scanBlocks(bot, (n) => SEED_BY_CROP.has(n), YOUNG_CROP_SCAN_RADIUS, 12).filter((p) =>
          isImmatureCropBlock(bot.blockAt(p)),
        )
      : [];

  // 5. Surplus compostables + composter
  const hasCompostables = bot.inventory.items().some((i) => {
    if (!COMPOSTABLE_EXTRAS.has(i.name)) return false;
    const reserve = ctx.capitalReserve?.(i.name) ?? (CROP_BY_SEED.has(i.name) ? 8 : 0);
    return i.count > reserve;
  });
  const canCompost =
    hasCompostables &&
    (scanBlocks(bot, (n) => n === "composter", 16, 2).length > 0 || carriedCount(bot, "composter") > 0);

  // 6. Spare saplings + clear woodlot soil spots
  const hasSpareSapling = carriedSaplings(bot).some((s) => s.count > (ctx.capitalReserve?.(s.name) ?? 2));
  const saplingSpots = hasSpareSapling
    ? SAPLING_OFFSETS.map((o) => center.plus(o).floored()).filter((p) => {
        const g = bot.blockAt(p);
        const a = bot.blockAt(p.offset(0, 1, 0));
        return Boolean(g && TILLABLE_SOIL.has(g.name) && a?.name === "air");
      })
    : [];

  const anyWork =
    ripeCrops.length > 0 ||
    brushTargets.length > 0 ||
    hasTillableOrPlantable ||
    canIrrigateNewPlot ||
    youngCrops.length > 0 ||
    canCompost ||
    saplingSpots.length > 0;
  if (!anyWork) return null;

  return {
    center,
    ripeCrops,
    brushTargets,
    hasTillableOrPlantable,
    canIrrigateNewPlot,
    youngCrops,
    canCompost,
    saplingSpots,
  };
}

/**
 * `cultivate`: Stage 3 Agriculture, Irrigation, Composting & Woodlot Management skill.
 * Built with `definePlannedSkill` so `canRun` and `execute` share the exact same work plan (`planCultivate`).
 */
export const cultivate: Skill<MinecraftCtx> = definePlannedSkill<MinecraftCtx, CultivateWorkPlan>({
  name: "cultivate",
  description:
    "Clear brush for wild seeds, irrigate soil via ditch or water bucket, till hydrated farmland with a hoe, plant and harvest mature crops, recycle excess seeds in a composter for bone_meal, and replant woodlot saplings.",
  parts: ["legs", "hands", "head"],
  demanding: true,
  emptyReason: "no cultivable soil, ripe crops, compostables, or saplings actionable",

  plan: planCultivate,

  async execute(ctx, work, _target, signal) {
    const { bot } = ctx;
    const center = work.center;
    let harvested = 0;
    let tilled = 0;
    let planted = 0;
    let fertilized = 0;
    let composted = 0;
    let saplingsPlanted = 0;
    let brushCleared = 0;

    // 1. Clear wild grass/brush if we have no seeds yet (using the exact `work.brushTargets` from `planCultivate`)!
    if (work.brushTargets.length > 0) {
      for (const bPos of work.brushTargets) {
        if (signal.aborted) return { status: "interrupted" };
        const b = bot.blockAt(bPos);
        if (!b || !WILD_BRUSH.has(b.name)) continue;
        if (await ensureNear(ctx, bPos, signal, 4.0)) {
          await watched(bot, "break_block", { block: bPos }, () => doBreak(bot, b, signal), signal).catch(() => {});
          brushCleared++;
        }
      }
      if (brushCleared > 0) {
        await collectDrops.run(ctx, undefined, signal).catch(() => {});
      }
    }

    // 2. Harvest any mature crops planned in `work.ripeCrops` and immediately replant on the hydrated farmland!
    for (const cPos of work.ripeCrops) {
      if (signal.aborted) return { status: "interrupted" };
      const cropBlock = bot.blockAt(cPos);
      if (!isMatureCropBlock(cropBlock)) continue;
      const spec = SEED_BY_CROP.get(cropBlock!.name)!;
      if (!(await ensureNear(ctx, cPos, signal, 4.0))) continue;
      await watched(bot, "break_block", { block: cPos }, () => doBreak(bot, cropBlock!, signal), signal).catch(() => {});
      harvested++;
      await sleepFor(120, signal).catch(() => {});
      await collectDrops.run(ctx, undefined, signal).catch(() => {});

      const soil = bot.blockAt(cPos.offset(0, -1, 0));
      const replantSeed = bot.inventory.items().find((i) => i.name === spec.seedItem && i.count > 0);
      if (soil && soil.name === "farmland" && replantSeed) {
        await watched(bot, "equip", {}, () => doEquip(bot, replantSeed), signal).catch(() => {});
        await watched(bot, "place_block", { block: cPos }, () => doPlace(bot, soil, new Vec3(0, 1, 0)), signal).catch(() => {});
        planted++;
      }
    }

    // 3. Irrigate, till soil with `*_hoe`, and plant carried seeds/tubers in rows around `center`!
    const irrigated = work.hasTillableOrPlantable || work.canIrrigateNewPlot || carriedSeeds(bot).length > 0
      ? await ensureFieldIrrigation(ctx, center, signal)
      : false;
    const hoe = bestCarriedHoe(bot);
    if (irrigated && (hoe !== null || scanBlocks(bot, (n) => n === "farmland", 12, 8).length > 0)) {
      for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
          if (signal.aborted) return { status: "interrupted" };
          const seed = carriedSeeds(bot)[0];
          if (!seed && tilled >= 8) break;

          const soilPos = center.offset(dx, 0, dz).floored();
          const soil = bot.blockAt(soilPos);
          if (!soil || soil.name === "water") continue;
          if (!isHydratedSoilAt(bot, soilPos)) continue;

          const abovePos = soilPos.offset(0, 1, 0);
          const above = bot.blockAt(abovePos);
          if (above && WILD_BRUSH.has(above.name) && (await ensureNear(ctx, abovePos, signal, 4.0))) {
            await watched(bot, "break_block", { block: abovePos }, () => doBreak(bot, above, signal), signal).catch(() => {});
            brushCleared++;
          }

          if (TILLABLE_SOIL.has(soil.name) && bot.blockAt(abovePos)?.name === "air") {
            const curHoe = bestCarriedHoe(bot);
            if (curHoe && (await ensureNear(ctx, soilPos, signal, 4.0))) {
              if (bot.heldItem?.name !== curHoe.name) {
                await watched(bot, "equip", {}, () => doEquip(bot, curHoe), signal).catch(() => {});
              }
              await watched(bot, "use_on", { block: soilPos }, () => doUseOnBlock(bot, soil), signal).catch(() => {});
              await sleepFor(80, signal).catch(() => {});
              if (bot.blockAt(soilPos)?.name === "farmland") {
                tilled++;
              }
            }
          }

          const nowSoil = bot.blockAt(soilPos);
          const nowSeed = carriedSeeds(bot)[0];
          if (nowSoil?.name === "farmland" && bot.blockAt(abovePos)?.name === "air" && nowSeed) {
            if (await ensureNear(ctx, soilPos, signal, 4.0)) {
              if (bot.heldItem?.name !== nowSeed.name) {
                await watched(bot, "equip", {}, () => doEquip(bot, nowSeed), signal).catch(() => {});
              }
              await watched(bot, "place_block", { block: abovePos }, () => doPlace(bot, nowSoil, new Vec3(0, 1, 0)), signal).catch(
                () => {},
              );
              await sleepFor(60, signal).catch(() => {});
              if (SEED_BY_CROP.has(bot.blockAt(abovePos)?.name ?? "")) {
                planted++;
              }
            }
          }
        }
      }
    }

    // 4. Recycle surplus organics/seeds above `capitalReserve` in a `composter` -> `bone_meal`!
    const surplusCompostables = bot.inventory.items().filter((i) => {
      if (!COMPOSTABLE_EXTRAS.has(i.name)) return false;
      const reserve = ctx.capitalReserve?.(i.name) ?? (CROP_BY_SEED.has(i.name) ? 8 : 0);
      return i.count > reserve;
    });
    if (surplusCompostables.length > 0) {
      let composterPos = scanBlocks(bot, (n) => n === "composter", 16, 2)[0] ?? null;
      if (!composterPos) {
        const carriedComp = bot.inventory.items().find((i) => i.name === "composter");
        if (carriedComp) {
          composterPos = await doPlaceNearby(bot, carriedComp).catch(() => null);
        }
      }
      if (composterPos && (await ensureNear(ctx, composterPos, signal, 4.0))) {
        for (const item of surplusCompostables) {
          const reserve = ctx.capitalReserve?.(item.name) ?? (CROP_BY_SEED.has(item.name) ? 8 : 0);
          const toFeed = Math.min(8, item.count - reserve);
          for (let k = 0; k < toFeed; k++) {
            const compBlock = bot.blockAt(composterPos);
            if (!compBlock || compBlock.name !== "composter") break;
            const level = Number(compBlock.getProperties?.()?.level ?? compBlock.metadata ?? 0);
            if (level >= 8) {
              await watched(bot, "use_on", { block: composterPos }, () => doUseOnBlock(bot, compBlock), signal).catch(() => {});
              await sleepFor(100, signal).catch(() => {});
              await collectDrops.run(ctx, undefined, signal).catch(() => {});
              break;
            }
            const curStack = bot.inventory.items().find((x) => x.name === item.name && x.count > reserve);
            if (!curStack) break;
            if (bot.heldItem?.name !== curStack.name) {
              await watched(bot, "equip", {}, () => doEquip(bot, curStack), signal).catch(() => {});
            }
            await watched(bot, "use_on", { block: composterPos }, () => doUseOnBlock(bot, compBlock), signal).catch(() => {});
            composted++;
            await sleepFor(60, signal).catch(() => {});
          }
        }
        const finalComp = bot.blockAt(composterPos);
        if (finalComp && Number(finalComp.getProperties?.()?.level ?? finalComp.metadata ?? 0) >= 8) {
          await watched(bot, "use_on", { block: composterPos }, () => doUseOnBlock(bot, finalComp), signal).catch(() => {});
          await collectDrops.run(ctx, undefined, signal).catch(() => {});
        }
      }
    }

    // 5. Apply `bone_meal` fertilizer to immature crops!
    if (carriedCount(bot, "bone_meal") > 0) {
      const youngCrops = scanBlocks(bot, (n) => SEED_BY_CROP.has(n), 14, 12).filter((p) => isImmatureCropBlock(bot.blockAt(p)));
      for (const cPos of youngCrops.slice(0, 4)) {
        const bm = bot.inventory.items().find((i) => i.name === "bone_meal" && i.count > 0);
        const cb = bot.blockAt(cPos);
        if (!bm || !cb || !isImmatureCropBlock(cb)) break;
        if (!(await ensureNear(ctx, cPos, signal, 4.0))) continue;
        if (bot.heldItem?.name !== "bone_meal") {
          await watched(bot, "equip", {}, () => doEquip(bot, bm), signal).catch(() => {});
        }
        await watched(bot, "use_on", { block: cPos }, () => doUseOnBlock(bot, cb), signal).catch(() => {});
        fertilized++;
        await sleepFor(70, signal).catch(() => {});
      }
    }

    // 6. Replant surplus `*_sapling`s into a managed `"woodlot"` strip outside the crop plot!
    const sapling = carriedSaplings(bot).find((s) => s.count > (ctx.capitalReserve?.(s.name) ?? 2));
    if (sapling) {
      for (const offset of [new Vec3(6, 0, 0), new Vec3(6, 0, 3), new Vec3(-6, 0, 0)]) {
        const curSap = carriedSaplings(bot).find((s) => s.name === sapling.name && s.count > 1);
        if (!curSap) break;
        const groundPos = center.plus(offset).floored();
        const ground = bot.blockAt(groundPos);
        const airAbove = bot.blockAt(groundPos.offset(0, 1, 0));
        if (ground && TILLABLE_SOIL.has(ground.name) && airAbove?.name === "air" && (await ensureNear(ctx, groundPos, signal, 4.0))) {
          await watched(bot, "equip", {}, () => doEquip(bot, curSap), signal).catch(() => {});
          await watched(bot, "place_block", { block: groundPos.offset(0, 1, 0) }, () => doPlace(bot, ground, new Vec3(0, 1, 0)), signal).catch(
            () => {},
          );
          if (bot.blockAt(groundPos.offset(0, 1, 0))?.name.endsWith("_sapling")) {
            saplingsPlanted++;
            ctx.sites?.register({
              kind: "woodlot",
              x: groundPos.x,
              y: groundPos.y + 1,
              z: groundPos.z,
              mechanism: curSap.name,
              builtAt: Date.now(),
              lastCheckedAt: Date.now(),
            });
          }
        }
      }
    }

    const totalWork = harvested + tilled + planted + fertilized + composted + saplingsPlanted + brushCleared;
    if (totalWork === 0) {
      return { status: "failed", reason: "no cultivable soil, ripe crops, compostables, or saplings actionable" };
    }

    const now = Date.now();
    const fieldSite = ctx.sites?.register({
      kind: "crop_field",
      x: center.x,
      y: center.y,
      z: center.z,
      mechanism: "irrigated_farmland",
      builtAt: now,
      lastCheckedAt: now,
    });
    if (fieldSite && harvested > 0) {
      ctx.sites?.recordCheck(fieldSite.id, harvested, now);
    }

    return {
      status: "done",
      aimedAt: posId(center),
      changes: {
        harvested,
        tilled,
        planted,
        fertilized,
        composted,
        saplingsPlanted,
        brushCleared,
      },
    };
  },
});
