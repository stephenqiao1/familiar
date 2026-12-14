// Live Minecraft 1.21.11 verification of Empathetic Care, Alloparenting, Vicarious Amygdala Fear, and Mirror-System Skill Imitation.
// Proves on the authoritative 1.21.11 server (`familiar-m6`) with two real Mineflayer bots (`Elder` and `Novice`) that:
//   1. Vanilla-Honest Peer Distress + Alloparenting + Prosocial Dopamine:
//      `Novice` takes visible damage (`entityHurt`) and stands bare-handed & hungry; `Elder` infers distress purely from
//      vanilla protocol cues (`trauma`, `heldItem: null`, `novice: true` — zero private server NBT reads!), feels a pressing
//      bond-weighted `care` need, runs `share_food` to offer food AND its spare `wooden_pickaxe`, watches/hears `Novice` eat
//      and equip the tool, sees `care` drop, and receives STRICTLY POSITIVE prosocial `needChangeReward` dopamine!
//   2. Vicarious Hazard Conditioning (`Amygdala`):
//      `Elder` brushes against a `cactus` (`entityHurt`) while `Novice` watches from 4m away at full 20/20 HP; `Novice`'s
//      real `playerAmygdala` (`createAmygdalaRegion`) learns `knowsHurt("cactus") === true` without `Novice` ever touching it!
//   3. Teaching & Mirror-System Observational Skill Chunking (`TPJ` -> `MirrorLearner` -> `Chunks` -> `LearnedStore`):
//      While juvenile `Novice` (`maturity = 0`) watches (`seen === true`), `Elder` demonstrates a 2-step routine twice
//      (`harvest` `oak_log` -> `place_fixture` `crafting_table`); `Novice`'s `senses.peerActions` -> `TPJ` -> `MirrorLearner`
//      compiles and registers a real `LearnedSkill` (`harvest_then_place_fixture`) in `learnedStore` + seeds `scorebook` priors!
//
// Usage:
//   node --env-file-if-exists=.env apps/run-bot/scripts/social-learning-check.ts
import { execFileSync } from "node:child_process";
import { createChainSkill, createWorkspace, type LearnedSkill } from "@familiar/core";
import { createBondStore, createScorebook, needChangeReward } from "@familiar/neuromodulators";
import { createAmygdalaRegion, createAssociations } from "@familiar/region-amygdala";
import { readNeeds } from "@familiar/region-hypothalamus";
import { createChunks } from "@familiar/region-motor";
import { createTpjRegion } from "@familiar/region-tpj";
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
  setUpPosture,
  trackSenses,
  type Base,
  type MinecraftCtx,
  type MinecraftStateData,
} from "@familiar/minecraft";
import {
  createMirrorLearner,
  createThreatRecord,
  DEFAULT_DEFENCE,
  DEFAULT_POSTURE,
  developmentalMaturityOf,
  playerAmygdala,
  playerConditions,
  playerNeeds,
  playerTpj,
  situationOf,
  socialNeeds,
} from "@familiar/minecraft-brain";

const shareFood = minecraftSkills.find((s) => s.name === "share_food")!;
const eatSkill = minecraftSkills.find((s) => s.name === "eat")!;
const harvestSkill = minecraftSkills.find((s) => s.name === "harvest")!;
const collectDrops = minecraftSkills.find((s) => s.name === "collect_drops")!;

const CONTAINER = process.env.MC_CONTAINER ?? "familiar-m6";
const ELDER = "Elder";
const NOVICE = "Novice";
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
    "setblock 60 151 35 campfire[lit=true]",
  ]) {
    rcon(cmd);
  }
}

function prepBot(who: string, x: number, z: number, yaw = 0, withSaturation = true): void {
  for (const cmd of [
    `gamemode survival ${who}`,
    `clear ${who}`,
    `effect clear ${who}`,
    `effect give ${who} instant_health 1 10 true`,
    ...(withSaturation ? [`effect give ${who} saturation 1 10 true`] : []),
    `tp ${who} ${x} ${CAMP.y} ${z} ${yaw} 0`,
  ]) {
    rcon(cmd);
  }
}

function tearDown(): void {
  for (const cmd of [
    "kill @e[type=!player,x=60,y=151,z=40,distance=..45]",
    "fill 45 151 30 78 160 55 air",
    "fill 45 150 30 78 150 55 grass_block",
    "gamerule spawn_mobs true",
    "forceload remove 40 28 85 58",
  ]) {
    rcon(cmd);
  }
}

function makeCtx(bot: Awaited<ReturnType<typeof connect>>, base: Base, senses: ReturnType<typeof trackSenses>): MinecraftCtx {
  const locomotion = createLocomotion(bot, { home: homeOf(base), log: () => {} });
  const pain = createPain({ innate: INNATE_HURTS });
  const gut = createGut({ innate: INNATE_BAD_FOODS });
  setUpPosture(bot, { settings: DEFAULT_POSTURE, locomotion, lastBang: () => null, log: () => {} });
  return {
    bot,
    base,
    locomotion,
    pain,
    gut,
    threats: { assess: () => ({ mode: "calm", threat: null, all: [], why: "calm" }) } as unknown as MinecraftCtx["threats"],
    lastHurt: () => null,
    wants: () => [],
    chests: createChestMemory(),
    recipes: createRecipeBook(),
    senses,
    log: () => {},
  };
}

async function runSocialLearningSuite(): Promise<void> {
  console.log("\n=== Live 1.21.11 Empathetic Care, Vicarious Fear & Mirror Imitation Check ===");
  stageArena();

  const elder = await connect({ host: "localhost", port: 25565, username: ELDER });
  let novice: Awaited<ReturnType<typeof connect>> | null = null;
  try {
    novice = await connect({ host: "localhost", port: 25565, username: NOVICE });
    prepBot(ELDER, 60.5, 40.5, 270, true);
    prepBot(NOVICE, 63.0, 40.5, 90, false);
    await Promise.all([elder.waitForChunksToLoad(), novice.waitForChunksToLoad()]);
    await sleep(1_200);

    const elderBase: Base = { chest: null, bed: null };
    const noviceBase: Base = { chest: null, bed: null };
    const elderSenses = trackSenses(elder);
    const noviceSenses = trackSenses(novice);
    const elderCtx = makeCtx(elder, elderBase, elderSenses);
    const noviceCtx = makeCtx(novice, noviceBase, noviceSenses);

    await elder.lookAt(novice.entity.position.offset(0, 1.6, 0), true);
    await novice.lookAt(elder.entity.position.offset(0, 1.6, 0), true);
    await sleep(400);

    // -------------------------------------------------------------------------
    // CHECK 1: Empathetic Care, Alloparenting (`share_food` food + spare tool), and Prosocial Dopamine
    // -------------------------------------------------------------------------
    console.log("\n[1/3] Testing vanilla-honest peer distress, alloparenting (food + spare tool), and prosocial dopamine...");
    rcon(`give ${ELDER} cooked_beef 4`);
    rcon(`give ${ELDER} stone_pickaxe 1`);
    rcon(`give ${ELDER} wooden_pickaxe 1`);
    // Make Novice genuinely hungry (`food < 20`) so Novice actually chews & eats shared `cooked_beef`!
    rcon(`effect give ${NOVICE} hunger 4 200 true`);
    await sleep(3_200);
    rcon(`effect clear ${NOVICE}`);
    await sleep(300);

    // Deal two real blows to Novice while Elder watches (`entityHurt` broadcast to Elder!).
    rcon(`damage ${NOVICE} 4`);
    await sleep(650);
    rcon(`damage ${NOVICE} 4`);
    await sleep(450);

    const elderBonds = createBondStore({
      [NOVICE]: { trust: 0.85, familiarity: 0.8, reciprocity: 0.6, lastSeen: Date.now() },
    });
    const elderMaturity = () => developmentalMaturityOf(220, 12, 5); // ~0.94 experienced elder
    const elderNeedDefs = [...playerNeeds, ...socialNeeds(1, elderBonds, elderMaturity)];
    const readElderNeeds = (s: ReturnType<typeof encodeState>) => readNeeds(elderNeedDefs, s);

    const stateBeforeCare = encodeState(elder, 1, { base: elderBase, current: null, deaths: 0, senses: elderSenses });
    const dataBefore = stateBeforeCare.data as unknown as MinecraftStateData;
    const perceivedNoviceBefore = dataBefore.nearby.players.find((p) => p.name === NOVICE);
    const needsBeforeCare = readElderNeeds(stateBeforeCare);
    const careReadingBefore = needsBeforeCare.find((r) => r.name === "care");
    const careBefore = careReadingBefore?.level ?? 0;

    // Elder runs `share_food` #1 -> shares 1 `cooked_beef` because Novice has visible `trauma > 0.35`!
    // Vanilla Minecraft enforces a 40-tick (2.0s) pickupDelay on player-tossed items.
    const shareRes1 = await shareFood.run(elderCtx, `player:${NOVICE}`, new AbortController().signal);
    await sleep(2_200);
    if (!novice.inventory.items().some((i) => i.name === "cooked_beef")) {
      await collectDrops.run(noviceCtx, undefined, new AbortController().signal);
      await sleep(400);
    }
    const eatRes = await eatSkill.run(noviceCtx, undefined, new AbortController().signal);
    await sleep(500);

    // Elder runs `share_food` #2 -> Novice's trauma dropped on eating, and Novice lacks a tool -> shares spare `wooden_pickaxe`!
    const shareRes2 = await shareFood.run(elderCtx, `player:${NOVICE}`, new AbortController().signal);
    await sleep(2_200);
    if (!novice.inventory.items().some((i) => i.name === "wooden_pickaxe")) {
      await collectDrops.run(noviceCtx, undefined, new AbortController().signal);
      await sleep(400);
    }
    const giftedPick = novice.inventory.items().find((i) => i.name === "wooden_pickaxe");
    if (giftedPick) {
      await novice.equip(giftedPick, "hand");
    }
    await sleep(400);

    const stateAfterCare = encodeState(elder, 2, { base: elderBase, current: null, deaths: 0, senses: elderSenses });
    const dataAfter = stateAfterCare.data as unknown as MinecraftStateData;
    const perceivedNoviceAfter = dataAfter.nearby.players.find((p) => p.name === NOVICE);
    const needsAfterCare = readElderNeeds(stateAfterCare);
    const careReadingAfter = needsAfterCare.find((r) => r.name === "care");
    const careAfter = careReadingAfter?.level ?? 0;

    const careDA = (careReadingBefore?.weight ?? 0.55) * needChangeReward(careReadingBefore?.pressing ?? 0, careReadingAfter?.pressing ?? 0);

    check(
      "Vanilla-Honest Distress + Alloparenting (Food & Spare Tool) + Prosocial Dopamine",
      (perceivedNoviceBefore?.trauma ?? 0) >= 0.35 &&
        careBefore >= 0.45 &&
        shareRes1.status === "done" &&
        eatRes.status === "done" &&
        shareRes2.status === "done" &&
        perceivedNoviceAfter?.heldItem === "wooden_pickaxe" &&
        careAfter < careBefore - 0.25 &&
        careDA > 0.05,
      `trauma=${perceivedNoviceBefore?.trauma}->${perceivedNoviceAfter?.trauma}, gift1=${JSON.stringify(shareRes1.changes)}, eat=${eatRes.status}, gift2=${JSON.stringify(shareRes2.changes)}, noviceHeld=${perceivedNoviceAfter?.heldItem}, care=${careBefore.toFixed(3)}->${careAfter.toFixed(3)}, careDA=+${careDA.toFixed(3)}`,
    );

    // -------------------------------------------------------------------------
    // CHECK 2: Vicarious Hazard Learning (`Amygdala` without Self Injury)
    // -------------------------------------------------------------------------
    console.log("\n[2/3] Testing vicarious amygdala hazard conditioning (watching Elder get pricked by cactus)...");
    rcon(`effect give ${NOVICE} instant_health 1 10 true`);
    rcon(`tp ${NOVICE} 60.5 ${CAMP.y} 40.5 0 0`);
    rcon(`tp ${ELDER} 60.5 ${CAMP.y} 43.2 0 0`);
    rcon("setblock 60 150 44 sand");
    rcon("setblock 60 151 44 cactus");
    await sleep(500);
    await novice.lookAt(elder.entity.position.offset(0, 1.5, 0), true);
    await sleep(300);

    const noviceWs = createWorkspace();
    const noviceAssoc = createAssociations();
    const noviceThreats = createThreatRecord(DEFAULT_DEFENCE);
    // Deliberately start Novice with `innateHurts: []` (tabula rasa) so `cactus` MUST be learned vicariously!
    const noviceAmygdala = playerAmygdala({
      bot: novice,
      store: noviceAssoc,
      innateThreats: [],
      innateHurts: [],
      innateBadFoods: [],
      gut: noviceCtx.gut,
      pain: { knows: () => false },
      threats: noviceThreats,
      memory: { signs: () => [] },
      hostile: () => false,
      vicariousHarms: (now) => noviceSenses.peerHarms?.(now) ?? [],
    });
    const noviceAmygdalaRegion = createAmygdalaRegion(noviceAmygdala.options);
    const sig = new AbortController().signal;

    // Baseline tick before cactus prick: Novice at 20/20 HP, does NOT know cactus hurts.
    noviceWs.update(encodeState(novice, 10, { base: noviceBase, current: null, deaths: 0, senses: noviceSenses }), null);
    noviceAmygdalaRegion.run(noviceWs.viewFor("amygdala"), sig);
    const knewBefore = noviceAmygdala.knowsHurt("cactus");

    // Elder steps right into contact with the cactus (`z = 43.80` touches cactus bbox `44.0625`), triggering real vanilla `entityHurt`!
    rcon(`tp ${ELDER} 60.5 ${CAMP.y} 43.80 0 0`);
    await sleep(900);
    // Pull Elder safely back and heal Elder.
    rcon(`tp ${ELDER} 60.5 ${CAMP.y} 42.2 180 0`);
    rcon("setblock 60 151 44 air");
    rcon("setblock 60 150 44 grass_block");
    rcon(`effect give ${ELDER} instant_health 1 5 true`);
    await sleep(300);

    noviceWs.update(encodeState(novice, 11, { base: noviceBase, current: null, deaths: 0, senses: noviceSenses }), null);
    noviceAmygdalaRegion.run(noviceWs.viewFor("amygdala"), sig);
    const knewAfter = noviceAmygdala.knowsHurt("cactus");
    const cactusHarm = noviceAssoc.get("block:cactus")?.harm ?? 0;

    check(
      "Vicarious Amygdala Conditioning (Learned Cactus Hurts at 20/20 Self HP)",
      !knewBefore && knewAfter && novice.health === 20 && cactusHarm >= 0.3,
      `knewBefore=${knewBefore}, knewAfter=${knewAfter}, noviceHP=${novice.health}, cactusHarm=${cactusHarm.toFixed(3)}`,
    );

    // -------------------------------------------------------------------------
    // CHECK 3: Mirror-System Observational Skill Chunking (`TPJ` -> `MirrorLearner` -> `Chunks` -> `LearnedStore`)
    // -------------------------------------------------------------------------
    console.log("\n[3/3] Testing mirror-system observational skill chunking (Novice watching Elder demonstrate 2-step routine)...");
    const noviceBonds = createBondStore({
      [ELDER]: { trust: 0.85, familiarity: 0.8, reciprocity: 0.8, lastSeen: Date.now() },
    });
    const noviceScorebook = createScorebook();
    const noviceChunks = createChunks();
    const learnedSkills: LearnedSkill[] = [];
    const chainable = minecraftSkills.filter((s) => !s.reflexOnly);
    const noviceConditions = playerConditions();
    const noviceMaturity = () => developmentalMaturityOf(0, 0, learnedSkills.length); // 0.0 newborn juvenile!

    const noviceTpj = createTpjRegion({
      ...playerTpj(noviceBonds, { senses: noviceSenses, maturity: noviceMaturity }),
    });
    const chainableSet = new Set(chainable.map((s) => s.name));
    const noviceMirror = createMirrorLearner({
      chainableSkills: chainableSet,
      isValidCondition: (dw) => noviceConditions.parse(dw) !== null,
      recordChain: (dw, links) => noviceChunks.finished(dw, [...links]),
      onReadyCheck: () => {
        for (const ready of noviceChunks.ready()) {
          const name = ready.links.map((l) => l.skill).join("_then_");
          const ls: LearnedSkill = {
            name,
            description: `Observed routine (${ready.doneWhen}): ${ready.links.map((l) => `${l.skill}${l.target ? ` ${l.target}` : ""}`).join(", then ")}.`,
            steps: ready.links.map((l) => ({ primitive: l.skill, ...(l.target ? { target: l.target } : {}) })),
            doneWhen: ready.doneWhen,
          };
          // Verify it compiles into an executable ChainSkill too!
          createChainSkill(ls, chainable, () => {});
          learnedSkills.push(ls);
          noviceChunks.made(ready, name);
        }
      },
      seedSkillPrior: (skill, peerTrust, _now, wsNow) => {
        const sit = situationOf(wsNow.state);
        if (noviceScorebook.get(sit, skill).runs === 0) {
          noviceScorebook.learn(sit, skill, 0.25 * peerTrust, 0.2);
        }
      },
      maturity: noviceMaturity,
    });

    // Give Elder 2 crafting_tables so Elder can demonstrate `harvest oak_log` -> `place_fixture` twice in front of Novice!
    rcon(`give ${ELDER} crafting_table 2`);
    rcon(`tp ${NOVICE} 60.5 ${CAMP.y} 42.5 180 0`);
    rcon(`tp ${ELDER} 60.5 ${CAMP.y} 39.5 180 0`);
    await sleep(400);

    for (let demo = 1; demo <= 2; demo++) {
      // Clear any previous crafting_table in the demonstration zone and place a fresh oak_log tree!
      rcon("fill 56 151 36 65 154 41 air");
      rcon("setblock 60 151 38 oak_log");
      await sleep(500);
      await novice.lookAt(elder.entity.position.offset(0, 1.5, 0), true);
      await sleep(250);

      const hRes = await harvestSkill.run(elderCtx, "nearest:oak_log", new AbortController().signal);
      await sleep(350);
      await novice.lookAt(elder.entity.position.offset(0, 1.5, 0), true);
      const pRes = await placeFixture.run(elderCtx, undefined, new AbortController().signal);
      await sleep(450);

      noviceWs.update(encodeState(novice, 20 + demo, { base: noviceBase, current: null, deaths: 0, senses: noviceSenses }), null);
      noviceTpj.run(noviceWs.viewFor("tpj"), sig);
      const mirRes = noviceMirror.observe(noviceWs.viewFor("run-bot"));
      console.log(`    Demo ${demo}: harvest=${hRes.status}, place_fixture=${pRes.status}, observedLinks=${mirRes.linksObserved}, chainsRecorded=${mirRes.chainsRecorded}`);
    }

    const sitNow = situationOf(noviceWs.viewFor("run-bot").state);
    const harvestPrior = noviceScorebook.get(sitNow, "harvest").expected;
    const fixturePrior = noviceScorebook.get(sitNow, "place_fixture").expected;

    check(
      "Mirror-System Observational Skill Chunking (Compiled LearnedSkill + Social Priors)",
      learnedSkills.length >= 1 &&
        learnedSkills.some(
          (s) =>
            s.doneWhen === "within 3 of crafting_table" &&
            s.steps.length === 2 &&
            s.steps[0]?.primitive === "harvest" &&
            s.steps[0]?.target === "nearest:oak_log" &&
            s.steps[1]?.primitive === "place_fixture",
        ) &&
        harvestPrior > 0 &&
        fixturePrior > 0,
      `learnedSkills=${JSON.stringify(learnedSkills.map((s) => ({ name: s.name, doneWhen: s.doneWhen, steps: s.steps })))}, priors=(harvest=${harvestPrior.toFixed(3)}, place_fixture=${fixturePrior.toFixed(3)})`,
    );
  } finally {
    try {
      novice?.quit();
    } catch {}
    try {
      elder.quit();
    } catch {}
    tearDown();
  }

  const failed = checks.filter((c) => !c.passed);
  console.log(`\nSummary: ${checks.length - failed.length}/${checks.length} checks passed.`);
  if (failed.length > 0) process.exit(1);
}

runSocialLearningSuite()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Fatal error:", err);
    tearDown();
    process.exit(1);
  });
