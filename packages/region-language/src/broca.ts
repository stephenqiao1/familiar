// Broca's area (`BA44/45`, left inferior frontal gyrus):
// unifies communicative intent into 1..maxWords grounded token sequences, enforces the hard
// embodied earshot boundary (`peersInEarshot > 0`), respects conversational turn-taking
// (`TURN_GAP_MIN_MS = 250 ms`), sustains pending speech briefly across head contention, and
// throttles warnings (`WARN_COOLDOWN_MS = 4 s`) and callouts (`SPEECH_COOLDOWN_MS = 12 s`).

import type { LanguageReading, MeaningFrame, Proposal, SpeechAct } from "@familiar/contracts";
import { address, canAddress, CONTACT, createContactVoice, REPLY_TRUST } from "./contact.js";
import type { GroundedLexicon } from "./lexicon.js";

export const TURN_GAP_MIN_MS = 250;
export const TURN_WINDOW_MS = 6_000;
export const SPEECH_COOLDOWN_MS = 12_000;
export const WARN_COOLDOWN_MS = 4_000;
export const REPLY_COOLDOWN_MS = 2_500;
/** Brief window to sustain a queued `speak` proposal across 1-tick head contention (`look_at`). */
export const BROCA_SUSTAIN_MS = 1_500;

export type UtterancePlan = NonNullable<LanguageReading["utterance"]>;
type Direction = MeaningFrame["direction"];

export interface BrocaPeer {
  name: string;
  dist: number;
  trust: number;
  hungry?: boolean;
}

export interface DisplacedSpeechPlan {
  /** Unique deduplication key so the same displaced claim isn't repeated continuously. */
  key: string;
  /** Pre-tokenized root words (e.g. `["danger", "lava", "north", "sixty"]` or `["ada", "broke", "word"]`). */
  words: readonly string[];
  speechAct: SpeechAct;
  reason: string;
}

export interface BrocaInput {
  contactWords?: "personal" | "social";
  now: number;
  strength: number;
  readerStrength?: number;
  peersInEarshot: number;
  peers?: readonly BrocaPeer[];
  comprehended: readonly MeaningFrame[];
  /** Timestamp of the latest heard partner utterance (defaults to max `comprehended[i].at`). */
  lastHeardAt?: number | null;
  lexicon: GroundedLexicon;
  asleep?: boolean;
  fleeing?: boolean;
  threat?: { id: string; kind: string; direction?: Direction } | null;
  pressingNeed?: { name: string; level: number } | null;
  surplusFood?: { kind: string; count: number } | null;
  spottedWatch?: { id: string; kind: string; direction?: Direction } | null;
  /** Displaced reports (distant hazard/resource, promise, lunar gathering, reputation gossip, a way a thing is got) worth telling peers: the first not yet said is said. */
  displacedReport?: DisplacedSpeechPlan | readonly DisplacedSpeechPlan[] | null;
  /** True or timestamp when `speak` started/completed since `sinceMs` (false if not). */
  didSpeak?(sinceMs: number): boolean | number;
}

export interface BrocaOutput {
  utterance: UtterancePlan | null;
  proposal: Proposal | null;
}

export interface BrocaController {
  formulate(input: BrocaInput): BrocaOutput;
}

interface PendingSpeech {
  utterance: UtterancePlan;
  baseUrgency: number;
  reason: string;
  createdAt: number;
  kind: "warn" | "reply" | "callout" | "contact";
  turnKey?: string;
  findId?: string;
  warnReferent?: string;
}

const FOOD_REFERENTS = new Set([
  "food", "bread", "cooked_beef", "beef", "cooked_porkchop", "porkchop",
  "cooked_mutton", "mutton", "cooked_chicken", "cooked_cod", "cod", "apple", "meat", "fish",
]);

const REPLY_DIRECT_VERBS = new Set(["come", "follow", "mine", "chop", "gather", "build", "hunt", "stay", "wait"]);

const round3 = (n: number) => Math.round(n * 1000) / 1000;
const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

function cleanSpokenWords(words: readonly string[], maxWords: number): string[] {
  const out: string[] = [];
  for (const raw of words) {
    const w = raw.toLowerCase().replace(/[^a-z]/g, "");
    if (w.length >= 2 && w.length <= 16 && !out.includes(w)) out.push(w);
    if (out.length >= maxWords) break;
  }
  return out;
}

function buildReply(
  frame: MeaningFrame,
  lexicon: GroundedLexicon,
  maxWords: number,
  surplusFood: BrocaInput["surplusFood"],
): { words: string[]; speechAct: SpeechAct } {
  if (frame.speechAct === "warn") {
    const ref = frame.referent ? lexicon.wordFor(frame.referent) : "danger";
    const words = cleanSpokenWords(["careful", ref, ...(frame.direction ? [frame.direction] : [])], maxWords);
    return { words, speechAct: "affirm" };
  }
  if (frame.speechAct === "request") {
    const wantsFood =
      (frame.referent !== null && FOOD_REFERENTS.has(frame.referent)) ||
      frame.words.some((w) => FOOD_REFERENTS.has(w) || w === "hungry" || w === "starving");
    if (wantsFood && surplusFood && surplusFood.count >= 3) {
      const words = cleanSpokenWords(["share", lexicon.wordFor(surplusFood.kind)], maxWords);
      return { words, speechAct: "offer" };
    }
    const words = cleanSpokenWords(
      ["yes", "help", ...(frame.referent ? [lexicon.wordFor(frame.referent)] : [])],
      maxWords,
    );
    return { words, speechAct: "affirm" };
  }
  if (frame.speechAct === "direct") {
    const verb = frame.words.find((w) => REPLY_DIRECT_VERBS.has(w)) ?? "come";
    const words = cleanSpokenWords(
      ["yes", verb, ...(frame.referent ? [lexicon.wordFor(frame.referent)] : [])],
      maxWords,
    );
    return { words, speechAct: "affirm" };
  }
  return {
    words: cleanSpokenWords(["hello", address(frame.speaker)], maxWords),
    speechAct: "greet",
  };
}

function toOutput(
  pending: PendingSpeech,
  strength: number,
  readerStrength: number,
): BrocaOutput {
  const urgency = round3(Math.min(0.92, pending.baseUrgency * strength * readerStrength));
  return {
    utterance: pending.utterance,
    proposal:
      readerStrength > 0
        ? {
            action: { skill: "speak", target: pending.utterance.text },
            urgency,
            reason: pending.reason,
          }
        : null,
  };
}

/**
 * Stateful speech-production & conversational turn-taking controller (`createBroca`).
 */
export function createBroca(random = Math.random): BrocaController {
  const voice = createContactVoice(random);
  const answeredTurns = new Set<string>();
  const announcedFinds = new Set<string>();
  let pending: PendingSpeech | null = null;
  let lastSpokeAt = -Infinity;
  let lastWarnAt = -Infinity;
  let lastWarnReferent: string | null = null;

  /** `spoken` false: the words were never said (the wait ran out), so what they were to tell is still to be told. */
  const commitPending = (p: PendingSpeech, at: number, spoken = true) => {
    if (spoken && p.kind === "contact" && p.utterance.targetPeer) voice.greeted(p.utterance.targetPeer);
    if (p.turnKey) answeredTurns.add(p.turnKey);
    if (p.findId && spoken) announcedFinds.add(p.findId);
    if (p.kind === "warn") {
      lastWarnAt = at;
      if (p.warnReferent) lastWarnReferent = p.warnReferent;
    }
    lastSpokeAt = at;
  };

  return {
    formulate(input) {
      const strength = clamp01(input.strength);
      const readerStrength = clamp01(input.readerStrength ?? 1);
      const { now, peersInEarshot, peers = [], comprehended, lexicon, asleep = false, fleeing = false } = input;

      // Check if an active pending proposal has just started/finished speaking or expired its 1.5s sustain window.
      if (pending) {
        const spoke = input.didSpeak?.(pending.createdAt) ?? false;
        if (spoke !== false) {
          commitPending(pending, typeof spoke === "number" ? spoke : now);
          pending = null;
        } else if (now - pending.createdAt > BROCA_SUSTAIN_MS) {
          commitPending(pending, pending.createdAt, false);
          pending = null;
        }
      }

      if (input.contactWords) voice.observe(peers.map(p => p.name), now);

      // Hard embodied earshot boundary & sleep gate: never emit public speech with no listener or while asleep.
      if (strength <= 0 || peersInEarshot <= 0 || asleep) {
        pending = null;
        return { utterance: null, proposal: null };
      }

      const inferredLastHeard =
        comprehended.length > 0 ? Math.max(...comprehended.map((f) => f.at)) : null;
      const lastHeardAt = input.lastHeardAt !== undefined ? input.lastHeardAt : inferredLastHeard;

      // A waiting greeting is still only an intention. Reconsider it with
      // current evidence after a new turn or a change in the audience.
      if (pending?.kind === "contact") {
        const listener = pending.utterance.targetPeer;
        if (fleeing || input.threat || !input.contactWords ||
            (lastHeardAt !== null && lastHeardAt >= pending.createdAt) ||
            !peers.some(p => p.name === listener && canAddress(p))) pending = null;
      }

      // Conversational turn-taking floor yield: never talk over a partner within 250 ms of their utterance.
      if (lastHeardAt !== null && now - lastHeardAt >= 0 && now - lastHeardAt < TURN_GAP_MIN_MS) {
        return { utterance: null, proposal: null };
      }

      const maxWords = Math.min(4, Math.max(2, lexicon.maxWords()));
      const trustedPeers = [...peers].filter((p) => p.trust >= 0.4).sort((a, b) => a.dist - b.dist);
      const nearestPeer = [...peers].sort((a, b) => a.dist - b.dist)[0] ?? null;

      // 1. Urgent hostile threat warning (permitted even while fleeing; preempts lower-priority pending speech).
      if (input.threat && (!pending || pending.kind !== "warn") && now - lastWarnAt >= WARN_COOLDOWN_MS) {
        const words = cleanSpokenWords(
          [
            "danger",
            lexicon.wordFor(input.threat.kind),
            ...(input.threat.direction ? [input.threat.direction] : []),
          ],
          maxWords,
        );
        if (words.length > 0) {
          pending = {
            utterance: {
              text: words.join(" "),
              speechAct: "warn",
              targetPeer: trustedPeers[0]?.name ?? nearestPeer?.name ?? null,
            },
            baseUrgency: 0.78,
            reason: `warn allies of ${input.threat.kind}${input.threat.direction ? ` (${input.threat.direction})` : ""}`,
            createdAt: now,
            kind: "warn",
            warnReferent: input.threat.kind,
          };
          return toOutput(pending, strength, readerStrength);
        }
      }

      // While fleeing, suppress all non-warning speech.
      if (fleeing) {
        if (pending?.kind === "warn") return toOutput(pending, strength, readerStrength);
        pending = null;
        return { utterance: null, proposal: null };
      }

      // Sustain an in-flight proposal across 1-tick head contention (`look_at`) until `speak` starts.
      if (pending) {
        return toOutput(pending, strength, readerStrength);
      }

      // 2. Conversational turn-taking reply (`250 ms .. 6_000 ms` after partner `warn`/`request`/`direct`/`greet`),
      // throttled by `REPLY_COOLDOWN_MS` and suppressing redundant echo-replies to a threat we just warned about ourselves.
      if (now - lastSpokeAt >= REPLY_COOLDOWN_MS) {
        const peerTrustByName = new Map(peers.map((p) => [p.name, p.trust]));
        for (let i = comprehended.length - 1; i >= 0; i--) {
          const f = comprehended[i]!;
          // Contact is initiated once per encounter, never an automatic reply loop.
          if (f.referent === CONTACT) continue;
          const age = now - f.at;
          if (age < TURN_GAP_MIN_MS || age > TURN_WINDOW_MS) continue;
          if (
            f.speechAct !== "warn" &&
            f.speechAct !== "request" &&
            f.speechAct !== "direct" &&
            f.speechAct !== "greet"
          ) {
            continue;
          }
          if (f.speechAct === "warn") {
            const recentlyWarnedSame =
              now - lastWarnAt < SPEECH_COOLDOWN_MS && (!f.referent || !lastWarnReferent || f.referent === lastWarnReferent);
            const alreadyPerceivingThreat =
              input.threat !== null &&
              input.threat !== undefined &&
              (!f.referent || input.threat.kind.toLowerCase().includes(f.referent));
            if (recentlyWarnedSame || alreadyPerceivingThreat) continue;
          }
          const speakerTrust = peerTrustByName.get(f.speaker) ?? 0.5;
          if (speakerTrust < REPLY_TRUST) continue;
          const turnKey = `${f.speaker}@${f.at}`;
          if (answeredTurns.has(turnKey)) continue;

          const { words, speechAct } = buildReply(f, lexicon, maxWords, input.surplusFood);
          if (words.length > 0) {
            pending = {
              utterance: {
                text: words.join(" "),
                speechAct,
                targetPeer: f.speaker,
              },
              baseUrgency: 0.64,
              reason: `reply to ${f.speaker}'s ${f.speechAct}`,
              createdAt: now,
              kind: "reply",
              turnKey,
            };
            return toOutput(pending, strength, readerStrength);
          }
        }
      }

      // 3. Cooperative callouts (subject to `SPEECH_COOLDOWN_MS = 12_000`).
      if (now - lastSpokeAt >= SPEECH_COOLDOWN_MS) {
        const ally = trustedPeers[0] ?? null;

        // 3a. Pressing/desperate bodily need (`>= 0.75`) with trusted peer near.
        if (ally && input.pressingNeed && input.pressingNeed.level >= 0.75) {
          const words = cleanSpokenWords(["need", lexicon.wordFor(input.pressingNeed.name)], maxWords);
          if (words.length > 0) {
            pending = {
              utterance: { text: words.join(" "), speechAct: "request", targetPeer: ally.name },
              baseUrgency: 0.54,
              reason: `call out pressing need (${input.pressingNeed.name}) to ${ally.name}`,
              createdAt: now,
              kind: "callout",
            };
            return toOutput(pending, strength, readerStrength);
          }
        }

        // 3b. Surplus food (`>= 3`) when a peer requested food or is hungry.
        const hungryPeer = peers.find((p) => p.hungry && p.trust >= 0.35) ?? null;
        const requestedFoodPeer = comprehended.find(
          (f) =>
            now - f.at <= COMPREHENSION_FALLBACK_MS &&
            f.speechAct === "request" &&
            ((f.referent !== null && FOOD_REFERENTS.has(f.referent)) || f.words.some((w) => FOOD_REFERENTS.has(w) || w === "hungry")),
        );
        const foodTarget = hungryPeer?.name ?? requestedFoodPeer?.speaker ?? null;
        if (foodTarget && input.surplusFood && input.surplusFood.count >= 3) {
          const words = cleanSpokenWords(["share", lexicon.wordFor(input.surplusFood.kind)], maxWords);
          if (words.length > 0) {
            pending = {
              utterance: { text: words.join(" "), speechAct: "offer", targetPeer: foodTarget },
              baseUrgency: 0.54,
              reason: `offer surplus ${input.surplusFood.kind} to ${foodTarget}`,
              createdAt: now,
              kind: "callout",
            };
            return toOutput(pending, strength, readerStrength);
          }
        }

        // 3c. Newly spotted goal `watchFor` resource with trusted peer near.
        if (ally && input.spottedWatch && !announcedFinds.has(input.spottedWatch.id)) {
          const words = cleanSpokenWords(
            [
              "find",
              lexicon.wordFor(input.spottedWatch.kind),
              ...(input.spottedWatch.direction ? [input.spottedWatch.direction] : []),
            ],
            maxWords,
          );
          if (words.length > 0) {
            pending = {
              utterance: { text: words.join(" "), speechAct: "inform", targetPeer: ally.name },
              baseUrgency: 0.54,
              reason: `share spotted ${input.spottedWatch.kind} with ${ally.name}`,
              createdAt: now,
              kind: "callout",
              findId: input.spottedWatch.id,
            };
            return toOutput(pending, strength, readerStrength);
          }
        }
        // 3d. Displaced propositional report (unseen hazard, distant scarce find, reputation gossip, or lunar gathering).
        const report = ally ? [input.displacedReport ?? []].flat().find((r) => !announcedFinds.has(r.key)) : undefined;
        if (ally && report) {
          const words = cleanSpokenWords(report.words, Math.max(maxWords, 6));
          if (words.length > 0) {
            pending = {
              utterance: { text: words.join(" "), speechAct: report.speechAct, targetPeer: ally.name },
              baseUrgency: 0.52,
              reason: report.reason,
              createdAt: now,
              kind: "callout",
              findId: report.key,
            };
            return toOutput(pending, strength, readerStrength);
          }
        }
        // Lowest priority, only on a new encounter. All ordinary speech,
        // turn-taking, danger and motor selection gates still apply.
        if (input.contactWords && !input.threat && readerStrength > 0) {
          const peer = peers.find(p => canAddress(p) && voice.ready(p.name, now));
          if (peer) {
            const word = voice.word(lexicon, input.contactWords === "social");
            pending = {
              utterance: { text: `${word} ${address(peer.name)}`, speechAct: "greet", targetPeer: peer.name },
              baseUrgency: 0.5,
              reason: `greet ${peer.name} on meeting`,
              createdAt: now,
              kind: "contact",
            };
            return toOutput(pending, strength, readerStrength);
          }
        }
      }

      return { utterance: null, proposal: null };
    },
  };
}

const COMPREHENSION_FALLBACK_MS = 12_000;

/** Stateless convenience wrapper around `createBroca().formulate(input)` for one-shot evaluation. */
export function formulateSpeech(input: BrocaInput): BrocaOutput {
  return createBroca().formulate(input);
}
