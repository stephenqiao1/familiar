// Wernicke's area (`BA22`, posterior STG/STS) & ventral semantic stream:
// decodes natural human chat and compact peer root speech within earshot into structured
// `MeaningFrame`s, performs cross-situational lexical grounding on deictic/joint targets,
// and resolves displaced references via the personal `GroundedLexicon`.

import type { MeaningFrame, SpeechAct } from "@familiar/contracts";
import {
  DISPLACED_GRAMMAR_WORDS,
  parseDisplacedOffset,
  parseDisplacedTense,
  parseLunarCue,
  parseReputationVerdict,
} from "./displaced.js";
import { address, CONTACT, contactForm, REPLY_TRUST } from "./contact.js";
import { normalizeKindToWord, tokenizeSpeech, type GroundedLexicon } from "./lexicon.js";

export const COMPREHENSION_WINDOW_MS = 12_000;
export const COMPREHENSION_SIGNAL = "comprehension";

export interface HeardUtteranceInput {
  speaker: string;
  text: string;
  pointingAt: string | null;
  pointingAtKind: string | null;
  speakerTrust: number;
  at: number;
  /** Speaker's or sign's world coordinates `(x, z)` for resolving relative compass-distance offsets. */
  originPos?: { x: number; z: number } | null;
  /** Physical transmission channel (`"spoken"` within earshot or `"inscribed"` on a sign/book). */
  medium?: "spoken" | "inscribed";
}

export interface PerceivedReferent {
  id: string;
  kind: string;
  dist: number;
}

export interface ComprehendOptions {
  utterances: readonly HeardUtteranceInput[];
  perceived?: readonly PerceivedReferent[];
  lexicon: GroundedLexicon;
  now: number;
  selfName?: string | null;
  sharedTarget?: string | null;
  sharedKind?: string | null;
  wernickeStrength?: number;
  groundingStrength?: number;
  groundedKeys?: Set<string>;
  contactPeers?: readonly string[];
}

export interface WernickeProcessor {
  comprehend(options: Omit<ComprehendOptions, "groundedKeys">): MeaningFrame[];
}

type Direction = MeaningFrame["direction"];

const DIRECTIONS: ReadonlySet<Exclude<Direction, null>> = new Set([
  "north",
  "south",
  "east",
  "west",
  "here",
  "behind",
]);

const WARN_WORDS = new Set([
  "danger", "watch", "careful", "beware", "run", "flee", "hostile", "threat", "monster",
  "creeper", "zombie", "skeleton", "spider", "enderman", "witch", "pillager", "drowned",
]);

const THREAT_NOUNS = new Set([
  "creeper", "zombie", "skeleton", "spider", "enderman", "witch", "pillager", "drowned",
  "stray", "bogged", "blaze", "ghast", "slime", "phantom", "warden", "lava",
]);

const OFFER_VERBS = new Set(["share", "give", "take", "offer", "gift"]);
const FOOD_GIFT_WORDS = new Set([
  "food", "bread", "meat", "beef", "pork", "porkchop", "mutton", "chicken", "rabbit",
  "fish", "cod", "salmon", "apple", "potato", "carrot", "berries", "gift", "meal",
]);

const REQUEST_WORDS = new Set([
  "need", "help", "want", "hungry", "starving", "hurt", "please", "bring", "spare", "lend", "return",
]);

const DIRECT_WORDS = new Set([
  "come", "follow", "go", "mine", "chop", "dig", "build", "gather", "attack", "fight",
  "hunt", "stay", "wait", "sit", "sleep", "cook", "craft",
]);

const GREET_WORDS = new Set(["hello", "hi", "hey", "greetings", "howdy", "yo"]);
const AFFIRM_WORDS = new Set(["yes", "yeah", "yep", "ok", "okay", "good", "sure", "ready", "alright"]);
const NEGATE_WORDS = new Set(["no", "nope", "stop", "dont", "not", "never", "leave", "cancel"]);

/** Non-nominal pragmatic/deictic tokens excluded from cross-situational noun/concept grounding. */
const NON_CONTENT_GROUNDING = new Set<string>([
  ...DIRECTIONS,
  ...GREET_WORDS,
  ...AFFIRM_WORDS,
  ...NEGATE_WORDS,
  ...OFFER_VERBS,
  ...REQUEST_WORDS,
  ...DIRECT_WORDS,
  ...DISPLACED_GRAMMAR_WORDS,
  "look",
  "see",
  "watch",
  "careful",
  "beware",
  "danger",
  "threat",
  "hostile",
  "run",
  "flee",
  "find",
  "found",
]);

const round3 = (n: number) => Math.round(n * 1000) / 1000;
const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

function inferSpeechAct(words: readonly string[], rawText: string): SpeechAct {
  if (parseReputationVerdict(words) !== null) return "verdict";
  const tense = parseDisplacedTense(words);
  const set = new Set(words);
  const hasNegation = words.some((w) => NEGATE_WORDS.has(w));
  const politeQuestion =
    /\b(can|could|would|will)\s+you\b/i.test(rawText) ||
    (rawText.includes("?") && words.some((w) => OFFER_VERBS.has(w) || REQUEST_WORDS.has(w)));

  // Utterance-initial affirmative acknowledgements (e.g. "yes help", "yes come", "ok chop")
  // are commissive/affirmative replies, not fresh requests or directives, unless phrased as a question/plea.
  if (
    words.length > 0 &&
    AFFIRM_WORDS.has(words[0]!) &&
    !hasNegation &&
    !politeQuestion &&
    !rawText.includes("?") &&
    !set.has("please") &&
    !set.has("need") &&
    !set.has("want") &&
    !set.has("hungry") &&
    !set.has("starving")
  ) {
    return tense === "future" ? "promise" : "affirm";
  }

  // Compact caution acknowledgements ("careful zombie", "careful danger") from Broca's warn-reply
  // affirm shared caution rather than initiating a fresh alarm cascade.
  if (
    words[0] === "careful" &&
    words.length <= 3 &&
    !rawText.includes("!") &&
    !set.has("watch") &&
    !set.has("beware") &&
    !set.has("run") &&
    !set.has("flee")
  ) {
    return "affirm";
  }

  for (const w of words) {
    if (WARN_WORDS.has(w)) return "warn";
  }
  for (const w of words) {
    if (NEGATE_WORDS.has(w)) return "negate";
  }
  if (politeQuestion) return "request";
  for (const w of words) {
    if (REQUEST_WORDS.has(w)) return "request";
  }
  if (tense === "future" && (words.some((w) => OFFER_VERBS.has(w)) || set.has("gather") || set.has("help"))) {
    return "promise";
  }
  if (words.some((w) => OFFER_VERBS.has(w)) || (set.has("here") && words.some((w) => FOOD_GIFT_WORDS.has(w)))) {
    return "offer";
  }
  for (const w of words) {
    if (DIRECT_WORDS.has(w)) return "direct";
  }
  for (const w of words) {
    if (AFFIRM_WORDS.has(w)) return "affirm";
  }
  for (const w of words) {
    if (GREET_WORDS.has(w)) return "greet";
  }
  return "inform";
}

function extractDirection(words: readonly string[], rawText: string): Direction {
  for (const w of words) {
    if (DIRECTIONS.has(w as Exclude<Direction, null>)) return w as Exclude<Direction, null>;
  }
  const lower = rawText.toLowerCase();
  for (const d of DIRECTIONS) {
    if (new RegExp(`\\b${d}\\b`).test(lower)) return d;
  }
  return null;
}

function matchesPerceivedKind(perceivedKind: string, referent: string): boolean {
  const pk = perceivedKind.toLowerCase().replace(/^minecraft:/, "");
  const ref = referent.toLowerCase().replace(/^minecraft:/, "");
  if (pk === ref) return true;
  if (ref === "oak_log" || ref === "log") return pk.endsWith("_log") || pk.endsWith("_wood");
  if (ref === "food") return FOOD_GIFT_WORDS.has(pk) || FOOD_GIFT_WORDS.has(normalizeKindToWord(pk));
  if (pk.endsWith(`_${ref}`) || ref.endsWith(`_${pk}`)) return true;
  return normalizeKindToWord(pk) === ref;
}

function closestMatchingPerceived(perceived: readonly PerceivedReferent[], referent: string): PerceivedReferent | null {
  let best: PerceivedReferent | null = null;
  for (const p of perceived) {
    if (!matchesPerceivedKind(p.kind, referent)) continue;
    if (!best || p.dist < best.dist) best = p;
  }
  return best;
}

function matchPerceivedByStem(perceived: readonly PerceivedReferent[], word: string): PerceivedReferent | null {
  const singular = word.length > 3 && word.endsWith("s") ? word.slice(0, -1) : word;
  let best: PerceivedReferent | null = null;
  for (const p of perceived) {
    const pk = p.kind.toLowerCase().replace(/^minecraft:/, "");
    const parts = pk.split("_");
    const root = normalizeKindToWord(pk);
    if (pk === word || pk === singular || parts.includes(word) || parts.includes(singular) || root === word || root === singular) {
      if (!best || p.dist < best.dist) best = p;
    }
  }
  return best;
}

/**
 * Decodes recent heard utterances within `COMPREHENSION_WINDOW_MS` into grounded `MeaningFrame`s.
 */
export function comprehendUtterances(options: ComprehendOptions): MeaningFrame[] {
  const {
    utterances,
    perceived = [],
    lexicon,
    now,
    selfName = null,
    sharedTarget = null,
    sharedKind = null,
    wernickeStrength = 1,
    groundingStrength = 1,
    groundedKeys,
  } = options;

  if (wernickeStrength <= 0) return [];
  const selfLower = selfName?.trim().toLowerCase() ?? null;
  const frames: MeaningFrame[] = [];

  for (const u of utterances) {
    if (!u.text || !u.text.trim()) continue;
    if (selfLower && u.speaker.trim().toLowerCase() === selfLower) continue;
    const age = now - u.at;
    if (age > COMPREHENSION_WINDOW_MS || age < -250) continue;

    const words = tokenizeSpeech(u.text);
    if (words.length === 0) continue;

    // A live address grounds a contact word. Incidental gaze at a block
    // must not teach the listener that the greeting names that block.
    const peers = options.contactPeers;
    if (peers && u.medium === "spoken" && age >= 0 && u.speakerTrust >= REPLY_TRUST &&
        peers.includes(u.speaker) && words.length === 2 && contactForm(words[0]!) &&
        u.text.trim().toLowerCase() === words.join(" ") &&
        ((selfLower && address(selfLower) === words[1]) || peers.some(p => p !== u.speaker && address(p) === words[1]))) {
      const key = `${u.speaker}@${u.at}`;
      if (age <= 2_500 && groundingStrength > 0 && !groundedKeys?.has(key)) {
        groundedKeys?.add(key);
        lexicon.record([words[0]!], CONTACT, u.at, groundingStrength);
      }
      frames.push({ speaker: u.speaker, speechAct: "greet", words, referent: CONTACT, targetId: null,
        direction: null, confidence: wernickeStrength, at: u.at, medium: u.medium });
      continue;
    }
    const speechAct = inferSpeechAct(words, u.text);
    const direction = extractDirection(words, u.text);
    const tense = parseDisplacedTense(words);
    const offset = parseDisplacedOffset(words, u.text);
    const worldPos =
      offset && u.originPos
        ? { x: Math.round(u.originPos.x + offset.dx), z: Math.round(u.originPos.z + offset.dz) }
        : undefined;
    const rep = parseReputationVerdict(words);
    const lunarCue = parseLunarCue(words, u.text);
    const trust = clamp01(u.speakerTrust);

    // 1. Deictic reference (only for here-and-now utterances without a displaced spatial `offset` or reputation `rep`!).
    const allowDeictic = !offset && !rep;
    const freshForShared = age <= 2_500;
    const pointedPerceived = allowDeictic && u.pointingAt ? perceived.find((p) => p.id === u.pointingAt) ?? null : null;
    const sharedPerceived = allowDeictic && freshForShared && sharedTarget ? perceived.find((p) => p.id === sharedTarget) ?? null : null;

    const deicticKind = allowDeictic
      ? u.pointingAtKind ??
        pointedPerceived?.kind ??
        (freshForShared ? sharedKind ?? sharedPerceived?.kind ?? null : null)
      : null;
    const deicticTarget =
      u.pointingAt ??
      (freshForShared ? sharedTarget : null) ??
      (deicticKind ? closestMatchingPerceived(perceived, deicticKind)?.id ?? null : null);

    let referent: string | null = null;
    let targetId: string | null = null;
    let confidence = round3(0.6 * wernickeStrength);

    if (deicticKind) {
      referent = deicticKind.toLowerCase().replace(/^minecraft:/, "");
      targetId = deicticTarget;
      confidence = round3(Math.min(1, (0.75 + 0.25 * trust) * wernickeStrength));

      if (groundingStrength > 0) {
        const key = `${u.speaker}@${u.at}`;
        if (!groundedKeys || !groundedKeys.has(key)) {
          groundedKeys?.add(key);
          const contentWords = words.filter((w) => !NON_CONTENT_GROUNDING.has(w));
          if (contentWords.length > 0) {
            lexicon.record(contentWords, referent, u.at, groundingStrength);
          }
        }
      }
    } else {
      // 2. Displaced or perceptual reference via learned lexicon, core concepts, or visible stem match.
      const candidateWords = words.filter((w) => !DIRECTIONS.has(w as Exclude<Direction, null>) && !GREET_WORDS.has(w) && !AFFIRM_WORDS.has(w) && !NEGATE_WORDS.has(w));
      for (const w of candidateWords) {
        if (NON_CONTENT_GROUNDING.has(w)) continue;
        const resolved = lexicon.resolve(w, 0.45);
        if (resolved) {
          referent = resolved.referent;
          targetId = closestMatchingPerceived(perceived, referent)?.id ?? null;
          confidence = round3(Math.min(1, resolved.confidence * (0.7 + 0.3 * trust) * wernickeStrength));
          break;
        }
        const stemMatch = matchPerceivedByStem(perceived, w);
        if (stemMatch) {
          referent = stemMatch.kind.toLowerCase().replace(/^minecraft:/, "");
          targetId = stemMatch.id;
          confidence = round3(Math.min(1, 0.72 * (0.7 + 0.3 * trust) * wernickeStrength));
          break;
        }
      }
      // Also resolve threat nouns like "zombie" / "creeper" / "drowned" even when the hazard is not yet in `perceived`.
      if (!referent) {
        const unseenThreat = candidateWords.find((w) => THREAT_NOUNS.has(w));
        if (unseenThreat) {
          referent = unseenThreat;
          confidence = round3(Math.min(1, 0.7 * (0.7 + 0.3 * trust) * wernickeStrength));
        }
      }
      if (!referent && u.pointingAt) {
        targetId = u.pointingAt;
      }
    }

    // Displaced spatial propositions carry no deictic here-and-now targetId (`offset` points elsewhere!).
    const finalTargetId = offset ? null : targetId;

    frames.push({
      speaker: u.speaker,
      speechAct,
      words,
      referent,
      targetId: finalTargetId,
      direction,
      confidence,
      at: u.at,
      ...(tense !== "now" ? { tense } : {}),
      ...(offset ? { offset } : {}),
      ...(worldPos ? { worldPos } : {}),
      ...(rep ? { subjectPeer: rep.subjectPeer, reputationVerdict: rep.verdict } : {}),
      ...(lunarCue ? { lunarCue } : {}),
      ...(u.medium ? { medium: u.medium } : {}),
    });
  }

  return frames;
}

/** Stateful Wernicke comprehension helper that deduplicates cross-situational grounding across ticks. */
export function createWernicke(): WernickeProcessor {
  const groundedKeys = new Set<string>();

  return {
    comprehend(options) {
      if (groundedKeys.size > 256) {
        const cutoff = options.now - COMPREHENSION_WINDOW_MS * 2;
        for (const key of groundedKeys) {
          const at = Number(key.slice(key.lastIndexOf("@") + 1));
          if (!Number.isFinite(at) || at < cutoff) groundedKeys.delete(key);
        }
      }
      return comprehendUtterances({ ...options, groundedKeys });
    },
  };
}
