// Wernicke's (BA22) and Broca's (BA44/45) language settings: comprehension, cross-situational
// lexical grounding, silent phonological-loop inner speech, overt speech production, and workspace readers.

export interface LanguageReaders {
  /** Dresses `instinct` and `prefrontal` thalamic views with comprehended frames and inner speech. */
  thalamus: number;
  /** Wakes or informs `prefrontal` on actionable trusted-partner `warn` / `request` / `direct` notes. */
  planner: number;
  /** Adds `ws.language.latest.referent` to `colliculus` goal-watched targets. */
  colliculus: number;
  /** Feeds `comprehension` and `inner_speech` acetylcholine boosts into `focus`. */
  focus: number;
  /** Emits Broca's overt `speak` motor proposals onto the workspace. */
  broca: number;
}

export interface LanguageSettings {
  /** Wernicke's area (`BA22`) comprehension strength, 0 to 1 (0: off). */
  wernicke: number;
  /** Broca's area (`BA44/45`) speech-production & turn-taking strength, 0 to 1 (0: off). */
  broca: number;
  /** Dorsal-stream silent phonological-loop (`innerSpeech`) strength, 0 to 1 (0: off). */
  innerSpeech: number;
  /** Cross-situational Hebbian lexical grounding (`lexicon.json`) strength, 0 to 1 (0: off). */
  grounding: number;
  /** How far each downstream reader acts on `ws.language`, 0 to 1. */
  readers: LanguageReaders;
}

export const ALL_LANGUAGE_READERS: LanguageReaders = {
  thalamus: 1,
  planner: 1,
  colliculus: 1,
  focus: 1,
  broca: 1,
};

export const NO_LANGUAGE_READERS: LanguageReaders = {
  thalamus: 0,
  planner: 0,
  colliculus: 0,
  focus: 0,
  broca: 0,
};

export const DEFAULT_LANGUAGE: LanguageSettings = {
  wernicke: 1,
  broca: 1,
  innerSpeech: 1,
  grounding: 1,
  readers: { ...ALL_LANGUAGE_READERS },
};

/** Shadow mode: runs Wernicke, Broca, inner speech and grounding into `ws.language` and traces, with all readers at 0. */
export const SHADOW_LANGUAGE: LanguageSettings = {
  ...DEFAULT_LANGUAGE,
  readers: { ...NO_LANGUAGE_READERS },
};

/** All language modules and readers off (`ws.language` is null). */
export const NO_LANGUAGE: LanguageSettings = {
  wernicke: 0,
  broca: 0,
  innerSpeech: 0,
  grounding: 0,
  readers: { ...NO_LANGUAGE_READERS },
};

/** Validates language settings, returning a plain-words problem or null. */
export function languageProblem(s: LanguageSettings): string | null {
  for (const key of ["wernicke", "broca", "innerSpeech", "grounding"] as const) {
    const value = s?.[key];
    if (typeof value !== "number" || !(value >= 0 && value <= 1)) {
      return `language.${key} must be a number from 0 to 1, got ${JSON.stringify(value)}`;
    }
  }
  if (!s.readers || typeof s.readers !== "object") {
    return "language.readers must be an object of reader strengths";
  }
  for (const key of ["thalamus", "planner", "colliculus", "focus", "broca"] as const) {
    const value = s.readers[key];
    if (typeof value !== "number" || !(value >= 0 && value <= 1)) {
      return `language.readers.${key} must be a number from 0 to 1, got ${JSON.stringify(value)}`;
    }
  }
  return null;
}
