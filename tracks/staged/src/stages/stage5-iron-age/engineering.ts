// Stage 5 Pillar 2: Classical Mechanics, Hydraulic Concrete & 3D Structural Engineering (`engineer_monument`).
// Parametric 3D arched aqueducts, hemispherical Pantheon domes (with cardinal portals & oculus),
// Pharos lighthouses on hydraulic concrete (`*_concrete`) foundations with `daylight_detector` + `redstone_lamp`
// beacons, and gravity/winch classical machines (`hopper` auto-foundries & `piston` + `lever` portcullis gates).

import { definePlannedSkill, type Skill } from "@familiar/contracts";
import {
  bestToolForBlock,
  carriedCount,
  doBreak,
  doEquip,
  doPlace,
  doUseOnBlock,
  scanBlocks,
  watched,
  type Block,
  type MinecraftCtx,
} from "@familiar/minecraft";
import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";

export type ClassicalWorkKind = "aqueduct" | "dome" | "lighthouse" | "auto_foundry" | "piston_gate";

export type ClassicalTileRole =
  | "concrete"
  | "masonry"
  | "arch_voussoir"
  | "water_source"
  | "iron_grate"
  | "hopper_mech"
  | "blast_core"
  | "storage_box"
  | "piston_mech"
  | "lever_ctrl"
  | "beacon_lamp"
  | "daylight_sensor";

export interface ClassicalTile {
  pos: Vec3;
  role: ClassicalTileRole;
  phase: number;
  clearAbove?: number;
}

export interface ClassicalBlueprint {
  id: string;
  kind: ClassicalWorkKind;
  origin: Vec3;
  end?: Vec3;
  radius?: number;
  height?: number;
  tiles: ClassicalTile[];
}

export interface ClassicalWorkDiff {
  satisfiedCount: number;
  totalCount: number;
  unhydratedConcrete: Vec3[];
  remaining: ClassicalTile[];
}

const AIR_OR_SOFT = new Set([
  "air",
  "cave_air",
  "void_air",
  "short_grass",
  "tall_grass",
  "fern",
  "large_fern",
  "dead_bush",
  "snow",
]);

const MASONRY_BLOCKS = new Set([
  "stone_bricks",
  "chiseled_stone_bricks",
  "cracked_stone_bricks",
  "mossy_stone_bricks",
  "bricks",
  "polished_andesite",
  "polished_diorite",
  "polished_granite",
  "smooth_stone",
  "quartz_block",
  "quartz_bricks",
  "cobblestone",
]);

const ARCH_VOUSSOIR_BLOCKS = new Set([
  "stone_brick_stairs",
  "brick_stairs",
  "quartz_stairs",
  "cobblestone_stairs",
  "stone_brick_slab",
  "brick_slab",
  ...MASONRY_BLOCKS,
]);

export function isHydraulicConcreteBlock(name: string): boolean {
  return name.endsWith("_concrete");
}

export function isConcretePowderBlock(name: string): boolean {
  return name.endsWith("_concrete_powder");
}

export function matchesClassicalRole(blockName: string, role: ClassicalTileRole): boolean {
  switch (role) {
    case "concrete":
      return isHydraulicConcreteBlock(blockName) || MASONRY_BLOCKS.has(blockName);
    case "masonry":
      return MASONRY_BLOCKS.has(blockName) || isHydraulicConcreteBlock(blockName);
    case "arch_voussoir":
      return ARCH_VOUSSOIR_BLOCKS.has(blockName);
    case "water_source":
      return blockName === "water";
    case "iron_grate":
      return blockName === "iron_bars" || blockName === "chain" || blockName.endsWith("_wall");
    case "hopper_mech":
      return blockName === "hopper";
    case "blast_core":
      return blockName === "blast_furnace" || blockName === "furnace";
    case "storage_box":
      return blockName === "chest" || blockName === "barrel";
    case "piston_mech":
      return blockName === "piston" || blockName === "sticky_piston";
    case "lever_ctrl":
      return blockName === "lever" || blockName.endsWith("_button");
    case "beacon_lamp":
      return blockName === "redstone_lamp" || blockName === "campfire" || blockName === "lantern" || blockName === "sea_lantern";
    case "daylight_sensor":
      return blockName === "daylight_detector";
  }
}

/**
 * Deductive pre-calculation: computes the exact Bill of Materials by structural role for any 3D classical blueprint
 * before construction starts (used by Academy geometric treatises and planner logistics).
 */
export function computeClassicalBillOfMaterials(blueprint: ClassicalBlueprint): Record<ClassicalTileRole, number> {
  const counts: Record<ClassicalTileRole, number> = {
    concrete: 0,
    masonry: 0,
    arch_voussoir: 0,
    water_source: 0,
    iron_grate: 0,
    hopper_mech: 0,
    blast_core: 0,
    storage_box: 0,
    piston_mech: 0,
    lever_ctrl: 0,
    beacon_lamp: 0,
    daylight_sensor: 0,
  };
  for (const tile of blueprint.tiles) {
    counts[tile.role] += 1;
  }
  return counts;
}

/**
 * 1. Elevated Arched Roman Aqueduct:
 * Piers every `pierSpacing` blocks, stepped `arch_voussoir` spans between piers,
 * an elevated masonry water trough (`clearAbove: 1`) with side parapets, and a head water source.
 */
export function planArchedAqueduct(
  id: string,
  origin: Vec3,
  end: Vec3,
  pierSpacing = 6,
  deckHeight = 4,
): ClassicalBlueprint {
  const o = origin.floored();
  const e = end.floored();
  const alongX = Math.abs(e.x - o.x) >= Math.abs(e.z - o.z);
  const length = Math.max(pierSpacing, alongX ? Math.abs(e.x - o.x) : Math.abs(e.z - o.z));
  const stepSign = (alongX ? e.x - o.x : e.z - o.z) >= 0 ? 1 : -1;
  const span = Math.max(4, pierSpacing);
  const deckY = o.y + Math.max(3, deckHeight);

  const at = (u: number, y: number, lat: number): Vec3 =>
    alongX ? new Vec3(o.x + u * stepSign, y, o.z + lat) : new Vec3(o.x + lat, y, o.z + u * stepSign);

  const tiles: ClassicalTile[] = [];
  const seen = new Set<string>();
  const push = (pos: Vec3, role: ClassicalTileRole, phase: number, clearAbove?: number) => {
    const k = `${pos.x},${pos.y},${pos.z}`;
    if (seen.has(k)) return;
    seen.add(k);
    tiles.push({ pos, role, phase, ...(clearAbove ? { clearAbove } : {}) });
  };

  for (let u = 0; u <= length; u++) {
    const mod = u % span;
    const isPier = mod === 0 || u === length;

    if (isPier) {
      // Hydraulic concrete footing + vertical masonry pier up to the arch springings
      push(at(u, o.y, 0), "concrete", 1);
      for (let y = o.y + 1; y < deckY; y++) {
        push(at(u, y, 0), "masonry", 1);
      }
    } else {
      // Semicircular/stepped arch rise from adjacent piers toward the crown under the deck
      const distToNearestPier = Math.min(mod, span - mod);
      const archY = Math.min(deckY - 1, o.y + 1 + distToNearestPier);
      push(at(u, archY, 0), "arch_voussoir", 2);
    }

    // Elevated water channel floor + twin side parapets
    push(at(u, deckY, 0), "masonry", 3, 1);
    push(at(u, deckY + 1, -1), "masonry", 4);
    push(at(u, deckY + 1, 1), "masonry", 4);
  }

  // Headspring water source inside the elevated channel at u = 0
  push(at(0, deckY + 1, 0), "water_source", 5);

  return { id, kind: "aqueduct", origin: o, end: e, height: deckHeight, tiles };
}

/**
 * 2. Classical Hemispherical Pantheon Dome:
 * Parametric 3D voxel shell (`r - 0.6 <= d <= r + 0.5`) over a hydraulic concrete ring foundation,
 * with 4 cardinal arched portals and an open zenith oculus.
 */
export function planClassicalDome(id: string, center: Vec3, radius = 4): ClassicalBlueprint {
  const c = center.floored();
  const r = Math.max(3, Math.min(8, Math.round(radius)));
  const tiles: ClassicalTile[] = [];

  for (let dy = 0; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (dist < r - 0.6 || dist > r + 0.5) continue;

        // Open zenith oculus at the crown
        if (dy === r && dx === 0 && dz === 0) continue;

        // 4 cardinal arched portals (2 blocks high at ground & +1)
        const isCardinalPortal =
          dy <= 1 && ((dx === 0 && Math.abs(dz) === r) || (dz === 0 && Math.abs(dx) === r));
        if (isCardinalPortal) continue;

        const pos = c.offset(dx, dy, dz);
        const role: ClassicalTileRole = dy === 0 ? "concrete" : dy === 2 && (dx === 0 || dz === 0) ? "arch_voussoir" : "masonry";
        tiles.push({ pos, role, phase: dy + 1 });
      }
    }
  }

  return { id, kind: "dome", origin: c, radius: r, tiles };
}

/**
 * 3. Pharos Coastal Lighthouse:
 * 3×3 hydraulic `concrete` breakwater foundation, masonry tower shaft, iron parapet balcony,
 * and automatic nocturnal beacon (`redstone_lamp` + `daylight_detector`).
 */
export function planPharosLighthouse(id: string, origin: Vec3, height = 7): ClassicalBlueprint {
  const o = origin.floored();
  const h = Math.max(5, Math.min(14, Math.round(height)));
  const tiles: ClassicalTile[] = [];

  // Phase 1: 3×3 hydraulic concrete pier base
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      tiles.push({ pos: o.offset(dx, 0, dz), role: "concrete", phase: 1 });
    }
  }

  // Phase 2: Hollow 3×3 masonry shaft (with south doorway at dy=1..2)
  for (let dy = 1; dy < h - 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (dx === 0 && dz === 0) continue; // interior shaft
        if (dy <= 2 && dx === 0 && dz === 1) continue; // entrance doorway
        tiles.push({ pos: o.offset(dx, dy, dz), role: "masonry", phase: 2 });
      }
    }
  }

  // Phase 3: Lantern deck & iron grate parapet
  const deckY = h - 1;
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      tiles.push({ pos: o.offset(dx, deckY, dz), role: "masonry", phase: 3 });
      if (dx !== 0 || dz !== 0) {
        tiles.push({ pos: o.offset(dx, deckY + 1, dz), role: "iron_grate", phase: 4 });
      }
    }
  }

  // Phase 5: Nocturnal redstone beacon + daylight sensor crown
  tiles.push({ pos: o.offset(0, deckY + 1, 0), role: "beacon_lamp", phase: 5 });
  tiles.push({ pos: o.offset(0, deckY + 2, 0), role: "daylight_sensor", phase: 6 });

  return { id, kind: "lighthouse", origin: o, height: h, tiles };
}

/**
 * 4. Classical Mechanical Contraptions:
 * - `"auto_foundry"`: Gravity-fed `hopper` + `blast_furnace` + output `chest` pipeline.
 * - `"piston_gate"`: Mechanical `piston` + `lever` + `iron_bars` portcullis gate.
 */
export function planClassicalMechanism(
  id: string,
  origin: Vec3,
  kind: "auto_foundry" | "piston_gate",
): ClassicalBlueprint {
  const o = origin.floored();
  if (kind === "auto_foundry") {
    return {
      id,
      kind: "auto_foundry",
      origin: o,
      tiles: [
        { pos: o.offset(0, 0, 0), role: "storage_box", phase: 1 },
        { pos: o.offset(0, 1, 0), role: "hopper_mech", phase: 2 },
        { pos: o.offset(0, 2, 0), role: "blast_core", phase: 3 },
        { pos: o.offset(0, 3, 0), role: "hopper_mech", phase: 4 },
      ],
    };
  }
  return {
    id,
    kind: "piston_gate",
    origin: o,
    tiles: [
      { pos: o.offset(-1, 0, 0), role: "masonry", phase: 1 },
      { pos: o.offset(-1, 1, 0), role: "masonry", phase: 1 },
      { pos: o.offset(-1, 2, 0), role: "masonry", phase: 1 },
      { pos: o.offset(1, 0, 0), role: "masonry", phase: 1 },
      { pos: o.offset(1, 1, 0), role: "masonry", phase: 1 },
      { pos: o.offset(1, 2, 0), role: "masonry", phase: 1 },
      { pos: o.offset(0, 2, 0), role: "piston_mech", phase: 2 },
      { pos: o.offset(0, 1, 0), role: "iron_grate", phase: 3 },
      { pos: o.offset(-1, 1, 1), role: "lever_ctrl", phase: 4 },
    ],
  };
}

/**
 * Live voxel diffing for 3D classical engineering works, including detecting placed
 * `*_concrete_powder` blocks waiting for hydraulic water hydration into solid `*_concrete`.
 */
export function diffClassicalWork(bot: Bot, blueprint: ClassicalBlueprint): ClassicalWorkDiff {
  let satisfiedCount = 0;
  const unhydratedConcrete: Vec3[] = [];
  const remaining: ClassicalTile[] = [];

  for (const tile of blueprint.tiles) {
    const block = bot.blockAt(tile.pos);
    const name = block?.name ?? "air";
    if (tile.role === "concrete" && isConcretePowderBlock(name)) {
      unhydratedConcrete.push(tile.pos);
      continue;
    }
    let ok = matchesClassicalRole(name, tile.role);
    if (ok && tile.clearAbove) {
      for (let dy = 1; dy <= tile.clearAbove; dy++) {
        const above = bot.blockAt(tile.pos.offset(0, dy, 0));
        if (above && !AIR_OR_SOFT.has(above.name) && above.name !== "water") {
          ok = false;
          break;
        }
      }
    }
    if (ok) satisfiedCount++;
    else remaining.push(tile);
  }

  remaining.sort((a, b) => a.phase - b.phase || a.pos.y - b.pos.y);
  return { satisfiedCount, totalCount: blueprint.tiles.length, unhydratedConcrete, remaining };
}

export function pickItemForClassicalRole(bot: Bot, role: ClassicalTileRole): string | null {
  const items = bot.inventory.items();
  const find = (pred: (name: string) => boolean) => items.find((i) => i.count > 0 && pred(i.name))?.name ?? null;

  switch (role) {
    case "concrete":
      return (
        find(isHydraulicConcreteBlock) ??
        find(isConcretePowderBlock) ??
        find((n) => MASONRY_BLOCKS.has(n))
      );
    case "masonry":
      return find((n) => MASONRY_BLOCKS.has(n)) ?? find(isHydraulicConcreteBlock);
    case "arch_voussoir":
      return find((n) => n.endsWith("_brick_stairs") || n === "quartz_stairs") ?? find((n) => ARCH_VOUSSOIR_BLOCKS.has(n));
    case "water_source":
      return find((n) => n === "water_bucket");
    case "iron_grate":
      return find((n) => n === "iron_bars" || n === "chain" || n.endsWith("_wall"));
    case "hopper_mech":
      return find((n) => n === "hopper");
    case "blast_core":
      return find((n) => n === "blast_furnace" || n === "furnace");
    case "storage_box":
      return find((n) => n === "barrel" || n === "chest");
    case "piston_mech":
      return find((n) => n === "sticky_piston" || n === "piston");
    case "lever_ctrl":
      return find((n) => n === "lever" || n.endsWith("_button"));
    case "beacon_lamp":
      return find((n) => n === "redstone_lamp" || n === "lantern" || n === "campfire" || n === "sea_lantern");
    case "daylight_sensor":
      return find((n) => n === "daylight_detector");
  }
}

export interface ClassicalRegistryPort {
  blueprints(): readonly ClassicalBlueprint[];
}

const classicalRegistryByCtx = new WeakMap<MinecraftCtx, ClassicalRegistryPort>();

export function attachClassicalRegistry(ctx: MinecraftCtx, registry: ClassicalRegistryPort): void {
  classicalRegistryByCtx.set(ctx, registry);
}

export type EngineeringActionPlan =
  | { kind: "hydrate_concrete"; powderPos: Vec3 }
  | { kind: "build_tile"; blueprint: ClassicalBlueprint; tile: ClassicalTile; itemName: string };

function defaultCampBlueprint(ctx: MinecraftCtx, target?: string): ClassicalBlueprint[] {
  const reg = classicalRegistryByCtx.get(ctx);
  if (reg && reg.blueprints().length > 0) {
    const all = [...reg.blueprints()];
    if (target) {
      const hit = all.filter((b) => b.id === target || b.kind === target);
      if (hit.length > 0) return hit;
    }
    return all;
  }
  const anchor = (ctx.base.camp ?? ctx.base.chest ?? ctx.bot.entity.position).floored();
  if (target === "aqueduct") {
    return [planArchedAqueduct("aqueduct-main", anchor.offset(8, 0, 0), anchor.offset(20, 0, 0), 6, 4)];
  }
  if (target === "dome") {
    return [planClassicalDome("dome-forum", anchor.offset(10, 0, 10), 4)];
  }
  if (target === "lighthouse") {
    return [planPharosLighthouse("pharos-1", anchor.offset(-10, 0, -10), 7)];
  }
  if (target === "piston_gate") {
    return [planClassicalMechanism("gate-1", anchor.offset(0, 0, 7), "piston_gate")];
  }
  if (target === "auto_foundry") {
    return [planClassicalMechanism("foundry-1", anchor.offset(4, 0, -4), "auto_foundry")];
  }
  // Auto-discover actionable mechanical foundry or monument when carrying dedicated Stage 5 components
  const candidates: ClassicalBlueprint[] = [];
  if (carriedCount(ctx.bot, (n) => n === "hopper" || n === "blast_furnace") > 0) {
    candidates.push(planClassicalMechanism("foundry-1", anchor.offset(4, 0, -4), "auto_foundry"));
  }
  if (carriedCount(ctx.bot, (n) => n === "piston" || n === "sticky_piston") > 0) {
    candidates.push(planClassicalMechanism("gate-1", anchor.offset(0, 0, 7), "piston_gate"));
  }
  if (carriedCount(ctx.bot, (n) => isHydraulicConcreteBlock(n) || isConcretePowderBlock(n) || n === "redstone_lamp") > 0) {
    candidates.push(planPharosLighthouse("pharos-1", anchor.offset(-10, 0, -10), 7));
  }
  return candidates;
}

export function planEngineerMonument(ctx: MinecraftCtx, target?: string): EngineeringActionPlan | null {
  const { bot } = ctx;

  // 1. Hydrate any nearby unhydrated `*_concrete_powder` into solid Roman hydraulic concrete if carrying `water_bucket`:
  if (carriedCount(bot, (n) => n === "water_bucket") > 0) {
    const powders = scanBlocks(bot, isConcretePowderBlock, 16, 16);
    if (powders.length > 0) {
      return { kind: "hydrate_concrete", powderPos: powders[0]! };
    }
  }

  // 2. Advance the next phase-ordered voxel tile on an active classical blueprint:
  for (const bp of defaultCampBlueprint(ctx, target)) {
    const diff = diffClassicalWork(bot, bp);
    if (diff.unhydratedConcrete.length > 0 && carriedCount(bot, (n) => n === "water_bucket") > 0) {
      return { kind: "hydrate_concrete", powderPos: diff.unhydratedConcrete[0]! };
    }
    for (const tile of diff.remaining) {
      const itemName = pickItemForClassicalRole(bot, tile.role);
      if (itemName) {
        return { kind: "build_tile", blueprint: bp, tile, itemName };
      }
    }
  }

  return null;
}

const ADJ_OFFSETS = [
  new Vec3(0, -1, 0),
  new Vec3(1, 0, 0),
  new Vec3(-1, 0, 0),
  new Vec3(0, 0, 1),
  new Vec3(0, 0, -1),
  new Vec3(0, 1, 0),
] as const;

function findReferenceFace(bot: Bot, targetPos: Vec3): { refBlock: Block; faceVec: Vec3 } | null {
  for (const off of ADJ_OFFSETS) {
    const refPos = targetPos.plus(off);
    const b = bot.blockAt(refPos);
    if (b && !AIR_OR_SOFT.has(b.name) && b.name !== "water") {
      return { refBlock: b, faceVec: new Vec3(-off.x, -off.y, -off.z) };
    }
  }
  return null;
}

export const engineerMonument: Skill<MinecraftCtx> = definePlannedSkill<MinecraftCtx, EngineeringActionPlan>({
  name: "engineer_monument",
  description:
    "Construct classical 3D engineering works and machines: arched aqueducts, hemispherical domes, concrete Pharos lighthouses, hopper auto-foundries, piston gates, and hydraulic concrete hydration (target: aqueduct|dome|lighthouse|auto_foundry|piston_gate).",
  parts: ["legs", "hands", "head"],
  long: true,
  demanding: true,
  effects: { inventory: "both", movesAgent: true, world: true, terminates: true },
  emptyReason: "no unhydrated concrete powder or classical blueprint tile matches carried materials",

  whyBlocked(ctx, target) {
    if (planEngineerMonument(ctx, target) !== null) return null;
    return "missing classical construction materials (stone_bricks, concrete/concrete_powder, water_bucket, hopper, piston, or redstone_lamp)";
  },

  plan: planEngineerMonument,

  execute: (ctx, plan, _target, signal) =>
    watched(
      ctx.bot,
      "engineer_monument",
      {},
      async () => {
      const { bot } = ctx;
      if (signal.aborted) return { status: "interrupted" };

      if (plan.kind === "hydrate_concrete") {
        if (bot.entity.position.distanceTo(plan.powderPos.offset(0.5, 0.5, 0.5)) > 3.6) {
          const nav = await ctx.locomotion.goTo(plan.powderPos.offset(0.5, 0, 0.5), { range: 2.5 }, signal);
          if (nav.status !== "done") return { status: "failed", reason: "could not reach concrete_powder to hydrate" };
        }
        const block = bot.blockAt(plan.powderPos);
        const waterBucket = bot.inventory.items().find((i) => i.name === "water_bucket");
        if (!block || !waterBucket) return { status: "failed", reason: "missing concrete_powder or water_bucket" };
        await doEquip(bot, waterBucket);
        await doUseOnBlock(bot, block);
        // Scoop the water source back up if an empty bucket remains so hydration doesn't flood camp
        const emptyBucket = bot.inventory.items().find((i) => i.name === "bucket");
        const waterBlock = bot.blockAt(plan.powderPos.offset(0, 1, 0));
        if (emptyBucket && waterBlock?.name === "water") {
          await doEquip(bot, emptyBucket);
          await doUseOnBlock(bot, waterBlock);
        }
        ctx.log(`engineer_monument: hydrated Roman hydraulic concrete at ${plan.powderPos}`);
        return { status: "done", changes: { engineeringKind: "hydrate_concrete", at: `${plan.powderPos.x},${plan.powderPos.y},${plan.powderPos.z}` } };
      }

      const { blueprint, tile, itemName } = plan;
      if (bot.entity.position.distanceTo(tile.pos.offset(0.5, 0.5, 0.5)) > 3.8) {
        const nav = await ctx.locomotion.goTo(tile.pos.offset(0.5, 0, 0.5), { range: 2.8 }, signal);
        if (nav.status !== "done") {
          return { status: "failed", reason: `could not reach monument tile ${tile.pos}` };
        }
      }
      if (signal.aborted) return { status: "interrupted" };

      // Clear obstructing natural earth/foliage at tile.pos if needed
      const existing = bot.blockAt(tile.pos);
      if (existing && !AIR_OR_SOFT.has(existing.name) && existing.name !== "water" && !matchesClassicalRole(existing.name, tile.role)) {
        const tool = bestToolForBlock(bot, existing);
        if (tool) await doEquip(bot, tool);
        await doBreak(bot, existing, signal);
      }

      const item = bot.inventory.items().find((i) => i.name === itemName);
      if (!item) return { status: "failed", reason: `no longer carrying ${itemName}` };
      await doEquip(bot, item);

      if (tile.role === "water_source") {
        const below = bot.blockAt(tile.pos.offset(0, -1, 0));
        if (!below) return { status: "failed", reason: "no aqueduct channel floor below water source" };
        await doUseOnBlock(bot, below);
      } else {
        const ref = findReferenceFace(bot, tile.pos);
        if (!ref) return { status: "failed", reason: `no structural support face adjacent to ${tile.pos}` };
        await doPlace(bot, ref.refBlock, ref.faceVec);
      }

      const afterDiff = diffClassicalWork(bot, blueprint);
      ctx.log(
        `engineer_monument: placed ${itemName} (${tile.role}) for ${blueprint.kind} "${blueprint.id}" (${afterDiff.satisfiedCount}/${afterDiff.totalCount})`,
      );
      return {
        status: "done",
        changes: {
          engineeringKind: blueprint.kind,
          blueprintId: blueprint.id,
          role: tile.role,
          placedItem: itemName,
          satisfied: afterDiff.satisfiedCount,
          total: afterDiff.totalCount,
        },
      };
    },
      signal,
    ),
});
