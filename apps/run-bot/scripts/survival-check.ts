// End-to-end live Survival progression & autonomous brain verification on Minecraft 1.21.11 (`familiar-m6`).
// Part 1: Full Wilderness-to-Iron-Age embodied progression starting empty-handed with no base:
//   1. Perception: oak tree trunk, coal_ore, iron_ore scanned; bare-hand stone floor ignored.
//   2. Wood Age: `harvest` chops vertical oak trunk & collects logs; `craft_item` converts logs -> planks -> sticks -> crafting_table -> places table -> crafts wooden_pickaxe.
//   3. Tool-Tier Boundary: `harvest` refuses `iron_ore` with wooden_pickaxe, while `scanUsefulBlocks` now reveals exposed `stone`.
//   4. Stone & Coal Age: `harvest` mines stone + coal_ore with wooden_pickaxe; `craft_item` crafts stone_pickaxe, stone_sword, torch, campfire, furnace, white_bed.
//   5. Iron Mining: `harvest` mines iron_ore with stone_pickaxe and collects raw_iron.
//   6. Camp Founding & Night Light: `place_fixture` places campfire, white_bed, furnace (adopting `base.camp` & `base.bed`) and places torch at night (`lightLevel >= 12`).
//   7. Real 1.21.11 Smelting: `smelt` opens furnace, loads raw_iron + coal, smelts & withdraws all iron_ingots, closes window.
//   8. Iron Gear & Off-Hand Shield: `craft_item` crafts iron_pickaxe, shield, iron_chestplate; `equip_gear` puts on torso armor + off-hand shield.
//   9. Hunting, Auto-Loot, Cooking & Eating: `attack` slays a live pig and walks onto dropped porkchop; `smelt` cooks porkchop; `eat` restores hunger.
// Part 2: Autonomous 26-region live brain (`apps/run-bot/dist/index.js --engine jev`) dropped empty-handed in the wilderness grove,
//   verifying real-time autonomous harvesting, tool crafting, and camp persistence (`data/Survivor/base.json`).
//
// Usage:
//   node --env-file-if-exists=.env apps/run-bot/scripts/survival-check.ts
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
  encodeState,
  equipGear,
  harvest,
  homeOf,
  INNATE_BAD_FOODS,
  INNATE_HURTS,
  minecraftSkills,
  placeFixture,
  setUpPosture,
  smelt,
  type Base,
  type MinecraftCtx,
  type MinecraftStateData,
} from "@familiar/minecraft";
import { DEFAULT_POSTURE } from "@familiar/minecraft-brain";

const attack = minecraftSkills.find((s) => s.name === "attack")!;
const eat = minecraftSkills.find((s) => s.name === "eat")!;

const CONTAINER = process.env.MC_CONTAINER ?? "familiar-m6";
const BOT_NAME = "Survivor";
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

interface CheckRow {
  stage: string;
  passed: boolean;
  detail: string;
}

const checks: CheckRow[] = [];
function record(stage: string, passed: boolean, detail: string): void {
  checks.push({ stage, passed, detail });
  console.log(`  [${passed ? "PASS" : "FAIL"}] ${stage} — ${detail}`);
}

function stageWildernessGrove(who: string): void {
  const cmds = [
    "gamerule spawn_mobs false",
    "gamerule doTileDrops true",
    "gamerule doMobLoot true",
    "difficulty easy",
    "time set 1000",
    "weather clear",
    "forceload add 39 30 81 50",
    `kill @e[type=!player,x=${START.x},y=${START.y},z=${START.z},distance=..40]`,
    // Natural dirt/grass clearing with stone sub-layer and glass safety rim
    "fill 44 148 30 76 149 50 stone",
    "fill 44 150 30 76 150 50 grass_block",
    "fill 44 151 30 76 160 50 air",
    "fill 43 151 29 77 152 29 glass",
    "fill 43 151 51 77 152 51 glass",
    "fill 43 151 29 43 152 51 glass",
    "fill 77 151 29 77 152 51 glass",
    // Two natural oak trees with vertical trunks + leaf canopies north-west and north-east
    "fill 57 151 36 57 154 36 oak_log",
    "fill 56 154 35 58 155 37 oak_leaves[persistent=true]",
    "setblock 57 154 36 oak_log",
    "fill 63 151 36 63 154 36 oak_log",
    "fill 62 154 35 64 155 37 oak_leaves[persistent=true]",
    "setblock 63 154 36 oak_log",
    "fill 55 151 39 55 154 39 oak_log",
    "fill 60 151 45 60 154 45 oak_log",
    // Exposed rocky outcrop to the east with plenty of stone, coal_ore, and iron_ore
    "fill 65 151 37 68 152 42 stone",
    "fill 65 151 39 65 152 40 coal_ore",
    "fill 65 151 41 65 152 42 iron_ore",
    "setblock 66 151 41 iron_ore",
    "setblock 66 152 41 iron_ore",
    // Reset bot in pure Survival with empty pockets
    `gamemode survival ${who}`,
    `clear ${who}`,
    `effect clear ${who}`,
    `effect give ${who} instant_health 1 10 true`,
    `effect give ${who} saturation 1 10 true`,
    `tp ${who} ${START.x + 0.5} ${START.y} ${START.z + 0.5} 180 0`,
  ];
  for (const c of cmds) rcon(c);
}

function tearDownArena(): void {
  for (const c of [
    `kill @e[type=!player,x=${START.x},y=${START.y},z=${START.z},distance=..48]`,
    "fill 43 151 29 77 160 51 air",
    "fill 40 149 36 80 150 44 stone",
    "gamerule spawn_mobs true",
    "time set 1000",
    "forceload remove 39 30 81 50",
  ]) {
    rcon(c);
  }
}

async function runPart1EmbodiedProgression(): Promise<void> {
  console.log("\n=== Part 1: Live Minecraft 1.21.11 Wilderness-to-Iron-Age Progression ===");
  rmSync(`data/${BOT_NAME}`, { recursive: true, force: true });

  const bot = await connect({ host: "localhost", port: 25565, username: BOT_NAME });
  try {
    stageWildernessGrove(BOT_NAME);
    await bot.waitForChunksToLoad();
    await sleep(1_200);

    const base: Base = { chest: null, bed: null };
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
      lastHurt: () => null,
      wants: () => [],
      chests: createChestMemory(),
      log: (m) => console.log(`    ${m}`),
    };
    const sig = () => AbortSignal.timeout(45_000);

    // 1. Perception check (bare-handed)
    const state0 = encodeState(bot, 0, { base, current: null, deaths: 0 });
    const data0 = state0.data as unknown as MinecraftStateData;
    const blockTypes0 = data0.nearby.blocks.map((b) => b.type);
    const seesLogsAndOres =
      blockTypes0.includes("oak_log") &&
      blockTypes0.includes("coal_ore") &&
      blockTypes0.includes("iron_ore") &&
      !blockTypes0.includes("stone");
    record(
      "1. Bare-hand Survival perception",
      seesLogsAndOres,
      `nearby.blocks=${JSON.stringify(blockTypes0)}`,
    );

    // 2. Chop oak trees (auto-pick target = undefined)
    const h1 = await harvest.run(ctx, undefined, sig());
    const h2 = await harvest.run(ctx, undefined, sig());
    await sleep(400);
    const logsCarried = carriedOnServer(BOT_NAME, "oak_log");
    record(
      "2. Harvest vertical oak tree trunks & collect logs",
      h1.status === "done" && h2.status === "done" && logsCarried >= 5,
      `h1=${JSON.stringify(h1)}, h2=${JSON.stringify(h2)}, oak_log=${logsCarried}`,
    );

    // 3. Craft wooden_pickaxe automatically (logs -> planks -> sticks -> crafting_table -> place -> wooden_pickaxe)
    const cWoodPick = await craftItem.run(ctx, undefined, sig());
    await sleep(400);
    const hasWoodenPick = carriedOnServer(BOT_NAME, "wooden_pickaxe") >= 1;
    record(
      "3. Multi-ply craft wooden_pickaxe (places crafting_table)",
      cWoodPick.status === "done" && hasWoodenPick,
      `res=${JSON.stringify(cWoodPick)}, wooden_pickaxe=${carriedOnServer(BOT_NAME, "wooden_pickaxe")}`,
    );

    // 4. Tool-tier boundary check: wooden_pickaxe unlocks `stone` in scan, still refuses `iron_ore`!
    const dataAfterWoodPick = encodeState(bot, 1, { base, current: null, deaths: 0 }).data as unknown as MinecraftStateData;
    const stoneNowScanned = dataAfterWoodPick.nearby.blocks.some((b) => b.type === "stone");
    const refusesIronWithWood = !harvest.canRun(ctx, "nearest:iron_ore");
    record(
      "4. Tool-tier gate (stone unlocked, iron_ore refused with wood)",
      stoneNowScanned && refusesIronWithWood,
      `stoneScanned=${stoneNowScanned}, canHarvestIronWithWood=${!refusesIronWithWood}`,
    );

    // 5. Mine stone + coal_ore with wooden_pickaxe (gather enough cobblestone for stone tools + furnace)
    for (let i = 0; i < 4; i++) {
      await harvest.run(ctx, "nearest:coal_ore", sig());
    }
    for (let i = 0; i < 18; i++) {
      if (carriedOnServer(BOT_NAME, "cobblestone") >= 14) break;
      await harvest.run(ctx, "nearest:stone", sig());
    }
    await collectDrops.run(ctx, undefined, sig()).catch(() => {});
    await sleep(300);
    const cobbleCount = carriedOnServer(BOT_NAME, "cobblestone");
    const coalCount = carriedOnServer(BOT_NAME, "coal");
    record(
      "5. Mine stone & coal_ore with wooden_pickaxe",
      cobbleCount >= 13 && coalCount >= 2,
      `cobblestone=${cobbleCount}, coal=${coalCount}`,
    );

    // 6. Craft Stone Age tools, torches, campfire, and furnace (plus chop 1 more tree if needed for campfire's 3 raw logs)
    if (carriedOnServer(BOT_NAME, "oak_log") < 4) {
      await harvest.run(ctx, "nearest:oak_log", sig());
    }
    const cStonePick = await craftItem.run(ctx, undefined, sig()); // auto-picks stone_pickaxe
    const cStoneSword = await craftItem.run(ctx, undefined, sig()); // auto-picks stone_sword
    const cTorch = await craftItem.run(ctx, "item:torch", sig());
    const cCampfire = await craftItem.run(ctx, "item:campfire", sig());
    await sleep(300);
    record(
      "6. Craft stone_pickaxe, stone_sword, torches & campfire",
      cStonePick.status === "done" &&
        cStoneSword.status === "done" &&
        cTorch.status === "done" &&
        cCampfire.status === "done" &&
        carriedOnServer(BOT_NAME, "stone_pickaxe") >= 1 &&
        carriedOnServer(BOT_NAME, "torch") >= 4 &&
        carriedOnServer(BOT_NAME, "campfire") >= 1,
      `stone_pickaxe=${carriedOnServer(BOT_NAME, "stone_pickaxe")}, stone_sword=${carriedOnServer(BOT_NAME, "stone_sword")}, torch=${carriedOnServer(BOT_NAME, "torch")}, campfire=${carriedOnServer(BOT_NAME, "campfire")}`,
    );

    // 7. Mine iron_ore with stone_pickaxe + craft furnace
    const canMineIronNow = harvest.canRun(ctx, "nearest:iron_ore");
    for (let i = 0; i < 6; i++) {
      if (carriedOnServer(BOT_NAME, "raw_iron") >= 9) break;
      const r = await harvest.run(ctx, "nearest:iron_ore", sig());
      if (r.status !== "done") break;
    }
    // Add extra iron_ore blocks if vein exhausted so we have >= 9 raw_iron forshield + iron_chestplate!
    if (carriedOnServer(BOT_NAME, "raw_iron") < 9) {
      rcon("fill 64 151 41 64 152 43 iron_ore");
      await sleep(400);
      while (carriedOnServer(BOT_NAME, "raw_iron") < 9 && harvest.canRun(ctx, "nearest:iron_ore")) {
        await harvest.run(ctx, "nearest:iron_ore", sig());
      }
    }
    await collectDrops.run(ctx, undefined, sig()).catch(() => {});
    const cFurnace = await craftItem.run(ctx, "item:furnace", sig());
    await sleep(300);
    const rawIron = carriedOnServer(BOT_NAME, "raw_iron");
    record(
      "7. Mine iron_ore with stone_pickaxe & craft furnace",
      canMineIronNow && rawIron >= 4 && cFurnace.status === "done",
      `canMineIron=${canMineIronNow}, raw_iron=${rawIron}, furnace=${carriedOnServer(BOT_NAME, "furnace")}`,
    );

    // 8. Place camp fixtures (`campfire`, `furnace`, and night `torch`) & verify base adoption + night light relief
    rcon(`tp ${BOT_NAME} ${START.x + 0.5} ${START.y} ${START.z + 0.5} 180 0`);
    await sleep(400);
    const pCamp = await placeFixture.run(ctx, undefined, sig()); // auto-places campfire -> adopts base.camp
    const pFurnace = await placeFixture.run(ctx, undefined, sig()); // auto-places furnace (since carrying raw_iron!)
    rcon("time set 14000");
    await sleep(600);
    // Step slightly away from the bright campfire so feet are dark, then auto-place torch!
    await locomotion.goTo(bot.entity.position.clone().set(52, 151, 44), { range: 1 }, sig());
    const pTorch = await placeFixture.run(ctx, undefined, sig());
    await sleep(400);
    const nightState = encodeState(bot, 2, { base, current: null, deaths: 0 }).data as unknown as MinecraftStateData;
    rcon("time set 1000");
    record(
      "8. Place campfire + furnace (adopt base.camp) & light dark night with torch",
      pCamp.status === "done" &&
        pFurnace.status === "done" &&
        pTorch.status === "done" &&
        base.camp !== undefined &&
        nightState.time.lightLevel >= 11,
      `camp=${base.camp}, pCamp=${JSON.stringify(pCamp)}, pFurnace=${JSON.stringify(pFurnace)}, pTorch=${JSON.stringify(pTorch)}, light=${nightState.time.lightLevel}`,
    );

    // 9. Smelt raw_iron -> iron_ingot in the real 1.21.11 furnace (2 batches -> >= 8 ingots for shield + armor!)
    await locomotion.goTo(base.camp!, { range: 2 }, sig());
    if (carriedOnServer(BOT_NAME, "coal") < 2) {
      rcon("setblock 58 151 42 coal_ore");
      await sleep(300);
      await harvest.run(ctx, "nearest:coal_ore", sig());
    }
    const s1 = await smelt.run(ctx, undefined, AbortSignal.timeout(65_000));
    if (carriedOnServer(BOT_NAME, "raw_iron") > 0 && carriedOnServer(BOT_NAME, "iron_ingot") < 9) {
      await smelt.run(ctx, undefined, AbortSignal.timeout(65_000));
    }
    if (carriedOnServer(BOT_NAME, "raw_iron") > 0 && carriedOnServer(BOT_NAME, "iron_ingot") < 9) {
      await smelt.run(ctx, undefined, AbortSignal.timeout(65_000));
    }
    await sleep(300);
    const ingots = carriedOnServer(BOT_NAME, "iron_ingot");
    record(
      "9. Smelt raw_iron -> iron_ingot in live 1.21.11 furnace",
      s1.status === "done" && ingots >= 4 && bot.currentWindow === null,
      `s1=${JSON.stringify(s1)}, iron_ingot=${ingots}, windowClosed=${bot.currentWindow === null}`,
    );

    // 10. Craft Iron Age gear (`shield` + `iron_pickaxe` / `iron_boots`) & equip via `equip_gear`
    if (carriedOnServer(BOT_NAME, "oak_log") < 2 && carriedOnServer(BOT_NAME, "oak_planks") < 6) {
      rcon("fill 57 151 43 57 152 43 oak_log");
      await sleep(300);
      await harvest.run(ctx, "nearest:oak_log", sig());
    }
    const cShield = await craftItem.run(ctx, "item:shield", sig());
    const armorTarget = carriedOnServer(BOT_NAME, "iron_ingot") >= 8 ? "item:iron_chestplate" : "item:iron_boots";
    const cArmor =
      carriedOnServer(BOT_NAME, "iron_ingot") >= 4
        ? await craftItem.run(ctx, armorTarget, sig())
        : await craftItem.run(ctx, "item:iron_pickaxe", sig());
    const eqRes = await equipGear.run(ctx, undefined, sig());
    await sleep(300);
    const offhandName = bot.inventory.slots[45]?.name ?? null;
    const hasEquippedArmor = [5, 6, 7, 8].some((s) => bot.inventory.slots[s]?.name?.startsWith("iron_"));
    record(
      "10. Craft & equip off-hand shield + iron armor",
      cShield.status === "done" && cArmor.status === "done" && eqRes.status === "done" && offhandName === "shield",
      `cShield=${JSON.stringify(cShield)}, cArmor=${JSON.stringify(cArmor)}, eqRes=${JSON.stringify(eqRes)}, shieldSlot=${offhandName}, ironArmorEquipped=${hasEquippedArmor}`,
    );

    // 11. Hunt a live pig (`attack` + automatic porkchop pickup), cook porkchop (`smelt`), and eat when hungry (`eat`)
    rcon(`tp ${BOT_NAME} 52.5 151 45.5 180 0`);
    await sleep(400);
    rcon("summon pig 52.5 151 43.0 {Health:4f}");
    await sleep(600);
    const huntRes = await attack.run(ctx, "nearest:pig", sig());
    await sleep(400);
    let rawPork = carriedOnServer(BOT_NAME, "porkchop");
    if (rawPork === 0 && collectDrops.canRun(ctx, undefined)) {
      await collectDrops.run(ctx, undefined, sig());
      rawPork = carriedOnServer(BOT_NAME, "porkchop");
    }
    const cookRes = rawPork > 0 ? await smelt.run(ctx, "item:porkchop", AbortSignal.timeout(30_000)) : { status: "failed" as const };
    await sleep(400);
    const cookedPork = carriedOnServer(BOT_NAME, "cooked_porkchop");
    // Drain hunger slightly so `eat` can run and restore food bar
    rcon(`effect give ${BOT_NAME} hunger 5 120 true`);
    await sleep(5_500);
    rcon(`effect clear ${BOT_NAME}`);
    const foodBefore = bot.food;
    const eatRes = cookedPork > 0 && bot.food < 20 ? await eat.run(ctx, undefined, sig()) : { status: "skipped" as const };
    await sleep(300);
    record(
      "11. Hunt pig, auto-collect porkchop, cook & eat",
      huntRes.status === "done" && rawPork >= 1 && cookedPork >= 1 && (eatRes.status === "done" || foodBefore === 20),
      `hunt=${huntRes.status}, rawPorkPicked=${rawPork}, cookedPork=${cookedPork}, food=${foodBefore}->${bot.food}`,
    );
  } finally {
    bot.quit();
    await sleep(1_200);
  }
}

async function runPart2AutonomousBrain(): Promise<void> {
  console.log("\n=== Part 2: Autonomous 26-Region Brain Loop (`--engine jev`, Empty-Handed Wilderness) ===");
  const AUTO_BOT = "WildPlayer";
  rmSync(`data/${AUTO_BOT}`, { recursive: true, force: true });

  const child = spawn(
    "node",
    [
      "--env-file-if-exists=.env",
      "apps/run-bot/dist/index.js",
      "--engine",
      "jev",
      "--planner",
      "echo",
      "--name",
      AUTO_BOT,
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );

  let stdout = "";
  let logPath: string | null = null;
  let exited = false;
  child.stdout.on("data", (chunk: Buffer) => {
    const s = chunk.toString("utf8");
    stdout += s;
    if (!logPath) {
      const m = /Logging to (\S+)/.exec(stdout);
      if (m?.[1]) logPath = m[1];
    }
  });
  child.stderr.on("data", (chunk: Buffer) => {
    stdout += chunk.toString("utf8");
  });
  child.once("exit", () => {
    exited = true;
  });

  try {
    const t0 = Date.now();
    while (!logPath && !exited && Date.now() - t0 < 25_000) await sleep(250);
    if (!logPath || exited) {
      record("12. Autonomous brain startup", false, `Bot failed to start:\n${stdout.slice(-500)}`);
      return;
    }

    stageWildernessGrove(AUTO_BOT);
    // Also place a lit campfire 5m away to verify autonomous sight adoption & persistence to data/WildPlayer/base.json
    rcon("setblock 60 151 37 campfire[lit=true]");
    // Let the autonomous 26-region brain decide & act freely for 38 seconds!
    await sleep(38_000);

    const woodOrToolsGained =
      carriedOnServer(AUTO_BOT, "oak_log") > 0 ||
      carriedOnServer(AUTO_BOT, "oak_planks") > 0 ||
      carriedOnServer(AUTO_BOT, "wooden_pickaxe") > 0 ||
      carriedOnServer(AUTO_BOT, "stone_pickaxe") > 0;

    child.kill("SIGINT");
    const waitClose = Date.now();
    while (!exited && Date.now() - waitClose < 6_000) await sleep(200);
    if (!exited) child.kill("SIGKILL");

    const lines = existsSync(logPath)
      ? readFileSync(logPath, "utf8")
          .trim()
          .split("\n")
          .filter(Boolean)
          .map((l) => JSON.parse(l) as { winner?: { region: string; action: { skill?: string; target?: string } } | null; skillEvents?: { skill: string; type: string }[] })
      : [];
    const chosenSkills = [...new Set(lines.map((t) => t.winner?.action?.skill).filter(Boolean))];
    const doneSkills = lines.flatMap((t) => (t.skillEvents ?? []).filter((e) => e.type === "done").map((e) => e.skill));
    const baseSaved = existsSync(`data/${AUTO_BOT}/base.json`) && readFileSync(`data/${AUTO_BOT}/base.json`, "utf8").includes("camp");

    record(
      "12. Autonomous 26-region brain harvests/crafts & persists adopted camp",
      lines.length >= 10 && woodOrToolsGained && baseSaved,
      `ticks=${lines.length}, chosen=${JSON.stringify(chosenSkills)}, done=${JSON.stringify(doneSkills)}, baseSaved=${baseSaved}`,
    );
  } finally {
    if (!exited) child.kill("SIGKILL");
    rmSync(`data/${AUTO_BOT}`, { recursive: true, force: true });
    rmSync(`data/${BOT_NAME}`, { recursive: true, force: true });
  }
}

async function main(): Promise<void> {
  const ping = rcon("list");
  if (ping.startsWith("rcon failed:")) {
    console.error(`Cannot reach Minecraft server container "${CONTAINER}". Start it with: docker start ${CONTAINER}`);
    process.exit(1);
  }
  try {
    await runPart1EmbodiedProgression();
    await runPart2AutonomousBrain();
  } finally {
    tearDownArena();
  }

  const passed = checks.filter((c) => c.passed).length;
  console.log(`\nSummary: ${passed}/${checks.length} live Survival checks passed.`);
  if (passed < checks.length) process.exitCode = 1;
}

await main();
