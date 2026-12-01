/** Core Palaeolithic-to-Bronze-Age simple English root words grounded to world referents. */
export const CORE_ROOT_WORDS = new Set([
  "fire", "wood", "food", "meat", "bread", "water", "stone", "flint", "copper", "tin", "bronze",
  "share", "give", "need", "help", "danger", "threat", "come", "follow", "stay", "wait",
  "hunt", "gather", "mine", "cook", "build", "sleep", "chest", "home", "hearth",
  "north", "south", "east", "west", "good", "no", "yes",
]);

const STOP_WORDS = new Set([
  "the", "a", "an", "to", "at", "in", "on", "of", "for", "with", "and", "or", "is", "are", "am",
  "be", "i", "me", "my", "you", "your", "we", "us", "it", "this", "that", "there", "here", "please",
  "lets", "let", "can", "will", "would", "should", "could", "over", "by", "from",
]);

/**
 * Enforces the simple-word English root bottleneck: strips prose, punctuation and filler words,
 * keeping at most `maxWords` lowercase alphabetic root tokens (prioritizing known core roots).
 */
export function sanitizeRootUtterance(raw: string | readonly string[], maxWords = 3): string[] {
  const text = typeof raw === "string" ? raw : raw.join(" ");
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && w.length <= 10 && !STOP_WORDS.has(w));
  const unique: string[] = [];
  for (const t of tokens) {
    if (!unique.includes(t)) unique.push(t);
  }
  const core = unique.filter((w) => CORE_ROOT_WORDS.has(w));
  const rest = unique.filter((w) => !CORE_ROOT_WORDS.has(w));
  return [...core, ...rest].slice(0, maxWords);
}

/** Saved grounding record for one root word in a bot's personal lexicon (`data/<bot>/lexicon.json`). */
export interface LexiconEntry {
  word: string;
  /** Referent kind or target label most often paired with this word (e.g. "campfire", "food"). */
  referent: string | null;
  uses: number;
  lastUsedAt: number;
}

export interface RootLexicon {
  record(words: readonly string[], referent: string | null, now: number): void;
  entries(): Record<string, LexiconEntry>;
}

/** Tracks grounded root-word usage per bot for cultural/linguistic evolution telemetry. */
export function createRootLexicon(saved: Record<string, LexiconEntry> = {}): RootLexicon {
  const map = new Map<string, LexiconEntry>(Object.entries(saved).map(([k, v]) => [k, { ...v }]));
  return {
    record(words, referent, now) {
      for (const word of words) {
        const prev = map.get(word);
        map.set(word, {
          word,
          referent: referent ?? prev?.referent ?? null,
          uses: (prev?.uses ?? 0) + 1,
          lastUsedAt: now,
        });
      }
    },
    entries() {
      return Object.fromEntries([...map.entries()].map(([k, v]) => [k, { ...v }]));
    },
  };
}
