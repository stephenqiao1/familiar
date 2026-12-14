// Minecraft 1.21.11 Block Texture Atlas Builder (`16x16` grid of `16x16` tiles = `256x256` RGBA).
// - Paints immediate procedural pixel-art fallbacks on frame 0 so the viewport is never blank.
// - Asynchronously loads official Mojang `assets/minecraft/textures/block/*.png` from `/api/mc-tex/...`
// - Applies authentic Minecraft biome grass/foliage/water RGB tinting (`grass_block_top`,
//   two-layer `grass_block_side` + `grass_block_side_overlay`, `short_grass`, `oak_leaves`, `spruce_leaves`, `water_still`).
// - Steps tall animated vertical-strip textures (`water_still`, `lava_still`, `campfire_fire`,
//   `campfire_log_lit`, `fire_0`, `lantern`) at ~9 Hz for live animated water and fire!

export const ATLAS_GRID = 16; // 16x16 tiles = 256 slots
export const TILE_PX = 16;
export const ATLAS_PX = ATLAS_GRID * TILE_PX; // 256

// Deterministic slot IDs in the 16x16 block atlas
export const T = {
  STONE: 0,
  COBBLESTONE: 1,
  STONE_BRICKS: 2,
  MOSSY_COBBLESTONE: 3,
  DEEPSLATE: 4,
  ANDESITE: 5,
  DIORITE: 6,
  GRANITE: 7,
  GRAVEL: 8,
  SAND: 9,
  SANDSTONE_SIDE: 10,
  SANDSTONE_TOP: 11,
  CLAY: 12,
  DIRT: 13,
  COARSE_DIRT: 14,
  MUD: 15,

  GRASS_TOP: 16,
  GRASS_SIDE: 17,
  GRASS_SIDE_SNOW: 18,
  PODZOL_TOP: 19,
  PODZOL_SIDE: 20,
  DIRT_PATH_TOP: 21,
  DIRT_PATH_SIDE: 22,
  FARMLAND_DRY: 23,
  FARMLAND_MOIST: 24,
  SNOW: 25,
  ICE: 26,
  WATER: 27,
  LAVA: 28,
  BEDROCK: 29,
  PACKED_MUD: 30,
  MUD_BRICKS: 31,

  BRICKS: 32,
  TERRACOTTA: 33,
  OAK_LOG: 34,
  OAK_LOG_TOP: 35,
  SPRUCE_LOG: 36,
  SPRUCE_LOG_TOP: 37,
  BIRCH_LOG: 38,
  BIRCH_LOG_TOP: 39,
  DARK_OAK_LOG: 40,
  DARK_OAK_LOG_TOP: 41,
  OAK_PLANKS: 42,
  SPRUCE_PLANKS: 43,
  BIRCH_PLANKS: 44,
  DARK_OAK_PLANKS: 45,
  OAK_LEAVES: 46,
  SPRUCE_LEAVES: 47,

  BIRCH_LEAVES: 48,
  CRAFTING_TOP: 49,
  CRAFTING_FRONT: 50,
  CRAFTING_SIDE: 51,
  FURNACE_TOP: 52,
  FURNACE_SIDE: 53,
  FURNACE_FRONT: 54,
  FURNACE_FRONT_ON: 55,
  SMOKER_FRONT: 56,
  SMOKER_SIDE: 57,
  BARREL_TOP: 58,
  BARREL_SIDE: 59,
  BARREL_BOTTOM: 60,
  COMPOSTER_SIDE: 61,
  COMPOSTER_TOP: 62,
  COMPOSTER_BOTTOM: 63,

  COMPOSTER_COMPOST: 64,
  LOOM_FRONT: 65,
  LOOM_SIDE: 66,
  LOOM_TOP: 67,
  HAY_SIDE: 68,
  HAY_TOP: 69,
  CHEST_FRONT: 70,
  CHEST_SIDE: 71,
  CHEST_TOP: 72,
  POT_SIDE: 73,
  POT_BASE: 74,
  GLASS: 75,
  TORCH: 76,
  SOUL_TORCH: 77,
  LANTERN: 78,
  CAMPFIRE_LOG: 79,

  CAMPFIRE_LOG_LIT: 80,
  CAMPFIRE_FIRE: 81,
  FIRE: 82,
  OAK_DOOR_TOP: 83,
  OAK_DOOR_BOTTOM: 84,
  SPRUCE_DOOR_TOP: 85,
  SPRUCE_DOOR_BOTTOM: 86,
  OAK_TRAPDOOR: 87,
  SPRUCE_TRAPDOOR: 88,
  SHORT_GRASS: 89,
  TALL_GRASS_BOTTOM: 90,
  TALL_GRASS_TOP: 91,
  FERN: 92,
  DEAD_BUSH: 93,
  DANDELION: 94,
  POPPY: 95,

  CORNFLOWER: 96,
  OXEYE_DAISY: 97,
  OAK_SAPLING: 98,
  SPRUCE_SAPLING: 99,
  BIRCH_SAPLING: 100,
  BERRY_STAGE0: 101,
  BERRY_STAGE1: 102,
  BERRY_STAGE2: 103,
  BERRY_STAGE3: 104,
  SUGAR_CANE: 105,
  BROWN_MUSHROOM: 106,
  RED_MUSHROOM: 107,
  WHEAT_0: 108,
  WHEAT_1: 109,
  WHEAT_2: 110,
  WHEAT_3: 111,

  WHEAT_4: 112,
  WHEAT_5: 113,
  WHEAT_6: 114,
  WHEAT_7: 115,
  CARROTS_0: 116,
  CARROTS_1: 117,
  CARROTS_2: 118,
  CARROTS_3: 119,
  POTATOES_0: 120,
  POTATOES_1: 121,
  POTATOES_2: 122,
  POTATOES_3: 123,
  BEETROOTS_0: 124,
  BEETROOTS_1: 125,
  BEETROOTS_2: 126,
  BEETROOTS_3: 127,

  COAL_ORE: 128,
  IRON_ORE: 129,
  COPPER_ORE: 130,
  GOLD_ORE: 131,
  DIAMOND_ORE: 132,
  REDSTONE_ORE: 133,
  LAPIS_ORE: 134,
  IRON_BLOCK: 135,
  GOLD_BLOCK: 136,
  COPPER_BLOCK: 137,
  WOOL_WHITE: 138,
  WOOL_RED: 139,
  WOOL_BLUE: 140,
  WOOL_YELLOW: 141,
  WOOL_GREEN: 142,
  WOOL_BROWN: 143,

  WOOL_GRAY: 144,
  WOOL_BLACK: 145,
  WOOL_ORANGE: 146,
  WOOL_PURPLE: 147,
  LADDER: 148,
  BOOKSHELF: 149,
  MOSS_BLOCK: 150,
  OBSIDIAN: 151,
};

// Vanilla biome tint presets (Grass RGB, Foliage RGB, Water RGB)
const BIOME_PALETTES = {
  default: { grass: 0x7fb238, foliage: 0x59ae30, water: 0x3f76e4 },
  plains: { grass: 0x91bd59, foliage: 0x77ab2f, water: 0x3f76e4 },
  forest: { grass: 0x79c05a, foliage: 0x59ae30, water: 0x3f76e4 },
  taiga: { grass: 0x86b783, foliage: 0x68a464, water: 0x287082 },
  snowy: { grass: 0x80b497, foliage: 0x60a17b, water: 0x3938c9 },
  savanna: { grass: 0xbfb755, foliage: 0xaea42a, water: 0x3f76e4 },
  desert: { grass: 0xbfb755, foliage: 0xaea42a, water: 0x32a598 },
  swamp: { grass: 0x6a7039, foliage: 0x6a7039, water: 0x617b64 },
  jungle: { grass: 0x59c93c, foliage: 0x30bb0b, water: 0x3f76e4 },
};

function pickBiomeColors(biomeName = "overworld") {
  const b = String(biomeName || "").toLowerCase();
  if (b.includes("snow") || b.includes("ice") || b.includes("frozen")) return BIOME_PALETTES.snowy;
  if (b.includes("taiga") || b.includes("spruce") || b.includes("grove")) return BIOME_PALETTES.taiga;
  if (b.includes("plains") || b.includes("meadow")) return BIOME_PALETTES.plains;
  if (b.includes("savanna") || b.includes("badlands")) return BIOME_PALETTES.savanna;
  if (b.includes("desert")) return BIOME_PALETTES.desert;
  if (b.includes("swamp") || b.includes("mangrove")) return BIOME_PALETTES.swamp;
  if (b.includes("jungle") || b.includes("bamboo")) return BIOME_PALETTES.jungle;
  if (b.includes("forest") || b.includes("birch")) return BIOME_PALETTES.forest;
  return BIOME_PALETTES.default;
}

// Single-source texture table: `[tileId, jarRelPath, tintKind]`
// tintKind: null | "grass" | "foliage" | "water" | "spruce" | "birch"
const TEXTURE_SPECS = [
  [T.STONE, "block/stone.png", null],
  [T.COBBLESTONE, "block/cobblestone.png", null],
  [T.STONE_BRICKS, "block/stone_bricks.png", null],
  [T.MOSSY_COBBLESTONE, "block/mossy_cobblestone.png", null],
  [T.DEEPSLATE, "block/cobbled_deepslate.png", null],
  [T.ANDESITE, "block/andesite.png", null],
  [T.DIORITE, "block/diorite.png", null],
  [T.GRANITE, "block/granite.png", null],
  [T.GRAVEL, "block/gravel.png", null],
  [T.SAND, "block/sand.png", null],
  [T.SANDSTONE_SIDE, "block/sandstone.png", null],
  [T.SANDSTONE_TOP, "block/sandstone_top.png", null],
  [T.CLAY, "block/clay.png", null],
  [T.DIRT, "block/dirt.png", null],
  [T.COARSE_DIRT, "block/coarse_dirt.png", null],
  [T.MUD, "block/mud.png", null],

  [T.GRASS_TOP, "block/grass_block_top.png", "grass"],
  [T.GRASS_SIDE_SNOW, "block/grass_block_snow.png", null],
  [T.PODZOL_TOP, "block/podzol_top.png", null],
  [T.PODZOL_SIDE, "block/podzol_side.png", null],
  [T.DIRT_PATH_TOP, "block/dirt_path_top.png", null],
  [T.DIRT_PATH_SIDE, "block/dirt_path_side.png", null],
  [T.FARMLAND_DRY, "block/farmland.png", null],
  [T.FARMLAND_MOIST, "block/farmland_moist.png", null],
  [T.SNOW, "block/snow.png", null],
  [T.ICE, "block/ice.png", null],
  [T.WATER, "block/water_still.png", "water"],
  [T.LAVA, "block/lava_still.png", null],
  [T.BEDROCK, "block/bedrock.png", null],
  [T.PACKED_MUD, "block/packed_mud.png", null],
  [T.MUD_BRICKS, "block/mud_bricks.png", null],

  [T.BRICKS, "block/bricks.png", null],
  [T.TERRACOTTA, "block/terracotta.png", null],
  [T.OAK_LOG, "block/oak_log.png", null],
  [T.OAK_LOG_TOP, "block/oak_log_top.png", null],
  [T.SPRUCE_LOG, "block/spruce_log.png", null],
  [T.SPRUCE_LOG_TOP, "block/spruce_log_top.png", null],
  [T.BIRCH_LOG, "block/birch_log.png", null],
  [T.BIRCH_LOG_TOP, "block/birch_log_top.png", null],
  [T.DARK_OAK_LOG, "block/dark_oak_log.png", null],
  [T.DARK_OAK_LOG_TOP, "block/dark_oak_log_top.png", null],
  [T.OAK_PLANKS, "block/oak_planks.png", null],
  [T.SPRUCE_PLANKS, "block/spruce_planks.png", null],
  [T.BIRCH_PLANKS, "block/birch_planks.png", null],
  [T.DARK_OAK_PLANKS, "block/dark_oak_planks.png", null],
  [T.OAK_LEAVES, "block/oak_leaves.png", "foliage"],
  [T.SPRUCE_LEAVES, "block/spruce_leaves.png", "spruce"],
  [T.BIRCH_LEAVES, "block/birch_leaves.png", "birch"],

  [T.CRAFTING_TOP, "block/crafting_table_top.png", null],
  [T.CRAFTING_FRONT, "block/crafting_table_front.png", null],
  [T.CRAFTING_SIDE, "block/crafting_table_side.png", null],
  [T.FURNACE_TOP, "block/furnace_top.png", null],
  [T.FURNACE_SIDE, "block/furnace_side.png", null],
  [T.FURNACE_FRONT, "block/furnace_front.png", null],
  [T.FURNACE_FRONT_ON, "block/furnace_front_on.png", null],
  [T.SMOKER_FRONT, "block/smoker_front.png", null],
  [T.SMOKER_SIDE, "block/smoker_side.png", null],
  [T.BARREL_TOP, "block/barrel_top.png", null],
  [T.BARREL_SIDE, "block/barrel_side.png", null],
  [T.BARREL_BOTTOM, "block/barrel_bottom.png", null],
  [T.COMPOSTER_SIDE, "block/composter_side.png", null],
  [T.COMPOSTER_TOP, "block/composter_top.png", null],
  [T.COMPOSTER_BOTTOM, "block/composter_bottom.png", null],
  [T.COMPOSTER_COMPOST, "block/composter_compost.png", null],

  [T.LOOM_FRONT, "block/loom_front.png", null],
  [T.LOOM_SIDE, "block/loom_side.png", null],
  [T.LOOM_TOP, "block/loom_top.png", null],
  [T.HAY_SIDE, "block/hay_block_side.png", null],
  [T.HAY_TOP, "block/hay_block_top.png", null],
  [T.GLASS, "block/glass.png", null],
  [T.TORCH, "block/torch.png", null],
  [T.SOUL_TORCH, "block/soul_torch.png", null],
  [T.LANTERN, "block/lantern.png", null],
  [T.CAMPFIRE_LOG, "block/campfire_log.png", null],
  [T.CAMPFIRE_LOG_LIT, "block/campfire_log_lit.png", null],
  [T.CAMPFIRE_FIRE, "block/campfire_fire.png", null],
  [T.FIRE, "block/fire_0.png", null],

  [T.OAK_DOOR_TOP, "block/oak_door_top.png", null],
  [T.OAK_DOOR_BOTTOM, "block/oak_door_bottom.png", null],
  [T.SPRUCE_DOOR_TOP, "block/spruce_door_top.png", null],
  [T.SPRUCE_DOOR_BOTTOM, "block/spruce_door_bottom.png", null],
  [T.OAK_TRAPDOOR, "block/oak_trapdoor.png", null],
  [T.SPRUCE_TRAPDOOR, "block/spruce_trapdoor.png", null],
  [T.SHORT_GRASS, "block/short_grass.png", "grass"],
  [T.TALL_GRASS_BOTTOM, "block/tall_grass_bottom.png", "grass"],
  [T.TALL_GRASS_TOP, "block/tall_grass_top.png", "grass"],
  [T.FERN, "block/fern.png", "grass"],
  [T.DEAD_BUSH, "block/dead_bush.png", null],
  [T.DANDELION, "block/dandelion.png", null],
  [T.POPPY, "block/poppy.png", null],
  [T.CORNFLOWER, "block/cornflower.png", null],
  [T.OXEYE_DAISY, "block/oxeye_daisy.png", null],
  [T.OAK_SAPLING, "block/oak_sapling.png", null],
  [T.SPRUCE_SAPLING, "block/spruce_sapling.png", null],
  [T.BIRCH_SAPLING, "block/birch_sapling.png", null],
  [T.BERRY_STAGE0, "block/sweet_berry_bush_stage0.png", null],
  [T.BERRY_STAGE1, "block/sweet_berry_bush_stage1.png", null],
  [T.BERRY_STAGE2, "block/sweet_berry_bush_stage2.png", null],
  [T.BERRY_STAGE3, "block/sweet_berry_bush_stage3.png", null],
  [T.SUGAR_CANE, "block/sugar_cane.png", null],
  [T.BROWN_MUSHROOM, "block/brown_mushroom.png", null],
  [T.RED_MUSHROOM, "block/red_mushroom.png", null],

  [T.WHEAT_0, "block/wheat_stage0.png", null],
  [T.WHEAT_1, "block/wheat_stage1.png", null],
  [T.WHEAT_2, "block/wheat_stage2.png", null],
  [T.WHEAT_3, "block/wheat_stage3.png", null],
  [T.WHEAT_4, "block/wheat_stage4.png", null],
  [T.WHEAT_5, "block/wheat_stage5.png", null],
  [T.WHEAT_6, "block/wheat_stage6.png", null],
  [T.WHEAT_7, "block/wheat_stage7.png", null],
  [T.CARROTS_0, "block/carrots_stage0.png", null],
  [T.CARROTS_1, "block/carrots_stage1.png", null],
  [T.CARROTS_2, "block/carrots_stage2.png", null],
  [T.CARROTS_3, "block/carrots_stage3.png", null],
  [T.POTATOES_0, "block/potatoes_stage0.png", null],
  [T.POTATOES_1, "block/potatoes_stage1.png", null],
  [T.POTATOES_2, "block/potatoes_stage2.png", null],
  [T.POTATOES_3, "block/potatoes_stage3.png", null],
  [T.BEETROOTS_0, "block/beetroots_stage0.png", null],
  [T.BEETROOTS_1, "block/beetroots_stage1.png", null],
  [T.BEETROOTS_2, "block/beetroots_stage2.png", null],
  [T.BEETROOTS_3, "block/beetroots_stage3.png", null],

  [T.COAL_ORE, "block/coal_ore.png", null],
  [T.IRON_ORE, "block/iron_ore.png", null],
  [T.COPPER_ORE, "block/copper_ore.png", null],
  [T.GOLD_ORE, "block/gold_ore.png", null],
  [T.DIAMOND_ORE, "block/diamond_ore.png", null],
  [T.REDSTONE_ORE, "block/redstone_ore.png", null],
  [T.LAPIS_ORE, "block/lapis_ore.png", null],
  [T.IRON_BLOCK, "block/iron_block.png", null],
  [T.GOLD_BLOCK, "block/gold_block.png", null],
  [T.COPPER_BLOCK, "block/copper_block.png", null],
  [T.WOOL_WHITE, "block/white_wool.png", null],
  [T.WOOL_RED, "block/red_wool.png", null],
  [T.WOOL_BLUE, "block/blue_wool.png", null],
  [T.WOOL_YELLOW, "block/yellow_wool.png", null],
  [T.WOOL_GREEN, "block/green_wool.png", null],
  [T.WOOL_BROWN, "block/brown_wool.png", null],
  [T.WOOL_GRAY, "block/gray_wool.png", null],
  [T.WOOL_BLACK, "block/black_wool.png", null],
  [T.WOOL_ORANGE, "block/orange_wool.png", null],
  [T.WOOL_PURPLE, "block/purple_wool.png", null],
  [T.LADDER, "block/ladder.png", null],
  [T.BOOKSHELF, "block/bookshelf.png", null],
  [T.MOSS_BLOCK, "block/moss_block.png", null],
  [T.OBSIDIAN, "block/obsidian.png", null],
];

function hashNoise(x, y, seed) {
  let n = Math.imul(x * 374761393 + y * 668265263 + seed * 1442695041, 1274126177);
  n = (n ^ (n >>> 13)) >>> 0;
  return (n & 0xff) / 255;
}

function shadeHex(hex, delta) {
  const r = Math.min(255, Math.max(0, ((hex >> 16) & 255) + delta));
  const g = Math.min(255, Math.max(0, ((hex >> 8) & 255) + delta));
  const b = Math.min(255, Math.max(0, (hex & 255) + delta));
  return `rgb(${r},${g},${b})`;
}

function tileOrigin(tileId) {
  return [(tileId % ATLAS_GRID) * TILE_PX, Math.floor(tileId / ATLAS_GRID) * TILE_PX];
}

function loadImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function paintProceduralFallbacks(ctx) {
  const fillNoise = (tileId, baseHex, spread = 24, fn = null) => {
    const [ox, oy] = tileOrigin(tileId);
    ctx.clearRect(ox, oy, 16, 16);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const n = hashNoise(x, y, tileId + 7);
        const col = fn ? fn(x, y, n) : shadeHex(baseHex, Math.round((n - 0.5) * spread));
        if (!col) continue;
        ctx.fillStyle = col;
        ctx.fillRect(ox + x, oy + y, 1, 1);
      }
    }
  };

  fillNoise(T.STONE, 0x7d7d7d, 26);
  fillNoise(T.COBBLESTONE, 0x7a7a7a, 32, (x, y, n) =>
    (x + (y % 4) * 2) % 5 === 0 || y % 4 === 0 ? "#4e4e4e" : shadeHex(0x838383, Math.round((n - 0.5) * 30)),
  );
  fillNoise(T.STONE_BRICKS, 0x7b7b7b, 18, (x, y, n) =>
    y % 8 === 0 || (x + Math.floor(y / 8) * 8) % 16 === 0 ? "#525252" : shadeHex(0x808080, Math.round((n - 0.5) * 18)),
  );
  fillNoise(T.DEEPSLATE, 0x4b4b50, 22);
  fillNoise(T.ANDESITE, 0x848786, 24);
  fillNoise(T.DIORITE, 0xc8c8cb, 26);
  fillNoise(T.GRANITE, 0x956756, 24);
  fillNoise(T.GRAVEL, 0x827e7d, 32);
  fillNoise(T.SAND, 0xdbd0a2, 18);
  fillNoise(T.SANDSTONE_SIDE, 0xd8cb9b, 16);
  fillNoise(T.SANDSTONE_TOP, 0xe0d5a8, 12);
  fillNoise(T.CLAY, 0x9ea4b0, 16);
  fillNoise(T.DIRT, 0x866043, 30);
  fillNoise(T.COARSE_DIRT, 0x77553b, 34);
  fillNoise(T.MUD, 0x3c393c, 18);
  fillNoise(T.GRASS_TOP, 0x79c05a, 24);
  fillNoise(T.GRASS_SIDE, 0x866043, 28, (x, y, n) =>
    y < 3 + Math.floor(hashNoise(x, 0, 91) * 3)
      ? shadeHex(0x79c05a, Math.round((n - 0.5) * 22))
      : shadeHex(0x866043, Math.round((n - 0.5) * 28)),
  );
  fillNoise(T.GRASS_SIDE_SNOW, 0x866043, 28, (_x, y, n) =>
    y < 4 ? "#f4f8fc" : shadeHex(0x866043, Math.round((n - 0.5) * 26)),
  );
  fillNoise(T.PODZOL_TOP, 0x5c3f20, 26);
  fillNoise(T.PODZOL_SIDE, 0x7a5738, 24);
  fillNoise(T.DIRT_PATH_TOP, 0x947941, 22);
  fillNoise(T.DIRT_PATH_SIDE, 0x866043, 24);
  fillNoise(T.FARMLAND_DRY, 0x745033, 22, (_x, y, n) => (y % 4 === 0 ? "#553820" : shadeHex(0x7b5638, Math.round((n - 0.5) * 18))));
  fillNoise(T.FARMLAND_MOIST, 0x452815, 18, (_x, y, n) => (y % 4 === 0 ? "#2e190b" : shadeHex(0x4b2c17, Math.round((n - 0.5) * 16))));
  fillNoise(T.SNOW, 0xf3f8fc, 10);
  fillNoise(T.ICE, 0x91b8f8, 16);
  fillNoise(T.WATER, 0x3f76e4, 22);
  fillNoise(T.LAVA, 0xea580c, 42);
  fillNoise(T.BEDROCK, 0x383838, 45);
  fillNoise(T.PACKED_MUD, 0x8e6a4f, 22);
  fillNoise(T.MUD_BRICKS, 0x896851, 20, (x, y, n) =>
    y % 4 === 0 || (x + Math.floor(y / 4) * 4) % 8 === 0 ? "#664d3c" : shadeHex(0x8e6c54, Math.round((n - 0.5) * 18)),
  );
  fillNoise(T.BRICKS, 0x966053, 22, (x, y, n) =>
    y % 4 === 0 || (x + Math.floor(y / 4) * 4) % 8 === 0 ? "#b8aca0" : shadeHex(0x9a4d3f, Math.round((n - 0.5) * 22)),
  );
  fillNoise(T.TERRACOTTA, 0x985e43, 16);

  // Logs, planks, leaves
  for (const [logT, topT, barkHex, ringHex] of [
    [T.OAK_LOG, T.OAK_LOG_TOP, 0x6b5132, 0xa88754],
    [T.SPRUCE_LOG, T.SPRUCE_LOG_TOP, 0x3b2713, 0x735631],
    [T.BIRCH_LOG, T.BIRCH_LOG_TOP, 0xdcdad3, 0xc2b287],
    [T.DARK_OAK_LOG, T.DARK_OAK_LOG_TOP, 0x3c2e1a, 0x523f24],
  ]) {
    fillNoise(logT, barkHex, 24, (x, _y, n) => (x % 4 === 0 ? shadeHex(barkHex, -18) : shadeHex(barkHex, Math.round((n - 0.5) * 24))));
    fillNoise(topT, ringHex, 16, (x, y, n) => {
      const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
      return d > 6.5 ? shadeHex(barkHex, 0) : shadeHex(ringHex, Math.round((n - 0.5) * 18));
    });
  }
  for (const [plk, hex] of [
    [T.OAK_PLANKS, 0xa2824e],
    [T.SPRUCE_PLANKS, 0x725430],
    [T.BIRCH_PLANKS, 0xc0af79],
    [T.DARK_OAK_PLANKS, 0x422b14],
  ]) {
    fillNoise(plk, hex, 18, (x, y, n) =>
      y % 4 === 0 || (x === 8 && y % 8 < 4) ? shadeHex(hex, -18) : shadeHex(hex, Math.round((n - 0.5) * 16)),
    );
  }
  for (const [lf, hex] of [
    [T.OAK_LEAVES, 0x4b912b],
    [T.SPRUCE_LEAVES, 0x3d663d],
    [T.BIRCH_LEAVES, 0x628541],
  ]) {
    fillNoise(lf, hex, 28, (_x, _y, n) => (n < 0.2 ? null : shadeHex(hex, Math.round((n - 0.5) * 28))));
  }

  // Chest & Decorated Pot procedural crisp tiles (also used alongside entity PNGs)
  fillNoise(T.CHEST_TOP, 0x9d7033, 16, (x, y, n) =>
    x === 0 || x === 15 || y === 0 || y === 15 ? "#432e14" : shadeHex(0xa37436, Math.round((n - 0.5) * 16)),
  );
  fillNoise(T.CHEST_SIDE, 0x9d7033, 16, (x, y, n) =>
    x === 0 || x === 15 || y === 0 || y === 15 || y === 5 ? "#3b2811" : shadeHex(0x9e6f33, Math.round((n - 0.5) * 16)),
  );
  fillNoise(T.CHEST_FRONT, 0x9d7033, 16, (x, y, n) => {
    if (x >= 7 && x <= 8 && y >= 4 && y <= 7) return "#d4d4d8";
    if (x === 0 || x === 15 || y === 0 || y === 15 || y === 5) return "#3b2811";
    return shadeHex(0x9e6f33, Math.round((n - 0.5) * 16));
  });
  fillNoise(T.POT_SIDE, 0x9a5540, 18, (_x, y, n) =>
    y === 2 || y === 13 ? "#6b3829" : shadeHex(0x9c5742, Math.round((n - 0.5) * 18)),
  );
  fillNoise(T.POT_BASE, 0x824634, 16);

  // Crafting, furnace, barrel, composter, hay
  fillNoise(T.CRAFTING_TOP, 0x9e7344, 16);
  fillNoise(T.CRAFTING_FRONT, 0x92683b, 18);
  fillNoise(T.CRAFTING_SIDE, 0x8c6338, 18);
  fillNoise(T.FURNACE_TOP, 0x757575, 20);
  fillNoise(T.FURNACE_SIDE, 0x737373, 22);
  fillNoise(T.FURNACE_FRONT, 0x6e6e6e, 22, (x, y, n) =>
    x >= 4 && x <= 11 && ((y >= 3 && y <= 6) || (y >= 9 && y <= 13)) ? "#232323" : shadeHex(0x737373, Math.round((n - 0.5) * 20)),
  );
  fillNoise(T.FURNACE_FRONT_ON, 0x6e6e6e, 22, (x, y, n) =>
    x >= 4 && x <= 11 && y >= 9 && y <= 13 ? "#f97316" : x >= 4 && x <= 11 && y >= 3 && y <= 6 ? "#232323" : shadeHex(0x737373, Math.round((n - 0.5) * 20)),
  );
  fillNoise(T.BARREL_TOP, 0x8b673c, 16);
  fillNoise(T.BARREL_SIDE, 0x7d5b34, 18, (_x, y, n) => (y === 3 || y === 12 ? "#3d2e1e" : shadeHex(0x825f37, Math.round((n - 0.5) * 16))));
  fillNoise(T.BARREL_BOTTOM, 0x75542f, 16);
  fillNoise(T.COMPOSTER_SIDE, 0x785530, 18);
  fillNoise(T.COMPOSTER_TOP, 0x6b4b29, 16);
  fillNoise(T.COMPOSTER_BOTTOM, 0x6b4b29, 16);
  fillNoise(T.COMPOSTER_COMPOST, 0x567d2d, 22);
  fillNoise(T.HAY_SIDE, 0xd1a82e, 20, (_x, y, n) => (y === 4 || y === 11 ? "#b91c1c" : shadeHex(0xd4aa32, Math.round((n - 0.5) * 20))));
  fillNoise(T.HAY_TOP, 0xd4aa32, 20);

  // Torch, lantern, campfire, doors, plants, crops, wools
  fillNoise(T.TORCH, 0x7c5c34, 12, (x, y) => {
    if (x < 7 || x > 8 || y < 6) return null;
    if (y <= 7) return "#fef08a";
    if (y === 8) return "#f97316";
    return "#7c5c34";
  });
  fillNoise(T.SOUL_TORCH, 0x7c5c34, 12, (x, y) => {
    if (x < 7 || x > 8 || y < 6) return null;
    if (y <= 8) return "#38bdf8";
    return "#7c5c34";
  });
  fillNoise(T.LANTERN, 0xf59e0b, 20, (x, y) => {
    if (x >= 5 && x <= 10 && y >= 7 && y <= 14) return x === 5 || x === 10 || y === 7 || y === 14 ? "#334155" : "#fef08a";
    return null;
  });
  fillNoise(T.CAMPFIRE_LOG, 0x5c4228, 22);
  fillNoise(T.CAMPFIRE_LOG_LIT, 0x6b4423, 28, (_x, y, n) => (y > 10 ? "#ea580c" : shadeHex(0x5c4228, Math.round((n - 0.5) * 20))));
  fillNoise(T.CAMPFIRE_FIRE, 0xf97316, 30, (x, y, n) => {
    const w = 5 - Math.floor((15 - y) * 0.25);
    if (Math.abs(x - 7.5) > w) return null;
    return y > 10 ? "#fef08a" : shadeHex(0xf97316, Math.round((n - 0.5) * 30));
  });
  fillNoise(T.FIRE, 0xf97316, 30, (x, y) => (Math.abs(x - 7.5) > 6 && y < 6 ? null : y > 10 ? "#fef08a" : "#ea580c"));

  fillNoise(T.OAK_DOOR_TOP, 0x9b7645, 16, (x, y, n) =>
    (x >= 3 && x <= 6 && y >= 3 && y <= 10) || (x >= 9 && x <= 12 && y >= 3 && y <= 10) ? null : shadeHex(0x9b7645, Math.round((n - 0.5) * 16)),
  );
  fillNoise(T.OAK_DOOR_BOTTOM, 0x946f40, 16);
  fillNoise(T.SPRUCE_DOOR_TOP, 0x6b4e2e, 16);
  fillNoise(T.SPRUCE_DOOR_BOTTOM, 0x634729, 16);
  fillNoise(T.OAK_TRAPDOOR, 0x9b7645, 16, (x, y, n) =>
    (x >= 3 && x <= 6 && y >= 3 && y <= 6) || (x >= 9 && x <= 12 && y >= 9 && y <= 12) ? null : shadeHex(0x9b7645, Math.round((n - 0.5) * 16)),
  );
  fillNoise(T.SPRUCE_TRAPDOOR, 0x6b4e2e, 16);

  // Cutout foliage & crops
  for (const grassTile of [T.SHORT_GRASS, T.TALL_GRASS_BOTTOM, T.TALL_GRASS_TOP, T.FERN]) {
    fillNoise(grassTile, 0x6ab045, 24, (x, y, n) => {
      const blade = (x + Math.floor(y / 5)) % 3 === 0 && y > 3;
      return blade ? shadeHex(0x6ab045, Math.round((n - 0.5) * 26)) : null;
    });
  }
  for (let st = 0; st <= 7; st++) {
    const hTop = 14 - st * 1.6;
    fillNoise(T.WHEAT_0 + st, 0xd4aa32, 18, (x, y) => {
      if (y < hTop || x % 3 === 0) return null;
      return st >= 6 && y < hTop + 5 ? "#d9a938" : "#7fa332";
    });
  }
  for (let st = 0; st <= 3; st++) {
    const hTop = 13 - st * 2.5;
    fillNoise(T.CARROTS_0 + st, 0x4d9e2a, 18, (x, y) => (y < hTop || x % 3 === 0 ? null : st === 3 && y > 13 ? "#f97316" : "#4d9e2a"));
    fillNoise(T.POTATOES_0 + st, 0x55a630, 18, (x, y) => (y < hTop || x % 3 === 0 ? null : "#55a630"));
    fillNoise(T.BEETROOTS_0 + st, 0x4a8f29, 18, (x, y) => (y < hTop || x % 3 === 0 ? null : st === 3 && y > 13 ? "#9f1239" : "#4a8f29"));
  }
  for (const [wTile, wHex] of [
    [T.WOOL_WHITE, 0xebeef2],
    [T.WOOL_RED, 0xb02e26],
    [T.WOOL_BLUE, 0x3c44aa],
    [T.WOOL_YELLOW, 0xfed83d],
    [T.WOOL_GREEN, 0x5e7c16],
    [T.WOOL_BROWN, 0x835432],
    [T.WOOL_GRAY, 0x474f52],
    [T.WOOL_BLACK, 0x1d1d21],
    [T.WOOL_ORANGE, 0xf9801d],
    [T.WOOL_PURPLE, 0x8932b8],
  ]) {
    fillNoise(wTile, wHex, 14);
  }
}

export function createBlockAtlas(gl, onAtlasUpdated) {
  const canvas = document.createElement("canvas");
  canvas.width = ATLAS_PX;
  canvas.height = ATLAS_PX;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  const scratch = document.createElement("canvas");
  scratch.width = TILE_PX;
  scratch.height = TILE_PX;
  const sCtx = scratch.getContext("2d", { willReadFrequently: true });

  paintProceduralFallbacks(ctx);

  const texture = gl.createTexture();
  const uploadFullAtlas = () => {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };
  uploadFullAtlas();

  let currentBiomeKey = "default";
  let loadedSpecs = []; // `{ tileId, img, tintKind, frameCount }`
  let grassSideBaseImg = null;
  let grassSideOverlayImg = null;
  let chestNormalImg = null;
  let potSideImg = null;
  let potBaseImg = null;
  let animatedEntries = [];
  let lastAnimStep = -1;

  function resolveTintHex(tintKind, biomeCols) {
    if (!tintKind) return null;
    if (tintKind === "grass") return biomeCols.grass;
    if (tintKind === "foliage") return biomeCols.foliage;
    if (tintKind === "water") return biomeCols.water;
    if (tintKind === "spruce") return 0x619961;
    if (tintKind === "birch") return 0x80a755;
    return null;
  }

  function blitFrame(tileId, img, tintHex, frameIdx = 0, compositeOver = false) {
    const [ox, oy] = tileOrigin(tileId);
    const sy = frameIdx * TILE_PX;
    sCtx.clearRect(0, 0, TILE_PX, TILE_PX);
    sCtx.drawImage(img, 0, sy, TILE_PX, TILE_PX, 0, 0, TILE_PX, TILE_PX);

    if (tintHex !== null) {
      const id = sCtx.getImageData(0, 0, TILE_PX, TILE_PX);
      const d = id.data;
      const tr = (tintHex >> 16) & 255;
      const tg = (tintHex >> 8) & 255;
      const tb = tintHex & 255;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] === 0) continue;
        d[i] = Math.min(255, Math.round((d[i] * tr) / 255));
        d[i + 1] = Math.min(255, Math.round((d[i + 1] * tg) / 255));
        d[i + 2] = Math.min(255, Math.round((d[i + 2] * tb) / 255));
      }
      sCtx.putImageData(id, 0, 0);
    }

    if (!compositeOver) {
      ctx.clearRect(ox, oy, TILE_PX, TILE_PX);
    }
    ctx.drawImage(scratch, ox, oy);
  }

  function composeSpecialEntityBlockTiles() {
    // Extract 14x14 chest faces from `entity/chest/normal.png` (64x64 Mojang chest UV sheet)
    if (chestNormalImg && chestNormalImg.width >= 64) {
      const [topX, topY] = tileOrigin(T.CHEST_TOP);
      ctx.clearRect(topX, topY, 16, 16);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(chestNormalImg, 14, 0, 14, 14, topX, topY, 16, 16);

      const [sideX, sideY] = tileOrigin(T.CHEST_SIDE);
      ctx.clearRect(sideX, sideY, 16, 16);
      ctx.drawImage(chestNormalImg, 0, 14, 14, 5, sideX, sideY, 16, 6);
      ctx.drawImage(chestNormalImg, 0, 33, 14, 10, sideX, sideY + 6, 16, 10);

      const [frontX, frontY] = tileOrigin(T.CHEST_FRONT);
      ctx.clearRect(frontX, frontY, 16, 16);
      ctx.drawImage(chestNormalImg, 42, 14, 14, 5, frontX, frontY, 16, 6);
      ctx.drawImage(chestNormalImg, 42, 33, 14, 10, frontX, frontY + 6, 16, 10);
      // Silver latch
      ctx.fillStyle = "#d4d4d8";
      ctx.fillRect(frontX + 7, frontY + 4, 2, 4);
    }

    if (potSideImg) {
      const [px, py] = tileOrigin(T.POT_SIDE);
      ctx.clearRect(px, py, 16, 16);
      ctx.drawImage(potSideImg, 1, 0, 14, 16, px, py, 16, 16);
    }
    if (potBaseImg) {
      const [bx, by] = tileOrigin(T.POT_BASE);
      ctx.clearRect(bx, by, 16, 16);
      ctx.drawImage(potBaseImg, 0, 0, 16, 16, bx, by, 16, 16);
    }
  }

  function repaintAllFromJar(frameStep = 0) {
    const biomeCols = BIOME_PALETTES[currentBiomeKey] || BIOME_PALETTES.default;
    for (const item of loadedSpecs) {
      const fIdx = item.frameCount > 1 ? frameStep % item.frameCount : 0;
      blitFrame(item.tileId, item.img, resolveTintHex(item.tintKind, biomeCols), fIdx, false);
    }
    if (grassSideBaseImg) {
      blitFrame(T.GRASS_SIDE, grassSideBaseImg, null, 0, false);
      if (grassSideOverlayImg) {
        blitFrame(T.GRASS_SIDE, grassSideOverlayImg, biomeCols.grass, 0, true);
      }
    }
    composeSpecialEntityBlockTiles();
    uploadFullAtlas();
  }

  // Kick off non-blocking load from `/api/mc-assets/status` -> `/api/mc-tex/...`
  void (async () => {
    try {
      const res = await fetch("/api/mc-assets/status");
      if (!res.ok) return;
      const status = await res.json();
      if (!status.available) return;

      const jobs = TEXTURE_SPECS.map(async ([tileId, rel, tintKind]) => {
        const img = await loadImage(`/api/mc-tex/${rel}`);
        if (!img || img.width < 16 || img.height < 16) return null;
        const frameCount = Math.max(1, Math.floor(img.height / TILE_PX));
        return { tileId, img, tintKind, frameCount };
      });

      const [specResults, gsBase, gsOverlay, chestImg, pSide, pBase] = await Promise.all([
        Promise.all(jobs),
        loadImage("/api/mc-tex/block/grass_block_side.png"),
        loadImage("/api/mc-tex/block/grass_block_side_overlay.png"),
        loadImage("/api/mc-tex/entity/chest/normal.png"),
        loadImage("/api/mc-tex/entity/decorated_pot/decorated_pot_side.png"),
        loadImage("/api/mc-tex/entity/decorated_pot/decorated_pot_base.png"),
      ]);

      loadedSpecs = specResults.filter(Boolean);
      animatedEntries = loadedSpecs.filter((s) => s.frameCount > 1);
      grassSideBaseImg = gsBase;
      grassSideOverlayImg = gsOverlay;
      chestNormalImg = chestImg;
      potSideImg = pSide;
      potBaseImg = pBase;

      repaintAllFromJar(0);
      if (onAtlasUpdated) onAtlasUpdated();
    } catch {
      // Keep crisp procedural fallback tiles
    }
  })();

  return {
    texture,

    setBiome(biomeName) {
      const nextCols = pickBiomeColors(biomeName);
      const nextKey =
        Object.entries(BIOME_PALETTES).find(([, v]) => v === nextCols)?.[0] || "default";
      if (nextKey !== currentBiomeKey) {
        currentBiomeKey = nextKey;
        if (loadedSpecs.length > 0) {
          repaintAllFromJar(Math.max(0, lastAnimStep));
        }
      }
    },

    /** Steps animated water, fire, campfire, and lantern tiles at ~9 Hz without rebuilding meshes! */
    stepAnimations(nowMs) {
      if (animatedEntries.length === 0) return;
      const step = Math.floor(nowMs / 115);
      if (step === lastAnimStep) return;
      lastAnimStep = step;

      const biomeCols = BIOME_PALETTES[currentBiomeKey] || BIOME_PALETTES.default;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      for (const anim of animatedEntries) {
        const fIdx = step % anim.frameCount;
        blitFrame(anim.tileId, anim.img, resolveTintHex(anim.tintKind, biomeCols), fIdx, false);
        const [ox, oy] = tileOrigin(anim.tileId);
        const sub = ctx.getImageData(ox, oy, TILE_PX, TILE_PX);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, ox, oy, TILE_PX, TILE_PX, gl.RGBA, gl.UNSIGNED_BYTE, sub);
      }
    },
  };
}
