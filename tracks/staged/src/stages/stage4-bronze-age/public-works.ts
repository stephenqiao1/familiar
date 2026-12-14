// Stage 4 Pillar 5: Monumental Public Works (City Walls, Paved Roads, Irrigated Canals, Docks & Rails).
// Uses live voxel state-diffing (`diffPublicWork`) so 1..N bots can collaboratively build and repair
// multi-hour civic infrastructure across restarts and interruptions, syncing progress to the civic ledger.

import type { Skill } from "@familiar/contracts";
import {
  bestToolForBlock,
  doBreak,
  doEquip,
  doPlace,
  doUseOnBlock,
  sleepFor,
  watched,
  type Block,
  type MinecraftCtx,
} from "@familiar/minecraft";
import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";
import { ledgerStoreOf, type LedgerTaskEntry, type PublicWorkKind } from "./ledger.js";

type InventoryItem = ReturnType<Bot["inventory"]["items"]>[number];

export type PublicWorkRole = "masonry" | "paving" | "gate" | "light" | "water" | "canal_bed" | "timber" | "rail";

export interface PublicWorkTile {
  pos: Vec3;
  role: PublicWorkRole;
  phase: number;
  /** Optional vertical air clearance needed above `pos` (e.g. road/gate headroom). */
  clearAbove?: number;
}

export interface PublicWorkBlueprint {
  id: string;
  kind: PublicWorkKind;
  origin: Vec3;
  end?: Vec3;
  radius?: number;
  materialHint: string;
  tiles: PublicWorkTile[];
}

export interface PublicWorkDiff {
  satisfiedCount: number;
  totalCount: number;
  remaining: PublicWorkTile[];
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
  "dandelion",
  "poppy",
  "cornflower",
]);

const MASONRY_BLOCKS = new Set([
  "stone_bricks",
  "mossy_stone_bricks",
  "cracked_stone_bricks",
  "chiseled_stone_bricks",
  "deepslate_bricks",
  "deepslate_tiles",
  "tuff_bricks",
  "bricks",
  "mud_bricks",
  "cut_copper",
  "cut_sandstone",
  "smooth_stone",
  "cobblestone",
  "cobbled_deepslate",
  "stone",
  "packed_mud",
]);

const MAX_TILES_PER_SHIFT = 12;

/** Returns whether an item or placed block satisfies a given `PublicWorkRole`. */
export function matchesPublicWorkRole(role: PublicWorkRole, name: string): boolean {
  switch (role) {
    case "masonry":
    case "canal_bed":
      return (
        MASONRY_BLOCKS.has(name) ||
        name.endsWith("_bricks") ||
        name.endsWith("_terracotta") ||
        name === "terracotta"
      );
    case "paving":
      return (
        name.endsWith("_slab") ||
        name === "dirt_path" ||
        name === "gravel" ||
        MASONRY_BLOCKS.has(name)
      );
    case "gate":
      return name.endsWith("_fence_gate") || name.endsWith("_door");
    case "light":
      return name.includes("lantern") || name.includes("torch") || name === "copper_bulb" || name === "glowstone";
    case "water":
      return name === "water" || name === "water_bucket";
    case "timber":
      return name.endsWith("_planks") || name.endsWith("_log") || name.endsWith("_slab");
    case "rail":
      return name === "rail" || name === "powered_rail" || name === "detector_rail" || name === "activator_rail";
  }
}

function roleQualityRank(role: PublicWorkRole, name: string): number {
  if (role === "masonry" || role === "canal_bed") {
    if (name === "stone_bricks" || name === "bricks" || name === "mud_bricks" || name === "cut_copper") return 0;
    if (name === "deepslate_bricks" || name === "tuff_bricks" || name === "smooth_stone") return 1;
    if (name === "cobblestone" || name === "cobbled_deepslate" || name === "stone") return 2;
    return 3;
  }
  if (role === "paving") {
    if (name === "stone_brick_slab" || name === "smooth_stone_slab" || name === "cobblestone_slab") return 0;
    if (name.endsWith("_slab")) return 1;
    if (MASONRY_BLOCKS.has(name)) return 2;
    return 3;
  }
  if (role === "light") {
    if (name === "copper_bulb" || name.includes("lantern")) return 0;
    return 1;
  }
  if (role === "rail") {
    return name === "rail" ? 0 : 1;
  }
  return 0;
}

export function pickCarriedForPublicWorkRole(bot: Bot, role: PublicWorkRole): InventoryItem | null {
  if (role === "water") {
    return bot.inventory.items().find((i) => i.name === "water_bucket" && i.count > 0) ?? null;
  }
  const matches = bot.inventory
    .items()
    .filter((i) => i.count > 0 && matchesPublicWorkRole(role, i.name))
    .sort((a, b) => roleQualityRank(role, a.name) - roleQualityRank(role, b.name) || b.count - a.count);
  return matches[0] ?? null;
}

function bresenhamLineXZ(from: Vec3, to: Vec3): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = [];
  let x0 = Math.floor(from.x);
  let z0 = Math.floor(from.z);
  const x1 = Math.floor(to.x);
  const z1 = Math.floor(to.z);
  const dx = Math.abs(x1 - x0);
  const dz = Math.abs(z1 - z0);
  const sx = x0 < x1 ? 1 : -1;
  const sz = z0 < z1 ? 1 : -1;
  let err = dx - dz;
  while (true) {
    out.push({ x: x0, z: z0 });
    if (x0 === x1 && z0 === z1) break;
    const e2 = 2 * err;
    if (e2 > -dz) {
      err -= dz;
      x0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      z0 += sz;
    }
  }
  return out;
}

/**
 * Generates a 3-block-high Bronze-Age masonry curtain wall around `origin` with 4 cardinal gate openings
 * and corner/gatepost lanterns (`phase 1`: base course, `phase 2`: upper courses, `phase 3`: gates & lights).
 */
export function planCityWall(origin: Vec3, radius = 10, height = 3, id?: string): PublicWorkBlueprint {
  const c = origin.floored();
  const r = Math.max(4, Math.floor(radius));
  const h = Math.max(2, Math.floor(height));
  const tiles: PublicWorkTile[] = [];
  const seen = new Set<string>();
  const add = (pos: Vec3, role: PublicWorkRole, phase: number, clearAbove?: number) => {
    const k = `${pos.x},${pos.y},${pos.z}`;
    if (seen.has(k)) return;
    seen.add(k);
    tiles.push({ pos, role, phase, ...(clearAbove !== undefined ? { clearAbove } : {}) });
  };

  for (let d = -r; d <= r; d++) {
    const perimeter: [number, number, boolean][] = [
      [c.x + d, c.z - r, d === 0],
      [c.x + d, c.z + r, d === 0],
      [c.x - r, c.z + d, d === 0],
      [c.x + r, c.z + d, d === 0],
    ];
    for (const [x, z, isGate] of perimeter) {
      const isCorner = Math.abs(x - c.x) === r && Math.abs(z - c.z) === r;
      if (isGate) {
        add(new Vec3(x, c.y, z), "gate", 3, 2);
        // Lintels over the 2-block-tall gatehouse opening
        if (h >= 3) add(new Vec3(x, c.y + 2, z), "masonry", 2);
        continue;
      }
      for (let dy = 0; dy < h; dy++) {
        add(new Vec3(x, c.y + dy, z), "masonry", dy === 0 ? 1 : 2);
      }
      if (isCorner) {
        add(new Vec3(x, c.y + h, z), "light", 3);
      }
    }
  }

  return {
    id: id ?? `wall_${c.x}_${c.z}`,
    kind: "wall",
    origin: c,
    radius: r,
    materialHint: "stone_bricks",
    tiles,
  };
}

/**
 * Generates a surveyed paved road deck (`width` blocks wide) from `from` to `to`
 * with roadside lamps every 8 blocks.
 */
export function planPavedRoad(from: Vec3, to: Vec3, width = 3, id?: string): PublicWorkBlueprint {
  const a = from.floored();
  const b = to.floored();
  const half = Math.floor(Math.max(1, width) / 2);
  const centerLine = bresenhamLineXZ(a, b);
  const majorX = Math.abs(b.x - a.x) >= Math.abs(b.z - a.z);
  const tiles: PublicWorkTile[] = [];
  const seen = new Set<string>();
  const add = (pos: Vec3, role: PublicWorkRole, phase: number, clearAbove?: number) => {
    const k = `${pos.x},${pos.y},${pos.z}`;
    if (seen.has(k)) return;
    seen.add(k);
    tiles.push({ pos, role, phase, ...(clearAbove !== undefined ? { clearAbove } : {}) });
  };

  for (let i = 0; i < centerLine.length; i++) {
    const pt = centerLine[i]!;
    for (let w = -half; w <= half; w++) {
      const px = majorX ? pt.x : pt.x + w;
      const pz = majorX ? pt.z + w : pt.z;
      add(new Vec3(px, a.y, pz), "paving", 1, 2);
    }
    if (i > 0 && i % 8 === 0) {
      const lx = majorX ? pt.x : pt.x + half + 1;
      const lz = majorX ? pt.z + half + 1 : pt.z;
      add(new Vec3(lx, a.y + 1, lz), "light", 2);
    }
  }

  return {
    id: id ?? `road_${a.x}_${a.z}`,
    kind: "road",
    origin: a,
    end: b,
    materialHint: "stone_brick_slab",
    tiles,
  };
}

/**
 * Generates a stone-lined irrigated canal from `from` to `to`:
 * `phase 1`: watertight stone bed (`y - 1`) and stone side embankments (`±1` perpendicular),
 * `phase 2`: center `water` channel (`y`).
 */
export function planIrrigatedCanal(from: Vec3, to: Vec3, id?: string): PublicWorkBlueprint {
  const a = from.floored();
  const b = to.floored();
  const centerLine = bresenhamLineXZ(a, b);
  const majorX = Math.abs(b.x - a.x) >= Math.abs(b.z - a.z);
  const tiles: PublicWorkTile[] = [];
  const seen = new Set<string>();
  const add = (pos: Vec3, role: PublicWorkRole, phase: number) => {
    const k = `${pos.x},${pos.y},${pos.z}`;
    if (seen.has(k)) return;
    seen.add(k);
    tiles.push({ pos, role, phase });
  };

  for (const pt of centerLine) {
    // Bed beneath water
    add(new Vec3(pt.x, a.y - 1, pt.z), "canal_bed", 1);
    // Left and right stone retaining banks
    for (const side of [-1, 1] as const) {
      const bx = majorX ? pt.x : pt.x + side;
      const bz = majorX ? pt.z + side : pt.z;
      add(new Vec3(bx, a.y, bz), "masonry", 1);
    }
    // Water channel center
    add(new Vec3(pt.x, a.y, pt.z), "water", 2);
  }

  return {
    id: id ?? `canal_${a.x}_${a.z}`,
    kind: "canal",
    origin: a,
    end: b,
    materialHint: "stone_bricks",
    tiles,
  };
}

/** Generates a timber harbor dock pier extending `+X` from `origin`. */
export function planHarborDock(origin: Vec3, length = 7, width = 3, id?: string): PublicWorkBlueprint {
  const o = origin.floored();
  const half = Math.floor(Math.max(1, width) / 2);
  const tiles: PublicWorkTile[] = [];
  for (let dx = 0; dx < Math.max(3, length); dx++) {
    for (let dz = -half; dz <= half; dz++) {
      tiles.push({ pos: new Vec3(o.x + dx, o.y, o.z + dz), role: "timber", phase: 1, clearAbove: 2 });
    }
  }
  tiles.push({ pos: new Vec3(o.x + Math.max(3, length) - 1, o.y + 1, o.z - half), role: "light", phase: 2 });
  return {
    id: id ?? `dock_${o.x}_${o.z}`,
    kind: "dock",
    origin: o,
    materialHint: "oak_planks",
    tiles,
  };
}

/** Generates a stone-ballasted rail corridor from `from` to `to`. */
export function planRailLine(from: Vec3, to: Vec3, id?: string): PublicWorkBlueprint {
  const a = from.floored();
  const b = to.floored();
  const line = bresenhamLineXZ(a, b);
  const tiles: PublicWorkTile[] = [];
  for (const pt of line) {
    tiles.push({ pos: new Vec3(pt.x, a.y - 1, pt.z), role: "masonry", phase: 1 });
    tiles.push({ pos: new Vec3(pt.x, a.y, pt.z), role: "rail", phase: 2, clearAbove: 2 });
  }
  return {
    id: id ?? `rail_${a.x}_${a.z}`,
    kind: "rail",
    origin: a,
    end: b,
    materialHint: "rail",
    tiles,
  };
}

/** Converts a civic ledger `TASK` entry into its deterministic `PublicWorkBlueprint`. */
export function blueprintFromLedgerTask(task: LedgerTaskEntry): PublicWorkBlueprint {
  const origin = new Vec3(task.origin.x, task.origin.y, task.origin.z);
  const end = task.end ? new Vec3(task.end.x, task.end.y, task.end.z) : origin.offset(16, 0, 0);
  switch (task.workKind) {
    case "wall":
      return planCityWall(origin, task.radius ?? 10, 3, task.id);
    case "road":
      return planPavedRoad(origin, end, 3, task.id);
    case "canal":
      return planIrrigatedCanal(origin, end, task.id);
    case "dock":
      return planHarborDock(origin, 7, 3, task.id);
    case "rail":
      return planRailLine(origin, end, task.id);
  }
}

/**
 * Live voxel state-diff of a `PublicWorkBlueprint` against the Minecraft world.
 * Returns satisfied count, total count, and remaining tiles ordered by phase then proximity.
 */
export function diffPublicWork(bot: Bot, blueprint: PublicWorkBlueprint): PublicWorkDiff {
  const me = bot.entity?.position ?? blueprint.origin;
  const remaining: PublicWorkTile[] = [];
  let satisfiedCount = 0;

  for (const tile of blueprint.tiles) {
    const block = bot.blockAt(tile.pos);
    const ok = block !== null && matchesPublicWorkRole(tile.role, block.name);
    if (ok) {
      satisfiedCount++;
    } else {
      remaining.push(tile);
    }
  }

  remaining.sort((a, b) => a.phase - b.phase || a.pos.distanceTo(me) - b.pos.distanceTo(me));
  return {
    satisfiedCount,
    totalCount: blueprint.tiles.length,
    remaining,
  };
}

function resolveBlueprintForTarget(ctx: MinecraftCtx, target?: string): PublicWorkBlueprint | null {
  const store = ledgerStoreOf(ctx);
  const clean = target?.trim() ?? "";
  const lower = clean.toLowerCase();

  if (lower.startsWith("task:")) {
    const id = clean.slice("task:".length).trim();
    const task = store.openTasks().find((t) => t.id === id);
    if (task) return blueprintFromLedgerTask(task);
  }

  const explicitKind = lower.startsWith("kind:") ? lower.slice("kind:".length).trim() : lower;
  if (explicitKind === "wall" || explicitKind === "road" || explicitKind === "canal" || explicitKind === "dock" || explicitKind === "rail") {
    const matchingTask = store.openTasks().find((t) => t.workKind === explicitKind);
    if (matchingTask) return blueprintFromLedgerTask(matchingTask);
    const origin = (ctx.base.camp ?? ctx.bot.entity.position).floored();
    const end = origin.offset(16, 0, 0);
    if (explicitKind === "wall") return planCityWall(origin);
    if (explicitKind === "road") return planPavedRoad(origin, end);
    if (explicitKind === "canal") return planIrrigatedCanal(origin, end);
    if (explicitKind === "dock") return planHarborDock(origin);
    return planRailLine(origin, end);
  }

  // Default: pick the first open public work task recorded on the civic ledger!
  const firstOpen = store.openTasks()[0];
  if (firstOpen) return blueprintFromLedgerTask(firstOpen);
  return null;
}

function findSupportNeighbor(bot: Bot, targetPos: Vec3): { ref: Block; face: Vec3 } | null {
  const offsets: [number, number, number][] = [
    [0, -1, 0],
    [1, 0, 0],
    [-1, 0, 0],
    [0, 0, 1],
    [0, 0, -1],
    [0, 1, 0],
  ];
  for (const [dx, dy, dz] of offsets) {
    const neighbor = bot.blockAt(targetPos.offset(dx, dy, dz));
    if (neighbor && neighbor.boundingBox === "block") {
      return { ref: neighbor, face: new Vec3(-dx, -dy, -dz) };
    }
  }
  return null;
}

/**
 * Stage 4 Monumental Public Works Skill (`build_public_work`):
 * Collaboratively builds or repairs city walls, paved roads, irrigated canals, docks, and rail lines
 * using live voxel state-diffing (`diffPublicWork`) and updates progress + civic credit in `CivicLedgerStore`.
 */
export const buildPublicWork: Skill<MinecraftCtx> = {
  name: "build_public_work",
  description:
    "Build or repair a multi-hour civic public work (kind:wall|road|canal|dock|rail, task:<id>, or next open ledger task) using carried masonry/slabs/rails/water.",
  parts: ["legs", "hands", "head"],
  demanding: true,

  canRun(ctx, target) {
    const bp = resolveBlueprintForTarget(ctx, target);
    if (!bp) return false;
    const diff = diffPublicWork(ctx.bot, bp);
    if (diff.remaining.length === 0) return false;
    // Check that we carry materials for at least one remaining tile in the current phase
    const activePhase = diff.remaining[0]!.phase;
    return diff.remaining.some(
      (tile) => tile.phase === activePhase && pickCarriedForPublicWorkRole(ctx.bot, tile.role) !== null,
    );
  },

  async run(ctx, target, signal) {
    const { bot } = ctx;
    const bp = resolveBlueprintForTarget(ctx, target);
    if (!bp) return { status: "failed", reason: "no open public work task or kind specified" };

    const store = ledgerStoreOf(ctx);
    let placed = 0;

    for (let step = 0; step < MAX_TILES_PER_SHIFT; step++) {
      if (signal.aborted) return { status: "interrupted" };
      const diff = diffPublicWork(bot, bp);
      if (diff.remaining.length === 0) break;

      const activePhase = diff.remaining[0]!.phase;
      const nextTile = diff.remaining.find(
        (t) => t.phase === activePhase && pickCarriedForPublicWorkRole(bot, t.role) !== null,
      );
      if (!nextTile) break;

      const item = pickCarriedForPublicWorkRole(bot, nextTile.role);
      if (!item) break;

      const walk = await ctx.locomotion.goTo(nextTile.pos, { range: 3 }, signal);
      if (signal.aborted) return { status: "interrupted" };
      if (walk.status !== "done") continue;

      const existing = bot.blockAt(nextTile.pos);
      if (existing && !AIR_OR_SOFT.has(existing.name) && existing.name !== "water") {
        const tool = bestToolForBlock(bot, existing);
        if (tool) await doEquip(bot, tool);
        await watched(bot, "break_block", { block: existing.position }, () => doBreak(bot, existing, signal), signal);
        if (signal.aborted) return { status: "interrupted" };
      }

      if (nextTile.role === "water") {
        const below = bot.blockAt(nextTile.pos.offset(0, -1, 0));
        if (!below) continue;
        await doEquip(bot, item);
        await watched(bot, "use_on", { block: below.position }, () => doUseOnBlock(bot, below), signal);
        placed++;
      } else {
        const support = findSupportNeighbor(bot, nextTile.pos);
        if (!support) continue;
        await doEquip(bot, item);
        await watched(
          bot,
          "place_block",
          { block: nextTile.pos },
          () => doPlace(bot, support.ref, support.face),
          signal,
        );
        placed++;
      }

      await sleepFor(50, signal).catch(() => {});
    }

    const after = diffPublicWork(bot, bp);
    store.updateTaskProgress(bp.id, after.satisfiedCount, after.totalCount);
    if (placed > 0) {
      const creditEarned = Math.max(1, Math.floor(placed / 4));
      store.adjustCredit(bot.username || "Bot", creditEarned, "copper_ingot");
    }

    if (placed === 0 && after.remaining.length > 0) {
      return {
        status: "failed",
        reason: `could not place any tiles for ${bp.id} (${after.satisfiedCount}/${after.totalCount})`,
      };
    }

    return {
      status: "done",
      changes: {
        publicWork: bp.id,
        placed,
        progress: `${after.satisfiedCount}/${after.totalCount}`,
      },
    };
  },
};
