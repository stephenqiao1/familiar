import { spendableStacks } from "@familiar/minecraft";
import type { Skill } from "@familiar/contracts";
import {
  doBreak,
  doEquip,
  doPlace,
  isContainer,
  isHearth,
  isOre,
  isWorkstation,
  parseTarget,
  posId,
  postureCheck,
  scanBlocks,
  shelterCoverAt,
  sleepFor,
  watched,
  type Block,
  type EncodableBot,
  type MinecraftCtx,
} from "@familiar/minecraft";
import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";

type InventoryItem = ReturnType<Bot["inventory"]["items"]>[number];

const UP = new Vec3(0, 1, 0);
const CARDINALS = [new Vec3(1, 0, 0), new Vec3(-1, 0, 0), new Vec3(0, 0, 1), new Vec3(0, 0, -1)];
const FACES = [new Vec3(0, 1, 0), new Vec3(0, -1, 0), new Vec3(1, 0, 0), new Vec3(-1, 0, 0), new Vec3(0, 0, 1), new Vec3(0, 0, -1)];
const GRAVITY_LOOSE = new Set(["sand", "red_sand", "gravel", "anvil", "chipped_anvil", "damaged_anvil", "sus_sand", "suspicious_sand", "suspicious_gravel"]);
const NON_STRUCTURAL = new Set(["tnt", "magma_block", "cactus", "pumpkin", "carved_pumpkin", "melon", "hay_block", "slime_block", "honey_block", "spawner", "bedrock"]);

const NON_CUBE_SUFFIXES = [
  "_bed",
  "_door",
  "_trapdoor",
  "_fence",
  "_fence_gate",
  "_slab",
  "_stairs",
  "_wall",
  "_pane",
  "_bars",
  "_carpet",
  "_pressure_plate",
  "_button",
  "_sign",
  "_banner",
  "_concrete_powder",
  "_candle",
  "_amethyst_bud",
] as const;

const NON_CUBE_NAMES = new Set([
  "scaffolding",
  "ladder",
  "chain",
  "lantern",
  "soul_lantern",
  "torch",
  "soul_torch",
  "redstone_torch",
  "flower_pot",
  "end_rod",
  "lightning_rod",
  "bell",
  "pointed_dripstone",
]);

function isStructuralBuildingBlock(bot: Bot, name: string): boolean {
  if (!name || GRAVITY_LOOSE.has(name) || NON_STRUCTURAL.has(name) || NON_CUBE_NAMES.has(name)) return false;
  if (NON_CUBE_SUFFIXES.some((s) => name.endsWith(s))) return false;
  if (isWorkstation(name) || isContainer(name) || isHearth(name) || isOre(name)) return false;
  const reg = bot.registry?.blocksByName?.[name];
  return reg?.boundingBox === "block";
}

function structuralMaterialRank(name: string): number {
  if (name.endsWith("_planks") || name === "bricks" || name.endsWith("stone_bricks")) return 0;
  if (name === "cobblestone" || name === "cobbled_deepslate" || name === "stone" || name.endsWith("terracotta")) return 1;
  if (name === "dirt" || name === "coarse_dirt" || name.endsWith("_wood") || name.endsWith("_log")) return 2;
  return 3;
}

function carriedStructuralItems(bot: Bot): InventoryItem[] {
  return spendableStacks(bot)
    .filter((i) => i.count > 0 && isStructuralBuildingBlock(bot, i.name))
    .sort((a, b) => structuralMaterialRank(a.name) - structuralMaterialRank(b.name) || b.count - a.count);
}

function totalStructuralCount(bot: Bot): number {
  return carriedStructuralItems(bot).reduce((s, i) => s + i.count, 0);
}

const SOFT_GROUND_COVER = new Set([
  "air",
  "cave_air",
  "void_air",
  "short_grass",
  "tall_grass",
  "fern",
  "large_fern",
  "dead_bush",
  "bush",
  "leaf_litter",
  "wildflowers",
  "pink_petals",
  "snow",
  "short_dry_grass",
  "tall_dry_grass",
]);

function isEmptyAir(bot: Bot, pos: Vec3): boolean {
  const b = bot.blockAt(pos);
  return b !== null && SOFT_GROUND_COVER.has(b.name);
}

function isSolidBlock(bot: Bot, pos: Vec3): boolean {
  return bot.blockAt(pos)?.boundingBox === "block";
}

function rayHasCoverWithin(bot: Bot, fromHead: Vec3, dir: Vec3, reach = 6): boolean {
  for (let i = 1; i <= reach; i++) {
    if (isSolidBlock(bot, fromHead.plus(dir.scaled(i)))) return true;
  }
  return false;
}

function isStandable2High(bot: Bot, feet: Vec3): boolean {
  return isSolidBlock(bot, feet.offset(0, -1, 0)) && isEmptyAir(bot, feet) && isEmptyAir(bot, feet.offset(0, 1, 0));
}

interface ShelterPlan {
  anchor: Vec3;
  doorDir: Vec3;
  standPos: Vec3;
}

function campFocalPoint(ctx: MinecraftCtx): Vec3 | null {
  if (ctx.base.bed) return ctx.base.bed.floored();
  if (ctx.base.camp) return ctx.base.camp.floored();
  const hearths = scanBlocks(ctx.bot, isHearth, 14, 8);
  return hearths[0]?.floored() ?? null;
}

function hasEntityBlocking(bot: Bot, pos: Vec3): boolean {
  const center = pos.offset(0.5, 0.5, 0.5);
  return Object.values(bot.entities ?? {}).some(
    (e) => e && e !== bot.entity && e.name !== "item" && e.position.distanceTo(center) < 0.95,
  );
}

function canAttachIgnoringBot(bot: Bot, targetPos: Vec3): boolean {
  if (isSolidBlock(bot, targetPos) || hasEntityBlocking(bot, targetPos)) return false;
  for (const face of FACES) {
    const neighbor = bot.blockAt(targetPos.minus(face));
    if (neighbor && neighbor.boundingBox === "block") return true;
  }
  return false;
}

function hasPlaceableShelterWork(bot: Bot, anchor: Vec3, doorDir: Vec3, totalBlocks: number): boolean {
  if (totalBlocks < 1) return false;
  const headPos = anchor.plus(UP);
  const wallDirs = CARDINALS.filter((d) => !d.equals(doorDir));
  for (const dir of wallDirs) {
    if (rayHasCoverWithin(bot, headPos, dir)) continue;
    const foundation = anchor.plus(dir).offset(0, -1, 0);
    const baseWall = anchor.plus(dir);
    const headWall = anchor.plus(dir).offset(0, 1, 0);
    if (canAttachIgnoringBot(bot, foundation) || canAttachIgnoringBot(bot, baseWall) || canAttachIgnoringBot(bot, headWall)) {
      return true;
    }
  }
  if (!rayHasCoverWithin(bot, headPos, UP)) {
    const roofPos = anchor.offset(0, 2, 0);
    if (canAttachIgnoringBot(bot, roofPos)) return true;
    if (totalBlocks >= 2 && wallDirs.some((dir) => canAttachIgnoringBot(bot, anchor.plus(dir).offset(0, 2, 0)))) {
      return true;
    }
  }
  return false;
}

function evaluateAnchor(bot: Bot, anchor: Vec3, focal: Vec3 | null, totalBlocks: number): (ShelterPlan & { score: number }) | null {
  if (!isStandable2High(bot, anchor) || hasEntityBlocking(bot, anchor)) return null;
  const existingCover = shelterCoverAt(bot as unknown as EncodableBot, anchor);
  if (existingCover >= 1) return null;

  // Pick a doorway direction `doorDir` where `standPos = anchor + doorDir` is standable (facing `focal` if present!).
  const candidateDoors = [...CARDINALS].sort((a, b) => {
    if (!focal) return 0;
    const da = anchor.plus(a).distanceTo(focal);
    const db = anchor.plus(b).distanceTo(focal);
    return da - db;
  });

  for (const doorDir of candidateDoors) {
    const standPos = anchor.plus(doorDir);
    if (!isStandable2High(bot, standPos)) continue;
    // Don't block a hearth, workstation, or campmate directly with the back/side walls!
    const headPos = anchor.plus(UP);
    const collidesStation = CARDINALS.filter((d) => !d.equals(doorDir)).some((d) => {
      const wPos = anchor.plus(d);
      const n = bot.blockAt(wPos)?.name ?? "";
      if (isHearth(n) || isWorkstation(n) || isContainer(n) || n.endsWith("_bed") || hasEntityBlocking(bot, wPos)) {
        return true;
      }
      if (!rayHasCoverWithin(bot, headPos, d)) {
        if ((!isSolidBlock(bot, wPos) && !isEmptyAir(bot, wPos)) || (!isSolidBlock(bot, wPos.offset(0, 1, 0)) && !isEmptyAir(bot, wPos.offset(0, 1, 0)))) {
          return true;
        }
      }
      return false;
    });
    if (collidesStation) continue;
    if (!hasPlaceableShelterWork(bot, anchor, doorDir, totalBlocks)) continue;
    const focalBonus = focal ? Math.max(0, 6 - anchor.distanceTo(focal)) * 0.05 : 0;
    const distPenalty = anchor.distanceTo(bot.entity.position) * 0.02;
    return {
      anchor,
      doorDir,
      standPos,
      score: existingCover + focalBonus - distPenalty,
    };
  }
  return null;
}

function chooseShelterPlan(ctx: MinecraftCtx, target: string | undefined): ShelterPlan | null {
  const { bot } = ctx;
  const totalBlocks = totalStructuralCount(bot);
  if (totalBlocks < 1) return null;

  const focal = campFocalPoint(ctx);
  if (target) {
    const parsed = parseTarget(target);
    if (parsed?.kind !== "pos") return null;
    const pos = new Vec3(parsed.x, parsed.y, parsed.z).floored();
    if (pos.distanceTo(bot.entity.position) > 16) return null;
    return evaluateAnchor(bot, pos, focal, totalBlocks);
  }

  const center = focal ?? bot.entity.position.floored();
  const candidates: (ShelterPlan & { score: number })[] = [];

  const herePlan = evaluateAnchor(bot, bot.entity.position.floored(), focal, totalBlocks);
  if (herePlan && (!focal || herePlan.anchor.distanceTo(focal) <= 5)) {
    candidates.push(herePlan);
  }

  for (const dy of [0, -1, 1]) {
    for (let dx = -4; dx <= 4; dx++) {
      for (let dz = -4; dz <= 4; dz++) {
        const dist = Math.hypot(dx, dz);
        if (focal ? dist < 1.8 || dist > 4.5 : dist > 3.5) continue;
        const anchor = center.offset(dx, dy, dz).floored();
        const plan = evaluateAnchor(bot, anchor, focal, totalBlocks);
        if (plan) candidates.push(plan);
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates[0] ?? null;
}

function findAttachFace(bot: Bot, targetPos: Vec3): { against: Block; face: Vec3 } | null {
  if (!isEmptyAir(bot, targetPos)) return null;
  const feet = bot.entity.position.floored();
  if (targetPos.equals(feet) || targetPos.equals(feet.offset(0, 1, 0))) return null;
  for (const face of FACES) {
    const neighbor = bot.blockAt(targetPos.minus(face));
    if (neighbor && neighbor.boundingBox === "block") {
      return { against: neighbor, face };
    }
  }
  return null;
}

async function placeOneAt(bot: Bot, targetPos: Vec3, signal: AbortSignal): Promise<boolean> {
  if (isSolidBlock(bot, targetPos) || hasEntityBlocking(bot, targetPos)) return false;
  const occupant = bot.blockAt(targetPos);
  if (occupant && occupant.name !== "air" && occupant.name !== "cave_air" && occupant.name !== "void_air" && typeof bot.dig === "function") {
    await watched(bot, "break_block", { block: targetPos }, () => doBreak(bot, occupant, signal), signal).catch(() => {});
  }
  const attach = findAttachFace(bot, targetPos);
  if (!attach) return false;
  const item = carriedStructuralItems(bot)[0];
  if (!item) return false;
  const unsafe = postureCheck(bot, "place_block", { kind: "place", at: targetPos, item: item.name });
  if (unsafe) return false;
  try {
    if (bot.heldItem?.name !== item.name) {
      await watched(bot, "equip", {}, () => doEquip(bot, item), signal);
    }
    await watched(bot, "place_block", { block: targetPos }, () => doPlace(bot, attach.against, attach.face), signal);
    await sleepFor(140, signal).catch(() => {});
    return isSolidBlock(bot, targetPos);
  } catch {
    return false;
  }
}

/**
 * General 3D enclosure skill (`build_shelter`): inspects the 4 cardinal windbreak rays + overhead roof ray
 * around a camp anchor (preferring natural cliff/overhang cover already present), leaves 1 doorway open toward
 * the hearth, places missing wall/roof blocks from outside the doorway, and steps inside the sheltered spot.
 */
export const buildShelter: Skill<MinecraftCtx> = {
  name: "build_shelter",
  description:
    "Assemble or repair a sheltered windbreak/lean-to enclosure with a doorway and overhead roof around camp using carried solid blocks.",
  parts: ["legs", "hands", "head"],
  demanding: true,

  work(ctx, target) {
    const plan = chooseShelterPlan(ctx, target);
    if (!plan) return null;
    const { anchor, standPos } = plan;
    return { subject: posId(anchor), effect: "shelter",
      distance: () => ctx.bot.entity.position.distanceTo(standPos),
      valid: () => totalStructuralCount(ctx.bot) > 0 && shelterCoverAt(ctx.bot as unknown as EncodableBot, anchor) < 1 };
  },

  canRun(ctx, target) {
    return chooseShelterPlan(ctx, target) !== null;
  },

  async run(ctx, target, signal) {
    const { bot } = ctx;
    const plan = chooseShelterPlan(ctx, target);
    if (!plan) return { status: "failed", reason: "already sheltered or no structural blocks/clear spot available" };

    const { anchor, doorDir, standPos } = plan;
    const beforeCover = shelterCoverAt(bot as unknown as EncodableBot, anchor);

    // Stand at `standPos` (`1` block outside the doorway) so every wall & roof placement around `anchor`
    // is within `1.1..2.3` blocks reach and 100% clear of the bot's own hitbox!
    if (bot.entity.position.distanceTo(standPos.offset(0.5, 0, 0.5)) > 1.2) {
      const moved = await ctx.locomotion.goTo(standPos, { range: 1 }, signal);
      if (moved.status !== "done" && bot.entity.position.distanceTo(standPos.offset(0.5, 0, 0.5)) > 2.4) {
        return moved;
      }
    }
    if (signal.aborted) return { status: "interrupted" };

    const head = anchor.plus(UP);
    const backDir = doorDir.scaled(-1);
    const wallDirs = CARDINALS.filter((d) => !d.equals(doorDir)).sort((a, b) =>
      (a.equals(backDir) ? 0 : 1) - (b.equals(backDir) ? 0 : 1),
    );

    let placedCount = 0;
    const place = async (pos: Vec3) => {
      if (!await placeOneAt(bot, pos, signal)) return false;
      placedCount++;
      ctx.progress?.(posId(pos));
      return true;
    };

    // 1. Close missing cardinal windbreak rays (`y` base + `y+1` head-height wall) on up to 3 non-doorway sides!
    for (const dir of wallDirs) {
      if (signal.aborted) return { status: "interrupted" };
      if (rayHasCoverWithin(bot, head, dir)) continue;
      if (totalStructuralCount(bot) < 1) break;

      const foundation = anchor.plus(dir).offset(0, -1, 0);
      const baseWall = anchor.plus(dir);
      const headWall = anchor.plus(dir).offset(0, 1, 0);
      if (!isSolidBlock(bot, foundation) && isEmptyAir(bot, foundation)) {
        await place(foundation);
      }
      if (!isSolidBlock(bot, baseWall)) {
        await place(baseWall);
      }
      if (!isSolidBlock(bot, headWall) && totalStructuralCount(bot) >= 1) {
        await place(headWall);
      }
    }

    // 2. Close overhead roof ray (`anchor + (0, 2, 0)`) if still open to the sky!
    if (!signal.aborted && !rayHasCoverWithin(bot, head, UP) && totalStructuralCount(bot) >= 1) {
      const roofPos = anchor.offset(0, 2, 0);
      // Ensure at least 1 adjacent support block at `y+2` (`anchor + dir + (0, 2, 0)`) exists to attach `roofPos` onto!
      if (findAttachFace(bot, roofPos) === null && totalStructuralCount(bot) >= 2) {
        for (const dir of wallDirs) {
          const riserPos = anchor.plus(dir).offset(0, 2, 0);
          if (await place(riserPos)) break;
        }
      }
      if (totalStructuralCount(bot) >= 1) await place(roofPos);
    }

    // 3. Step through the open doorway into the sheltered anchor!
    if (!signal.aborted && bot.entity.position.distanceTo(anchor.offset(0.5, 0, 0.5)) > 0.65) {
      await ctx.locomotion.goTo(anchor, { range: 0 }, signal).catch(() => {});
    }
    await sleepFor(150, signal).catch(() => {});

    const afterCover = shelterCoverAt(bot as unknown as EncodableBot, anchor);
    if (placedCount === 0 && afterCover <= beforeCover) {
      return { status: "failed", reason: "could not place any shelter blocks around anchor" };
    }

    return {
      status: "done",
      aimedAt: posId(anchor),
      changes: {
        shelterPlaced: placedCount,
        shelterCover: afterCover,
        enclosed: afterCover >= 1,
      },
    };
  },
};
