// One bot's frontopolar cortex (Brodmann area 10): managing paused branches, prospective cues,
// counterfactual alternatives, and reliability arbitration between deliberation and habits.

export interface FrontopolarReaders {
  /** Prunes set-aside goals whose `doneWhen` came true while paused, and ends a fully overrun non-protected detour so the main goal resumes. */
  stack: number;
  /** Wakes or informs the planner when a detour overruns, a prospective cue appears, or an unchosen alternative strongly beats the ongoing course. */
  planner: number;
  /** Keeps `watchFor` kinds from set-aside goals active in the colliculus and thalamus while on a non-protected detour. */
  colliculus: number;
  /** Proposes a set-aside goal's deferred `ifThen` skill at soft cortical urgency when its cue newly appears on a non-protected detour. */
  loaded: number;
  /** Turns down striatum habits when `deliberate` shows model-based predictions are much more reliable than habits. */
  habit: number;
  /** Feeds counterfactual `explore` into noradrenaline's search dial. */
  search: number;
}

export interface FrontopolarSettings {
  /** Cognitive branching timekeeping: tracks detour overrun and already-satisfied set-aside goals (0: off). */
  branch: number;
  /** Prospective memory: watches cues and deferred `ifThen` intentions across set-aside goals while on a detour (0: off). */
  prospective: number;
  /** Counterfactual evaluation: compares the best unchosen alternative against the ongoing course (0: off). */
  alternative: number;
  /** Reliability arbitrator: weighs model-based prediction reliability against model-free habit reliability (0: off). */
  arbitrate: number;
  /** How far each reader acts on the frontopolar reading, 0 to 1. At 0 a reader keeps its prior behaviour. */
  readers: FrontopolarReaders;
}

export const ALL_FRONTOPOLAR_READERS = (strength: number): FrontopolarReaders => ({
  stack: strength,
  planner: strength,
  colliculus: strength,
  loaded: strength,
  habit: strength,
  search: strength,
});

export const FRONTOPOLAR_READERS = Object.keys(ALL_FRONTOPOLAR_READERS(0)) as (keyof FrontopolarReaders)[];

export const DEFAULT_FRONTOPOLAR: FrontopolarSettings = {
  branch: 1,
  prospective: 1,
  alternative: 1,
  arbitrate: 1,
  readers: ALL_FRONTOPOLAR_READERS(1),
};

/** In shadow: every frontopolar reading is worked out and traced, and no reader acts on it. */
export const SHADOW_FRONTOPOLAR: FrontopolarSettings = {
  ...DEFAULT_FRONTOPOLAR,
  readers: ALL_FRONTOPOLAR_READERS(0),
};

/** Every part off: nothing is worked out. */
export const NO_FRONTOPOLAR: FrontopolarSettings = {
  branch: 0,
  prospective: 0,
  alternative: 0,
  arbitrate: 0,
  readers: ALL_FRONTOPOLAR_READERS(0),
};

/** What is wrong with the settings, or null. */
export function frontopolarProblem(settings: FrontopolarSettings): string | null {
  for (const key of ["branch", "prospective", "alternative", "arbitrate"] as const) {
    const value = settings[key];
    if (typeof value !== "number" || !(value >= 0 && value <= 1)) {
      return `frontopolar.${key} must be a number from 0 to 1, got ${JSON.stringify(value)}`;
    }
  }
  for (const key of FRONTOPOLAR_READERS) {
    const value = settings.readers?.[key];
    if (typeof value !== "number" || !(value >= 0 && value <= 1)) {
      return `frontopolar.readers.${key} must be a number from 0 to 1, got ${JSON.stringify(value)}`;
    }
  }
  return null;
}
