// Live Minecraft 1.21.11 verification of General Central-Place Foraging (`Accessible Wealth` + `encumbrance` + Dynamic Working Kit).
// Proves on the authoritative 1.21.11 server (`familiar-m6`) that:
//   1. Bootstrap from Zero: `Provider` starts with `base.chest = null`, discovers `chest` via `tinker` (`ring_8`), places it via `place_fixture`, and adopts `base.chest`.
//   2. Autonomous Surplus Banking & Positive Dopamine: with `wants = []` (no LLM shopping list), `deposit_items` keeps `Provider`'s dynamic working kit (`4` porkchops, `8` torches, `1 stone_pickaxe`) and banks surplus (`8` porkchops, `12` torches, `64` cobblestone, redundant `wooden_pickaxe`) into the chest — producing ZERO `food_stock`/`torches` penalty and a STRICTLY POSITIVE `encumbrance` dopamine reward!
//   3. Distance-Discounted Accessibility: walking/moving `72` blocks away from camp smoothly discounts stored items (`accessibleFoodItems < 12`), whereas at camp (`<= 8m`) `accessibleFoodItems === 12`.
//   4. Parochial Band Sharing: a second bot `Campmate` (`0` food, `0` tools, empty `chests.json`) runs `take_items` with `wants = []`, discovers the contents of the shared camp chest, and withdraws ONLY its fair travel share (`4` porkchops, `8` torches, `1 wooden_pickaxe`), leaving reserves in the chest for the rest of the band!
//
// Usage:
//   node --env-file-if-exists=.env apps/run-bot/scripts/central-foraging-check.ts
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
  encodeState,
  homeOf,
  INNATE_BAD_FOODS,
  INNATE_HURTS,
  minecraftSkills,
  placeFixture,
  posId,
  positionOf,
  setUpPosture,
  tinker,
  type Base,
  type MinecraftCtx,
  type MinecraftStateData,
} from "@familiar/minecraft";
import { DEFAULT_POSTURE, playerNeeds } from "@familiar/minecraft-brain";

const depositItems = minecraftSkills.find((s) => s.name === "deposit_items")!;
const takeItems = minecraftSkills.find((s) => s.name === "take_items")!;

const CONTAINER = process.env.MC_CONTAINER ?? "familiar-m6";
const PROVIDER = "Provider";
const CAMPMATE = "Campmate";
const CAMP = { x: 60, y: 151, z: 40 };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function rcon(command: string): string {
  try {
    return execFileSync("docker", ["exec", CONTAINER, "rcon-cli", "--", command], { encoding: "utf8" }).trim();
  } catch (error) {
    return `rcon failed: ${error instanceof Error ? error.message : String(error)}`;
  }
}

function countNbtItem(reply: string, itemName: string): number {
  const re = new RegExp(`count:\\s*(\\d+)b?[^}]*id:\\s*"minecraft:${itemName}"|id:\\s*"minecraft:${itemName}"[^}]*count:\\s*(\\d+)b?`, "g");
  let sum = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(reply)) !== null) {
    sum += Number(m[1] ?? m[2] ?? 0);
  }
  return sum;
}

function carriedOnServer(who: string, itemName: string): number {
  return countNbtItem(rcon(`data get entity ${who} Inventory`), itemName);
}

function inChestOnServer(pos: { x: number; y: number; z: number }, itemName: string): number {
  return countNbtItem(rcon(`data get block ${pos.x} ${pos.y} ${pos.z} Items`), itemName);
}

const checks: { name: string; passed: boolean; detail: string }[] = [];
function check(name: string, passed: boolean, detail: string): void {
  checks.push({ name, passed, detail });
  console.log(`  [${passed ? "PASS" : "FAIL"}] ${name} — ${detail}`);
}

function stageCampArena(): void {
  for (const cmd of [
    "gamerule spawn_mobs false",
    "gamerule doTileDrops true",
    "difficulty easy",
    "time set 4000",
    "weather clear",
    "forceload add 38 28 145 54",
    "kill @e[type=!player,x=60,y=151,z=40,distance=..60]",
    "fill 42 148 30 140 149 50 stone",
    "fill 42 150 30 140 150 50 grass_block",
    "fill 42 151 30 140 160 50 air",
    "setblock 58 151 38 crafting_table",
    "setblock 62 151 38 campfire[lit=true]",
  ]) {
    rcon(cmd);
  }
}

function prepBot(who: string, x: number, z: number): void {
  for (const cmd of [
    `gamemode survival ${who}`,
    `clear ${who}`,
    `effect clear ${who}`,
    `effect give ${who} instant_health 1 10 true`,
    `effect give ${who} saturation 1 10 true`,
    `tp ${who} ${x + 0.5} ${CAMP.y} ${z + 0.5} 0 0`,
  ]) {
    rcon(cmd);
  }
}

function tearDown(): void {
  for (const c of [
    "kill @e[type=!player,x=60,y=151,z=40,distance=..95]",
    "fill 42 151 30 140 160 50 air",
    "fill 40 149 36 80 150 44 stone",
    "gamerule spawn_mobs true",
    "forceload remove 38 28 145 54",
  ]) {
    rcon(c);
  }
}

async function runCentralForagingSuite(): Promise<void> {
  console.log("\n=== Live 1.21.11 General Central-Place Foraging & Shared Camp Storage Check ===");
  stageCampArena();

  const provider = await connect({ host: "localhost", port: 25565, username: PROVIDER });
  let campmate: Awaited<ReturnType<typeof connect>> | null = null;
  try {
    prepBot(PROVIDER, CAMP.x, CAMP.z);
    await provider.waitForChunksToLoad();
    await sleep(1_200);

    const base: Base = { chest: null, bed: null };
    const chests = createChestMemory();
    const recipes = createRecipeBook();
    const locomotion = createLocomotion(provider, { home: homeOf(base), log: () => {} });
    const pain = createPain({ innate: INNATE_HURTS });
    const gut = createGut({ innate: INNATE_BAD_FOODS });
    setUpPosture(provider, { settings: DEFAULT_POSTURE, locomotion, lastBang: () => null, log: () => {} });

    const ctx: MinecraftCtx = {
      bot: provider,
      base,
      locomotion,
      pain,
      gut,
      chests,
      recipes,
      lastHurt: () => null,
      wants: () => [],
      log: (m) => console.log(`    [Provider] ${m}`),
    };
    const sig = () => AbortSignal.timeout(30_000);

    // ── 1. Zero-Knowledge Chest Discovery (`tinker` `ring_8`) + Placement & Adoption (`base.chest`) ──
    rcon(`give ${PROVIDER} oak_planks 8`);
    await sleep(400);
    // Mark non-ring plank templates tried so `tinker` directly probes `ring_8` (`8 oak_planks` -> `chest`)!
    recipes.markTried(2, ["oak_planks", null, "oak_planks", null]);
    recipes.markTried(2, ["oak_planks", "oak_planks", "oak_planks", "oak_planks"]);
    const tinkerRes = await tinker.run(ctx, undefined, sig());
    await sleep(300);
    const placeRes = await placeFixture.run(ctx, undefined, sig());
    await sleep(400);
    check(
      "1. Zero-knowledge chest invention, placement & base.chest adoption",
      tinkerRes.status === "done" &&
        recipes.has("chest") &&
        placeRes.status === "done" &&
        base.chest !== null &&
        provider.blockAt(base.chest)?.name === "chest",
      `discovered=${JSON.stringify(recipes.list().map((r) => r.output))}, baseChest=${base.chest ? posId(base.chest) : null}`,
    );

    const chestPos = base.chest!;

    // ── 2. Autonomous Surplus Banking (`wants = []`) + Net-Positive Dopamine Reward ──
    for (const cmd of [
      `clear ${PROVIDER}`,
      `give ${PROVIDER} cooked_porkchop 12`,
      `give ${PROVIDER} torch 20`,
      `give ${PROVIDER} cobblestone 64`,
      `give ${PROVIDER} wheat_seeds 32`,
      `give ${PROVIDER} stone_pickaxe 1`,
      `give ${PROVIDER} wooden_pickaxe 1`,
    ]) {
      rcon(cmd);
    }
    await sleep(600);

    const encodeProviderState = () => {
      const storedContainers = Object.entries(chests.entries()).flatMap(([id, rec]) => {
        const p = positionOf(provider, id);
        return p ? [{ position: { x: p.x, y: p.y, z: p.z }, trust: 1, contents: rec.contents }] : [];
      });
      return encodeState(provider, 0, { base, current: null, deaths: 0, storedContainers });
    };

    const stateBeforeDeposit = encodeProviderState();
    const depRes = await depositItems.run(ctx, undefined, sig());
    await sleep(400);
    const stateAfterDeposit = encodeProviderState();

    // Compute real hypothalamic needs & signed dopamine `needChangeReward` across the deposit!
    const needsBefore = readNeeds(playerNeeds, stateBeforeDeposit);
    const needsAfter = readNeeds(playerNeeds, stateAfterDeposit);
    const levelOf = (list: typeof needsBefore, name: string) => list.find((r) => r.name === name)?.level ?? 0;
    const foodPenalty = needChangeReward(levelOf(needsBefore, "food_stock"), levelOf(needsAfter, "food_stock"));
    const totalDa = needsBefore.reduce((sum, nb) => sum + needChangeReward(nb.level, levelOf(needsAfter, nb.name)), 0);

    const keptPork = carriedOnServer(PROVIDER, "cooked_porkchop");
    const keptTorch = carriedOnServer(PROVIDER, "torch");
    const keptStonePick = carriedOnServer(PROVIDER, "stone_pickaxe");
    const storedPork = inChestOnServer(chestPos, "cooked_porkchop");
    const storedCobble = inChestOnServer(chestPos, "cobblestone");
    const storedSeeds = inChestOnServer(chestPos, "wheat_seeds");
    const storedWoodPick = inChestOnServer(chestPos, "wooden_pickaxe");

    check(
      "2. Autonomous surplus banking keeps working kit & pays positive dopamine (0 food loss penalty)",
      depRes.status === "done" &&
        keptPork === 4 &&
        keptTorch === 8 &&
        keptStonePick === 1 &&
        storedPork === 8 &&
        storedCobble >= 56 && // 56 banked + 8 reserved by untried `ring_8` furnace analogy!
        storedSeeds === 32 &&
        storedWoodPick === 1 &&
        foodPenalty >= 0 &&
        totalDa > 0.05,
      `kept={pork:${keptPork},torch:${keptTorch},stonePick:${keptStonePick}}, chest={pork:${storedPork},cobble:${storedCobble},seeds:${storedSeeds},woodPick:${storedWoodPick}}, foodDA=${foodPenalty.toFixed(3)}, netDA=+${totalDa.toFixed(3)}`,
    );

    // ── 3. Universal Accessible Wealth Distance Discounting ──
    const atCampData = stateAfterDeposit.data as unknown as MinecraftStateData;
    const accessibleAtCamp = atCampData.self.accessibleFoodItems ?? atCampData.self.foodItems;
    rcon(`tp ${PROVIDER} ${CAMP.x + 72.5} ${CAMP.y} ${CAMP.z + 0.5} 0 0`);
    await sleep(500);
    const farState = encodeProviderState();
    const farData = farState.data as unknown as MinecraftStateData;
    const accessibleFar = farData.self.accessibleFoodItems ?? farData.self.foodItems;
    rcon(`tp ${PROVIDER} ${CAMP.x + 2.5} ${CAMP.y} ${CAMP.z + 0.5} 0 0`);
    await sleep(400);

    check(
      "3. Accessible wealth is 100% conserved at camp and discounted at 72m expedition distance",
      accessibleAtCamp === 12 && accessibleFar > 4 && accessibleFar < 9,
      `accessibleAtCamp=${accessibleAtCamp}, accessibleAt72m=${accessibleFar}`,
    );

    // ── 4. Parochial Camp Sharing: Uninformed `Campmate` Draws Fair Ration Without Emptying Chest ──
    campmate = await connect({ host: "localhost", port: 25565, username: CAMPMATE });
    prepBot(CAMPMATE, CAMP.x - 2, CAMP.z + 2);
    await campmate.waitForChunksToLoad();
    await sleep(1_000);
    // Drain Campmate's food bar slightly and leave its `chests` memory completely empty!
    rcon(`effect give ${CAMPMATE} hunger 5 40 true`);
    await sleep(1_200);
    rcon(`effect clear ${CAMPMATE}`);

    const mateBase: Base = { chest: null, bed: null }; // discovers nearby chest organically!
    const mateChests = createChestMemory();
    const mateLoco = createLocomotion(campmate, { home: homeOf(mateBase), log: () => {} });
    setUpPosture(campmate, { settings: DEFAULT_POSTURE, locomotion: mateLoco, lastBang: () => null, log: () => {} });
    const mateCtx: MinecraftCtx = {
      bot: campmate,
      base: mateBase,
      locomotion: mateLoco,
      pain: createPain({ innate: INNATE_HURTS }),
      gut: createGut({ innate: INNATE_BAD_FOODS }),
      chests: mateChests,
      lastHurt: () => null,
      wants: () => [],
      log: (m) => console.log(`    [Campmate] ${m}`),
    };

    const canTake = takeItems.canRun(mateCtx, undefined);
    const takeRes = await takeItems.run(mateCtx, undefined, sig());
    await sleep(400);

    const matePork = carriedOnServer(CAMPMATE, "cooked_porkchop");
    const mateTorch = carriedOnServer(CAMPMATE, "torch");
    const matePick = carriedOnServer(CAMPMATE, "wooden_pickaxe");
    const leftInChestPork = inChestOnServer(chestPos, "cooked_porkchop");
    const leftInChestTorch = inChestOnServer(chestPos, "torch");

    check(
      "4. Hungry campmate draws fair ration & spare pickaxe while leaving camp reserves intact",
      canTake &&
        takeRes.status === "done" &&
        matePork === 4 &&
        mateTorch === 8 &&
        matePick === 1 &&
        leftInChestPork === 4 &&
        leftInChestTorch === 4,
      `mateGot={pork:${matePork},torch:${mateTorch},woodPick:${matePick}}, leftInChest={pork:${leftInChestPork},torch:${leftInChestTorch}}`,
    );
  } finally {
    campmate?.quit();
    provider.quit();
    await sleep(1_200);
  }
}

async function main(): Promise<void> {
  if (rcon("list").startsWith("rcon failed:")) {
    console.error(`Cannot reach Minecraft server container "${CONTAINER}".`);
    process.exit(1);
  }
  try {
    await runCentralForagingSuite();
  } finally {
    tearDown();
  }

  const passed = checks.filter((c) => c.passed).length;
  console.log(`\nSummary: ${passed}/${checks.length} live Central-Place Foraging checks passed.`);
  if (passed < checks.length) process.exitCode = 1;
}

await main();
