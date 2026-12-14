// Authentic Minecraft 1.21 Chunk Face Mesher + Smooth Vertex Ambient Occlusion (AO) + Non-Cube Block Models.
// Builds 3 GPU vertex buffers (`opaque`, `cutout`, `translucent`) with `10` floats per vertex:
//   [x, y, z, nx, ny, nz, atlasU, atlasV, shadeAo, emissive]

import { ATLAS_GRID, T } from "./mc-atlas.js";

const STATE_CACHE = new Map();

export function parseBlockState(raw) {
  let hit = STATE_CACHE.get(raw);
  if (hit) return hit;
  const brk = raw.indexOf("[");
  if (brk < 0) {
    hit = { raw, name: raw, props: {} };
  } else {
    const name = raw.slice(0, brk);
    const inner = raw.slice(brk + 1, raw.endsWith("]") ? -1 : undefined);
    const props = {};
    for (const part of inner.split(",")) {
      const eq = part.indexOf("=");
      if (eq > 0) props[part.slice(0, eq)] = part.slice(eq + 1);
    }
    hit = { raw, name, props };
  }
  STATE_CACHE.set(raw, hit);
  return hit;
}

const AO_CURVE = [0.46, 0.65, 0.83, 1.0];

// Classic Minecraft directional face shading multipliers
const FACE_SHADE = {
  top: 1.0,
  bottom: 0.5,
  north: 0.82,
  south: 0.82,
  east: 0.65,
  west: 0.65,
};

function woolTileFor(name) {
  if (name.includes("red")) return T.WOOL_RED;
  if (name.includes("blue") || name.includes("cyan") || name.includes("light_blue")) return T.WOOL_BLUE;
  if (name.includes("yellow")) return T.WOOL_YELLOW;
  if (name.includes("green") || name.includes("lime")) return T.WOOL_GREEN;
  if (name.includes("brown")) return T.WOOL_BROWN;
  if (name.includes("black")) return T.WOOL_BLACK;
  if (name.includes("gray")) return T.WOOL_GRAY;
  if (name.includes("orange")) return T.WOOL_ORANGE;
  if (name.includes("purple") || name.includes("magenta") || name.includes("pink")) return T.WOOL_PURPLE;
  return T.WOOL_WHITE;
}

function planksTileFor(name) {
  if (name.includes("spruce")) return T.SPRUCE_PLANKS;
  if (name.includes("birch")) return T.BIRCH_PLANKS;
  if (name.includes("dark_oak")) return T.DARK_OAK_PLANKS;
  return T.OAK_PLANKS;
}

function logTilesFor(name) {
  if (name.includes("spruce")) return [T.SPRUCE_LOG, T.SPRUCE_LOG_TOP];
  if (name.includes("birch")) return [T.BIRCH_LOG, T.BIRCH_LOG_TOP];
  if (name.includes("dark_oak")) return [T.DARK_OAK_LOG, T.DARK_OAK_LOG_TOP];
  return [T.OAK_LOG, T.OAK_LOG_TOP];
}

function stoneBaseTileFor(name) {
  if (name.includes("brick") && name.includes("mud")) return T.MUD_BRICKS;
  if (name.includes("brick") && !name.includes("stone")) return T.BRICKS;
  if (name.includes("stone_brick")) return T.STONE_BRICKS;
  if (name.includes("mossy")) return T.MOSSY_COBBLESTONE;
  if (name.includes("deepslate")) return T.DEEPSLATE;
  if (name.includes("sandstone")) return T.SANDSTONE_SIDE;
  if (name.includes("cobble")) return T.COBBLESTONE;
  if (name.includes("andesite")) return T.ANDESITE;
  if (name.includes("diorite")) return T.DIORITE;
  if (name.includes("granite")) return T.GRANITE;
  return T.STONE;
}

function materialTilesForPartial(name) {
  if (
    name.includes("oak") ||
    name.includes("spruce") ||
    name.includes("birch") ||
    name.includes("jungle") ||
    name.includes("acacia") ||
    name.includes("mangrove") ||
    name.includes("cherry")
  ) {
    const t = planksTileFor(name);
    return { top: t, bottom: t, side: t };
  }
  if (name.includes("sandstone")) {
    return { top: T.SANDSTONE_TOP, bottom: T.SANDSTONE_TOP, side: T.SANDSTONE_SIDE };
  }
  const st = stoneBaseTileFor(name);
  return { top: st, bottom: st, side: st };
}

/** Classifies a parsed block state into render geometry + per-face tiles. */
export function classifyBlock(state) {
  const { name, props } = state;

  // 1. Liquids
  if (name === "water") {
    return { kind: "water", pass: "translucent", occludes: false, tile: T.WATER, emissive: 0 };
  }
  if (name === "lava") {
    return { kind: "water", pass: "opaque", occludes: false, tile: T.LAVA, emissive: 1.0 };
  }

  // 2. Crossed-X cutout flora & saplings
  if (
    name === "short_grass" ||
    name === "tall_grass" ||
    name === "fern" ||
    name === "large_fern" ||
    name === "dead_bush" ||
    name === "dandelion" ||
    name === "poppy" ||
    name === "cornflower" ||
    name === "oxeye_daisy" ||
    name === "azure_bluet" ||
    name === "torchflower" ||
    name === "sugar_cane" ||
    name === "brown_mushroom" ||
    name === "red_mushroom" ||
    name === "sweet_berry_bush" ||
    name.endsWith("_sapling")
  ) {
    let tile = T.SHORT_GRASS;
    let jitter = true;
    if (name === "tall_grass" || name === "large_fern") {
      tile = props.half === "upper" ? T.TALL_GRASS_TOP : T.TALL_GRASS_BOTTOM;
    } else if (name === "fern") tile = T.FERN;
    else if (name === "dead_bush") tile = T.DEAD_BUSH;
    else if (name === "dandelion") tile = T.DANDELION;
    else if (name === "poppy" || name === "torchflower") tile = T.POPPY;
    else if (name === "cornflower") tile = T.CORNFLOWER;
    else if (name === "oxeye_daisy" || name === "azure_bluet") tile = T.OXEYE_DAISY;
    else if (name === "sugar_cane") {
      tile = T.SUGAR_CANE;
      jitter = false;
    } else if (name === "brown_mushroom") tile = T.BROWN_MUSHROOM;
    else if (name === "red_mushroom") tile = T.RED_MUSHROOM;
    else if (name === "sweet_berry_bush") {
      const age = Math.min(3, Math.max(0, Number(props.age ?? 2)));
      tile = T.BERRY_STAGE0 + age;
      jitter = false;
    } else if (name.endsWith("_sapling")) {
      tile = name.includes("spruce") ? T.SPRUCE_SAPLING : name.includes("birch") ? T.BIRCH_SAPLING : T.OAK_SAPLING;
      jitter = false;
    }
    return { kind: "cross", pass: "cutout", occludes: false, tile, jitter, emissive: 0 };
  }

  // 3. 4-plane `#` cutout crops
  if (name === "wheat" || name === "carrots" || name === "potatoes" || name === "beetroots") {
    const rawAge = Math.max(0, Number(props.age ?? 7));
    let tile = T.WHEAT_7;
    if (name === "wheat") {
      tile = T.WHEAT_0 + Math.min(7, rawAge);
    } else if (name === "carrots") {
      const st = rawAge >= 7 ? 3 : Math.min(2, Math.floor(rawAge / 2));
      tile = T.CARROTS_0 + st;
    } else if (name === "potatoes") {
      const st = rawAge >= 7 ? 3 : Math.min(2, Math.floor(rawAge / 2));
      tile = T.POTATOES_0 + st;
    } else {
      tile = T.BEETROOTS_0 + Math.min(3, rawAge);
    }
    return { kind: "crop", pass: "cutout", occludes: false, tile, emissive: 0 };
  }

  // 4. Fire, Torches, Lanterns, Campfires
  if (name === "fire" || name === "soul_fire") {
    return { kind: "cross", pass: "cutout", occludes: false, tile: T.FIRE, jitter: false, emissive: 1.0 };
  }
  if (name.includes("torch") && !name.includes("torchflower")) {
    const tile = name.includes("soul") ? T.SOUL_TORCH : T.TORCH;
    return { kind: "torch", pass: "cutout", occludes: false, tile, facing: props.facing || null, emissive: 1.0 };
  }
  if (name.includes("lantern") && name !== "sea_lantern" && name !== "jack_o_lantern") {
    return { kind: "lantern", pass: "cutout", occludes: false, tile: T.LANTERN, emissive: 1.0 };
  }
  if (name === "campfire" || name === "soul_campfire") {
    const lit = props.lit !== "false";
    return { kind: "campfire", pass: "cutout", occludes: false, lit, emissive: lit ? 1.0 : 0 };
  }

  // 5. Farmland, Dirt Path, Snow Layer, Carpet
  if (name === "farmland") {
    const moist = Number(props.moisture ?? 7) > 0;
    return {
      kind: "height_box",
      pass: "opaque",
      occludes: false,
      hPx: 15,
      top: moist ? T.FARMLAND_MOIST : T.FARMLAND_DRY,
      bottom: T.DIRT,
      side: T.DIRT,
      emissive: 0,
    };
  }
  if (name === "dirt_path") {
    return {
      kind: "height_box",
      pass: "opaque",
      occludes: false,
      hPx: 15,
      top: T.DIRT_PATH_TOP,
      bottom: T.DIRT,
      side: T.DIRT_PATH_SIDE,
      emissive: 0,
    };
  }
  if (name === "snow") {
    const layers = Math.min(8, Math.max(1, Number(props.layers ?? 1)));
    return {
      kind: "height_box",
      pass: "opaque",
      occludes: layers === 8,
      hPx: layers * 2,
      top: T.SNOW,
      bottom: T.SNOW,
      side: T.SNOW,
      emissive: 0,
    };
  }
  if (name.endsWith("_carpet") || name === "moss_carpet") {
    const w = name === "moss_carpet" ? T.MOSS_BLOCK : woolTileFor(name);
    return { kind: "height_box", pass: "opaque", occludes: false, hPx: 1, top: w, bottom: w, side: w, emissive: 0 };
  }

  // 6. Slabs & Stairs
  if (name.endsWith("_slab") && props.type !== "double") {
    const m = materialTilesForPartial(name);
    return { kind: "slab", pass: "opaque", occludes: false, half: props.type === "top" ? "top" : "bottom", ...m, emissive: 0 };
  }
  if (name.endsWith("_stairs")) {
    const m = materialTilesForPartial(name);
    return {
      kind: "stairs",
      pass: "opaque",
      occludes: false,
      facing: props.facing || "north",
      half: props.half === "top" ? "top" : "bottom",
      ...m,
      emissive: 0,
    };
  }

  // 7. Fences, Walls, Fence Gates
  if (name.endsWith("_fence")) {
    const t = planksTileFor(name);
    return { kind: "fence", pass: "opaque", occludes: false, tile: t, emissive: 0 };
  }
  if (name.endsWith("_fence_gate")) {
    const t = planksTileFor(name);
    return {
      kind: "fence_gate",
      pass: "opaque",
      occludes: false,
      tile: t,
      facing: props.facing || "north",
      open: props.open === "true",
      emissive: 0,
    };
  }
  if (name.endsWith("_wall")) {
    const t = stoneBaseTileFor(name);
    return { kind: "wall", pass: "opaque", occludes: false, tile: t, emissive: 0 };
  }

  // 8. Doors & Trapdoors
  if (name.endsWith("_door")) {
    const isSpruce = name.includes("spruce") || name.includes("dark_oak");
    const upper = props.half === "upper";
    const tile = isSpruce ? (upper ? T.SPRUCE_DOOR_TOP : T.SPRUCE_DOOR_BOTTOM) : upper ? T.OAK_DOOR_TOP : T.OAK_DOOR_BOTTOM;
    return {
      kind: "door",
      pass: "cutout",
      occludes: false,
      tile,
      facing: props.facing || "north",
      open: props.open === "true",
      hinge: props.hinge || "left",
      emissive: 0,
    };
  }
  if (name.endsWith("_trapdoor")) {
    const tile = name.includes("spruce") || name.includes("dark_oak") ? T.SPRUCE_TRAPDOOR : T.OAK_TRAPDOOR;
    return {
      kind: "trapdoor",
      pass: "cutout",
      occludes: false,
      tile,
      facing: props.facing || "north",
      half: props.half || "bottom",
      open: props.open === "true",
      emissive: 0,
    };
  }

  // 9. Beds, Chests, Decorated Pots, Composters, Signs, Banners
  if (name.endsWith("_bed")) {
    return {
      kind: "bed",
      pass: "opaque",
      occludes: false,
      wool: woolTileFor(name),
      facing: props.facing || "north",
      part: props.part || "foot",
      emissive: 0,
    };
  }
  if (name === "chest" || name === "trapped_chest" || name === "ender_chest") {
    return { kind: "chest", pass: "opaque", occludes: false, facing: props.facing || "south", emissive: 0 };
  }
  if (name === "decorated_pot") {
    return { kind: "pot", pass: "opaque", occludes: false, emissive: 0 };
  }
  if (name === "composter") {
    return { kind: "composter", pass: "opaque", occludes: false, emissive: 0 };
  }
  if (name.endsWith("_sign")) {
    return { kind: "sign", pass: "opaque", occludes: false, tile: planksTileFor(name), wall: name.includes("_wall_"), facing: props.facing || "south", emissive: 0 };
  }
  if (name.endsWith("_banner")) {
    return { kind: "banner", pass: "opaque", occludes: false, tile: woolTileFor(name), emissive: 0 };
  }

  // 10. Leaves & Glass (Full-cube geometry, cutout alpha test so neighbors still show through!)
  if (name.endsWith("_leaves")) {
    const tile = name.includes("spruce") ? T.SPRUCE_LEAVES : name.includes("birch") ? T.BIRCH_LEAVES : T.OAK_LEAVES;
    return {
      kind: "cube",
      pass: "cutout",
      occludes: false,
      faces: { top: tile, bottom: tile, north: tile, south: tile, east: tile, west: tile },
      emissive: 0,
    };
  }
  if (name === "glass" || name.endsWith("_glass") || name.endsWith("_glass_pane")) {
    return {
      kind: "cube",
      pass: "cutout",
      occludes: false,
      faces: { top: T.GLASS, bottom: T.GLASS, north: T.GLASS, south: T.GLASS, east: T.GLASS, west: T.GLASS },
      emissive: 0,
    };
  }

  // 11. Full Opaque Cubes (with per-face UV mapping!)
  let top = T.STONE;
  let bottom = T.STONE;
  let north = T.STONE;
  let south = T.STONE;
  let east = T.STONE;
  let west = T.STONE;
  let emissive = 0;

  const setAll = (t) => {
    top = bottom = north = south = east = west = t;
  };
  const setColumn = (tTop, tBottom, tSide) => {
    top = tTop;
    bottom = tBottom;
    north = south = east = west = tSide;
  };
  const setFaced = (tTop, tBottom, tSide, tFront, facing = "south") => {
    setColumn(tTop, tBottom, tSide);
    if (facing === "north") north = tFront;
    else if (facing === "east") east = tFront;
    else if (facing === "west") west = tFront;
    else south = tFront;
  };

  if (name === "grass_block" || name === "mycelium") {
    const snowy = props.snowy === "true";
    setColumn(snowy ? T.SNOW : T.GRASS_TOP, T.DIRT, snowy ? T.GRASS_SIDE_SNOW : T.GRASS_SIDE);
  } else if (name === "podzol") {
    setColumn(T.PODZOL_TOP, T.DIRT, T.PODZOL_SIDE);
  } else if (name === "dirt" || name === "rooted_dirt") setAll(T.DIRT);
  else if (name === "coarse_dirt") setAll(T.COARSE_DIRT);
  else if (name === "mud" || name === "muddy_mangrove_roots") setAll(T.MUD);
  else if (name === "packed_mud") setAll(T.PACKED_MUD);
  else if (name.startsWith("mud_brick")) setAll(T.MUD_BRICKS);
  else if (name === "clay") setAll(T.CLAY);
  else if (name === "sand" || name === "red_sand") setAll(T.SAND);
  else if (name.includes("sandstone")) setColumn(T.SANDSTONE_TOP, T.SANDSTONE_TOP, T.SANDSTONE_SIDE);
  else if (name === "gravel") setAll(T.GRAVEL);
  else if (name === "snow_block" || name === "powder_snow") setAll(T.SNOW);
  else if (name.includes("ice")) setAll(T.ICE);
  else if (name === "bedrock") setAll(T.BEDROCK);
  else if (name === "obsidian") setAll(T.OBSIDIAN);
  else if (name === "moss_block") setAll(T.MOSS_BLOCK);
  else if (name === "bricks" || name.startsWith("brick_")) setAll(T.BRICKS);
  else if (name.includes("terracotta")) setAll(T.TERRACOTTA);
  else if (name.endsWith("_log") || name.endsWith("_wood") || name.endsWith("_stem")) {
    const [bark, ring] = logTilesFor(name);
    if (name.endsWith("_wood")) setAll(bark);
    else if (props.axis === "x") {
      top = bottom = north = south = bark;
      east = west = ring;
    } else if (props.axis === "z") {
      top = bottom = east = west = bark;
      north = south = ring;
    } else {
      setColumn(ring, ring, bark);
    }
  } else if (name.endsWith("_planks") || name.endsWith("_slab")) {
    setAll(planksTileFor(name));
  } else if (name === "crafting_table") {
    top = T.CRAFTING_TOP;
    bottom = T.OAK_PLANKS;
    north = south = T.CRAFTING_FRONT;
    east = west = T.CRAFTING_SIDE;
  } else if (name === "furnace" || name === "blast_furnace") {
    const lit = props.lit === "true";
    setFaced(T.FURNACE_TOP, T.FURNACE_TOP, T.FURNACE_SIDE, lit ? T.FURNACE_FRONT_ON : T.FURNACE_FRONT, props.facing);
    if (lit) emissive = 0.65;
  } else if (name === "smoker") {
    setFaced(T.FURNACE_TOP, T.FURNACE_TOP, T.SMOKER_SIDE, T.SMOKER_FRONT, props.facing);
  } else if (name === "barrel") {
    setColumn(T.BARREL_TOP, T.BARREL_BOTTOM, T.BARREL_SIDE);
  } else if (name === "loom") {
    setFaced(T.LOOM_TOP, T.OAK_PLANKS, T.LOOM_SIDE, T.LOOM_FRONT, props.facing);
  } else if (name === "bookshelf") {
    setColumn(T.OAK_PLANKS, T.OAK_PLANKS, T.BOOKSHELF);
  } else if (name === "hay_block") {
    setColumn(T.HAY_TOP, T.HAY_TOP, T.HAY_SIDE);
  } else if (name.endsWith("_wool")) {
    setAll(woolTileFor(name));
  } else if (name.includes("coal_ore")) setAll(T.COAL_ORE);
  else if (name.includes("iron_ore")) setAll(T.IRON_ORE);
  else if (name.includes("copper_ore")) setAll(T.COPPER_ORE);
  else if (name.includes("gold_ore")) setAll(T.GOLD_ORE);
  else if (name.includes("diamond_ore")) setAll(T.DIAMOND_ORE);
  else if (name.includes("redstone_ore")) setAll(T.REDSTONE_ORE);
  else if (name.includes("lapis_ore")) setAll(T.LAPIS_ORE);
  else if (name === "iron_block") setAll(T.IRON_BLOCK);
  else if (name === "gold_block") setAll(T.GOLD_BLOCK);
  else if (name.includes("copper")) setAll(T.COPPER_BLOCK);
  else if (name === "sea_lantern" || name === "glowstone" || name === "jack_o_lantern") {
    setAll(T.LANTERN);
    emissive = 1.0;
  } else {
    setAll(stoneBaseTileFor(name));
  }

  return {
    kind: "cube",
    pass: "opaque",
    occludes: true,
    faces: { top, bottom, north, south, east, west },
    emissive,
  };
}

class MeshBuilder {
  constructor() {
    this.data = [];
    this.vertexCount = 0;
  }

  pushVert(x, y, z, nx, ny, nz, u, v, shadeAo, emissive) {
    this.data.push(x, y, z, nx, ny, nz, u, v, shadeAo, emissive);
    this.vertexCount++;
  }

  /**
   * Emits a quad `(p0, p1, p2, p3)` in CCW order with sub-tile pixel UVs `[px0..px1, py0..py1]` in `[0..16]`.
   * Flips diagonal automatically if `ao0 + ao2 < ao1 + ao3` for smooth anisotropy-free Minecraft AO!
   */
  emitQuad(p0, p1, p2, p3, nx, ny, nz, tileId, px0, py0, px1, py1, ao0, ao1, ao2, ao3, emissive) {
    const col = tileId % ATLAS_GRID;
    const row = Math.floor(tileId / ATLAS_GRID);
    const eps = 0.04; // half-texel guard inside 16x16 tile
    const u0 = (col + Math.max(eps, Math.min(16 - eps, px0)) / 16) / ATLAS_GRID;
    const u1 = (col + Math.max(eps, Math.min(16 - eps, px1)) / 16) / ATLAS_GRID;
    const v0 = (row + Math.max(eps, Math.min(16 - eps, py0)) / 16) / ATLAS_GRID;
    const v1 = (row + Math.max(eps, Math.min(16 - eps, py1)) / 16) / ATLAS_GRID;

    const uvs = [
      [u0, v0],
      [u0, v1],
      [u1, v1],
      [u1, v0],
    ];
    const pts = [p0, p1, p2, p3];
    const aos = [ao0, ao1, ao2, ao3];

    const order = ao0 + ao2 < ao1 + ao3 ? [1, 2, 3, 1, 3, 0] : [0, 1, 2, 0, 2, 3];
    for (let i = 0; i < 6; i++) {
      const k = order[i];
      const p = pts[k];
      const uv = uvs[k];
      this.pushVert(p[0], p[1], p[2], nx, ny, nz, uv[0], uv[1], aos[k], emissive);
    }
  }

  /**
   * Emits an axis-aligned sub-block box in `[0..16]` pixel coordinates relative to `(bx, by, bz)`.
   * Automatically maps authentic sub-tile pixel UVs from the 16x16 block texture!
   */
  emitSubBox(bx, by, bz, x0p, y0p, z0p, x1p, y1p, z1p, tiles, emissive = 0, baseAo = 0.92, uvOverride = null) {
    const x0 = bx + x0p / 16;
    const x1 = bx + x1p / 16;
    const y0 = by + y0p / 16;
    const y1 = by + y1p / 16;
    const z0 = bz + z0p / 16;
    const z1 = bz + z1p / 16;

    const tTop = tiles.top ?? tiles.all;
    const tBot = tiles.bottom ?? tiles.all;
    const tN = tiles.north ?? tiles.side ?? tiles.all;
    const tS = tiles.south ?? tiles.side ?? tiles.all;
    const tE = tiles.east ?? tiles.side ?? tiles.all;
    const tW = tiles.west ?? tiles.side ?? tiles.all;

    // +Y top
    if (tTop !== null) {
      const s = baseAo * FACE_SHADE.top;
      const [u0, v0, u1, v1] = uvOverride?.top || [x0p, z0p, x1p, z1p];
      this.emitQuad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], 0, 1, 0, tTop, u0, v0, u1, v1, s, s, s, s, emissive);
    }
    // -Y bottom
    if (tBot !== null) {
      const s = baseAo * FACE_SHADE.bottom;
      const [u0, v0, u1, v1] = uvOverride?.bottom || [x0p, z0p, x1p, z1p];
      this.emitQuad([x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], 0, -1, 0, tBot, u0, v0, u1, v1, s, s, s, s, emissive);
    }
    // +Z south
    if (tS !== null) {
      const s = baseAo * FACE_SHADE.south;
      const [u0, v0, u1, v1] = uvOverride?.side || [x0p, 16 - y1p, x1p, 16 - y0p];
      this.emitQuad([x0, y1, z1], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], 0, 0, 1, tS, u0, v0, u1, v1, s, s, s, s, emissive);
    }
    // -Z north
    if (tN !== null) {
      const s = baseAo * FACE_SHADE.north;
      const [u0, v0, u1, v1] = uvOverride?.side || [16 - x1p, 16 - y1p, 16 - x0p, 16 - y0p];
      this.emitQuad([x1, y1, z0], [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], 0, 0, -1, tN, u0, v0, u1, v1, s, s, s, s, emissive);
    }
    // +X east
    if (tE !== null) {
      const s = baseAo * FACE_SHADE.east;
      const [u0, v0, u1, v1] = uvOverride?.side || [16 - z1p, 16 - y1p, 16 - z0p, 16 - y0p];
      this.emitQuad([x1, y1, z1], [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], 1, 0, 0, tE, u0, v0, u1, v1, s, s, s, s, emissive);
    }
    // -X west
    if (tW !== null) {
      const s = baseAo * FACE_SHADE.west;
      const [u0, v0, u1, v1] = uvOverride?.side || [z0p, 16 - y1p, z1p, 16 - y0p];
      this.emitQuad([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], -1, 0, 0, tW, u0, v0, u1, v1, s, s, s, s, emissive);
    }
  }

  toFloat32Array() {
    return new Float32Array(this.data);
  }
}

// Precomputed 6-face descriptors for full-cube meshing + 4-corner AO sampling
// Each corner `c` specifies `(t1Sign, t2Sign)` along `t1` and `t2` tangent axes on the neighbor plane `pos + normal`.
const CUBE_FACES = [
  {
    key: "top",
    n: [0, 1, 0],
    t1: [1, 0, 0],
    t2: [0, 0, 1],
    shade: FACE_SHADE.top,
    verts: [
      [0, 1, 0],
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
    ],
    corners: [
      [-1, -1],
      [-1, 1],
      [1, 1],
      [1, -1],
    ],
  },
  {
    key: "bottom",
    n: [0, -1, 0],
    t1: [1, 0, 0],
    t2: [0, 0, 1],
    shade: FACE_SHADE.bottom,
    verts: [
      [0, 0, 1],
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
    ],
    corners: [
      [-1, 1],
      [-1, -1],
      [1, -1],
      [1, 1],
    ],
  },
  {
    key: "south",
    n: [0, 0, 1],
    t1: [1, 0, 0],
    t2: [0, 1, 0],
    shade: FACE_SHADE.south,
    verts: [
      [0, 1, 1],
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
    ],
    corners: [
      [-1, 1],
      [-1, -1],
      [1, -1],
      [1, 1],
    ],
  },
  {
    key: "north",
    n: [0, 0, -1],
    t1: [1, 0, 0],
    t2: [0, 1, 0],
    shade: FACE_SHADE.north,
    verts: [
      [1, 1, 0],
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
    ],
    corners: [
      [1, 1],
      [1, -1],
      [-1, -1],
      [-1, 1],
    ],
  },
  {
    key: "east",
    n: [1, 0, 0],
    t1: [0, 0, 1],
    t2: [0, 1, 0],
    shade: FACE_SHADE.east,
    verts: [
      [1, 1, 1],
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
    ],
    corners: [
      [1, 1],
      [1, -1],
      [-1, -1],
      [-1, 1],
    ],
  },
  {
    key: "west",
    n: [-1, 0, 0],
    t1: [0, 0, 1],
    t2: [0, 1, 0],
    shade: FACE_SHADE.west,
    verts: [
      [0, 1, 0],
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
    ],
    corners: [
      [-1, 1],
      [-1, -1],
      [1, -1],
      [1, 1],
    ],
  },
];

function grassOffset(x, z) {
  const h1 = Math.imul(x * 3129871 ^ z * 116129781, 42317861);
  const ox = (((h1 >>> 16) & 15) / 15 - 0.5) * 0.28;
  const oz = (((h1 >>> 20) & 15) / 15 - 0.5) * 0.28;
  return [ox, oz];
}

/** Builds `opaque`, `cutout`, and `translucent` meshes + `pointLights` + `signLabels` from `worldMap`. */
export function buildWorldMeshes(worldMap) {
  const opaque = new MeshBuilder();
  const cutout = new MeshBuilder();
  const translucent = new MeshBuilder();
  const signLabels = [];
  const rawLights = [];

  // Pre-classify every voxel once for fast O(1) neighbor lookups during meshing & AO
  const infoMap = new Map();
  for (const [k, v] of worldMap.entries()) {
    const parsed = parseBlockState(v.block);
    const cls = classifyBlock(parsed);
    infoMap.set(k, { v, parsed, cls });
  }

  const getInfo = (x, y, z) => infoMap.get(`${x},${y},${z}`) || null;
  const isOccluding = (x, y, z) => Boolean(getInfo(x, y, z)?.cls.occludes);

  const connectsFence = (x, y, z) => {
    const inf = getInfo(x, y, z);
    if (!inf) return false;
    return inf.cls.occludes || inf.cls.kind === "fence" || inf.cls.kind === "fence_gate";
  };

  const connectsWall = (x, y, z) => {
    const inf = getInfo(x, y, z);
    if (!inf) return false;
    return inf.cls.occludes || inf.cls.kind === "wall" || inf.cls.kind === "fence_gate";
  };

  for (const { v, cls } of infoMap.values()) {
    const { x, y, z } = v;

    if (v.signText) {
      signLabels.push({ x: x + 0.5, y: y + 1.08, z: z + 0.5, text: v.signText });
    }
    if (cls.emissive > 0.3) {
      rawLights.push([x + 0.5, y + 0.55, z + 0.5, cls.emissive > 0.8 ? 1.35 : 0.78]);
    }

    const mb = cls.pass === "cutout" ? cutout : cls.pass === "translucent" ? translucent : opaque;

    if (cls.kind === "cube") {
      for (const f of CUBE_FACES) {
        const nx = x + f.n[0];
        const ny = y + f.n[1];
        const nz = z + f.n[2];
        const adj = getInfo(nx, ny, nz);
        if (adj?.cls.occludes) continue;
        // Cull internal glass-to-glass faces
        if (cls.faces.top === T.GLASS && adj?.cls.faces?.top === T.GLASS) continue;

        const aos = [1, 1, 1, 1];
        for (let c = 0; c < 4; c++) {
          const [s1, s2] = f.corners[c];
          const side1 = isOccluding(nx + f.t1[0] * s1, ny + f.t1[1] * s1, nz + f.t1[2] * s1) ? 1 : 0;
          const side2 = isOccluding(nx + f.t2[0] * s2, ny + f.t2[1] * s2, nz + f.t2[2] * s2) ? 1 : 0;
          const corner =
            side1 && side2
              ? 1
              : isOccluding(
                    nx + f.t1[0] * s1 + f.t2[0] * s2,
                    ny + f.t1[1] * s1 + f.t2[1] * s2,
                    nz + f.t1[2] * s1 + f.t2[2] * s2,
                  )
                ? 1
                : 0;
          const level = side1 && side2 ? 0 : 3 - (side1 + side2 + corner);
          aos[c] = AO_CURVE[level] * f.shade;
        }

        const vs = f.verts;
        mb.emitQuad(
          [x + vs[0][0], y + vs[0][1], z + vs[0][2]],
          [x + vs[1][0], y + vs[1][1], z + vs[1][2]],
          [x + vs[2][0], y + vs[2][1], z + vs[2][2]],
          [x + vs[3][0], y + vs[3][1], z + vs[3][2]],
          f.n[0],
          f.n[1],
          f.n[2],
          cls.faces[f.key],
          0,
          0,
          16,
          16,
          aos[0],
          aos[1],
          aos[2],
          aos[3],
          cls.emissive,
        );
      }
      continue;
    }

    if (cls.kind === "water") {
      const aboveWater = getInfo(x, y + 1, z)?.cls.kind === "water";
      const topY = aboveWater ? 1.0 : 0.875;
      for (const f of CUBE_FACES) {
        const adj = getInfo(x + f.n[0], y + f.n[1], z + f.n[2]);
        if (adj?.cls.kind === "water" || adj?.cls.occludes) continue;
        const vs = f.verts;
        const s = f.shade * 0.96;
        mb.emitQuad(
          [x + vs[0][0], y + (vs[0][1] ? topY : 0), z + vs[0][2]],
          [x + vs[1][0], y + (vs[1][1] ? topY : 0), z + vs[1][2]],
          [x + vs[2][0], y + (vs[2][1] ? topY : 0), z + vs[2][2]],
          [x + vs[3][0], y + (vs[3][1] ? topY : 0), z + vs[3][2]],
          f.n[0],
          f.n[1],
          f.n[2],
          cls.tile,
          0,
          0,
          16,
          16,
          s,
          s,
          s,
          s,
          cls.emissive,
        );
      }
      continue;
    }

    if (cls.kind === "cross") {
      const [ox, oz] = cls.jitter ? grassOffset(x, z) : [0, 0];
      const x0 = x + 0.08 + ox;
      const x1 = x + 0.92 + ox;
      const z0 = z + 0.08 + oz;
      const z1 = z + 0.92 + oz;
      const s = 0.92;
      mb.emitQuad([x0, y + 1, z0], [x0, y, z0], [x1, y, z1], [x1, y + 1, z1], 0, 1, 0, cls.tile, 0, 0, 16, 16, s, s, s, s, cls.emissive);
      mb.emitQuad([x0, y + 1, z1], [x0, y, z1], [x1, y, z0], [x1, y + 1, z0], 0, 1, 0, cls.tile, 0, 0, 16, 16, s, s, s, s, cls.emissive);
      continue;
    }

    if (cls.kind === "crop") {
      // Vanilla `#` 4-plane crop grid sunk -1/16 onto tilled farmland
      const y0 = y - 1 / 16;
      const y1 = y0 + 1.0;
      const s = 0.94;
      mb.emitQuad([x, y1, z + 0.25], [x, y0, z + 0.25], [x + 1, y0, z + 0.25], [x + 1, y1, z + 0.25], 0, 1, 0, cls.tile, 0, 0, 16, 16, s, s, s, s, 0);
      mb.emitQuad([x, y1, z + 0.75], [x, y0, z + 0.75], [x + 1, y0, z + 0.75], [x + 1, y1, z + 0.75], 0, 1, 0, cls.tile, 0, 0, 16, 16, s, s, s, s, 0);
      mb.emitQuad([x + 0.25, y1, z], [x + 0.25, y0, z], [x + 0.25, y0, z + 1], [x + 0.25, y1, z + 1], 0, 1, 0, cls.tile, 0, 0, 16, 16, s, s, s, s, 0);
      mb.emitQuad([x + 0.75, y1, z], [x + 0.75, y0, z], [x + 0.75, y0, z + 1], [x + 0.75, y1, z + 1], 0, 1, 0, cls.tile, 0, 0, 16, 16, s, s, s, s, 0);
      continue;
    }

    if (cls.kind === "height_box") {
      mb.emitSubBox(x, y, z, 0, 0, 0, 16, cls.hPx, 16, { top: cls.top, bottom: cls.bottom, side: cls.side });
      continue;
    }

    if (cls.kind === "slab") {
      const y0 = cls.half === "top" ? 8 : 0;
      mb.emitSubBox(x, y, z, 0, y0, 0, 16, y0 + 8, 16, { top: cls.top, bottom: cls.bottom, side: cls.side });
      continue;
    }

    if (cls.kind === "stairs") {
      const tiles = { top: cls.top, bottom: cls.bottom, side: cls.side };
      if (cls.half === "top") {
        mb.emitSubBox(x, y, z, 0, 8, 0, 16, 16, 16, tiles);
        if (cls.facing === "north") mb.emitSubBox(x, y, z, 0, 0, 0, 16, 8, 8, tiles);
        else if (cls.facing === "south") mb.emitSubBox(x, y, z, 0, 0, 8, 16, 8, 16, tiles);
        else if (cls.facing === "west") mb.emitSubBox(x, y, z, 0, 0, 0, 8, 8, 16, tiles);
        else mb.emitSubBox(x, y, z, 8, 0, 0, 16, 8, 16, tiles);
      } else {
        mb.emitSubBox(x, y, z, 0, 0, 0, 16, 8, 16, tiles);
        if (cls.facing === "north") mb.emitSubBox(x, y, z, 0, 8, 0, 16, 16, 8, tiles);
        else if (cls.facing === "south") mb.emitSubBox(x, y, z, 0, 8, 8, 16, 16, 16, tiles);
        else if (cls.facing === "west") mb.emitSubBox(x, y, z, 0, 8, 0, 8, 16, 16, tiles);
        else mb.emitSubBox(x, y, z, 8, 8, 0, 16, 16, 16, tiles);
      }
      continue;
    }

    if (cls.kind === "fence") {
      const t = { all: cls.tile };
      mb.emitSubBox(x, y, z, 6, 0, 6, 10, 16, 10, t);
      if (connectsFence(x, y, z - 1)) {
        mb.emitSubBox(x, y, z, 7, 12, 0, 9, 15, 6, t);
        mb.emitSubBox(x, y, z, 7, 6, 0, 9, 9, 6, t);
      }
      if (connectsFence(x, y, z + 1)) {
        mb.emitSubBox(x, y, z, 7, 12, 10, 9, 15, 16, t);
        mb.emitSubBox(x, y, z, 7, 6, 10, 9, 9, 16, t);
      }
      if (connectsFence(x - 1, y, z)) {
        mb.emitSubBox(x, y, z, 0, 12, 7, 6, 15, 9, t);
        mb.emitSubBox(x, y, z, 0, 6, 7, 6, 9, 9, t);
      }
      if (connectsFence(x + 1, y, z)) {
        mb.emitSubBox(x, y, z, 10, 12, 7, 16, 15, 9, t);
        mb.emitSubBox(x, y, z, 10, 6, 7, 16, 9, 9, t);
      }
      continue;
    }

    if (cls.kind === "fence_gate") {
      const t = { all: cls.tile };
      const alongX = cls.facing === "north" || cls.facing === "south";
      if (alongX) {
        mb.emitSubBox(x, y, z, 0, 5, 7, 2, 16, 9, t);
        mb.emitSubBox(x, y, z, 14, 5, 7, 16, 16, 9, t);
        if (!cls.open) {
          mb.emitSubBox(x, y, z, 2, 12, 7, 14, 15, 9, t);
          mb.emitSubBox(x, y, z, 2, 6, 7, 14, 9, 9, t);
          mb.emitSubBox(x, y, z, 6, 9, 7, 10, 12, 9, t);
        }
      } else {
        mb.emitSubBox(x, y, z, 7, 5, 0, 9, 16, 2, t);
        mb.emitSubBox(x, y, z, 7, 5, 14, 9, 16, 16, t);
        if (!cls.open) {
          mb.emitSubBox(x, y, z, 7, 12, 2, 9, 15, 14, t);
          mb.emitSubBox(x, y, z, 7, 6, 2, 9, 9, 14, t);
          mb.emitSubBox(x, y, z, 7, 9, 6, 9, 12, 10, t);
        }
      }
      continue;
    }

    if (cls.kind === "wall") {
      const t = { all: cls.tile };
      mb.emitSubBox(x, y, z, 4, 0, 4, 12, 16, 12, t);
      if (connectsWall(x, y, z - 1)) mb.emitSubBox(x, y, z, 5, 0, 0, 11, 14, 4, t);
      if (connectsWall(x, y, z + 1)) mb.emitSubBox(x, y, z, 5, 0, 12, 11, 14, 16, t);
      if (connectsWall(x - 1, y, z)) mb.emitSubBox(x, y, z, 0, 0, 5, 4, 14, 11, t);
      if (connectsWall(x + 1, y, z)) mb.emitSubBox(x, y, z, 12, 0, 5, 16, 14, 11, t);
      continue;
    }

    if (cls.kind === "door") {
      const t = { all: cls.tile };
      const fullUv = { side: [0, 0, 16, 16], top: [0, 0, 16, 3], bottom: [0, 0, 16, 3] };
      // Effective wall side after applying `open` swing
      let side = cls.facing;
      if (cls.open) {
        const cw = { south: "west", west: "north", north: "east", east: "south" };
        const ccw = { south: "east", east: "north", north: "west", west: "south" };
        side = cls.hinge === "right" ? ccw[cls.facing] || "east" : cw[cls.facing] || "west";
      }
      if (side === "north") mb.emitSubBox(x, y, z, 0, 0, 13, 16, 16, 16, t, 0, 0.94, fullUv);
      else if (side === "south") mb.emitSubBox(x, y, z, 0, 0, 0, 16, 16, 3, t, 0, 0.94, fullUv);
      else if (side === "east") mb.emitSubBox(x, y, z, 0, 0, 0, 3, 16, 16, t, 0, 0.94, fullUv);
      else mb.emitSubBox(x, y, z, 13, 0, 0, 16, 16, 16, t, 0, 0.94, fullUv);
      continue;
    }

    if (cls.kind === "trapdoor") {
      const t = { all: cls.tile };
      const fullUv = { top: [0, 0, 16, 16], bottom: [0, 0, 16, 16], side: [0, 0, 16, 16] };
      if (!cls.open) {
        const y0 = cls.half === "top" ? 13 : 0;
        mb.emitSubBox(x, y, z, 0, y0, 0, 16, y0 + 3, 16, t, 0, 0.94, fullUv);
      } else if (cls.facing === "north") {
        mb.emitSubBox(x, y, z, 0, 0, 13, 16, 16, 16, t, 0, 0.94, fullUv);
      } else if (cls.facing === "south") {
        mb.emitSubBox(x, y, z, 0, 0, 0, 16, 16, 3, t, 0, 0.94, fullUv);
      } else if (cls.facing === "east") {
        mb.emitSubBox(x, y, z, 0, 0, 0, 3, 16, 16, t, 0, 0.94, fullUv);
      } else {
        mb.emitSubBox(x, y, z, 13, 0, 0, 16, 16, 16, t, 0, 0.94, fullUv);
      }
      continue;
    }

    if (cls.kind === "torch") {
      let ox = 0;
      let oz = 0;
      let oy = 0;
      if (cls.facing === "north") {
        oz = 5;
        oy = 3;
      } else if (cls.facing === "south") {
        oz = -5;
        oy = 3;
      } else if (cls.facing === "east") {
        ox = -5;
        oy = 3;
      } else if (cls.facing === "west") {
        ox = 5;
        oy = 3;
      }
      mb.emitSubBox(
        x,
        y,
        z,
        7 + ox,
        oy,
        7 + oz,
        9 + ox,
        10 + oy,
        9 + oz,
        { all: cls.tile },
        1.0,
        1.0,
        { side: [7, 6, 9, 16], top: [7, 6, 9, 8], bottom: [7, 14, 9, 16] },
      );
      continue;
    }

    if (cls.kind === "lantern") {
      mb.emitSubBox(
        x,
        y,
        z,
        5,
        0,
        5,
        11,
        7,
        11,
        { all: T.LANTERN },
        1.0,
        1.0,
        { side: [0, 2, 6, 9], top: [0, 9, 6, 15], bottom: [0, 9, 6, 15] },
      );
      mb.emitSubBox(
        x,
        y,
        z,
        6,
        7,
        6,
        10,
        9,
        10,
        { all: T.LANTERN },
        1.0,
        1.0,
        { side: [1, 0, 5, 2], top: [1, 10, 5, 14], bottom: [1, 10, 5, 14] },
      );
      continue;
    }

    if (cls.kind === "campfire") {
      const logSide = cls.lit ? T.CAMPFIRE_LOG_LIT : T.CAMPFIRE_LOG;
      const logT = { top: T.CAMPFIRE_LOG, bottom: T.CAMPFIRE_LOG, side: logSide };
      // 4 crisscrossed logs matching vanilla `block/campfire.json`
      mb.emitSubBox(x, y, z, 1, 0, 0, 5, 4, 16, logT, cls.lit ? 0.45 : 0);
      mb.emitSubBox(x, y, z, 11, 0, 0, 15, 4, 16, logT, cls.lit ? 0.45 : 0);
      mb.emitSubBox(x, y, z, 0, 3, 1, 16, 7, 5, logT, cls.lit ? 0.45 : 0);
      mb.emitSubBox(x, y, z, 0, 3, 11, 16, 7, 15, logT, cls.lit ? 0.45 : 0);
      if (cls.lit) {
        const s = 1.0;
        mb.emitQuad([x + 0.12, y + 1.0, z + 0.12], [x + 0.12, y + 0.15, z + 0.12], [x + 0.88, y + 0.15, z + 0.88], [x + 0.88, y + 1.0, z + 0.88], 0, 1, 0, T.CAMPFIRE_FIRE, 0, 0, 16, 16, s, s, s, s, 1.0);
        mb.emitQuad([x + 0.12, y + 1.0, z + 0.88], [x + 0.12, y + 0.15, z + 0.88], [x + 0.88, y + 0.15, z + 0.12], [x + 0.88, y + 1.0, z + 0.12], 0, 1, 0, T.CAMPFIRE_FIRE, 0, 0, 16, 16, s, s, s, s, 1.0);
      }
      continue;
    }

    if (cls.kind === "bed") {
      // Mattress + oak legs + white pillow on head part
      mb.emitSubBox(x, y, z, 0, 3, 0, 16, 9, 16, { top: cls.wool, bottom: T.OAK_PLANKS, side: cls.wool });
      mb.emitSubBox(x, y, z, 0, 0, 0, 3, 3, 3, { all: T.OAK_PLANKS });
      mb.emitSubBox(x, y, z, 13, 0, 0, 16, 3, 3, { all: T.OAK_PLANKS });
      mb.emitSubBox(x, y, z, 0, 0, 13, 3, 3, 16, { all: T.OAK_PLANKS });
      mb.emitSubBox(x, y, z, 13, 0, 13, 16, 3, 16, { all: T.OAK_PLANKS });
      if (cls.part === "head") {
        mb.emitSubBox(x, y, z, 1, 9, 1, 15, 10, 15, { all: T.WOOL_WHITE });
      }
      continue;
    }

    if (cls.kind === "chest") {
      const chestTiles = {
        top: T.CHEST_TOP,
        bottom: T.CHEST_TOP,
        north: cls.facing === "north" ? T.CHEST_FRONT : T.CHEST_SIDE,
        south: cls.facing === "south" ? T.CHEST_FRONT : T.CHEST_SIDE,
        east: cls.facing === "east" ? T.CHEST_FRONT : T.CHEST_SIDE,
        west: cls.facing === "west" ? T.CHEST_FRONT : T.CHEST_SIDE,
      };
      mb.emitSubBox(x, y, z, 1, 0, 1, 15, 14, 15, chestTiles, 0, 0.94, {
        top: [0, 0, 16, 16],
        bottom: [0, 0, 16, 16],
        side: [0, 0, 16, 16],
      });
      continue;
    }

    if (cls.kind === "pot") {
      // Vanilla `decorated_pot`: 14x16x14 terracotta body + 6x1x6 neck + 8x3x8 flared rim
      mb.emitSubBox(x, y, z, 1, 0, 1, 15, 16, 15, { top: T.POT_BASE, bottom: T.POT_BASE, side: T.POT_SIDE }, 0, 0.94, {
        top: [0, 0, 16, 16],
        bottom: [0, 0, 16, 16],
        side: [0, 0, 16, 16],
      });
      mb.emitSubBox(x, y, z, 5, 16, 5, 11, 17, 11, { all: T.POT_BASE });
      mb.emitSubBox(x, y, z, 4, 17, 4, 12, 20, 12, { all: T.POT_BASE });
      continue;
    }

    if (cls.kind === "composter") {
      mb.emitSubBox(x, y, z, 0, 0, 0, 16, 16, 2, { top: T.COMPOSTER_TOP, bottom: T.COMPOSTER_BOTTOM, side: T.COMPOSTER_SIDE });
      mb.emitSubBox(x, y, z, 0, 0, 14, 16, 16, 16, { top: T.COMPOSTER_TOP, bottom: T.COMPOSTER_BOTTOM, side: T.COMPOSTER_SIDE });
      mb.emitSubBox(x, y, z, 0, 0, 2, 2, 16, 14, { top: T.COMPOSTER_TOP, bottom: T.COMPOSTER_BOTTOM, side: T.COMPOSTER_SIDE });
      mb.emitSubBox(x, y, z, 14, 0, 2, 16, 16, 14, { top: T.COMPOSTER_TOP, bottom: T.COMPOSTER_BOTTOM, side: T.COMPOSTER_SIDE });
      mb.emitSubBox(x, y, z, 2, 0, 2, 14, 6, 14, { top: T.COMPOSTER_COMPOST, bottom: T.COMPOSTER_BOTTOM, side: T.COMPOSTER_SIDE });
      continue;
    }

    if (cls.kind === "sign") {
      if (cls.wall) {
        if (cls.facing === "north") mb.emitSubBox(x, y, z, 0, 4, 14, 16, 12, 16, { all: cls.tile });
        else if (cls.facing === "south") mb.emitSubBox(x, y, z, 0, 4, 0, 16, 12, 2, { all: cls.tile });
        else if (cls.facing === "east") mb.emitSubBox(x, y, z, 0, 4, 0, 2, 12, 16, { all: cls.tile });
        else mb.emitSubBox(x, y, z, 14, 4, 0, 16, 12, 16, { all: cls.tile });
      } else {
        mb.emitSubBox(x, y, z, 7, 0, 7, 9, 9, 9, { all: T.OAK_LOG });
        mb.emitSubBox(x, y, z, 0, 9, 7, 16, 17, 9, { all: cls.tile });
      }
      continue;
    }

    if (cls.kind === "banner") {
      mb.emitSubBox(x, y, z, 7, 0, 7, 9, 28, 9, { all: T.OAK_PLANKS });
      mb.emitSubBox(x, y, z, 2, 6, 9, 14, 27, 10, { all: cls.tile });
    }
  }

  return {
    opaqueData: opaque.toFloat32Array(),
    opaqueVerts: opaque.vertexCount,
    cutoutData: cutout.toFloat32Array(),
    cutoutVerts: cutout.vertexCount,
    translucentData: translucent.toFloat32Array(),
    translucentVerts: translucent.vertexCount,
    signLabels,
    rawLights,
  };
}
