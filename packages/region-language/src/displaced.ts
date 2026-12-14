// Unified displaced-reference & propositional symbol grammar (`@familiar/region-language`):
// shared identically across spoken utterances, carved wooden signs, and written ledgers so any
// proposition about an unseen place, past/future/conditional event, lunar gathering, or third-party
// reputation ("ada kept word" / "ada broke word") is decoded into one `MeaningFrame` representation.

export type DisplacedTense = "past" | "now" | "future" | "conditional";
export type ReputationVerdict = "kept_word" | "broke_word" | "broke_rule" | "restored_rule";
export type LunarCue = "fullmoon" | "newmoon";
export type CardinalCompass = "north" | "south" | "east" | "west";

const TENS = ["ten", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"] as const;
const HUNDREDS = [
  "hundred",
  "twohundred",
  "threehundred",
  "fourhundred",
  "fivehundred",
  "sixhundred",
  "sevenhundred",
  "eighthundred",
  "ninehundred",
] as const;

const NUMBER_WORDS = new Map<string, number>([
  ...TENS.map((w, i) => [w, (i + 1) * 10] as const),
  ...HUNDREDS.map((w, i) => [w, (i + 1) * 100] as const),
]);

const COMPASS_STEP: Readonly<Record<CardinalCompass, readonly [number, number]>> = {
  north: [0, -1],
  south: [0, 1],
  east: [1, 0],
  west: [-1, 0],
};

export const DISPLACED_GRAMMAR_WORDS: ReadonlySet<string> = new Set([
  ...NUMBER_WORDS.keys(),
  "before",
  "earlier",
  "yesterday",
  "later",
  "soon",
  "tomorrow",
  "if",
  "when",
  "kept",
  "broke",
  "broken",
  "restored",
  "word",
  "promise",
  "rule",
  "law",
  "norm",
  "fullmoon",
  "newmoon",
  "moon",
  "day",
]);

/** Encodes a block count (`>= 5`) into compact root distance words to the nearest 10 (`140 -> ["hundred", "forty"]`). */
export function distanceToWords(blocks: number): string[] {
  const tens = Math.min(99, Math.max(0, Math.round(Math.abs(blocks) / 10)));
  if (tens <= 0) return [];
  const h = Math.floor(tens / 10);
  const t = tens % 10;
  return [...(h > 0 ? [HUNDREDS[h - 1]!] : []), ...(t > 0 ? [TENS[t - 1]!] : [])];
}

/** Formats a relative `(dx, dz)` offset (east = `+x`, south = `+z`) into compass-distance root words. */
export function formatDisplacedOffset(offset: { dx: number; dz: number }): string[] {
  const legs: [CardinalCompass, number][] = [
    [offset.dz < 0 ? "north" : "south", Math.abs(offset.dz)],
    [offset.dx > 0 ? "east" : "west", Math.abs(offset.dx)],
  ];
  return legs
    .sort((a, b) => b[1] - a[1])
    .flatMap(([dir, dist]) => {
      const distWords = distanceToWords(dist);
      return distWords.length > 0 ? [dir, ...distWords] : [];
    });
}

/**
 * Decodes compass-distance phrases from words or raw text (supporting both root words like
 * `"north sixty east twenty"` and numerals like `"north 60"`).
 */
export function parseDisplacedOffset(words: readonly string[], rawText = ""): { dx: number; dz: number } | null {
  let dx = 0;
  let dz = 0;
  let matched = false;
  let heading: CardinalCompass | null = null;

  for (const w of words) {
    if (w in COMPASS_STEP) {
      heading = w as CardinalCompass;
      continue;
    }
    const val = NUMBER_WORDS.get(w);
    if (val !== undefined && heading !== null) {
      dx += COMPASS_STEP[heading][0] * val;
      dz += COMPASS_STEP[heading][1] * val;
      matched = true;
    }
  }

  if (!matched && rawText) {
    const regex = /\b(north|south|east|west)\s+(\d{1,4})\b/gi;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(rawText)) !== null) {
      const dir = m[1]!.toLowerCase() as CardinalCompass;
      const dist = Number(m[2]);
      if (Number.isFinite(dist) && dist > 0) {
        dx += COMPASS_STEP[dir][0] * dist;
        dz += COMPASS_STEP[dir][1] * dist;
        matched = true;
      }
    }
  }

  return matched ? { dx, dz } : null;
}

export function parseDisplacedTense(words: readonly string[]): DisplacedTense {
  if (words.includes("if") || words.includes("when")) return "conditional";
  if (words.includes("later") || words.includes("soon") || words.includes("tomorrow")) return "future";
  if (words.includes("before") || words.includes("earlier") || words.includes("yesterday")) return "past";
  return "now";
}

export function parseLunarCue(words: readonly string[], rawText = ""): LunarCue | undefined {
  if (words.includes("fullmoon") || /\bfull\s*moon\b/i.test(rawText)) return "fullmoon";
  if (words.includes("newmoon") || /\bnew\s*moon\b/i.test(rawText)) return "newmoon";
  return undefined;
}

/**
 * Extracts a third-party reputation or norm verdict (`"<peer> kept/broke word"` or `"<peer> broke/kept/restored rule"`),
 * returning `{ subjectPeer, verdict }` or `null`.
 */
export function parseReputationVerdict(
  words: readonly string[],
): { subjectPeer: string; verdict: ReputationVerdict } | null {
  const hasWord = words.includes("word") || words.includes("promise");
  const hasRule = words.includes("rule") || words.includes("law") || words.includes("norm");
  const keptIdx = words.findIndex((w) => w === "kept" || w === "restored");
  const brokeIdx = words.findIndex((w) => w === "broke" || w === "broken");
  if ((!hasWord && !hasRule) || (keptIdx < 0 && brokeIdx < 0)) return null;

  const pivotIdx = keptIdx >= 0 ? keptIdx : brokeIdx;
  const verdict: ReputationVerdict = hasRule
    ? keptIdx >= 0
      ? "restored_rule"
      : "broke_rule"
    : keptIdx >= 0
      ? "kept_word"
      : "broke_word";

  const candidateSubject = words
    .slice(0, pivotIdx)
    .find((w) => !DISPLACED_GRAMMAR_WORDS.has(w) && w.length >= 2);
  if (!candidateSubject) return null;
  return { subjectPeer: candidateSubject, verdict };
}

/** A name as one spoken word: its letters alone ("coal_ore" is said "coalore"). */
export const spokenName = (name: string): string => name.toLowerCase().replace(/[^a-z]/g, "");
