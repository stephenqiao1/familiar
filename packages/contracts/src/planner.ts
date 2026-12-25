import type { Expectation, Goal, HoldBack, IfThen, ItemWant, Step } from "./brain.js";

/** What a planner is asked: the situation in words, and the goal it set last time. */
export interface PlanRequest {
  situation: string;
  currentGoal: Goal | null;
  /** The notes it has kept (its working memory), each a key and a line. Left out when it keeps none. */
  notes?: PlannerNote[];
  /** Why it is asked now and not at its usual time (a step is stuck), in words. Left out when asked on the clock. */
  woken?: string;
  /** Asked a second time: the plan it just gave was checked and one step looked poor. Which step and why, in words. Left out the first time. */
  sentBack?: string;
  /** Goals set aside under the current one, one line each, the one that comes back first first. Left out with none. */
  setAside?: string[];
  /** Optional static reference block (abilities, condition forms, reflex rules) placed in the cached system prompt instead of the per-call user message. */
  staticContext?: string;
  /** Exact capabilities supplied by the simulation. Never parse names out of private observations when present. */
  abilityNames?: string[];
}

/** A planner's answer. */
export interface Plan {
  goal: string;
  /** Each step as text alone, or in full (a skill, a target, a "done when"). */
  steps: (string | Step)[];
  reason: string;
  /** How much the goal matters, 0 to 1. Default: 0.5. */
  priority?: number;
  /** What to carry for this goal. Default: nothing. */
  wants?: ItemWant[];
  /** Kinds of things to watch for while pursuing this goal. Default: none. */
  watchFor?: string[];
  /** Responses to load in advance: when the thing appears, do the skill at once. At most 3. Default: none. */
  ifThen?: IfThen[];
  /** Soft reflexes to hold back while pursuing this goal: a name (in full, for as long as the goal), or with a strength and an end. Default: none. */
  holdBack?: (string | Pick<HoldBack, "name" | "strength" | "until" | "of">)[];
  /** Kinds or ids of things to be told about in full from now on (what it is shown is a selection). At most 5. Default: none. */
  detail?: string[];
  /** What to expect while pursuing this goal: the sensory area reports one that does not hold. At most 3. Default: none. */
  expect?: Expectation[];
  /** The notes to keep from now on: each one it was shown that it still wants (as it is, or with new text), and any new one. One it leaves out three plans running is dropped. Default: none. */
  notes?: PlannerNote[];
  /** Keys of notes to drop at once. Default: none. */
  dropNotes?: string[];
  /** How many steps of the goal it was shown (`currentGoal`) are finished now. Default: 0. */
  stepsDone?: number;
  /** True: this goal is a detour. The current goal is set aside as it is (its steps and how far it got) and comes back when this one is finished. Default: this goal replaces the current one. */
  under?: boolean;
}

/** A routine the bot has found to work, to be given a name: its steps in order, and what it brings about. */
export interface NameRequest {
  steps: { skill: string; target?: string }[];
  doneWhen: string;
  /** Names that are already in use. */
  taken: string[];
}

/**
 * One note the planner keeps. A note that says something about the world or the agent (and not
 * only what was tried) can carry `dropWhen`: a condition, in the game side's vocabulary, that
 * shows the note no longer holds. It is dropped the moment that is so, without waiting for a plan.
 */
export interface PlannerNote {
  key: string;
  text: string;
  dropWhen?: string | null;
}

/** What a planner is shown at a review: its notes, the day's notable memories, and how the agent feels. */
export interface ReviewRequest {
  notes: PlannerNote[];
  memories: string[];
  /** The feeling in a few words; null when it is not known. */
  feeling: string | null;
}

/** A review's answer: the notes to keep (as a plan gives them), and keys to drop. A review changes nothing else. */
export type Review = Pick<Plan, "notes" | "dropNotes">;

/** Token counts and estimated USD spend from one or more planner API calls since the last drain. */
export interface PlannerUsage {
  model: string;
  calls: number;
  inputTokens: number;
  cacheWriteTokens: number;
  cacheReadTokens: number;
  outputTokens: number;
  costUsd: number;
}

/** One try of a way to get a thing: whether it gave the thing, and how things stood (facts in plain words). */
export interface WayTry {
  gave: boolean;
  facts: string[];
}

/** Asked why a way that has given a thing sometimes does not: the way in words, its tries, and the abilities there are. */
export interface ExplainRequest {
  way: string;
  tries: WayTry[];
  abilities: string[];
  /** The facts `because` may be: those of the tries that gave nothing, without any already thought and found wrong. */
  mayBe: string[];
  /** Facts already thought to explain it that did not hold up. */
  ruledOut: string[];
}

/**
 * A planner's thought on why a way let the agent down. `because` must be one of the facts of the
 * tries that gave nothing, word for word: every later try then tests it. `so` is what to do when
 * that fact is so again (one ability, and what to aim it at), or null when nothing can be done.
 */
export interface Explained {
  because: string;
  so: { skill: string; target?: string | null } | null;
  why: string;
}

/** Anything that turns a described situation into a goal (e.g. an LLM). */
export interface Planner {
  name: string;
  /** Configured model identifier for run metadata. */
  readonly model?: string;
  /** Skip building a request while a remote provider is unavailable. */
  coolingDown?(): boolean;
  plan(request: PlanRequest, signal?: AbortSignal): Promise<Plan>;
  /** Names a routine in one word and describes it in one line. Optional: without it the routine is named after its steps. */
  nameRoutine?(request: NameRequest, signal?: AbortSignal): Promise<{ name: string; description: string }>;
  /** Thinks about why a way that has worked gave nothing. Optional: without it a way that lets the agent down is only counted. */
  explain?(request: ExplainRequest, signal?: AbortSignal): Promise<Explained>;
  /** Looks back at rest and changes its notes, nothing else. Optional: without it there are no reviews. */
  review?(request: ReviewRequest, signal?: AbortSignal): Promise<Review>;
  /** Drains token usage and estimated USD cost accumulated since the previous `takeUsage()` call, if measured. */
  takeUsage?(): PlannerUsage | null;
}
