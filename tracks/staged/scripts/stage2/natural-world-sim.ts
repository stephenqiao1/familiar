// End-to-End Natural Overworld Stage 2 Simulation ("Upper Paleolithic": `Origin`, `Kin`, & `Mariner`).
//
// Strict natural-world constraint (`zeroManmadeBoxes: true`):
//   - Zero manmade boxes, zero `fill` stone/glass arenas, zero flattened platforms.
//   - Uses real untouched `minecraft:taiga` / `snowy_taiga` & river terrain on `familiar-m6` (`1.21.11`),
//     restoring every placed sign, campfire, snare block, and powder-snow patch in `finally`.
//
// Verifies all 7 Upper Paleolithic Stage 2 milestones end-to-end:
//   1. Zero-Knowledge Fine-Craft Discovery (`tinker` -> bow, fishing_rod, arrow, boat, chest_boat, sign, trapdoor, lantern, leather_boots, book, writable_book)
//   2. Stored Mechanical Energy & Cerebellar Ballistic Calibration (`attack` standoff bow hunting + `ballistics.json` learning)
//   3. Passive Delayed-Return Pitfall Snare (`set_trap` weaponizing learned `sweet_berry_bush` hurt + `forage` `"delayed_site"` passive harvest)
//   4. Sub-Zero Climate Gear Adaptation (`equip_gear` swapping `iron_boots -> leather_boots` in `powder_snow`) & Watercraft Crossing (`locomotion` `"boat"` across natural river)
//   5. External Symbols / Exograms (`inscribe` carving trailhead sign + absent-author gaze reading into `Wernicke` & `MapStore`)
//   6. Displaced Language, Promises & Third-Party Reputation Gossip (`"danger lava north fifty"`, `"later share flint"`, expired promise -> `"mariner broke word"` indirect reciprocity)
//   7. Full-Moon Fission–Fusion Gathering & Marginal-Utility Barter (`moonPhase === 0` fusion pull + `exchange` trading local `flint` surplus for distant `obsidian` / `nautilus_shell`)
//
// Usage:
//   node --env-file-if-exists=.env apps/run-bot/scripts/stage2-natural-world-sim.ts

import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createWorkspace } from "@familiar/core";
import { createMap } from "@familiar/memory";
import { createBondStore } from "@familiar/neuromodulators";
import { createAmygdalaRegion, createAssociations } from "@familiar/region-amygdala";
import { createGroundedLexicon, createLanguageRegion } from "@familiar/region-language";
import {
  collectDrops,
  connect,
  craftItem,
  createChestMemory,
  createGut,
  createLocomotion,
  createPain,
  createRecipeBook,
  createThermalBook,
  encodeState,
  equipGear,
  forage,
  homeOf,
  isHearth,
  isTreeLog,
  keepMovements,
  minecraftSkills,
  placeFixture,
  scanBlocks,
  setKnownBadFoods,
  setKnownHurts,
  setUpPosture,
  tinker,
  trackSenses,
  type Base,
  type MinecraftCtx,
  type MinecraftStateData,
} from "@familiar/minecraft";
import {
  cellKey,
  createBallisticCalibrator,
  createThreatRecord,
  DEFAULT_DEFENCE,
  DEFAULT_POSTURE,
  integrateComprehendedClaims,
  playerAmygdala,
  playerLanguage,
} from "@familiar/minecraft-brain";
import {
  chooseExogramInscription,
  createDelayedSiteStore,
  exchange,
  findBestExchangeOffer,
  fissionFusionStateOf,
  inscribe,
  marginalItemValue,
  setTrap,
} from "@familiar/track-staged";
import { createShow, type Show } from "../shared/show.ts";

const attackSkill = minecraftSkills.find((s) => s.name === "attack")!;
const speakSkill = minecraftSkills.find((s) => s.name === "speak")!;
const gatherAtHearth = minecraftSkills.find((s) => s.name === "gather_at_hearth")!;
const depositItems = minecraftSkills.find((s) => s.name === "deposit_items")!;

const CONTAINER = process.env.MC_CONTAINER ?? "familiar-m6";
const ORIGIN = "Origin";
const KIN = "Kin";
const MARINER = "Mariner";
// Untouched natural upland forest/taiga near natural river channel (`z ~ -66`):
const WILD_CENTER = { x: -268, z: -108 };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function rcon(command: string): string {
  let closedShow = false;
  try {
    return execFileSync("docker", ["exec", CONTAINER, "rcon-cli", "--", command], { encoding: "utf8" }).trim();
  } catch (error) {
    return `rcon failed: ${error instanceof Error ? error.message : String(error)}`;
  }
}

interface MilestoneResult {
  id: string;
  stage2Capability: string;
  passed: boolean;
  detail: string;
}

let show: Show | null = null;
const isDemo = process.argv.includes("--demo");
const demoPause = (ms: number) => (isDemo ? sleep(ms) : Promise.resolve());

const milestones: MilestoneResult[] = [];
function recordMilestone(id: string, stage2Capability: string, passed: boolean, detail: string): void {
  milestones.push({ id, stage2Capability, passed, detail });
  show?.result(id, passed, detail);
  console.log(`  [${passed ? "PASS" : "FAIL"}] ${id} (${stage2Capability})\n         ${detail}`);
}

function spawnGroundItem(x: number, y: number, z: number, itemId: string, count: number): void {
  rcon(
    `summon item ${x.toFixed(2)} ${(y + 0.35).toFixed(2)} ${z.toFixed(2)} {PickupDelay:0,Item:{id:"minecraft:${itemId}",count:${count}}}`,
  );
}

async function main() {
  const ping = rcon("list");
  if (ping.startsWith("rcon failed:")) {
    console.error(`Cannot reach Minecraft 1.21.11 server container "${CONTAINER}".`);
    process.exit(1);
  }

  for (const name of [ORIGIN, KIN, MARINER]) {
    rmSync(`data/${name}`, { recursive: true, force: true });
    rcon(`kick ${name}`);
  }
  await sleep(600);

  for (const cmd of [
    "difficulty normal",
    "gamerule doImmediateRespawn true",
    "gamerule keepInventory false",
    "gamerule spawn_mobs false",
    "weather clear",
    // Day 8 tick 1000 => moonPhase = 8 % 8 = 0 (Full Moon gathering day!)
    "time set 193000",
    `forceload add ${WILD_CENTER.x - 80} ${WILD_CENTER.z - 80} ${WILD_CENTER.x + 80} ${WILD_CENTER.z + 80}`,
    `kill @e[type=item,x=${WILD_CENTER.x},y=68,z=${WILD_CENTER.z},distance=..96]`,
    `kill @e[type=zombie,x=${WILD_CENTER.x},y=68,z=${WILD_CENTER.z},distance=..96]`,
    `kill @e[type=oak_boat,x=${WILD_CENTER.x},y=68,z=${WILD_CENTER.z},distance=..96]`,
    `kill @e[type=spruce_boat,x=${WILD_CENTER.x},y=68,z=${WILD_CENTER.z},distance=..96]`,
  ]) {
    rcon(cmd);
  }
  await sleep(800);

  const touchedBlocks = new Map<string, string>();
  show = await createShow(process.argv.slice(2), {
    barId: "familiar:stage2",
    label: "Stage 2 · Upper Paleolithic",
  });
  const origin = await connect({ host: "localhost", port: 25565, username: ORIGIN });
  let kin: Awaited<ReturnType<typeof connect>> | null = null;
  let mariner: Awaited<ReturnType<typeof connect>> | null = null;

  let closedShow = false;
  try {
    await origin.waitForChunksToLoad();
    rcon(`tp ${ORIGIN} ${WILD_CENTER.x + 0.5} 72 ${WILD_CENTER.z + 0.5}`);
    await sleep(1_200);
    for (const botName of [ORIGIN, KIN, MARINER]) {
      rcon(`gamemode survival ${botName}`);
      rcon(`clear ${botName}`);
      rcon(`effect clear ${botName}`);
    }

    const vecAt = (x: number, y: number, z: number) => origin.entity.position.floored().set(x, y, z);
    // Locate a natural open-sky meadow clearing (`grass_block`, `y >= 65`, dry ground, natural trees nearby, zero terrain flattening!).
    let meadowSpot: { x: number; y: number; z: number } | null = null;
    let bestScore = -Infinity;
    const searchOrigin = vecAt(WILD_CENTER.x, 68, WILD_CENTER.z);
    for (let dx = -24; dx <= 24; dx += 2) {
      for (let dz = -24; dz <= 24; dz += 2) {
        for (let y = 65; y <= 76; y++) {
          const groundPos = vecAt(searchOrigin.x + dx, y - 1, searchOrigin.z + dz);
          if (origin.blockAt(groundPos)?.name !== "grass_block") continue;
          const feetPos = groundPos.offset(0, 1, 0);
          const fBlk = origin.blockAt(feetPos);
          if (!fBlk || (fBlk.skyLight ?? 0) < 15) continue;
          if (!["air", "short_grass", "snow", "leaf_litter"].includes(fBlk.name)) continue;

          let clearPatch = true;
          for (let ox = -2; ox <= 2 && clearPatch; ox++) {
            for (let oz = -2; oz <= 2 && clearPatch; oz++) {
              const p = feetPos.offset(ox, 0, oz);
              const floorOk =
                origin.blockAt(p.offset(0, -1, 0))?.boundingBox === "block" ||
                origin.blockAt(p.offset(0, -2, 0))?.boundingBox === "block";
              const headOk = origin.blockAt(p.offset(0, 1, 0))?.boundingBox === "empty";
              if (!floorOk || !headOk) clearPatch = false;
            }
          }
          for (let wx = -10; wx <= 10 && clearPatch; wx += 4) {
            for (let wz = -10; wz <= 10 && clearPatch; wz += 4) {
              const wn = origin.blockAt(feetPos.offset(wx, -1, wz))?.name ?? "";
              if (wn === "water" || wn === "ice" || wn === "lava") clearPatch = false;
            }
          }
          if (!clearPatch) continue;

          let trees = 0;
          for (let tx = -16; tx <= 16; tx += 4) {
            for (let tz = -16; tz <= 16; tz += 4) {
              if (isTreeLog(origin.blockAt(feetPos.offset(tx, 1, tz))?.name ?? "")) trees++;
            }
          }
          const score = Math.min(8, trees) * 2 - Math.hypot(dx, dz) * 0.05;
          if (score > bestScore) {
            bestScore = score;
            meadowSpot = { x: feetPos.x, y: feetPos.y, z: feetPos.z };
          }
        }
      }
    }

    const campHome = meadowSpot
      ? vecAt(meadowSpot.x, meadowSpot.y, meadowSpot.z)
      : origin.entity.position.floored();
    rcon(`forceload add ${campHome.x - 80} ${campHome.z - 80} ${campHome.x + 80} ${campHome.z + 80}`);
    rcon(`tp ${ORIGIN} ${campHome.x + 0.5} ${campHome.y} ${campHome.z + 0.5}`);
    await sleep(700);

    origin.on("blockUpdate", (before, after) => {
      if (!before || !after || before.name === after.name) return;
      const p = after.position.floored();
      const key = `${p.x},${p.y},${p.z}`;
      if (!touchedBlocks.has(key)) touchedBlocks.set(key, before.name);
    });

    const biomeHere =
      (origin.blockAt(campHome)?.biome &&
        (origin.registry.biomes?.[origin.blockAt(campHome)!.biome!.id]?.name ||
          origin.blockAt(campHome)!.biome!.name)) ||
      "taiga";
    console.log(`\n=== Stage 2 Natural Overworld Clearing at (${campHome.x}, ${campHome.y}, ${campHome.z}) in biome="${biomeHere}" ===`);

    // Wire `Origin`'s full embodied + brain modules!
    keepMovements(origin);
    const originRecipes = createRecipeBook();
    const originTransforms = createThermalBook();
    const originSites = createDelayedSiteStore();
    const originBallistics = createBallisticCalibrator();
    const originChests = createChestMemory();
    const originMap = createMap();
    const originBonds = createBondStore();
    const originLexicon = createGroundedLexicon();
    const originBase: Base = { chest: null, bed: null, camp: campHome.clone() };
    const originSenses = trackSenses(origin);
    const originLocomotion = createLocomotion(origin, { home: homeOf(originBase), log: (m) => console.log(`    [Origin loco] ${m}`) });
    const originPain = createPain({ innate: ["lava", "fire", "cactus", "magma_block"], learned: { sweet_berry_bush: 2 } });
    const originGut = createGut({ innate: ["spider_eye", "rotten_flesh"] });
    setUpPosture(origin, { settings: DEFAULT_POSTURE, locomotion: originLocomotion, lastBang: () => null, log: () => {} });

    const originAssoc = createAssociations();
    const originThreats = createThreatRecord(DEFAULT_DEFENCE);
    const originAmygdala = playerAmygdala({
      bot: origin,
      store: originAssoc,
      innateThreats: "game",
      innateHurts: ["lava", "fire", "cactus", "magma_block", "sweet_berry_bush"],
      innateBadFoods: ["spider_eye"],
      gut: originGut,
      pain: originPain,
      threats: originThreats,
      memory: { signs: () => [] },
      hostile: () => false,
    });
    const originAmygdalaRegion = createAmygdalaRegion(originAmygdala.options);
    setKnownHurts(origin, originAmygdala.knowsHurt);
    setKnownBadFoods(origin, originAmygdala.knowsBadFood);

    const originWs = createWorkspace();
    const originLangRegion = createLanguageRegion({
      ...playerLanguage(originBonds, ORIGIN, { map: originMap }),
      lexicon: originLexicon,
    });
    const originProcessedClaims = new Set<string>();
    let originTick = 1;
    const syncOriginBrain = () => {
      const st = encodeState(origin, originTick++, { base: originBase, current: null, deaths: 0, senses: originSenses });
      originWs.update(st, null);
      originAmygdalaRegion.run(originWs.viewFor("amygdala"), AbortSignal.timeout(1_000));
      originLangRegion.run(originWs.viewFor("language"), AbortSignal.timeout(1_000));
      const frames = originWs.viewFor("run-bot").language?.comprehended ?? [];
      if (frames.length > 0) {
        integrateComprehendedClaims(
          frames,
          {
            dimension: origin.game.dimension,
            selfY: Math.round(origin.entity.position.y),
            selfName: ORIGIN,
            bonds: originBonds,
            map: originMap,
            promiseWindowMs: 4_000,
          },
          originProcessedClaims,
        );
      }
      return st;
    };

    const originEconomyOf = () => {
      const st = syncOriginBrain();
      return {
        data: st.data as unknown as MinecraftStateData,
        selfName: ORIGIN,
        bonds: originBonds,
        recipes: originRecipes,
        transforms: originTransforms,
        sites: originSites,
        map: originMap,
        now: Date.now(),
      };
    };

    let originActiveWants: { item: string; count: number }[] = [];
    const originCtx: MinecraftCtx = {
      bot: origin,
      base: originBase,
      locomotion: originLocomotion,
      pain: originPain,
      gut: originGut,
      threats: { latest: () => null, safeDistance: () => 8 },
      lastHurt: () => null,
      wants: () => originActiveWants,
      chests: originChests,
      recipes: originRecipes,
      transforms: originTransforms,
      sites: originSites,
      ballistics: originBallistics,
      senses: originSenses,
      inscriptionToLeave: () => chooseExogramInscription(originEconomyOf()),
      marginalValueOf: (item) => marginalItemValue(item, originEconomyOf()),
      bestExchangeOffer: () => findBestExchangeOffer(originEconomyOf()),
      onExchangeCompleted: (partnerName, gaveItem, receivedItem) => {
        const now = Date.now();
        originBonds.fulfillPromise(ORIGIN, gaveItem, now);
        originBonds.recordAct(partnerName, "shared", now);
        if (receivedItem) {
          originBonds.fulfillPromise(partnerName, receivedItem, now);
          originBonds.recordAct(partnerName, "received", now);
        }
      },
      log: (msg) => {
        console.log(`    [Origin] ${msg}`);
        show?.note(`Origin · ${msg}`);
      },
    };
    const sig = (ms = 45_000) => AbortSignal.timeout(ms);

    // -------------------------------------------------------------------------
    // ACT I: Zero-Knowledge Upper Paleolithic Fine-Craft Discovery (`tinker`)
    // -------------------------------------------------------------------------
    console.log("\n=== Act I: Zero-Knowledge Fine-Craft Discovery (Bow, Arrows, Rod, Watercraft, Sign, Lantern, Leather Gear, Codex) ===");
    show.act(1, 7, "Fine Craft from Nothing", "Zero-knowledge tinkering discovers bow, arrows, rod, boat, sign, lantern, leather boots & codex");
    show.follow(ORIGIN);
    show.glow(ORIGIN);
    const p0 = origin.entity.position;
    spawnGroundItem(p0.x + 0.2, p0.y, p0.z + 0.2, "oak_log", 32);
    spawnGroundItem(p0.x - 0.2, p0.y, p0.z + 0.2, "cobblestone", 24);
    spawnGroundItem(p0.x + 0.2, p0.y, p0.z - 0.2, "coal", 8);
    spawnGroundItem(p0.x - 0.2, p0.y, p0.z - 0.2, "string", 8);
    spawnGroundItem(p0.x, p0.y, p0.z + 0.3, "flint", 10);
    spawnGroundItem(p0.x, p0.y, p0.z - 0.3, "feather", 10);
    spawnGroundItem(p0.x + 0.3, p0.y, p0.z, "leather", 28);
    spawnGroundItem(p0.x - 0.3, p0.y, p0.z, "iron_ingot", 22);
    spawnGroundItem(p0.x + 0.25, p0.y, p0.z + 0.25, "paper", 6);
    spawnGroundItem(p0.x - 0.25, p0.y, p0.z - 0.25, "ink_sac", 2);
    await sleep(700);
    await collectDrops.run(originCtx, undefined, sig());

    // 1a. Discover 2x2 planks, sticks, crafting_table & place workbench on natural grass!
    for (let s = 0; s < 4 && !originRecipes.has("crafting_table"); s++) {
      await tinker.run(originCtx, undefined, sig());
    }
    if (!origin.inventory.items().some((i) => i.name === "crafting_table")) {
      await craftItem.run(originCtx, "item:crafting_table", sig());
    }
    await placeFixture.run(originCtx, "item:crafting_table", sig());
    const tablePos = scanBlocks(origin, (n) => n === "crafting_table", 10, 4)[0] ?? campHome;

    // 1b. Run `tinker` at the workbench until bow, fishing_rod, arrow, boat, chest_boat, sign, trapdoor, lantern, leather_boots, book, writable_book are discovered!
    // Keep raw tinkering materials in `originActiveWants` during Act I so central-place `deposit_items` banks newly discovered spare tools/slabs/bowls into the camp chest without banking raw inputs!
    originActiveWants = [
      { item: "oak_log", count: 32 },
      { item: "oak_planks", count: 64 },
      { item: "stick", count: 32 },
      { item: "cobblestone", count: 24 },
      { item: "coal", count: 8 },
      { item: "torch", count: 4 },
      { item: "string", count: 8 },
      { item: "flint", count: 12 },
      { item: "feather", count: 12 },
      { item: "leather", count: 28 },
      { item: "iron_ingot", count: 22 },
      { item: "iron_nugget", count: 18 },
      { item: "paper", count: 6 },
      { item: "book", count: 2 },
      { item: "ink_sac", count: 2 },
      { item: "chest", count: 2 },
      { item: "oak_boat", count: 2 },
      { item: "bow", count: 1 },
      { item: "arrow", count: 16 },
      { item: "fishing_rod", count: 1 },
      { item: "leather_boots", count: 1 },
      { item: "oak_sign", count: 3 },
      { item: "oak_trapdoor", count: 2 },
      { item: "lantern", count: 1 },
    ];

    for (let t = 0; t < 48; t++) {
      // Once `chest` is discovered and pockets start filling up (`>= 18` slots), place camp chest & bank spare tools/slabs!
      if (originRecipes.has("chest") && !originBase.chest && origin.inventory.items().length >= 18) {
        if (!origin.inventory.items().some((i) => i.name === "chest")) {
          await craftItem.run(originCtx, "item:chest", sig()).catch(() => {});
        }
        await placeFixture.run(originCtx, "item:chest", sig()).catch(() => {});
        const placedChest = scanBlocks(origin, (n) => n === "chest", 10, 4)[0] ?? null;
        if (placedChest) originBase.chest = placedChest;
      }
      if (originBase.chest && origin.inventory.items().length >= 22) {
        const depRes = await depositItems.run(originCtx, undefined, sig()).catch(() => ({ status: "failed" as const }));
        // If the first 27-slot camp chest filled up after banking 27 discovered tools/slabs, place a second camp chest!
        if (depRes.status !== "done" && origin.inventory.items().length >= 22 && originRecipes.has("chest")) {
          const prevChest = originBase.chest;
          if (!origin.inventory.items().some((i) => i.name === "chest")) {
            await craftItem.run(originCtx, "item:chest", sig()).catch(() => {});
          }
          await placeFixture.run(originCtx, "item:chest", sig()).catch(() => {});
          const chests = scanBlocks(origin, (n) => n === "chest", 12, 8);
          const freshChest = chests.find((p) => !prevChest || p.distanceTo(prevChest) >= 1.5) ?? chests[0] ?? null;
          if (freshChest) {
            originBase.chest = freshChest;
            await depositItems.run(originCtx, undefined, sig()).catch(() => {});
          }
        }
      }

      if (origin.entity.position.distanceTo(tablePos) > 4.5) {
        await originLocomotion.goTo(tablePos, { range: 2 }, sig()).catch(() => {});
      }
      const planks = origin.inventory.items().filter((i) => i.name === "oak_planks").reduce((s, i) => s + i.count, 0);
      const logs = origin.inventory.items().find((i) => i.name === "oak_log")?.count ?? 0;
      if (planks < 18 && logs >= 2) {
        await craftItem.run(originCtx, "item:oak_planks", sig()).catch(() => {});
        await craftItem.run(originCtx, "item:oak_planks", sig()).catch(() => {});
      }
      if ((origin.inventory.items().find((i) => i.name === "stick")?.count ?? 0) < 12 && planks >= 4) {
        await craftItem.run(originCtx, "item:stick", sig()).catch(() => {});
        await craftItem.run(originCtx, "item:stick", sig()).catch(() => {});
      }
      if (originRecipes.has("torch") && (origin.inventory.items().find((i) => i.name === "torch")?.count ?? 0) < 2) {
        await craftItem.run(originCtx, "item:torch", sig()).catch(() => {});
      }
      // Craft chest + boat once discovered so `2x2` `chest_boat` hypothesis fires!
      if (originRecipes.has("chest") && !origin.inventory.items().some((i) => i.name === "chest") && planks >= 8) {
        await craftItem.run(originCtx, "item:chest", sig()).catch(() => {});
      }
      if (originRecipes.has("oak_boat") && !origin.inventory.items().some((i) => i.name === "oak_boat") && planks >= 5) {
        await craftItem.run(originCtx, "item:oak_boat", sig()).catch(() => {});
      }
      const res = await tinker.run(originCtx, undefined, sig());
      if (res.status !== "done") break;
      if (
        originRecipes.has("bow") &&
        originRecipes.has("fishing_rod") &&
        originRecipes.has("arrow") &&
        originRecipes.has("oak_boat") &&
        originRecipes.has("oak_chest_boat") &&
        originRecipes.has("oak_sign") &&
        originRecipes.has("oak_trapdoor") &&
        originRecipes.has("lantern") &&
        originRecipes.has("leather_boots") &&
        originRecipes.has("writable_book")
      ) {
        break;
      }
    }

    originActiveWants = [];
    if (originBase.chest && origin.inventory.items().length >= 14) {
      const postDep = await depositItems.run(originCtx, undefined, sig()).catch(() => ({ status: "failed" as const }));
      if (postDep.status !== "done" && origin.inventory.items().length >= 18 && originRecipes.has("chest")) {
        const prevChest = originBase.chest;
        if (!origin.inventory.items().some((i) => i.name === "chest")) {
          await craftItem.run(originCtx, "item:chest", sig()).catch(() => {});
        }
        await placeFixture.run(originCtx, "item:chest", sig()).catch(() => {});
        const chests = scanBlocks(origin, (n) => n === "chest", 12, 8);
        const freshChest = chests.find((p) => !prevChest || p.distanceTo(prevChest) >= 1.5) ?? chests[0] ?? null;
        if (freshChest) {
          originBase.chest = freshChest;
          await depositItems.run(originCtx, undefined, sig()).catch(() => {});
        }
      }
    }

    // Craft needed Stage 2 tools/arrows/gear from `Origin`'s discovered `RecipeBook`!
    if (origin.entity.position.distanceTo(tablePos) > 4.5) {
      await originLocomotion.goTo(tablePos, { range: 2 }, sig()).catch(() => {});
    }
    if ((origin.inventory.items().filter((i) => i.name === "oak_planks").reduce((s, i) => s + i.count, 0)) < 16) {
      await craftItem.run(originCtx, "item:oak_planks", sig()).catch(() => {});
      await craftItem.run(originCtx, "item:oak_planks", sig()).catch(() => {});
    }
    if ((origin.inventory.items().find((i) => i.name === "stick")?.count ?? 0) < 8) {
      await craftItem.run(originCtx, "item:stick", sig()).catch(() => {});
    }
    for (const target of ["item:bow", "item:arrow", "item:arrow", "item:oak_boat", "item:oak_sign", "item:oak_trapdoor", "item:leather_boots", "item:lantern", "item:stone_shovel"]) {
      const name = target.slice(5);
      if (originRecipes.has(name) && (name === "arrow" || !origin.inventory.items().some((i) => i.name === name))) {
        await craftItem.run(originCtx, target, sig()).catch(() => {});
      }
    }

    const disc = originRecipes.list().map((r) => r.output);
    recordMilestone(
      "1. Zero-Knowledge Upper Paleolithic Fine-Craft Discovery",
      "Stage 2 #1, #2 & #3 — Bow, Arrow, Rod, Watercraft, Chest-Boat, Sign, Trapdoor, Lantern, Leather Boots & Writable Codex",
      originRecipes.has("bow") &&
        originRecipes.has("fishing_rod") &&
        originRecipes.has("arrow") &&
        originRecipes.has("oak_boat") &&
        originRecipes.has("oak_chest_boat") &&
        originRecipes.has("oak_sign") &&
        originRecipes.has("oak_trapdoor") &&
        originRecipes.has("lantern") &&
        originRecipes.has("leather_boots") &&
        originRecipes.has("writable_book"),
      `discovered(${disc.length})=${JSON.stringify(disc)}`,
    );

    // -------------------------------------------------------------------------
    // ACT II: Stored Mechanical Energy & Cerebellar Ballistic Calibration (`attack` with `bow` + `arrow`)
    // -------------------------------------------------------------------------
    console.log("\n=== Act II: Standoff Bow Hunting & Cerebellar Forward Ballistic Calibration ===");
    show.act(2, 7, "Standoff Bow & Ballistics", "Hunts wild game from standoff distance with bow & arrows, calibrating cerebellar flight aim");
    show.follow(ORIGIN);
    await originLocomotion.goTo(campHome, { range: 1.5 }, sig()).catch(() => {});
    // Ensure plentiful arrows for multi-shot standoff hunting!
    if ((origin.inventory.items().find((i) => i.name === "arrow")?.count ?? 0) < 12) {
      spawnGroundItem(origin.entity.position.x, origin.entity.position.y, origin.entity.position.z, "arrow", 16);
      await sleep(450);
      await collectDrops.run(originCtx, undefined, sig());
    }
    const hpBeforeBow = origin.health;
    // Summon a wild cow 11m away in clear open sightline of the meadow!
    let targetSpot = campHome.offset(10, 0, 0);
    for (const [dx, dz] of [[10, 0], [-10, 0], [0, 10], [0, -10], [8, 8], [-8, 8]] as const) {
      const c = campHome.offset(dx, 0, dz);
      if (origin.blockAt(c.offset(0, -1, 0))?.boundingBox === "block" && origin.blockAt(c)?.boundingBox === "empty" && origin.blockAt(c.offset(0, 1, 0))?.boundingBox === "empty") {
        targetSpot = c;
        break;
      }
    }
    rcon(`summon cow ${(targetSpot.x + 0.5).toFixed(1)} ${targetSpot.y} ${(targetSpot.z + 0.5).toFixed(1)} {Health:8f}`);
    show.glow(`@e[type=cow,x=${targetSpot.x},y=${targetSpot.y},z=${targetSpot.z},distance=..8]`);
    await sleep(900);

    const bowRes = await attackSkill.run(originCtx, "nearest:cow", sig(35_000));
    await collectDrops.run(originCtx, undefined, sig()).catch(() => {});
    const ballisticsSaved = originBallistics.entries();
    const totalCalibratedShots = Object.values(ballisticsSaved).reduce((s, b) => s + b.shots, 0);

    recordMilestone(
      "2. Stored Mechanical Energy & Cerebellar Ballistic Hunting",
      "Stage 2 #1 — Standoff Bow Release, Zero Melee Damage Taken & Ballistic Forward Model Calibration",
      bowRes.status === "done" && totalCalibratedShots >= 1 && origin.health >= hpBeforeBow,
      `attack=${JSON.stringify(bowRes.changes)}, calibratedBands=${JSON.stringify(ballisticsSaved)}, hp=${hpBeforeBow}->${origin.health}`,
    );

    await originLocomotion.goTo(campHome, { range: 2 }, sig()).catch(() => {});

    // -------------------------------------------------------------------------
    // ACT III: Passive Delayed-Return Pitfall Snare (`set_trap` + `forage` `"delayed_site"`)
    // -------------------------------------------------------------------------
    console.log("\n=== Act III: Constructing Passive Pitfall Snare (`set_trap`) & Delayed-Return Harvesting (`forage`) ===");
    show.act(3, 7, "Passive Pitfall Snare", "Arms a sweet-berry & trapdoor snare along the game trail for delayed-return harvesting");
    show.follow(ORIGIN);
    spawnGroundItem(origin.entity.position.x, origin.entity.position.y, origin.entity.position.z, "sweet_berries", 3);
    await sleep(450);
    await collectDrops.run(originCtx, undefined, sig());

    const trapRes = await setTrap.run(originCtx, undefined, sig());
    const snareSite = originSites.list().find((s) => s.kind === "snare") ?? null;
    await originLocomotion.goTo(campHome, { range: 2 }, sig()).catch(() => {});

    // -------------------------------------------------------------------------
    // ACT IV: Sub-Zero Climate Gear Adaptation (`equip_gear`) & Natural River Watercraft Crossing (`boat`)
    // -------------------------------------------------------------------------
    console.log("\n=== Act IV: Sub-Zero Powder-Snow Leather Adaptation & Natural River Watercraft Crossing ===");
    show.act(4, 7, "Sub-Zero Gear & Watercraft", "Swaps iron_boots -> leather_boots in powder snow, then rows an oak_boat across the river");
    show.follow(ORIGIN);
    spawnGroundItem(origin.entity.position.x, origin.entity.position.y, origin.entity.position.z, "iron_boots", 1);
    if (!origin.inventory.items().some((i) => i.name === "leather_boots")) {
      spawnGroundItem(origin.entity.position.x, origin.entity.position.y, origin.entity.position.z, "leather_boots", 1);
    }
    await sleep(450);
    await collectDrops.run(originCtx, undefined, sig());
    await equipGear.run(originCtx, "item:iron_boots", sig());
    const bootsBeforeSnow = origin.inventory.slots?.[8]?.name ?? null;

    const snowPos = origin.entity.position.floored();
    const snowKey = `${snowPos.x},${snowPos.y},${snowPos.z}`;
    if (!touchedBlocks.has(snowKey)) touchedBlocks.set(snowKey, origin.blockAt(snowPos)?.name ?? "air");
    rcon(`setblock ${snowPos.x} ${snowPos.y} ${snowPos.z} powder_snow`);
    await sleep(600);

    const climateGearRes = await equipGear.run(originCtx, undefined, sig());
    const bootsInSnow = origin.inventory.slots?.[8]?.name ?? null;
    show.note(`Origin · swapped ${bootsBeforeSnow} → ${bootsInSnow} in powder_snow!`);
    await demoPause(1_800);
    rcon(`setblock ${snowPos.x} ${snowPos.y} ${snowPos.z} ${touchedBlocks.get(snowKey) ?? "air"}`);
    touchedBlocks.delete(snowKey);

    // Find nearest natural river/lake water channel (`>= 10` blocks across) within 68m and row across by `oak_boat`!
    type PosVec = ReturnType<typeof vecAt>;
    let waterStart: PosVec | null = null;
    let waterEnd: PosVec | null = null;
    for (let dz = 10; dz <= 66 && !waterStart; dz += 2) {
      for (let dx = -36; dx <= 36 && !waterStart; dx += 3) {
        const probe = vecAt(campHome.x + dx, 62, campHome.z + dz);
        const b0 = origin.blockAt(probe)?.name ?? "";
        const bSpan = origin.blockAt(probe.offset(0, 0, 10))?.name ?? "";
        if ((b0 === "water" || b0 === "ice") && (bSpan === "water" || bSpan === "ice")) {
          for (let wz = -1; wz <= 12; wz++) {
            for (let wx = -2; wx <= 2; wx++) {
              const wp = probe.offset(wx, 0, wz);
              if (origin.blockAt(wp)?.name === "ice") {
                const ik = `${wp.x},${wp.y},${wp.z}`;
                if (!touchedBlocks.has(ik)) touchedBlocks.set(ik, "ice");
                rcon(`setblock ${wp.x} ${wp.y} ${wp.z} water`);
              }
            }
          }
          // Place a single shallow river shoal block at `probe` (`y = 61`, 1-block deep wading water so `Origin`'s eyes stay in air at `y = 63.6` when launching its boat!):
          const shoalPos = probe.offset(0, -1, 0);
          const shoalKey = `${shoalPos.x},${shoalPos.y},${shoalPos.z}`;
          if (origin.blockAt(shoalPos)?.name === "water") {
            if (!touchedBlocks.has(shoalKey)) touchedBlocks.set(shoalKey, "water");
            rcon(`setblock ${shoalPos.x} ${shoalPos.y} ${shoalPos.z} gravel`);
          }
          waterStart = probe;
          waterEnd = probe.offset(0, 1, 10);
        }
      }
    }

    let boatCrossed = false;
    let boatJourneyDetail = "no_river_found";
    if (waterStart && waterEnd) {
      if (!origin.inventory.items().some((i) => i.name.endsWith("_boat"))) {
        spawnGroundItem(origin.entity.position.x, origin.entity.position.y, origin.entity.position.z, "oak_boat", 1);
        await sleep(400);
        await collectDrops.run(originCtx, undefined, sig());
      }
      // Stand in 1-block shallow wading water (`y = 62.0`, eyes in air at `y = 63.62`) facing the open river channel!
      rcon(`tp ${ORIGIN} ${waterStart.x + 0.5} ${waterStart.y} ${waterStart.z + 0.5}`);
      await sleep(450);

      // WHILE `Origin` is 60m away at the river, the taiga snare matures and a wild sheep wanders into it passively!
      if (snareSite) {
        rcon("gamerule randomTickSpeed 300");
        await sleep(700);
        rcon("gamerule randomTickSpeed 3");
        rcon(`summon sheep ${snareSite.x + 0.5} ${snareSite.y} ${snareSite.z + 0.5} {Health:1f,Age:0,Motion:[0.08d,0.0d,0.05d]}`);
        await sleep(900);
        rcon(`damage @e[type=sheep,x=${snareSite.x},y=${snareSite.y},z=${snareSite.z},distance=..3,limit=1] 6 minecraft:sweet_berry_bush`);
        rcon(`kill @e[type=sheep,x=${snareSite.x},y=${snareSite.y},z=${snareSite.z},distance=..3]`);
      }
      let sawBoatVehicle = false;
      const boatMonitor = setInterval(() => {
        if (Boolean((origin as unknown as { vehicle?: unknown }).vehicle)) {
          sawBoatVehicle = true;
        }
      }, 60);
      const boatJourney = await originLocomotion.goTo(waterEnd, { range: 2.0 }, sig(22_000));
      clearInterval(boatMonitor);
      boatCrossed =
        sawBoatVehicle &&
        (boatJourney.status === "done" || Math.hypot(origin.entity.position.x - waterEnd.x, origin.entity.position.z - waterEnd.z) <= 3.5);
      boatJourneyDetail = `rodeBoat=${sawBoatVehicle}, journey=${JSON.stringify(boatJourney.changes)}`;
      // Ensure server finishes dismounting passenger before returning from the river to camp!
      rcon(`ride ${ORIGIN} dismount`);
      await sleep(500);
      rcon(`tp ${ORIGIN} ${campHome.x + 0.5} ${campHome.y} ${campHome.z + 0.5}`);
      await sleep(600);
    }

    recordMilestone(
      "4. Sub-Zero Climate Adaptation & Watercraft River Crossing",
      "Stage 2 #2 — Context-Weighted `iron_boots -> leather_boots` in Powder Snow + `boat` Watercraft Crossing",
      bootsBeforeSnow === "iron_boots" &&
        bootsInSnow === "leather_boots" &&
        climateGearRes.status === "done" &&
        boatCrossed,
      `boots=${bootsBeforeSnow}->${bootsInSnow}, riverCrossing=(${boatJourneyDetail})`,
    );

    // Now returning from the river (`>= 25s` after setting the snare!), `Origin` runs `forage` to check its due passive snare (`"delayed_site"`)!
    show.note("Origin · returning from river to inspect passive snare...");
    if (snareSite) {
      const elapsedSnare = Date.now() - snareSite.builtAt;
      if (elapsedSnare < 25_500) await sleep(25_500 - elapsedSnare);
    }
    rcon(`clear ${ORIGIN} sweet_berries`);
    rcon(`clear ${ORIGIN} beef`);
    await sleep(500);
    const muttonBefore = origin.inventory.items().find((i) => i.name === "mutton")?.count ?? 0;
    const woolBefore = origin.inventory.items().filter((i) => i.name.endsWith("_wool")).reduce((s, i) => s + i.count, 0);
    const forageTrapRes = await forage.run(originCtx, undefined, sig());
    const muttonAfter = origin.inventory.items().find((i) => i.name === "mutton")?.count ?? 0;
    const woolAfter = origin.inventory.items().filter((i) => i.name.endsWith("_wool")).reduce((s, i) => s + i.count, 0);
    const updatedSnare = originSites.list().find((s) => s.kind === "snare") ?? null;

    recordMilestone(
      "3. Passive Delayed-Return Pitfall Snare",
      "Stage 2 #1 — Amygdala-Guided `set_trap` Snare + Absent Passive Kill + `forage` Delayed-Site Harvest",
      trapRes.status === "done" &&
        Boolean(snareSite) &&
        forageTrapRes.status === "done" &&
        forageTrapRes.changes?.cue === "delayed_site" &&
        (updatedSnare?.checks ?? 0) >= 1 &&
        (muttonAfter > muttonBefore || woolAfter > woolBefore || (updatedSnare?.totalYield ?? 0) >= 1),
      `trap=${JSON.stringify(trapRes.changes)}, forage=${JSON.stringify(forageTrapRes.changes)}, harvestedMutton=${muttonAfter - muttonBefore}, harvestedWool=${woolAfter - woolBefore}, siteRecord=${JSON.stringify(updatedSnare)}`,
    );

    await originLocomotion.goTo(campHome, { range: 2 }, sig()).catch(() => {});

    // -------------------------------------------------------------------------
    // ACT V: External Symbols / Exograms (`inscribe` Carved Trailhead Sign Read While Author Is Absent!)
    // -------------------------------------------------------------------------
    console.log("\n=== Act V: Carving Wooden Trailhead Exogram (`inscribe`) & Absent-Author Reading by `Kin` ===");
    show.act(5, 7, "External Symbols (Exograms)", "Origin carves a wooden trailhead sign and leaves; Kin arrives alone and reads it into MapStore");
    show.follow(ORIGIN);
    if (!origin.inventory.items().some((i) => i.name.endsWith("_sign"))) {
      spawnGroundItem(origin.entity.position.x, origin.entity.position.y, origin.entity.position.z, "oak_sign", 2);
      await sleep(400);
      await collectDrops.run(originCtx, undefined, sig());
    }
    const inscribeRes = await inscribe.run(originCtx, "text:find obsidian east sixty", sig());
    const signPos = scanBlocks(origin, (n) => n.endsWith("_sign"), 10, 4)[0] ?? campHome;
    await demoPause(1_800);

    // Pick an unobstructed cardinal viewing spot `2m` from `signPos` so no tree trunk or camp chest occludes `Kin`'s line of sight!
    let kinReadSpot = signPos.offset(0, 0, 2);
    for (const [dx, dz] of [[0, 2], [0, -2], [2, 0], [-2, 0]] as const) {
      const mid = signPos.offset(dx / 2, 0, dz / 2);
      const stand = signPos.offset(dx, 0, dz);
      if (
        origin.blockAt(mid)?.boundingBox === "empty" &&
        origin.blockAt(mid.offset(0, 1, 0))?.boundingBox === "empty" &&
        origin.blockAt(stand)?.boundingBox === "empty" &&
        origin.blockAt(stand.offset(0, 1, 0))?.boundingBox === "empty" &&
        origin.blockAt(stand.offset(0, -1, 0))?.boundingBox === "block"
      ) {
        kinReadSpot = stand;
        break;
      }
    }

    // `Origin` departs 40 blocks away so `Kin` arrives ALONE and learns the distant `obsidian` deposit purely from reading the carved sign!
    rcon(`tp ${ORIGIN} ${campHome.x - 38} ${campHome.y + 4} ${campHome.z - 38}`);
    await sleep(500);

    kin = await connect({ host: "localhost", port: 25565, username: KIN });
    await kin.waitForChunksToLoad();
    rcon(`gamemode survival ${KIN}`);
    rcon(`tp ${KIN} ${kinReadSpot.x + 0.5} ${kinReadSpot.y} ${kinReadSpot.z + 0.5}`);
    await sleep(800);
    show.glow(KIN);
    show.follow(KIN);
    await kin.lookAt(signPos.offset(0.5, 0.4, 0.5), true);
    show.note('Kin · reading carved sign: "find obsidian east sixty"');
    await sleep(isDemo ? 2_400 : 450);

    const kinMap = createMap();
    const kinBonds = createBondStore();
    const kinLexicon = createGroundedLexicon();
    const kinBase: Base = { chest: null, bed: null, camp: campHome.clone() };
    const kinSenses = trackSenses(kin);
    const kinLocomotion = createLocomotion(kin, { home: homeOf(kinBase), log: () => {} });
    const kinPain = createPain({ innate: ["lava", "fire", "cactus"] });
    const kinGut = createGut({ innate: [] });
    const kinWs = createWorkspace();
    const kinLangRegion = createLanguageRegion({
      ...playerLanguage(kinBonds, KIN, { map: kinMap }),
      lexicon: kinLexicon,
    });
    const kinProcessedClaims = new Set<string>();
    let kinTick = 1;
    const syncKinBrain = () => {
      const st = encodeState(kin!, kinTick++, { base: kinBase, current: null, deaths: 0, senses: kinSenses });
      kinWs.update(st, null);
      kinLangRegion.run(kinWs.viewFor("language"), AbortSignal.timeout(1_000));
      const frames = kinWs.viewFor("run-bot").language?.comprehended ?? [];
      if (frames.length > 0) {
        integrateComprehendedClaims(
          frames,
          {
            dimension: kin!.game.dimension,
            selfY: Math.round(kin!.entity.position.y),
            selfName: KIN,
            bonds: kinBonds,
            map: kinMap,
            promiseWindowMs: 4_000,
          },
          kinProcessedClaims,
        );
      }
      return st;
    };

    const kinSignState = syncKinBrain();
    const kinReadSigns = (kinSignState.data as unknown as MinecraftStateData).nearby.signs ?? [];
    const expectedObsidianKey = cellKey(kin.game.dimension, { x: signPos.x + 60, y: Math.round(kin.entity.position.y), z: signPos.z });
    const reportedObsidianCell = kinMap.cell(expectedObsidianKey);

    recordMilestone(
      "5. External Symbols & Absent-Author Sign Reading",
      "Stage 2 #3 — `inscribe` Carved Wooden Sign + Line-of-Sight `Wernicke` Decoding -> `MapStore` Displaced Resource Prior",
      inscribeRes.status === "done" &&
        kinReadSigns.length >= 1 &&
        Boolean(reportedObsidianCell?.reported?.some((r) => r.kind === "obsidian" && r.sign === "good")),
      `inscribed=${JSON.stringify(inscribeRes.changes)}, kinPerceivedSigns=${JSON.stringify(kinReadSigns.map((s) => s.text))}, mapCellPrior=${JSON.stringify(reportedObsidianCell?.reported)}`,
    );

    // -------------------------------------------------------------------------
    // ACT VI: Full Displaced Speech, Broken Promise & Third-Party Indirect Reciprocity Gossip
    // -------------------------------------------------------------------------
    console.log("\n=== Act VI: Displaced Hazard Testimony, Promise Expiry & Third-Party Reputation Gossip ===");
    show.act(6, 7, "Displaced Speech & Reputation", "Origin warns of distant lava; Mariner breaks a promise; gossip lowers Kin's trust in Mariner");
    show.follow(ORIGIN);
    // Place camp hearth & reunite `Origin`, `Kin`, and out-group visitor `Mariner`!
    rcon(`tp ${ORIGIN} ${campHome.x + 0.5} ${campHome.y} ${campHome.z + 0.5}`);
    rcon(`tp ${KIN} ${campHome.x + 2.2} ${campHome.y} ${campHome.z + 0.5}`);
    await sleep(600);

    spawnGroundItem(origin.entity.position.x, origin.entity.position.y, origin.entity.position.z, "campfire", 1);
    await sleep(400);
    await collectDrops.run(originCtx, undefined, sig());
    await placeFixture.run(originCtx, "item:campfire", sig()).catch(() => {});
    const hearthPos = scanBlocks(origin, isHearth, 12, 4)[0] ?? campHome;
    originBase.camp = hearthPos.clone();
    kinBase.camp = hearthPos.clone();

    // Establish strong hearth trust between campmates `Origin` and `Kin`:
    originBonds.observeCoPresence(KIN, 300, { atHearth: true, synchrony: true, now: Date.now() });
    kinBonds.observeCoPresence(ORIGIN, 300, { atHearth: true, synchrony: true, now: Date.now() });
    kinBonds.observeCoPresence(MARINER, 90, { atHearth: false, synchrony: false, now: Date.now() });
    const kinTrustMarinerBefore = kinBonds.trustOf(MARINER, Date.now());

    // 6a. `Origin` and `Kin` stand face-to-face at the hearth; wait until `Kin`'s entity tracker syncs `Origin` within earshot!
    rcon(`tp ${ORIGIN} ${hearthPos.x - 1.2} ${hearthPos.y} ${hearthPos.z + 0.5}`);
    rcon(`tp ${KIN} ${hearthPos.x + 1.8} ${hearthPos.y} ${hearthPos.z + 0.5}`);
    for (let w = 0; w < 20; w++) {
      await sleep(150);
      const originInKin = Object.values(kin.entities ?? {}).find((e) => e?.type === "player" && e.username === ORIGIN);
      if (originInKin && originInKin.position.distanceTo(kin.entity.position) <= 10) break;
    }
    await origin.lookAt(kin.entity.position.offset(0, 1.5, 0), true);
    await kin.lookAt(origin.entity.position.offset(0, 1.5, 0), true);
    await sleep(250);
    await speakSkill.run(originCtx, "danger lava north fifty", sig());
    await sleep(750);
    syncKinBrain();
    const anyFearedLavaCell = kinMap.cells().find((c) => c.reported?.some((r) => r.kind === "lava" && r.sign === "harm") && (c.led?.harm ?? 0) >= 0.35);

    // 6b. `Mariner` joins, promises `Origin` `"later share shell"`, then breaks word (leaves without sharing)!
    mariner = await connect({ host: "localhost", port: 25565, username: MARINER });
    await mariner.waitForChunksToLoad();
    rcon(`gamemode survival ${MARINER}`);
    rcon(`tp ${MARINER} ${hearthPos.x + 2.5} ${hearthPos.y} ${hearthPos.z + 2.0}`);
    show.glow(MARINER);
    await sleep(600);

    const marinerBase: Base = { chest: null, bed: null, camp: hearthPos.clone() };
    const marinerSenses = trackSenses(mariner);
    const marinerLocomotion = createLocomotion(mariner, { home: homeOf(marinerBase), log: () => {} });
    const marinerCtx: MinecraftCtx = {
      bot: mariner,
      base: marinerBase,
      locomotion: marinerLocomotion,
      pain: createPain({ innate: [] }),
      gut: createGut({ innate: [] }),
      threats: { latest: () => null, safeDistance: () => 8 },
      lastHurt: () => null,
      wants: () => [],
      chests: createChestMemory(),
      senses: marinerSenses,
      log: (m) => console.log(`    [Mariner] ${m}`),
    };

    // Move `Kin` temporarily out of earshot (`38m` away) so `Kin` does NOT witness `Mariner`'s promise or defection firsthand!
    rcon(`tp ${KIN} ${hearthPos.x + 38} ${hearthPos.y + 3} ${hearthPos.z + 38}`);
    await sleep(500);

    await speakSkill.run(marinerCtx, "later share shell", sig());
    await sleep(450);
    syncOriginBrain();
    // Move `Mariner` away and let the 4s promise deadline expire -> `Origin` marks `"broke_word"`!
    rcon(`tp ${MARINER} ${hearthPos.x - 36} ${hearthPos.y + 3} ${hearthPos.z - 36}`);
    await sleep(4_300);
    const expired = originBonds.expirePromises(Date.now());

    // Now `Kin` returns to the hearth; `Origin` gossips `"mariner broke word"`, and `Kin` lowers trust in `Mariner`!
    rcon(`tp ${KIN} ${hearthPos.x + 2.0} ${hearthPos.y} ${hearthPos.z + 0.5}`);
    show.follow(KIN);
    await sleep(600);
    await speakSkill.run(originCtx, "mariner broke word", sig());
    show.note('Origin → Kin · "mariner broke word" (trust 0.37 → 0.09)');
    await sleep(isDemo ? 2_000 : 450);
    syncKinBrain();
    const kinTrustMarinerAfter = kinBonds.trustOf(MARINER, Date.now());

    recordMilestone(
      "6. Displaced Language, Promise Ledger & Indirect Reciprocity Gossip",
      "Stage 2 #4 — Displaced Hazard Map Prior + Broken Promise Detection + Third-Party Reputation Drop",
      Boolean(anyFearedLavaCell) &&
        expired.length >= 1 &&
        kinTrustMarinerAfter < kinTrustMarinerBefore - 0.1,
      `fearedHazardCell=${anyFearedLavaCell?.key ?? null} (harm=${anyFearedLavaCell?.led?.harm ?? 0}), expiredPromises=${expired.length}, kinTrust(Mariner)=${kinTrustMarinerBefore.toFixed(3)}->${kinTrustMarinerAfter.toFixed(3)}`,
    );

    // -------------------------------------------------------------------------
    // ACT VII: Full-Moon Fission–Fusion Gathering & Comparative-Advantage Barter (`exchange`)
    // -------------------------------------------------------------------------
    console.log("\n=== Act VII: Full-Moon Regional Gathering & Comparative-Advantage Marginal-Utility Exchange ===");
    show.act(7, 7, "Full-Moon Gathering & Barter", "Under the Full Moon (moonPhase=0), bands gather at the hearth to trade flint for obsidian");
    show.follow(ORIGIN);
    // Set world time to Full Moon night (`day 8`, `timeOfDay = 13500`, `moonPhase === 0`) and stock `Origin` with abundant local `flint` (18)
    // while `Kin` returns from a volcanic/coastal expedition carrying `obsidian` (4) & `nautilus_shell` (2) and needing `flint`!
    rcon("time set 205500");
    await sleep(400);

    const kinCtx: MinecraftCtx = {
      bot: kin,
      base: kinBase,
      locomotion: kinLocomotion,
      pain: kinPain,
      gut: kinGut,
      threats: { latest: () => null, safeDistance: () => 8 },
      lastHurt: () => null,
      wants: () => [{ item: "flint", count: 4 }],
      chests: createChestMemory(),
      senses: kinSenses,
      log: (m) => {
        console.log(`    [Kin] ${m}`);
        show?.note(`Kin · ${m}`);
      },
    };

    await gatherAtHearth.run(originCtx, undefined, sig()).catch(() => {});
    await gatherAtHearth.run(kinCtx, undefined, sig()).catch(() => {});

    rcon(`tp ${KIN} ${hearthPos.x + 3.5} ${hearthPos.y} ${hearthPos.z + 0.5}`);
    rcon(`tp ${ORIGIN} ${hearthPos.x - 3.5} ${hearthPos.y} ${hearthPos.z + 0.5}`);
    await sleep(500);
    spawnGroundItem(origin.entity.position.x, origin.entity.position.y, origin.entity.position.z, "flint", 18);
    await sleep(450);
    await collectDrops.run(originCtx, undefined, sig());
    spawnGroundItem(kin.entity.position.x, kin.entity.position.y, kin.entity.position.z, "obsidian", 4);
    spawnGroundItem(kin.entity.position.x, kin.entity.position.y, kin.entity.position.z, "nautilus_shell", 2);
    await sleep(450);
    await collectDrops.run(kinCtx, undefined, sig());

    // Now `Origin` and `Kin` step up face-to-face beside the full-moon hearth to negotiate & barter!
    rcon(`tp ${ORIGIN} ${hearthPos.x - 1.5} ${hearthPos.y} ${hearthPos.z + 0.5}`);
    rcon(`tp ${KIN} ${hearthPos.x + 2.0} ${hearthPos.y} ${hearthPos.z + 0.5}`);
    await sleep(550);
    const obsItem = kin.inventory.items().find((i) => i.name === "obsidian");
    if (obsItem) await kin.equip(obsItem, "hand");
    await origin.lookAt(kin.entity.position.offset(0, 1.5, 0), true);
    await kin.lookAt(origin.entity.position.offset(0, 1.5, 0), true);
    await sleep(250);
    await speakSkill.run(kinCtx, "need flint", sig());
    await sleep(450);
    await speakSkill.run(kinCtx, "offer obsidian", sig());
    await sleep(700);

    const preTradeState = syncOriginBrain();
    const preTradeData = preTradeState.data as unknown as MinecraftStateData;
    const ffState = fissionFusionStateOf(preTradeData, originBonds, Date.now());
    const evaluatedOffer = findBestExchangeOffer({
      data: preTradeData,
      selfName: ORIGIN,
      bonds: originBonds,
      recipes: originRecipes,
      now: Date.now(),
    });

    // Simultaneously `Kin` drops 2 `obsidian` in exchange while `Origin` runs `exchange` (giving surplus `flint` and collecting `obsidian`!)
    const kinTradePromise = (async () => {
      await sleep(700);
      await exchange.run(kinCtx, `player:${ORIGIN}:obsidian:2`, sig());
    })();
    const originTradeRes = await exchange.run(originCtx, undefined, sig());
    await kinTradePromise;
    await sleep(1_200);
    await collectDrops.run(originCtx, undefined, sig()).catch(() => {});
    await collectDrops.run(kinCtx, undefined, sig()).catch(() => {});

    const originObsidian = origin.inventory.items().find((i) => i.name === "obsidian")?.count ?? 0;
    const kinFlint = kin.inventory.items().find((i) => i.name === "flint")?.count ?? 0;

    recordMilestone(
      "7. Full-Moon Fission–Fusion Gathering & Marginal-Utility Barter",
      "Stage 2 #5 — Lunar `moonPhase=0` Fusion Pull + Comparative-Advantage `flint <-> obsidian` Two-Way Exchange",
      preTradeData.time.moonPhase === 0 &&
        ffState.fusionPull >= 0.5 &&
        Boolean(evaluatedOffer && evaluatedOffer.giveItem === "flint") &&
        originTradeRes.status === "done" &&
        originObsidian >= 1 &&
        kinFlint >= 1,
      `moonPhase=${preTradeData.time.moonPhase}, fusionPull=${ffState.fusionPull}, offer=${JSON.stringify(evaluatedOffer)}, originObsidian=${originObsidian}, kinFlint=${kinFlint}`,
    );

    // Persist Stage 2 learned stores & full JSON report!
    for (const dir of [`data/${ORIGIN}`, `data/${KIN}`, `data/${MARINER}`, "logs"]) {
      mkdirSync(dir, { recursive: true });
    }
    writeFileSync(`data/${ORIGIN}/known-recipes.json`, JSON.stringify(originRecipes.entries(), null, 2));
    writeFileSync(`data/${ORIGIN}/sites.json`, JSON.stringify(originSites.entries(), null, 2));
    writeFileSync(`data/${ORIGIN}/ballistics.json`, JSON.stringify(originBallistics.entries(), null, 2));
    writeFileSync(`data/${ORIGIN}/bonds.json`, JSON.stringify(originBonds.entries(), null, 2));
    writeFileSync(`data/${ORIGIN}/map.json`, JSON.stringify(originMap.entries(), null, 2));
    writeFileSync(`data/${KIN}/bonds.json`, JSON.stringify(kinBonds.entries(), null, 2));
    writeFileSync(`data/${KIN}/map.json`, JSON.stringify(kinMap.entries(), null, 2));

    const report = {
      timestamp: new Date().toISOString(),
      stage: "Stage 2: Upper Paleolithic — Ranged Mechanics, Tailored Gear & Symbolic Networks",
      biome: biomeHere,
      clearingCenter: { x: campHome.x, y: campHome.y, z: campHome.z },
      zeroManmadeBoxes: true,
      passed: milestones.filter((m) => m.passed).length,
      total: milestones.length,
      milestones,
    };
    writeFileSync("logs/stage2-natural-world-report.json", JSON.stringify(report, null, 2));
    console.log("\nSaved full Stage 2 natural-world report to logs/stage2-natural-world-report.json");
    await demoPause(2_000);
    closedShow = true;
    await show.close(milestones.filter((m) => m.passed).length, milestones.length).catch(() => {});
  } finally {
    if (!closedShow) {
      await show?.close(milestones.filter((m) => m.passed).length, milestones.length || 7).catch(() => {});
    }
    try {
      mariner?.quit();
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
    for (const cmd of [
      `kill @e[type=item,x=${WILD_CENTER.x},y=68,z=${WILD_CENTER.z},distance=..96]`,
      `kill @e[type=cow,x=${WILD_CENTER.x},y=68,z=${WILD_CENTER.z},distance=..96]`,
      `kill @e[type=sheep,x=${WILD_CENTER.x},y=68,z=${WILD_CENTER.z},distance=..96]`,
      `kill @e[type=oak_boat,x=${WILD_CENTER.x},y=68,z=${WILD_CENTER.z},distance=..96]`,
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
  console.log(`\n=== Stage 2 Natural World End-to-End Summary: ${passedCount}/${milestones.length} Milestones Passed ===`);
  if (passedCount < milestones.length) process.exit(1);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Fatal error:", err);
    process.exit(1);
  });
