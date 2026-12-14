// Live Minecraft 1.21.11 verification of Paleolithic Animal Tracking & Foraging (`forage` + `attack` pursuit + `senses` + Hippocampal `map.json`).
// Proves on the authoritative 1.21.11 server (`familiar-m6`) that:
//   1. Acoustic Tracking: `Forager` hears an unseen cow behind dense oak foliage (`soundCategory: "neutral"`), stalks along the 15° ear bearing (`cue: "acoustic_stalk"`), and spots the hidden cow in line-of-sight.
//   2. Object Permanence & Heading Pursuit: a startled pig sprints behind a stone ridge (`seen -> false`), and `attack` pursues its last seen spot + heading vector around the ridge (without wallhack) to finish the hunt.
//   3. Opportunistic Vanilla Spoor: `Forager` spots a chicken `egg` dropped in the grass (`cue: "spoor"`), walks over to collect it, sweeps its gaze, and locates the hidden chicken behind the hedge.
//   4. Hippocampal Hunting Grounds: after seeing a herd in an east meadow (`map.json`), `Forager` walks 24m away behind an opaque wall and `forage` (`cue: "remembered_patch"`) routes back to the remembered hunting ground!
//
// Usage:
//   node --env-file-if-exists=.env apps/run-bot/scripts/foraging-check.ts
import { execFileSync } from "node:child_process";
import { createMap } from "@familiar/memory";
import {
  connect,
  createChestMemory,
  createGut,
  createLocomotion,
  createPain,
  encodeState,
  forage,
  homeOf,
  INNATE_BAD_FOODS,
  INNATE_HURTS,
  minecraftSkills,
  setUpPosture,
  trackSenses,
  type Base,
  type MinecraftCtx,
} from "@familiar/minecraft";
import { createCellReader, createMapRoutes, DEFAULT_POSTURE } from "@familiar/minecraft-brain";

const attack = minecraftSkills.find((s) => s.name === "attack")!;

const CONTAINER = process.env.MC_CONTAINER ?? "familiar-m6";
const BOT_NAME = "Forager";
const START = { x: 52, y: 151, z: 40 };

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

function resetClearing(who: string): void {
  for (const cmd of [
    "gamerule spawn_mobs false",
    "gamerule doTileDrops true",
    "difficulty easy",
    "time set 2000",
    "weather clear",
    "forceload add 38 28 84 54",
    `kill @e[type=!player,x=60,y=151,z=40,distance=..50]`,
    `kill @e[type=item,x=60,y=151,z=40,distance=..55]`,
    "fill 40 148 28 82 149 52 stone",
    "fill 40 150 28 82 150 52 grass_block",
    "fill 40 151 28 82 160 52 air",
    "fill 39 151 27 83 153 27 glass",
    "fill 39 151 53 83 153 53 glass",
    "fill 39 151 27 39 153 53 glass",
    "fill 83 151 27 83 153 53 glass",
    `gamemode survival ${who}`,
    `clear ${who}`,
    `effect clear ${who}`,
    `effect give ${who} instant_health 1 10 true`,
    `tp ${who} ${START.x + 0.5} ${START.y} ${START.z + 0.5} -90 0`,
  ]) {
    rcon(cmd);
  }
}

function tearDown(): void {
  for (const c of [
    "kill @e[type=!player,x=60,y=151,z=40,distance=..55]",
    "fill 39 151 27 83 160 53 air",
    "fill 40 149 36 80 150 44 stone",
    "gamerule spawn_mobs true",
    "forceload remove 38 28 84 54",
  ]) {
    rcon(c);
  }
}

async function runLiveForagingSuite(): Promise<void> {
  console.log("\n=== Live 1.21.11 Paleolithic Foraging & Animal Tracking Verification ===");
  const bot = await connect({ host: "localhost", port: 25565, username: BOT_NAME });
  try {
    resetClearing(BOT_NAME);
    await bot.waitForChunksToLoad();
    await sleep(1_200);

    const base: Base = { chest: null, bed: null };
    const map = createMap();
    const cellReader = createCellReader();
    const mapRoutes = createMapRoutes({
      map,
      dimension: () => bot.game.dimension,
      waypoints: 1,
      replay: 1,
    });
    const locomotion = createLocomotion(bot, {
      home: homeOf(base),
      log: () => {},
      routeHint: (from, to) => mapRoutes.hint(from, to),
    });
    const pain = createPain({ innate: INNATE_HURTS });
    const gut = createGut({ innate: INNATE_BAD_FOODS });
    const senses = trackSenses(bot);
    setUpPosture(bot, { settings: DEFAULT_POSTURE, locomotion, lastBang: () => null, log: () => {} });

    const ctx: MinecraftCtx = {
      bot,
      base,
      locomotion,
      pain,
      gut,
      senses,
      huntingGrounds: (kinds) => mapRoutes.huntingGrounds(bot.entity.position, kinds),
      lastHurt: () => null,
      wants: () => [],
      chests: createChestMemory(),
      log: (m) => console.log(`    ${m}`),
    };
    const sig = () => AbortSignal.timeout(30_000);

    // ── 1. Directional Acoustic Tracking Through Dense Foliage/Wall ──
    // Build an opaque oak-wood thicket at `x = 58, z = 36..44` completely hiding a cow at `(62.5, 151, 40.5)`.
    rcon("fill 58 151 36 58 154 44 oak_wood");
    rcon('summon cow 62.5 151 40.5 {NoAI:1b,PersistenceRequired:1b,Tags:["hidden_cow"]}');
    await sleep(600);
    const attackBeforeSound = attack.canRun(ctx, undefined); // MUST be false — cow is completely occluded!
    // Emit a real 1.21.11 `neutral`-category cow call from the cow's spot behind the thicket
    rcon("playsound minecraft:entity.cow.ambient neutral @a 62.5 151 40.5 1.0 1.0");
    await sleep(350);
    const cues1 = senses.creatureSounds?.(Date.now()) ?? [];
    const res1 = await forage.run(ctx, undefined, sig());
    await sleep(300);
    const canAttackAfterStalk = attack.canRun(ctx, undefined);
    check(
      "1. Directional acoustic tracking stalks unseen cow around thicket",
      !attackBeforeSound &&
        cues1.length >= 1 &&
        res1.status === "done" &&
        res1.changes?.cue === "acoustic_stalk" &&
        (res1.changes?.spotted === "cow" || canAttackAfterStalk),
      `attackBefore=${attackBeforeSound}, earCues=${cues1.length}, forage=${JSON.stringify(res1.changes)}, canAttackAfter=${canAttackAfterStalk}`,
    );

    // ── 2. Object Permanence & Last-Heading Pursuit Around a Stone Ridge ──
    resetClearing(BOT_NAME);
    rcon(`give ${BOT_NAME} stone_sword 1`);
    // Stone ridge spans `x = 57..66, z = 38` (blocking north view when z < 38).
    rcon("fill 57 151 38 66 153 38 stone");
    // Pig starts VISIBLE at `(56.5, 151, 36.5)` (west of the ridge), sprints EAST (`+x`) behind the ridge to `(61.5, 151, 36.5)`!
    rcon('summon pig 56.5 151 36.5 {NoAI:1b,Health:4f,PersistenceRequired:1b,Tags:["runner_pig"]}');
    rcon(`tp ${BOT_NAME} 55.5 151 41.5 180 0`);
    await sleep(500);
    // Let `senses` observe the pig sprinting east across `(56.5 -> 58.0 -> 61.5)` before disappearing behind the stone ridge!
    for (let step = 1; step <= 6; step++) {
      rcon(`tp @e[tag=runner_pig] ${(56.5 + step * 0.85).toFixed(2)} 151 36.5`);
      await sleep(260);
    }
    await sleep(300);
    const pigStillDirectlyVisible = attack.canRun(ctx, undefined); // false — now behind the stone ridge!
    const res2 = await forage.run(ctx, undefined, sig());
    await sleep(250);
    // Now that `forage` pursued around the ridge and spotted the pig, finish the hunt with `attack`!
    const hunt2 = attack.canRun(ctx, undefined) ? await attack.run(ctx, undefined, sig()) : { status: "failed" as const };
    await sleep(300);
    const pork2 = carriedOnServer(BOT_NAME, "porkchop");
    check(
      "2. Object permanence pursues vanished pig along last seen heading & hunts it",
      !pigStillDirectlyVisible &&
        res2.status === "done" &&
        res2.changes?.cue === "pursuit_trail" &&
        hunt2.status === "done" &&
        pork2 >= 1,
      `visibleAfterVanish=${pigStillDirectlyVisible}, forage=${JSON.stringify(res2.changes)}, hunt=${hunt2.status}, porkchop=${pork2}`,
    );

    // ── 3. Opportunistic Vanilla Spoor (`egg` in Grass -> Hidden Chicken) ──
    resetClearing(BOT_NAME);
    // Hedge at `x = 61, z = 39..43`; drop a fresh `egg` visible in grass at `(59.5, 151, 40.5)` with chicken tucked behind `(62.5, 151, 41.5)`!
    rcon("fill 61 151 39 61 153 43 spruce_planks");
    rcon('summon chicken 62.5 151 41.5 {NoAI:1b,PersistenceRequired:1b}');
    rcon('summon item 59.5 151 40.5 {Item:{id:"minecraft:egg",count:1}}');
    rcon(`tp ${BOT_NAME} 52.5 151 40.5 -90 0`);
    await sleep(700);
    const spoorNow = senses.spoor?.(Date.now()) ?? [];
    const res3 = await forage.run(ctx, undefined, sig());
    await sleep(400);
    const eggsCarried = carriedOnServer(BOT_NAME, "egg");
    check(
      "3. Opportunistic vanilla spoor collects wild egg in grass",
      spoorNow.some((s) => s.item === "egg") && res3.status === "done" && res3.changes?.cue === "spoor" && eggsCarried >= 1,
      `spoorSeen=${JSON.stringify(spoorNow.map((s) => s.item ?? s.kind))}, forage=${JSON.stringify(res3.changes)}, eggsCarried=${eggsCarried}`,
    );

    // ── 4. Hippocampal Hunting Grounds (`map.json` Patch Memory) ──
    resetClearing(BOT_NAME);
    rcon(`effect give ${BOT_NAME} saturation 1 10 true`);
    // Stage a grazing cow & sheep herd in the east meadow `(76.5, 151, 45.5)` behind a stone divider wall `x = 64, z = 35..52` (wide pass at `z = 29..34`).
    rcon("fill 64 151 35 64 154 52 stone");
    rcon('summon cow 76.5 151 45.5 {NoAI:1b,PersistenceRequired:1b,Silent:1b}');
    rcon('summon sheep 77.5 151 46.5 {NoAI:1b,PersistenceRequired:1b,Silent:1b}');
    // Walk hippocampal cells from west `(52, 42)` through the north pass `(64, 31)` into the east meadow `(70, 42)` and back to `(52, 42)`!
    const waypoints: [number, number][] = [
      [52, 42],
      [56, 36],
      [60, 31],
      [65, 31],
      [69, 36],
      [70, 42], // sees cow & sheep in the east meadow!
      [69, 36],
      [65, 31],
      [60, 31],
      [56, 36],
      [52, 42], // back behind the stone divider wall — herd completely out of sight & silent!
    ];
    for (const [wx, wz] of waypoints) {
      rcon(`tp ${BOT_NAME} ${wx + 0.5} 151 ${wz + 0.5} -90 0`);
      await sleep(180);
      const st = encodeState(bot, 0, { base, current: null, deaths: 0, senses });
      const cNow = cellReader.cellOf(st);
      if (cNow) map.at(cNow, Date.now());
    }
    await sleep(300);
    // Clear short-term pursuit memory so ONLY long-term hippocampal `map` patch memory knows where the herd is!
    for (const tr of senses.recentTracks?.(Date.now()) ?? []) senses.markInvestigated?.(tr.id);

    const remembered = ctx.huntingGrounds?.(["cow", "sheep"]) ?? [];
    const res4 = await forage.run(ctx, undefined, AbortSignal.timeout(30_000));
    await sleep(300);
    const botPosAfter4 = bot.entity.position;
    check(
      "4. Hippocampal hunting-ground memory routes back to east herd meadow",
      remembered.length >= 1 &&
        remembered[0]!.x >= 64 &&
        res4.status === "done" &&
        res4.changes?.cue === "remembered_patch" &&
        (res4.changes?.spotted === "cow" || res4.changes?.spotted === "sheep"),
      `remembered=${JSON.stringify(remembered[0])}, forage=${JSON.stringify(res4.changes)}, finalX=${botPosAfter4.x.toFixed(1)}`,
    );
  } finally {
    bot.quit();
    await sleep(1_200);
  }
}

async function main(): Promise<void> {
  if (rcon("list").startsWith("rcon failed:")) {
    console.error(`Cannot reach Minecraft server container "${CONTAINER}".`);
    process.exit(1);
  }
  try {
    await runLiveForagingSuite();
  } finally {
    tearDown();
  }

  const passed = checks.filter((c) => c.passed).length;
  console.log(`\nSummary: ${passed}/${checks.length} live Paleolithic Foraging & Animal Tracking checks passed.`);
  if (passed < checks.length) process.exitCode = 1;
}

await main();
