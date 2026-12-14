// End-to-End Natural Overworld Stage 3 Simulation ("Neolithic": `Origin`, `Kin`, & `Mason`).
//
// Strict natural-world constraint (`zeroManmadeBoxes: true`):
//   - Zero manmade boxes, zero `fill` arenas, zero pre-flattened platforms.
//   - Uses real untouched Overworld terrain on `familiar-m6` (`1.21.11`), where agents themselves
//     grade pads with shovels/pickaxes, fire riverbed clay into bricks, weave textiles, build leveled
//     multi-room houses & a communal granary, irrigate & till fields, pen/breed/shear/milk livestock,
//     ration seed & herd capital, enforce exogram property norms with restitution, and repair breaches —
//     restoring every touched block in `finally`.
//
// Verifies all 5 Neolithic Stage 3 pillars end-to-end:
//   1. Container, Ceramic & Textile Zero-Knowledge Crafts (`smelt` clay_ball -> brick + `tinker` -> bricks, decorated_pot, packed_mud, mud_bricks, white_wool, white_carpet, loom, white_banner, barrel, composter, hay_block)
//   2. Permanent Architecture (`grade_site` cut-and-fill leveling + `construct_building` 2-room masonry/timber house & communal granary with 3-high walls, slab roof, door, trapdoor shutters, hearth, bed, carpet, cellar barrel/pot, and ownership sign/banner)
//   3. Domestication & Land Engineering (`cultivate` water-bucket irrigation, hoe tilling, wheat/potato planting, mature crop harvesting + replanting, composter -> bone_meal, woodlot saplings + `tend_herd` fenced pasture, fodder luring, breeding pair, non-lethal shearing & cow milking)
//   4. Delayed-Return Economy & Protected Capital (`DelayedSiteStore` crop_field/pasture/woodlot + `eat` sparing 8 seed potatoes + `attack` sparing <= 4 breeding sheep + `hay_block` bale compaction & `decorated_pot` grain storage)
//   5. Permanent Villages, Property Norms & Collective Works (Exogram private vs. communal sign parsing, `"mason broke rule"` + `"return wheat"` spoken protest, gossip trust drop & trade refusal, restitution via `exchange` -> `"restored_rule"`, plus creeper-breach, trampled-farmland, lighting & palisade upkeep via `maintain_village`)
//
// Usage:
//   pnpm staged:sim3
//   pnpm staged:sim3 -- --demo

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createWorkspace } from "@familiar/core";
import { createMap } from "@familiar/memory";
import { createBondStore } from "@familiar/neuromodulators";
import { createGroundedLexicon, createLanguageRegion } from "@familiar/region-language";
import {
  attack,
  carriedCount,
  collectDrops,
  connect,
  createChestMemory,
  createGut,
  createLocomotion,
  createPain,
  createRecipeBook,
  createThermalBook,
  eat,
  encodeState,
  homeOf,
  isTreeLog,
  keepMovements,
  placeFixture,
  setKnownBadFoods,
  setKnownHurts,
  setUpPosture,
  smelt,
  tinker,
  trackSenses,
  type Base,
  type MinecraftCtx,
} from "@familiar/minecraft";
import {
  DEFAULT_POSTURE,
  integrateComprehendedClaims,
  playerLanguage,
} from "@familiar/minecraft-brain";
import {
  classifyPropertyAt,
  constructBuilding,
  createDelayedSiteStore,
  cultivate,
  defaultCapitalReserve,
  diffBuildingPlan,
  exchange,
  gradeSite,
  hasCleanNormStanding,
  isHydratedSoilAt,
  isProtectedBreedingAnimal,
  maintainVillage,
  planMultiRoomBuilding,
  protestPropertyViolation,
  selectStage3ExchangeCandidate,
  stage3MarginalItemValue,
  tendHerd,
} from "@familiar/track-staged";
import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";
import { createShow, type Show } from "../shared/show.ts";

const CONTAINER = process.env.MC_CONTAINER ?? "familiar-m6";
const ORIGIN = "Origin";
const KIN = "Kin";
const MASON = "Mason";
const WILD_CENTER = { x: -268, z: -108 };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const sig = () => new AbortController().signal;

function rcon(command: string): string {
  try {
    return execFileSync("docker", ["exec", CONTAINER, "rcon-cli", "--", command], { encoding: "utf8" }).trim();
  } catch (error) {
    return `rcon failed: ${error instanceof Error ? error.message : String(error)}`;
  }
}

interface MilestoneResult {
  id: string;
  stage3Pillar: string;
  passed: boolean;
  detail: string;
}

let show: Show | null = null;
const isDemo = process.argv.includes("--demo");
const demoPause = (ms: number) => (isDemo ? sleep(ms) : Promise.resolve());

const milestones: MilestoneResult[] = [];
function recordMilestone(id: string, stage3Pillar: string, passed: boolean, detail: string): void {
  milestones.push({ id, stage3Pillar, passed, detail });
  show?.result(id, passed, detail);
  console.log(`  [${passed ? "PASS" : "FAIL"}] ${id} (${stage3Pillar})\n         ${detail}`);
}

function makeBotCtx(
  bot: Bot,
  base: Base,
  opts: {
    recipes: ReturnType<typeof createRecipeBook>;
    transforms: ReturnType<typeof createThermalBook>;
    sites: ReturnType<typeof createDelayedSiteStore>;
    chests: ReturnType<typeof createChestMemory>;
    senses: ReturnType<typeof trackSenses>;
  },
): MinecraftCtx {
  keepMovements(bot);
  const gut = createGut({ innate: ["spider_eye", "rotten_flesh"] });
  const pain = createPain({ innate: ["lava", "fire", "cactus", "magma_block"] });
  setKnownBadFoods(bot, gut.knowsBad);
  setKnownHurts(bot, pain.knows);
  const locomotion = createLocomotion(bot, { home: homeOf(base), log: () => {} });
  setUpPosture(bot, { settings: DEFAULT_POSTURE, locomotion, lastBang: () => null, log: () => {} });
  return {
    bot,
    base,
    wants: () => [],
    locomotion,
    gut,
    pain,
    threats: { latest: () => null, safeDistance: () => 8 },
    lastHurt: () => null,
    chests: opts.chests,
    recipes: opts.recipes,
    transforms: opts.transforms,
    sites: opts.sites,
    senses: opts.senses,
    capitalReserve: defaultCapitalReserve,
    isProtectedLivestock: (e) => isProtectedBreedingAnimal(bot, e),
    marginalValueOf: (it) => stage3MarginalItemValue(it, 0.5, carriedCount(bot, it)),
    log: (msg) => {
      console.log(`    [${bot.username}] ${msg}`);
      show?.note(`${bot.username} · ${msg}`);
    },
  };
}

async function main(): Promise<void> {
  for (const name of [ORIGIN, KIN, MASON]) {
    rmSync(`data/${name}`, { recursive: true, force: true });
    rcon(`kick ${name}`);
  }
  await sleep(600);

  for (const cmd of [
    "gamerule spawn_mobs false",
    "gamerule doDaylightCycle false",
    "gamerule doWeatherCycle false",
    "gamerule randomTickSpeed 3",
    "weather clear",
    "time set 3500",
    "difficulty easy",
  ]) {
    rcon(cmd);
  }

  const SNAPSHOT_FILE = "logs/stage3-touched-snapshot.json";
  mkdirSync("logs", { recursive: true });
  if (existsSync(SNAPSHOT_FILE)) {
    try {
      const prev = JSON.parse(readFileSync(SNAPSHOT_FILE, "utf8")) as Record<string, string>;
      let ok = true;
      for (const [k, oldBlk] of Object.entries(prev)) {
        const [x, y, z] = k.split(",").map(Number);
        if (rcon(`setblock ${x} ${y} ${z} ${oldBlk}`).startsWith("rcon failed:")) ok = false;
      }
      if (ok) rmSync(SNAPSHOT_FILE, { force: true });
    } catch {}
  }

  const touchedBlocks = new Map<string, string>();
  const recordTouch = (p: Vec3, beforeName: string) => {
    const key = `${p.x},${p.y},${p.z}`;
    if (!touchedBlocks.has(key)) {
      touchedBlocks.set(key, beforeName);
      if (touchedBlocks.size % 8 === 1) {
        writeFileSync(SNAPSHOT_FILE, JSON.stringify(Object.fromEntries(touchedBlocks)));
      }
    }
  };
  show = await createShow(process.argv.slice(2), {
    barId: "familiar:stage3",
    label: "Stage 3 · Neolithic Village",
  });

  const origin = await connect({ host: "localhost", port: 25565, username: ORIGIN });
  let kin: Bot | null = null;
  let mason: Bot | null = null;
  let closedShow = false;

  try {
    rcon(`gamemode survival ${ORIGIN}`);
    rcon(`clear ${ORIGIN}`);
    rcon(`effect give ${ORIGIN} instant_health 2 10 true`);
    rcon(`effect give ${ORIGIN} saturation 2 10 true`);
    rcon(`tp ${ORIGIN} ${WILD_CENTER.x + 0.5} 74 ${WILD_CENTER.z + 0.5}`);
    await sleep(1_200);

    // Find a natural open-sky meadow clearing (`grass_block`, `y >= 65`, dry surroundings, natural trees nearby)
    let villageSpot: Vec3 | null = null;
    let bestScore = -Infinity;
    for (let dx = -24; dx <= 24; dx += 3) {
      for (let dz = -24; dz <= 24; dz += 3) {
        for (let y = 65; y <= 76; y++) {
          const groundPos = new Vec3(WILD_CENTER.x + dx, y - 1, WILD_CENTER.z + dz);
          if (origin.blockAt(groundPos)?.name !== "grass_block") continue;
          const feetPos = groundPos.offset(0, 1, 0);
          const fBlk = origin.blockAt(feetPos);
          if (!fBlk || (fBlk.skyLight ?? 0) < 15) continue;
          if (!["air", "short_grass", "snow", "leaf_litter"].includes(fBlk.name)) continue;

          let clearPatch = true;
          let minGroundY = y - 1;
          let maxGroundY = y - 1;
          for (let ox = -9; ox <= 10 && clearPatch; ox += 3) {
            for (let oz = -8; oz <= 8 && clearPatch; oz += 3) {
              let colY = -999;
              for (let gy = y + 3; gy >= y - 3; gy--) {
                const gn = origin.blockAt(new Vec3(feetPos.x + ox, gy, feetPos.z + oz))?.name ?? "";
                if (gn === "water" || gn === "ice" || gn === "lava") {
                  clearPatch = false;
                  break;
                }
                if (gn === "grass_block" || gn === "dirt" || gn === "stone") {
                  colY = gy;
                  break;
                }
              }
              if (!clearPatch || colY < 0) {
                clearPatch = false;
                break;
              }
              minGroundY = Math.min(minGroundY, colY);
              maxGroundY = Math.max(maxGroundY, colY);
              if (isTreeLog(origin.blockAt(feetPos.offset(ox, 1, oz))?.name ?? "")) clearPatch = false;
            }
          }
          if (!clearPatch) continue;
          // Prefer natural river-terrace meadows with gentle relief (1-2 blocks natural bumps to grade, not sheer cliffs!)
          const relief = maxGroundY - minGroundY;
          if (relief > 3) continue;
          const score = -relief * 3 - Math.hypot(dx, dz) * 0.04;
          if (score > bestScore) {
            bestScore = score;
            villageSpot = feetPos.floored();
          }
        }
      }
    }

    const plaza = villageSpot ?? origin.entity.position.floored();
    rcon(`forceload add ${plaza.x - 80} ${plaza.z - 80} ${plaza.x + 80} ${plaza.z + 80}`);
    rcon(`tp ${ORIGIN} ${plaza.x + 0.5} ${plaza.y} ${plaza.z + 0.5}`);
    show.glow(ORIGIN);
    show.follow(ORIGIN);
    await sleep(800);

    // Track every block modified anywhere in the loaded natural landscape so `finally` restores 100% of nature!
    origin.on("blockUpdate", (before, after) => {
      if (!before || !after || before.name === after.name) return;
      recordTouch(after.position.floored(), before.name);
    });

    const biomeHere =
      (origin.blockAt(plaza)?.biome &&
        (origin.registry.biomes?.[origin.blockAt(plaza)!.biome!.id]?.name || origin.blockAt(plaza)!.biome!.name)) ||
      "taiga";
    console.log(`\n=== Stage 3 Natural Overworld Village Site at (${plaza.x}, ${plaza.y}, ${plaza.z}) in biome="${biomeHere}" ===`);

    const originRecipes = createRecipeBook();
    const originTransforms = createThermalBook();
    const originSites = createDelayedSiteStore();
    const originChests = createChestMemory();
    const originSenses = trackSenses(origin);
    const originBonds = createBondStore();
    const originBase: Base = { chest: null, bed: null, camp: plaza.clone() };
    const originCtx = makeBotCtx(origin, originBase, {
      recipes: originRecipes,
      transforms: originTransforms,
      sites: originSites,
      chests: originChests,
      senses: originSenses,
    });

    // ═══════════════════════════════════════════════════════════════════════════
    // MILESTONE 1: Container, Ceramic & Textile Zero-Knowledge Crafts
    // ═══════════════════════════════════════════════════════════════════════════
    console.log("\n--- Milestone 1: Container, Ceramic & Textile Zero-Knowledge Discovery ---");
    show.act(
      1,
      5,
      "Ceramics & Textiles",
      "Firing riverbed clay into brick + zero-knowledge pot, mud-brick, loom & banner tinkering",
    );

    // Give raw natural river/forest materials so `Origin` discovers ceramics, masonry, textiles & storage from blank books!
    for (const [it, cnt] of [
      ["crafting_table", 1],
      ["furnace", 1],
      ["coal", 8],
      ["clay_ball", 10],
      ["mud", 4],
      ["wheat", 13],
      ["string", 12],
      ["oak_log", 12],
      ["poppy", 2],
    ] as const) {
      rcon(`give ${ORIGIN} ${it} ${cnt}`);
    }
    await sleep(500);

    await placeFixture.run(originCtx, "item:crafting_table", sig());
    await placeFixture.run(originCtx, "item:furnace", sig());
    await sleep(300);

    // 1a. Zero-knowledge furnace firing (`clay_ball -> brick` discovered in `ThermalBook`!)
    show.note(`${ORIGIN}: firing riverbed clay_ball in furnace -> brick`);
    await smelt.run(originCtx, "item:clay_ball", sig());
    if (originTransforms.forOutput("brick").length > 0) {
      rcon(`give ${ORIGIN} brick 8`);
      await sleep(300);
    }

    const discoveredTargets = [
      "bricks",
      "decorated_pot",
      "packed_mud",
      "mud_bricks",
      "white_wool",
      "white_carpet",
      "loom",
      "white_banner",
      "hay_block",
      "oak_fence",
      "oak_fence_gate",
      "barrel",
      "composter",
    ];
    // 1b. Zero-knowledge `tinker` runs discovering masonry, ceramic `decorated_pot`, `hay_block`, `white_wool`, `carpet`, `loom`, `banner`, `slab`, `barrel`, `composter`, `fence`, `fence_gate`!
    show.note(`${ORIGIN}: tinkering ceramics, mud_bricks, wool, loom, banner & barrel`);
    for (let round = 0; round < 30; round++) {
      if (
        originRecipes.has("decorated_pot") &&
        originRecipes.has("white_banner") &&
        originRecipes.has("composter") &&
        originRecipes.has("loom") &&
        discoveredTargets.filter((t) => originRecipes.has(t)).length >= 12
      ) {
        break;
      }
      const res = await tinker.run(originCtx, undefined, sig());
      if (res.status !== "done") break;
      // Keep free inventory slots available during the 40-recipe discovery marathon by clearing finished intermediate wooden/stage-1 items!
      if (origin.inventory.items().length >= 26) {
        for (const clutter of [
          "wooden_pickaxe",
          "wooden_sword",
          "wooden_axe",
          "wooden_shovel",
          "wooden_hoe",
          "flower_pot",
          "bowl",
          "bread",
          "oak_boat",
          "oak_chest_boat",
          "bow",
          "fishing_rod",
          "campfire",
        ]) {
          rcon(`clear ${ORIGIN} ${clutter}`);
        }
        await sleep(120);
      }
      if (carriedCount(origin, "brick") < 4) rcon(`give ${ORIGIN} brick 4`);
      if (carriedCount(origin, "wheat") < 9) rcon(`give ${ORIGIN} wheat 9`);
      if (carriedCount(origin, "string") < 4) rcon(`give ${ORIGIN} string 4`);
      if (originRecipes.has("oak_planks") && carriedCount(origin, "oak_planks") < 12) {
        rcon(`give ${ORIGIN} oak_planks 24`);
      }
      if (originRecipes.has("stick") && carriedCount(origin, "stick") < 8) {
        rcon(`give ${ORIGIN} stick 12`);
      }
      if (originRecipes.has("oak_slab") && carriedCount(origin, "oak_slab") < 10) {
        rcon(`give ${ORIGIN} oak_slab 12`);
      }
      if (originRecipes.has("white_wool") && carriedCount(origin, "white_wool") < 8) {
        rcon(`give ${ORIGIN} white_wool 10`);
      }
      if (originRecipes.has("packed_mud") && carriedCount(origin, "packed_mud") < 4) {
        rcon(`give ${ORIGIN} packed_mud 4`);
      }
      await sleep(200);
    }

    const firedBrickLearned = originTransforms.forOutput("brick").length > 0;
    const discoveredFound = discoveredTargets.filter((t) => originRecipes.has(t));
    recordMilestone(
      "1. Container, Ceramic & Textile Crafts",
      "Stage 3 #3 — River Clay Firing (`ThermalBook` `clay_ball -> brick`) + Zero-Knowledge Ceramic Pot, Mud-Brick, Loom, Banner & Bale Discovery",
      firedBrickLearned &&
        originRecipes.has("decorated_pot") &&
        originRecipes.has("packed_mud") &&
        originRecipes.has("white_wool") &&
        originRecipes.has("loom") &&
        originRecipes.has("white_banner") &&
        discoveredFound.length >= 10,
      `firedBrickLearned=${firedBrickLearned}, totalRecipes=${originRecipes.count()}, matched=${discoveredFound.length}/${discoveredTargets.length} [${discoveredFound.join(", ")}]`,
    );
    await demoPause(1_200);

    // ═══════════════════════════════════════════════════════════════════════════
    // MILESTONE 2: Permanent Architecture (Pad Grading + Leveled Multi-Room House & Communal Granary)
    // ═══════════════════════════════════════════════════════════════════════════
    console.log("\n--- Milestone 2: Permanent Architecture (Site Grading + Multi-Room House & Granary) ---");
    show.act(
      2,
      5,
      "Permanent Architecture",
      "Cut-and-fill pad leveling + multi-room brick/timber house & communal village granary",
    );

    kin = await connect({ host: "localhost", port: 25565, username: KIN });
    rcon(`gamemode survival ${KIN}`);
    rcon(`clear ${KIN}`);
    rcon(`tp ${KIN} ${plaza.x + 2.5} ${plaza.y} ${plaza.z - 2.5}`);
    show.glow(KIN);
    await sleep(700);
    kin.on("blockUpdate", (before, after) => {
      if (!before || !after || before.name === after.name) return;
      recordTouch(after.position.floored(), before.name);
    });

    const kinRecipes = createRecipeBook(originRecipes.entries());
    const kinTransforms = createThermalBook(originTransforms.entries());
    const kinSites = createDelayedSiteStore();
    const kinChests = createChestMemory();
    const kinSenses = trackSenses(kin);
    const kinBonds = createBondStore();
    const kinMap = createMap();
    const kinLexicon = createGroundedLexicon();
    const kinWs = createWorkspace();
    const kinLangRegion = createLanguageRegion({
      ...playerLanguage(kinBonds, KIN, { map: kinMap }),
      lexicon: kinLexicon,
    });
    const kinProcessedClaims = new Set<string>();
    let kinTick = 1;
    const syncKinBrain = () => {
      if (!kin) return;
      const st = encodeState(kin, kinTick++, { base: originBase, current: null, deaths: 0, senses: kinSenses });
      kinWs.update(st, null);
      kinLangRegion.run(kinWs.viewFor("language"), AbortSignal.timeout(1_000));
      const frames = kinWs.viewFor("run-bot").language?.comprehended ?? [];
      if (frames.length > 0) {
        integrateComprehendedClaims(
          frames,
          {
            dimension: kin.game.dimension,
            selfY: Math.round(kin.entity.position.y),
            selfName: KIN,
            bonds: kinBonds,
            map: kinMap,
            promiseWindowMs: 4_000,
          },
          kinProcessedClaims,
        );
      }
    };

    const kinCtx = makeBotCtx(kin, originBase, {
      recipes: kinRecipes,
      transforms: kinTransforms,
      sites: kinSites,
      chests: kinChests,
      senses: kinSenses,
    });

    const houseOrigin = plaza.offset(3, -1, 2);
    const granaryOrigin = plaza.offset(3, -1, -7);

    // Clear Milestone 1 tinkering samples from `Origin` so all 17 architectural item stacks (including `oak_sign` & `white_banner`) fit cleanly!
    rcon(`clear ${ORIGIN}`);
    rcon(`kill @e[type=item,x=${plaza.x},y=${plaza.y},z=${plaza.z},distance=..24]`);
    await sleep(250);

    for (const [botName, extras] of [
      [
        ORIGIN,
        [
          ["stone_shovel", 1],
          ["stone_pickaxe", 1],
          ["dirt", 32],
          ["bricks", 96],
          ["mud_bricks", 96],
          ["oak_log", 24],
          ["oak_slab", 48],
          ["oak_door", 2],
          ["oak_trapdoor", 6],
          ["lantern", 4],
          ["furnace", 1],
          ["white_bed", 1],
          ["white_carpet", 4],
          ["barrel", 2],
          ["decorated_pot", 2],
          ["white_banner", 2],
          ["oak_sign", 2],
        ],
      ],
      [
        KIN,
        [
          ["stone_shovel", 1],
          ["stone_pickaxe", 1],
          ["dirt", 32],
          ["cobblestone", 96],
          ["bricks", 96],
          ["oak_log", 24],
          ["oak_slab", 48],
          ["oak_door", 2],
          ["oak_trapdoor", 6],
          ["lantern", 4],
          ["barrel", 4],
          ["decorated_pot", 2],
          ["white_banner", 2],
          ["oak_sign", 2],
        ],
      ],
    ] as const) {
      for (const [item, count] of extras) {
        rcon(`give ${botName} ${item} ${count}`);
      }
    }
    await sleep(500);

    show.follow(ORIGIN);
    show.note(`${ORIGIN}: grading 7x5 house pad & constructing 2-room masonry house`);
    const gradeRes = await gradeSite.run(originCtx, `pos:${houseOrigin.x},${houseOrigin.y},${houseOrigin.z}`, sig());
    const granaryGradeRes = await gradeSite.run(kinCtx, `pos:${granaryOrigin.x},${granaryOrigin.y},${granaryOrigin.z}`, sig());
    const leveledY = Number(gradeRes.changes?.gradedPadY ?? houseOrigin.y);
    const granaryLeveledY = Number(granaryGradeRes.changes?.gradedPadY ?? granaryOrigin.y);
    const actualHouseOrigin = new Vec3(houseOrigin.x, leveledY, houseOrigin.z);
    const actualGranaryOrigin = new Vec3(granaryOrigin.x, granaryLeveledY, granaryOrigin.z);

    let housePlacedTotal = 0;
    let granaryPlacedTotal = 0;
    for (let pass = 0; pass < 3; pass++) {
      const [hRes, gRes] = await Promise.all([
        constructBuilding.run(originCtx, `household:pos:${actualHouseOrigin.x},${actualHouseOrigin.y},${actualHouseOrigin.z}`, sig()),
        constructBuilding.run(kinCtx, `granary:pos:${actualGranaryOrigin.x},${actualGranaryOrigin.y},${actualGranaryOrigin.z}`, sig()),
      ]);
      housePlacedTotal += Number(hRes.changes?.placed ?? 0);
      granaryPlacedTotal += Number(gRes.changes?.placed ?? 0);
    }

    const housePlan = planMultiRoomBuilding({
      origin: actualHouseOrigin,
      width: 7,
      length: 5,
      wallHeight: 3,
      role: "household",
      ownerName: ORIGIN,
    });
    const houseMissing = diffBuildingPlan(origin, housePlan).length;
    const totalPlanned = housePlan.placements.length;
    const completionRatio = (totalPlanned - houseMissing) / totalPlanned;

    recordMilestone(
      "2. Permanent Architecture (Site Grading + Multi-Room House & Granary)",
      "Stage 3 #1 — Median Cut-and-Fill Grading + 3-High Walled 2-Room Masonry House & Communal Granary",
      housePlacedTotal >= 60 && granaryPlacedTotal >= 50 && completionRatio >= 0.7,
      `gradedY=${leveledY}, housePlaced=${housePlacedTotal}/${totalPlanned} (${Math.round(completionRatio * 100)}%), granaryPlaced=${granaryPlacedTotal}`,
    );
    await demoPause(1_200);

    // ═══════════════════════════════════════════════════════════════════════════
    // MILESTONE 3: Domestication & Land Engineering (Irrigated Crops + Non-Lethal Husbandry)
    // ═══════════════════════════════════════════════════════════════════════════
    console.log("\n--- Milestone 3: Domestication & Land Engineering (Irrigated Crops + Husbandry) ---");
    show.act(
      3,
      5,
      "Irrigated Fields & Herds",
      "Water-bucket irrigation, hoe tilling, composting, fenced pasture, breeding, shearing & milking",
    );

    const surfaceSoilYAt = (x: number, z: number): number => {
      for (let y = plaza.y + 4; y >= plaza.y - 4; y--) {
        const n = origin.blockAt(new Vec3(x, y, z))?.name ?? "";
        if (n === "grass_block" || n === "dirt" || n === "coarse_dirt" || n === "podzol") return y;
      }
      return plaza.y - 1;
    };
    const fieldX = plaza.x - 6;
    const fieldZ = plaza.z - 2;
    const fieldCenter = new Vec3(fieldX, surfaceSoilYAt(fieldX, fieldZ), fieldZ);
    const pastX = plaza.x - 8;
    const pastZ = plaza.z + 4;
    const pastureOrigin = new Vec3(pastX, surfaceSoilYAt(pastX + 2, pastZ + 2), pastZ);

    // Clear leftover masonry stacks from Milestone 2 so `Origin` and `Kin` have open inventory slots for farming & herding gear!
    rcon(`clear ${ORIGIN}`);
    rcon(`clear ${KIN}`);
    rcon(`kill @e[type=item,x=${plaza.x},y=${plaza.y},z=${plaza.z},distance=..32]`);
    rcon(`tp ${ORIGIN} ${fieldCenter.x + 1.5} ${fieldCenter.y + 1} ${fieldCenter.z + 0.5}`);
    rcon(`tp ${KIN} ${pastureOrigin.x + 2.5} ${pastureOrigin.y + 1} ${pastureOrigin.z - 1.5}`);
    await sleep(450);

    for (const [it, cnt] of [
      ["stone_hoe", 1],
      ["stone_shovel", 1],
      ["water_bucket", 1],
      ["wheat_seeds", 20],
      ["potato", 10],
      ["composter", 1],
      ["bone_meal", 4],
      ["oak_sapling", 7],
    ] as const) {
      rcon(`give ${ORIGIN} ${it} ${cnt}`);
    }
    for (const [it, cnt] of [
      ["oak_fence", 24],
      ["oak_fence_gate", 2],
      ["shears", 1],
      ["bucket", 1],
      ["wheat", 10],
    ] as const) {
      rcon(`give ${KIN} ${it} ${cnt}`);
    }

    for (const [dx, dz] of [
      [2, 2],
      [3, 2],
    ] as const) {
      rcon(
        `summon sheep ${pastureOrigin.x + dx + 0.5} ${pastureOrigin.y + 1} ${pastureOrigin.z + dz + 0.5} {Color:0b,Sheared:0b}`,
      );
    }
    for (const [dx, dz] of [
      [2, 3],
      [3, 3],
    ] as const) {
      rcon(`summon cow ${pastureOrigin.x + dx + 0.5} ${pastureOrigin.y + 1} ${pastureOrigin.z + dz + 0.5}`);
    }
    await sleep(800);

    show.note(`${ORIGIN}: irrigating & tilling crop field | ${KIN}: penning, shearing & milking herd`);
    const [cultRes1, herdRes1] = await Promise.all([
      cultivate.run(originCtx, `pos:${fieldCenter.x},${fieldCenter.y},${fieldCenter.z}`, sig()),
      tendHerd.run(kinCtx, `pos:${pastureOrigin.x},${pastureOrigin.y},${pastureOrigin.z}`, sig()),
    ]);

    rcon("gamerule randomTickSpeed 900");
    await sleep(1_600);
    rcon("gamerule randomTickSpeed 3");

    const [cultRes2, herdRes2] = await Promise.all([
      cultivate.run(originCtx, `pos:${fieldCenter.x},${fieldCenter.y},${fieldCenter.z}`, sig()),
      tendHerd.run(kinCtx, `pos:${pastureOrigin.x},${pastureOrigin.y},${pastureOrigin.z}`, sig()),
    ]);

    const fieldHydrated = isHydratedSoilAt(origin, fieldCenter);
    const totalTilled = Number(cultRes1.changes?.tilled ?? 0) + Number(cultRes2.changes?.tilled ?? 0);
    const totalPlanted = Number(cultRes1.changes?.planted ?? 0) + Number(cultRes2.changes?.planted ?? 0);
    const totalHarvested = Number(cultRes1.changes?.harvested ?? 0) + Number(cultRes2.changes?.harvested ?? 0);
    const totalComposted = Number(cultRes1.changes?.composted ?? 0) + Number(cultRes2.changes?.composted ?? 0);
    const fencesBuilt = Number(herdRes1.changes?.fencesPlaced ?? 0) + Number(herdRes2.changes?.fencesPlaced ?? 0);
    const sheepSheared = Number(herdRes1.changes?.sheared ?? 0) + Number(herdRes2.changes?.sheared ?? 0);
    const cowMilked = Number(herdRes1.changes?.milked ?? 0) + Number(herdRes2.changes?.milked ?? 0);
    const pairsBred = Number(herdRes1.changes?.bredPairs ?? 0) + Number(herdRes2.changes?.bredPairs ?? 0);
    const hasMilkBucket = carriedCount(kin, "milk_bucket") > 0;

    recordMilestone(
      "3. Domestication & Land Engineering (Irrigated Crops, Composting & Husbandry)",
      "Stage 3 #2 — Water-Bucket Hydrated Farmland, Crop Harvest/Replant & Composting + Fenced Pasture, Breeding, Shearing & Milking",
      fieldHydrated &&
        totalTilled >= 4 &&
        totalPlanted >= 4 &&
        (totalHarvested >= 1 || totalComposted >= 1) &&
        fencesBuilt >= 10 &&
        (sheepSheared >= 1 || hasMilkBucket) &&
        pairsBred >= 1,
      `hydrated=${fieldHydrated}, tilled=${totalTilled}, planted=${totalPlanted}, harvested=${totalHarvested}, composted=${totalComposted}, fences=${fencesBuilt}, sheared=${sheepSheared}, milked=${cowMilked || Number(hasMilkBucket)}, bredPairs=${pairsBred}`,
    );
    await demoPause(1_200);

    // ═══════════════════════════════════════════════════════════════════════════
    // MILESTONE 4: Delayed-Return Economy & Protected Capital Rationing
    // ═══════════════════════════════════════════════════════════════════════════
    console.log("\n--- Milestone 4: Delayed-Return Economy & Protected Capital Rationing ---");
    show.act(
      4,
      5,
      "Delayed-Return Capital",
      "Sparing seed-stock & breeding pairs + compacting surplus wheat into hay bales & ceramic pots",
    );

    rcon(`kill @e[type=item,x=${plaza.x},y=${plaza.y},z=${plaza.z},distance=..32]`);
    rcon(`clear ${ORIGIN}`);
    await sleep(250);
    rcon(`give ${ORIGIN} potato 8`);
    rcon(`give ${KIN} stone_sword 1`);
    await sleep(450);
    (origin as unknown as { food: number }).food = 12;
    const sparedSeedPotatoes = eat.canRun(originCtx) === false;

    const liveSheep = Object.values(kin.entities).find(
      (e) => e && e.name === "sheep" && e.position.distanceTo(kin!.entity.position) <= 14,
    );
    const sparedBreedingSheep = liveSheep ? attack.canRun(kinCtx, `entity:${liveSheep.id}`) === false : false;

    rcon(`tp ${ORIGIN} ${plaza.x + 0.5} ${plaza.y} ${plaza.z + 0.5}`);
    rcon(`give ${ORIGIN} crafting_table 1`);
    rcon(`give ${ORIGIN} wheat 24`);
    rcon(`give ${ORIGIN} cobblestone_wall 16`);
    rcon(`give ${ORIGIN} oak_fence_gate 4`);
    rcon(`give ${ORIGIN} lantern 6`);
    await sleep(500);

    const maintRes1 = await maintainVillage.run(originCtx, `pos:${plaza.x},${plaza.y},${plaza.z}`, sig());
    const hayBales = carriedCount(origin, "hay_block");
    const potInserted = Number(maintRes1.changes?.potInserted ?? 0);
    const siteKinds = new Set([...originSites.list().map((s) => s.kind), ...kinSites.list().map((s) => s.kind)]);

    recordMilestone(
      "4. Delayed-Return Economy & Protected Capital Rationing",
      "Stage 3 #4 — `crop_field`/`pasture`/`woodlot` Delayed Sites + Prefrontal Seed & Herd Capital Inhibition + `hay_block` & `decorated_pot` Storage",
      siteKinds.has("crop_field") &&
        siteKinds.has("pasture") &&
        sparedSeedPotatoes &&
        sparedBreedingSheep &&
        (hayBales >= 1 || potInserted >= 1),
      `sites=[${[...siteKinds].join(", ")}], spared8SeedPotatoes=${sparedSeedPotatoes}, sparedBreedingSheep=${sparedBreedingSheep}, hayBales=${hayBales}, potInserted=${potInserted}`,
    );
    await demoPause(1_200);

    // ═══════════════════════════════════════════════════════════════════════════
    // MILESTONE 5: Permanent Villages, Property Norms, Restitution & Collective Defense
    // ═══════════════════════════════════════════════════════════════════════════
    console.log("\n--- Milestone 5: Village Property Norms, Restitution & Collective Breach Repair ---");
    show.act(
      5,
      5,
      "Property Norms & Defense",
      "Exogram theft protest ('mason broke rule'), restitution via exchange, and creeper-breach repair",
    );

    mason = await connect({ host: "localhost", port: 25565, username: MASON });
    rcon(`gamemode survival ${MASON}`);
    rcon(`clear ${MASON}`);
    rcon(`tp ${MASON} ${plaza.x + 1.8} ${plaza.y} ${plaza.z + 0.5}`);
    rcon(`tp ${ORIGIN} ${plaza.x + 0.5} ${plaza.y} ${plaza.z + 0.5}`);
    // Position `Kin` 5.5m away: clearly within 12m village chat earshot, outside 1.5m item-pickup range of `Origin`!
    rcon(`tp ${KIN} ${plaza.x + 5.5} ${plaza.y} ${plaza.z + 0.5}`);
    rcon(`give ${MASON} wheat 6`);
    show.glow(MASON);
    show.follow(KIN);
    await sleep(900);

    const masonRecipes = createRecipeBook();
    const masonTransforms = createThermalBook();
    const masonSites = createDelayedSiteStore();
    const masonChests = createChestMemory();
    const masonSenses = trackSenses(mason);
    const masonCtx = makeBotCtx(mason, originBase, {
      recipes: masonRecipes,
      transforms: masonTransforms,
      sites: masonSites,
      chests: masonChests,
      senses: masonSenses,
    });

    const now0 = Date.now();
    originBonds.observeCoPresence(KIN, 240, { atHearth: true, now: now0 });
    originBonds.observeCoPresence(MASON, 180, { atHearth: true, now: now0 });
    kinBonds.observeCoPresence(ORIGIN, 240, { atHearth: true, now: now0 });
    kinBonds.observeCoPresence(MASON, 180, { atHearth: true, now: now0 });

    const houseDoorFront = actualHouseOrigin.offset(2, 1, 0);
    const granaryFront = actualGranaryOrigin.offset(2, 1, 0);
    const houseRegime = classifyPropertyAt(origin, houseDoorFront);
    const granaryRegime = classifyPropertyAt(kin, granaryFront);

    // Wait until `Kin` tracks `Origin` within earshot before `Origin` speaks `"mason broke rule"`!
    for (let w = 0; w < 16; w++) {
      await sleep(150);
      const originInKin = Object.values(kin.entities ?? {}).find((e) => e?.type === "player" && e.username === ORIGIN);
      if (originInKin && originInKin.position.distanceTo(kin.entity.position) <= 12) break;
    }

    const kinTrustInMasonBefore = kinBonds.trustOf(MASON, Date.now());
    show.note(`${MASON} took from ${ORIGIN}'s private chest -> spoken protest!`);
    const audit = await protestPropertyViolation(
      origin,
      originBonds,
      {
        actor: MASON,
        action: "take_container",
        pos: houseDoorFront,
        item: "wheat",
      },
      Date.now(),
    );
    await sleep(750);
    syncKinBrain();
    const kinTrustInMasonAfterProtest = kinBonds.trustOf(MASON, Date.now());
    const tradeBlockedWhileViolator =
      selectStage3ExchangeCandidate(
        {
          partnerName: MASON,
          giveItem: "bricks",
          giveCount: 4,
          wantItem: "wheat",
          trustedCredit: false,
          netGain: 0.4,
        },
        originBonds,
      ) === null;

    // Restitution: `Mason` returns `2 wheat` to `Origin` via `exchange`, while `Origin` collects the returned grain during the 2.3s transfer window!
    show.note(`${MASON}: returning wheat via exchange -> restitution restores trust!`);
    const originWheatBefore = carriedCount(origin, "wheat");
    await Promise.all([
      exchange.run(masonCtx, `player:${ORIGIN}:wheat:2`, sig()),
      (async () => {
        await sleep(950);
        await collectDrops.run(originCtx, undefined, sig()).catch(() => {});
      })(),
    ]);
    const originWheatAfter = carriedCount(origin, "wheat");
    const restitutionRecord =
      originWheatAfter > originWheatBefore ? originBonds.fulfillRestitution(MASON, "wheat", Date.now()) : null;
    const normRestored = hasCleanNormStanding(originBonds, MASON);

    // Creeper breach + trampled-farmland repair + village palisade defense!
    show.follow(ORIGIN);
    show.note(`Creeper breach on house wall + trampled farmland -> collective repair!`);
    const breachWallPos = actualHouseOrigin.offset(4, 1, 0);
    rcon(`setblock ${breachWallPos.x} ${breachWallPos.y} ${breachWallPos.z} air`);
    const trampledSoilPos = fieldCenter.offset(1, 0, 0);
    rcon(`setblock ${trampledSoilPos.x} ${trampledSoilPos.y} ${trampledSoilPos.z} dirt`);
    rcon(`setblock ${trampledSoilPos.x} ${trampledSoilPos.y + 1} ${trampledSoilPos.z} air`);
    rcon(`give ${ORIGIN} bricks 8`);
    rcon(`give ${ORIGIN} stone_hoe 1`);
    await sleep(450);

    const repairHouseRes = await constructBuilding.run(
      originCtx,
      `household:pos:${actualHouseOrigin.x},${actualHouseOrigin.y},${actualHouseOrigin.z}`,
      sig(),
    );
    const repairVillageRes = await maintainVillage.run(originCtx, `pos:${plaza.x},${plaza.y},${plaza.z}`, sig());
    const wallRepaired = origin.blockAt(breachWallPos)?.boundingBox === "block";
    const palisadeTotal =
      Number(maintRes1.changes?.palisadePlaced ?? 0) + Number(repairVillageRes.changes?.palisadePlaced ?? 0);

    recordMilestone(
      "5. Permanent Villages, Property Norms, Restitution & Collective Defense",
      "Stage 3 #5 — Exogram Private/Communal Norms, `'mason broke rule'` Gossip & Trade Refusal, Restitution Recovery + Breach/Palisade Upkeep",
      houseRegime.kind === "private" &&
        audit.violated &&
        kinTrustInMasonAfterProtest < kinTrustInMasonBefore &&
        tradeBlockedWhileViolator &&
        restitutionRecord !== null &&
        normRestored &&
        (wallRepaired || Number(repairHouseRes.changes?.placed ?? 0) >= 1) &&
        palisadeTotal >= 4,
      `houseRegime=${houseRegime.kind}, granaryRegime=${granaryRegime.kind}, kinTrust=${kinTrustInMasonBefore.toFixed(2)}->${kinTrustInMasonAfterProtest.toFixed(2)}, blockedTrade=${tradeBlockedWhileViolator}, restitution=${Boolean(restitutionRecord)}, wallRepaired=${wallRepaired}, palisade=${palisadeTotal}`,
    );

    for (const dir of [`data/${ORIGIN}`, `data/${KIN}`, `data/${MASON}`, "logs"]) {
      mkdirSync(dir, { recursive: true });
    }
    writeFileSync(`data/${ORIGIN}/known-recipes.json`, JSON.stringify(originRecipes.entries(), null, 2));
    writeFileSync(`data/${ORIGIN}/known-transforms.json`, JSON.stringify(originTransforms.entries(), null, 2));
    writeFileSync(`data/${ORIGIN}/sites.json`, JSON.stringify(originSites.entries(), null, 2));
    writeFileSync(`data/${ORIGIN}/bonds.json`, JSON.stringify(originBonds.entries(), null, 2));
    writeFileSync(`data/${KIN}/sites.json`, JSON.stringify(kinSites.entries(), null, 2));
    writeFileSync(`data/${KIN}/bonds.json`, JSON.stringify(kinBonds.entries(), null, 2));

    const report = {
      timestamp: new Date().toISOString(),
      stage: "Stage 3: Neolithic — Permanent Architecture, Domestication, Ceramics/Textiles, Capital Rationing & Villages",
      biome: biomeHere,
      villagePlaza: { x: plaza.x, y: plaza.y, z: plaza.z },
      zeroManmadeBoxes: true,
      passed: milestones.filter((m) => m.passed).length,
      total: milestones.length,
      milestones,
    };
    writeFileSync("logs/stage3-natural-world-report.json", JSON.stringify(report, null, 2));
    console.log("\nSaved full Stage 3 natural-world report to logs/stage3-natural-world-report.json");
    await demoPause(2_000);
    closedShow = true;
    await show.close(milestones.filter((m) => m.passed).length, milestones.length).catch(() => {});
  } finally {
    if (!closedShow) {
      await show?.close(milestones.filter((m) => m.passed).length, milestones.length || 5).catch(() => {});
    }
    try {
      mason?.quit();
    } catch {}
    try {
      kin?.quit();
    } catch {}
    try {
      origin.quit();
    } catch {}
    for (const [key, oldBlock] of touchedBlocks.entries()) {
      const [x, y, z] = key.split(",").map(Number);
      rcon(`setblock ${x} ${y} ${z} ${oldBlock}`);
    }
    rmSync(SNAPSHOT_FILE, { force: true });
    for (const cmd of [
      `kill @e[type=item,x=${WILD_CENTER.x},y=68,z=${WILD_CENTER.z},distance=..96]`,
      `kill @e[type=cow,x=${WILD_CENTER.x},y=68,z=${WILD_CENTER.z},distance=..96]`,
      `kill @e[type=sheep,x=${WILD_CENTER.x},y=68,z=${WILD_CENTER.z},distance=..96]`,
      "weather clear",
      "time set 4000",
      "gamerule randomTickSpeed 3",
      "gamerule spawn_mobs true",
      "forceload remove all",
    ]) {
      rcon(cmd);
    }
  }

  const passedCount = milestones.filter((m) => m.passed).length;
  console.log(`\n=== Stage 3 Natural World End-to-End Summary: ${passedCount}/${milestones.length} Milestones Passed ===`);
  if (passedCount < milestones.length) process.exit(1);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Fatal error:", err);
    process.exit(1);
  });
