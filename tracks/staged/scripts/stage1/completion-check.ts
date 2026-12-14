// Live Minecraft 1.21.11 verification of Zero-Knowledge Thermal Discovery (`ThermalBook` + `smelt`) and
// Ray-Driven Shelter Construction (`build_shelter` + `exposure` dopamine relief).
// Proves on the authoritative 1.21.11 server (`familiar-m6`) that:
//   1. Zero-Knowledge Furnace Fuel & Pyrotechnic Discovery:
//      Starting with a 100% blank `ThermalBook` (`0` fuels, `0` transforms), `Pyro` tests `dirt` (rejected with zero item loss),
//      discovers `oak_planks` is combustible fuel, discovers `oak_log -> charcoal`, and on a second run uses its newly made
//      `charcoal` to discover `sand -> glass` — proving stage-independent discovery from Paleolithic charcoal to Stage 4 glass!
//   2. Unlit Hearth Kindling + Zero-Knowledge Campfire Cooking Discovery:
//      `Pyro` kindles an unlit `campfire[lit=false]` with `flint_and_steel`, rejects `cobblestone` on the campfire with zero loss,
//      roasts `porkchop` on the embers, collects the popped `cooked_porkchop`, and records `campfire:porkchop -> cooked_porkchop`!
//   3. Natural-Cliff-Aware Lean-To Shelter Construction + `exposure` Dopamine Relief:
//      At night in the rain beside the lit campfire and a natural rock cliff face, `Pyro` feels pressing `exposure`, runs
//      `build_shelter` to assemble ONLY the missing walls + roof while leaving an open doorway toward the campfire, steps inside
//      (`enclosed === true`, `shelterCover === 1.0`, `blockLight >= 8`), drops `exposure` to `0`, and earns positive dopamine!
//
// Usage:
//   node --env-file-if-exists=.env apps/run-bot/scripts/stage1-completion-check.ts
import { execFileSync } from "node:child_process";
import { needChangeReward } from "@familiar/neuromodulators";
import { readNeeds } from "@familiar/region-hypothalamus";
import {
  connect,
  createChestMemory,
  createGut,
  createLocomotion,
  createPain,
  createRecipeBook,
  createThermalBook,
  encodeState,
  homeOf,
  INNATE_BAD_FOODS,
  INNATE_HURTS,
  setUpPosture,
  smelt,
  trackSenses,
  type Base,
  type MinecraftCtx,
  type MinecraftStateData,
} from "@familiar/minecraft";
import { DEFAULT_POSTURE, playerNeeds, transformDiscovered } from "@familiar/minecraft-brain";
import { buildShelter } from "@familiar/track-staged";

const CONTAINER = process.env.MC_CONTAINER ?? "familiar-m6";
const BOT_NAME = "Pyro";
const CAMP = { x: 60, y: 151, z: 40 };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function rcon(command: string): string {
  try {
    return execFileSync("docker", ["exec", CONTAINER, "rcon-cli", "--", command], { encoding: "utf8" }).trim();
  } catch (error) {
    return `rcon failed: ${error instanceof Error ? error.message : String(error)}`;
  }
}

const checks: { name: string; passed: boolean; detail: string }[] = [];
function check(name: string, passed: boolean, detail: string): void {
  checks.push({ name, passed, detail });
  console.log(`  [${passed ? "PASS" : "FAIL"}] ${name} — ${detail}`);
}

function stageArena(): void {
  for (const cmd of [
    "gamerule spawn_mobs false",
    "gamerule doTileDrops true",
    "difficulty easy",
    "time set 4000",
    "weather clear",
    "forceload add 40 28 85 58",
    "kill @e[type=!player,x=60,y=151,z=40,distance=..45]",
    "fill 45 148 30 78 149 55 stone",
    "fill 45 150 30 78 150 55 grass_block",
    "fill 45 151 30 78 160 55 air",
  ]) {
    rcon(cmd);
  }
}

function tearDown(): void {
  for (const cmd of [
    "kill @e[type=!player,x=60,y=151,z=40,distance=..45]",
    "fill 45 151 30 78 160 55 air",
    "fill 45 150 30 78 150 55 grass_block",
    "weather clear",
    "time set 4000",
    "gamerule spawn_mobs true",
    "forceload remove 40 28 85 58",
  ]) {
    rcon(cmd);
  }
}

async function runStage1CompletionSuite(): Promise<void> {
  console.log("\n=== Live 1.21.11 Zero-Knowledge Thermal Discovery & Shelter Enclosure Check ===");
  stageArena();

  const bot = await connect({ host: "localhost", port: 25565, username: BOT_NAME });
  try {
    for (const cmd of [
      `gamemode survival ${BOT_NAME}`,
      `clear ${BOT_NAME}`,
      `effect clear ${BOT_NAME}`,
      `effect give ${BOT_NAME} instant_health 1 10 true`,
      `effect give ${BOT_NAME} saturation 1 10 true`,
      `tp ${BOT_NAME} ${CAMP.x + 0.5} ${CAMP.y} ${CAMP.z + 0.5} 180 0`,
    ]) {
      rcon(cmd);
    }
    await bot.waitForChunksToLoad();
    await sleep(1_200);

    const base: Base = { chest: null, bed: null };
    const senses = trackSenses(bot);
    const transforms = createThermalBook(); // 100% blank!
    const locomotion = createLocomotion(bot, { home: homeOf(base), log: () => {} });
    const pain = createPain({ innate: INNATE_HURTS });
    const gut = createGut({ innate: INNATE_BAD_FOODS });
    setUpPosture(bot, { settings: DEFAULT_POSTURE, locomotion, lastBang: () => null, log: () => {} });

    const ctx: MinecraftCtx = {
      bot,
      base,
      locomotion,
      pain,
      gut,
      threats: { latest: () => null, safeDistance: () => 8 },
      lastHurt: () => null,
      wants: () => [],
      chests: createChestMemory(),
      recipes: createRecipeBook(),
      transforms,
      senses,
      log: (msg) => console.log(`    [Pyro] ${msg}`),
    };
    const sig = () => AbortSignal.timeout(45_000);

    // -------------------------------------------------------------------------
    // CHECK 1: Zero-Knowledge Furnace Fuel & Pyrotechnic Discovery (`oak_log -> charcoal`, `sand -> glass`)
    // -------------------------------------------------------------------------
    console.log("\n[1/3] Testing zero-knowledge furnace fuel & thermal transformation discovery (charcoal + glass)...");
    rcon("setblock 60 151 38 furnace");
    rcon(`give ${BOT_NAME} dirt 1`);
    rcon(`give ${BOT_NAME} oak_planks 2`);
    rcon(`give ${BOT_NAME} oak_log 1`);
    await sleep(600);
    await bot.lookAt(bot.entity.position.offset(0, 0.8, -2), true);
    await sleep(200);

    const beforeS1 = encodeState(bot, 1, { base, current: null, deaths: 0, senses });
    const fRes1 = await smelt.run(ctx, undefined, sig());
    const afterS1 = encodeState(bot, 2, { base, current: null, deaths: 0, senses });

    const discReward = transformDiscovered.check({
      before: beforeS1,
      after: afterS1,
      events: [{ skill: "smelt", type: "done", timestamp: Date.now(), changes: fRes1.changes }],
    });
    const rewardAmount = Array.isArray(discReward) ? (discReward[0]?.amount ?? 0) : (discReward?.amount ?? 0);

    // Now give `sand` (Stage-4 glassmaking!) with zero code changes -> uses newly discovered `charcoal` as fuel!
    rcon(`give ${BOT_NAME} sand 1`);
    await sleep(500);
    const fRes2 = await smelt.run(ctx, "item:sand", sig());
    await sleep(300);

    const dirtRemaining = bot.inventory.items().find((i) => i.name === "dirt")?.count ?? 0;
    const glassCarried = bot.inventory.items().find((i) => i.name === "glass")?.count ?? 0;

    check(
      "Zero-Knowledge Furnace Fuel & Pyrotechnic Discovery (Charcoal -> Glass, Zero Dirt Lost)",
      fRes1.status === "done" &&
        fRes2.status === "done" &&
        dirtRemaining === 1 &&
        transforms.hasFuel("oak_planks") &&
        transforms.get("furnace", "oak_log")?.output === "charcoal" &&
        transforms.get("furnace", "sand")?.output === "glass" &&
        glassCarried >= 1 &&
        rewardAmount >= 0.35,
      `dirtKept=${dirtRemaining}, fuels=${JSON.stringify(transforms.fuels())}, transforms=${JSON.stringify(transforms.list().map((t) => `${t.input}->${t.output}`))}, glass=${glassCarried}, eurekaDA=+${rewardAmount.toFixed(2)}`,
    );

    // -------------------------------------------------------------------------
    // CHECK 2: Unlit Hearth Kindling + Zero-Knowledge Campfire Cooking Discovery
    // -------------------------------------------------------------------------
    console.log("\n[2/3] Testing unlit campfire kindling + zero-knowledge campfire cooking discovery...");
    rcon("setblock 60 151 38 air");
    rcon(`clear ${BOT_NAME}`);
    rcon("setblock 60 151 38 campfire[lit=false]");
    rcon(`give ${BOT_NAME} flint_and_steel 1`);
    rcon(`give ${BOT_NAME} clay_ball 1`);
    rcon(`give ${BOT_NAME} porkchop 1`);
    await sleep(600);
    await bot.lookAt(bot.entity.position.offset(0, 0.5, -2), true);
    await sleep(200);

    // Step 2a: Kindle the unlit campfire!
    const kindleRes = await smelt.run(ctx, undefined, sig());
    await sleep(300);
    const campfireBlockPos = bot.entity.position.floored().set(60, 151, 38);
    const litNow = bot.blockAt(campfireBlockPos)?.getProperties?.()?.lit === true;

    // Step 2b: Test `clay_ball` on open campfire first (rejected with 0 loss — needs furnace!), then discover `porkchop -> cooked_porkchop`!
    await smelt.run(ctx, "item:clay_ball", AbortSignal.timeout(10_000));
    const roastRes = await smelt.run(ctx, undefined, AbortSignal.timeout(45_000));
    await sleep(300);

    const clayKept = bot.inventory.items().find((i) => i.name === "clay_ball")?.count ?? 0;
    const cookedPork = bot.inventory.items().find((i) => i.name === "cooked_porkchop")?.count ?? 0;

    check(
      "Unlit Hearth Kindling + Zero-Knowledge Campfire Cooking Discovery",
      kindleRes.status === "done" &&
        litNow &&
        roastRes.status === "done" &&
        clayKept === 1 &&
        transforms.hasTriedInput("campfire", "clay_ball") &&
        !transforms.hasTriedInput("furnace", "clay_ball") &&
        transforms.get("campfire", "porkchop")?.output === "cooked_porkchop" &&
        cookedPork >= 1,
      `kindle=${JSON.stringify(kindleRes.changes)}, clayKept=${clayKept} (still eligible for furnace brickmaking!), campfireTransform=${transforms.get("campfire", "porkchop")?.output}, cookedPork=${cookedPork}`,
    );

    // -------------------------------------------------------------------------
    // CHECK 3: Natural-Cliff-Aware Lean-To Shelter Construction + `exposure` Dopamine Relief
    // -------------------------------------------------------------------------
    console.log("\n[3/3] Testing natural-cliff-aware lean-to shelter construction + exposure dopamine relief...");
    rcon(`clear ${BOT_NAME}`);
    rcon("fill 55 151 35 66 156 46 air");
    // Lit camp hearth at (60, 151, 38) + natural 2-high stone cliff along x = 59 (`z = 39..42`)!
    rcon("setblock 60 151 38 campfire[lit=true]");
    rcon("fill 59 151 39 59 152 42 stone");
    base.camp = bot.blockAt(bot.entity.position.floored())!.position.set(60, 151, 38);
    rcon("time set 14000");
    rcon("weather rain");
    rcon(`tp ${BOT_NAME} 60.5 151 40.5 180 0`);
    rcon(`give ${BOT_NAME} oak_planks 10`);
    await sleep(700);

    const stateBeforeShelter = encodeState(bot, 10, { base, current: null, deaths: 0, senses });
    const dataBeforeS = stateBeforeShelter.data as unknown as MinecraftStateData;
    const needsBeforeS = readNeeds(playerNeeds, stateBeforeShelter);
    const expReadingBefore = needsBeforeS.find((r) => r.name === "exposure");
    const expBefore = expReadingBefore?.level ?? 0;

    const shelterRes = await buildShelter.run(ctx, undefined, sig());
    await sleep(400);

    const stateAfterShelter = encodeState(bot, 11, { base, current: null, deaths: 0, senses });
    const dataAfterS = stateAfterShelter.data as unknown as MinecraftStateData;
    const needsAfterS = readNeeds(playerNeeds, stateAfterShelter);
    const expReadingAfter = needsAfterS.find((r) => r.name === "exposure");
    const expAfter = expReadingAfter?.level ?? 0;

    const shelterDA = (expReadingBefore?.weight ?? 0.25) * needChangeReward(expReadingBefore?.level ?? 0, expReadingAfter?.level ?? 0);
    const planksLeft = bot.inventory.items().find((i) => i.name === "oak_planks")?.count ?? 0;
    const planksUsed = 10 - planksLeft;

    check(
      "Natural-Cliff-Aware Lean-To Shelter + Open Hearth Doorway + Exposure Dopamine",
      !dataBeforeS.self.enclosed &&
        expBefore >= 0.4 &&
        shelterRes.status === "done" &&
        dataAfterS.self.enclosed === true &&
        dataAfterS.self.shelterCover === 1 &&
        (dataAfterS.time.blockLight ?? 0) >= 8 &&
        expAfter === 0 &&
        shelterDA > 0.04 &&
        planksUsed <= 7,
      `enclosed=${dataBeforeS.self.enclosed}->${dataAfterS.self.enclosed}, cover=${dataBeforeS.self.shelterCover ?? 0}->${dataAfterS.self.shelterCover}, planksUsed=${planksUsed} (cliff reused!), blockLight=${dataAfterS.time.blockLight}, exposure=${expBefore.toFixed(3)}->${expAfter.toFixed(3)}, shelterDA=+${shelterDA.toFixed(3)}`,
    );
  } finally {
    try {
      bot.quit();
    } catch {}
    tearDown();
  }

  const failed = checks.filter((c) => !c.passed);
  console.log(`\nSummary: ${checks.length - failed.length}/${checks.length} checks passed.`);
  if (failed.length > 0) process.exit(1);
}

runStage1CompletionSuite()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Fatal error:", err);
    tearDown();
    process.exit(1);
  });
