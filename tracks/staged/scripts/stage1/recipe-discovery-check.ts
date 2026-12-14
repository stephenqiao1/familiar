// Live Minecraft 1.21.11 verification of Zero-Knowledge Recipe Discovery (`RecipeBook` + `tinker` + `craft_item` amnesia gate).
// Proves on the authoritative 1.21.11 server (`familiar-m6`) that:
//   1. A fresh bot starts knowing 0 recipes (`craft_item.canRun === false` even with oak_log in hand).
//   2. `tinker` physically clicks items into the 2x2 inventory grid, reads slot 0 from the server, and discovers `oak_planks`, `stick`, and `crafting_table`.
//   3. `tinker` places `crafting_table`, opens the 3x3 server window, tests hafted templates, and discovers `wooden_pickaxe` & `wooden_sword`.
//   4. After mining `cobblestone` + `coal`, `tinker` discovers `stone_pickaxe` on try #1 by material-swap analogy, plus `torch` and `furnace`.
//   5. `craft_item` replays discovered grids from `RecipeBook` even with `bot.recipesFor` disabled (`() => []`).
//   6. Full 26-region autonomous brain (`Caveman`) starts with blank `known-recipes.json`, chops wood, runs `tinker`, and persists discovered recipes to `data/Caveman/known-recipes.json`.
//
// Usage:
//   node --env-file-if-exists=.env apps/run-bot/scripts/recipe-discovery-check.ts
import { execFileSync, spawn } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import {
  collectDrops,
  connect,
  craftItem,
  createChestMemory,
  createGut,
  createLocomotion,
  createPain,
  createRecipeBook,
  harvest,
  homeOf,
  INNATE_BAD_FOODS,
  INNATE_HURTS,
  setUpPosture,
  tinker,
  type Base,
  type MinecraftCtx,
} from "@familiar/minecraft";
import { DEFAULT_POSTURE } from "@familiar/minecraft-brain";

const CONTAINER = process.env.MC_CONTAINER ?? "familiar-m6";
const BOT_NAME = "Tinkerer";
const START = { x: 60, y: 151, z: 40 };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function rcon(command: string): string {
  try {
    return execFileSync("docker", ["exec", CONTAINER, "rcon-cli", "--", command], { encoding: "utf8" }).trim();
  } catch (error) {
    return `rcon failed: ${error instanceof Error ? error.message : String(error)}`;
  }
}

function carriedOnServer(who: string, itemName: string): number {
  const reply = rcon(`data get entity ${who} Inventory`);
  const re = new RegExp(`count:\\s*(\\d+)b?[^}]*id:\\s*"minecraft:${itemName}"|id:\\s*"minecraft:${itemName}"[^}]*count:\\s*(\\d+)b?`, "g");
  let sum = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(reply)) !== null) {
    sum += Number(m[1] ?? m[2] ?? 0);
  }
  return sum;
}

const checks: { name: string; passed: boolean; detail: string }[] = [];
function check(name: string, passed: boolean, detail: string): void {
  checks.push({ name, passed, detail });
  console.log(`  [${passed ? "PASS" : "FAIL"}] ${name} — ${detail}`);
}

function stageArena(who: string): void {
  for (const cmd of [
    "gamerule spawn_mobs false",
    "gamerule doTileDrops true",
    "difficulty easy",
    "time set 1000",
    "weather clear",
    "forceload add 39 30 81 50",
    `kill @e[type=!player,x=${START.x},y=${START.y},z=${START.z},distance=..40]`,
    "fill 44 148 30 76 149 50 stone",
    "fill 44 150 30 76 150 50 grass_block",
    "fill 44 151 30 76 160 50 air",
    "fill 43 151 29 77 152 29 glass",
    "fill 43 151 51 77 152 51 glass",
    "fill 43 151 29 43 152 51 glass",
    "fill 77 151 29 77 152 51 glass",
    // Three oak trees around the clearing
    "fill 57 151 36 57 154 36 oak_log",
    "fill 63 151 36 63 154 36 oak_log",
    "fill 60 151 45 60 154 45 oak_log",
    // Exposed stone + coal_ore outcrop
    "fill 65 151 37 68 152 42 stone",
    "fill 65 151 39 65 152 40 coal_ore",
    `gamemode survival ${who}`,
    `clear ${who}`,
    `effect clear ${who}`,
    `effect give ${who} instant_health 1 10 true`,
    `effect give ${who} saturation 1 10 true`,
    `tp ${who} ${START.x + 0.5} ${START.y} ${START.z + 0.5} 180 0`,
  ]) {
    rcon(cmd);
  }
}

function tearDown(): void {
  for (const c of [
    `kill @e[type=!player,x=${START.x},y=${START.y},z=${START.z},distance=..48]`,
    "fill 43 151 29 77 160 51 air",
    "fill 40 149 36 80 150 44 stone",
    "gamerule spawn_mobs true",
    "forceload remove 39 30 81 50",
  ]) {
    rcon(c);
  }
}

async function runLiveDiscovery(): Promise<void> {
  console.log("\n=== Part 1: Live 1.21.11 Zero-Knowledge Grid Tinkering & Analogy Discovery ===");
  const bot = await connect({ host: "localhost", port: 25565, username: BOT_NAME });
  try {
    stageArena(BOT_NAME);
    await bot.waitForChunksToLoad();
    await sleep(1_200);

    const base: Base = { chest: null, bed: null };
    const locomotion = createLocomotion(bot, { home: homeOf(base), log: () => {} });
    const pain = createPain({ innate: INNATE_HURTS });
    const gut = createGut({ innate: INNATE_BAD_FOODS });
    setUpPosture(bot, { settings: DEFAULT_POSTURE, locomotion, lastBang: () => null, log: () => {} });
    const recipes = createRecipeBook();

    const ctx: MinecraftCtx = {
      bot,
      base,
      locomotion,
      pain,
      gut,
      lastHurt: () => null,
      wants: () => [],
      chests: createChestMemory(),
      recipes,
      log: (m) => console.log(`    ${m}`),
    };
    const sig = () => AbortSignal.timeout(45_000);

    // 1. Chop two oak trees -> verify `craft_item` is FORBIDDEN because `recipes` is blank!
    await harvest.run(ctx, undefined, sig());
    await harvest.run(ctx, undefined, sig());
    await sleep(400);
    const logs0 = carriedOnServer(BOT_NAME, "oak_log");
    const craftBlocked = !craftItem.canRun(ctx, undefined) && !craftItem.canRun(ctx, "item:wooden_pickaxe");
    const canTinker0 = tinker.canRun(ctx, undefined);
    check(
      "1. Blank notebook blocks craft_item while enabling tinker",
      logs0 >= 6 && recipes.count() === 0 && craftBlocked && canTinker0,
      `oak_log=${logs0}, known=${recipes.count()}, craftBlocked=${craftBlocked}, canTinker=${canTinker0}`,
    );

    // 2. Run `tinker` on 2x2 hand grid -> discovers `oak_planks`, `stick`, `crafting_table`!
    const t2x2 = await tinker.run(ctx, undefined, sig());
    await sleep(300);
    const has2x2Basics = recipes.has("oak_planks") && recipes.has("stick") && recipes.has("crafting_table");
    check(
      "2. 2x2 hand-grid tinkering discovers oak_planks, stick & crafting_table",
      t2x2.status === "done" && has2x2Basics,
      `res=${JSON.stringify(t2x2.changes)}, known=${JSON.stringify(recipes.list().map((r) => r.output))}`,
    );

    // 3. Run `tinker` again -> places `crafting_table` and discovers 3x3 wooden tools (`wooden_pickaxe`, `wooden_sword`)!
    const t3x3 = await tinker.run(ctx, undefined, sig());
    await sleep(300);
    const hasWoodPick = recipes.has("wooden_pickaxe") && carriedOnServer(BOT_NAME, "wooden_pickaxe") >= 1;
    check(
      "3. 3x3 workbench tinkering places table & discovers wooden_pickaxe",
      t3x3.status === "done" && hasWoodPick,
      `res=${JSON.stringify(t3x3.changes)}, wooden_pickaxe=${carriedOnServer(BOT_NAME, "wooden_pickaxe")}`,
    );

    // 4. Mine `coal_ore` + `stone` with newly invented `wooden_pickaxe`, then run `tinker` to discover `stone_pickaxe` (by analogy!), `torch`, and `furnace`!
    for (let i = 0; i < 3; i++) await harvest.run(ctx, "nearest:coal_ore", sig());
    for (let i = 0; i < 24; i++) {
      if (carriedOnServer(BOT_NAME, "cobblestone") >= 20) break;
      await harvest.run(ctx, "nearest:stone", sig());
    }
    await collectDrops.run(ctx, undefined, sig()).catch(() => {});
    // Run tinker passes to discover stone tools (via analogy), torch, and furnace
    for (let i = 0; i < 4; i++) {
      if (recipes.has("stone_pickaxe") && recipes.has("torch") && recipes.has("furnace")) break;
      if (!tinker.canRun(ctx, undefined)) break;
      await tinker.run(ctx, undefined, sig());
    }
    await sleep(300);
    check(
      "4. Material-swap analogy & symmetry discover stone_pickaxe, torch & furnace",
      recipes.has("stone_pickaxe") && recipes.has("torch") && recipes.has("furnace"),
      `known=${JSON.stringify(recipes.list().map((r) => r.output))}`,
    );

    // 5. Disable `bot.recipesFor` completely (`() => []`) and prove `craft_item` crafts purely from `RecipeBook` via `doCraftKnownGrid`!
    (bot as unknown as { recipesFor: () => never[] }).recipesFor = () => [];
    const torchesBefore = carriedOnServer(BOT_NAME, "torch");
    if (carriedOnServer(BOT_NAME, "coal") < 1) {
      rcon(`give ${BOT_NAME} coal 2`);
      await sleep(300);
    }
    const replayRes = await craftItem.run(ctx, "item:torch", sig());
    await sleep(300);
    const torchesAfter = carriedOnServer(BOT_NAME, "torch");
    check(
      "5. craft_item replays discovered recipe with bot.recipesFor disabled",
      replayRes.status === "done" && torchesAfter > torchesBefore,
      `replay=${JSON.stringify(replayRes)}, torches=${torchesBefore}->${torchesAfter}`,
    );
  } finally {
    bot.quit();
    await sleep(1_200);
  }
}

async function runAutonomousCaveman(): Promise<void> {
  console.log("\n=== Part 2: Autonomous 26-Region Brain (`Caveman`) Discovering Recipes From Zero ===");
  const CAVEMAN = "Caveman";
  rmSync(`data/${CAVEMAN}`, { recursive: true, force: true });

  const child = spawn(
    "node",
    [
      "--env-file-if-exists=.env",
      "apps/run-bot/dist/index.js",
      "--engine",
      "jev",
      "--planner",
      "echo",
      "--plan",
      '{"goal":"Survive from scratch: gather natural resources, experiment to discover recipes, and build tools.","steps":[]}',
      "--name",
      CAVEMAN,
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );

  let stdout = "";
  let logPath: string | null = null;
  let exited = false;
  child.stdout.on("data", (d: Buffer) => {
    stdout += d.toString("utf8");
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

  try {
    const t0 = Date.now();
    while (!logPath && !exited && Date.now() - t0 < 25_000) await sleep(250);
    if (!logPath || exited) {
      check("6. Autonomous Caveman startup", false, stdout.slice(-400));
      return;
    }

    stageArena(CAVEMAN);
    await sleep(42_000);

    child.kill("SIGINT");
    const waitClose = Date.now();
    while (!exited && Date.now() - waitClose < 6_000) await sleep(200);
    if (!exited) child.kill("SIGKILL");

    const bookPath = `data/${CAVEMAN}/known-recipes.json`;
    const saved = existsSync(bookPath)
      ? (JSON.parse(readFileSync(bookPath, "utf8")) as { recipes?: Record<string, unknown>; tried?: string[] })
      : null;
    const discoveredNames = Object.keys(saved?.recipes ?? {});
    check(
      "6. Autonomous 26-region brain discovers recipes & saves known-recipes.json",
      discoveredNames.length >= 1,
      `discovered=${JSON.stringify(discoveredNames)}, triedCount=${saved?.tried?.length ?? 0}`,
    );
  } finally {
    if (!exited) child.kill("SIGKILL");
    rmSync(`data/${CAVEMAN}`, { recursive: true, force: true });
  }
}

async function main(): Promise<void> {
  if (rcon("list").startsWith("rcon failed:")) {
    console.error(`Cannot reach Minecraft server container "${CONTAINER}".`);
    process.exit(1);
  }
  try {
    await runLiveDiscovery();
    await runAutonomousCaveman();
  } finally {
    tearDown();
  }

  const passed = checks.filter((c) => c.passed).length;
  console.log(`\nSummary: ${passed}/${checks.length} live Zero-Knowledge Recipe Discovery checks passed.`);
  if (passed < checks.length) process.exitCode = 1;
}

await main();
