// Ventral-stream grounded lexicon (`data/<bot>/lexicon.json`, Yu & Smith 2007; Binder et al. 2009):
// cross-situational word<->referent co-occurrence, displaced reference lookup, and developmental
// utterance-length expansion (`maxWords`: 2 -> 3 -> 4).

/** Innate core concepts mapping common words to world entity/block/item referent kinds. */
export const CORE_CONCEPTS: Readonly<Record<string, string>> = {
  fire: "campfire",
  hearth: "campfire",
  campfire: "campfire",
  wood: "oak_log",
  log: "oak_log",
  logs: "oak_log",
  tree: "oak_log",
  plank: "oak_planks",
  planks: "oak_planks",
  stone: "stone",
  rock: "stone",
  cobble: "cobblestone",
  cobblestone: "cobblestone",
  flint: "flint",
  coal: "coal_ore",
  iron: "iron_ore",
  copper: "copper_ore",
  gold: "gold_ore",
  diamond: "diamond_ore",
  food: "food",
  bread: "bread",
  meat: "cooked_beef",
  beef: "cooked_beef",
  pork: "cooked_porkchop",
  mutton: "cooked_mutton",
  fish: "cooked_cod",
  apple: "apple",
  wheat: "wheat",
  water: "water",
  chest: "chest",
  torch: "torch",
  furnace: "furnace",
  bed: "bed",
  zombie: "zombie",
  skeleton: "skeleton",
  creeper: "creeper",
  spider: "spider",
  enderman: "enderman",
  witch: "witch",
  pillager: "pillager",
  wolf: "wolf",
  cow: "cow",
  pig: "pig",
  sheep: "sheep",
  chicken: "chicken",
  villager: "villager",
  lava: "lava",
  obsidian: "obsidian",
  leather: "leather",
  feather: "feather",
  string: "string",
  shell: "nautilus_shell",
  nautilus: "nautilus_shell",
  bow: "bow",
  arrow: "arrow",
  boat: "oak_boat",
  lantern: "lantern",
  sign: "oak_sign",
  snare: "sweet_berry_bush",
  trap: "sweet_berry_bush",
  berries: "sweet_berries",
  snow: "powder_snow",
};

/** Function words, articles, pronouns, and auxiliaries stripped when tokenizing speech. */
export const STOP_WORDS: ReadonlySet<string> = new Set([
  "the", "a", "an", "to", "at", "in", "on", "of", "for", "with", "and", "or",
  "is", "are", "am", "was", "were", "be", "been", "i", "me", "my", "you", "your",
  "we", "us", "our", "it", "its", "this", "that", "these", "those", "there", "theres",
  "some", "any", "all", "just", "so", "very", "too", "out", "over", "by", "from",
  "into", "about", "as", "can", "could", "will", "would", "should", "let", "lets",
  "do", "does", "did", "have", "has", "had",
]);

export interface GroundedLexiconEntry {
  word: string;
  referent: string | null;
  uses: number;
  lastUsedAt: number;
  associations?: Record<string, number>;
  confidence?: number;
}

export interface GroundedLexicon {
  record(words: readonly string[], referentKind: string | null, now: number, learnStrength?: number): void;
  resolve(word: string, minConfidence?: number): { referent: string; confidence: number } | null;
  wordFor(referentKind: string, minUses?: number): string;
  groundedCount(): number;
  maxWords(): number;
  entries(): Record<string, GroundedLexiconEntry>;
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Tokenizes natural chat or peer root words into clean lowercase content/pragmatic tokens. */
export function tokenizeSpeech(raw: string | readonly string[]): string[] {
  const joined = typeof raw === "string" ? raw : raw.join(" ");
  const parts = joined
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && w.length <= 16 && !STOP_WORDS.has(w));
  const unique: string[] = [];
  for (const p of parts) {
    if (!unique.includes(p)) unique.push(p);
  }
  return unique;
}

const INNATE_ROOT_FOR_KIND: Readonly<Record<string, string>> = {
  campfire: "fire",
  soul_campfire: "fire",
  fire: "fire",
  hearth: "fire",
  oak_log: "wood",
  birch_log: "wood",
  spruce_log: "wood",
  jungle_log: "wood",
  acacia_log: "wood",
  dark_oak_log: "wood",
  mangrove_log: "wood",
  cherry_log: "wood",
  log: "wood",
  oak_planks: "wood",
  planks: "wood",
  stick: "wood",
  iron_ore: "iron",
  deepslate_iron_ore: "iron",
  raw_iron: "iron",
  iron_ingot: "iron",
  copper_ore: "copper",
  deepslate_copper_ore: "copper",
  raw_copper: "copper",
  copper_ingot: "copper",
  coal_ore: "coal",
  deepslate_coal_ore: "coal",
  gold_ore: "gold",
  deepslate_gold_ore: "gold",
  raw_gold: "gold",
  gold_ingot: "gold",
  diamond_ore: "diamond",
  deepslate_diamond_ore: "diamond",
  cobblestone: "stone",
  deepslate: "stone",
  cooked_beef: "meat",
  beef: "meat",
  cooked_porkchop: "meat",
  porkchop: "meat",
  cooked_mutton: "meat",
  mutton: "meat",
  cooked_chicken: "meat",
  cooked_rabbit: "meat",
  rabbit: "meat",
  cooked_cod: "fish",
  cod: "fish",
  cooked_salmon: "fish",
  salmon: "fish",
  baked_potato: "food",
  potato: "food",
  carrot: "food",
  sweet_berries: "food",
  hunger: "food",
  starving: "food",
  health: "help",
  safety: "help",
  rest: "sleep",
  fatigue: "sleep",
  warmth: "fire",
  shelter: "home",
  crafting_table: "craft",
};

/** Normalizes any world entity/block/item/need identifier to a clean 2..12-char single root word. */
export function normalizeKindToWord(referentKind: string): string {
  const lower = referentKind.trim().toLowerCase().replace(/^minecraft:/, "");
  const mapped = INNATE_ROOT_FOR_KIND[lower];
  if (mapped) return mapped;
  if (lower.endsWith("_log") || lower.endsWith("_wood") || lower.endsWith("_planks") || lower.endsWith("_stem")) return "wood";
  if (lower.endsWith("_bed")) return "bed";
  if (lower.endsWith("_ore")) {
    const mineral = lower.replace(/^deepslate_/, "").replace(/_ore$/, "").replace(/[^a-z]/g, "");
    if (mineral.length >= 2 && mineral.length <= 12) return mineral;
  }
  const stripped = lower
    .replace(/^(cooked|raw|deepslate|polished|cut|smooth|chiseled)_/, "")
    .replace(/_(ingot|block|slice|piece|seeds)$/, "");
  const segments = stripped.split(/[^a-z]+/).filter((w) => w.length >= 2 && w.length <= 12);
  return segments[segments.length - 1] ?? "thing";
}

function normalizeWordKey(raw: string): string | null {
  const clean = raw.trim().toLowerCase().replace(/[^a-z]/g, "");
  return clean.length >= 2 && clean.length <= 12 ? clean : null;
}

/**
 * Creates a bot's personal grounded lexicon (`data/<bot>/lexicon.json`), fully backward-compatible
 * with legacy `{ word, referent, uses, lastUsedAt }` records while adding cross-situational
 * `associations` and `confidence`.
 */
export function createGroundedLexicon(saved: Record<string, GroundedLexiconEntry> = {}): GroundedLexicon {
  const map = new Map<string, GroundedLexiconEntry>();
  for (const [k, v] of Object.entries(saved)) {
    const word = normalizeWordKey(v?.word ?? k);
    if (!word || typeof v?.uses !== "number" || typeof v?.lastUsedAt !== "number") continue;
    map.set(word, {
      word,
      referent: v.referent ?? null,
      uses: v.uses,
      lastUsedAt: v.lastUsedAt,
      ...(v.associations ? { associations: { ...v.associations } } : {}),
      ...(typeof v.confidence === "number" ? { confidence: v.confidence } : {}),
    });
  }

  const groundedCount = (): number => {
    let count = 0;
    for (const entry of map.values()) {
      if (entry.referent !== null && (entry.confidence ?? 1) >= 0.45) count++;
    }
    return count;
  };

  return {
    record(words, referentKind, now, learnStrength = 1) {
      const cleanRef = referentKind ? referentKind.trim().toLowerCase().replace(/^minecraft:/, "") : null;
      for (const raw of words) {
        const word = normalizeWordKey(raw);
        if (!word) continue;
        const prev = map.get(word);
        const uses = (prev?.uses ?? 0) + 1;

        if (cleanRef && learnStrength > 0) {
          const assoc: Record<string, number> = prev?.associations
            ? { ...prev.associations }
            : prev?.referent
              ? { [prev.referent]: Math.max(1, prev.uses) }
              : {};
          assoc[cleanRef] = round3((assoc[cleanRef] ?? 0) + learnStrength);

          let bestKind = cleanRef;
          let bestCount = assoc[cleanRef]!;
          let totalGrounded = 0;
          for (const [kind, cnt] of Object.entries(assoc)) {
            totalGrounded += cnt;
            if (cnt > bestCount) {
              bestKind = kind;
              bestCount = cnt;
            }
          }
          const confidence = totalGrounded > 0 ? round3(bestCount / totalGrounded) : 0;
          map.set(word, {
            word,
            referent: bestKind,
            uses,
            lastUsedAt: now,
            associations: assoc,
            confidence,
          });
        } else {
          map.set(word, {
            word,
            referent: prev?.referent ?? null,
            uses,
            lastUsedAt: now,
            ...(prev?.associations ? { associations: { ...prev.associations } } : {}),
            ...(typeof prev?.confidence === "number" ? { confidence: prev.confidence } : {}),
          });
        }
      }
    },

    resolve(word, minConfidence = 0.45) {
      const clean = word.trim().toLowerCase().replace(/[^a-z]/g, "");
      if (!clean) return null;
      const learned = map.get(clean);
      if (learned?.referent) {
        const conf = learned.confidence ?? 1;
        if (conf >= minConfidence) return { referent: learned.referent, confidence: conf };
      }
      const singular = clean.length > 3 && clean.endsWith("s") ? clean.slice(0, -1) : null;
      if (singular) {
        const learnedSingular = map.get(singular);
        if (learnedSingular?.referent) {
          const conf = learnedSingular.confidence ?? 1;
          if (conf >= minConfidence) return { referent: learnedSingular.referent, confidence: conf };
        }
      }
      const innate = CORE_CONCEPTS[clean] ?? (singular ? CORE_CONCEPTS[singular] : undefined);
      if (innate && 0.7 >= minConfidence) {
        return { referent: innate, confidence: 0.7 };
      }
      return null;
    },

    wordFor(referentKind, minUses = 2) {
      const cleanKind = referentKind.trim().toLowerCase().replace(/^minecraft:/, "");
      let best: GroundedLexiconEntry | null = null;
      for (const entry of map.values()) {
        const conf = entry.confidence ?? 1;
        if (entry.referent === cleanKind && conf >= 0.5 && entry.uses >= minUses) {
          if (
            !best ||
            conf > (best.confidence ?? 1) ||
            (conf === (best.confidence ?? 1) && entry.uses > best.uses) ||
            (conf === (best.confidence ?? 1) && entry.uses === best.uses && entry.lastUsedAt > best.lastUsedAt)
          ) {
            best = entry;
          }
        }
      }
      return best ? best.word : normalizeKindToWord(cleanKind);
    },

    groundedCount,

    maxWords() {
      const n = groundedCount();
      if (n < 5) return 2;
      if (n < 15) return 3;
      return 4;
    },

    entries() {
      return Object.fromEntries(
        [...map.entries()].map(([k, v]) => [
          k,
          {
            ...v,
            ...(v.associations ? { associations: { ...v.associations } } : {}),
          },
        ]),
      );
    },
  };
}
