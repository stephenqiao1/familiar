import type { OngoingWork } from "./ongoing-work.js";
import { bodyFirst, inHand, CONFLICT_SIGNAL, createBasalGanglia, createGoalChannel, createGoalStack, DEFAULT_SELECTION, heldBack, desperateEasesRestraint, HABIT_SIGNAL, refractory, runnable, share, type SelectionSettings, type Striatum, givenUp, holdForWant, learnedValue, restraint, restYields, standingChoice, stay, switching, urgeLoosensStay } from "@familiar/basal-ganglia";
export { patienceOf } from "@familiar/minecraft-brain";
export { createOldArbiter } from "./old-arbiter.js";
import { BURST_SIGNAL, createThalamusRegion, DEFAULT_THALAMUS, type ThalamusSettings } from "@familiar/region-thalamus";
import { createHypothalamusRegion, DEFAULT_DRIVES, describeDrives, pressing, STRESS_SIGNAL, UNMET_SIGNAL, type DriveSettings, type Need, type TargetMemory } from "@familiar/region-hypothalamus";
import { decisionChecks, isDoing, type Arbiter, type Candidate, type DecisionEngine, type Goal, type Lack, type NeedReading, type Planner, type Region, type Skill, type SkillCheck, type State, type Step, type Workspace } from "@familiar/contracts";
import { createCerebellumRegion, LARGE_MISMATCH, MISMATCH_SIGNAL, type CerebellumOptions } from "@familiar/region-cerebellum";
import { APPEAL_SIGNAL, createAmygdalaRegion, FEAR_SIGNAL, MATTERS_SIGNAL, NO_READERS, type AmygdalaOptions } from "@familiar/region-amygdala";
import { createMemoryRegion, memoryNotes, notableMemories, type MemoryStore, type Place, type PlaceKeeper } from "@familiar/memory";
import { compatibleItem, parseTarget, resourceName, DEFAULT_POSTURE, isAlreadyAtGoToTarget, menuSkills, type MinecraftCtx, type PostureNotes, type PostureSettings } from "@familiar/minecraft";
import {
  approachableThings,
  asleep,
  bodyNeeds,
  bodyOf,
  capabilityNeeds,
  conditionsNote,
  createCallCounter,
  createDriveWatch,
  createPlayerReflexes,
  unarmedEscape,
  createReliefIndex,
  curiosity,
  unknownIn,
  withoutUnknown,
  DEFAULT_DEFENCE,
  DEFAULT_MEDULLA,
  describeSituation,
  effortSpent,
  HABIT_YIELDS_AT,
  leaningOf,
  livesOf,
  medullaUrges,
  moved,
  needsNow,
  needWordsFor,
  newLife,
  partsOf,
  patienceOf,
  placeOf,
  playerBrainstem,
  playerCingulate,
  playerColliculus,
  playerDayTime,
  playerFocus,
  playerFrontopolar,
  playerInstinct,
  playerInsula,
  playerLanguage,
  playerMemories,
  playerNeeds,
  playerOxytocinMoment,
  playerReticular,
  playerRewards,
  playerSensory,
  playerThalamus,
  playerTpj,
  playerVitals,
  reflexNote,
  selectRoutines,
  socialNotes,
  minecraftDataOf,
  routineProblem,
  remainingWork,
  shortfall,
  stockTargets,
  type Acquire,
  followUp,
  followUpInputs,
  pickupSupersedes,
  unsafeForGathering,
  rememberedThings,
  RETREAT_GOAL,
  sayNeed,
  selectionInputs,
  situationOf,
  skillsToward,
  sleptThroughNight,
  socialNeeds,
  startleOf,
  stateFingerprintOf,
  stressOnOutlook,
  surpriseKept,
  TARGET_ADJUSTMENTS,
  thingsInView,
  threatLevel,
  troubleNote,
  wasDisplaced,
  watchedThings,
  withFeeling,
  withLanguage,
  withSocial,
  type DefenceSettings,
  type MedullaSettings,
  type PlayerLanguageExtras,
  type PlayerLearned,
  type PlayerTpjExtras,
  type ReflexSettings,
  type SelectionParts,
  type Storage,
} from "@familiar/minecraft-brain";
import {
  ALARM_SIGNAL,
  reliefOf,
  createDopamineRegion,
  createFocusRegion,
  createOxytocinRegion,
  DEFAULT_OXYTOCIN,
  justNoticed,
  type BondStore,
  type Cue,
  createNoradrenalineRegion,
  gettingNowhere,
  createPatienceRegion,
  FOCUS_SIGNAL,
  LOW_FOCUS,
  NEUTRAL_BUDGET,
  type AttentionBudget,
  INTERRUPT_SIGNAL,
  NORADRENALINE,
  PLANNER_OFFLINE_SIGNAL,
  PLANNER_WEIGHT_SIGNAL,
  planningHorizon,
  REPLAN_SIGNAL,
  RETHINK_INSTRUCTION,
  RETHINK_SIGNAL,
  SEARCH_SIGNAL,
  type DopaminePersonality,
  type OxytocinSettings,
  type RewardRule,
  type FocusSettings,
  type NoradrenalineSettings,
  type NoveltyMemory,
  type RewardMoment,
  type PatienceSettings,
  type Persistence,
  type Scorebook,
  type Thing,
} from "@familiar/neuromodulators";
import {
  ANALGESIA_SIGNAL,
  THREAT_SIGNAL,
  AROUSAL_SIGNAL,
  ORIENTING_SIGNAL,
  WARY_SIGNAL,
  createBrainstemRegion,
  createColliculusRegion,
  createMedullaRegion,
  createRateGate,
  createReflexGain,
  createReticularRegion,
  DEFAULT_AROUSAL,
  FRAZZLED_SIGNAL,
  QUIET_SIGNAL,
  UPPER_RATE_SIGNAL,
  type ArousalSettings,
  DEFAULT_COLLICULUS,
  FULL,
  HURT_SIGNAL,
  SICK_SIGNAL,
  LOADED_SIGNAL,
  STARTLE_SIGNAL,
  UPPER_PAUSED_SIGNAL,
  type BrainstemSettings,
  type ColliculusSettings,
} from "@familiar/region-brainstem";
import { areaOf, areaRegions, DEFAULT_CORTEX, NO_CONDITIONS, type Conditions, type CortexSettings } from "@familiar/neocortex";
import { createCingulateRegion, DEFAULT_CINGULATE, INWARD_SIGNAL, LEAVE_IT, rateScale, TRY_HARDER_AT, type CingulateSettings } from "@familiar/region-cingulate";
import { createFrontopolarRegion, DEFAULT_FRONTOPOLAR, DELIBERATE_YIELDS_AT, EXPLORE_SIGNAL, FRONTOPOLAR_WAKE_GAP_MS, type FrontopolarSettings } from "@familiar/region-frontopolar";
import { COMPREHENSION_SIGNAL, createLanguageRegion, DEFAULT_LANGUAGE, INNER_SPEECH_SIGNAL, LANGUAGE_WAKE_GAP_MS, type GroundedLexicon, type LanguageSettings } from "@familiar/region-language";
import { createTpjRegion, DEFAULT_TPJ, type RootLexicon, type TpjSettings } from "@familiar/region-tpj";
import { createInsulaRegion, DEFAULT_INSULA, told, type InsulaSettings } from "@familiar/region-insula";
import { createInstinctArea } from "@familiar/region-instinct";
import { createMotorArea, endsWithSkill, type Chunks, type MotorOptions, type Stuck } from "@familiar/region-motor";
import type { LearnedStore } from "./learned-skills.js";
import { createPrefrontalArea, withFaults, type Notes, type StepFault } from "@familiar/region-prefrontal";
import { createReflexRegion, REFLEX_SIGNAL } from "@familiar/region-reflex";
import { createSensoryArea, STRONG_SURPRISE, UNEXPECTED_SIGNAL, type Surprise, type UsualSource } from "@familiar/region-sensory";

/** A review looks back over this long: one day in the game. */
const DAY_MS = 20 * 60_000;
/** Alarm below this counts as calm enough to consolidate memories. */
const CALM_ALARM = 0.2;
/** The alarm level at which a reflex's gain is exactly 1 (0.6 + 0.8 × 0.5). */
const NEUTRAL_ALARM = 0.5;
/** Poll cadence used ONLY when a goal has uncheckable prose steps or trouble >= 0.3; suppressed during clean checkable Motor execution. */
const DEFAULT_PLANNER_MS = 45_000;
/** Slow background fallback heartbeat (5.5 min, inside 5–8 min window) while Motor executes checkable steps cleanly with trouble < 0.3. */
const DEFAULT_PLANNER_HEARTBEAT_MS = 330_000;
/** Trouble level below which 45s polling is suppressed while unfinished checkable steps are running on Motor. */
const QUIET_TROUBLE_BELOW = 0.3;
/** Minimum gap after a plan runs before goal-completion / null-goal wakes can fire again (prevents 0-step or errored plans from spinning). */
const GOAL_WAKE_GAP_MS = 5_000;
const USUAL_MS = {
  instinct: 500,
  planner: Math.max(5_000, Number(process.env.FAMILIAR_PLANNER_MS) || DEFAULT_PLANNER_MS),
  plannerHeartbeat: Math.max(
    5_000,
    Number(process.env.FAMILIAR_PLANNER_HEARTBEAT_MS) || DEFAULT_PLANNER_HEARTBEAT_MS,
  ),
};
/** The line the planner is given while the bot is over-aroused. */
const FRAZZLED_NOTE = "You are badly rattled right now: keep the plan short and simple, and put safety first.";
/** Fear at its strongest raises alarm to this, before any harm has come. */
const FEAR_ALARM = 0.5;
/** Control at its highest raises alarm to this: a call for alertness, not a fright. */
/** Trouble that passed before the planner's turn is still told for this long. */
const TOLD_WITHIN_MS = 30_000;
const CONTROL_ALARM = 0.2;
/** Control at its highest enlarges instinct's view by this share. */
const VIEW_GROWS = 0.3;
/** A full mismatch (a movement that went badly wrong) raises alarm to this: a small start, not a fright. */
const MISMATCH_ALARM = 0.2;
/** A thing that stood out this recently and a surprise are taken for the same event. */
const STOOD_OUT_MS = 1500;
/** Above this search level, more of the engine's options are offered. */
const WIDER_OPTIONS_ABOVE = 0.6;

/** What the brain needs to save skills for itself. */
export interface ChunkParts {
  chains: Chunks;
  /** A run's target written as a kind of thing (undefined: it has none; null: it cannot be written so). */
  targetAsKind(target: string | undefined, state: State): string | null | undefined;
  learned: Pick<LearnedStore, "taken" | "testOf" | "add" | "ran">;
}

/** What the regions are built from. */
export interface BrainParts<Ctx> {
  /** Compare nearby sources only on tracks that can both collect and harvest. */
  acquire?: Acquire;
  sustaining?: OngoingWork["sustaining"];
  /** Null keeps only local foreground decisions. The planner still runs on events. */
  engine: DecisionEngine | null;
  productiveDig?(ws: Workspace): boolean;
  /** Makes the prefrontal region's plans. */
  planner: Planner;
  /** What dopamine has learned about each skill in each situation. */
  scorebook: Scorebook;
  /** How many times the bot has met each kind of thing. */
  novelty: NoveltyMemory;
  /** This bot's dopamine temperament (from bots.json). */
  personality: DopaminePersonality;
  /** This bot's patience temperament (from bots.json). */
  patience: PatienceSettings;
  /** This bot's alarm and search temperament (from bots.json). */
  noradrenaline: NoradrenalineSettings;
  /** This bot's focus temperament (from bots.json). */
  focus: FocusSettings;
  /** This bot's brainstem temperament: bravery, and how strong each reflex-tuning part is (from bots.json). */
  brainstem: BrainstemSettings;
  /** This bot's protective reflexes (from bots.json). Default: all on, born knowing the usual five. */
  reflexes?: ReflexSettings;
  /** This bot's medulla: its upkeep urges and vital signs (from bots.json). Default: all on. */
  medulla?: MedullaSettings;
  /** This bot's posture: its balance, righting reflex and reaction to being moved (from bots.json). Default: all on. */
  posture?: PostureSettings;
  /** This bot's arousal: how it sleeps and wakes, and how far arousal reaches (from bots.json). Default: the usual. */
  arousal?: ArousalSettings;
  /** Why the bed skill cannot be started right now, in words (no bed in reach, it is day). Default: no reason given. */
  whyNoSleep?: () => string | null;
  /**
   * What the bot knows of, learned and not written in: which words are the game's names for things,
   * which of those it has met (seen, held, found stored or made), and the ways it has got a thing
   * by its own doing. A plan may name only what it knows, and what a step lacks is got by a known
   * way. Default: nothing is held back and nothing is got for a step.
   */
  knowledge?: { isGameName(word: string): boolean; knows(name: string): boolean; sourcesOf(item: string): { skill: string; kind?: string }[]; /** Told that a step lacks this thing and no way to get it is known (it is then said to campmates). */ noWayTo?(item: string): void; /** What a way that just let the bot down left to be done, by its explanation (picking up what was left lying). */ mend?(): { skill: string; target?: string } | null };
  /** Optional extra lines appended to Prefrontal's situation view (e.g. stage-specific ledger/civic notes). */
  extraNotes?: (ws: Workspace) => string[];
  /** This bot's drives: how its needs are read, look ahead, compete and wear it down (from bots.json). Default: all on. */
  drives?: DriveSettings;
  /** This bot's thalamus: what the deciding layers are told of the state (from bots.json). Default: everything in the budget, field of view on. */
  thalamus?: ThalamusSettings;
  /** What the bot has learned about how much is enough. Default: it learns nothing. */
  targets?: TargetMemory;
  /** This bot's defence: what it is born knowing about threats, and the strength of each part of the defence circuit (from bots.json). Default: all on. */
  defence?: DefenceSettings;
  /** What the posture system did since last asked (refusals, stance holds, falls, things learned), for the trace. Default: nothing. */
  postureNotes?: () => PostureNotes;
  /** This bot's colliculus: what makes something striking, and how easily it turns its head (from bots.json). Default: the usual weights, field of view off. */
  colliculus?: ColliculusSettings;
  /** The foods the bot has just learned are bad, for remembering. Default: it learns none. */
  justLearnedBadFoods?: () => string[];
  /** How sore the bot is right now (1 just after pulling away from pain, fading to 0). Default: never. */
  sore?: () => number;
  /** The block types the bot has just learned hurt, for remembering. Default: it learns none. */
  justLearnedHurts?: () => string[];
  /** The hippocampus's map and sense of place. Default: none. */
  place?: PlaceKeeper;
  /** Above 0, the hippocampus keeps the order of events and builds "leads to" facts. Default: 0. */
  order?: number;
  /** The amygdala: what it is offered and what it has learned; its settings say how far each reader takes its word. Default: none. */
  amygdala?: AmygdalaOptions;
  /** The cerebellum: the movements it is told of and the models it has learned. Default: none. */
  cerebellum?: CerebellumOptions;
  /** This bot's insula: how it feels, and what the deciding layers are told of that (from bots.json). Default: all on, the line beside the numbers. */
  insula?: InsulaSettings;
  /** This bot's cingulate: how trouble is gathered and weighed, and how far each reader takes it (from bots.json). Default: all on. */
  cingulate?: CingulateSettings;
  /** This bot's frontopolar cortex: paused-branch timekeeping, prospective cues, unchosen alternatives, and habit vs plan arbitration (from bots.json). Default: all on. */
  frontopolar?: FrontopolarSettings;
  /** Parochial partner bonds (`bonds.json`): when provided, activates `affiliation`, `oxytocin` and `tpj`. */
  bonds?: BondStore;
  /** Grounded lexicon (`lexicon.json`), updated by Wernicke's grounding (or TPJ fallback) as utterances are heard. */
  lexicon?: GroundedLexicon | RootLexicon;
  /** Oxytocin social-bonding temperament (from bots.json). */
  oxytocin?: OxytocinSettings;
  /** Temporoparietal junction settings (from bots.json). */
  tpj?: TpjSettings;
  /** Live developmental maturity + observed peer-action stream for TPJ and empathetic care. */
  tpjExtras?: PlayerTpjExtras;
  /** Broca's & Wernicke's language settings (from bots.json). Default: all on. */
  language?: LanguageSettings;
  /** Bot's own identity name for commitment obligations, third-party gossip, and self-filtering. */
  selfName?: string;
  /** Optional track-level social need flags (e.g. `{ stagedLunarFusion: true }` in `@familiar/track-staged`). */
  socialNeedsOptions?: { stagedLunarFusion?: boolean };
  /** Displaced spatial map reference for Broca's distant hazard/resource reports. */
  languageExtras?: PlayerLanguageExtras;
  contactWords?: "personal" | "social";
  /** This bot's cortex: the motor area, conditions, graded hold-backs and the goal channel (from bots.json). Default: all on. */
  cortex?: CortexSettings;
  /** The game side's vocabulary of conditions, for a step's "done when". Default: none, so no step is one the code can judge. */
  conditions?: Conditions;
  /** Chunks: the chains that have finished steps, how a run is written as a link, and the skills saved from them. Default: nothing is noted or saved. */
  chunks?: ChunkParts;
  /** The planner's notes (its working memory between plans). Default: it keeps none. */
  notes?: Notes;
  /** What is usual in each place, as the hippocampus's map has it, for the sensory area. Default: nothing is known, so only a broken expectation is a surprise. */
  usual?: UsualSource;
  /** What the bot has learned, for the prefrontal cortex: shown in a few lines (`cortex.worth`), and used to check and send back poor steps (`cortex.check`). Default: neither. */
  learned?: PlayerLearned;
  /** Told how each step the motor area carried out ended (for the record of steps). Default: nothing is told. */
  stepEnded?: MotorOptions["stepEnded"];
  /** How long a skill usually takes, in ms, as the cerebellum has learned (null: not known yet). Default: nothing is known. */
  usualMs?: (skill: string, now: number) => number | null;
  /** How feared a thing in the state is, 0 to 1, as the amygdala has learned (for the thalamus). Default: nothing is. */
  fearOfThing?: (kind: string, id: string) => number;
  /** For the planner: what lies on the known way from here to a place, in a few words. Default: nothing said. */
  wayTo?: (to: Place) => string | null;
  /** Offer the primitives (look_at, step_toward, ...) on the decision menu. Default: false. */
  showPrimitives?: boolean;
  /** A look may run alongside a skill that leaves the head free. Default: false. */
  sameTime?: boolean;
  /** This bot's basal ganglia settings (from bots.json). Default: all on. */
  selection?: SelectionSettings;
  /** The striatum, whose habits stand in for instinct. Default: none (no habits). */
  striatum?: Striatum;
  /** Shared with habit validation for this synchronous decision. */
  skillCheck?: SkillCheck<Ctx>;
  /** Extra notes for the focus log: remembered values used or rejected, attention warnings. Default: none. */
  focusNotes?: () => Record<string, unknown>;
  /** The attention budget for this tick: how many of each kind of nearby thing the deciding layers are told of, and how many memories the planner gets. Default: the neutral budget. */
  attentionBudget?: () => AttentionBudget;
  /** What the bot remembers of events and places. */
  memory: MemoryStore;
  /** The "should I quit?" step for the running skill; its status is logged with patience. */
  persistence: Persistence;
  /** What the bot remembers about its chests, for the planner. */
  storage: Storage;
  skills: Skill<Ctx>[];
  ctx: Ctx;
}

/**
 * Generic skill effect-contract validator for planned steps:
 * - Rejects `doneWhen` predicates requiring state changes the skill's `effects` contract says it cannot produce.
 * - Delegates skill-specific plan invariants to `skill.validateStep?.(ctx, target, doneWhen)`.
 */
export function checkSkillStepContract<Ctx>(
  skill: Skill<Ctx>,
  ctx: Ctx,
  target: string | undefined,
  doneWhen: string | undefined,
  inventory?: Record<string, number>,
): string | null {
  const hasDone = typeof doneWhen === "string" && doneWhen.trim().length > 0;
  if (skill.effects) {
    const fx = skill.effects;
    if (fx.terminates === false && !hasDone) {
      return `${skill.name} never finishes on its own, so a step using it without a valid time/recovery doneWhen will stall forever`;
    }
    if (hasDone) {
      if (fx.inventory === "none" && /\b(?:not\s+)?carrying\b/i.test(doneWhen!)) {
        return `${skill.name} does not add or remove inventory items, so "${doneWhen}" can never be caused by it`;
      }
      if (fx.inventory === "add" && /\bnot\s+carrying\b/i.test(doneWhen!)) {
        return `${skill.name} only adds items to inventory, so "${doneWhen}" can never be caused by it`;
      }
      if (fx.movesAgent === false && /\bwithin\b/i.test(doneWhen!)) {
        return `${skill.name} does not move you, so "${doneWhen}" can never be caused by it — use go_to/flee instead`;
      }
      if (fx.movesAgent === false && fx.world === false) {
        if (/\b(?:not\s+)?sees\b/i.test(doneWhen!)) {
          return `${skill.name} neither moves you nor changes the world, so "${doneWhen}" can never be caused by it — choose an ability that can change the situation`;
        }
        if (/\bneed\s+(?:food_stock|torches|tools|craftsmanship|having_enough|capability)\b/i.test(doneWhen!)) {
          return `${skill.name} is purely passive and cannot relieve "${doneWhen}" — act directly to gather or craft instead`;
        }
      }
    }
  }
  return routineProblem(skill.routine, doneWhen, inventory) ?? skill.validateStep?.(ctx, target, doneWhen) ?? null;
}

/** Check only the step that actually names this routine. Other work may be a prerequisite. */
function activeRoutineProblem<Ctx>(skills: Skill<Ctx>[], name: string, ws: Workspace) {
  const step = ws.goal?.specs[ws.goal.stepsDone];
  return step?.skill === name ? routineProblem(skills.find((s) => s.name === name)?.routine, step.doneWhen, minecraftDataOf(ws.state)?.self.inventory) : null;
}

/**
 * THE BRAIN: every region, in one list. Regions never call each other; they share the workspace,
 * and the arbiter picks among their proposals (urgency plus learned value; ties go to the faster layer).
 *
 * To add a region: write it (its own package, or a file), then add one line here.
 * To run without some regions (a lesion experiment): --regions reflex,instinct
 */
export function createBrain<Ctx>(parts: BrainParts<Ctx>, only?: string[]): Region[] {
  const { engine, scorebook, novelty, personality, patience, noradrenaline, focus, brainstem, memory, persistence, storage, skills, ctx } = parts;
  // The menu is read afresh each time: a skill the bot saves for itself is on it from then on.
  const menu = () => menuSkills(skills, parts.showPrimitives);
  const builtins = menu().filter((s) => !s.routine);
  const capabilities = new Set(builtins.map((s) => s.name));
  // With the brainstem lesioned (--regions), reflex gains stay at 1 and nothing is ever paused.
  const hasBrainstem = !only || only.includes("brainstem");
  const hasColliculus = !only || only.includes("colliculus");
  const alarmOf = (ws: Workspace) => ws.signals[ALARM_SIGNAL]?.value ?? 0;
  const medulla = parts.medulla ?? DEFAULT_MEDULLA;
  const posture = parts.posture ?? DEFAULT_POSTURE;
  const colliculus = parts.colliculus ?? DEFAULT_COLLICULUS;
  const defence = parts.defence ?? DEFAULT_DEFENCE;
  const reflexes = createPlayerReflexes(parts.reflexes, posture.righting, {
    ...defence, lean: hasColliculus && colliculus.fields > 0 && colliculus.elevation > 0 ? defence.lean : 0,
  });
  if (!engine && skills.some(s => s.name === "flee")) reflexes.push(unarmedEscape);
  // The background planner checks the current observation before foreground
  // regions run. A reflex signal here would still describe the preceding tick.
  const emergencies = !engine && (!only || only.includes("reflex"))
    ? reflexes.filter(rule => rule.kind === "hard") : [];
  const arousal = parts.arousal ?? DEFAULT_AROUSAL;
  const drives = parts.drives ?? DEFAULT_DRIVES;
  const thalamus = parts.thalamus ?? DEFAULT_THALAMUS;
  const selection = parts.selection ?? DEFAULT_SELECTION;
  const cortex = parts.cortex ?? DEFAULT_CORTEX;
  // The insula: with it left out (or off) there is no feeling, and the deciding layers are told the numbers alone.
  const insula = parts.insula ?? DEFAULT_INSULA;
  const hasInsula = insula.feeling > 0 && (!only || only.includes("insula"));
  const tell = told(hasInsula ? insula : { feeling: 0, tell: 0 });
  // The cingulate: with it left out (or its gathering off) no trouble is read.
  const cingulate = parts.cingulate ?? DEFAULT_CINGULATE;
  const hasCingulate = cingulate.gather > 0 && (!only || only.includes("cingulate"));
  // Only plans and reviews spend this budget. Without a reader there is no history to keep.
  const calls = createCallCounter();
  const planner = hasCingulate ? calls.planner(parts.planner) : parts.planner;
  // The frontopolar cortex: manages paused branches, prospective cues, unchosen alternatives and habit vs plan arbitration.
  const frontopolar = parts.frontopolar ?? DEFAULT_FRONTOPOLAR;
  const hasFrontopolar = (frontopolar.branch > 0 || frontopolar.prospective > 0 || frontopolar.alternative > 0 || frontopolar.arbitrate > 0) && (!only || only.includes("frontopolar"));
  const oxytocin = parts.oxytocin ?? DEFAULT_OXYTOCIN;
  const tpj = parts.tpj ?? DEFAULT_TPJ;
  const language = parts.language ?? DEFAULT_LANGUAGE;
  const hasOxytocin = Boolean(parts.bonds) && (!only || only.includes("oxytocin"));
  const hasLanguage = !only || only.includes("language");
  const languageActive = hasLanguage && (language.wernicke > 0 || language.broca > 0 || language.innerSpeech > 0 || language.grounding > 0);
  const groundedLexicon: GroundedLexicon | undefined =
    parts.lexicon && "groundedCount" in parts.lexicon ? parts.lexicon : undefined;
  const hasTpj = Boolean(parts.bonds) && tpj.enabled > 0 && (!only || only.includes("tpj"));
  const readsFrontopolar = (reader: keyof FrontopolarSettings["readers"]) => (hasFrontopolar ? frontopolar.readers[reader] : 0);
  const readsLanguage = (reader: keyof LanguageSettings["readers"]) => (languageActive ? language.readers[reader] : 0);
  let lastFrontopolarNote: { note: string; at: number } | null = null;
  const frontopolarWorthWaking = (ws: Workspace) =>
    readsFrontopolar("planner") > 0 &&
    ws.frontopolar?.note !== null &&
    ws.frontopolar?.note !== undefined &&
    (!lastFrontopolarNote || (lastFrontopolarNote.note !== ws.frontopolar.note && ws.state.timestamp - lastFrontopolarNote.at >= FRONTOPOLAR_WAKE_GAP_MS));
  const frontopolarUrgent = (ws: Workspace): { key: string; note: string } | null => {
    if (!frontopolarWorthWaking(ws)) return null;
    const note = ws.frontopolar!.note!;
    return { key: `frontopolar ${note}`, note };
  };
  let lastLanguageNote: { note: string; at: number } | null = null;
  const languageWorthWaking = (ws: Workspace) =>
    readsLanguage("planner") > 0 &&
    ws.language?.note !== null &&
    ws.language?.note !== undefined &&
    (!lastLanguageNote || (lastLanguageNote.note !== ws.language.note && ws.state.timestamp - lastLanguageNote.at >= LANGUAGE_WAKE_GAP_MS));
  const languageUrgent = (ws: Workspace): { key: string; note: string } | null => {
    if (!languageWorthWaking(ws)) return null;
    const note = ws.language!.note!;
    return { key: `language ${note}`, note: `Heard from a campmate — ${note}. Plan with this in mind.` };
  };
  const watchedByGoals = (kind: string, ws: Workspace) =>
    (ws.goal?.watchFor.includes(kind) ?? false) ||
    (readsFrontopolar("colliculus") > 0 && (ws.frontopolar?.watchFor.includes(kind) ?? false)) ||
    (readsLanguage("colliculus") > 0 && Boolean(ws.language?.latest?.referent) && ws.language!.latest!.referent === kind);
  /** At quiet rest with no trouble the bot looks inward: memories are sorted then, and the planner reviews its notes. */
  const looksInward = hasCingulate && cingulate.inward > 0;
  // WHO READS THE CINGULATE. Each reader goes by it as far as its own strength says; at 0 (or with no cingulate) it keeps the rule it had before.
  const reads = (reader: keyof CingulateSettings["readers"]) => (hasCingulate ? cingulate.readers[reader] : 0);
  /** Control as the cingulate last worked it out (this tick's for what is listed after it, last tick's for what is listed before). */
  const control = (ws: Workspace) => ws.trouble?.control ?? 0;
  const notOverCallBudget = (ws: Workspace) => !hasCingulate || calls.plannerPeek(ws.state.timestamp) < cingulate.callBudget;
  /** The planner is woken for this: cingulate says "try harder", or Motor/Sensory flags a fresh stuck step or broken expectation within budget. */
  const worthWaking = (ws: Workspace) =>
    reads("planner") > 0 &&
    ((ws.trouble?.verdict === "try harder" && reads("planner") * control(ws) >= TRY_HARDER_AT) ||
      (notOverCallBudget(ws) && (freshStuck(stuckStep(ws), ws) || strongSurprise(ws) !== null)));
  /** What a learning rate is multiplied by: (0.5 + changeable), as far as the reader's strength goes. */
  const learningScale = (ws: Workspace) => (ws.trouble ? rateScale(ws.trouble.changeable, reads("learning")) : 1);
  const round3 = (n: number) => Math.round(n * 1000) / 1000;
  /** What each reader takes from the reading in `ws`, for the trace: only readers above strength 0. */
  const readBy = (ws: Workspace): Record<string, unknown> => {
    const took: Record<keyof CingulateSettings["readers"], unknown> = {
      planner: worthWaking(ws) ? "woken" : "not woken",
      gate: reads("gate") * control(ws) >= TRY_HARDER_AT ? "hurried" : "not hurried",
      view: round3(1 + VIEW_GROWS * reads("view") * control(ws)),
      focus: round3(reads("focus") * control(ws)),
      alarm: round3(CONTROL_ALARM * reads("alarm") * control(ws)),
      patience: round3(reads("patience") * (ws.trouble?.leave ?? 0)),
      habit: reads("habit") * (ws.trouble?.level ?? 0) >= HABIT_YIELDS_AT ? "gives way" : "kept",
      learning: round3(learningScale(ws)),
    };
    return Object.fromEntries(Object.entries(took).filter(([reader]) => reads(reader as keyof CingulateSettings["readers"]) > 0));
  };
  /** The stuck step that is still about the goal's current step, for the cingulate and for the planner's note. */
  const stuckNow = (ws: Workspace) => ((stuck) => (stuck && freshStuck(stuck, ws) ? stuck : null))(stuckStep(ws));
  /** The last trouble worth telling the planner, kept in case it passes before the planner's turn. */
  let unsaid: { key: string; note: string; at: number } | null = null;
  /** When the newest event of trouble the planner has been given began. */
  let newestTold = 0;
  // The motor area carries out steps the code can judge: with it or the conditions off, no step is one.
  const hasMotor = cortex.motor > 0 && (!only || only.includes(MOTOR));
  const conditions = hasMotor ? conditionsIn(cortex, parts.conditions) : NO_CONDITIONS;
  /** A skill that ends on its own: a step of it with no "done when" is finished when the skill ends done. */
  const endsItself = (name: string) => ((s) => s !== undefined && s.effects?.terminates !== false)(skills.find((k) => k.name === name));
  const checkable = (step: Step) => (hasMotor && endsWithSkill(step, endsItself)) || conditions.parse(step.doneWhen) !== null;
  // Chunks need the motor area (it notes the chains) and are off at 0.
  const chunks = hasMotor && cortex.chunks > 0 ? parts.chunks : undefined;
  // The sensory area: what is unexpected here. Left out or off, nothing is, and none of its readers hears anything.
  const hasSensory = cortex.sensory > 0 && (!only || only.includes(SENSORY));
  // The planner is shown the conditions while something can check them: the motor area (steps) or the sensory area (expectations).
  const vocabulary = hasMotor || hasSensory ? conditionsIn(cortex, parts.conditions) : NO_CONDITIONS;
  /** What the sensory area is reporting now (its report upward), strongest first. */
  const surprises = (ws: Workspace) => (hasSensory ? [...(((ws.cortex[SENSORY]?.up as { unexpected?: Surprise[] } | null | undefined)?.unexpected) ?? [])].sort((a, b) => b.size - a.size) : []);
  /** The strongest of them, if it is a strong one. */
  const strongSurprise = (ws: Workspace) => surprises(ws).find((s) => cortex.sensory * s.size >= STRONG_SURPRISE) ?? null;
  /** How strongly something stood out within the last moment (the colliculus's `orienting`, which lasts one tick; the sensory area's word comes a tick later). */
  let stood = { value: 0, at: -Infinity };
  const stoodOut = (ws: Workspace) => {
    const [now, orienting] = [ws.state.timestamp, level(ws, ORIENTING_SIGNAL)];
    if (orienting >= stood.value || now - stood.at > STOOD_OUT_MS) stood = { value: orienting, at: orienting > 0 ? now : stood.at };
    return now - stood.at <= STOOD_OUT_MS ? stood.value : 0;
  };
  /** Whether a stuck report is still about the step the goal is at (a plan that just came back may have changed the step a tick before the motor area sees it). */
  const freshStuck = (stuck: Stuck | null, ws: Workspace) => stuck !== null && ws.goal?.stepsDone === stuck.step && ws.goal.steps[stuck.step] === stuck.text;
  /** The step the motor area says is stuck, if any (its report upward). */
  const stuckStep = (ws: Workspace) => (ws.cortex[MOTOR]?.up as { stuck?: Stuck } | null | undefined)?.stuck ?? null;
  // How far each reader takes the amygdala's word (all 0 with no amygdala: every reader on its old source).
  const fears = parts.amygdala?.settings?.readers ?? NO_READERS;
  // How far a movement that went wrong reaches focus, alarm and habits (0 with no cerebellum).
  const mismatch = parts.cerebellum?.settings?.mismatch ?? 0;
  // With channels the basal ganglia let a look run beside whatever leaves the head free, so a look need not take over.
  const channels = selection.channels > 0;
  // The needs as the hypothalamus read them; with it left out, the plain reading from the state.
  const needs = (ws: Workspace) => needsNow(ws, drives);
  // Boredom lives in dopamine's novelty memory; the hypothalamus tunes it like any need that can wait.
  const boredom = curiosity(novelty, personality.noveltyBonus);
  const bored: Need = { name: boredom.name, kind: boredom.need, level: (state) => boredom.level?.(state) ?? null, by: "day", spare: true };
  const driveWatch = createDriveWatch();
  const relieves = createReliefIndex(scorebook);
  // With rest read as a need, a night's sleep pays by how tired the bot was: the flat reward for one is not needed.
  const restIsNeed = drives.body > 0 && (!only || (only.includes("hypothalamus") && only.includes("medulla"))) && medulla.vitals > 0;
  // The brainstem sets how strongly each soft reflex and each upkeep urge fires (alarm, bravery, the goal's hold-backs).
  // The upkeep urges take a goal's hold-backs, but not alarm or bravery: needing air is no weaker for being calm.
  const targetKind = (target: string, ws: Workspace) => (target.startsWith("nearest:") ? target.slice("nearest:".length) : thingsInView(ws.state).find((t) => t.id === target)?.kind);
  const upkeepGain = hasBrainstem && brainstem.holdBack > 0 ? createReflexGain({ settings: brainstem, alarmOf: () => NEUTRAL_ALARM, leaningOf: () => null, graded: cortex.holdBack, kindOf: targetKind }) : undefined;
  const gainOf = hasBrainstem && (brainstem.gains > 0 || brainstem.holdBack > 0) ? createReflexGain({ settings: brainstem, alarmOf, leaningOf, threatOf: (ws) => threatLevel(ws.state), graded: cortex.holdBack, kindOf: targetKind }) : undefined;
  const level = (ws: Workspace, signal: string, otherwise = 0) => ws.signals[signal]?.value ?? otherwise;
  const up = (ws: Workspace, signal: string) => (ws.signals[signal]?.value ?? 0) > 0;
  const check = parts.skillCheck ?? decisionChecks(ctx);
  const canStart = (name: string, target?: string) => {
    const skill = skills.find((s) => s.name === name);
    return skill !== undefined && check(skill, target);
  };
  const heading = skillsToward(skills, ctx, check);
  // Over-aroused, instinct is offered fewer options (the far side of the inverted U).
  const wider = (ws: Workspace) => noradrenaline.widerOptions > 0 && (ws.signals[SEARCH_SIGNAL]?.value ?? 0) > WIDER_OPTIONS_ABOVE;
  const planMenu = (ws: Workspace) => selectRoutines(menu(), ws, ws.goal, wider(ws), check);
  const instinct = playerInstinct(skills, ctx, wider, parts.showPrimitives, (ws) => up(ws, FRAZZLED_SIGNAL), check);
  // The graded gate: with arousal low the deciding layers are called less often (never while asleep).
  // A call a signal has asked for at once (an alarm interrupt, a plan that just failed) is never held.
  const gates = { instinct: createRateGate(USUAL_MS.instinct), planner: createRateGate(USUAL_MS.planner) };
  // A near tie the basal ganglia are waiting on sets them to full rate too: what they say next may settle it.
  const held = (gate: keyof typeof gates, ws: Workspace, urgent: boolean) => gates[gate].hold(level(ws, UPPER_RATE_SIGNAL, 1), ws.state.timestamp, urgent || (reads("gate") > 0 ? reads("gate") * control(ws) >= TRY_HARDER_AT : up(ws, CONFLICT_SIGNAL)));
  // Event-driven Prefrontal wake tracking:
  // Suppresses the 45s polling timer whenever `ws.goal` still has unfinished checkable steps and `ws.trouble.level < 0.3`,
  // relying on immediate wakes (null goal, all steps finished, stuck step / try harder, REPLAN_SIGNAL, broken expectation,
  // frontopolar cue, or campmate speech) plus a slow 5.5-minute background heartbeat (`everyMs: USUAL_MS.plannerHeartbeat`).
  let lastPlannerAt = -Infinity;
  const hasUnfinishedCheckableSteps = (ws: Workspace): boolean => {
    const g = ws.goal;
    if (!g || g.steps.length === 0 || g.stepsDone >= g.steps.length || !hasMotor) return false;
    const activeSpec = g.specs[g.stepsDone];
    return activeSpec !== undefined && checkable(activeSpec);
  };
  const allGoalStepsFinished = (ws: Workspace): boolean =>
    ws.goal !== null && ws.goal.steps.length > 0 && ws.goal.stepsDone >= ws.goal.steps.length;

  // State-transition tracking for `allGoalStepsFinished`:
  // distinguishes a goal whose steps genuinely executed and transformed the world from a vacuous
  // tautology whose `doneWhen` already held on its very first Motor tick (`0` actions run).
  let trackedGoalSetAt = -1;
  let goalRequiredTransition = false;
  let lastVacuousWakeSig: string | null = null;
  const vacuousSigOf = (g: Goal): string =>
    g.specs.map((s) => `${s.skill ?? ""}:${(s.doneWhen ?? "").trim().toLowerCase()}`).join("|");
  const syncGoalTransition = (ws: Workspace): void => {
    const g = ws.goal;
    if (!g) {
      trackedGoalSetAt = -1;
      goalRequiredTransition = false;
      return;
    }
    if (g.setAt !== trackedGoalSetAt) {
      trackedGoalSetAt = g.setAt;
      goalRequiredTransition = g.steps.length > 0 && g.stepsDone < g.steps.length;
      if (goalRequiredTransition) lastVacuousWakeSig = null;
    } else if (g.stepsDone < g.steps.length) {
      goalRequiredTransition = true;
      lastVacuousWakeSig = null;
    }
  };
  const isVacuousFinishedGoal = (ws: Workspace): boolean => {
    syncGoalTransition(ws);
    return allGoalStepsFinished(ws) && !goalRequiredTransition;
  };
  const vacuousGoalUrgent = (ws: Workspace): { key: string; note: string; wait?: boolean } | null => {
    if (!isVacuousFinishedGoal(ws) || !ws.goal) return null;
    const g = ws.goal;
    const sig = vacuousSigOf(g);
    const conds = g.specs.map((s) => s.doneWhen).filter(Boolean).join("; ");
    const note =
      `Your previous plan ("${g.text}") finished in 0 ticks without running any skill because its doneWhen (${JSON.stringify(conds)}) was ALREADY true in the current state. ` +
      `Check condition polarity ("need health below 0.2" means healed, whereas "not need health below 0.5" means still hurt) and choose steps whose doneWhen is currently false.`;
    return sig !== lastVacuousWakeSig
      ? { key: `vacuous ${g.setAt}`, note }
      : { key: `vacuous ${g.setAt}`, note, wait: true };
  };

  const suppress45sPoll = (ws: Workspace): boolean =>
    hasUnfinishedCheckableSteps(ws) && (ws.trouble?.level ?? 0) < QUIET_TROUBLE_BELOW;
  const eventWakeNow = (ws: Workspace): boolean => {
    syncGoalTransition(ws);
    const sinceLast = ws.state.timestamp - lastPlannerAt;
    if (up(ws, REPLAN_SIGNAL) || up(ws, BURST_SIGNAL)) return true;
    if (sinceLast >= GOAL_WAKE_GAP_MS && (ws.goal === null || (allGoalStepsFinished(ws) && goalRequiredTransition))) return true;
    if (!suppress45sPoll(ws) && sinceLast >= USUAL_MS.planner) return true;
    return false;
  };
  const urgentWakeNow = (ws: Workspace): boolean =>
    (reads("planner") > 0
      ? worthWaking(ws)
      : up(ws, REPLAN_SIGNAL) || up(ws, BURST_SIGNAL) || freshStuck(stuckStep(ws), ws) || strongSurprise(ws) !== null) ||
    frontopolarWorthWaking(ws) ||
    languageWorthWaking(ws) ||
    Boolean(vacuousGoalUrgent(ws) && !vacuousGoalUrgent(ws)!.wait);

  /**
   * A way the bot knows to get a thing, as a step: from a chest it remembers holding it, by a recipe
   * it has discovered, or by what gave it before (`knowledge.sourcesOf`). Null: it knows of none.
   * The one place a lack becomes something to do; a new kind of source is one more line here.
   */
  const wayToGet = (lack: Lack): Step | null => {
    const carrying = `carrying ${lack.count} ${lack.item}`;
    const stored = Object.values(storage?.chests?.entries() ?? {}).some((rec) => (rec.contents[lack.item] ?? 0) > 0);
    if (stored && capabilities.has("take_items")) return { text: `Take ${lack.item} from a chest`, skill: "take_items", target: `item:${lack.item}`, doneWhen: carrying };
    if (capabilities.has("craft_item") && storage?.recipes?.has(lack.item)) return { text: `Craft ${lack.item}`, skill: "craft_item", target: `item:${lack.item}`, doneWhen: carrying };
    const from = parts.knowledge?.sourcesOf(lack.item).find((s) => s.kind !== undefined && parts.knowledge!.isGameName(s.kind) && skills.some((k) => k.name === s.skill));
    return from ? { text: `Get ${lack.item} from ${from.kind}`, skill: from.skill, target: `nearest:${from.kind}`, doneWhen: carrying } : null;
  };
  /** What a skill lacks to start, with a known way to get each (null: none known). */
  const lacksOf = (name: string, target: string | undefined) => (skills.find((s) => s.name === name)?.lacks?.(ctx, target) ?? []).map((lack) => ({ lack, way: wayToGet(lack) }));
  /**
   * What to do so that a skill that cannot start can, as one action: the first thing it lacks is
   * got by the way the bot knows (and what that way lacks first, and so on down); a thing it knows
   * no way to get, or a target not in sight, is looked for. Null: it can start, or looking would
   * not help. The one place "cannot start" becomes something to do: the motor area does it in the
   * step's place, and the plan check does not call such a step a fault.
   */
  type Doing = { skill: string; target?: string };
  const LOOK = "look_for";
  /** Why the last thing `towards` would have looked for cannot be looked for (nowhere new left in reach), or null. */
  let noLook: string | null = null;
  const whatOf = (doing: Doing) => `${doing.skill}${doing.target ? ` ${doing.target}` : ""}`;
  /** `tried`: the ways already taken toward this step that ended without making it able to start (the motor area's crossing off). */
  const towards = (name: string, target: string | undefined, depth = 0, tried: readonly string[] = []): Doing | null => {
    const skill = skills.find((s) => s.name === name);
    if (!skill || check(skill, target) || depth > 4) return null;
    const untried = (action: Doing | null): Doing | null => (action && !tried.includes(whatOf(action)) ? action : null);
    const startable = (action: Doing): Doing | null => untried(canStart(action.skill, action.target) ? action : towards(action.skill, action.target, depth + 1, tried));
    const lookFor = (kind: string | undefined) => {
      if (name === LOOK) return null;
      const look = { skill: LOOK, ...(kind ? { target: `nearest:${kind}` } : {}) };
      const way = startable(look);
      // (Why looking cannot be done either is the step's reason for being blocked: `noLook`.)
      noLook = way ? null : (skills.find((s) => s.name === LOOK)?.whyBlocked?.(ctx, look.target) ?? null);
      return way;
    };
    if (depth === 0) noLook = null;
    const [first] = lacksOf(name, target);
    // A thing with no known way to get it is looked for.
    if (first && !first.way) parts.knowledge?.noWayTo?.(first.lack.item);
    if (first) return first.way ? startable({ skill: first.way.skill!, ...(first.way.target ? { target: first.way.target } : {}) }) : lookFor(first.lack.item);
    // A reason of the skill's own (full hands, nothing to put away) is not for looking to mend.
    if (skill.whyBlocked?.(ctx, target)) return null;
    const aimed = target?.match(/^nearest:(.+)$/)?.[1];
    // Only what has to be found is looked for: a thing aimed at that is not in sight, or a skill given nothing to aim at that works on what it finds (`seeks`).
    // (In sight but not in reach is gone to; not in sight is looked for.)
    // (The one in sight that going to did not help with, or cannot be got to, is not the only one: new ground is looked over for another.)
    const goTo = (kind: string) => (name === "go_to" ? null : untried(((there) => (canStart(there.skill, there.target) ? there : null))({ skill: "go_to", target: `nearest:${kind}` })));
    return aimed ? (goTo(aimed) ?? lookFor(aimed)) : target === undefined && skill.seeks ? lookFor(undefined) : null;
  };
  const NO_WAY = "you know of no way to get it: it is in no chest you remember, you have no recipe for it, and nothing you have done has given it";
  const lackWords = (lacks: ReturnType<typeof lacksOf>) =>
    `needs ${lacks.map(({ lack, way }) => `${lack.count} ${lack.item} (have ${lack.have}; ${way ? `get it with ${way.skill} ${way.target}` : NO_WAY})`).join(", ")}${lacks.some((l) => !l.way) ? " — look for more evidence or plan something else" : ""}`;

  /**
   * Immediate, stateless precondition diagnosis shared by Prefrontal's prospective `check` (on Step 1)
   * and Motor's `blockedWhy` (before waiting for the 4s universal grace fallback).
   */
  const immediateBlockedWhy = (name: string, target: string | undefined, ws: Workspace): string | null => {
    const skillObj = skills.find((s) => s.name === name);
    if (!skillObj) {
      return `unknown ability "${name}" — use only abilities listed in Abilities`;
    }
    if (name === "sleep") {
      const why = parts.whyNoSleep?.() ?? null;
      if (why && why !== "already asleep") return why;
    }
    const self = (
      ws.state.data as
        | {
            self?: {
              food?: number;
              foodItems?: number;
              badFoodItems?: number;
              distanceToBase?: number;
              position?: { x: number; y: number; z: number };
              inventory?: Record<string, number>;
            };
          }
        | undefined
    )?.self;
    // A campmate is never something to attack, whatever the plan took them for.
    if (name === "attack" && target) {
      const people = (ws.state.data as { nearby?: { players?: { id: string; name?: string; type: string }[] } } | undefined)?.nearby?.players ?? [];
      const mate = people.find((p) => p.type === "campmate" && (p.id === target || target === `player:${p.name}`));
      if (mate) return `${target} is your campmate ${mate.name ?? ""}, not something to attack`;
    }
    if (name === "eat" && self) {
      if ((self.food ?? 0) >= 20) return "already full (food 20/20)";
      if ((self.foodItems ?? 0) === 0) {
        return (self.badFoodItems ?? 0) > 0
          ? "carrying 0 safe edible food (unsafe food only)"
          : "carrying 0 edible food — find food first";
      }
    }
    if (name === "return_to_base" && self && typeof self.distanceToBase === "number" && self.distanceToBase <= 6) {
      return "already at base (within 6 blocks)";
    }
    if (name === "go_to") {
      const arrivedViaCtx =
        typeof ctx === "object" &&
        ctx !== null &&
        "bot" in ctx &&
        isAlreadyAtGoToTarget(ctx as unknown as MinecraftCtx, target);
      const posMatch = target ? /^pos:(-?\d+),(-?\d+),(-?\d+)$/.exec(target) : null;
      const arrivedViaState =
        Boolean(
          posMatch &&
            self?.position &&
            (Number(posMatch[1]) - Math.floor(self.position.x)) ** 2 +
              (Number(posMatch[2]) - Math.floor(self.position.y)) ** 2 +
              (Number(posMatch[3]) - Math.floor(self.position.z)) ** 2 <=
              4,
        );
      if (arrivedViaCtx || arrivedViaState) {
        return `already within 2 blocks of ${target ?? "destination"}`;
      }
    }
    if (name === "craft_item" && target?.startsWith("item:")) {
      const wanted = target.slice("item:".length).trim();
      if (wanted && storage?.recipes && !storage.recipes.has(wanted)) {
        return `recipe for ${wanted} is not discovered yet${capabilities.has("tinker") ? " — run tinker with materials first" : ""}`;
      }
      if (wanted && storage?.chests) {
        const chestEntries = Object.entries(storage.chests.entries());
        const isSingletonTool =
          wanted.endsWith("_pickaxe") ||
          wanted.endsWith("_axe") ||
          wanted.endsWith("_sword") ||
          wanted.endsWith("_shovel") ||
          wanted.endsWith("_hoe");
        if (isSingletonTool && (self?.inventory?.[wanted] ?? 0) === 0) {
          const holder = chestEntries.find(([, rec]) => (rec.contents[wanted] ?? 0) > 0);
          if (holder && capabilities.has("take_items")) {
            const label = holder[0] === storage.baseChest ? "base chest" : `chest ${holder[0]}`;
            return `a ${wanted} is already stored in ${label} — use take_items(item:${wanted}) instead of crafting a duplicate`;
          }
        }
        // (What a craft lacks, and where each lack can be had, is said below from the skill's own lacks.)
      }
    }
    const skillBlocked = skillObj.whyBlocked?.(ctx, target) ?? null;
    if (skillBlocked !== null) return skillBlocked;
    // What it lacks, said as what to get and how (the same lacks a plan's first step is mended by).
    const lacks = lacksOf(name, target);
    if (lacks.length) return lackWords(lacks);
    if (name === "take_items" && storage?.chests) {
      const remembered = Object.values(storage.chests.entries());
      if (remembered.length > 0) {
        const wantedItem = target?.startsWith("item:") ? target.slice("item:".length).trim() : null;
        const totalStored = remembered.reduce(
          (sum, rec) => sum + Object.values(rec.contents).reduce((s, c) => s + c, 0),
          0,
        );
        if (totalStored === 0) {
          return "remembered base chest is empty";
        }
        if (wantedItem && !remembered.some((rec) => (rec.contents[wantedItem] ?? 0) > 0)) {
          return `remembered chest(s) hold 0 ${wantedItem}`;
        }
      }
    }
    return null;
  };

  // The prefrontal cortex is two regions: the planning (event-driven + slow 5.5m heartbeat in background) and what it holds (every tick).
  const reference = [
    ...(hasBrainstem && brainstem.holdBack > 0 ? [reflexNote(new Set(skills.filter((s) => !s.routine).map((s) => s.name)))] : []),
    ...(vocabulary.forms.length ? [conditionsNote(vocabulary, [])] : []),
    "Abilities:", ...builtins.map((s) => `- ${s.name}: ${s.description}`),
  ].join("\n");
  const [prefrontalHold, prefrontal] = areaRegions(
    createPrefrontalArea({
      planner,
      normalizePlan(plan) {
        return {
          ...plan,
          steps: plan.steps.map((step) => {
            if (typeof step === "string" || !step.target) return step;
            const parsed = parseTarget(step.target);
            if (parsed?.kind === "nearest" || (parsed?.kind === "item" && !parsed.way)) {
              return { ...step, target: parsed.kind + ":" + resourceName(parsed.name) };
            }
            return step;
          }),
          wants: (plan.wants ?? []).map(w => ({ ...w, item: resourceName(w.item) })),
          watchFor: (plan.watchFor ?? []).map(resourceName),
        };
      },
      everyMs: USUAL_MS.plannerHeartbeat,
      // A plan is given time to act before the planner is asked again, longer the less asking has got done.
      commitment: cortex.commit,
      describe: (ws) => {
        lastPlannerAt = ws.state.timestamp;
        if (frontopolarWorthWaking(ws)) lastFrontopolarNote = { note: ws.frontopolar!.note!, at: ws.state.timestamp };
        if (languageWorthWaking(ws)) lastLanguageNote = { note: ws.language!.note!, at: ws.state.timestamp };
        if (isVacuousFinishedGoal(ws) && ws.goal) lastVacuousWakeSig = vacuousSigOf(ws.goal);
        const sleepIssue = parts.whyNoSleep?.() ?? null;
        const sleepBlocked = sleepIssue !== null && sleepIssue !== "it is day" && sleepIssue !== "already asleep";
        const rawSelf = (ws.state.data as { self?: { health?: number; food?: number; healing?: boolean } } | undefined)?.self;
        const blockedHealing =
          rawSelf !== undefined &&
          typeof rawSelf.health === "number" &&
          typeof rawSelf.food === "number" &&
          rawSelf.health < 20 &&
          rawSelf.healing === false &&
          rawSelf.food < 18;
        const view = ws.view(PLANNER);
        const target = ws.goal?.specs?.[ws.goal.stepsDone]?.target;
        const peers = minecraftDataOf(view)?.nearby.players ?? [];
        const involving = peers.find((p) => p.id === target)?.name ?? target?.replace(/^(player|item|nearest):/, "")
          ?? ws.goal?.wants[0]?.item ?? peers[0]?.name;
        const offered = planMenu(ws);
        const routines = offered.filter((s) => s.routine);
        const said = describeSituation(
          ws,
          routines,
          storage,
          [
            ...memoryNotes(memory, placeOf(ws.state), ws.state.timestamp, (parts.attentionBudget?.() ?? NEUTRAL_BUDGET).remembered, parts.wayTo, involving),
            ...(parts.bonds && parts.selfName ? socialNotes(view, parts.bonds, parts.selfName) : []),
            ...(sleepBlocked && capabilities.has("sleep")
              ? [
                  `Bed/sleep status: unavailable (${sleepIssue}). Do NOT include the "sleep" skill in this plan.`,
                ]
              : []),
            ...(blockedHealing
              ? [
                  `Metabolism: wounded and NOT regenerating health right now (natural healing requires eating food until food >= 18/20; standing still or idling will NOT heal wounds).`,
                ]
              : []),
            // What cannot start from here, and why: the same reasons a plan's first step is checked by, said before the plan is made instead of after.
            ...((blocked) => (blocked.length ? [`Cannot start right now (do not make one of these the first step; do what its reason says first): ${blocked.join("; ")}.`] : []))(
              offered.flatMap((s) => (s.name === "sleep" || isDoing(ws.current, { skill: s.name }) ? [] : ((why) => (why ? [`${s.name} — ${why}`] : []))(immediateBlockedWhy(s.name, undefined, ws)))),
            ),
            // (Told the feeling line alone, the planner is not also given the needs as numbers.)
            ...(drives.tellPlanner > 0 && tell.numbers ? [describeDrives(ws.needs, needWordsFor(ws.state))].filter((line) => line !== null) : []),
            ...(parts.extraNotes ? parts.extraNotes(ws) : []),
            ...(vocabulary.forms.length ? [`Needs: ${[...new Set(needs(ws).flatMap((n) => [n.name, n.kind]))].join(", ")}.`] : []),
          ],
          PLANNER,
          cortex.situation,
          capabilities,
        );
        // The planner is told of nothing the bot has not met: every thing it does not know of is taken out of what is said.
        const known = (text: string) => parts.knowledge ? withoutUnknown(text, parts.knowledge.isGameName, parts.knowledge.knows) : text;
        return { situation: known(said), staticContext: known(reference), abilityNames: offered.map((s) => s.name) };
      },
      guidance: (ws) => {
        const horizon = planningHorizon(patienceOf(ws, patience), patience.horizon);
        const notes = [...(up(ws, RETHINK_SIGNAL) ? [RETHINK_INSTRUCTION] : []), ...(up(ws, FRAZZLED_SIGNAL) ? [FRAZZLED_NOTE] : []), ...(horizon.instruction ? [horizon.instruction] : [])];
        return notes.length ? { ...horizon, instruction: notes.join(" ") } : horizon;
      },
      paused: (ws) =>
        up(ws, PLANNER_OFFLINE_SIGNAL) ||
        up(ws, UPPER_PAUSED_SIGNAL) ||
        emergencies.some(rule => rule.check(ws)) ||
        (!engine && !!parts.productiveDig?.(ws) && !urgentWakeNow(ws)) ||
        held("planner", ws, eventWakeNow(ws) || urgentWakeNow(ws)),
      wake: (ws) => eventWakeNow(ws),
      // A stuck step (the motor area's report upward) wakes the planner at once, and it is told why.
      // So does a strong surprise (the sensory area's report upward): the place is not as it usually is, or an expectation broke.
      urgent: (ws) => {
        // With the cingulate read: woken when more effort is worth it, once for each event, and told what the trouble is.
        if (reads("planner") > 0) {
          const first = ws.trouble?.events[0];
          const wake = worthWaking(ws);
          // Trouble not worth waking it for is still told, with the next plan in its turn. (A stuck step reported again is a new thing to tell.)
          // A new plan being wanted is the planner's own business (`wake` below brings it): by itself it is nothing to tell.
          const worthTelling = first !== undefined && (wake || (ws.trouble!.level >= LEAVE_IT.trouble && first.kinds.some((kind) => kind !== "replan")));
          if (worthTelling) {
            const stuck = first.kinds.includes("stuck step") ? stuckNow(ws) : null;
            // One telling for each event: the key moves on only when an event worth telling has begun since the last one told
            // (the strongest event changing, or one passing, is nothing new).
            for (const e of ws.trouble!.events) if (e.kinds.some((kind) => kind !== "replan")) newestTold = Math.max(newestTold, ws.state.timestamp - e.age);
            unsaid = { key: `trouble ${newestTold}${stuck ? ` ${stuck.at}` : ""}`, note: troubleNote(ws, { stuckStep: stuckNow, surprises }), at: ws.state.timestamp };
            if (wake) return { key: unsaid.key, note: unsaid.note };
          }
          // When trouble alone does not demand an immediate wake, let Frontopolar or campmate Language wakes go straight through;
          // otherwise keep any pending trouble note (`wait: true`) for the next scheduled plan.
          return (
            frontopolarUrgent(ws) ??
            languageUrgent(ws) ??
            vacuousGoalUrgent(ws) ??
            (unsaid && (worthTelling || ws.state.timestamp - unsaid.at <= TOLD_WITHIN_MS) ? { key: unsaid.key, note: unsaid.note, wait: true } : null)
          );
        }
        const stuck = stuckStep(ws);
        if (stuck && freshStuck(stuck, ws)) return { key: stuck.at, note: `Step ${stuck.step + 1} of the current goal ("${stuck.text}") is stuck: ${stuck.why}. Plan another way.` };
        const surprise = strongSurprise(ws);
        if (surprise) return { key: `surprise ${surprise.at} ${surprise.kind}`, note: `Something is not as expected: ${surprise.why}. Plan with that in mind.` };
        return frontopolarUrgent(ws) ?? languageUrgent(ws) ?? vacuousGoalUrgent(ws);
      },
      checkable,
      ...(parts.learned
        ? {
            learned: {
              worth: (ws) => parts.learned!.worth(ws, planMenu(ws).map((s) => s.name)),
              // The learned check, with what is wrong with a step whatever has been learned: every such fault is found, so the planner is told of them all in one go.
              check: (ws, steps, limits) => {
                const faults: StepFault[] = [];
                // A step naming an ability that does not exist, or one whose skill cannot bring its own "done when" about (the skill's effect/step contract).
                steps.forEach((st, step) => {
                  if (!st.skill) return;
                  const skillObj = skills.find((s) => s.name === st.skill);
                  const why = !skillObj ? `unknown ability "${st.skill}" — use only abilities listed in Abilities` : checkSkillStepContract(skillObj, ctx, st.target, st.doneWhen, minecraftDataOf(ws.state)?.self.inventory);
                  // (A fault that is only in the "done when" goes with it left off: the step then ends when its skill does.)
                  const mend = why && skillObj && !skillObj.routine && st.doneWhen?.trim() && endsItself(st.skill) && checkSkillStepContract(skillObj, ctx, st.target, undefined) === null;
                  if (why) faults.push({ step, poor: why, impossible: "skill", ...(mend ? { mend: ["doneWhen"] } : {}) });
                  // A step may name only what the bot knows of: what the planner knows of the game from elsewhere is not the bot's to use.
                  const strange = parts.knowledge ? unknownIn(st, parts.knowledge.isGameName, parts.knowledge.knows) : [];
                  if (!why && strange.length) faults.push({ step, poor: `it names ${strange.join(", ")}, which you do not know of: you have never seen, held or made ${strange.length > 1 ? "them" : "it"}. Plan only with things you know of; look for more evidence` });
                });
                // The first step must be one the body can start from where things stand: a known reason, or failing that the skill's own word that it cannot run now.
                // (A step whose "done when" holds already is passed over by the motor area at once: the first is the one after those.)
                const holdsNow = (s: Step) => conditions.parse(s.doneWhen)?.holds(ws) === true;
                const firstIdx = ((open) => (open >= 0 ? open : steps.findIndex((s) => Boolean(s.skill))))(steps.findIndex((s) => Boolean(s.skill) && !holdsNow(s)));
                const first = firstIdx >= 0 ? steps[firstIdx]! : null;
                if (first) {
                  const action = { skill: first.skill!, ...(first.target === undefined ? {} : { target: first.target }) };
                  const skillObj = skills.find((s) => s.name === first.skill);
                  const blocked =
                    immediateBlockedWhy(first.skill!, first.target, ws) ??
                    (skillObj && !isDoing(ws.current, action) && !skillObj.canRun(ctx, first.target) ? `${first.skill} has nothing to work on from here${first.target ? ` (${first.target})` : ""}: what it needs is not in hand or in reach yet` : null);
                  // (With it, what could start: the planner is shown its abilities, not which of them have something to work on from here.)
                  const ready = blocked === null ? [] : planMenu(ws).filter((s) => s.name !== first.skill && s.parts?.length !== 0 && s.canRun(ctx)).map((s) => s.name);
                  // (What it lacks and the bot knows a way to get is got first, with nobody asked: `mendPlan`.)
                  // (A step the motor area can work toward, by getting what it lacks or looking for it, is no fault: `towards`.)
                  if (blocked !== null && !towards(first.skill!, first.target)) faults.push({ step: firstIdx, poor: `cannot start right now: ${blocked}${noLook ? `; looking for it will not help: ${noLook}` : ""}`, ...(ready.length ? { hint: `Abilities that can start right now, with no target given: ${ready.join(", ")}` } : {}) });
                }
                const sleepIssue = parts.whyNoSleep?.() ?? null;
                const sleepIdx = steps.findIndex((s) => s.skill === "sleep");
                // (Not when an earlier step of the same plan crafts or places a new bed.)
                const placesBedFirst = steps.slice(0, Math.max(0, sleepIdx)).some((s) => (s.target ?? s.text).toLowerCase().includes("bed") && s.skill !== "go_to");
                if ((sleepIssue === "all nearby beds are occupied" || sleepIssue === "the bed is occupied") && sleepIdx >= 0 && !placesBedFirst) {
                  faults.push({ step: sleepIdx, poor: `${sleepIssue} — do not plan sleep unless you craft and place a free bed first` });
                }
                return withFaults(parts.learned!.check(ws, steps, limits), steps, faults);
              },
              show: cortex.worth,
              sendBack: cortex.check,
              exempt: (ws, woken) => woken !== null && level(ws, ALARM_SIGNAL) >= NEUTRAL_ALARM,
            },
          }
        : {}),
      // A routine that has worked three times is named by the planner, once, and saved as a skill.
      ...(chunks
        ? {
            naming: {
              next: () => ((chain) => (chain ? { steps: chain.links, doneWhen: chain.doneWhen, taken: chunks.learned.taken() } : null))(chunks.chains.ready()[0]),
              named(request, given) {
                const skill = chunks.learned.add({ doneWhen: request.doneWhen, links: request.steps }, given);
                chunks.chains.made({ doneWhen: request.doneWhen, links: request.steps }, skill.name);
                return skill.name;
              },
            },
          }
        : {}),
      // Working memory: a few notes the planner keeps between plans.
      ...(cortex.notes > 0 && parts.notes ? { notes: parts.notes, noteHolds: (condition: string, ws: Workspace) => vocabulary.parse(condition)?.holds(ws) ?? null } : {}),
      // Looking inward: once in each spell, in place of a plan, the planner looks back over the day and changes only its notes.
      // The drowsy gate does not hold it back (at rest plans are minutes apart); asleep, or with the planner offline, there is none.
      ...(looksInward ? { review: (ws: Workspace) => (ws.trouble?.inward === undefined || up(ws, UPPER_PAUSED_SIGNAL) || up(ws, PLANNER_OFFLINE_SIGNAL) ? null : { key: ws.trouble.inward, memories: notableMemories(memory, ws.state.timestamp - DAY_MS), feeling: ws.feeling?.line ?? null }) } : {}),
    }),
    LADDER,
  ) as [Region, Region];
  const all: Region[] = [
    ...(parts.bonds && parts.selfName ? [{
      name: "obligation", layer: 1, everyMs: 0,
      inputs: followUpInputs,
      run: (ws: Workspace) => ({ proposals: followUp(ws, canStart, parts.bonds!, parts.selfName!, parts.acquire, parts) }),
    }] : []),
    createReflexRegion({
      rules: reflexes,
      ...(gainOf ? { gainOf } : {}),
    }), //                                                                                  layer 0, every tick
    // The cerebellum: learns what each of the body's movements comes to (how long, how far, which changes) from
    // the error between what it predicted and what happened, and shares `mismatch` when a movement comes out far
    // from its prediction. Straight after the reflexes, so focus, alarm and the striatum read this tick's.
    // Its numbers (pace, each skill's usual time, expectations, timing) go to their readers outside this list.
    ...(parts.cerebellum ? [createCerebellumRegion({ ...parts.cerebellum, ...(reads("learning") > 0 ? { rateScale: learningScale } : {}) })] : []), //            layer 0, every tick
    // The medulla: vital signs, and the graded urges of upkeep. Left out (--regions), the hard reflexes above still fire.
    createMedullaRegion({ vitals: playerVitals, share: medulla.vitals, urges: medullaUrges(medulla), asleep, analgesiaOf: (ws) => level(ws, ANALGESIA_SIGNAL), ...(upkeepGain ? { gainOf: upkeepGain } : {}) }), // layer 0, every tick
    // The hypothalamus: reads every need once and shares the reading. Straight after the medulla, so everything
    // after it uses this tick's needs. Left out (--regions), each reader works the same reading out from the state.
    createHypothalamusRegion({
      needs: [
        ...playerNeeds,
        ...bodyNeeds(drives.body),
        ...capabilityNeeds(drives.weights?.provision === 0 ? 0 : 1),
        ...(parts.bonds && tpj.enabled > 0 ? socialNeeds(1, parts.bonds, parts.tpjExtras?.maturity, parts.selfName, parts.socialNeedsOptions) : []),
      ],
      inner: [bored],
      settings: drives,
      // What wears the body down besides its needs. Alarm is last tick's (noradrenaline runs later).
      // Fear (the amygdala's, last tick's too) wears it down while it lasts, harm or no harm.
      load: (ws) => ({ alarm: alarmOf(ws), hurt: level(ws, HURT_SIGNAL), sick: level(ws, SICK_SIGNAL), fear: fears.stress * level(ws, FEAR_SIGNAL) }),
      dayTime: playerDayTime,
      adjustments: TARGET_ADJUSTMENTS,
      ...(parts.targets ? { targets: parts.targets } : {}),
      // A skill that has been learned to relieve a need eases it while it runs.
      relieving: (ws, need) => ws.current !== null && scorebook.get(situationOf(ws.state), reliefOf(ws.current.skill, need)).expected > 0,
      // Unmet: nothing it has learned relieves the need.
      relief: (_ws, need) => relieves.has(need),
      life: livesOf,
    }), //                                                                                  layer 0, every tick
    createBrainstemRegion({
      ...playerBrainstem(skills, ctx, parts.sore, { unsteady: posture.unsteady, ...(parts.postureNotes ? { notes: parts.postureNotes } : {}) }),
      ...(cortex.veto > 0 ? { vetoable: (name: string) => menu().some((s) => s.name === name) } : {}),
      settings: brainstem,
      defenceStrengths: defence,
      alarmOf,
      arousalOf: (ws) => level(ws, AROUSAL_SIGNAL, arousal.resting),
      hardReflex: (ws) => level(ws, REFLEX_SIGNAL) >= 1,
    }), //                                                                                  layer 0, every tick
    // The reticular formation: how awake the bot is, when it sleeps and wakes, and how often the deciding
    // layers are called. After the brainstem, so it hears this tick's threat and startle. Left out (--regions),
    // arousal reads as 0.5 and nothing is ever paused.
    createReticularRegion({
      ...playerReticular(skills, ctx, parts.whyNoSleep),
      settings: arousal,
      alarmOf,
      hardReflex: (ws) => level(ws, REFLEX_SIGNAL) >= 1,
      // Stress keeps the body up only by what is not tiredness itself (being tired is one of the things that wears it down).
      stressOf: (ws) => level(ws, STRESS_SIGNAL),
      // (How far that reaches is the bot's arousal.stress.)
    }), //                                                                                  layer 0, every tick
    // The colliculus: the fast map of where things are and how sudden. It turns the head; left out (--regions), nothing does.
    createColliculusRegion({
      ...playerColliculus(skills, channels || parts.sameTime, colliculus.elevation, !channels),
      ...(readsFrontopolar("colliculus") > 0 || readsLanguage("colliculus") > 0 ? { watched: watchedByGoals } : {}),
      settings: colliculus,
      alarmOf,
      arousalOf: (ws) => level(ws, AROUSAL_SIGNAL, 0.5),
      waryOf: (ws) => level(ws, WARY_SIGNAL),
      // A flinch does not count: it runs beside whatever is under way, so a look may still take over.
      spoken: (ws) => up(ws, REFLEX_SIGNAL) || level(ws, STARTLE_SIGNAL) > FULL || up(ws, LOADED_SIGNAL),
    }), //                                                                                  layer 0, every tick
    createFocusRegion({
      // A thing that stood out strongly raises focus for a moment.
      // So does a near tie the basal ganglia are waiting on: look closely while the choice hangs.
      inputs: [
        ...playerFocus(memory),
        ...(focus.orienting > 0 ? [justNoticed((ws) => focus.orienting * level(ws, ORIENTING_SIGNAL))] : []),
        ...(fears.focus > 0 ? [{ name: "promising", read: (ws: Workspace) => fears.focus * level(ws, APPEAL_SIGNAL) }] : []),
        ...(readsLanguage("focus") > 0
          ? [
              {
                name: "language",
                read: (ws: Workspace) =>
                  readsLanguage("focus") * Math.max(0.35 * level(ws, COMPREHENSION_SIGNAL), 0.2 * level(ws, INNER_SPEECH_SIGNAL)),
              },
            ]
          : []),
        // With the cingulate read, control is the one input for trouble. Before: a near tie, a movement gone wrong and the unexpected were three.
        ...(reads("focus") > 0
          ? [{ name: "control", read: (ws: Workspace) => reads("focus") * control(ws) }]
          : [
              // A near tie the basal ganglia are waiting on: look closely while the choice hangs.
              ...(selection.wait > 0 ? [{ name: "near_tie", read: (ws: Workspace) => level(ws, CONFLICT_SIGNAL) }] : []),
              ...(mismatch > 0 ? [{ name: "mismatch", read: (ws: Workspace) => level(ws, MISMATCH_SIGNAL) }] : []),
              // What is unexpected here raises focus, less what a thing that just stood out has already raised it by (the same event is not counted twice).
              ...(hasSensory ? [{ name: "unexpected", read: (ws: Workspace) => Math.max(0, level(ws, UNEXPECTED_SIGNAL) - focus.orienting * stoodOut(ws)) }] : []),
            ]),
      ],
      settings: focus,
      asleep,
      moved,
      ...(focus.cuePulse > 0 ? { watched: watchedThings, skillsToward: heading } : {}),
      ...(parts.focusNotes ? { notes: parts.focusNotes } : {}),
    }), //                                                                                  layer 0, every tick
    createPlayerDopamine({
      scorebook,
      novelty,
      personality,
      boredom,
      rules: restIsNeed ? playerRewards.filter((rule) => rule !== sleptThroughNight) : playerRewards,
      skillsToward: heading,
      asleep,
      // A skill that lists no body parts (idle) is rest; one that does not say uses the whole body.
      usesBody: (name) => skills.find((s) => s.name === name)?.parts?.length !== 0,
      // How fast a run is learned from goes by its surprise; one that ends just after something stood out is learned from in full.
      surpriseLearning: focus.surpriseLearning,
      noticed: (ws) => focus.eventLearning * level(ws, ORIENTING_SIGNAL),
      // The scorebook's step follows how changeable things are.
      ...(reads("learning") > 0 ? { rateScale: learningScale } : {}),
    }), //                                                                                  layer 0, every tick
    createNoradrenalineRegion({
      // Alarm is read from the same needs; search from whether a pressing one is being answered.
      // Fear counts beside the vital needs: what is around predicts harm, so alarm rises before any has come.
      // A movement that went badly wrong is a small start: only a large mismatch counts.
      needs: (ws) => [...needs(ws), ...(fears.alarm > 0 ? [{ name: "fear", level: fears.alarm * FEAR_ALARM * level(ws, FEAR_SIGNAL), rank: 1, weight: 1 }] : []), ...(reads("alarm") > 0 ? (control(ws) > 0 ? [{ name: "control", level: CONTROL_ALARM * reads("alarm") * control(ws), rank: 1, weight: 1 }] : []) : level(ws, MISMATCH_SIGNAL) >= LARGE_MISMATCH ? [{ name: "mismatch", level: MISMATCH_ALARM * level(ws, MISMATCH_SIGNAL), rank: 1, weight: 1 }] : [])],
      startle: startleOf,
      // Search rises while a pressing need is not being answered, and while the top need has not eased for minutes whatever the skill reports.
      searchInputs: [
        gettingNowhere((ws) => unanswered(needs(ws)), (_ws, now) => persistence.status(now)?.progress ?? 0),
        { name: "unmet", read: (ws) => level(ws, UNMET_SIGNAL) },
        ...(readsFrontopolar("search") > 0 ? [{ name: "explore", read: (ws: Workspace) => readsFrontopolar("search") * level(ws, EXPLORE_SIGNAL) }] : []),
      ],
      settings: noradrenaline,
      // Moved somewhere else all at once, or the body now wants something of another kind: the planner should look again.
      replanWhen: (ws: Workspace) => (posture.displaced > 0 && wasDisplaced(ws.state)) || (drives.tellPlanner > 0 && driveWatch.changed(ws)),
      // With the goal channel on, the forced retreat is a protected goal: no ordinary plan replaces it until the bot is safe.
      ...(cortex.goalGate > 0 ? { retreatGoal: RETREAT_GOAL } : {}),
    }), //                                                                                  layer 0, every tick
    createMemoryRegion({
      memory,
      // A strong surprise is kept as a discovery (the sensory area's report, a tick old).
      triggers: [...playerMemories(parts.justLearnedHurts, parts.justLearnedBadFoods), ...(hasSensory ? [surpriseKept(strongSurprise)] : [])],
      placeOf,
      factSupport: focus.factSupport,
      // The map: where the bot is (`ws.place`), how unfamiliar that is, and replay.
      ...(parts.place ? { place: parts.place } : {}),
      order: parts.order ?? 0,
      // A fresh memory is stamped by alarm, and by how much the moment matters to the amygdala (good or bad).
      ...(noradrenaline.memoryTag > 0 || fears.memory > 0 ? { alarmOf: (ws: Workspace) => Math.max(noradrenaline.memoryTag > 0 ? level(ws, ALARM_SIGNAL) : 0, fears.memory * level(ws, MATTERS_SIGNAL)) } : {}),
      ...(focus.memoryWrite > 0 ? { focusOf: (ws: Workspace) => level(ws, FOCUS_SIGNAL, focus.resting) } : {}),
      // Consolidate only while resting safely: focus and alarm both very low (in practice, asleep), or while looking inward
      // (the cingulate's word, a tick old; without it, a long quiet spell awake).
      ...(focus.consolidation > 0 ? { resting: (ws: Workspace) => level(ws, ALARM_SIGNAL) < CALM_ALARM && (level(ws, FOCUS_SIGNAL, focus.resting) < LOW_FOCUS || up(ws, looksInward ? INWARD_SIGNAL : QUIET_SIGNAL)) } : {}),
    }), //                                                                                  layer 0, every tick
    // The amygdala: learns what predicts harm and good. After the hippocampus, so it knows where the bot is.
    // It shares `fear`, `appeal` and `matters`; each reader takes them by its own strength (amygdala.readers).
    // Left out (--regions), fear reads as 0 and the readers outside this list keep the last thing it learned.
    ...(parts.amygdala ? [createAmygdalaRegion({ ...parts.amygdala, ...(reads("learning") > 0 ? { rateScale: learningScale } : {}) })] : []), //                  layer 0, every tick
    // The insula: how the bot feels. It restates the body's readings (the needs, the medulla's signals, pain, stress,
    // fear, arousal) as a few named feelings, comfort and mood, and notices the body doing something nothing explains.
    // After the hypothalamus and the amygdala, whose readings it restates; before the thalamus, which passes it on.
    ...(hasInsula
      ? [
          createInsulaRegion({
            ...playerInsula(),
            settings: insula,
          }),
        ]
      : []), //                                                                             layer 0, every tick
    // Oxytocin & parochial bonding: updates partner trust from hearth co-presence, food sharing and betrayal.
    ...(hasOxytocin && parts.bonds
      ? [
          createOxytocinRegion({
            bonds: parts.bonds,
            alone: (ws) => minecraftDataOf(ws.state)?.nearby.players.length === 0,
            moment: playerOxytocinMoment(parts.bonds, parts.selfName ? { self: parts.selfName, memory } : undefined),
            settings: oxytocin,
          }),
        ]
      : []), //                                                                             layer 0, every tick
    // Broca's & Wernicke's language areas: comprehension, cross-situational lexical grounding, inner speech, and turn-taking speech.
    // Listed right before TPJ so TPJ reads this tick's `ws.language` on the same tick.
    ...(hasLanguage
      ? [
          createLanguageRegion({
            ...playerLanguage(parts.bonds, parts.selfName, parts.languageExtras),
            ...(groundedLexicon ? { lexicon: groundedLexicon } : {}),
            settings: language,
            ...(parts.contactWords ? { contactWords: parts.contactWords } : {}),
            readBy: (ws) => {
              const took: Record<keyof LanguageSettings["readers"], unknown> = {
                thalamus:
                  ws.language && (ws.language.comprehended.length > 0 || ws.language.innerSpeech || ws.language.utterance)
                    ? "dressed"
                    : "quiet",
                planner: ws.language?.note ? "noted" : "quiet",
                colliculus: ws.language?.latest?.referent ?? "none",
                focus: round3(
                  readsLanguage("focus") *
                    Math.max(0.35 * level(ws, COMPREHENSION_SIGNAL), 0.2 * level(ws, INNER_SPEECH_SIGNAL)),
                ),
                broca: ws.language?.utterance?.text ?? "silent",
              };
              return Object.fromEntries(
                Object.entries(took).filter(([r]) => readsLanguage(r as keyof LanguageSettings["readers"]) > 0),
              );
            },
          }),
        ]
      : []), //                                                                             layer 1, every tick
    // Temporoparietal junction (rTPJ): tracks nearby individuals, joint attention, simple-root speech and dyadic joint goals.
    ...(hasTpj && parts.bonds
      ? [
          createTpjRegion({
            ...playerTpj(parts.bonds, parts.tpjExtras),
            ...(parts.lexicon && !(languageActive && language.grounding > 0 && groundedLexicon) ? { lexicon: parts.lexicon } : {}),
            settings: tpj,
          }),
        ]
      : []), //                                                                             layer 0, every tick
    // What the prefrontal cortex holds, said again every tick: the goal (its feedback to the areas below) and
    // what it asks the thalamus for. Before the thalamus and instinct, so both read this tick's.
    prefrontalHold, //                                                                      layer 2, every tick
    // The thalamus: the gateway to the deciding layers. It builds what instinct and the planner are told from
    // the full state: the nearest few of each kind (the attention budget), and only what is in view if that is on.
    // Listed just before instinct, so that instinct reads this tick's view. Left out (--regions), they read the full state.
    createThalamusRegion({
      ...playerThalamus(),
      readers: engine ? DECIDERS : [PLANNER],
      ...(readsFrontopolar("colliculus") > 0 || readsLanguage("colliculus") > 0 ? { watched: watchedByGoals } : {}),
      // A harder moment gets a little more information: control enlarges instinct's view.
      ...(reads("view") > 0 ? { enlarge: (reader: string, ws: Workspace) => (reader === "instinct" ? 1 + VIEW_GROWS * reads("view") * control(ws) : 1) } : {}),
      // The feeling, social mindreading and language comprehension go with the body, which is always passed whole.
      ...((hasInsula && (tell.line || !tell.numbers)) || (hasTpj && tpj.readers.thalamus > 0) || readsLanguage("thalamus") > 0
        ? {
            dress: (view: State, ws: Workspace) => {
              const withBody = hasInsula && (tell.line || !tell.numbers) ? withFeeling(view, ws.feeling, tell) : view;
              const withMind = hasTpj ? withSocial(withBody, ws.social, tpj.readers.thalamus) : withBody;
              return readsLanguage("thalamus") > 0 ? withLanguage(withMind, ws.language, readsLanguage("thalamus")) : withMind;
            },
          }
        : {}),
      // The sensory area is told everything the body can know of, with no budget.
      ...(hasSensory ? { whole: [SENSORY], unexpected: (item: { id: string }, ws: Workspace) => surprises(ws).some((s) => s.ids.includes(item.id)) } : {}),
      settings: thalamus,
      nearby: () => (parts.attentionBudget?.() ?? NEUTRAL_BUDGET).nearby,
      // The modulators: what dopamine wants, what the colliculus has got used to, focus, arousal, and how strongly something just stood out.
      usedTo: (item, ws) => 1 - Math.min(ws.damped[`thing ${item.id}`] ?? 1, item.place ? (ws.damped[`${item.kind} at ${item.place}`] ?? 1) : 1),
      focusOf: (ws) => level(ws, FOCUS_SIGNAL, focus.resting),
      arousalOf: (ws) => level(ws, AROUSAL_SIGNAL, 0.5),
      orientingOf: (ws) => level(ws, ORIENTING_SIGNAL),
      // What the amygdala has learned to fear is passed on in full.
      ...(parts.fearOfThing ? { fearOf: (item) => parts.fearOfThing!(item.kind, item.id) } : {}),
      // Asleep (or the planner offline), nobody reads a view: none is built.
      paused: (reader, ws) => up(ws, UPPER_PAUSED_SIGNAL) || (reader === PLANNER && up(ws, PLANNER_OFFLINE_SIGNAL)),
      lookSkill: LOOK_SKILL,
    }), //                                                                                  layer 0, every tick
    // The sensory area: guesses what is in view (what was here a moment ago, what is usual here, what the goal says to
    // expect) and reports only where it was wrong, sharing `unexpected`. Straight after the thalamus, whose view it reads.
    ...(hasSensory
      ? areaRegions(
          createSensoryArea({
            ...playerSensory(),
            strength: cortex.sensory,
            ...(parts.usual ? { usual: parts.usual } : {}),
            parse: conditionsIn(cortex, parts.conditions).parse,
            paused: (ws) => up(ws, UPPER_PAUSED_SIGNAL),
          }),
          LADDER,
        )
      : []), //                                                                             layer 0, every tick
    // The striatum: well-worn choices become habits. Listed before instinct, which is not asked while a habit is acted on.
    ...(parts.striatum && selection.habits > 0 ? [parts.striatum.region] : []), //          layer 0, every tick
    // The motor area: carries out the step the goal is at. A step with a skill is proposed like anything else, at
    // the goal's priority; one without is passed down to instinct as its focus. Before instinct, which reads this tick's.
    ...areaRegions(
      createMotorArea({
        strength: cortex.motor,
        parse: conditions.parse,
        endsItself,
        // A step's skill is one the planner was shown.
        skillProblem: (name) => (menu().some((s) => s.name === name) ? null : "not one of the listed abilities"),
        canStart: (name, target, ws) => !activeRoutineProblem(skills, name, ws) && canStart(name, target),
        towards: (name, target, ws, tried) => activeRoutineProblem(skills, name, ws) ? null : towards(name, target, 0, tried),
        mend: () => ((m) => (m && canStart(m.skill, m.target) ? m : null))(parts.knowledge?.mend?.() ?? null),
        blockedWhy: (() => {
          const CANNOT_START_GRACE_MS = 4_000;
          let blockedSince: { key: string; at: number } | null = null;
          return (name, target, ws) => {
            const mismatch = activeRoutineProblem(skills, name, ws);
            if (mismatch) return mismatch;
            // (Asked after `towards` in the same tick: a look that could not be made is part of the reason.)
            const immediate = ((own) => (noLook ? `${own ? `${own}; ` : ""}looking for it will not help: ${noLook}` : own))(immediateBlockedWhy(name, target, ws));
            if (immediate !== null) return immediate;
            const key = `${ws.goal?.setAt ?? 0}:${ws.goal?.stepsDone ?? 0}:${name}:${target ?? ""}`;
            const now = ws.state.timestamp;
            if (!blockedSince || blockedSince.key !== key) {
              blockedSince = { key, at: now };
              return null;
            }
            if (now - blockedSince.at >= CANNOT_START_GRACE_MS) {
              return `preconditions not met to start ${name}${target ? ` (${target})` : ""}`;
            }
            return null;
          };
        })(),
        ...(parts.usualMs ? { usualMs: parts.usualMs } : {}),
        ...(parts.stepEnded ? { stepEnded: parts.stepEnded } : {}),
        // Idling uses no part of the body: a step that waits has no usual length.
        rests: (name) => skills.find((s) => s.name === name)?.parts?.length === 0,
        // Alarm can take the planner out of charge: its goal's steps are then worth less, or nothing. The alarm's own goal counts in full.
        weightOf: (goal: Goal, ws) => (goal.setBy === NORADRENALINE ? 1 : up(ws, PLANNER_OFFLINE_SIGNAL) ? 0 : level(ws, PLANNER_WEIGHT_SIGNAL, 1)),
        paused: (ws) => up(ws, UPPER_PAUSED_SIGNAL),
        // Chunks: the chain of abilities that got a step finished is noted; three times the same, and it is ready to be a skill.
        ...(chunks
          ? {
              chains: {
                // What a reflex or an urge of the body did is left out: everything else the brain chose counts.
                counts: (event) => event.by !== undefined && !BODY_REGIONS.includes(event.by),
                link: (skill, target, ws) => ((kind) => (kind === null ? null : { skill, ...(kind === undefined ? {} : { target: kind }) }))(chunks.targetAsKind(target, ws.state)),
                finished: (doneWhen, links) => chunks.chains.finished(doneWhen, links),
                // A learned skill is judged by its own test: finished, and its "done when" true just after.
                ended(event, ws) {
                  const test = chunks.learned.testOf(event.skill);
                  if (test === null || event.type === "interrupted") return;
                  chunks.learned.ran(event.skill, event.type === "done" && (test === undefined || (conditions.parse(test)?.holds(ws) ?? true)));
                },
              },
            }
          : {}),
      }),
      LADDER,
    ), //                                                                                   layer 1, every tick
    // The cingulate: gathers every sign of trouble into one reading (one event counted once), works out whether more
    // effort is worth it (control = trouble × stake × chance − cost) and gives a verdict, and keeps `leave` and
    // `changeable`. After the cerebellum, the sensory and motor areas and the insula, whose signs it gathers.
    // Its readers are listed above (`reads`): the planner's waking, the deciders' gate, instinct's view, focus, alarm,
    // the give-up clock, habits and the three learning rates, each by its own strength.
    ...(hasCingulate
      ? [
          createCingulateRegion({
            ...playerCingulate({
              scorebook,
              skills,
              situationOf,
              stuckStep: stuckNow,
              surprises,
              needs,
              placeOf,
              resting: asleep,
              calls,
            }),
            settings: cingulate,
            quiet: (ws) => up(ws, QUIET_SIGNAL),
            // What the rules from before the cingulate would do, beside what it asks for.
            today: (ws) => ({ plannerWoken: up(ws, REPLAN_SIGNAL) || up(ws, BURST_SIGNAL) || freshStuck(stuckStep(ws), ws) || strongSurprise(ws) !== null, decidersHurried: up(ws, CONFLICT_SIGNAL) }),
            // Who read what this tick (the give-up clock and the habits read it in the loop, by the same strengths).
            readBy: (ws) => readBy(ws),
          }),
        ]
      : []), //                                                                             layer 0, every tick
    // The frontopolar cortex (area 10): paused-branch timekeeping, prospective cues across set-aside goals,
    // counterfactual alternative tracking, and habit vs deliberation reliability arbitration.
    ...(hasFrontopolar
      ? [
          createFrontopolarRegion({
            ...playerFrontopolar({
              skills,
              ctx,
              scorebook,
              conditions: conditionsIn(cortex, parts.conditions),
              stuckStep: stuckNow,
              ...(parts.striatum ? { habitWrongCount: () => parts.striatum!.counts().wrong } : {}),
              mismatch,
              paused: (ws) => asleep(ws) || up(ws, UPPER_PAUSED_SIGNAL),
            }),
            settings: frontopolar,
            readBy: (ws) => {
              const took: Record<keyof FrontopolarSettings["readers"], unknown> = {
                stack: ws.frontopolar && ws.frontopolar.satisfiedAside.length > 0 ? "pruned" : "idle",
                planner: ws.frontopolar?.note ? "noted" : "quiet",
                colliculus: ws.frontopolar?.watchFor.length ?? 0,
                loaded: ws.frontopolar?.cue?.skill ?? "none",
                habit: readsFrontopolar("habit") * (ws.frontopolar?.deliberate ?? 0) >= DELIBERATE_YIELDS_AT ? "gives way" : "kept",
                search: round3(readsFrontopolar("search") * (ws.frontopolar?.explore ?? 0)),
              };
              return Object.fromEntries(Object.entries(took).filter(([r]) => readsFrontopolar(r as keyof FrontopolarSettings["readers"]) > 0));
            },
          }),
        ]
      : []), //                                                                             layer 1, every tick
    ...(engine ? areaRegions(
      createInstinctArea({
        // Jev is asked about, and shown, only what the thalamus passes on (`ws.view("instinct")`).
        // The goal reaches it as the feedback of the area above (the motor area, which may add the step to attend to; else the prefrontal cortex).
        engine,
        questions: (ws, feedback) => instinct.questions(ws, feedback),
        toProposals: instinct.toProposals,
        // Asleep and undisturbed: the brainstem pauses the deciding layers, so no engine calls are made.
        // Asleep: no engine calls. Drowsy: fewer. Anything urgent, or an alarm interrupt, goes straight through.
        // Acting on a habit: Jev is not asked (the striatum lets a call through every few seconds).
        paused: (ws) => up(ws, UPPER_PAUSED_SIGNAL) || up(ws, HABIT_SIGNAL) || held("instinct", ws, up(ws, INTERRUPT_SIGNAL) || up(ws, BURST_SIGNAL)),
        // Short-circuit rest-only menus (`["idle"]`) so subcortical exploration drives act without burning an engine call.
        rests: (skill) => skills.find((s) => s.name === skill)?.parts?.length === 0,
      }),
      LADDER,
    ) : []),
    createPatienceRegion({
      // The outlook is worked out from the same needs dopamine is paid for, and from the stress they do not already account for.
      needs: (ws) => [...needs(ws), ...stressOnOutlook(needs(ws), ws.signals[STRESS_SIGNAL]?.value, patience.stress)],
      settings: patience,
      effects: () => ({ persistence: persistence.status(Date.now()) }),
    }), //                                                                                  layer 0, every tick
    prefrontal, //                                                                          layer 2, every 15 s
  ];
  if (!only) return all;
  // An area's every-tick half goes with its area.
  const unknown = only.filter((name) => !all.some((r) => areaOf(r.name) === name));
  if (unknown.length) throw new Error(`Unknown region(s): ${unknown.join(", ")}. Use: ${all.map((r) => r.name).join(", ")}`);
  return all.filter((r) => only.includes(areaOf(r.name)));
}

/**
 * How hard the worst unanswered need presses (0 to 1), for search: the ordinary needs as they
 * press right now (silent while danger does: that is alarm's business), each by its weight.
 */
function unanswered(needs: readonly NeedReading[]): number {
  return Math.min(1, Math.max(0, ...needs.filter((n) => n.rank === 0).map((n) => n.weight * n.pressing)));
}

/** The player's dopamine region: every reward rule, the situation labels and cues, tuned by personality. */
/** The deciding layers: the only regions that read a view of the state. */
const PLANNER = "prefrontal";
const MOTOR = "motor";
const INSTINCT = "instinct";
/** The regions whose proposals are the body's own (reflexes, urges, the turn of the head, bedtime): what they do is never part of a learned skill. */
const BODY_REGIONS = ["reflex", "medulla", "brainstem", "colliculus", "reticular"];
const SENSORY = "sensory";
/**
 * THE LADDER: the areas of the cortex, lowest first. What an area finds goes up it; what the area
 * above expects (the goal) comes down. To add an area, write it and name it here in its place.
 */
export const LADDER = [SENSORY, "instinct", MOTOR, PLANNER];
/** The areas the thalamus builds a view for. */
export const DECIDERS = ["instinct", PLANNER];

/** The conditions in force: the game side's vocabulary while the bot's `cortex.conditions` is on, else none. */
export const conditionsIn = (cortex: CortexSettings, conditions: Conditions | undefined): Conditions => (cortex.conditions > 0 && conditions ? conditions : NO_CONDITIONS);

/**
 * THE GOAL CHANNEL: the basal ganglia's contest for what the prefrontal cortex holds. Give it to
 * the workspace: every goal a region offers goes through it. A protected goal (the forced
 * retreat) stands until its own "done when" is true.
 */
export function createGoalGate(cortex: CortexSettings, conditions?: Conditions) {
  const known = conditionsIn(cortex, conditions);
  return createGoalChannel({ strength: cortex.goalGate, done: (goal, ws) => known.parse(goal.doneWhen)?.holds(ws) ?? null });
}

/** THE GOAL STACK: the channel's rule for setting a goal aside instead of wiping it. Give it to the workspace beside the goal gate (left out at strength 0). */
export function createGoalStacking(cortex: CortexSettings, conditions?: Conditions) {
  const known = conditionsIn(cortex, conditions);
  const done = (goal: Goal, ws: Workspace) => known.parse(goal.doneWhen)?.holds(ws) ?? null;
  return {
    satisfied: (goal: Goal, ws: Workspace) => Boolean(goal.doneWhen) && done(goal, ws) === true,
    ...(cortex.stack > 0 ? { goalStack: createGoalStack({ strength: cortex.stack, done }) } : {}),
  };
}
/** The skill that turns the head: its target is not a task. */
const LOOK_SKILL = "look_at";

export function createPlayerDopamine(parts: {
  scorebook: Scorebook;
  novelty: NoveltyMemory;
  personality: DopaminePersonality;
  /** The reward rules for things that happen. Default: every one the player has. */
  rules?: RewardRule[];
  /** Boredom, if something else reads it too (the rule keeps its own level, so there must be only one). Default: made here. */
  boredom?: RewardRule;
  /** The skills that would head toward a thing right now. */
  skillsToward(thing: Thing): string[];
  /** How far the size of a surprise sets how fast it is learned from (0 to 1). Default: 0 (always in full). */
  surpriseLearning?: number;
  /** Asleep: cues propose nothing. Default: never. */
  asleep?(ws: Workspace): boolean;
  /** Something notable just happened, 0 to 1: runs that end just after are learned from in full. Default: never. */
  noticed?(ws: Workspace): number;
  /** Told each tick what is wanted in view. Default: nobody. */
  onCues?(cues: Cue[]): void;
  /** Told of each surprise as a run is learned from. Default: nobody. */
  onSurprise?(surprise: number, at: number): void;
  /** What the learning step is multiplied by right now. Default: 1. */
  rateScale?(ws: Workspace): number;
  /** Whether a skill uses any part of the body: time on one that does not is rest, not effort. Default: every skill does. */
  usesBody?(skill: string): boolean;
}): Region {
  const { scorebook, novelty, personality } = parts;
  // Memory of places: what it has learned about and cannot sense now, costed by the walk there.
  const remembered = rememberedThings(() => scorebook.things(), personality.wastedEffort);
  // Boredom is a need too, but it lives in dopamine's own novelty memory, so it is read here beside the body's.
  const boredom = parts.boredom ?? curiosity(novelty, personality.noveltyBonus);
  const bored = (state: State) => {
    const level = boredom.level?.(state);
    return typeof level === "number" && Number.isFinite(level) ? [{ name: boredom.name, kind: boredom.need, level: Math.min(1, Math.max(0, level)), rank: 0, weight: 1 }] : [];
  };
  return createDopamineRegion({
    rules: [...(parts.rules ?? playerRewards), boredom],
    // The needs as the hypothalamus read them (or, with it left out, the same reading from the state).
    // Boredom's level is read here, at dopamine's turn (its rule moves it); how far the time of day
    // and stress quieten it comes from the hypothalamus, when it is there.
    needs: { now: (ws) => pressing([...needsNow(ws), ...bored(ws.state).map((b) => ({ ...b, pressing: b.level * quietened(ws.needs?.inner?.find((n) => n.name === b.name)) }))]), fresh: newLife, say: (name, moment) => sayNeed(name, moment.before, moment.after) },
    situationOf,
    scorebook,
    // Effort that comes to nothing costs something; the personality says how much (0: never).
    ...(personality.wastedEffort > 0 ? { effortOf: (moment: RewardMoment) => personality.wastedEffort * effortSpent(moment, parts.usesBody) } : {}),
    situationWorth: personality.situationWorth,
    wanting: personality.wanting,
    learningRate: personality.learningRate,
    restingDA: personality.restingDA,
    thingsOf: (state) => [...thingsInView(state), ...remembered(state)],
    cueThingsOf: (state) => [...approachableThings(state), ...remembered(state)],
    skillsToward: parts.skillsToward,
    ...(parts.asleep ? { asleep: parts.asleep } : {}),
    ...(parts.surpriseLearning === undefined ? {} : { surpriseLearning: parts.surpriseLearning }),
    ...(parts.noticed ? { noticed: parts.noticed } : {}),
    ...(parts.onCues ? { onCues: parts.onCues } : {}),
    ...(parts.onSurprise ? { onSurprise: parts.onSurprise } : {}),
    ...(parts.rateScale ? { rateScale: parts.rateScale } : {}),
  });
}

/** How much of its level a need read by the hypothalamus presses at, before the more vital ones have their say (1 with nothing known). */
function quietened(reading: NeedReading | undefined): number {
  return reading && reading.level > 0 && reading.tuned !== undefined ? reading.tuned / reading.level : 1;
}

/** The striatum's own region: its proposal is a decider's choice made without asking, not a request of the body. */
const STRIATUM = "striatum";
/** Whether a decider's option is a rival to what the body asks: it would use the same body parts, or it is to do nothing with the body at all (idling instead). */
const rivals = (asked: readonly string[] | undefined, option: readonly string[] | undefined) => asked?.length !== 0 && (option?.length === 0 || share(asked, option));
/** A threat this pressing is on the bot: nothing waits. */
const ON_IT = 1;

/**
 * THE BASAL GANGLIA: the one place that decides which proposal goes ahead. Every rule about who
 * wins is a named term in this list (packages/basal-ganglia/src/terms), in order:
 * score = (urgency + the go terms) × the no-go terms; a gate removes a candidate; a term marked
 * "works on" another scales that one's strength. A full-urgency candidate always wins at once.
 * There is one contest for each channel of the body (body-channels.ts), and a near tie is waited
 * on for a moment. To add a rule about who wins, add a term here.
 */
export function createArbiter<Ctx>(parts: SelectionParts<Ctx> & { work?: OngoingWork }): Arbiter {
  const read = selectionInputs(parts);
  const selection = parts.selection ?? DEFAULT_SELECTION;
  const uses = partsOf(parts.skills);
  const hasCtx = "ctx" in parts && parts.ctx !== undefined;
  const canRun = (name: string, target?: string) => {
    try {
      return parts.skills.find((s) => s.name === name)?.canRun(parts.ctx as Ctx, target) ?? false;
    } catch {
      return false;
    }
  };
  return createBasalGanglia({
    terms: [
      {
        name: "current-task",
        kind: "gate",
        amount({ action, urgency, region }, ws) {
          if (!("skill" in action)) return 1;
          if (urgency >= 1) return 1;
          if (activeRoutineProblem(parts.skills, action.skill, ws)) return 0;
          if (parts.work) return parts.work.gate(ws, action) ? 0 : 1;
          // Replays without live targets use only evidence available in the trace.
          // Harvest already walks to its block. Keep the cue signal but remove
          // the duplicate request before it can suppress work in either channel.
          const run = ws.current;
          if (action.skill !== "go_to" || run?.skill !== "harvest" || !run.target ||
              (region !== "acetylcholine" && region !== "dopamine" && region !== INSTINCT)) return 1;
          const data = minecraftDataOf(ws.state);
          if (!data || data.self.locomotion.stuck || data.self.displaced || ws.trouble?.verdict === "leave it" ||
              (ws.goal?.setAt ?? 0) > run.startedAt || (ws.goal?.stepDoneAt ?? 0) > run.startedAt) return 1;
          const named = run.target.startsWith("nearest:");
          if (named) {
            // A passing cue should not redirect a planned harvest while its own walk is succeeding.
            const step = ws.goal?.specs[ws.goal.stepsDone];
            const kind = run.target.slice("nearest:".length);
            if (region === INSTINCT || step?.skill !== run.skill || step.target !== run.target ||
                ws.needs?.desperate || unsafeForGathering(data) || data.nearby.players.length || data.nearby.spoken?.length ||
                (data.nearby.hazards.length && !data.nearby.blocks.some(b => b.id === action.target && compatibleItem(b.type, kind))) ||
                !stockTargets(ws)?.some(w => compatibleItem(kind, w.item) && shortfall(data.self.inventory, w))) return 1;
          } else if (!run.target.startsWith("pos:") || action.target !== run.target) return 1;
          const status = parts.persistence?.status?.(parts.now?.() ?? Date.now());
          if (named && !status) return 1;
          if (status && (status.skill !== run.skill || status.progress <= 0)) return 1;
          const valid = hasCtx ? canRun(run.skill, run.target) : data.nearby.blocks.some((b) => b.id === run.target);
          return valid ? 0 : 1;
        },
      },
      {
        name: "remaining-work",
        kind: "gate",
        amount({ action, urgency, region }, ws) {
          if (!("skill" in action) || urgency >= 1) return 1;
          const skill = parts.skills.find(s => s.name === action.skill);
          // Motor recovery can be gathering ingredients for a different, blocked step.
          const step = ws.goal?.specs[ws.goal.stepsDone];
          if (region === MOTOR && step && step.skill !== action.skill && !minecraftDataOf(ws.state)?.self.demand) return 1;
          return skill && remainingWork(skill, action.target, ws) === 0 ? 0 : 1;
        },
      },
      ...(hasCtx ? [runnable({ canRun })] : []),
      ...(parts.refractory
        ? [
            refractory({
              tracker: parts.refractory,
              fingerprintOf: (ws) => stateFingerprintOf(ws.state),
              ...(parts.now ? { now: parts.now } : {}),
            }), //                                                                     gate: fast zero-progress failure refractory period
          ]
        : []),
      givenUp({ heldBack: read.heldBack }), //                                       gate: a skill just given up on waits (deciders only)
      standingChoice({ keep: (c, ws) => {
        const action = c.action;
        if (parts.work?.gate(ws, action)) return false;
        if (uses(action, ws)?.length === 0 || c.region === "obligation") return false;
        if (!("skill" in action)) return true;
        const skill = parts.skills.find(s => s.name === action.skill);
        return !skill || remainingWork(skill, action.target, ws) !== 0;
      } }), //       the running active skill's choice stands while its layer is silent (never locks in non-motor rest)
      learnedValue({ valueOf: (skill, ws) => (uses({ skill }, ws)?.length === 0 ? 0 : read.valueOf(skill, ws)) }), // go: what dopamine has learned active skills are worth here (rest is null baseline)
      stay({ bonusOf: read.stayOf }), //                                             go: the running skill, while it is getting somewhere
      switching({ factorOf: read.switchingOf }), //                                    on stay: searching makes switching easier
      urgeLoosensStay({ urgeOf: read.urgeOf }), //                                     on stay: a bodily urge loosens it
      {
        name: "alternative",
        kind: "no-go",
        byVote: true,
        amount(candidate, ws, vote) {
          const { action } = candidate;
          if (!("skill" in action) || candidate.urgency >= 1) return 1;
          const skill = parts.skills.find(s => s.name === action.skill);
          if (pickupSupersedes(candidate, ws, vote)) return 0;
          // A background scan can win normally, but its availability is not a
          // reason to discount a real need or abandon the last unit of work.
          const competes = (other: Candidate) => !other.incidental && rivals(uses(other.action, ws), uses(action, ws));
          const value = parts.work?.alternativeValue(ws, candidate, vote, competes);
          if (value !== undefined && value < 1) return value;
          const left = skill && remainingWork(skill, action.target, ws);
          if (left == null || left >= 1) return 1;
          // A small remaining gain yields to a feasible, competing need or obligation.
          let rival = 0;
          for (const other of vote) {
            if (other === candidate || !("skill" in other.action) || other.action.skill === action.skill) continue;
            if ((other.layer === 0 || other.region === "obligation") && competes(other))
              rival = Math.max(rival, other.urgency);
          }
          return 1 - rival * (1 - left);
        },
      },
      holdForWant({ holdOf: read.holdOf }), //                                       no-go: while something is wanted (deciders only)
      restraint({ strengthOf: read.brakeStrengthOf, brake: read.brake }), //         no-go: the patience brake on what has cost the bot (deciders only)
      desperateEasesRestraint({ desperateOf: read.desperateOf, most: read.desperateEases }), // on restraint: a desperate need loosens it
      // no-go: a choice the goal holds back (the planner's veto), on instinct's choices, habits and the goal's own steps; never a reflex or upkeep, and it eases as a vital need presses
      heldBack({ strength: (parts.cortex ?? DEFAULT_CORTEX).veto, chosen: (c) => c.region === INSTINCT || c.region === STRIATUM || c.region === MOTOR, holdOf: read.vetoOf, pressing: read.desperateOf }),
      // no-go: a request of the body holds back the deciders' rivals for the same body parts
      bodyFirst({ strength: selection.bodyFirst, body: (c) => !c.incidental && c.layer === 0 && c.region !== STRIATUM, clash: (asks, option, ws) => rivals(uses(asks.action, ws), uses(option.action, ws)) }),
      // A ready, more pressing material obligation can also outweigh the
      // momentum of an optional plan. Neither holds back the body's requests.
      inHand({
        strength: selection.inHand ?? 1,
        above: c => c.region === MOTOR || c.region === "obligation",
        below: c => c.region === INSTINCT || c.region === MOTOR,
        clash(asks, option, ws) {
          if (asks.region === MOTOR && option.region !== INSTINCT) return false;
          if (asks.region === "obligation") {
            if (ws.goal?.protected || asks.urgency <= option.urgency || !("skill" in asks.action)) return false;
            const { skill, target } = asks.action;
            const job = parts.skills.find(s => s.name === skill);
            if (!job || !(remainingWork(job, target, ws) ?? 0)) return false;
          }
          return rivals(uses(asks.action, ws), uses(option.action, ws));
        },
      }),
      // no-go: non-motor rest (`parts: []` skill, never `{ keepGoing: true }`) is the null baseline — yields to motor steps, to subcortical exploration drives, and to any active motor skill while a survival/resource need presses
      restYields({
        strength: (parts.cortex ?? DEFAULT_CORTEX).motor,
        step: (c) => c.region === MOTOR,
        rests: (c, ws) => (c.layer >= 1 || c.region === STRIATUM) && "skill" in c.action && uses(c.action, ws)?.length === 0,
        yieldTo: (other, ws) =>
          "skill" in other.action &&
          uses(other.action, ws)?.length !== 0 &&
          (other.region === "dopamine" ||
            other.region === "acetylcholine" ||
            (ws.needs?.readings ?? []).some((n) => n.pressing >= 0.25 && n.name !== "affiliation" && n.name !== "novelty")),
      }),
    ],
    body: bodyOf(parts.skills, { channels: selection.channels, ...(parts.sameTime === undefined ? {} : { sameTime: parts.sameTime }) }),
    wait: {
      strength: selection.wait,
      pressing: (ws) => (ws.signals[THREAT_SIGNAL]?.value ?? 0) >= ON_IT,
      ...(parts.work && { equivalent: parts.work.sameOperation }),
    },
    ...(parts.onChoice ? { onChoice: parts.onChoice } : {}),
  });
}
