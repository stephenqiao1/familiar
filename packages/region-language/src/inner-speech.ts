// Dorsal-stream phonological loop (Baddeley 2003; Geva et al. 2011):
// silently rehearses a compact 1..maxWords grounded inner-speech phrase on `ws.language.innerSpeech`
// from actionable partner turns, the active goal step, or prospective `watchFor` cues—even when alone.

import type { Goal, MeaningFrame } from "@familiar/contracts";
import { tokenizeSpeech, type GroundedLexicon } from "./lexicon.js";

export const INNER_SPEECH_REFRESH_MS = 2_000;
export const INNER_SPEECH_HOLD_MS = 6_000;
export const INNER_SPEECH_SIGNAL = "inner_speech";

export interface InnerSpeechInput {
  latest: MeaningFrame | null;
  goal: Goal | null;
  pausedWatchFor?: readonly string[];
  lexicon: GroundedLexicon;
  now: number;
  strength: number;
}

export interface InnerSpeechResult {
  phrase: string | null;
  strength: number;
}

export interface InnerSpeechKeeper {
  rehearse(input: InnerSpeechInput): InnerSpeechResult;
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;
const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

function phraseFromFrame(frame: MeaningFrame, lexicon: GroundedLexicon, maxWords: number): string | null {
  const head =
    frame.speechAct === "warn"
      ? "careful"
      : frame.speechAct === "request"
        ? "help"
        : frame.words[0] ?? "go";
  const parts: string[] = [head];
  if (frame.referent) {
    const refWord = lexicon.wordFor(frame.referent);
    if (!parts.includes(refWord)) parts.push(refWord);
  } else if (frame.words[1] && !parts.includes(frame.words[1])) {
    parts.push(frame.words[1]);
  }
  if (frame.direction && !parts.includes(frame.direction)) parts.push(frame.direction);
  return parts.slice(0, maxWords).join(" ") || null;
}

function phraseFromGoal(goal: Goal, lexicon: GroundedLexicon, maxWords: number): string | null {
  const stepText = goal.specs[goal.stepsDone]?.text ?? goal.steps[goal.stepsDone] ?? goal.text;
  if (!stepText) return null;

  // Preserve snake_case world kinds (e.g. "iron_ore", "oak_log") long enough to ground them via lexicon.wordFor.
  const rawTokens = stepText
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z_\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  const mapped: string[] = [];
  for (const raw of rawTokens) {
    if (raw.includes("_")) {
      const w = lexicon.wordFor(raw);
      if (w && !mapped.includes(w)) mapped.push(w);
      continue;
    }
    const sub = tokenizeSpeech(raw);
    for (const token of sub) {
      const resolved = lexicon.resolve(token, 0.5);
      const word = resolved ? lexicon.wordFor(resolved.referent) : token.slice(0, 12);
      if (word.length >= 2 && !mapped.includes(word)) mapped.push(word);
    }
  }
  if (mapped.length === 0) return null;
  return mapped.slice(0, maxWords).join(" ");
}

/** Pure helper computing this tick's target inner-speech cue before phonological-loop hold decay. */
export function rehearseInnerSpeech(input: InnerSpeechInput): InnerSpeechResult {
  const s = clamp01(input.strength);
  if (s <= 0) return { phrase: null, strength: 0 };

  const maxWords = Math.max(1, input.lexicon.maxWords());
  const { latest, goal, pausedWatchFor = [], now, lexicon } = input;

  if (
    latest &&
    now - latest.at <= INNER_SPEECH_HOLD_MS &&
    (latest.speechAct === "warn" || latest.speechAct === "request" || latest.speechAct === "direct")
  ) {
    const phrase = phraseFromFrame(latest, lexicon, maxWords);
    if (phrase) return { phrase, strength: round3(0.9 * s) };
  }

  if (goal) {
    const phrase = phraseFromGoal(goal, lexicon, maxWords);
    if (phrase) return { phrase, strength: round3(0.75 * s) };
  }

  const watchKind = pausedWatchFor[0];
  if (watchKind) {
    const phrase = ["watch", lexicon.wordFor(watchKind)].slice(0, maxWords).join(" ");
    return { phrase, strength: round3(0.65 * s) };
  }

  return { phrase: null, strength: 0 };
}

/**
 * Stateful phonological-loop keeper: refreshes inner speech on content change or every
 * `INNER_SPEECH_REFRESH_MS` (`2 s`) and holds decaying verbal traces up to `INNER_SPEECH_HOLD_MS` (`6 s`).
 */
export function createInnerSpeech(): InnerSpeechKeeper {
  let heldPhrase: string | null = null;
  let baseStrength = 0;
  let lastRefreshedAt = -Infinity;
  let lastSourceAt = -Infinity;

  return {
    rehearse(input) {
      const s = clamp01(input.strength);
      if (s <= 0) {
        heldPhrase = null;
        baseStrength = 0;
        return { phrase: null, strength: 0 };
      }

      const fresh = rehearseInnerSpeech(input);
      if (fresh.phrase !== null) {
        if (fresh.phrase !== heldPhrase || input.now - lastRefreshedAt >= INNER_SPEECH_REFRESH_MS) {
          heldPhrase = fresh.phrase;
          lastRefreshedAt = input.now;
        }
        baseStrength = fresh.strength;
        lastSourceAt = input.now;
        return { phrase: heldPhrase, strength: baseStrength };
      }

      if (heldPhrase !== null && input.now - lastSourceAt <= INNER_SPEECH_HOLD_MS) {
        if (input.now - lastRefreshedAt >= INNER_SPEECH_REFRESH_MS) {
          lastRefreshedAt = input.now;
        }
        const remain = Math.max(0.15, 1 - (input.now - lastSourceAt) / INNER_SPEECH_HOLD_MS);
        return { phrase: heldPhrase, strength: round3(baseStrength * remain) };
      }

      heldPhrase = null;
      baseStrength = 0;
      return { phrase: null, strength: 0 };
    },
  };
}
