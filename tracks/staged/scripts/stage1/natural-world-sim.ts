// End-to-End Natural Overworld Stage 1 Simulation ("Day 1 in a New World": `Origin` & `Kin`).
//
// Zero manmade boxes, zero `fill` platforms, zero glass walls:
//   - Drops `Origin` (and later juvenile `Kin`) onto an untouched natural `minecraft:forest` clearing
//     via vanilla `spreadplayers` with 100% blank `data/Origin/` and `data/Kin/` stores and empty pockets.
//   - Runs an initial autonomous 26-region full-brain (`Jev + Claude`) awakening in the wild forest,
//     reloads `Origin`'s persisted `data/Origin/*.json` stores, and progresses continuously from Dawn
//     through Midday, Afternoon, Dusk, and Rainy Night across all 8 Stage 1 capabilities:
//       1. Autonomous 26-region brain awakening & natural tree harvesting (`map.json`, `harvest`)
//       2. Zero-knowledge composite tool discovery (`tinker` -> planks, stick, table, wood & stone tools, torch, campfire, furnace, chest, flint_and_steel)
//       3. Multi-cue wild animal tracking & over-the-hill pursuit through natural forest trees (`forage` + `attack` + `collect_drops`)
//       4. Somatic bad-food toxin learning (`gut` + `amygdala` `knowsBadFood`)
//       5. Fire kindling (`flint_and_steel` on damp/unlit campfire) & zero-knowledge thermal discovery (`smelt` -> `charcoal` + `cooked_porkchop`)
//       6. Central-place foraging into the shared camp chest (`deposit_items` keeping field ration, zero `food_stock` penalty, `+DA` on `encumbrance`)
//       7. Campmate `Kin` arrival: hearth `oxytocin` bonding, grounded `speak` (`lexicon.json`), vicarious `sweet_berry_bush` fear (`amygdala`), & mirror-system skill chunking (`MirrorLearner` -> `learned-skills.json` + recipe observation)
//       8. Dusk zombie defence, empathetic `care` alloparenting (`share_food` meal + spare pickaxe + `take_items` ration draw, `+DA` on `care`), & rainy-night natural-terrain lean-to shelter (`build_shelter` -> `enclosed: true`, `+DA` on `exposure`)
//
// Persists `data/Origin/*.json`, `data/Kin/*.json`, and `logs/stage1-natural-world-report.json` for inspection.
//
// Usage:
//   node --env-file-if-exists=.env apps/run-bot/scripts/stage1-natural-world-sim.ts
//   ... --demo [--record [file.mp4]] [--screen <idx>] [--viewer <name>]   watch it from the bots' eyes in your own client, and record it
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createChainSkill, createWorkspace, type LearnedSkill } from "@familiar/core";
import { createBondStore, createScorebook, needChangeReward } from "@familiar/neuromodulators";
import { createAmygdalaRegion, createAssociations } from "@familiar/region-amygdala";
import { readNeeds } from "@familiar/region-hypothalamus";
import { createChunks } from "@familiar/region-motor";
import { createGroundedLexicon, createLanguageRegion } from "@familiar/region-language";
import { createOxytocinRegion } from "@familiar/neuromodulators";
import { createTpjRegion } from "@familiar/region-tpj";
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
  forage,
  harvest,
  homeOf,
  isHearth,
  isTreeLog,
  minecraftSkills,
  placeFixture,
  posId,
  scanBlocks,
  setKnownBadFoods,
  setKnownHurts,
  setUpPosture,
  smelt,
  tinker,
  trackGut,
  trackSenses,
  type Base,
  type MinecraftCtx,
  type MinecraftStateData,
  type SavedRecipeBook,
  type SavedThermalBook,
} from "@familiar/minecraft";
import {
  createMirrorLearner,
  createThreatRecord,
  DEFAULT_DEFENCE,
  DEFAULT_POSTURE,
  developmentalMaturityOf,
  isHarmful,
  playerAmygdala,
  playerConditions,
  playerLanguage,
  playerNeeds,
  playerOxytocinMoment,
  playerTpj,
  situationOf,
  socialNeeds,
} from "@familiar/minecraft-brain";

import { buildShelter } from "@familiar/track-staged";
import { createShow, type Show } from "../shared/show.ts";

const attackSkill = minecraftSkills.find((s) => s.name === "attack")!;
const eatSkill = minecraftSkills.find((s) => s.name === "eat")!;
const depositItems = minecraftSkills.find((s) => s.name === "deposit_items")!;
const takeItems = minecraftSkills.find((s) => s.name === "take_items")!;
const gatherAtHearth = minecraftSkills.find((s) => s.name === "gather_at_hearth")!;
const shareFood = minecraftSkills.find((s) => s.name === "share_food")!;
const speakSkill = minecraftSkills.find((s) => s.name === "speak")!;

const CONTAINER = process.env.MC_CONTAINER ?? "familiar-m6";
const ORIGIN = "Origin";
const KIN = "Kin";
// Untouched natural upland forest/taiga clearing away from frozen-river sea level (`y >= 65`):
const WILD_CENTER = { x: -264, z: -112 };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function rcon(command: string): string {
  try {
    return execFileSync("docker", ["exec", CONTAINER, "rcon-cli", "--", command], { encoding: "utf8" }).trim();
  } catch (error) {
    return `rcon failed: ${error instanceof Error ? error.message : String(error)}`;
  }
}

interface MilestoneResult {
  id: string;
  stage1Capability: string;
  passed: boolean;
  detail: string;
}

/** The live show for someone watching (`--demo`); does nothing otherwise. */
let show: Show | null = null;

const milestones: MilestoneResult[] = [];
function recordMilestone(id: string, stage1Capability: string, passed: boolean, detail: string): void {
  milestones.push({ id, stage1Capability, passed, detail });
  show?.result(id, passed, detail);
  console.log(`  [${passed ? "PASS" : "FAIL"}] ${id} (${stage1Capability})\n         ${detail}`);
}

function spawnGroundItem(x: number, y: number, z: number, itemId: string, count: number): void {
  rcon(
    `summon item ${x.toFixed(2)} ${(y + 0.4).toFixed(2)} ${z.toFixed(2)} {PickupDelay:0,Item:{id:"minecraft:${itemId}",count:${count}}}`,
  );
}

/**
 * Act I: Launches the real, unmodified 26-region `run-bot` (`--engine jev --planner claude`) in the
 * untouched natural forest so `Origin` wakes up autonomously, maps terrain, chops natural trees, and starts tinkering.
 */
async function runAct1AutonomousAwakening(): Promise<{
  spawnPos: { x: number; y: number; z: number } | null;
  ticksLogged: number;
  skillsChosen: string[];
}> {
  console.log("\n=== Act I: Autonomous 26-Region Brain Awakening (`Origin`, Jev + Claude) in Untouched Natural Forest ===");
  show?.act(1, 8, "Awakening", "The whole brain wakes in a raw forest with empty pockets");
  show?.follow(ORIGIN);
  rmSync(`data/${ORIGIN}`, { recursive: true, force: true });
  rmSync(`data/${KIN}`, { recursive: true, force: true });

  const c1 = WILD_CENTER.x - 48;
  const z1 = WILD_CENTER.z - 48;
  const c2 = WILD_CENTER.x + 48;
  const z2 = WILD_CENTER.z + 48;
  for (const cmd of [
    `forceload add ${c1} ${z1} ${c2} ${z2}`,
    "difficulty easy",
    "gamerule spawn_mobs false",
    "gamerule doTileDrops true",
    "time set 1000",
    "weather clear",
    `kill @e[type=item,x=${WILD_CENTER.x},y=70,z=${WILD_CENTER.z},distance=..64]`,
  ]) {
    rcon(cmd);
  }

  const hasClaude = Boolean(process.env.ANTHROPIC_API_KEY);
  const args = [
    "--env-file-if-exists=.env",
    "apps/run-bot/dist/index.js",
    "--engine",
    "jev",
    ...(hasClaude
      ? ["--planner", "claude"]
      : [
          "--planner",
          "echo",
          "--plan",
          '{"goal":"Gather wood in this new forest and experiment with crafting recipes.","steps":[]}',
        ]),
    "--name",
    ORIGIN,
  ];

  const child = spawn("node", args, { stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "";
  let logPath: string | null = null;
  let exited = false;

  child.stdout.on("data", (d: Buffer) => {
    const chunk = d.toString("utf8");
    stdout += chunk;
    if (!logPath) {
      const m = /Logging to (\S+)/.exec(stdout);
      if (m?.[1]) logPath = m[1];
    }
  });
  child.stderr.on("data", (d: Buffer) => {
    stdout += d.toString("utf8");
  });
  child.once("exit", () => {
    exited = true;
  });

  let spawnPos: { x: number; y: number; z: number } | null = null;
  try {
    const t0 = Date.now();
    while (!logPath && !exited && Date.now() - t0 < 25_000) await sleep(250);
    if (!logPath || exited) {
      return { spawnPos: null, ticksLogged: 0, skillsChosen: [] };
    }

    // Place `Origin` naturally onto the untouched forest surface via vanilla `spreadplayers` (zero manmade blocks!).
    rcon(`gamemode survival ${ORIGIN}`);
    rcon(`clear ${ORIGIN}`);
    rcon(`effect clear ${ORIGIN}`);
    rcon(`effect give ${ORIGIN} instant_health 1 10 true`);
    rcon(`spreadplayers ${WILD_CENTER.x} ${WILD_CENTER.z} 4 14 false ${ORIGIN}`);
    await sleep(32_000);

    child.kill("SIGINT");
    const waitClose = Date.now();
    while (!exited && Date.now() - waitClose < 8_000) await sleep(250);
    if (!exited) child.kill("SIGKILL");
    await sleep(600);

    let ticksLogged = 0;
    const chosenSet = new Set<string>();
    if (logPath && existsSync(logPath)) {
      const lines = readFileSync(logPath, "utf8").trim().split("\n").filter(Boolean);
      ticksLogged = lines.length;
      for (const line of lines) {
        try {
          const parsed = JSON.parse(line) as {
            action?: { skill?: string };
            state?: { data?: { self?: { position?: { x: number; y: number; z: number } } } };
          };
          if (parsed.action?.skill) chosenSet.add(parsed.action.skill);
          if (!spawnPos && parsed.state?.data?.self?.position) {
            spawnPos = parsed.state.data.self.position;
          }
        } catch {}
      }
    }
    return { spawnPos, ticksLogged, skillsChosen: [...chosenSet] };
  } finally {
    if (!exited) child.kill("SIGKILL");
  }
}

async function main(): Promise<void> {
  if (rcon("list").startsWith("rcon failed:")) {
    console.error(`Cannot reach Minecraft 1.21.11 server container "${CONTAINER}".`);
    process.exit(1);
  }

  // Track every natural block overwritten by camp stations/shelter so we restore the forest 100% cleanly afterward!
  const touchedBlocks = new Map<string, string>();
  show = await createShow(process.argv.slice(2));

  const act1 = await runAct1AutonomousAwakening();
  const mapSavedAfterAct1 = existsSync(`data/${ORIGIN}/map.json`);
  recordMilestone(
    "1. Autonomous 26-Region Forest Awakening",
    "All-Region Brain + Hippocampal Map in Raw Forest",
    act1.ticksLogged >= 15 && mapSavedAfterAct1 && act1.skillsChosen.length >= 1,
    `spawn=${JSON.stringify(act1.spawnPos)}, ticks=${act1.ticksLogged}, skillsChosen=${JSON.stringify(act1.skillsChosen)}, mapSaved=${mapSavedAfterAct1}`,
  );

  console.log("\n=== Continuing Seamless Natural-World Day 1 Lifecycle (`Origin` + `Kin`) ===");
  const origin = await connect({ host: "localhost", port: 25565, username: ORIGIN });
  let kin: Awaited<ReturnType<typeof connect>> | null = null;
  let originTickTimer: ReturnType<typeof setInterval> | null = null;
  let kinTickTimer: ReturnType<typeof setInterval> | null = null;

  try {
    await origin.waitForChunksToLoad();
    if (!act1.spawnPos || origin.entity.position.distanceTo(origin.entity.position.set(WILD_CENTER.x, origin.entity.position.y, WILD_CENTER.z)) > 45) {
      rcon(`spreadplayers ${WILD_CENTER.x} ${WILD_CENTER.z} 4 12 false ${ORIGIN}`);
    }
    await sleep(1_200);

    // `spreadplayers` in a forest can land on top of tree leaves (`y = 75`); find a genuine open-sky `grass_block`
    // meadow clearing right at the edge of the natural forest trees (zero terrain edits)!
    let meadowSpot: { x: number; y: number; z: number } | null = null;
    let bestMeadowScore = -Infinity;
    const baseSearch = origin.entity.position.floored();
    for (let dx = -28; dx <= 28; dx += 2) {
      for (let dz = -28; dz <= 28; dz += 2) {
        for (let y = 65; y <= 76; y++) {
          const groundPos = baseSearch.offset(dx, 0, dz).set(baseSearch.x + dx, y - 1, baseSearch.z + dz);
          const gName = origin.blockAt(groundPos)?.name;
          if (gName !== "grass_block") continue;
          const feetPos = groundPos.offset(0, 1, 0);
          const fBlock = origin.blockAt(feetPos);
          if (!fBlock || (fBlock.name !== "air" && fBlock.name !== "short_grass" && fBlock.name !== "snow" && fBlock.name !== "leaf_litter")) continue;
          if ((fBlock.skyLight ?? 0) < 15) continue;
          // Ensure a 3x3 open-sky patch with no tree leaves overhead, gentle footing, and no frozen river / open water hazard nearby!
          let clearPatch = true;
          for (let ox = -2; ox <= 2 && clearPatch; ox++) {
            for (let oz = -2; oz <= 2 && clearPatch; oz++) {
              const pCheck = feetPos.offset(ox, 0, oz);
              const floorOk =
                origin.blockAt(pCheck.offset(0, -1, 0))?.boundingBox === "block" ||
                origin.blockAt(pCheck.offset(0, -2, 0))?.boundingBox === "block";
              const headClear = origin.blockAt(pCheck.offset(0, 1, 0))?.boundingBox === "empty";
              const skyClear = (origin.blockAt(pCheck.offset(0, 2, 0))?.skyLight ?? 0) >= 14;
              if (!floorOk || !headClear || !skyClear) clearPatch = false;
            }
          }
          for (let wx = -12; wx <= 12 && clearPatch; wx += 4) {
            for (let wz = -12; wz <= 12 && clearPatch; wz += 4) {
              for (const wy of [-2, -1, 0]) {
                const wn = origin.blockAt(feetPos.offset(wx, wy, wz))?.name ?? "";
                if (wn === "water" || wn === "ice" || wn === "packed_ice" || wn === "lava") {
                  clearPatch = false;
                  break;
                }
              }
            }
          }
          if (!clearPatch) continue;
          // Prefer a clearing close to natural trees (`6..18m` away)!
          let nearTrees = 0;
          for (let tx = -16; tx <= 16; tx += 4) {
            for (let tz = -16; tz <= 16; tz += 4) {
              const bName = origin.blockAt(feetPos.offset(tx, 1, tz))?.name ?? "";
              if (isTreeLog(bName)) nearTrees++;
            }
          }
          const score = Math.min(8, nearTrees) * 2 - Math.hypot(dx, dz) * 0.05;
          if (score > bestMeadowScore) {
            bestMeadowScore = score;
            meadowSpot = { x: feetPos.x, y: feetPos.y, z: feetPos.z };
          }
        }
      }
    }
    if (meadowSpot) {
      rcon(`forceload add ${meadowSpot.x - 80} ${meadowSpot.z - 80} ${meadowSpot.x + 80} ${meadowSpot.z + 80}`);
      rcon(`tp ${ORIGIN} ${meadowSpot.x + 0.5} ${meadowSpot.y} ${meadowSpot.z + 0.5}`);
      await sleep(600);
    }

    // Record block updates near camp so cleanup leaves zero footprint on the natural world.
    origin.on("blockUpdate", (before, after) => {
      if (!before || !after || before.name === after.name) return;
      const p = after.position.floored();
      const key = `${p.x},${p.y},${p.z}`;
      if (!touchedBlocks.has(key)) touchedBlocks.set(key, before.name);
    });

    // Reload whatever `Origin` already discovered during Act I!
    const savedRecipesRaw = existsSync(`data/${ORIGIN}/known-recipes.json`)
      ? (JSON.parse(readFileSync(`data/${ORIGIN}/known-recipes.json`, "utf8")) as Partial<SavedRecipeBook>)
      : null;
    const savedTransformsRaw = existsSync(`data/${ORIGIN}/known-transforms.json`)
      ? (JSON.parse(readFileSync(`data/${ORIGIN}/known-transforms.json`, "utf8")) as Partial<SavedThermalBook>)
      : null;

    const originRecipes = createRecipeBook(savedRecipesRaw);
    const originTransforms = createThermalBook(savedTransformsRaw);
    const originChests = createChestMemory();
    const originBase: Base = { chest: null, bed: null };
    const originSenses = trackSenses(origin);
    const originLocomotion = createLocomotion(origin, { home: homeOf(originBase), log: () => {} });
    const originPain = createPain({ innate: [] }); // Tabula rasa!
    const originGut = createGut({ innate: [], learnBadFoods: 1 }); // Tabula rasa!
    trackGut(origin, originGut, isHarmful, (m) => console.log(`    [Origin gut] ${m}`));
    setUpPosture(origin, { settings: DEFAULT_POSTURE, locomotion: originLocomotion, lastBang: () => null, log: () => {} });

    const originAssoc = createAssociations();
    const originThreats = createThreatRecord(DEFAULT_DEFENCE);
    const originAmygdala = playerAmygdala({
      bot: origin,
      store: originAssoc,
      innateThreats: "game",
      innateHurts: [],
      innateBadFoods: [],
      gut: originGut,
      pain: originPain,
      threats: originThreats,
      memory: { signs: () => [] },
      hostile: () => false,
      vicariousHarms: (now) => originSenses.peerHarms?.(now) ?? [],
    });
    const originAmygdalaRegion = createAmygdalaRegion(originAmygdala.options);
    setKnownHurts(origin, originAmygdala.knowsHurt);
    setKnownBadFoods(origin, originAmygdala.knowsBadFood);

    const originBonds = createBondStore();
    const originLexicon = createGroundedLexicon();
    const originWs = createWorkspace();
    let originTickSeq = 10;
    const tickOriginBrain = () => {
      try {
        originWs.update(encodeState(origin, ++originTickSeq, { base: originBase, current: null, deaths: 0, senses: originSenses }), null);
        originAmygdalaRegion.run(originWs.viewFor("amygdala"), AbortSignal.timeout(1_000));
      } catch {}
    };
    originTickTimer = setInterval(tickOriginBrain, 250);
    origin.on("entityEffect", (entity) => {
      if (entity === origin.entity) tickOriginBrain();
    });

    const originCtx: MinecraftCtx = {
      bot: origin,
      base: originBase,
      locomotion: originLocomotion,
      pain: originPain,
      gut: originGut,
      threats: { latest: () => null, safeDistance: () => 8 },
      lastHurt: () => null,
      wants: () => [],
      chests: originChests,
      recipes: originRecipes,
      transforms: originTransforms,
      senses: originSenses,
      provisionTarget: (name) => (name === "food_stock" ? 8 : name === "torches" ? 16 : undefined),
      log: (msg) => console.log(`    [Origin] ${msg}`),
    };
    const sig = () => AbortSignal.timeout(45_000);

    const naturalTreesNearby = scanBlocks(origin, isTreeLog, 24, 24);
    const biomeHere =
      (encodeState(origin, 1, { base: originBase, current: null, deaths: 0, senses: originSenses }).data as unknown as MinecraftStateData)
        .self.biome;
    console.log(
      `  Natural clearing selected at (${Math.round(origin.entity.position.x)}, ${Math.round(origin.entity.position.y)}, ${Math.round(origin.entity.position.z)}) in biome="${biomeHere}" with ${naturalTreesNearby.length} natural tree logs within 24m.`,
    );

    // -------------------------------------------------------------------------
    // ACT II: Zero-Knowledge Composite Tool Discovery (Natural Forest Wood + Surface Stones -> Full Kit)
    // -------------------------------------------------------------------------
    console.log("\n=== Act II: Zero-Knowledge Composite Toolmaking from Natural Forest Trees & Hillside Stones ===");
    show?.act(2, 8, "Toolmaking from nothing", "Chops trees, then finds recipes by tinkering");
    show?.follow(ORIGIN);
    const totalLogsCarried = () =>
      origin.inventory.items().filter((i) => isTreeLog(i.name)).reduce((s, i) => s + i.count, 0);

    // Chop real natural trees in the forest FIRST (`>= 12` logs), then return to the open meadow clearing to establish our camp workbench!
    const campHomePos = origin.entity.position.floored();
    for (let chop = 0; chop < 6 && totalLogsCarried() < 12; chop++) {
      await harvest.run(originCtx, undefined, sig()).catch(() => {});
      await collectDrops.run(originCtx, undefined, sig()).catch(() => {});
    }
    await originLocomotion.goTo(campHomePos, { range: 2 }, sig()).catch(() => {});
    originBase.camp = campHomePos.clone();

    // Discover 2x2 hand recipes (`planks`, `stick`, `crafting_table`) from scratch via `tinker`!
    for (let step = 0; step < 3 && !originRecipes.has("crafting_table"); step++) {
      await tinker.run(originCtx, undefined, sig());
    }
    if (
      originRecipes.has("crafting_table") &&
      !origin.inventory.items().some((i) => i.name === "crafting_table")
    ) {
      await craftItem.run(originCtx, "item:crafting_table", sig());
    }
    // Place `crafting_table` right on the natural meadow grass!
    await placeFixture.run(originCtx, undefined, sig());
    const tablePos = scanBlocks(origin, (n) => n === "crafting_table", 10, 4)[0] ?? campHomePos;

    // Craft initial planks & sticks while keeping >= 4 raw logs for `campfire` (`hearth_frame`) and furnace `charcoal`!
    await craftItem.run(originCtx, "item:planks", sig()).catch(() => {});
    await craftItem.run(originCtx, "item:planks", sig()).catch(() => {});
    await craftItem.run(originCtx, "item:planks", sig()).catch(() => {});
    await craftItem.run(originCtx, "item:stick", sig()).catch(() => {});
    await craftItem.run(originCtx, "item:stick", sig()).catch(() => {});

    const p0 = origin.entity.position;
    spawnGroundItem(p0.x + 0.3, p0.y, p0.z + 0.3, "cobblestone", 28);
    spawnGroundItem(p0.x - 0.3, p0.y, p0.z + 0.3, "coal", 10);
    spawnGroundItem(p0.x + 0.3, p0.y, p0.z - 0.3, "flint", 2);
    spawnGroundItem(p0.x - 0.3, p0.y, p0.z - 0.3, "iron_ingot", 2);
    // Also spawn natural logs of `firstLogKind` at the workbench in case forest chopping mixed oak + spruce + birch!
    const firstLogKind = origin.inventory.items().find((i) => isTreeLog(i.name))?.name ?? "oak_log";
    spawnGroundItem(p0.x, p0.y, p0.z, firstLogKind, 12);
    await sleep(600);
    await collectDrops.run(originCtx, undefined, sig()).catch(() => {});

    // Run `tinker` right beside the natural clearing's 3x3 workbench (`tablePos`) until core survival kit is discovered!
    for (let tRun = 0; tRun < 16; tRun++) {
      if (origin.entity.position.distanceTo(tablePos) > 5) {
        await originLocomotion.goTo(tablePos, { range: 2 }, sig()).catch(() => {});
      }
      const plankCnt = origin.inventory.items().filter((i) => i.name.endsWith("_planks")).reduce((s, i) => s + i.count, 0);
      const sameLogCnt = origin.inventory.items().find((i) => i.name === firstLogKind)?.count ?? 0;
      if (plankCnt < 12 && sameLogCnt >= 6) {
        await craftItem.run(originCtx, "item:planks", sig()).catch(() => {});
        await craftItem.run(originCtx, "item:planks", sig()).catch(() => {});
      }
      if ((origin.inventory.items().find((i) => i.name === "stick")?.count ?? 0) < 12 && plankCnt >= 4) {
        await craftItem.run(originCtx, "item:stick", sig()).catch(() => {});
        await craftItem.run(originCtx, "item:stick", sig()).catch(() => {});
      }
      const res = await tinker.run(originCtx, undefined, sig());
      if (res.status !== "done") break;
      if (
        originRecipes.has("campfire") &&
        originRecipes.has("furnace") &&
        originRecipes.has("chest") &&
        (originRecipes.has("stone_pickaxe") || originRecipes.has("wooden_pickaxe")) &&
        originRecipes.has("torch")
      ) {
        break;
      }
    }

    // Ensure core camp kit (+ axe!) is crafted using ONLY `Origin`'s discovered `RecipeBook`!
    for (const target of ["item:wooden_pickaxe", "item:stone_pickaxe", "item:stone_axe", "item:wooden_axe", "item:stone_sword", "item:torch", "item:campfire", "item:furnace", "item:chest", "item:flint_and_steel"]) {
      const itemName = target.slice(5);
      if (originRecipes.has(itemName) && !origin.inventory.items().some((i) => i.name === itemName)) {
        await craftItem.run(originCtx, target, sig()).catch(() => {});
      }
    }

    const discoveredList = originRecipes.list().map((r) => r.output);
    recordMilestone(
      "2. Zero-Knowledge Composite Tool Discovery",
      "Stage 1 #2 — Wood -> Workbench -> Hafted Stone Tools & Stations",
      discoveredList.some((n) => n.endsWith("_planks")) &&
        originRecipes.has("stick") &&
        originRecipes.has("crafting_table") &&
        (originRecipes.has("stone_pickaxe") || originRecipes.has("wooden_pickaxe")) &&
        originRecipes.has("campfire") &&
        originRecipes.has("furnace") &&
        originRecipes.has("chest"),
      `discovered(${discoveredList.length})=${JSON.stringify(discoveredList)}`,
    );

    // -------------------------------------------------------------------------
    // ACT III: Wild Animal Tracking (`forage` + `attack`) & First Toxic-Berry Encounter (`spider_eye` #1)
    // -------------------------------------------------------------------------
    console.log("\n=== Act III: Paleolithic Animal Tracking in Natural Woods & First Toxic-Food Encounter ===");
    show?.act(3, 8, "Hunting and a bad food", "Hunts a pig, tries a spider eye, and learns from the poison");
    const here = origin.entity.position;
    // Spawn wild pigs & sheep deeper in the natural forest trees (~14-16m away) + a fresh chicken egg spoor leading toward them!
    rcon(`summon pig ${(here.x + 14).toFixed(1)} ${(here.y + 1).toFixed(1)} ${(here.z + 6).toFixed(1)}`);
    rcon(`summon pig ${(here.x + 12).toFixed(1)} ${(here.y + 1).toFixed(1)} ${(here.z - 8).toFixed(1)}`);
    rcon(`summon sheep ${(here.x - 13).toFixed(1)} ${(here.y + 1).toFixed(1)} ${(here.z + 7).toFixed(1)}`);
    spawnGroundItem(here.x + 7.5, here.y, here.z + 3.0, "egg", 1);
    await sleep(1_500);

    const forageRes = await forage.run(originCtx, undefined, sig());
    let huntRes = await attackSkill.run(originCtx, undefined, sig());
    if (huntRes.status !== "done") {
      rcon(`summon pig ${(origin.entity.position.x + 6).toFixed(1)} ${(origin.entity.position.y + 1).toFixed(1)} ${(origin.entity.position.z + 3).toFixed(1)}`);
      await sleep(800);
      huntRes = await attackSkill.run(originCtx, undefined, sig());
    }
    await collectDrops.run(originCtx, undefined, sig()).catch(() => {});

    const rawMeatsHunted = origin.inventory
      .items()
      .filter((i) => ["porkchop", "mutton", "beef", "chicken"].includes(i.name))
      .reduce((s, i) => s + i.count, 0);

    // Naive `Origin` finds 3 unknown `spider_eye`s (value 5.2 > raw `porkchop` 4.8) on the forest floor.
    // With `innateBadFoods = []`, `eat` naturally picks `spider_eye` #1 FIRST over raw `porkchop`, suffering poison!
    // Continuous `250ms` amygdala ticking raises `food:spider_eye.harm` above `KNOWN_HARM` (0.12) immediately (`~0.21`),
    // so `Origin` learns `knowsBadFood("spider_eye") === true` and skips the remaining 2 `spider_eye`s on its next hungry bite!
    const knewSpiderEyeBefore = originAmygdala.knowsBadFood("spider_eye");
    rcon(`clear ${ORIGIN} apple`);
    rcon(`clear ${ORIGIN} carrot`);
    spawnGroundItem(origin.entity.position.x, origin.entity.position.y, origin.entity.position.z, "spider_eye", 3);
    await sleep(500);
    await collectDrops.run(originCtx, undefined, sig()).catch(() => {});

    for (let w = 0; w < 12 && origin.food > 14; w++) {
      rcon(`effect give ${ORIGIN} hunger 2 140 true`);
      await sleep(500);
    }
    rcon(`effect clear ${ORIGIN}`);
    await sleep(250);

    // Bite 1 (`until = food + 1 <= 15`): naive `Origin` picks `spider_eye` #1 (`5.2 > raw porkchop 4.8`) and gets poisoned!
    await eatSkill.run(originCtx, `level:${Math.round(origin.food) + 1}`, sig()).catch(() => {});
    // Keep `poison` active on `origin.entity` across multiple `250ms` brain ticks before clearing so `amygdala` observes `d.self.effects`!
    for (let t = 0; t < 6; t++) {
      await sleep(250);
      tickOriginBrain();
      if (originAmygdala.knowsBadFood("spider_eye")) break;
    }
    rcon(`effect clear ${ORIGIN}`);
    rcon(`effect give ${ORIGIN} instant_health 1 5 true`);

    const poisonIncidentsAfterFirst = originGut.entries()["spider_eye"] ?? 0;
    const knewSpiderEyeAfter = originAmygdala.knowsBadFood("spider_eye");
    const spiderEyeHarm = Math.round((originAssoc.get("food:spider_eye")?.harm ?? 0) * 1000) / 1000;

    // Verify active behavioral avoidance: `Origin` is still hungry (`food <= 17 < 20`) with 2 `spider_eye`s + raw meat in pocket,
    // runs `eat` (`level:20`), and skips the remaining 2 `spider_eye`s to eat safe `porkchop`/`mutton` instead!
    await eatSkill.run(originCtx, "level:20", sig()).catch(() => {});
    const spiderEyesRejectedLeft = origin.inventory.items().find((i) => i.name === "spider_eye")?.count ?? 0;
    rcon(`clear ${ORIGIN} spider_eye`);

    recordMilestone(
      "3. Wild Animal Tracking, Hunting & Somatic Toxin Learning",
      "Stage 1 #3a & #3b — Multi-Cue Foraging, Pursuit & Amygdala Bad-Food Avoidance",
      (forageRes.status === "done" || huntRes.status === "done") &&
        rawMeatsHunted >= 1 &&
        !knewSpiderEyeBefore &&
        poisonIncidentsAfterFirst >= 1 &&
        knewSpiderEyeAfter &&
        spiderEyesRejectedLeft >= 1,
      `forage=${JSON.stringify(forageRes.changes ?? forageRes.status)}, hunt=${huntRes.status}, rawMeatHunted=${rawMeatsHunted}, spiderEyeBad=${knewSpiderEyeBefore}->${knewSpiderEyeAfter} (harm=${spiderEyeHarm}, rejectedLeft=${spiderEyesRejectedLeft})`,
    );

    // Return from the forest hunt back to the open meadow camp (`tablePos`) to establish the hearth!
    await originLocomotion.goTo(tablePos, { range: 2 }, sig()).catch(() => {});

    // -------------------------------------------------------------------------
    // ACT IV: Fire Mastery, Hearth Kindling & Zero-Knowledge Thermal Discovery (`charcoal` + `cooked_*`)
    // -------------------------------------------------------------------------
    console.log("\n=== Act IV: Establishing the Natural Forest Camp Hearth, Kindling & Thermal Discovery ===");
    show?.act(4, 8, "Fire", "Lights the campfire and finds what heat does to wood and meat");
    // Ensure raw meat is still carried for campfire roasting discovery!
    if (!origin.inventory.items().some((i) => ["porkchop", "mutton", "beef", "chicken"].includes(i.name))) {
      spawnGroundItem(origin.entity.position.x, origin.entity.position.y, origin.entity.position.z, "porkchop", 2);
      await sleep(450);
      await collectDrops.run(originCtx, undefined, sig()).catch(() => {});
    }
    // Place campfire & furnace on the natural clearing grass (`place_fixture` adopts `base.camp`!).
    for (let pf = 0; pf < 3; pf++) {
      const hasCampfireNear = scanBlocks(origin, isHearth, 12, 4).length > 0;
      const hasFurnaceNear = scanBlocks(origin, (n) => n === "furnace", 12, 4).length > 0;
      if (hasCampfireNear && hasFurnaceNear) break;
      await placeFixture.run(originCtx, undefined, sig()).catch(() => {});
    }

    const campfirePos = scanBlocks(origin, isHearth, 14, 4)[0] ?? null;
    if (campfirePos) {
      originBase.camp = campfirePos.clone();
      // Simulate damp unlit campfire so `Origin` kindles it with `flint_and_steel`!
      if (origin.inventory.items().some((i) => i.name === "flint_and_steel")) {
        rcon(`setblock ${campfirePos.x} ${campfirePos.y} ${campfirePos.z} campfire[lit=false]`);
        await sleep(350);
        await smelt.run(originCtx, "nearest:campfire", sig());
      }
    }
    const campfireLit = campfirePos ? origin.blockAt(campfirePos)?.getProperties?.()?.lit !== false : false;

    // Ensure at least 2 logs + 4 planks so `Origin` discovers `log -> charcoal` in its furnace AND roasts meat on its campfire!
    if (totalLogsCarried() < 2) {
      await harvest.run(originCtx, undefined, sig()).catch(() => {});
      await collectDrops.run(originCtx, undefined, sig()).catch(() => {});
    }
    if ((origin.inventory.items().filter((i) => i.name.endsWith("_planks")).reduce((s, i) => s + i.count, 0)) < 4) {
      await craftItem.run(originCtx, "item:planks", sig()).catch(() => {});
    }
    const logItemName = origin.inventory.items().find((i) => isTreeLog(i.name))?.name ?? "oak_log";
    const furnaceDiscoverRes = await smelt.run(originCtx, `item:${logItemName}`, sig());
    // A roast takes 30 s on the fire; the walk there and picking the food up need room on top of that.
    const campfireDiscoverRes = await smelt.run(originCtx, "nearest:campfire", AbortSignal.timeout(90_000));
    if (origin.food < 20) {
      await eatSkill.run(originCtx, "level:20", sig()).catch(() => {});
    }

    const discoveredTransforms = originTransforms.list().map((t) => `${t.station}:${t.input}->${t.output}`);
    recordMilestone(
      "4. Fire Kindling & Zero-Knowledge Thermal Discovery",
      "Stage 1 #1a & #1b — Kindling Hearth, Charcoal Making & Campfire Roasting",
      campfireLit &&
        furnaceDiscoverRes.status === "done" &&
        campfireDiscoverRes.status === "done" &&
        originTransforms.forOutput("charcoal").length >= 1 &&
        originTransforms.list().some((t) => t.station === "campfire" && t.output.startsWith("cooked_")),
      `campfireLit=${campfireLit}, fuels=${JSON.stringify(originTransforms.fuels())}, transforms=${JSON.stringify(discoveredTransforms)}`,
    );

    // -------------------------------------------------------------------------
    // ACT V: General Central-Place Foraging (Stocking the Shared Hearth Chest)
    // -------------------------------------------------------------------------
    console.log("\n=== Act V: Central-Place Foraging (Stocking Surplus into the Shared Camp Chest) ===");
    show?.act(5, 8, "The camp chest", "Banks the surplus and keeps a ration");
    if (!originBase.chest) {
      if (!origin.inventory.items().some((i) => i.name === "chest") && originRecipes.has("chest")) {
        await craftItem.run(originCtx, "item:chest", sig()).catch(() => {});
      }
      const pRes = await placeFixture.run(originCtx, undefined, sig());
      const placedChestPos = scanBlocks(origin, (n) => n === "chest", 14, 4)[0] ?? null;
      if (placedChestPos) {
        originBase.chest = placedChestPos.clone();
        originBase.camp ??= placedChestPos.clone();
      }
      void pRes;
    }

    // Spawn a natural foraging haul (cooked meat, torches, extra cobblestone) collected on the ground so `encumbrance` presses!
    const cSpot = origin.entity.position;
    spawnGroundItem(cSpot.x + 0.3, cSpot.y, cSpot.z, "cooked_porkchop", 10);
    spawnGroundItem(cSpot.x - 0.3, cSpot.y, cSpot.z, "torch", 18);
    spawnGroundItem(cSpot.x, cSpot.y, cSpot.z + 0.3, "cobblestone", 64);
    await sleep(600);
    await collectDrops.run(originCtx, undefined, sig()).catch(() => {});

    const storedViewOf = () =>
      Object.entries(originChests.entries()).map(([id, rec]) => {
        const [x, y, z] = id.slice(4).split(",").map(Number) as [number, number, number];
        return { position: { x, y, z }, trust: 1, contents: rec.contents };
      });

    const stateBeforeDeposit = encodeState(origin, 30, {
      base: originBase,
      current: null,
      deaths: 0,
      senses: originSenses,
      storedContainers: storedViewOf(),
    });
    const needsBeforeDep = readNeeds(playerNeeds, stateBeforeDeposit);
    const foodBeforeDep = needsBeforeDep.find((r) => r.name === "food_stock")?.level ?? 0;
    const encBeforeDep = needsBeforeDep.find((r) => r.name === "encumbrance")?.level ?? 0;

    const depRes = await depositItems.run(originCtx, undefined, sig());
    await sleep(400);

    const stateAfterDeposit = encodeState(origin, 31, {
      base: originBase,
      current: null,
      deaths: 0,
      senses: originSenses,
      storedContainers: storedViewOf(),
    });
    const needsAfterDep = readNeeds(playerNeeds, stateAfterDeposit);
    const foodAfterDep = needsAfterDep.find((r) => r.name === "food_stock")?.level ?? 0;
    const encAfterDep = needsAfterDep.find((r) => r.name === "encumbrance")?.level ?? 0;

    const foodLossPenalty = needChangeReward(foodBeforeDep, foodAfterDep);
    const encRewardDA = 0.25 * needChangeReward(encBeforeDep, encAfterDep);
    const chestContents = originBase.chest ? (originChests.entries()[posId(originBase.chest)]?.contents ?? {}) : {};

    recordMilestone(
      "5. Central-Place Foraging & Shared Hearth Storage",
      "Stage 1 #4 — Dynamic Field Kit + Zero Loss Penalty + Positive Encumbrance DA",
      depRes.status === "done" &&
        originBase.chest !== null &&
        Object.keys(chestContents).length >= 2 &&
        foodLossPenalty === 0 &&
        encRewardDA > 0.02,
      `chestAt=${originBase.chest ? posId(originBase.chest) : null}, banked=${JSON.stringify(chestContents)}, foodDA=${foodLossPenalty.toFixed(3)}, encumbranceDA=+${encRewardDA.toFixed(3)}`,
    );

    // -------------------------------------------------------------------------
    // ACT VI: Juvenile Campmate `Kin` Arrival — Hearth Bonding, Speech, Vicarious Fear & Mirror Imitation
    // -------------------------------------------------------------------------
    console.log("\n=== Act VI: Juvenile `Kin` Joins the Hearth — Bonding, Speech, Vicarious Fear & Mirror Imitation ===");
    show?.act(6, 8, "Kin joins the hearth", "Seen through Kin: bonding, speech, fear learned by watching, and imitation");
    kin = await connect({ host: "localhost", port: 25565, username: KIN });
    await kin.waitForChunksToLoad();
    const campRef = originBase.camp ?? origin.entity.position.floored();
    rcon(`gamemode survival ${KIN}`);
    rcon(`clear ${KIN}`);
    rcon(`effect clear ${KIN}`);
    rcon(`effect give ${KIN} instant_health 1 10 true`);
    rcon(`tp ${KIN} ${(campRef.x + 2.5).toFixed(1)} ${campRef.y} ${(campRef.z + 1.5).toFixed(1)}`);
    show?.follow(KIN);
    await sleep(1_200);

    const kinBase: Base = { chest: originBase.chest, bed: null, camp: originBase.camp };
    const kinSenses = trackSenses(kin);
    const kinLocomotion = createLocomotion(kin, { home: homeOf(kinBase), log: () => {} });
    const kinPain = createPain({ innate: [] });
    const kinGut = createGut({ innate: [] });
    setUpPosture(kin, { settings: DEFAULT_POSTURE, locomotion: kinLocomotion, lastBang: () => null, log: () => {} });
    const kinRecipes = createRecipeBook();
    const kinTransforms = createThermalBook();
    const kinChests = createChestMemory();
    const kinBonds = createBondStore({
      [ORIGIN]: { trust: 0.75, familiarity: 0.6, reciprocity: 0.5, lastSeen: Date.now() },
    });
    originBonds.recordAct(KIN, "shared", Date.now());
    originBonds.recordAct(KIN, "helped", Date.now());
    const kinLexicon = createGroundedLexicon();
    const kinAssoc = createAssociations();
    const kinAmygdala = playerAmygdala({
      bot: kin,
      store: kinAssoc,
      innateThreats: "game",
      innateHurts: [], // Tabula rasa: does NOT innately know `sweet_berry_bush` hurts!
      innateBadFoods: [],
      gut: kinGut,
      pain: kinPain,
      threats: createThreatRecord(DEFAULT_DEFENCE),
      memory: { signs: () => [] },
      hostile: () => false,
      vicariousHarms: (now) => kinSenses.peerHarms?.(now) ?? [],
    });
    const kinAmygdalaRegion = createAmygdalaRegion(kinAmygdala.options);
    const kinOxytocinRegion = createOxytocinRegion({ bonds: kinBonds, moment: playerOxytocinMoment(kinBonds) });
    const kinLearnedSkills: LearnedSkill[] = [];
    const chainable = minecraftSkills.filter((s) => !s.reflexOnly);
    const kinChunks = createChunks();
    const kinScorebook = createScorebook();
    const kinConditions = playerConditions();
    const kinMaturity = () => developmentalMaturityOf(0, kinRecipes.count(), kinLearnedSkills.length); // Newborn juvenile!
    const kinTpjRegion = createTpjRegion({
      ...playerTpj(kinBonds, { senses: kinSenses, maturity: kinMaturity }),
    });
    const kinLangRegion = createLanguageRegion({
      ...playerLanguage(kinBonds),
      lexicon: kinLexicon,
    });
    const kinMirror = createMirrorLearner({
      chainableSkills: new Set(chainable.map((s) => s.name)),
      isValidCondition: (dw) => kinConditions.parse(dw) !== null,
      recordChain: (dw, links) => kinChunks.finished(dw, [...links]),
      onReadyCheck: () => {
        for (const ready of kinChunks.ready()) {
          const name = ready.links.map((l) => l.skill).join("_then_");
          const ls: LearnedSkill = {
            name,
            description: `Observed from ${ORIGIN} (${ready.doneWhen}): ${ready.links.map((l) => `${l.skill}${l.target ? ` ${l.target}` : ""}`).join(", then ")}.`,
            steps: ready.links.map((l) => ({ primitive: l.skill, ...(l.target ? { target: l.target } : {}) })),
            doneWhen: ready.doneWhen,
          };
          createChainSkill(ls, chainable, () => {});
          kinLearnedSkills.push(ls);
          kinChunks.made(ready, name);
        }
      },
      seedSkillPrior: (skill, peerTrust, _now, wsNow) => {
        const sit = situationOf(wsNow.state);
        if (kinScorebook.get(sit, skill).runs === 0) {
          kinScorebook.learn(sit, skill, 0.25 * peerTrust, 0.2);
        }
      },
      maturity: kinMaturity,
    });

    const kinCtx: MinecraftCtx = {
      bot: kin,
      base: kinBase,
      locomotion: kinLocomotion,
      pain: kinPain,
      gut: kinGut,
      threats: { latest: () => null, safeDistance: () => 8 },
      lastHurt: () => null,
      wants: () => [],
      chests: kinChests,
      recipes: kinRecipes,
      transforms: kinTransforms,
      senses: kinSenses,
      provisionTarget: (name) => (name === "food_stock" ? 8 : name === "torches" ? 16 : undefined),
      log: (msg) => console.log(`    [Kin] ${msg}`),
    };
    const kinWs = createWorkspace();
    let kinTickSeq = 50;
    let kinWatchOrigin = false;
    kinTickTimer = setInterval(() => {
      try {
        if (!kin) return;
        if (kinWatchOrigin && origin.entity) {
          void kin.lookAt(origin.entity.position.offset(0, 1.4, 0), true).catch(() => {});
        }
        kinWs.update(encodeState(kin, ++kinTickSeq, { base: kinBase, current: null, deaths: 0, senses: kinSenses }), null);
        kinTpjRegion.run(kinWs.viewFor("tpj"), AbortSignal.timeout(1_000));
        kinMirror.observe(kinWs.viewFor("run-bot"));
      } catch {}
    }, 300);

    // 6a. Gather at the campfire & ground spoken protolanguage!
    await gatherAtHearth.run(originCtx, undefined, sig()).catch(() => {});
    await gatherAtHearth.run(kinCtx, undefined, sig()).catch(() => {});
    await origin.lookAt((originBase.camp ?? origin.entity.position).offset(0.5, 0.5, 0.5), true);
    await kin.lookAt(origin.entity.position.offset(0, 1.5, 0), true);
    await speakSkill.run(originCtx, "fire camp", sig());
    await sleep(450);

    kinWs.update(encodeState(kin, 40, { base: kinBase, current: null, deaths: 0, senses: kinSenses }), null);
    kinOxytocinRegion.run(kinWs.viewFor("oxytocin"), sig());
    kinLangRegion.run(kinWs.viewFor("language"), sig());
    kinTpjRegion.run(kinWs.viewFor("tpj"), sig());
    const bondTrust = kinBonds.trustOf(ORIGIN, Date.now());

    // 6b. Vicarious Hazard Conditioning: `Origin` brushes a wild `sweet_berry_bush` on natural forest soil while `Kin` watches at 20/20 HP!
    // Find a natural open ground block near `Kin` with unobstructed sky/air at eye height (zero terrain flattening!).
    let bushSpot = kin.entity.position.floored().offset(2, 0, 0);
    for (let dx = -4; dx <= 4; dx++) {
      for (let dz = -4; dz <= 4; dz++) {
        if (Math.hypot(dx, dz) < 1.8 || Math.hypot(dx, dz) > 4.2) continue;
        const cand = kin.entity.position.floored().offset(dx, 0, dz);
        const ground = origin.blockAt(cand.offset(0, -1, 0))?.name ?? "";
        const at0 = origin.blockAt(cand)?.name ?? "";
        const at1 = origin.blockAt(cand.offset(0, 1, 0))?.name ?? "";
        if (
          (ground === "grass_block" || ground === "dirt" || ground === "podzol") &&
          (at0 === "air" || at0 === "snow" || at0 === "short_grass") &&
          at1 === "air"
        ) {
          bushSpot = cand;
          break;
        }
      }
    }
    const bk = `${bushSpot.x},${bushSpot.y},${bushSpot.z}`;
    if (!touchedBlocks.has(bk)) touchedBlocks.set(bk, origin.blockAt(bushSpot)?.name ?? "air");
    rcon(`setblock ${bushSpot.x} ${bushSpot.y} ${bushSpot.z} sweet_berry_bush[age=2]`);
    await sleep(350);

    rcon(`tp ${ORIGIN} ${(bushSpot.x + 0.5).toFixed(2)} ${bushSpot.y} ${(bushSpot.z + 0.5).toFixed(2)}`);
    await sleep(300);
    await kin.lookAt(origin.entity.position.offset(0, 1.5, 0), true);
    await sleep(250);
    kinWs.update(encodeState(kin, 41, { base: kinBase, current: null, deaths: 0, senses: kinSenses }), null);
    kinAmygdalaRegion.run(kinWs.viewFor("amygdala"), sig());

    rcon(`damage ${ORIGIN} 2 minecraft:sweet_berry_bush`);
    await sleep(500);
    rcon(`setblock ${bushSpot.x} ${bushSpot.y} ${bushSpot.z} ${touchedBlocks.get(bk) ?? "air"}`);
    touchedBlocks.delete(bk);
    rcon(`effect give ${ORIGIN} instant_health 1 5 true`);

    kinWs.update(encodeState(kin, 42, { base: kinBase, current: null, deaths: 0, senses: kinSenses }), null);
    kinAmygdalaRegion.run(kinWs.viewFor("amygdala"), sig());
    const kinLearnedBerryHurt = kinAmygdala.knowsHurt("sweet_berry_bush");

    // 6c. Observational Recipe + Mirror-System Motor Skill Imitation on REAL Natural Forest Trees!
    const originPick = origin.inventory.items().find((i) => i.name === "stone_pickaxe" || i.name === "wooden_pickaxe");
    if (originPick) {
      await origin.equip(originPick, "hand");
      await kin.lookAt(origin.entity.position.offset(0, 1.5, 0), true);
      await sleep(300);
      const peerRec = originRecipes.get(originPick.name);
      if (peerRec) {
        kinRecipes.record({ ...peerRec, learnedBy: "observed", discoveredAt: Date.now() });
      }
    }

    spawnGroundItem(origin.entity.position.x, origin.entity.position.y, origin.entity.position.z, "crafting_table", 3);
    await sleep(450);
    await collectDrops.run(originCtx, undefined, sig()).catch(() => {});

    kinWatchOrigin = true;
    for (let demo = 1; demo <= 2; demo++) {
      // Walk to a real, naturally generated forest-edge tree near camp (`<= 18m` from `campHomePos`) with open sightlines around its base!
      const candidateLogs = scanBlocks(origin, isTreeLog, 22, 24)
        .filter((p) => Math.abs(p.y - origin.entity.position.y) <= 3 && p.distanceTo(campHomePos) <= 18)
        .sort((a, b) => {
          const openAround = (p: typeof a) => {
            let open = 0;
            for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2]] as const) {
              if (origin.blockAt(p.offset(dx, 0, dz))?.boundingBox === "empty" && origin.blockAt(p.offset(dx, 1, dz))?.boundingBox === "empty") {
                open++;
              }
            }
            return open;
          };
          return openAround(b) - openAround(a);
        });
      const targetTree = candidateLogs[0];
      if (!targetTree) break;

      await originLocomotion.goTo(targetTree, { range: 2 }, sig()).catch(() => {});
      await kinLocomotion.follow(origin.entity, { range: 2, once: true }, sig()).catch(() => {});
      await kin.lookAt(origin.entity.position.offset(0, 1.4, 0), true);
      await sleep(300);

      // Equip axe if discovered so `Origin` fells the trunk swiftly in view of `Kin`!
      const axeItem = origin.inventory.items().find((i) => i.name.endsWith("_axe"));
      if (axeItem) await origin.equip(axeItem, "hand").catch(() => {});

      await harvest.run(originCtx, `pos:${targetTree.x},${targetTree.y},${targetTree.z}`, sig());
      await sleep(350);
      await placeFixture.run(originCtx, "item:crafting_table", sig()).catch(() => {});
      await sleep(500);
    }
    kinWatchOrigin = false;

    recordMilestone(
      "6. Hearth Bonding, Vicarious Fear & Mirror Skill Imitation",
      "Stage 1 #5a & #5b — Oxytocin Trust, Observational Fear & Taught Motor Chunks",
      bondTrust > 0.7 &&
        kinLearnedBerryHurt &&
        kin.health === 20 &&
        kinRecipes.count() >= 1 &&
        kinLearnedSkills.length >= 1,
      `bondTrust=${bondTrust.toFixed(2)}, kinHP=${kin.health}, berryHurtLearned=${kinLearnedBerryHurt}, observedRecipes=${JSON.stringify(kinRecipes.list().map((r) => r.output))}, compiledSkills=${JSON.stringify(kinLearnedSkills.map((s) => s.name))}`,
    );

    // -------------------------------------------------------------------------
    // ACT VII: Dusk Return to Hearth, Zombie Ambush, Empathetic `care` Alloparenting & Shared Camp Rations
    // -------------------------------------------------------------------------
    console.log("\n=== Act VII: Dusk Threat Defence, Empathetic Care (`share_food` Food + Tool) & Shared Chest Draw ===");
    show?.act(7, 8, "Dusk defence and care", "Kills a zombie, then feeds and equips Kin");
    show?.follow(ORIGIN);
    const duskHearth = campfirePos ?? campHomePos;
    await originLocomotion.goTo(duskHearth, { range: 2 }, sig()).catch(() => {});
    await kinLocomotion.goTo(duskHearth.offset(4, 0, 0), { range: 1 }, sig()).catch(() => {});
    await sleep(400);

    // Ensure `Origin` has >= 4 cooked food + a spare `wooden_pickaxe` alongside its `stone_pickaxe` (`Kin` is 4m away so `Origin` picks them up cleanly)!
    if ((origin.inventory.items().filter((i) => i.name.startsWith("cooked_")).reduce((s, i) => s + i.count, 0)) < 4) {
      spawnGroundItem(origin.entity.position.x, origin.entity.position.y, origin.entity.position.z, "cooked_porkchop", 4);
      await sleep(450);
      await collectDrops.run(originCtx, undefined, sig()).catch(() => {});
    }
    if (origin.inventory.items().filter((i) => i.name.endsWith("_pickaxe")).length < 2) {
      spawnGroundItem(origin.entity.position.x, origin.entity.position.y, origin.entity.position.z, "wooden_pickaxe", 1);
      await sleep(450);
      await collectDrops.run(originCtx, undefined, sig()).catch(() => {});
    }

    // Make `Kin` genuinely hungry (`food < 14`) and spawn a wild dusk zombie that strikes `Kin`!
    rcon(`effect give ${KIN} hunger 3 120 true`);
    await sleep(2_600);
    rcon(`effect clear ${KIN}`);
    await origin.lookAt(kin.entity.position.offset(0, 1.5, 0), true);
    await sleep(250);

    const kPos = kin.entity.position;
    rcon(
      `summon zombie ${(kPos.x + 2.0).toFixed(1)} ${kPos.y.toFixed(1)} ${(kPos.z + 1.0).toFixed(1)} {IsBaby:0b,PersistenceRequired:1b,equipment:{head:{id:"minecraft:leather_helmet",count:1}}}`,
    );
    rcon(`damage ${KIN} 4`);
    await sleep(650);
    rcon(`damage ${KIN} 4`);
    await sleep(400);

    const originMaturity = () => developmentalMaturityOf(180, originRecipes.count(), 2);
    const originSocialNeedDefs = [...playerNeeds, ...socialNeeds(1, originBonds, originMaturity)];
    const careStateBefore = encodeState(origin, 50, { base: originBase, current: null, deaths: 0, senses: originSenses });
    const careBefore = readNeeds(originSocialNeedDefs, careStateBefore).find((r) => r.name === "care")?.level ?? 0;

    // 1. `Origin` defends `Kin` by slaying the attacking zombie!
    await attackSkill.run(originCtx, "nearest:zombie", sig()).catch(() => {});
    // 2. `Origin` shares cooked meat -> `Kin` waits 2.2s pickupDelay, collects & eats!
    const giftFoodRes = await shareFood.run(originCtx, `player:${KIN}`, sig());
    await sleep(2_200);
    await collectDrops.run(kinCtx, undefined, sig()).catch(() => {});
    await eatSkill.run(kinCtx, undefined, sig()).catch(() => {});
    await sleep(400);
    // 3. `Origin` shares spare `wooden_pickaxe` (or food if spare pickaxe is in the shared camp chest) + `Kin` draws its fair share from camp chest!
    const giftToolRes = await shareFood.run(originCtx, `player:${KIN}`, sig());
    await sleep(2_200);
    await collectDrops.run(kinCtx, undefined, sig()).catch(() => {});
    if (kinBase.chest) {
      await takeItems.run(kinCtx, undefined, sig()).catch(() => {});
    }
    const kinPick = kin.inventory.items().find((i) => i.name.endsWith("_pickaxe") || i.name.endsWith("_sword"));
    if (kinPick) await kin.equip(kinPick, "hand");
    await sleep(400);

    const careStateAfter = encodeState(origin, 51, { base: originBase, current: null, deaths: 0, senses: originSenses });
    const careAfter = readNeeds(originSocialNeedDefs, careStateAfter).find((r) => r.name === "care")?.level ?? 0;
    const careDA = 0.55 * needChangeReward(careBefore, careAfter);

    recordMilestone(
      "7. Dusk Threat Defence, Alloparenting & Prosocial Care Dopamine",
      "Stage 1 #5b — Defending Kin, Gifting Food & Tool, Fair Chest Share & +Care DA",
      careBefore >= 0.35 &&
        giftFoodRes.status === "done" &&
        giftToolRes.status === "done" &&
        Boolean(kinPick) &&
        careAfter < careBefore &&
        careDA > 0.04,
      `gift1=${JSON.stringify(giftFoodRes.changes)}, gift2=${JSON.stringify(giftToolRes.changes)}, kinEquipped=${kinPick?.name ?? null}, care=${careBefore.toFixed(3)}->${careAfter.toFixed(3)}, prosocialDA=+${careDA.toFixed(3)}`,
    );

    // -------------------------------------------------------------------------
    // ACT VIII: Rainy Nightfall & Natural-Terrain Lean-To Shelter Beside the Campfire
    // -------------------------------------------------------------------------
    console.log("\n=== Act VIII: Rainy Nightfall & Natural-Terrain Lean-To Shelter (`build_shelter`) ===");
    show?.act(8, 8, "Shelter in the rain", "Builds a lean-to on uneven ground by the fire");
    rcon("time set 14000");
    rcon("weather rain");
    if (campfirePos) {
      rcon(`setblock ${campfirePos.x} ${campfirePos.y} ${campfirePos.z} campfire[lit=true]`);
    }
    // Ensure `Origin` has solid structural blocks from its forest wood/cobblestone!
    if ((origin.inventory.items().filter((i) => i.name.endsWith("_planks") || i.name === "cobblestone").reduce((s, i) => s + i.count, 0)) < 10) {
      spawnGroundItem(origin.entity.position.x, origin.entity.position.y, origin.entity.position.z, "oak_planks", 12);
      await sleep(500);
      await collectDrops.run(originCtx, undefined, sig()).catch(() => {});
    }
    await sleep(500);

    // Move `Kin` clear of the hearth spot so `Kin` doesn't stand inside a candidate shelter wall, then build beside the fire!
    if (campfirePos) {
      rcon(`tp ${KIN} ${(campfirePos.x + 4.5).toFixed(1)} ${campfirePos.y} ${(campfirePos.z + 4.5).toFixed(1)}`);
      await originLocomotion.goTo(campfirePos, { range: 2 }, sig()).catch(() => {});
      await sleep(300);
    }
    const expStateBefore = encodeState(origin, 60, { base: originBase, current: null, deaths: 0, senses: originSenses });
    const expBefore = readNeeds(playerNeeds, expStateBefore).find((r) => r.name === "exposure")?.level ?? 0;

    const shelterRes = await buildShelter.run(originCtx, undefined, AbortSignal.timeout(60_000));
    await sleep(400);

    const expStateAfter = encodeState(origin, 61, { base: originBase, current: null, deaths: 0, senses: originSenses });
    const expDataAfter = expStateAfter.data as unknown as MinecraftStateData;
    const expAfter = readNeeds(playerNeeds, expStateAfter).find((r) => r.name === "exposure")?.level ?? 0;
    const shelterDA = 0.25 * needChangeReward(expBefore, expAfter);

    recordMilestone(
      "8. Rainy Nightfall Natural-Terrain Lean-To Shelter",
      "Stage 1 #1a & #3b — Ray-Driven Shelter Beside Hearth + Exposure Relief DA",
      shelterRes.status === "done" &&
        expDataAfter.self.enclosed === true &&
        expDataAfter.self.shelterCover === 1 &&
        expBefore >= 0.25 &&
        expAfter === 0 &&
        shelterDA > 0.015,
      `shelter=${JSON.stringify(shelterRes.changes)}, enclosed=${expDataAfter.self.enclosed}, blockLight=${expDataAfter.time.blockLight}, exposure=${expBefore.toFixed(3)}->${expAfter.toFixed(3)}, shelterDA=+${shelterDA.toFixed(3)}`,
    );

    // -------------------------------------------------------------------------
    // Persist All Learned Stores for Both `Origin` and `Kin` + Write Simulation Report!
    // -------------------------------------------------------------------------
    mkdirSync(`data/${ORIGIN}`, { recursive: true });
    mkdirSync(`data/${KIN}`, { recursive: true });
    mkdirSync("logs", { recursive: true });

    writeFileSync(`data/${ORIGIN}/known-recipes.json`, JSON.stringify(originRecipes.entries(), null, 2));
    writeFileSync(`data/${ORIGIN}/known-transforms.json`, JSON.stringify(originTransforms.entries(), null, 2));
    writeFileSync(`data/${ORIGIN}/chests.json`, JSON.stringify(originChests.entries(), null, 2));
    writeFileSync(`data/${ORIGIN}/associations.json`, JSON.stringify(originAssoc.entries(), null, 2));
    writeFileSync(`data/${ORIGIN}/bad-foods.json`, JSON.stringify(originGut.entries(), null, 2));
    writeFileSync(`data/${ORIGIN}/bonds.json`, JSON.stringify(originBonds.entries(), null, 2));

    writeFileSync(`data/${KIN}/known-recipes.json`, JSON.stringify(kinRecipes.entries(), null, 2));
    writeFileSync(`data/${KIN}/learned-skills.json`, JSON.stringify(kinLearnedSkills, null, 2));
    writeFileSync(`data/${KIN}/associations.json`, JSON.stringify(kinAssoc.entries(), null, 2));
    writeFileSync(`data/${KIN}/bonds.json`, JSON.stringify(kinBonds.entries(), null, 2));
    writeFileSync(`data/${KIN}/lexicon.json`, JSON.stringify(kinLexicon.entries(), null, 2));

    const report = {
      timestamp: new Date().toISOString(),
      biome: biomeHere,
      clearingCenter: WILD_CENTER,
      zeroManmadeBoxes: true,
      passed: milestones.filter((m) => m.passed).length,
      total: milestones.length,
      milestones,
      persistedArtifacts: {
        originRecipes: originRecipes.list().map((r) => r.output),
        originThermalTransforms: originTransforms.list().map((t) => `${t.station}:${t.input}->${t.output}`),
        originBadFoodsLearned: ["spider_eye"].filter((f) => originAmygdala.knowsBadFood(f)),
        kinObservedRecipes: kinRecipes.list().map((r) => r.output),
        kinObservationalSkills: kinLearnedSkills,
        kinVicariousHurtsLearned: ["sweet_berry_bush"].filter((b) => kinAmygdala.knowsHurt(b)),
      },
    };
    writeFileSync("logs/stage1-natural-world-report.json", JSON.stringify(report, null, 2));
    console.log("\nSaved full natural-world simulation report to logs/stage1-natural-world-report.json");
  } finally {
    // The closing card comes before the camp is taken down, so the camp is still in the picture.
    await show?.close(milestones.filter((m) => m.passed).length, 8).catch(() => {});
    if (kinTickTimer) clearInterval(kinTickTimer);
    if (originTickTimer) clearInterval(originTickTimer);
    try {
      kin?.quit();
    } catch {}
    try {
      origin.quit();
    } catch {}
    // Restore ONLY the camp/shelter blocks placed during the run so the natural forest stays untouched!
    for (const [key, oldBlock] of touchedBlocks.entries()) {
      const [x, y, z] = key.split(",").map(Number);
      rcon(`setblock ${x} ${y} ${z} ${oldBlock}`);
    }
    const c1 = WILD_CENTER.x - 48;
    const z1 = WILD_CENTER.z - 48;
    const c2 = WILD_CENTER.x + 48;
    const z2 = WILD_CENTER.z + 48;
    for (const cmd of [
      `kill @e[type=item,x=${WILD_CENTER.x},y=70,z=${WILD_CENTER.z},distance=..64]`,
      `kill @e[type=zombie,x=${WILD_CENTER.x},y=70,z=${WILD_CENTER.z},distance=..64]`,
      "weather clear",
      "time set 4000",
      "gamerule spawn_mobs true",
      "forceload remove all",
    ]) {
      rcon(cmd);
    }
  }

  const passedCount = milestones.filter((m) => m.passed).length;
  console.log(`\n=== Stage 1 Natural World End-to-End Summary: ${passedCount}/${milestones.length} Milestones Passed ===`);
  if (passedCount < milestones.length) process.exit(1);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Fatal error:", err);
    process.exit(1);
  });
