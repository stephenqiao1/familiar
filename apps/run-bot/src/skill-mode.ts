import type { ItemWant, Skill, SkillEvent } from "@familiar/contracts";
import { createChainSkill, createSkillExecutor } from "@familiar/core";
import { createGut, createLocomotion, createPain, homeOf, minecraftSkills, setKnownBadFoods, setKnownHurts, setUpPosture, CHAIN_RUN, tidyBody, trackBodyEvents, type MinecraftCtx } from "@familiar/minecraft";
import type { ServerArgs } from "./args.js";
import { loadBotConfig } from "./bot-config.js";
import { formatChanges, formatSkillEvent } from "./format-skill-event.js";
import { historyKey, joinWithBase } from "./join.js";
import { badFoodsFile, chestsFile, hurtsFile, learnedSkillsFile, loadChests, loadHurts, loadLearnedSkills, loadSurfaces, saveChests, surfacesFile } from "./memory-store.js";

export interface SkillRun {
  emergent?: boolean;
  server: ServerArgs;
  skill: string;
  target?: string;
  interruptAfterMs?: number;
  /** Stay connected (doing nothing) this long after the skill ends, so observers can check the bot stopped. */
  lingerMs?: number;
  /** What to carry, standing in for a goal's wants. Default: nothing. */
  wants?: ItemWant[];
  /** Custom skill repertoire (e.g. from `@familiar/track-staged` or `@familiar/track-emergent`). */
  skills?: Skill<MinecraftCtx>[];
  /** Optional track hook to attach stage-specific stores onto `ctx`. */
  extendCtx?: (ctx: MinecraftCtx) => Promise<void> | void;
}

/** Runs one skill through the executor (no decision loop), prints every event, then logs out. */
export async function runSkill({ server, emergent, skill, target, interruptAfterMs, lingerMs, wants = [], skills: customSkills, extendCtx }: SkillRun): Promise<void> {
  const store = historyKey(server.name, emergent);
  const baseSkillSet = customSkills ?? minecraftSkills;
  const { reflexes, medulla, posture: postureSettings } = await loadBotConfig(server.name);
  // A learned skill is a chain of anything the bot can already do, less what only reflexes may use.
  const chainable = baseSkillSet.filter((s) => !s.reflexOnly);
  const learned = await loadLearnedSkills(learnedSkillsFile(store), chainable.map((s) => s.name), baseSkillSet.filter((s) => s.reflexOnly).map((s) => s.name));
  const skills = [...baseSkillSet, ...learned.skills.map((s) => createChainSkill(s, chainable, tidyBody, CHAIN_RUN))];
  if (!skills.some((s) => s.name === skill)) {
    throw new Error(`Unknown skill "${skill}". Run "pnpm start -- skills" to list them.`);
  }
  const { bot, base } = await joinWithBase(server, store);
  const chests = await loadChests(chestsFile(store));
  bot.on("error", (error) => console.error(`Bot error: ${error.message}`));

  const neverHurts = (name: string) => name === "chest" || name.endsWith("_bed") || name === "crafting_table";
  const pain = createPain({
    innate: reflexes.innateHurts,
    learned: await loadHurts(hurtsFile(store)),
    neverLearn: neverHurts,
    learnHurts: reflexes.learnHurts,
    sensitise: reflexes.sensitise,
  });
  const gut = createGut({ innate: medulla.innateBadFoods, learned: await loadHurts(badFoodsFile(store)), learnBadFoods: medulla.learnBadFoods });
  setKnownHurts(bot, pain.knows);
  setKnownBadFoods(bot, gut.knowsBad);
  const locomotion = createLocomotion(bot, { home: homeOf(base), log: (msg) => console.log(`  ${msg}`) });
  const bodyEvents = trackBodyEvents(bot, () => locomotion.status().moving);
  setUpPosture(bot, {
    settings: postureSettings,
    learned: await loadSurfaces(surfacesFile(store)),
    locomotion,
    lastBang: () => bodyEvents.loud().at(-1)?.at ?? null,
    log: (msg) => console.log(`  ${msg}`),
  });
  let finish: (event: SkillEvent) => void = () => {};
  const finished = new Promise<SkillEvent>((resolve) => (finish = resolve));
  const ctx: MinecraftCtx = { bot, base, wants: () => wants, chests, pain, gut, lastHurt: () => bodyEvents.lastHurt(), locomotion, log: (msg) => console.log(`  ${msg}`) };
  if (extendCtx) await extendCtx(ctx);
  const executor = createSkillExecutor({
    skills,
    ctx,
    onEvent(event) {
      console.log(formatSkillEvent(event));
      const changes = formatChanges(event);
      if (changes) console.log(`  changes: ${changes}`);
      if (event.type !== "started") finish(event);
    },
  });

  const interrupt = (why: string) => {
    console.log(`Interrupting (${why})...`);
    void executor.interrupt();
  };
  const timer = interruptAfterMs === undefined ? undefined : setTimeout(() => interrupt("--interrupt-after"), interruptAfterMs);
  const onSigint = () => interrupt("Ctrl+C");
  process.once("SIGINT", onSigint);
  const onEnd = (why: string) => interrupt(`disconnected: ${why}`);
  bot.once("end", onEnd);

  await executor.start(skill, target);
  const last = await finished;

  clearTimeout(timer);
  process.off("SIGINT", onSigint);
  bot.off("end", onEnd);
  await saveChests(chests, chestsFile(store));
  if (lingerMs) await new Promise((resolve) => setTimeout(resolve, lingerMs));
  bot.quit();
  process.exitCode = last.type === "failed" ? 1 : 0;
}
