import { spendableStacks } from "@familiar/minecraft";
// Stage 3 Pillar 1: General Earthwork Site Grading & Declarative Multi-Room Architecture.
// Replaces ad-hoc 1-tile lean-tos with:
//   1. Median-elevation cut-and-fill pad leveling (`computeSiteGradePlan`, `gradeSite` skill) using
//      best carried shovel/pickaxe + earth/stone fill.
//   2. Parametric multi-room floorplan generation & live voxel state-diffing (`planMultiRoomBuilding`,
//      `diffBuildingPlan`, `constructBuilding` skill) supporting durable masonry (`bricks`, `mud_bricks`,
//      `cobblestone`, `terracotta`, `packed_mud`), timber framing (`*_log`), 3+-block walls, `*_slab`/`*_stairs`
//      roofs, hinged `*_door`s, `*_trapdoor` window shutters, indoor hearth/sleeping rooms (`furnace`, `*_bed`,
//      `*_carpet`), and dry granary/cellar rooms (`barrel`, `chest`, `decorated_pot`) — plus automatic breach repair.

import type { Skill } from "@familiar/contracts";
import {
  bestToolForBlock,
  doBreak,
  doEquip,
  doLookAt,
  doPlace,
  doWriteSign,
  isBedBlock,
  isContainer,
  isHearth,
  isTreeLog,
  parseTarget,
  posId,
  sleepFor,
  watched,
  type Block,
  type MinecraftCtx,
} from "@familiar/minecraft";
import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";

type InventoryItem = ReturnType<Bot["inventory"]["items"]>[number];

export type ArchitecturalRole =
  | "earth_fill"
  | "masonry"
  | "framing"
  | "wall"
  | "roof"
  | "door"
  | "shutter"
  | "light"
  | "insulation"
  | "hearth"
  | "bed"
  | "storage"
  | "pot"
  | "banner"
  | "sign";

export type BuildingRole = "household" | "granary";

export interface SiteGradePlan {
  origin: Vec3;
  width: number;
  length: number;
  targetY: number;
  /** Blocks above `targetY` inside the pad footprint to excavate (ordered top-down). */
  cuts: Vec3[];
  /** Positions at or immediately under `targetY` needing solid earth/stone fill (ordered bottom-up). */
  fills: Vec3[];
}

export interface PlannedPlacement {
  pos: Vec3;
  role: ArchitecturalRole;
  phase: number;
  /** Optional second clear tile (e.g. bed head direction) or sign inscription lines. */
  headOffset?: Vec3;
  signLines?: readonly string[];
}

export interface MultiRoomBuildingSpec {
  origin: Vec3;
  width?: number;
  length?: number;
  wallHeight?: number;
  role?: BuildingRole;
  ownerName?: string;
}

export interface MultiRoomBuildingPlan {
  origin: Vec3;
  width: number;
  length: number;
  wallHeight: number;
  role: BuildingRole;
  ownerName?: string;
  entranceDoor: Vec3;
  partitionDoor: Vec3;
  roomACenter: Vec3;
  roomBCenter: Vec3;
  placements: PlannedPlacement[];
}

const FACES = [
  new Vec3(0, 1, 0),
  new Vec3(0, -1, 0),
  new Vec3(1, 0, 0),
  new Vec3(-1, 0, 0),
  new Vec3(0, 0, 1),
  new Vec3(0, 0, -1),
];

const AIR_OR_SOFT = new Set([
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
  "dandelion",
  "poppy",
  "cornflower",
  "oxeye_daisy",
  "azure_bluet",
  "snow",
  "short_dry_grass",
  "tall_dry_grass",
]);

const RAW_NATURAL_TERRAIN = new Set([
  "grass_block",
  "dirt",
  "coarse_dirt",
  "rooted_dirt",
  "podzol",
  "mycelium",
  "mud",
  "clay",
  "sand",
  "red_sand",
  "sandstone",
  "gravel",
  "stone",
  "deepslate",
  "andesite",
  "diorite",
  "granite",
  "tuff",
]);

/** Pure physical/structural role classification for carried building items. */
export function architecturalRolesOf(name: string): Set<ArchitecturalRole> {
  const roles = new Set<ArchitecturalRole>();
  if (!name || name === "air") return roles;

  if (
    name === "dirt" ||
    name === "coarse_dirt" ||
    name === "cobblestone" ||
    name === "cobbled_deepslate" ||
    name === "stone" ||
    name === "packed_mud" ||
    name === "mud_bricks" ||
    name === "bricks"
  ) {
    roles.add("earth_fill");
  }

  if (
    name === "bricks" ||
    name === "mud_bricks" ||
    name.endsWith("stone_bricks") ||
    name === "cobblestone" ||
    name === "cobbled_deepslate" ||
    name === "stone" ||
    name === "terracotta" ||
    (name.endsWith("_terracotta") && !name.endsWith("_glazed_terracotta")) ||
    name === "packed_mud"
  ) {
    roles.add("masonry");
    roles.add("wall");
    roles.add("roof");
  }

  if (isTreeLog(name) || (name.startsWith("stripped_") && name.endsWith("_log")) || name.endsWith("_wood")) {
    roles.add("framing");
    roles.add("wall");
  }

  if (name.endsWith("_planks")) {
    roles.add("wall");
    roles.add("roof");
  }

  if (name.endsWith("_slab") || name.endsWith("_stairs")) {
    roles.add("roof");
  }

  if (name.endsWith("_door") && !name.startsWith("iron_")) {
    roles.add("door");
  }
  if (name.endsWith("_trapdoor") && !name.startsWith("iron_")) {
    roles.add("shutter");
  }
  if (name === "lantern" || name === "torch" || name === "soul_lantern" || name === "soul_torch") {
    roles.add("light");
  }
  if (name.endsWith("_carpet")) {
    roles.add("insulation");
  }
  if (name === "furnace" || name === "smoker" || name === "blast_furnace" || name === "campfire") {
    roles.add("hearth");
  }
  if (isBedBlock(name)) {
    roles.add("bed");
  }
  if (name === "barrel" || name === "chest") {
    roles.add("storage");
  }
  if (name === "decorated_pot") {
    roles.add("pot");
    roles.add("storage");
  }
  if (name.endsWith("_banner")) {
    roles.add("banner");
  }
  if (name.endsWith("_sign") && !name.includes("hanging")) {
    roles.add("sign");
  }
  return roles;
}

function materialQualityRank(role: ArchitecturalRole, name: string): number {
  if (role === "masonry" || role === "wall") {
    if (name === "bricks" || name === "mud_bricks" || name.endsWith("stone_bricks")) return 0;
    if (name === "terracotta" || name.endsWith("_terracotta") || name === "packed_mud") return 1;
    if (name === "cobblestone" || name === "cobbled_deepslate" || name === "stone") return 2;
    if (name.endsWith("_planks")) return 3;
    return 4;
  }
  if (role === "roof") {
    if (name.endsWith("_slab") || name.endsWith("_stairs")) return 0;
    if (name === "bricks" || name === "mud_bricks" || name.endsWith("_planks")) return 1;
    return 2;
  }
  if (role === "earth_fill") {
    if (name === "dirt" || name === "coarse_dirt") return 0;
    if (name === "cobblestone" || name === "cobbled_deepslate" || name === "stone") return 1;
    return 2;
  }
  if (role === "light") {
    return name.includes("lantern") ? 0 : 1;
  }
  if (role === "hearth") {
    return name === "furnace" || name === "smoker" ? 0 : 1;
  }
  if (role === "storage") {
    if (name === "barrel") return 0;
    if (name === "chest") return 1;
    if (name === "decorated_pot") return 2;
  }
  return 0;
}

export function pickCarriedForRole(bot: Bot, role: ArchitecturalRole): InventoryItem | null {
  const matches = spendableStacks(bot)
    .filter((i) => i.count > 0 && architecturalRolesOf(i.name).has(role))
    .sort((a, b) => materialQualityRank(role, a.name) - materialQualityRank(role, b.name) || b.count - a.count);
  if (matches[0]) return matches[0];
  // Graceful structural fallback: framing posts can use masonry/wall if logs ran out; masonry floor can use wall planks.
  if (role === "framing") return pickCarriedForRole(bot, "masonry") ?? pickCarriedForRole(bot, "wall");
  if (role === "masonry") return pickCarriedForRole(bot, "wall");
  return null;
}

function isRawTerrainBlock(b: Block | null): boolean {
  if (!b) return false;
  return RAW_NATURAL_TERRAIN.has(b.name);
}

function isCuttableNaturalObstacle(b: Block | null): boolean {
  if (!b) return false;
  return RAW_NATURAL_TERRAIN.has(b.name) || AIR_OR_SOFT.has(b.name) || isTreeLog(b.name) || b.name.endsWith("_leaves");
}

/**
 * Computes a cut-and-fill earthwork grading plan over `[origin.x .. origin.x + width - 1] x [origin.z .. origin.z + length - 1]`
 * choosing the median natural surface elevation `targetY` to minimize total excavation + fill volume.
 */
export function computeSiteGradePlan(bot: Bot, origin: Vec3, width = 7, length = 5): SiteGradePlan {
  const base = origin.floored();
  const surfaceYs: number[] = [];

  for (let dx = 0; dx < width; dx++) {
    for (let dz = 0; dz < length; dz++) {
      let foundY = base.y;
      for (let dy = 4; dy >= -4; dy--) {
        const b = bot.blockAt(new Vec3(base.x + dx, base.y + dy, base.z + dz));
        if (isRawTerrainBlock(b)) {
          foundY = base.y + dy;
          break;
        }
      }
      surfaceYs.push(foundY);
    }
  }

  surfaceYs.sort((a, b) => a - b);
  const targetY = surfaceYs[Math.floor(surfaceYs.length / 2)] ?? base.y;

  const cuts: Vec3[] = [];
  const fills: Vec3[] = [];

  // Top-down cuts (`targetY + 4` down to `targetY + 1`) so upper blocks are removed before lower ones.
  for (let y = targetY + 4; y >= targetY + 1; y--) {
    for (let dx = 0; dx < width; dx++) {
      for (let dz = 0; dz < length; dz++) {
        const pos = new Vec3(base.x + dx, y, base.z + dz);
        const b = bot.blockAt(pos);
        if (!b || b.name === "air" || b.name === "cave_air" || b.name === "void_air" || b.name === "water") continue;
        // Never excavate already-placed structural masonry, framing, roofs, doors, or fixtures!
        if (!isCuttableNaturalObstacle(b)) continue;
        cuts.push(pos);
      }
    }
  }

  // Bottom-up fills (`targetY - 1` then `targetY`) so surface tiles have solid support underneath.
  for (const y of [targetY - 1, targetY]) {
    for (let dx = 0; dx < width; dx++) {
      for (let dz = 0; dz < length; dz++) {
        const pos = new Vec3(base.x + dx, y, base.z + dz);
        const b = bot.blockAt(pos);
        if (!b || b.boundingBox !== "block") {
          fills.push(pos);
        }
      }
    }
  }

  return {
    origin: new Vec3(base.x, targetY, base.z),
    width,
    length,
    targetY,
    cuts,
    fills,
  };
}

/**
 * Generates a parametric multi-room Neolithic building plan (`width >= 7, length >= 5, wallHeight >= 3`):
 *   - `dy = 0`: durable masonry/plank foundation pad (`origin.y`)
 *   - `dy = 1..wallHeight`: timber-framed corners, durable masonry/plank exterior walls, interior dividing wall
 *     at `partitionX = floor(width / 2)` splitting Room A (living/hearth/bed) from Room B (dry cellar/granary),
 *     2-high exterior doorway (`*_door`), 2-high interior doorway, and shuttered windows (`*_trapdoor`) at `dy = 2`.
 *   - `dy = wallHeight + 1`: weatherproof overhead roof (`*_slab` / `*_stairs` / `*_planks` / masonry), ordered
 *     from wall-supported ridges inward so every roof tile attaches cleanly onto an existing block face.
 *   - Interior furnishings & property markers: `furnace`/`*_bed`/`*_carpet` in Room A (for `"household"`),
 *     `barrel`/`chest`/`decorated_pot` in Room B (and Room A for `"granary"`), interior `lantern`/`torch`,
 *     plus exterior `*_banner` and `*_sign` ownership exogram.
 */
export function planMultiRoomBuilding(spec: MultiRoomBuildingSpec): MultiRoomBuildingPlan {
  const origin = spec.origin.floored();
  const width = Math.max(7, Math.floor(spec.width ?? 7));
  const length = Math.max(5, Math.floor(spec.length ?? 5));
  const wallHeight = Math.max(3, Math.floor(spec.wallHeight ?? 3));
  const role: BuildingRole = spec.role ?? "household";
  const partitionX = Math.floor(width / 2);

  const entranceDoor = origin.offset(1, 1, 0);
  const partitionDoor = origin.offset(partitionX, 1, Math.floor(length / 2));
  const roomACenter = origin.offset(Math.max(1, Math.floor(partitionX / 2)), 1, Math.floor(length / 2));
  const roomBCenter = origin.offset(Math.min(width - 2, partitionX + Math.ceil((width - 1 - partitionX) / 2)), 1, Math.floor(length / 2));

  const windowCoords = new Set<string>([
    `${width - 2},2,0`,
    `1,2,${length - 1}`,
    `${width - 2},2,${length - 1}`,
  ]);

  const placements: PlannedPlacement[] = [];

  // Phase 0: Durable foundation pad (`dy = 0`)
  for (let dx = 0; dx < width; dx++) {
    for (let dz = 0; dz < length; dz++) {
      placements.push({
        pos: origin.offset(dx, 0, dz),
        role: "masonry",
        phase: 0,
      });
    }
  }

  // Phase 1..wallHeight: Framing corners + exterior walls + interior partition wall (`dy = 1..wallHeight`)
  for (let dy = 1; dy <= wallHeight; dy++) {
    for (let dx = 0; dx < width; dx++) {
      for (let dz = 0; dz < length; dz++) {
        const isExterior = dx === 0 || dx === width - 1 || dz === 0 || dz === length - 1;
        const isPartition = dx === partitionX && dz > 0 && dz < length - 1;
        if (!isExterior && !isPartition) continue;

        // Leave 2-high exterior entrance and 2-high interior doorway open!
        if (dx === 1 && dz === 0 && (dy === 1 || dy === 2)) continue;
        if (dx === partitionX && dz === Math.floor(length / 2) && (dy === 1 || dy === 2)) continue;

        // Leave shuttered window embrasures at `dy = 2` (fitted with `*_trapdoor` in Phase 5)
        if (windowCoords.has(`${dx},${dy},${dz}`)) continue;

        const isCorner = (dx === 0 || dx === width - 1) && (dz === 0 || dz === length - 1);
        placements.push({
          pos: origin.offset(dx, dy, dz),
          role: isCorner ? "framing" : "wall",
          phase: dy,
        });
      }
    }
  }

  // Phase 4: Overhead roof (`dy = wallHeight + 1`), ordered by distance to nearest wall top (`dx in {0, partitionX, width-1}` or `dz in {0, length-1}`)
  const roofTiles: { dx: number; dz: number; wallDist: number }[] = [];
  for (let dx = 0; dx < width; dx++) {
    for (let dz = 0; dz < length; dz++) {
      const distX = Math.min(dx, Math.abs(dx - partitionX), width - 1 - dx);
      const distZ = Math.min(dz, length - 1 - dz);
      roofTiles.push({ dx, dz, wallDist: Math.min(distX, distZ) });
    }
  }
  roofTiles.sort((a, b) => a.wallDist - b.wallDist || a.dx - b.dx || a.dz - b.dz);
  for (const tile of roofTiles) {
    placements.push({
      pos: origin.offset(tile.dx, wallHeight + 1, tile.dz),
      // Wall-top spine tiles prefer solid wall/masonry if available so adjacent slabs always have a full-block face!
      role: tile.wallDist === 0 ? "wall" : "roof",
      phase: wallHeight + 1,
    });
  }

  // Phase 5: Hinged door, window shutters (`*_trapdoor`), and interior lighting (`lantern` / `torch`)
  placements.push({
    pos: entranceDoor,
    role: "door",
    phase: wallHeight + 2,
  });
  for (const key of windowCoords) {
    const [dx, dy, dz] = key.split(",").map(Number);
    placements.push({
      pos: origin.offset(dx!, dy!, dz!),
      role: "shutter",
      phase: wallHeight + 2,
    });
  }
  // Light both rooms above `blockLight >= 9` so hostile mobs can never spawn indoors!
  placements.push({
    pos: origin.offset(2, 1, 1),
    role: "light",
    phase: wallHeight + 2,
  });
  placements.push({
    pos: origin.offset(partitionX + 1, 1, 1),
    role: "light",
    phase: wallHeight + 2,
  });

  // Phase 6: Role-specific interior rooms
  if (role === "household") {
    // Room A (`dx = 1..partitionX-1`): indoor hearth (`furnace`), sleeping `*_bed`, and `*_carpet` insulation
    placements.push({
      pos: origin.offset(2, 1, length - 2),
      role: "hearth",
      phase: wallHeight + 3,
    });
    placements.push({
      pos: origin.offset(1, 1, length - 3),
      role: "bed",
      headOffset: new Vec3(0, 0, 1),
      phase: wallHeight + 3,
    });
    placements.push({
      pos: origin.offset(2, 1, Math.floor(length / 2)),
      role: "insulation",
      phase: wallHeight + 3,
    });

    // Room B (`dx = partitionX+1..width-2`): separate dry storage cellar (`barrel`/`chest` + ceramic `decorated_pot`)
    placements.push({
      pos: origin.offset(width - 2, 1, length - 2),
      role: "storage",
      phase: wallHeight + 3,
    });
    placements.push({
      pos: origin.offset(width - 2, 1, 1),
      role: "pot",
      phase: wallHeight + 3,
    });
  } else {
    // Communal Granary: dry multi-vessel storage across both rooms (`barrel`/`chest` + `decorated_pot`s)
    placements.push({
      pos: origin.offset(1, 1, length - 2),
      role: "storage",
      phase: wallHeight + 3,
    });
    placements.push({
      pos: origin.offset(2, 1, length - 2),
      role: "storage",
      phase: wallHeight + 3,
    });
    placements.push({
      pos: origin.offset(width - 2, 1, length - 2),
      role: "storage",
      phase: wallHeight + 3,
    });
    placements.push({
      pos: origin.offset(width - 2, 1, 1),
      role: "pot",
      phase: wallHeight + 3,
    });
  }

  // Phase 7: Exterior property norm markers (`*_banner` + `*_sign` beside front entrance at `dz = -1`)
  const ownerTag = (spec.ownerName ?? "household").toLowerCase();
  const signLines =
    role === "granary"
      ? ["village granary", "shared chest", "seed reserve", "common store"]
      : [`${ownerTag} house`, `${ownerTag} chest`, "private store", "keep rule"];

  placements.push({
    pos: origin.offset(0, 1, -1),
    role: "banner",
    phase: wallHeight + 4,
  });
  placements.push({
    pos: origin.offset(2, 1, -1),
    role: "sign",
    signLines,
    phase: wallHeight + 4,
  });

  return {
    origin,
    width,
    length,
    wallHeight,
    role,
    ...(spec.ownerName ? { ownerName: spec.ownerName } : {}),
    entranceDoor,
    partitionDoor,
    roomACenter,
    roomBCenter,
    placements,
  };
}

/** Checks whether the live block at `p.pos` already satisfies `p.role` (so `diffBuildingPlan` skips intact blocks and detects breaches). */
export function isPlacementSatisfied(bot: Bot, p: PlannedPlacement): boolean {
  const b = bot.blockAt(p.pos);
  if (!b) return false;
  const name = b.name;
  switch (p.role) {
    case "masonry":
    case "earth_fill":
      return b.boundingBox === "block" && name !== "dirt" && name !== "grass_block";
    case "framing":
    case "wall":
      return b.boundingBox === "block";
    case "roof":
      return b.boundingBox === "block" || name.endsWith("_slab") || name.endsWith("_stairs");
    case "door":
      return name.endsWith("_door");
    case "shutter":
      return name.endsWith("_trapdoor") || b.boundingBox === "block";
    case "light":
      return name.includes("torch") || name.includes("lantern");
    case "insulation":
      return name.endsWith("_carpet");
    case "hearth":
      return isHearth(name) || name === "furnace" || name === "smoker" || name === "blast_furnace";
    case "bed":
      return isBedBlock(name);
    case "storage":
      return isContainer(name) || name === "decorated_pot";
    case "pot":
      return name === "decorated_pot" || isContainer(name);
    case "banner":
      return name.endsWith("_banner");
    case "sign":
      return name.endsWith("_sign");
  }
}

/** Returns all unsatisfied placements in deterministic structural build order (`phase` ascending). */
export function diffBuildingPlan(bot: Bot, plan: MultiRoomBuildingPlan): PlannedPlacement[] {
  return plan.placements
    .filter((p) => !isPlacementSatisfied(bot, p))
    .sort((a, b) => a.phase - b.phase);
}

function findAttachFace(bot: Bot, targetPos: Vec3, preferTopFloor = false): { against: Block; face: Vec3 } | null {
  const feet = bot.entity.position.floored();
  if (targetPos.equals(feet) || targetPos.equals(feet.offset(0, 1, 0))) return null;

  if (preferTopFloor) {
    const below = bot.blockAt(targetPos.offset(0, -1, 0));
    if (below && below.boundingBox === "block") {
      return { against: below, face: new Vec3(0, 1, 0) };
    }
  }

  for (const face of FACES) {
    const neighbor = bot.blockAt(targetPos.minus(face));
    if (neighbor && neighbor.boundingBox === "block") {
      return { against: neighbor, face };
    }
  }
  return null;
}

async function moveClearAndWithinReach(ctx: MinecraftCtx, targetPos: Vec3, signal: AbortSignal): Promise<boolean> {
  const { bot } = ctx;
  const feet = bot.entity.position.floored();
  const standingInTarget = targetPos.equals(feet) || targetPos.equals(feet.offset(0, 1, 0));
  const eyeDist = bot.entity.position.offset(0, 1.62, 0).distanceTo(targetPos.offset(0.5, 0.5, 0.5));

  if (!standingInTarget && eyeDist <= 4.1) return true;

  // Pick a nearby standable spot 1.8..3.4m horizontally from `targetPos` that does not overlap `targetPos`.
  let bestSpot: Vec3 | null = null;
  let bestScore = Infinity;
  for (let dx = -3; dx <= 3; dx++) {
    for (let dz = -3; dz <= 3; dz++) {
      const hDist = Math.hypot(dx, dz);
      if (hDist < 1.3 || hDist > 3.4) continue;
      for (const dy of [0, -1, 1, -2, 2]) {
        const cand = new Vec3(targetPos.x + dx, Math.floor(bot.entity.position.y) + dy, targetPos.z + dz);
        if (cand.equals(targetPos) || cand.offset(0, 1, 0).equals(targetPos)) continue;
        const ground = bot.blockAt(cand.offset(0, -1, 0));
        const body0 = bot.blockAt(cand);
        const body1 = bot.blockAt(cand.offset(0, 1, 0));
        if (!ground || ground.boundingBox !== "block") continue;
        if (!body0 || !AIR_OR_SOFT.has(body0.name)) continue;
        if (!body1 || !AIR_OR_SOFT.has(body1.name)) continue;
        const reachDist = cand.offset(0.5, 1.62, 0.5).distanceTo(targetPos.offset(0.5, 0.5, 0.5));
        if (reachDist > 4.2) continue;
        const score = cand.distanceTo(bot.entity.position);
        if (score < bestScore) {
          bestScore = score;
          bestSpot = cand;
        }
      }
    }
  }

  const navSig = AbortSignal.any([signal, AbortSignal.timeout(3_000)]);
  if (bestSpot) {
    await ctx.locomotion.goTo(bestSpot, { range: 1 }, navSig).catch(() => {});
  } else {
    await ctx.locomotion.goTo(targetPos, { range: 3 }, navSig).catch(() => {});
  }

  const nowFeet = bot.entity.position.floored();
  if (targetPos.equals(nowFeet) || targetPos.equals(nowFeet.offset(0, 1, 0))) return false;
  return bot.entity.position.offset(0, 1.62, 0).distanceTo(targetPos.offset(0.5, 0.5, 0.5)) <= 4.6;
}

async function breakWithBestTool(ctx: MinecraftCtx, block: Block, signal: AbortSignal): Promise<boolean> {
  const { bot } = ctx;
  if (signal.aborted || !block.diggable || !bot.canDigBlock(block)) return false;
  const bestTool = bestToolForBlock(bot, block);
  if (bestTool && bot.heldItem?.name !== bestTool.name) {
    await watched(bot, "equip", {}, () => doEquip(bot, bestTool), signal).catch(() => {});
  }
  if (signal.aborted) return false;
  const dig = AbortSignal.any([signal, AbortSignal.timeout(10_000)]);
  await watched(bot, "break_block", { block: block.position }, () => doBreak(bot, block, dig), dig).catch(() => {});
  const after = bot.blockAt(block.position);
  return !dig.aborted && !!after && AIR_OR_SOFT.has(after.name);
}

// A water block can be displaced directly. Digging it waits for a break
// event that never comes. Leave built or unknown obstacles alone.
async function clearForPlacement(ctx: MinecraftCtx, pos: Vec3, foundation: boolean, signal: AbortSignal): Promise<boolean> {
  const block = ctx.bot.blockAt(pos);
  if (!block || signal.aborted) return false;
  if (["air", "void_air", "cave_air", "water"].includes(block.name)) return true;
  if (!AIR_OR_SOFT.has(block.name) && !(foundation && isRawTerrainBlock(block))) return false;
  return breakWithBestTool(ctx, block, signal);
}

async function executePlacement(ctx: MinecraftCtx, p: PlannedPlacement, signal: AbortSignal): Promise<boolean> {
  const { bot } = ctx;
  const item = pickCarriedForRole(bot, p.role);
  if (!item) return false;

  if (!(await moveClearAndWithinReach(ctx, p.pos, signal))) return false;
  if (signal.aborted) return false;

  if (!await clearForPlacement(ctx, p.pos, p.phase === 0, signal)) return false;
  if (p.role === "bed" && p.headOffset && !await clearForPlacement(ctx, p.pos.plus(p.headOffset), false, signal)) return false;
  if (signal.aborted) return false;

  const preferTopFloor =
    p.role === "door" ||
    p.role === "bed" ||
    p.role === "insulation" ||
    p.role === "light" ||
    p.role === "banner" ||
    p.role === "sign" ||
    p.role === "pot" ||
    p.role === "storage" ||
    p.role === "hearth";

  const attach = findAttachFace(bot, p.pos, preferTopFloor);
  if (!attach) return false;

  try {
    if (bot.heldItem?.name !== item.name) {
      await watched(bot, "equip", {}, () => doEquip(bot, item), signal);
    }
    signal.throwIfAborted();
    if (p.role === "bed" && p.headOffset) {
      await doLookAt(bot, p.pos.plus(p.headOffset).offset(0.5, 0.2, 0.5));
    }
    signal.throwIfAborted();
    await watched(bot, "place_block", { block: p.pos }, () => doPlace(bot, attach.against, attach.face, signal), signal);
    await sleepFor(45, signal).catch(() => {});

    signal.throwIfAborted();
    if (p.role === "sign" && p.signLines) {
      const placedSign = bot.blockAt(p.pos);
      if (placedSign && placedSign.name.endsWith("_sign")) {
        await doWriteSign(bot, placedSign, p.signLines.join("\n")).catch(() => {});
      }
    }
    return isPlacementSatisfied(bot, p);
  } catch {
    return false;
  }
}

function parseSiteOrigin(ctx: MinecraftCtx, target: string | undefined): { origin: Vec3; role: BuildingRole; width: number; length: number } {
  let role: BuildingRole = "household";
  let rawTarget = target?.trim() ?? "";
  if (rawTarget.startsWith("granary:")) {
    role = "granary";
    rawTarget = rawTarget.slice("granary:".length);
  } else if (rawTarget === "granary") {
    role = "granary";
    rawTarget = "";
  } else if (rawTarget.startsWith("household:")) {
    role = "household";
    rawTarget = rawTarget.slice("household:".length);
  }

  if (rawTarget) {
    const parsed = parseTarget(rawTarget);
    if (parsed?.kind === "pos") {
      return {
        origin: new Vec3(parsed.x, parsed.y, parsed.z).floored(),
        role,
        width: 7,
        length: 5,
      };
    }
  }

  const anchor = (ctx.base.camp ?? ctx.bot.entity.position).floored();
  return {
    origin: anchor.offset(2, -1, 2),
    role,
    width: 7,
    length: 5,
  };
}

/**
 * `grade_site`: Cut-and-fill earthwork pad grading skill.
 * Excavates bumps above the median pad elevation using the best carried shovel/pickaxe and fills
 * depressions up to grade using carried earth/stone blocks.
 */
export const gradeSite: Skill<MinecraftCtx> = {
  name: "grade_site",
  description:
    "Level an N×M building pad to median terrain elevation by cutting high earth/stone bumps with shovel/pickaxe and filling low spots.",
  parts: ["legs", "hands", "head"],
  demanding: true,

  canRun(ctx, target) {
    const { origin, width, length } = parseSiteOrigin(ctx, target);
    const plan = computeSiteGradePlan(ctx.bot, origin, width, length);
    if (plan.cuts.length > 0) return true;
    return plan.fills.length > 0 && pickCarriedForRole(ctx.bot, "earth_fill") !== null;
  },

  async run(ctx, target, signal) {
    const { origin, width, length } = parseSiteOrigin(ctx, target);
    const plan = computeSiteGradePlan(ctx.bot, origin, width, length);
    let cutCount = 0;
    let fillCount = 0;

    for (const cutPos of plan.cuts) {
      if (signal.aborted) return { status: "interrupted" };
      const b = ctx.bot.blockAt(cutPos);
      if (!b || b.name === "air" || b.name === "cave_air") continue;
      if (!(await moveClearAndWithinReach(ctx, cutPos, signal))) continue;
      if (await breakWithBestTool(ctx, b, signal)) {
        cutCount++;
      }
    }

    for (const fillPos of plan.fills) {
      if (signal.aborted) return { status: "interrupted" };
      const fillItem = pickCarriedForRole(ctx.bot, "earth_fill");
      if (!fillItem) break;
      const b = ctx.bot.blockAt(fillPos);
      if (b && b.boundingBox === "block") continue;
      if (!(await moveClearAndWithinReach(ctx, fillPos, signal))) continue;
      if (!await clearForPlacement(ctx, fillPos, false, signal) || signal.aborted) continue;
      const attach = findAttachFace(ctx.bot, fillPos);
      if (!attach) continue;
      try {
        if (ctx.bot.heldItem?.name !== fillItem.name) {
          await watched(ctx.bot, "equip", {}, () => doEquip(ctx.bot, fillItem), signal);
        }
        signal.throwIfAborted();
        await watched(ctx.bot, "place_block", { block: fillPos }, () => doPlace(ctx.bot, attach.against, attach.face, signal), signal);
        if (ctx.bot.blockAt(fillPos)?.boundingBox === "block") fillCount++;
      } catch {
        // Continue grading remaining tiles
      }
    }

    if (signal.aborted) return { status: "interrupted" };
    if (cutCount === 0 && fillCount === 0 && (plan.cuts.length > 0 || plan.fills.length > 0)) {
      return { status: "failed", reason: "could not cut or fill any pad blocks" };
    }

    return {
      status: "done",
      aimedAt: posId(plan.origin),
      changes: {
        gradedPadY: plan.targetY,
        cuts: cutCount,
        fills: fillCount,
      },
    };
  },
};

/**
 * `construct_building`: Parametric multi-room house / village granary builder & breach repairer.
 * Diffs a declarative 2-room masonry/timber building plan against live world blocks and places
 * missing foundation, framing, 3-high walls, roof slabs/blocks, hinged door, window shutters,
 * indoor lighting, hearth/bed/carpet, dry storage barrels/pots, and ownership sign/banner.
 */
export const constructBuilding: Skill<MinecraftCtx> = {
  name: "construct_building",
  description:
    "Construct, furnish, or repair a multi-room Neolithic house or communal granary (foundation, 3-high walls, roof, door, shutters, hearth/bed, dry cellar, ownership sign).",
  parts: ["legs", "hands", "head"],
  demanding: true,

  materials(ctx, target) {
    // A default site relative to a moving player cannot justify collecting new timber.
    if (!ctx.base.camp && !target?.match(/^(?:(?:household|granary):)?pos:/)) return [];
    const { origin, role, width, length } = parseSiteOrigin(ctx, target);
    const plan = planMultiRoomBuilding({ origin, width, length, wallHeight: 3, role, ownerName: ctx.bot.username });
    const posts = diffBuildingPlan(ctx.bot, plan).filter(p => p.role === "framing" && ctx.bot.blockAt(p.pos)).length;
    // Existing wall blocks can substitute for posts. Ask only for the uncovered frame.
    const alternatives = spendableStacks(ctx.bot).reduce((n, i) => {
      const roles = architecturalRolesOf(i.name);
      return n + (!isTreeLog(i.name) && (roles.has("wall") || roles.has("masonry")) ? i.count : 0);
    }, 0);
    return posts > alternatives ? [{ item: "log", count: posts - alternatives }] : [];
  },

  canRun(ctx, target) {
    const { origin, role, width, length } = parseSiteOrigin(ctx, target);
    const plan = planMultiRoomBuilding({
      origin,
      width,
      length,
      wallHeight: 3,
      role,
      ownerName: ctx.bot.username,
    });
    const missing = diffBuildingPlan(ctx.bot, plan);
    return missing.some((p) => pickCarriedForRole(ctx.bot, p.role) !== null);
  },

  async run(ctx, target, signal) {
    const { origin, role, width, length } = parseSiteOrigin(ctx, target);
    // 1. Clear only raw natural dirt/grass/stone humps protruding above `origin.y`, preserving all built walls!
    for (let y = origin.y + 3; y >= origin.y + 1; y--) {
      for (let dx = 0; dx < width; dx++) {
        for (let dz = 0; dz < length; dz++) {
          if (signal.aborted) return { status: "interrupted" };
          const cutPos = new Vec3(origin.x + dx, y, origin.z + dz);
          const b = ctx.bot.blockAt(cutPos);
          if (b && b.name !== "air" && isRawTerrainBlock(b) && (await moveClearAndWithinReach(ctx, cutPos, signal))) {
            await breakWithBestTool(ctx, b, signal);
          }
        }
      }
    }

    // 2. Diff desired multi-room building against live world and execute available placements in phase order!
    const plan = planMultiRoomBuilding({
      origin,
      width,
      length,
      wallHeight: 3,
      role,
      ownerName: ctx.bot.username,
    });

    let placedCount = 0;
    const placedRoles = new Set<string>();
    const missing = diffBuildingPlan(ctx.bot, plan).filter((p) => pickCarriedForRole(ctx.bot, p.role) !== null);

    // Process phase-by-phase (`0 -> 1 -> ... -> 7`), choosing the nearest unsatisfied placement within the active
    // phase at each step so the builder finishes all blocks in reach before moving!
    const phases = [...new Set(missing.map((p) => p.phase))].sort((a, b) => a - b);
    const MAX_PLACEMENTS_PER_RUN = 65;
    for (const phase of phases) {
      if (signal.aborted || placedCount >= MAX_PLACEMENTS_PER_RUN) break;
      const pool = missing.filter((p) => p.phase === phase);
      while (pool.length > 0 && !signal.aborted && placedCount < MAX_PLACEMENTS_PER_RUN) {
        pool.sort((a, b) => a.pos.distanceTo(ctx.bot.entity.position) - b.pos.distanceTo(ctx.bot.entity.position));
        const next = pool.shift()!;
        if (!pickCarriedForRole(ctx.bot, next.role)) continue;
        if (await executePlacement(ctx, next, signal)) {
          ctx.progress?.(posId(next.pos));
          placedCount++;
          placedRoles.add(next.role);
          ctx.log(`construct_building: placed ${next.role} at (${next.pos.x},${next.pos.y},${next.pos.z}) [${placedCount}]`);
        }
      }
    }

    if (signal.aborted) return { status: "interrupted" };
    if (placedCount === 0) {
      return { status: "failed", reason: "no planned building placements could be completed with carried materials" };
    }

    const remaining = diffBuildingPlan(ctx.bot, plan).length;
    return {
      status: "done",
      aimedAt: posId(plan.origin),
      changes: {
        buildingRole: role,
        placed: placedCount,
        rolesPlaced: [...placedRoles].join(","),
        remainingMissing: remaining,
      },
    };
  },
};
