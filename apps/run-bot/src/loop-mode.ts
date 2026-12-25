import { groupPacing, localPace } from "./group-clock.js";
import { ongoingWork } from "./ongoing-work.js";
import { createInterface } from "node:readline";
import type { Action, Candidate, ItemWant, NeedReading, SkillEvent, State, TickLog, Skill, Workspace } from "@familiar/contracts";
import { committedDecision, materialDecision, type CommitmentChecks, type MaterialLeg, searchDecision, sameWork, undisturbed, type ActiveStep, type SearchLeg } from "./commitment.js";
import { decisionChecks, isDoing } from "@familiar/contracts";
import { createBrainLoop, createChainSkill, createLogger, createSkillExecutor, createWorkspace, defaultLogPath } from "@familiar/core";
import { createPlaceKeeper, createTrail, distance, feelingNear, type MapStore, type Place } from "@familiar/memory";
import {
  acquisition,
  baseFileFor,
  bedHeadOf,
  CHAIN_RUN,
  standingReserve,
  surveyApproach,
  countByName,
  createFirstSeenTracker,
  createGut,
  createLocomotion,
  createPain,
  createRouteQueries,
  createSleepClock,
  encodeObservation,
  homeOf,
  isBedOccupied,
  isHearth,
  isHostile,
  isSignificantChange,
  keepMovements,
  loadPeerClaimedBeds,
  minecraftSkills,
  posId,
  positionOf,
  sameBed,
  saveBase,
  setKnownBadFoods,
  setKnownHurts,
  setLearnedExpectations,
  setUpPosture,
  sightOf,
  sleepProblem,
  takeMovements,
  tidyBody,
  trackBodyEvents,
  trackGut,
  trackSenses,
  withTrust,
  type MinecraftCtx,
  type MinecraftStateData,
  type RecipeBook,
  type RememberedLookup,
  type ThermalBook,
  blockNamesAround,
  circumstances,
  gameNames,
  gameWays,
} from "@familiar/minecraft";
import {
  asleep,
  rememberSocial,
  associationsFrom,
  CELL_BLOCKS,
  createCellReader,
  createMapRoutes,
  createMirrorLearner,
  createPlayerStriatum,
  createRouteChecks,
  createThreatRecord,
  createThreatSense,
  cutShortReason,
  DEFENCE_REFLEXES,
  defenceMoment,
  developmentalMaturityOf,
  driveFrom,
  integrateComprehendedClaims,
  isHarmful,
  kindOfTarget,
  createGroundTrail,
  createPositionProgress,
  madeProgress,
  MEASURE_BOUNDS,
  moveOver,
  needsNow,
  type PlayerTpjExtras,
  playerAmygdala,
  playerCerebellum,
  playerConditions,
  confirmGift,
  relationFrom,
  playerLearned,
  createMaterialDemand,
  stockTargets,
  requirement,
  minecraftDataOf,
  routineTargets,
  routineAim,
  shortfall,
  playerMovements,
  REFLEX_SKILLS,
  situationOf,
  stateFingerprintOf,
  targetAsKind,
  threatPresent,
  gained,
  namesIn,
  type LetDown,
} from "@familiar/minecraft-brain";
import {
  ALARM_SIGNAL,
  type BondStore,
  chanceOfPayoff,
  createAttention,
  createPersistence,
  FOCUS_SIGNAL,
  INTERRUPT_SIGNAL,
  NEUTRAL_BUDGET,
  REWARD_SIGNAL,
  trustOf,
} from "@familiar/neuromodulators";
import { createDefenceWatch, isHeldBack, UPPER_PAUSED_SIGNAL } from "@familiar/region-brainstem";
import { COMPETE, DESPERATE_SIGNAL } from "@familiar/region-hypothalamus";
import { REFLEX_SIGNAL, type FiredReflex } from "@familiar/region-reflex";
import type { BrainArgs, ServerArgs } from "./args.js";
import { loadBotConfig } from "./bot-config.js";
import { NO_READERS } from "@familiar/region-amygdala";
import { NO_READERS as NO_MODEL_READERS, READERS } from "@familiar/region-cerebellum";
import { LEAVE_IT } from "@familiar/region-cingulate";
import { createArbiter, createBrain, createGoalGate, createGoalStacking, patienceOf } from "./brain.js";
import { createImitation } from "./imitation.js";
import { createLearnedStore } from "./learned-skills.js";
import { createHabits, createRefractoryTracker } from "@familiar/basal-ganglia";
import { fullTraceFor, inventoryCursor, recordTicks } from "./tick-log.js";
import { createEngine, createPlanner } from "./create-engine.js";
import {
  chestsFile,
  badFoodsFile,
  bodyFile,
  targetsFile,
  loadTargets,
  saveTargets,
  hurtsFile,
  learnedSkillsFile,
  loadChests,
  loadBody,
  loadHurts,
  loadLearnedSkills,
  loadMemories,
  loadNovelty,
  loadScorebook,
  memoriesFile,
  noveltyFile,
  saveChests,
  saveBody,
  saveHurts,
  saveSurfaces,
  loadSurfaces,
  surfacesFile,
  loadThreats,
  loadHabits,
  loadChains,
  loadSteps,
  saveSteps,
  stepsFile,
  knownFile,
  loadKnown,
  loadSources,
  saveKnown,
  saveSources,
  sourcesFile,
  saveChains,
  chainsFile,
  bondsFile,
  lexiconFile,
  knownRecipesFile,
  knownTransformsFile,
  ballisticsFile,
  loadBonds,
  loadLexicon,
  loadBallistics,
  saveBallistics,
  loadKnownRecipes,
  loadKnownTransforms,
  saveBonds,
  saveLexicon,
  saveKnownRecipes,
  saveKnownTransforms,
  saveLearnedSkills,
  loadNotes,
  saveNotes,
  notesFile,
  saveHabits,
  habitsFile,
  saveThreats,
  threatsFile,
  saveMemories,
  loadMap,
  saveMap,
  associationsFile,
  loadModels,
  modelsFile,
  saveModels,
  loadAssociations,
  moveOldLearning,
  saveAssociations,
  mapFile,
  saveNovelty,
  saveScorebook,
  scorebookFile,
} from "./memory-store.js";
import { stepKey } from "@familiar/region-motor";
import { formatChanges, formatSkillEvent } from "./format-skill-event.js";
import { formatTick } from "./format-tick.js";
import { historyKey, joinWithBase } from "./join.js";

const ROLE = "player";
/** How often to save what the bot has learned and remembers, so a crash loses at most this much. */
const SAVE_LEARNING_MS = 30_000;
/** The regular time between ticks, and the shortest it gets at full alarm. */
const TICK_MS = 500;
const FASTEST_TICK_MS = 150;
/** One in-game day, in ms. */
const GAME_DAY_MS = 1_200_000;

/** How far from home the bot goes to look for something not in sight, in blocks. */
const LOOK_REACH = { day: 96, night: 32 };
/** A thing lacked with no way known to get it is asked of campmates for this long after a step last lacked it. */
const ASK_WHILE_MS = 60_000;
/** The same way is thought about again no sooner than this. */
const WHY_AGAIN_MS = 3 * 60_000;
/** What an explanation says to do is due for this long after the try it explains. */
const MEND_WITHIN_MS = 45_000;

export interface LoopTrackEnv {
  botName: string;
  stateData: () => MinecraftStateData | null;
  bonds: BondStore;
  recipes: RecipeBook;
  transforms: ThermalBook;
  map: MapStore | null;
  wants: () => readonly ItemWant[];
}

export interface TrackLoopOverrides {
  /** Built-in skill repertoire for this track (e.g. `skillsForStage(stage)` or `emergentSubstrateSkills`). Defaults to `minecraftSkills`. */
  skills?: Skill<MinecraftCtx>[];
  /** Whether to enable staged lunar gathering conventions (`moonPhase === 0`). Defaults to `false`. */
  stagedLunarFusion?: boolean;
  /** Isolated learning and local word invention on the primitive-only track. */
  emergent?: boolean;
  /** Optional track hook to attach stage-specific stores/callbacks onto `ctx` and return an optional save callback. */
  extendCtx?: (
    ctx: MinecraftCtx,
    env: LoopTrackEnv,
  ) => Promise<(() => Promise<void>) | void> | (() => Promise<void>) | void;
  /** The agents start out knowing where every thing in the game comes from (which block or creature gives it) and every thing by name. Defaults to `false`: they find out. */
  knowsWays?: boolean;
  /** Optional track hook to append stage-specific notes to Prefrontal's situation view. */
  extraNotes?: (ws: Workspace) => string[];
}

/**
 * The decision loop: each tick encodes the state, runs the brain's regions, and starts the
 * winning proposal's skill through the skill executor if it differs from the one running.
 * Runs until Ctrl+C.
 */
export async function runLoop(
  server: ServerArgs,
  brainArgs: BrainArgs,
  overrides: TrackLoopOverrides = {},
): Promise<void> {
  const store = historyKey(server.name, overrides.emergent);
  const contactWords = overrides.emergent
    ? process.env.FAMILIAR_PRIVATE_WORDS === "1" ? "personal" : "social"
    : undefined;
  const baseSkillSet = overrides.skills ?? minecraftSkills;
  // Read the settings first, so a bad bots.json stops the bot before it joins.
  const { personality, patience, noradrenaline, focus: focusSettings, brainstem, locomotion: locomotionSettings, reflexes, medulla, posture: postureSettings, colliculus, defence, arousal, drives, thalamus, selection, memory: memorySettings, amygdala: amygdalaSettings, cerebellum: cerebellumConfig, cortex, insula, cingulate, frontopolar, oxytocin, tpj, language } = await loadBotConfig(server.name);
  const { bot, base } = await joinWithBase(server, store);
  // The echo engine may be given fixed rules of choice (conditions, read once the vocabulary exists further down).
  let chooser: ((state: State) => string[]) | undefined;
  const engine = createEngine(brainArgs.engine, brainArgs.choices ? (state) => chooser?.(state) ?? [] : undefined);
  // What more a plan may say goes by what the cortex can use: steps in full for the motor area, graded hold-backs, a priority.
  const planner = createPlanner(brainArgs.planner, brainArgs.plan, { steps: cortex.motor > 0 && cortex.conditions > 0, holdBack: cortex.holdBack > 0, priority: cortex.motor > 0 || cortex.goalGate > 0, expect: cortex.sensory > 0 && cortex.conditions > 0, notes: cortex.notes > 0, worth: cortex.worth > 0, stack: cortex.stack > 0, veto: cortex.veto > 0 && cortex.holdBack > 0 });
  const scorebook = await loadScorebook(scorebookFile(store));
  const novelty = await loadNovelty(noveltyFile(store));
  const targets = await loadTargets(targetsFile(store));
  const bonds = await loadBonds(bondsFile(store));
  const lexicon = await loadLexicon(lexiconFile(store));
  const recipes = await loadKnownRecipes(knownRecipesFile(store));
  const transforms = await loadKnownTransforms(knownTransformsFile(store));
  const imitate = createImitation(server.name, recipes, transforms);
  const ballistics = await loadBallistics(ballisticsFile(store));
  const rawChests = await loadChests(chestsFile(store));
  const chests: typeof rawChests = {
    remember(chest, contents, seenAt) {
      rawChests.remember(chest, contents, seenAt);
      void saveChests(rawChests, chestsFile(store)).catch(() => {});
    },
    recall: (chest) => rawChests.recall(chest),
    entries: () => rawChests.entries(),
  };
  const memory = await loadMemories(memoriesFile(store), { halfLifeMs: memorySettings.halfLifeDays * GAME_DAY_MS, order: memorySettings.order });
  // The hippocampus's own map: learned by moving about, saved in map.json. With `memory.map` 0 none is kept.
  const map = memorySettings.map > 0 ? await loadMap(mapFile(store), { rate: memorySettings.map }) : null;
  const cellReader = createCellReader();
  const mapRoutes = map && createMapRoutes({
    map,
    dimension: () => bot.game.dimension,
    waypoints: memorySettings.waypoints,
    survey: (end, kind) => surveyApproach(bot, end, kind),
    replay: memorySettings.replay,
    // The worst thing remembered close to a spot, for the planner's one line about a route.
    whatHappened: (spot) => {
      const at = { ...spot, dimension: bot.game.dimension };
      return memory.recall({ place: at, limit: 5, touch: false }, Date.now()).filter((m) => m.outcome.feeling === "bad" && distance(m.place, at) <= CELL_BLOCKS * 1.5).sort((a, b) => a.outcome.value - b.outcome.value)[0]?.summary ?? null;
    },
  });
  /** Keeps the fixed known places up to date: base chest (or camp), bed, and every chest the bot has opened. */
  const namePlaces = () => {
    const at = (p: { x: number; y: number; z: number }): Place => ({ x: p.x, y: p.y, z: p.z, dimension: bot.game.dimension });
    if (base.chest !== null) memory.namePlace("base chest", at(base.chest));
    else if (base.camp) memory.namePlace("camp", at(base.camp));
    if (base.bed !== null) memory.namePlace("bed", at(base.bed));
    const baseChest = base.chest ? posId(base.chest) : null;
    for (const id of Object.keys(chests.entries())) {
      const [x, y, z] = id.replace("pos:", "").split(",").map(Number) as [number, number, number];
      if (id !== baseChest) memory.namePlace(`chest ${id}`, at({ x, y, z }));
    }
  };
  namePlaces();
  const baseSig = () => JSON.stringify({ chest: base.chest, bed: base.bed, camp: base.camp });
  let savedBaseSig = baseSig();
  let syncAdoptedBase = () => {};
  let peerClaimedBeds = await loadPeerClaimedBeds(baseFileFor(store));
  let lastPeerBedRefreshMs = Date.now();
  // Learned skills are chains of abilities the bot already has, kept as data; none ship with the bot. A chain may
  // use anything but what only reflexes may use. The bot saves new ones for itself (chunks), and retires those that fail.
  const chainable = baseSkillSet.filter((s) => !s.reflexOnly);
  const learned = await loadLearnedSkills(learnedSkillsFile(store), chainable.map((s) => s.name), baseSkillSet.filter((s) => s.reflexOnly).map((s) => s.name));
  for (const problem of learned.problems) console.error(`Learned skill left out: ${problem}`);
  // This list grows and shrinks as skills are learned and retired: everything that reads it reads it afresh.
  let activeStep: ActiveStep | null = null;
  const chainRun = {
    ...CHAIN_RUN,
    aim(ctx: MinecraftCtx, target: string | undefined): string | undefined {
      const aimed = target?.startsWith("nearest:") ? routineAim(target, view.goal, countByName(ctx.bot.inventory.items())) : target;
      return CHAIN_RUN.aim(ctx, aimed);
    },
    onStep(step: ActiveStep["step"]) {
      const active = { step, goal: view.goal, since: Date.now() };
      activeStep = active;
      return () => { if (activeStep === active) activeStep = null; };
    },
    continuation(_ctx: MinecraftCtx, steps: readonly ActiveStep["step"][]) {
      const goal = view.goal;
      const step = goal?.specs[goal.stepsDone];
      const done = conditions.parse(step?.doneWhen);
      const quantities = routineTargets(view, steps);
      return () => {
        if (view.goal !== goal || done?.holds(view)) return false;
        if (!quantities) return true;
        // Pickups may precede the next encoded tick.
        const held = countByName(bot.inventory.items());
        return !quantities.some(group => group.every(w => !shortfall(held, w)));
      };
    },
  };
  const skills = [...baseSkillSet, ...learned.skills.map((s) => createChainSkill(s, chainable, tidyBody, chainRun))];
  const chains = await loadChains(chainsFile(store));
  // How each kind of step has ended (finished, or stuck): the plan check goes by it.
  const stepRecord = await loadSteps(stepsFile(store));
  // What the bot knows of (seen, held, found stored or made) and the ways it has got things: learned, kept between runs.
  const known = await loadKnown(knownFile(store));
  // A track may have its agents start out knowing the game's own ways (and so every thing by name).
  const innateWays = overrides.knowsWays ? gameWays(bot) : [];
  // (Every thing is then known by name for as long as the track runs: nothing is added to what the bot itself has met, which is what is saved.)
  if (overrides.knowsWays) {
    console.log(`Knows from the start: where ${new Set(innateWays.map((w) => w.item)).size} things come from (${innateWays.length} ways), and every thing by name.`);
  }
  // A skill that says it adds nothing to what is carried (`effects.inventory`) is no way to get a thing.
  const sources = await loadSources(sourcesFile(store), (skill) => !["none", "remove"].includes(skills.find((s) => s.name === skill)?.effects?.inventory ?? "add"), innateWays);
  const isGameName = gameNames(bot);
  /** Set once the executor exists: adds a learned skill to it, or takes one away. */
  let teach: { learn(skill: Skill<MinecraftCtx>): void; forget(name: string): void } | null = null;
  const learnedStore = createLearnedStore({
    saved: learned,
    builtIn: baseSkillSet.map((s) => s.name),
    onLearn(skill) {
      const made = createChainSkill(skill, chainable, tidyBody, chainRun);
      skills.push(made);
      teach?.learn(made);
      console.log(`    learned a skill: ${skill.name} (${skill.steps.map((s) => s.primitive).join(", then ")}): ${skill.description}`);
      void saveLearnedSkills(learnedStore.entries(), learnedSkillsFile(store)).catch((err) =>
        console.error(`Could not save learned skills: ${err}`),
      );
    },
    onRetire(skill) {
      const at = skills.findIndex((s) => s.name === skill.name);
      if (at >= 0) skills.splice(at, 1);
      teach?.forget(skill.name);
      console.log(`    retired a learned skill: ${skill.name} (it failed ${skill.fails} times running)`);
      void saveLearnedSkills(learnedStore.entries(), learnedSkillsFile(store)).catch((err) =>
        console.error(`Could not save learned skills: ${err}`),
      );
    },
  });
  // What a step's "done when" can say, and the goal channel every offered goal goes through.
  const conditions = playerConditions(() => memory.knownPlaces(Date.now()));
  const workspace = createWorkspace({ reconcileGoal: (goal, ws) => demand.reconcileGoal(goal, ws), goalGate: createGoalGate(cortex, conditions), ...createGoalStacking(cortex, conditions) });
  if (brainArgs.choices) {
    const rules = brainArgs.choices.map((rule) => ({ when: conditions.parse(rule.when), choose: rule.choose, text: rule.when }));
    for (const rule of rules) if (!rule.when) throw new Error(`--choices: "${rule.text}" is not a condition`);
    // Every rule whose condition holds, in order: the engine takes the first that is on its menu.
    chooser = (state) => rules.filter((rule) => rule.when!.holds({ state, needs: null } as unknown as Workspace)).map((rule) => rule.choose);
  }
  const view = workspace.viewFor("run-bot");
  const focus = () => view.signals[FOCUS_SIGNAL]?.value ?? focusSettings.resting;

  // Focus, effect a: a remembered chest is believed only while trust in it (fading with age) is
  // above focus. Otherwise it reads as unknown, so the bot goes and checks. Every lookup is logged.
  const lookups: RememberedLookup[] = [];
  const trustHalfLifeMs = focusSettings.trustHalfLifeMinutes * 60_000;
  const believedChests =
    focusSettings.sensesVsMemory > 0 ? withTrust(chests, (seenAt) => trustOf(Date.now() - seenAt, trustHalfLifeMs) > focus(), (lookup) => lookups.push(lookup)) : chests;
  // Focus, effect b: how much nearby detail and how many memories are taken in.
  const attention = createAttention();
  const budget = () => (focusSettings.attention > 0 ? attention.budget(focus(), Date.now()) : NEUTRAL_BUDGET);
  /** The budget in force for the state being read (worked out as each state is made, as it always was). */
  let budgetNow = NEUTRAL_BUDGET;
  let swamped: string | null = null;
  /** What the focus region logs each tick: remembered values used or rejected, and attention warnings. */
  const focusNotes = () => {
    const remembered = lookups.splice(0);
    const warning = swamped;
    swamped = null;
    return { ...(remembered.length ? { remembered } : {}), ...(warning ? { attention: warning } : {}) };
  };

  // The one thing that travels. Careful (no digging) near home; its notes go to the console.
  // The cerebellum: what each movement comes to. Its models are read by the journeys, the give-up clock, the
  // primitives' expectations and the defence; left out of the brain (--regions), every reader is back on its fixed rule.
  const models = await loadModels(modelsFile(store));
  const cerebellumSettings = { ...cerebellumConfig, bounds: MEASURE_BOUNDS, ...(!brainArgs.regions || brainArgs.regions.includes("cerebellum") ? {} : NO_MODEL_READERS) };
  const cerebellum = playerCerebellum({ store: models, settings: cerebellumSettings, timing: memory });
  const locomotion = createLocomotion(bot, { home: homeOf(base), log: (msg) => console.log(`    ${msg}`), learned: cerebellum.pace, ...(mapRoutes ? { routeHint: (from, to) => mapRoutes.hint(from, to) } : {}) });
  // What the bot knows hurts (born knowing some, learning the rest), and how sore it is. The
  // safety checks, pathing and reflexes all ask it. It never learns the base's own blocks as harmful.
  const neverHurts = (name: string) => name === "chest" || name.endsWith("_bed") || name === "crafting_table";
  const pain = createPain({
    innate: reflexes.innateHurts,
    learned: await loadHurts(hurtsFile(store)),
    neverLearn: neverHurts,
    learnHurts: reflexes.learnHurts,
    sensitise: reflexes.sensitise,
  });
  // What the bot knows about food (born knowing some of it, learning the rest from falling ill),
  // and how long it has been awake, on the world's own clock.
  const gut = createGut({ innate: medulla.innateBadFoods, learned: await loadHurts(badFoodsFile(store)), learnBadFoods: medulla.learnBadFoods });
  trackGut(bot, gut, isHarmful, (msg) => console.log(`    medulla: ${msg}`));
  const sleepClock = createSleepClock(bot, (await loadBody(bodyFile(store))).sleptAtAge);
  const bodyEvents = trackBodyEvents(bot, () => locomotion.status().moving);
  // The eyes and ears between states: how things move, what changes, what is heard.
  const senses = trackSenses(bot);
  // Balance and posture: what the bot knows about surfaces (born knowing some loose blocks,
  // learning the rest), the check before acting, and the senses for falling and being moved.
  const posture = setUpPosture(bot, {
    settings: postureSettings,
    learned: await loadSurfaces(surfacesFile(store)),
    locomotion,
    lastBang: () => bodyEvents.loud().at(-1)?.at ?? null,
    log: (msg) => console.log(`    ${msg}`),
  });
  // Defence: what the bot has learned about each kind of threat, and the sense that sizes up
  // whatever is near each tick (with real route checks for the nearest two).
  const threatRecord = createThreatRecord(defence, await loadThreats(threatsFile(store)));
  // The amygdala: the one place that learns what predicts harm and good. What the older rules had
  // learned is moved over to it once (the old files are backed up first). Its readers outside the
  // brain's list are the safety checks (which blocks hurt), the food helpers and the threat sense.
  const hostile = (kind: string) => isHostile({ type: bot.registry.entitiesByName[kind]?.type ?? "", name: kind });
  const associations = await loadAssociations(associationsFile(store));
  const movedOver = await moveOldLearning(store, associations, (old, held) => moveOver(held, associationsFrom(old, defence, hostile, Date.now())));
  if (movedOver !== null) console.log(`Amygdala: moved ${movedOver} cue(s) over from the older learning rules (the old files are backed up in data/${store}/before-amygdala).`);
  // With the amygdala left out of the brain (--regions), nothing would be learned: every reader goes back to its old source.
  const fearSettings = !brainArgs.regions || brainArgs.regions.includes("amygdala") ? amygdalaSettings : { ...amygdalaSettings, readers: NO_READERS };
  const amygdala = playerAmygdala({
    bot,
    store: associations,
    settings: fearSettings,
    innateThreats: defence.innateThreats,
    innateHurts: reflexes.innateHurts,
    innateBadFoods: medulla.innateBadFoods,
    gut,
    pain,
    threats: threatRecord,
    memory,
    hostile,
    area: () => view.place?.area ?? null,
    neverHurts,
    vicariousHarms: (now) => senses.peerHarms?.(now) ?? [],
  });
  // The body notes its own movements for the cerebellum from here on, and asks it what to expect of each.
  keepMovements(bot);
  setLearnedExpectations(bot, cerebellum.expects);
  setKnownHurts(bot, amygdala.knowsHurt);
  setKnownBadFoods(bot, amygdala.knowsBadFood);
  const threats = createThreatSense(bot, {
    fear: amygdala.fear,
    ...(amygdala.dread ? { dread: amygdala.dread } : {}),
    // Harm that usually follows a sign about now makes the threat it comes from "coming".
    due: cerebellum.due,
    settings: defence,
    bravery: brainstem.bravery,
    // A desperate need lets a threat a little closer before the body runs (the hard reflexes are not touched).
    flightScale: () => 1 - COMPETE.flightOff * (view.signals[DESPERATE_SIGNAL]?.value ?? 0),
    record: threatRecord,
    ...(defence.reachCheck > 0 ? { routes: createRouteChecks(createRouteQueries(bot)) } : {}),
    locomotion,
    log: (msg) => console.log(`    ${msg}`),
  });
  const processedClaimKeys = new Set<string>();
  let leg: SearchLeg | undefined;
  let material: MaterialLeg | undefined;
  const materialMode = process.env.FAMILIAR_MATERIAL_DECISIONS ?? "shadow";
  const materialProgress = createPositionProgress();
  const ctx: MinecraftCtx = {
    materialLeg(phase, to, live, subject, item) {
      const target = "pos:" + [to.x, to.y, to.z].map(Math.floor).join(",");
      const next = { phase, target, live, item, subject: subject ?? target, startedAt: Date.now() };
      material = next;
      return () => { if (material === next) material = undefined; };
    },
    searchLeg(to, found) {
      const target = "pos:" + [to.x, to.y, to.z].map(Math.floor).join(",");
      const next = { target, startedAt: Date.now(), found };
      leg = next;
      return () => { if (leg === next) leg = undefined; };
    },
    bot,
    base,
    locomotion,
    progress(subject) {
      const now = Date.now();
      persistence.progress(now);
      work.progress(now, subject);
    },
    pain,
    gut,
    threats,
    lastHurt: () => bodyEvents.lastHurt(),
    wants: () => stockTargets(view) ?? workspace.goal()?.wants ?? [],
    order: request => demand.setOrder(request),
    shortage(item, live) {
      const data = minecraftDataOf(view.state);
      if (!data) return;
      const inv = live ? countByName(bot.inventory.items()) : data.self.inventory;
      const targets = live ? demand.derive(data, view.goal, Date.now(), inv) : stockTargets(view);
      const missing = targets && requirement(targets, inv, item)?.missing;
      if (live && missing === undefined && requirement(stockTargets(view) ?? [], inv, item)) return 0;
      return missing;
    },
    promisedGift: recipient => bonds.pendingObligationsOf(server.name, Date.now())
      .filter(c => c.promisee === recipient && (c.topic === "share" || c.topic === "food" || c.topic === "log" || Object.hasOwn(bot.registry.itemsByName, c.topic)))
      .sort((a,b) => a.dueAt - b.dueAt)[0],
    onGiftCollected(recipient, id, topic) {
      if (id === null) bonds.recordAct(recipient, "shared", Date.now());
      else confirmGift(bonds, server.name, recipient, id, topic, Date.now());
    },
    chests: believedChests,
    recipes,
    transforms,
    ballistics,
    senses,
    huntingGrounds: (kinds) => (mapRoutes ? mapRoutes.huntingGrounds(bot.entity.position, kinds) : []),
    // Looking is kept within reach of home: further by day than by night (no home yet: no leash).
    ...(mapRoutes ? {
      discovered: (kind, at) => mapRoutes.discovered(bot.entity.position, kind, at),
      depleted: mapRoutes.depleted,
      missedSearch: mapRoutes.missed,
      whereToLook(kind, preview) {
        const home = homeOf(base);
        return mapRoutes.whereToLook(bot.entity.position, kind,
          home ? { home, reach: bot.time.isDay ? LOOK_REACH.day : LOOK_REACH.night } : null, Date.now(), preview);
      },
    } : {}),
    provisionTarget: (needName) => view.needs?.readings.find((r) => r.name === needName)?.target,
    onExchangeCompleted: (partnerName, gaveItem, receivedItem) => {
      const now = Date.now();
      bonds.fulfillRestitution(server.name, gaveItem, now, partnerName) ?? bonds.fulfillPromise(server.name, gaveItem, now, partnerName);
      rememberSocial(memory, view.state, server.name, `gave ${gaveItem} to`, partnerName, true, now);
      bonds.recordAct(partnerName, "shared", now);
      if (receivedItem) {
        bonds.fulfillRestitution(partnerName, receivedItem, now, server.name) ?? bonds.fulfillPromise(partnerName, receivedItem, now, server.name);
        rememberSocial(memory, view.state, partnerName, `gave ${receivedItem} to`, server.name, true, now);
        bonds.recordAct(partnerName, "received", now);
      }
    },
    level: (signal) => view.signals[signal]?.value ?? 0,
    log: (msg) => console.log(`    ${msg}`),
  };
  const work = ongoingWork(skills, ctx, () => material, (subject, now) =>
    senses.changed(now).reverse().find(c => posId(c.position) === subject));
  const demand = createMaterialDemand(ctx, skills, bonds, server.name);
  const saveTrackExtras = overrides.extendCtx
    ? await overrides.extendCtx(ctx, {
        botName: server.name,
        stateData: () => (view.state.data as unknown as MinecraftStateData | undefined) ?? null,
        bonds,
        recipes,
        transforms,
        map,
        wants: ctx.wants,
      })
    : undefined;
  const storage = { chests: believedChests, baseChest: base.chest ? posId(base.chest) : null, recipes, transforms };
  syncAdoptedBase = () => {
    const next = baseSig();
    if (next === savedBaseSig) return;
    savedBaseSig = next;
    storage.baseChest = base.chest ? posId(base.chest) : null;
    namePlaces();
    void saveBase(base, baseFileFor(store)).catch(() => {});
  };
  const cingulateRead = cingulate.gather > 0 && (!brainArgs.regions || brainArgs.regions.includes("cingulate"));
  const leaveStrength = cingulateRead ? cingulate.readers.patience : 0;
  const persistence = createPersistence({
    patience: () => patienceOf(view, patience),
    chanceOf: (skill) => chanceOfPayoff(scorebook.get(situationOf(view.state), skill)),
    strength: patience.persistence,
    // The clock starts from how long the skill usually takes, once the cerebellum knows.
    baseOf: cerebellum.giveUpBaseMs,
    mostBaseMs: cerebellum.mostBaseMs,
    // The cingulate's word, as far as this reader goes by it: paying worse than the background loosens the hold and shortens
    // the clock, and a verdict to leave ends the streak (for a skill that uses the body, awake: rest is not an activity to leave).
    ...(leaveStrength > 0
      ? {
          leaveOf: () => leaveStrength * (view.trouble?.leave ?? 0),
          leaveIt: () => view.trouble?.verdict === "leave it" && !asleep(view) && skills.find((s) => s.name === view.current?.skill)?.parts?.length !== 0,
          leaveAfterMs: LEAVE_IT.afterMs,
        }
      : {}),
  });
  // The striatum: the bot's habits, learned from who wins and how it ends.
  const habits = createHabits(await loadHabits(habitsFile(store)));
  // The planner's notes: its working memory between plans.
  const frontopolarRead = frontopolar.arbitrate > 0 && (!brainArgs.regions || brainArgs.regions.includes("frontopolar"));
  const notes = await loadNotes(notesFile(store));
  const refractoryTracker = createRefractoryTracker();
  const skillCheck = decisionChecks(ctx);
  const striatum = createPlayerStriatum({
    habits, selection, skills, check: skillCheck,
    inhibited: (name, target, ws) => persistence.heldBack(name, Date.now()) ||
      refractoryTracker.isInhibited(name, target, { region: "striatum", layer: 0 }, stateFingerprintOf(ws.state), Date.now()),
    mismatch: cerebellumSettings.mismatch,
    trouble: cingulateRead ? cingulate.readers.habit : 0,
    deliberate: frontopolarRead ? frontopolar.readers.habit : 0,
    log: (msg) => console.log(`    ${msg}`),
  });
  // Epistemic Juvenile Stage ("Childhood as Simulated Annealing"): continuous maturity in [0, 1] from real experience.
  const selfMaturity = () => {
    const m = developmentalMaturityOf(scorebook.totalRuns(), recipes.count(), learnedStore.activeCount());
    return Number.isFinite(m) ? Math.min(1, Math.max(0, m)) : 0;
  };
  const initialJuvenilePlasticity = 1 - selfMaturity();
  const effectivePersonality = {
    ...personality,
    learningRate: Math.min(0.5, Number((personality.learningRate * (1 + 0.5 * initialJuvenilePlasticity)).toFixed(3))),
    noveltyBonus: Math.min(1, Number((personality.noveltyBonus * (1 + 0.4 * initialJuvenilePlasticity)).toFixed(3))),
  };
  let lastBodySpokeAt = -Infinity;
  const tpjExtras: PlayerTpjExtras = { senses, maturity: selfMaturity };
  const whoIs = relationFrom(bonds);
  // Things a step lacked with no way known to get them (said to campmates while that is fresh).
  let mend: { action: { skill: string; target?: string }; until: number } | null = null;
  const noWayTo = new Map<string, number>();
  const languageExtras = {
    ...(map ? { map } : {}),
    lastSpokeAt: () => lastBodySpokeAt,
    toAskFor: () => [...noWayTo].filter(([item, at]) => Date.now() - at < ASK_WHILE_MS && !sources.of(item).length).map(([item]) => item),
  };
  const chainableSet = new Set(chainable.map((s) => s.name));
  const mirrorLearner = createMirrorLearner({
    chainableSkills: chainableSet,
    isValidCondition: (dw) => conditions.parse(dw) !== null,
    recordChain: (dw, links) => chains.finished(dw, [...links]),
    onReadyCheck: () => {
      if (cortex.chunks <= 0) return;
      const readyList = chains.ready();
      if (readyList.length === 0) return;
      for (const ready of readyList) {
        const made = learnedStore.add(ready, {
          name: "",
          description: `Observed routine (${ready.doneWhen}): ${ready.links.map((l) => `${l.skill}${l.target ? ` ${l.target}` : ""}`).join(", then ")}.`,
        });
        chains.made(ready, made.name);
      }
      void saveChains(chains, chainsFile(store)).catch(() => {});
    },
    seedSkillPrior: (skill, peerTrust, _now, wsNow) => {
      const sit = situationOf(wsNow.state);
      if (scorebook.get(sit, skill).runs === 0) {
        scorebook.learn(sit, skill, 0.25 * peerTrust, 0.2);
      }
    },
    maturity: selfMaturity,
  });
  const regions = createBrain(
    {
      ...(baseSkillSet.some(s => s.name === "harvest") && baseSkillSet.some(s => s.name === "collect_drops")
        ? { acquire: (item: string, missing: number) => acquisition(ctx, item, missing), sustaining: work.sustaining } : {}),
      amygdala: amygdala.options,
      cerebellum: {
        store: models,
        settings: cerebellumSettings,
        movements: ((own) => (ws, now) => [...own(ws, now), ...cerebellum.timings()])(playerMovements({ notes: () => takeMovements(bot), lastHurtAt: () => bodyEvents.lastHurt()?.at ?? null })),
        behind: () => locomotion.status().behind,
        notes: cerebellum.notes,
      },
      fearOfThing: amygdala.fearOfThing,
      engine,
      productiveDig: ws => material?.phase === "dig" && material.live() && work.requested(ws) &&
        work.sustaining(ws) && undisturbed(ws) && !bonds.pendingObligationsOf(server.name, ws.state.timestamp).length,
      planner,
      scorebook,
      novelty,
      personality: effectivePersonality,
      patience,
      noradrenaline,
      focus: focusSettings,
      brainstem,
      reflexes,
      medulla,
      posture: postureSettings,
      colliculus,
      defence,
      arousal,
      drives,
      targets,
      whyNoSleep: () => sleepProblem(ctx),
      knowledge: { isGameName, knows: (name) => overrides.knowsWays === true || known.has(name), sourcesOf: (item) => sources.of(item), noWayTo: (item) => void noWayTo.set(item, Date.now()), mend: () => (mend && Date.now() < mend.until ? mend.action : null) },
      ...(overrides.extraNotes ? { extraNotes: overrides.extraNotes } : {}),
      postureNotes: () => posture.notes(),
      justLearnedBadFoods: () => gut.justLearned(),
      sore: () => pain.sore(Date.now()),
      justLearnedHurts: () => pain.justLearned(),
      showPrimitives: brainArgs.primitives ?? false,
      sameTime: brainArgs.sameTime ?? false,
      focusNotes,
      attentionBudget: () => budgetNow,
      thalamus,
      selection,
      cortex,
      insula,
      cingulate,
      frontopolar,
      bonds,
      lexicon,
      oxytocin,
      tpj,
      tpjExtras,
      language,
      selfName: server.name,
      socialNeedsOptions: { stagedLunarFusion: overrides.stagedLunarFusion ?? false },
      languageExtras,
      contactWords,
      conditions,
      usualMs: cerebellum.usualMs,
      learned: playerLearned({
        scorebook,
        trusted: cerebellumSettings.trusted,
        amygdala: { store: associations, settings: fearSettings, area: () => view.place?.area ?? null },
        usualMs: cerebellum.usualMs,
        // Whether a condition can be read, and holds now: what a plan is checked by at any strength (a step whose "done when" cannot be read can never be judged finished).
        holds: (condition, ws) => conditions.parse(condition)?.holds(ws) ?? null,
        // The check's learned sources, read only while the check is on: how such steps have ended, and what the known way passes.
        ...(cortex.check > 0
          ? {
              steps: (skill, target, state) => stepRecord.get(stepKey(skill, kindOfTarget(target, state, () => scorebook.things()))),
              ...(mapRoutes ? { way: (target: string) => ((to) => (to ? mapRoutes.wayTo(bot.entity.position, to) : null))(positionOf(bot, target)) } : {}),
            }
          : {}),
      }),
      stepEnded: (step, how, ms, ws) => stepRecord.ended(stepKey(step.skill!, kindOfTarget(step.target, ws.state, () => scorebook.things())), how, ms),
      ...(map ? { usual: map } : {}),
      notes,
      chunks: { chains, targetAsKind, learned: learnedStore },
      striatum,
      skillCheck,
      ...(map ? { place: createPlaceKeeper({ map, trail: createTrail(), cellOf: cellReader.cellOf, barrier: cellReader.barrier, replay: memorySettings.replay, used: () => mapRoutes!.counts() }) } : {}),
      order: memorySettings.order,
      ...(mapRoutes ? { wayTo: (to: Place) => mapRoutes.wayTo(bot.entity.position, to) } : {}),
      memory,
      persistence,
      storage,
      skills,
      ctx,
    },
    brainArgs.regions,
  );
  const initialMemories = memory.entries().memories.length;
  const logPath = defaultLogPath((server.name || ROLE).toLowerCase());
  console.log(`Regions: ${regions.map((r) => r.name).join(", ")}. Engine: ${engine?.name ?? "local"}. Planner: ${planner.name}.`);
  console.log(`Personality: resting DA ${personality.restingDA}, learning step ${personality.learningRate}, novelty bonus ${personality.noveltyBonus}, wasted effort ${personality.wastedEffort}, situation worth ${personality.situationWorth}, wanting ${personality.wanting}.`);
  console.log(
    `Patience: resting ${patience.resting}, time constant ${patience.timeConstantSeconds}s, effects: persistence ${patience.persistence}, horizon ${patience.horizon}, brake ${patience.brake}.`,
  );
  console.log(
    `Alarm: gain ${noradrenaline.alarmGain}, fades in ${noradrenaline.alarmDecaySeconds}s. Search: resting ${noradrenaline.searchResting}. Memories: ${initialMemories} remembered.`,
  );
  console.log(`Focus: resting ${focusSettings.resting}, trust in remembered things halves every ${focusSettings.trustHalfLifeMinutes} min.`);
  console.log(`Colliculus: threshold ${colliculus.threshold}, scanning ${colliculus.scanning}.`);
  console.log(`Thalamus: ${thalamus.gate > 0 ? `gate on (instinct is told up to ${thalamus.limits.instinct ?? "?"} characters, the planner ${thalamus.limits.prefrontal ?? "?"})` : "gate off (the deciding layers are told the nearest few of each kind)"}, field of view ${thalamus.fieldOfView > 0 ? "on (they are told only what is seen or heard)" : "off"}.`);
  console.log(`Defence: innate threats ${defence.innateThreats === "game" ? "the game's hostile flag" : `[${defence.innateThreats.join(", ")}]`}, ${Object.keys(threatRecord.entries()).length} kinds learned about, route checks ${defence.reachCheck > 0 ? "on" : "off"}.`);
  console.log(`Amygdala: ${associations.keys().length} cues held; readers ${Object.entries(fearSettings.readers).map(([reader, strength]) => `${reader} ${strength}`).join(", ")}.`);
  const reading = READERS.filter((r) => cerebellumSettings[r] > 0);
  console.log(`Cerebellum: ${models.ids().length} models held; ${reading.length ? `read for ${reading.join(", ")}` : "in shadow (every reader on its fixed rule)"}.`);
  console.log(`Brainstem: bravery ${brainstem.bravery}, reflex gains ${brainstem.gains}, hold-back ${brainstem.holdBack}.`);
  console.log(`Selection: body first ${selection.bodyFirst}, wait ${selection.wait}, channels ${selection.channels > 0 ? "on" : "off"}, habits ${selection.habits} (${Object.values(habits.entries()).reduce((n, skills) => n + Object.keys(skills).length, 0)} known, blind ${selection.habit.blind}).`);
  console.log(`Insula: feeling ${insula.feeling}, uneasy ${insula.uneasy}, mood ${insula.mood}; the deciding layers are told ${insula.feeling > 0 && insula.tell >= 1 ? "the feeling line alone" : insula.feeling > 0 && insula.tell > 0 ? "the feeling line and the numbers" : "the numbers alone"}.`);
  const cingulateReaders = Object.entries(cingulate.readers).filter(([, strength]) => strength > 0).map(([reader, strength]) => `${reader} ${strength}`);
  console.log(`Cingulate: gather ${cingulate.gather}, control ${cingulate.control}, leave ${cingulate.leave}, changeable ${cingulate.changeable}, inward ${cingulate.inward}, a planner budget of ${cingulate.callBudget} units a minute; ${cingulateReaders.length ? `read by ${cingulateReaders.join(", ")}` : "in shadow (no reader goes by it)"}.`);
  console.log(`Cortex: motor ${cortex.motor}, conditions ${cortex.conditions}, graded hold-backs ${cortex.holdBack}, goal channel ${cortex.goalGate}, sensory ${cortex.sensory}, notes ${cortex.notes > 0 ? `on (${notes.list().length} held)` : "off"}, chunks ${cortex.chunks > 0 ? `on (${chains.entries().length} chains noted)` : "off"}, what it has learned shown ${cortex.worth}, goal stack ${cortex.stack}, veto ${cortex.veto}, poor plans sent back ${cortex.check} (${Object.keys(stepRecord.entries()).length} kinds of step on record).`);
  console.log(`Arousal: resting ${arousal.resting}, bedtime ${arousal.bedtime}, wake threshold ${arousal.wakeThreshold}, gate ${arousal.gate}.`);
  const languageReaders = Object.entries(language.readers).filter(([, strength]) => strength > 0).map(([reader, strength]) => `${reader} ${strength}`);
  console.log(`Language: wernicke ${language.wernicke}, broca ${language.broca}, inner speech ${language.innerSpeech}, grounding ${language.grounding} (${lexicon.groundedCount()} grounded words); ${languageReaders.length ? `read by ${languageReaders.join(", ")}` : "in shadow (no reader goes by it)"}.`);
  console.log(`Recipes: ${recipes.count()} discovered (${recipes.list().map((r) => r.output).join(", ") || "none yet — will discover via tinker"}).`);
  console.log(`Thermal transforms: ${transforms.count()} discovered (${transforms.list().map((t) => `${t.input}->${t.output}`).join(", ") || "none yet — will discover via smelt"}).`);
  if (learned.skills.length || learned.retired.length) console.log(`Learned skills: ${learned.skills.map((s) => s.name).join(", ") || "none in use"}${learned.retired.length ? `; retired: ${learned.retired.map((s) => s.name).join(", ")}` : ""}.`);
  console.log(`Logging to ${logPath}`);

  const pendingEvents: SkillEvent[] = [];
  /** The run under way, as it began: what it was aimed at and what was carried then. */
  let runBegan: { skill: string; carried: Record<string, number> } | null = null;
  // A way that has worked and now gave nothing is thought about: the planner is asked why, with the tries side by side.
  // Its answer is kept only as a fact later tries can test (`Sources.explain`), and what it says to do is done when that fact is so.
  const askedWhy = new Map<string, number>();
  const carriedNow = (item: string) => bot.inventory.items().reduce((n, i) => n + (i.name === item ? i.count : 0), 0);
  /**
   * Does what an explanation says to do, and judges the explanation by whether doing it gets the thing:
   * only what is gained while that very ability runs counts (the thing got some other way in the meantime says nothing).
   * One that is not done in time counts against the thought.
   */
  let testing: { way: LetDown; so: { skill: string; target?: string }; had: number | null; timer: NodeJS.Timeout } | null = null;
  const judged = (recovered: boolean, how: string) => {
    if (!testing) return;
    const { way, so, timer } = testing;
    clearTimeout(timer);
    testing = null;
    mend = null;
    sources.bornOut(way.item, way.skill, way.kind, recovered);
    console.log(`  thought tested: ${so.skill}${so.target ? ` (${so.target})` : ""} ${recovered ? `got the ${way.item}: it holds` : `${how}: it counts against the thought`}`);
  };
  const actOn = (way: LetDown, so: { skill: string; target?: string } | undefined) => {
    if (!so || testing) return;
    mend = { action: so, until: Date.now() + MEND_WITHIN_MS };
    testing = { way, so, had: null, timer: setTimeout(() => judged(false, "was not done in time"), MEND_WITHIN_MS).unref() };
  };
  /** Told of every run's start and end: the run of the ability under test is where the thing has to come from. */
  const testedBy = (event: SkillEvent) => {
    if (!testing || event.skill !== testing.so.skill) return;
    if (event.type === "started") testing.had = carriedNow(testing.way.item);
    else if (testing.had !== null) judged(carriedNow(testing.way.item) > testing.had, `did not get the ${testing.way.item}`);
  };
  const thinkWhy = (way: LetDown, facts: string[]) => {
    const key = `${way.skill} ${way.kind ?? ""} ${way.item}`;
    // A fact may be thought again with another thing to do about it, but not a third time.
    const mayBe = [...new Set(way.tries.filter((t) => !t.gave).flatMap((t) => t.facts))].filter((fact) => way.ruledOut.filter((r) => r.because === fact).length < 2);
    if (!planner.explain || planner.coolingDown?.() || !mayBe.length || Date.now() - (askedWhy.get(key) ?? 0) < WHY_AGAIN_MS) return;
    askedWhy.set(key, Date.now());
    const said = `${way.skill}${way.kind ? ` at ${way.kind}` : ""} gives ${way.item}`;
    console.log(`  let down: ${said} gave nothing (${facts.join("; ")}); thinking why`);
    void planner
      .explain({ way: said, tries: way.tries, abilities: skills.filter((s) => !s.reflexOnly && !s.primitive && !s.risky).map((s) => `${s.name} (${s.description})`), mayBe, ruledOut: way.ruledOut.map((r) => `${r.because}${r.so ? `, and doing ${r.so} about it` : ""}`) })
      .then((thought) => {
        const so = thought.so && skills.some((s) => s.name === thought.so!.skill && !s.reflexOnly && !s.risky) ? { skill: thought.so.skill, ...(thought.so.target ? { target: thought.so.target } : {}) } : undefined;
        const kept = sources.explain(way.item, way.skill, way.kind, { because: thought.because, why: thought.why, ...(so ? { so } : {}) });
        console.log(`  thought (${kept ? "kept, to be tested" : "not kept: its fact is in no try that gave nothing"}): because "${thought.because}"${so ? `, so ${so.skill}${so.target ? ` (${so.target})` : ""}` : ""} — ${thought.why}`);
        if (kept && facts.includes(thought.because)) actOn(way, so);
      })
      .catch((error: unknown) => console.log(`  thinking why failed: ${error instanceof Error ? error.message : String(error)}`));
  };

  let lookedAroundAt = -Infinity;
  /** The region whose proposal is starting a skill right now, and the one that started the skill now running. */
  let startingBy: string | undefined;
  const currentFingerprint = (): string => {
    const wsState = workspace.viewFor("arbiter").state;
    if (wsState && wsState.timestamp > 0) return stateFingerprintOf(wsState);
    const p = bot.entity?.position;
    return p ? `${Math.floor(p.x)},${Math.floor(p.y)},${Math.floor(p.z)}|` : "unknown";
  };
  let runningBy: string | undefined;
  const onEvent = (event: SkillEvent) => {
    work.event(view, event);
    // Every event of a run says who started it (the chunks leave out what a reflex did).
    if (event.type === "started") runningBy = startingBy;
    if (runningBy !== undefined) event.by = runningBy;
    if (event.type === "done" && typeof event.changes?.targetAt === "string" && typeof event.changes?.targetBlock === "string") {
      const placedPos = positionOf(bot, `pos:${event.changes.targetAt}`)?.floored() ?? null;
      if (placedPos) {
        if (!base.chest && event.changes.targetBlock === "chest") {
          base.chest = placedPos;
          base.camp ??= placedPos;
          storage.baseChest = posId(placedPos);
          namePlaces();
        } else if (!base.chest && isHearth(event.changes.targetBlock)) {
          base.camp = placedPos;
          namePlaces();
        }
        if (!base.bed && event.changes.targetBlock.endsWith("_bed")) {
          base.bed = placedPos;
          base.camp ??= placedPos;
          namePlaces();
        }
      }
    }
    testedBy(event);
    // What a run gave is learned as a way to get it, when the skill itself says what it worked on (a thing picked up on the way while doing something else is no way to get it).
    if (!event.alongside) {
      const carried: Record<string, number> = {};
      for (const item of bot.inventory.items()) carried[item.name] = (carried[item.name] ?? 0) + item.count;
      if (event.type === "started") runBegan = { skill: event.skill, carried };
      else if (runBegan?.skill === event.skill) {
        const said = Object.values(event.changes ?? {}).find((v): v is string => typeof v === "string" && isGameName(v));
        // What the run gave is what the skill says it gave, when it says (`changes.gained`); else all that was gained while it ran.
        const itsOwn = event.changes?.gained;
        const got = gained(runBegan.carried, carried).filter((item) => !itsOwn || typeof itsOwn !== "object" || ((itsOwn as Record<string, number>)[item] ?? 0) > 0);
        // (Told of every finished run, also one that gave nothing: a source is what gives a thing more often than not.)
        // A run cut short that had already given something (its step was finished by what it gave) is learned from by the kind it was aimed at.

        const aimed = event.type === "interrupted" && got.length ? event.target?.match(/^nearest:(.+)$/)?.[1] : undefined;
        const kind = said && event.type === "done" ? said : aimed && isGameName(aimed) ? aimed : undefined;
        if (kind) {
          const facts = circumstances(bot);
          const letDown = sources.gave(event.skill, kind, got, facts);
          // A way that gave nothing: foretold by its explanation, what that says to do is due (and is its test); else it is thought about.
          for (const way of letDown) way.foretoldBy ? actOn(way, way.foretoldBy.so) : thinkWhy(way, facts);
        }
        runBegan = null;
      }
    }
    workspace.addEvent(event);
    persistence.observe(event);
    refractoryTracker.recordEvent(event, currentFingerprint(), event.timestamp);
    syncAdoptedBase();
    recordEvent(event);
  };
  // Both channels can teach recipes or speak. Only main actions affect rewards and persistence.
  const recordEvent = (event: SkillEvent) => {
    if (event.skill === "tinker" && event.type === "done") {
      void saveKnownRecipes(recipes, knownRecipesFile(store)).catch(() => {});
    }
    if (event.skill === "smelt" && event.type === "done") {
      void saveKnownTransforms(transforms, knownTransformsFile(store)).catch(() => {});
    }
    if (event.skill === "speak" && (event.type === "started" || event.type === "done")) {
      lastBodySpokeAt = Math.max(lastBodySpokeAt, event.timestamp);
    }
    // The head can finish turning alongside the main skill. Acknowledge
    // that look to joint attention without rewarding or ending the main task.
    if (event.alongside && event.skill === "look_at" && event.type === "done") {
      const target = event.aimedAt ?? event.target;
      if (target) tpjExtras.lastSideLook = { target, at: event.timestamp };
    }
    pendingEvents.push(event);
    const changes = formatChanges(event);
    console.log(`  ${formatSkillEvent(event)}${changes ? `  [${changes}]` : ""}`);
  };
  const executor = createSkillExecutor({ skills, ctx, onEvent, onSideEvent: recordEvent, defaultTimeoutMs: persistence.backstopMs() });
  teach = { learn: (skill) => executor.learn(skill as Skill<unknown>), forget: (name) => executor.forget(name) };
  const alarm = () => view.signals[ALARM_SIGNAL]?.value ?? 0;
  let lastReward = 0;
  let lastState: State | null = null;
  let lastNeeds: NeedReading[] = [];
  let lastInterrupt = 0;
  /** Where the body has lately been, for whether it is covering ground. */
  const trail = createGroundTrail();
  const positionProgress = createPositionProgress();
  let advanced: boolean | null = null;
  const searchMode = process.env.FAMILIAR_SEARCH_DECISIONS ?? "shadow";
  let lastRequest = 0;
  let commitmentReason = "";
  const checks: CommitmentChecks = {
    report: reason => { commitmentReason = reason; },
    pending: () => bonds.pendingObligationsOf(server.name, Date.now()).length > 0,
    expected: subject => work.expected(subject, Date.now()),
    requested(live) {
      if (!live) return work.requested(view);
      const data = minecraftDataOf(view.state);
      if (!data) return false;
      const inventory = countByName(bot.inventory.items());
      return work.requested(view, demand.derive(data, view.goal, Date.now(), inventory), inventory);
    },
  };
  const skipCommitted = process.env.FAMILIAR_SKIP_COMMITTED !== "0";
  /** The skill that was running when this tick's state was read. */
  let runningAtTick: string | undefined;
  /**
   * Every tick: gives up on the running skill if its time is up (a reward restarts its clock);
   * otherwise starts the chosen skill unless it is the one already running. An alarm interrupt
   * stops the running skill when nothing new takes its place.
   */
  async function act(action: Action, by: Candidate | null = null): Promise<void> {
    const now = Date.now();
    startingBy = by?.region;
    // The command from above, once per tick: how fast and how carefully to travel.
    locomotion.setDrive(driveFrom(view.signals, locomotionSettings, { dopamine: personality.restingDA, focus: focusSettings.resting }));
    const reward = view.signals[REWARD_SIGNAL];
    if (advanced === null && reward && reward.at !== lastReward && reward.value > 0) persistence.progress(now);
    lastReward = reward?.at ?? lastReward;
    // So does a need easing or ground covered: the skill is getting somewhere.
    const needs = needsNow(view, drives);
    // (Ground covered is new ground: where the body has not been in the last while, whichever skill took it there.)
    if (advanced ?? (lastState && madeProgress(lastState, view.state, lastNeeds, needs, trail))) persistence.progress(now);
    lastState = view.state;
    lastNeeds = needs;
    // Asleep and undisturbed is the skill working, however long the night: its clock restarts.
    if ((view.signals[UPPER_PAUSED_SIGNAL]?.value ?? 0) > 0) persistence.progress(now);
    // A timeout on the old task must never consume the tick needed to escape.
    const gaveUp = by?.urgency === 1 && !isDoing(executor.current(), action) ? null : persistence.giveUpReason(now);
    if (gaveUp) return executor.abandon(gaveUp);
    const interrupt = view.signals[INTERRUPT_SIGNAL];
    const interrupted = interrupt !== undefined && interrupt.at !== lastInterrupt && interrupt.value > 0;
    lastInterrupt = interrupt?.at ?? lastInterrupt;
    // A hard reflex keeping its own skill going is never stopped by the fright that came with it.
    const savingItself = (view.signals[REFLEX_SIGNAL]?.value ?? 0) >= 1 && "skill" in action;
    if (!savingItself && by?.urgency !== 1 && !interrupted) {
      const stop = work.stop(view);
      if (stop && (!("skill" in action) || isDoing(executor.current(), action))) return executor.interrupt();
      if ("skill" in action && !isDoing(executor.current(), action) && work.gate(view, action, true))
        return stop ? executor.interrupt() : undefined;
    }
    if (!("skill" in action) || isDoing(executor.current(), action)) return interrupted && !savingItself ? executor.interrupt() : undefined;
    // Never replay the start of a routine because a proposal changed an unused outer target.
    // A different goal, an urgent switch, or a changed first primitive still takes effect.
    const live = executor.current();
    if (activeStep && live?.skill === action.skill && live.startedAt === view.current?.startedAt &&
        by?.urgency !== 1 && !interrupted && undisturbed(view) && persistence.status(now)?.progress &&
        activeStep.goal === view.goal && view.goal) {
      const first = skills.find(s => s.name === action.skill)?.routine?.steps?.[0];
      if (first && sameWork(activeStep, view.goal, first, chainRun.aim(ctx, first.target)) &&
          !conditions.parse(view.goal.specs[view.goal.stepsDone]?.doneWhen)?.holds(view) &&
          skills.find(s => s.name === first.primitive)?.canRun(ctx, activeStep.step.target)) return;
    }
    // The choice was to keep going with a skill that has finished since the tick began: it is done, not due again.
    if (action.skill === runningAtTick && executor.current() === null) return;
    // A protective reflex cutting a skill short switches it off as a failure, naming the reflex and
    // the place, so the scorebook learns the skill cost something here (an interruption teaches nothing).
    const cutShort = cutShortReason(action.skill, executor.current()?.skill, REFLEX_SKILLS, bot.entity.position.floored());
    if (cutShort) await executor.abandon(cutShort);
    await executor.start(action.skill, action.target);
  }

  const fileLogger = createLogger(logPath);
  const fullTrace = brainArgs.manual || fullTraceFor(server.name);
  let cursorAtTick: ReturnType<typeof inventoryCursor>;
  const fileTick = recordTicks(fullTrace, server.name, engine, planner, {
    runs: scorebook.totalRuns(), skills: learnedStore.activeCount(), recipes: recipes.count(), memories: initialMemories,
  }, contactWords);
  const firstSeen = createFirstSeenTracker();
  const defenceWatch = createDefenceWatch();
  let loggedDeaths = 0;
  let diedDefending: ReturnType<typeof defenceWatch.recent> | null = null;
  /**
   * The cost of tunable defence, made visible: if the bot dies soon after a soft defence reflex
   * was held back or outvoted with a threat close, say so loudly, with the gain and what won.
   */
  const overruledDefence = (entry: TickLog) => {
    const fired = ((entry.regions.find((r) => r.region === "reflex")?.trace?.rules as FiredReflex[] | undefined) ?? []).filter((f) => DEFENCE_REFLEXES.includes(f.rule));
    const winnerSkill = entry.winner && "skill" in entry.winner.action ? entry.winner.action.skill : null;
    const died = deaths > loggedDeaths;
    loggedDeaths = deaths;
    // A death is reported with what the defence circuit was doing in the 5 seconds before it.
    if (died) diedDefending = defenceWatch.recent(entry.timestamp);
    const moment = defenceMoment(entry.state);
    return defenceWatch.observe({
      now: entry.timestamp,
      fired: fired.map((f) => ({ rule: f.rule, skill: f.skill, gain: f.gain, urgency: f.urgency, heldBack: isHeldBack(entry.goal, f.rule, f.skill), won: entry.winner?.region === "reflex" && winnerSkill === f.skill })),
      winner: entry.winner && { region: entry.winner.region, skill: winnerSkill, urgency: entry.winner.urgency, reason: entry.winner.reason },
      threatClose: threatPresent(entry.state),
      died,
      ...(moment ? { defence: { mode: moment.mode, why: moment.why, threat: moment.threat as Record<string, unknown> | null } } : {}),
    });
  };
  let encoded = 0;
  let deaths = 0;
  bot.on("death", () => {
    deaths++;
  });
  const roster = process.env.FAMILIAR_GROUP_MEMBERS;
  const pacing = roster && !brainArgs.manual ? groupPacing(JSON.parse(roster)) : null;
  const loop = createBrainLoop({
    regions,
    workspace,
    // The basal ganglia decide what runs alongside too (a contest for each channel of the body).
    arbiter: createArbiter({ scorebook, personality: effectivePersonality, patience, persistence, skills, ctx, work, refractory: refractoryTracker, selection, cortex, sameTime: brainArgs.sameTime ?? false, onChoice: striatum.observe }),
    alongside: { onAction: (action: Action) => ("skill" in action ? executor.startAlongside(action.skill, action.target) : undefined) },
    getState: () => {
      const { x, y, z } = bot.entity.position.floored();
      // The state is no longer cut by the attention budget: the whole brain reads up to the encoder's own cap.
      // The budget is still worked out here, for the thalamus to cut what the deciding layers are told.
      budgetNow = budget();
      const limit = budgetNow.nearby;
      const current = executor.current();
      runningAtTick = current?.skill;
      const nowMs = Date.now();
      const storedContainers = Object.entries(chests.entries()).flatMap(([id, rec]) => {
        const pos = positionOf(bot, id);
        if (!pos) return [];
        const trust = focusSettings.sensesVsMemory > 0 ? trustOf(nowMs - rec.seenAt, trustHalfLifeMs) : 1;
        return trust > 0.05 ? [{ position: { x: pos.x, y: pos.y, z: pos.z }, trust, contents: rec.contents }] : [];
      });
      if (fullTrace) cursorAtTick = inventoryCursor(bot);
      const { state, beds } = encodeObservation(bot, encoded++, {
        base,
        current,
        deaths,
        lastHurt: bodyEvents.lastHurt(),
        sinceSleepMinutes: sleepClock.sinceSleepMinutes(),
        healing: bodyEvents.healing(),
        pushed: bodyEvents.pushed(),
        motion: bodyEvents.motion(),
        fallen: posture.fallen(),
        displaced: posture.displaced(),
        locomotion: (({ moving, pattern, gait, stuck }) => ({ moving, pattern, gait, stuck }))(locomotion.status()),
        senses,
        storedContainers,
        defence: threats.assess,
        // With a social sense, each player is known by what they are to this bot (its bond with them).
        ...(tpj.enabled > 0 ? { relationOf: (name: string | undefined) => whoIs(name, nowMs) } : {}),
        memory: feelingNear(memory, { x, y, z, dimension: bot.game.dimension }, nowMs),
      });
      const data = state.data as unknown as MinecraftStateData;
      const { nearby, self } = data;
      if (pacing) {
        const close = Object.values(bot.players).filter(p => p.username !== bot.username &&
          p.entity && bot.entity.position.distanceTo(p.entity.position) <= 24);
        pacing.observe(localPace(data, threatPresent(state) || alarm() > 0.28, bonds.nextPromiseDueAt(), nowMs),
          close.map(p => p.username));
      }
      const reserve = standingReserve(bot);
      if (reserve) self.reserve = reserve;
      self.demand = demand.derive(state.data as unknown as MinecraftStateData, null, nowMs, self.inventory);
      if (!base.chest) {
        const seenHearth = nearby.blocks.find((b) => isHearth(b.type) && (b.seen === true || b.dist <= 2));
        if (seenHearth) {
          const hearthPos = positionOf(bot, seenHearth.id)?.floored() ?? null;
          if (hearthPos && (!base.camp || !base.camp.equals(hearthPos))) {
            base.camp = hearthPos;
            namePlaces();
          }
        }
        const seenChest = nearby.blocks.find((b) => b.type === "chest" && (b.seen === true || b.dist <= 2));
        if (seenChest) {
          const chestPos = positionOf(bot, seenChest.id)?.floored() ?? null;
          if (chestPos) {
            base.chest = chestPos;
            base.camp ??= chestPos;
            storage.baseChest = posId(chestPos);
            namePlaces();
          }
        }
      }
      if (!base.bed) {
        if (nowMs - lastPeerBedRefreshMs > 5_000) {
          lastPeerBedRefreshMs = nowMs;
          void loadPeerClaimedBeds(baseFileFor(store))
            .then((beds) => {
              peerClaimedBeds = beds;
            })
            .catch(() => {});
        }
        for (const pos of beds) {
          if (pos.distanceTo(bot.entity.position) <= 2 || sightOf(bot, pos.offset(0.5, 0.5, 0.5)).seen) {
            const head = bedHeadOf(bot, pos);
            if (isBedOccupied(bot, head) || peerClaimedBeds.some((p) => sameBed(bot, head, p))) continue;
            base.bed = head;
            base.camp ??= head;
            namePlaces();
            break;
          }
        }
      }
      imitate(nearby, nowMs);
      syncAdoptedBase();
      if (focusSettings.attention > 0) {
        const hitLimit = [nearby.hazards, nearby.mobs, nearby.blocks, nearby.players].some((list) => list.length >= limit);
        swamped = attention.report(hitLimit, Date.now()) ?? swamped;
      }
      // (What this state shows is known before anything reads it.)
      known.add(namesIn(state));
      return state;
    },
    // Alarm shortens the time between ticks, down to the fastest the loop allows.
    intervalMs() {
      const normal = TICK_MS - (noradrenaline.focus > 0 ? alarm() : 0) * (TICK_MS - FASTEST_TICK_MS);
      return pacing?.interval(normal) ?? normal;
    },
    current: () => executor.current(),
    deferDecision(ws) {
      commitmentReason = "not-evaluated";
      const decline = (why: string) => { commitmentReason = why; return null; };
      work.observe(ws);
      if (work.stop(ws)) {
        advanced = false;
        return decline("work-ended");
      }
      const waypoint = ws.current?.skill === "look_for" ? leg : undefined;
      const run = activeStep ? { skill: activeStep.step.primitive, target: activeStep.step.target, startedAt: activeStep.since }
        : waypoint ? { skill: "go_to", ...waypoint } : ws.current;
      advanced = lastState ? positionProgress(lastState, ws.state, run) : null;
      if (!engine || !skipCommitted) return decline("disabled");
      if (activeStep) return decline("chain");
      if (!lastState) return decline("first-tick");
      if (pendingEvents.some(e => !e.alongside)) return decline("skill-event");
      if (material) {
        const moving = materialProgress(lastState, ws.state, { ...material, skill: "go_to" });
        return materialDecision(ws, lastState, () => executor.current(), material, () => material,
          moving === true, lastRequest, materialMode, work.equivalent, checks, advanced === true);
      }
      if (advanced === null || ws.current?.skill === "harvest") return decline("no-leg");
      if (!advanced) return decline("no-progress");
      if (!waypoint) return committedDecision(ws, lastState, () => executor.current(), undefined, undefined,
        { pending: checks.pending, report: checks.report });
      return searchDecision(ws, lastState, () => executor.current(), waypoint, () => leg, lastRequest, searchMode, checks);
    },
    onAction: act,
    isSignificantChange: (before, after) => isSignificantChange(before, after, !!pacing) || !!pacing?.wake(before, after),
    logger: {
      log(entry: TickLog) {
        const fast = entry.regions.find(r => r.region === "instinct");
        if (fast?.trace) {
          fast.trace.commitment = commitmentReason === "not-evaluated" && entry.regions.some(r => r.error)
            ? "region-error" : commitmentReason;
          if (commitmentReason === "demand-shadow") fast.trace.materialCandidate = true;
        }
        if (fast?.trace?.engine) lastRequest = entry.state.timestamp;
        mirrorLearner.observe(view);
        if (view.language?.comprehended?.length) {
          integrateComprehendedClaims(
            view.language.comprehended,
            {
              dimension: bot.game.dimension,
              selfY: Math.round(bot.entity.position.y),
              selfName: server.name,
              bonds,
              ...(map ? { map } : {}),
            },
            processedClaimKeys,
          );
        }
        const broken = bonds.expirePromises(entry.timestamp);
        if (pacing && fast?.trace) fast.trace.groupRate = pacing.rate();
        if (broken.length && fast?.trace) fast.trace.brokenPromises = broken.length;
        for (const debt of broken) {
          rememberSocial(memory, entry.state, debt.promisor, `broke a promise of ${debt.topic} to`, debt.promisee, false);
        }
        for (const v of map?.consumeVerifiedReports?.() ?? []) {
          bonds.recordEpistemicCheck(v.informant, v.verified, Date.now());
        }
        // Whatever the body has met is known from then on, by the game's own name for it.
        const around = entry.state.timestamp - lookedAroundAt >= 2000 ? ((lookedAroundAt = entry.state.timestamp), blockNamesAround(bot)) : [];
        const stored = Object.values(believedChests.entries()).flatMap((rec) => Object.keys(rec.contents));
        const made = recipes.list().flatMap((r) => [r.output, ...Object.keys(r.ingredients)]);
        const met = known.add([...around, ...stored, ...made]);
        if (met.length) console.log(`  came to know of: ${met.join(", ")}`);
        const seen = firstSeen(entry.state);
        const overruled = overruledDefence(entry);
        const before = diedDefending;
        diedDefending = null;
        const full: TickLog = { ...entry, skillEvents: pendingEvents.splice(0), ...(seen.length ? { firstSeen: seen } : {}), ...(overruled ? { defenceOverruledBeforeDeath: overruled } : {}), ...(before ? { defenceBeforeDeath: before } : {}) };
        fileLogger.log(fileTick(full, cursorAtTick));
        console.log(formatTick(full));
        if (before) console.error(`!! DIED. Defence in the 5 seconds before: ${before.length ? before.map((m) => `${(m.msAgo / 1000).toFixed(1)}s ago ${m.mode}`).join(", ") : "nothing recorded"}.`);
        if (overruled) {
          const how = overruled.heldBack ? "held back by the goal" : "outvoted";
          const winner = overruled.winner ? `${overruled.winner.region} → ${overruled.winner.skill ?? "keep going"} (urgency ${overruled.winner.urgency.toFixed(2)}: ${overruled.winner.reason})` : "nothing";
          console.error(`!! DIED WITH DEFENCE OVERRULED: ${overruled.rule} (${overruled.skill}) was ${how}, gain ${overruled.gain.toFixed(2)}, urgency ${overruled.urgency.toFixed(2)}. Won instead: ${winner}.`);
        }
      },
    },
  });

  const saveLearning = () => {
    namePlaces();
    return Promise.all([
      saveBase(base, baseFileFor(store)),
      saveScorebook(scorebook, scorebookFile(store)),
      saveNovelty(novelty, noveltyFile(store)),
      saveTargets(targets, targetsFile(store)),
      saveChests(chests, chestsFile(store)),
      saveHurts(pain.entries(), hurtsFile(store)),
      saveHurts(gut.entries(), badFoodsFile(store)),
      saveSurfaces(posture.surfaces.entries(), surfacesFile(store)),
      saveThreats(threatRecord.entries(), threatsFile(store)),
      saveHabits(habits.entries(), habitsFile(store)),
      saveNotes(notes, notesFile(store)),
      saveChains(chains, chainsFile(store)),
      saveSteps(stepRecord, stepsFile(store)),
      saveKnown(known, knownFile(store)),
      saveSources(sources, sourcesFile(store)),
      saveLearnedSkills(learnedStore.entries(), learnedSkillsFile(store)),
      saveBody({ sleptAtAge: sleepClock.sleptAtAge() }, bodyFile(store)),
      saveMemories(memory, memoriesFile(store)),
      saveAssociations(associations, associationsFile(store)),
      saveModels(models, modelsFile(store)),
      saveBonds(bonds, bondsFile(store)),
      saveLexicon(lexicon, lexiconFile(store)),
      saveKnownRecipes(recipes, knownRecipesFile(store)),
      saveKnownTransforms(transforms, knownTransformsFile(store)),
      saveBallistics(ballistics, ballisticsFile(store)),
      ...(saveTrackExtras ? [saveTrackExtras()] : []),
      ...(map ? [saveMap(map, mapFile(store))] : []),
    ]).catch((error) => console.error(`Could not save what the bot learned: ${error}`));
  };
  const saveTimer = setInterval(() => void saveLearning(), SAVE_LEARNING_MS);

  // --manual: skill commands typed on standard input start that skill at once, as if a region had
  // proposed it. With the deciding regions left out (--regions), only the reflexes can overrule it.
  const typed = brainArgs.manual ? createInterface({ input: process.stdin }) : null;
  if (typed) {
    typed.on("line", (line) => {
      const [verb, skill, target] = line.trim().split(/\s+/);
      if (verb === "do" && skill) void executor.start(skill, target);
      if (verb === "stop") void executor.interrupt();
    });
  }

  let stopping = false;
  async function shutdown(reason: string, exitCode: number): Promise<void> {
    if (stopping) return;
    stopping = true;
    console.log(`Stopping (${reason})...`);
    // Stop listening for typed commands, or the open input would keep the process alive.
    typed?.close();
    process.stdin.unref?.();
    await loop.stop();
    await executor.interrupt();
    clearInterval(saveTimer);
    await saveLearning();
    await fileLogger.close();
    bot.quit();
    process.exitCode = exitCode;
  }

  process.once("SIGINT", () => void shutdown("Ctrl+C", 0));
  bot.once("kicked", (why) => void shutdown(`kicked: ${JSON.stringify(why)}`, 1));
  bot.once("end", (why) => void shutdown(`disconnected: ${why}`, 1));
  bot.on("error", (error) => console.error(`Bot error: ${error.message}`));

  loop.start();
}
