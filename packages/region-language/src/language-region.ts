// Language areas (`@familiar/region-language`, `layer: 1`, `everyMs: 0`):
// runs Wernicke's comprehension, dorsal inner-speech rehearsal, and Broca's grounded speech
// production each tick, writing `ws.language` and sharing `comprehension` and `inner_speech` signals.

import type { LanguageReading, MeaningFrame, Proposal, Region, Workspace } from "@familiar/contracts";
import { createBroca, type BrocaPeer, type DisplacedSpeechPlan } from "./broca.js";
import { canAddress } from "./contact.js";
import { createInnerSpeech, INNER_SPEECH_SIGNAL } from "./inner-speech.js";
import { createGroundedLexicon, type GroundedLexicon } from "./lexicon.js";
import { DEFAULT_LANGUAGE, type LanguageSettings } from "./settings.js";
import {
  COMPREHENSION_SIGNAL,
  COMPREHENSION_WINDOW_MS,
  createWernicke,
  type HeardUtteranceInput,
  type PerceivedReferent,
} from "./wernicke.js";

export const LANGUAGE_WAKE_GAP_MS = 8_000;
/** Habituation window suppressing duplicate Prefrontal wakes for identical semantic propositions (`speechAct + topic + location`). */
export const LANGUAGE_SEMANTIC_HABITUATION_MS = 60_000;

type Direction = MeaningFrame["direction"];

export interface LanguageInput {
  selfName?: string | null;
  /** Number of peers within embodied earshot (<= 24 blocks). Defaults to `peers.length`. */
  peersInEarshot?: number;
  peers?: readonly BrocaPeer[];
  utterances: readonly HeardUtteranceInput[];
  perceived?: readonly PerceivedReferent[];
  sharedTarget?: string | null;
  sharedKind?: string | null;
  asleep?: boolean;
  fleeing?: boolean;
  threat?: { id: string; kind: string; direction?: Direction } | null;
  pressingNeed?: { name: string; level: number } | null;
  surplusFood?: { kind: string; count: number } | null;
  spottedWatch?: { id: string; kind: string; direction?: Direction } | null;
  displacedReport?: DisplacedSpeechPlan | readonly DisplacedSpeechPlan[] | null;
  /** Optional body-level callback reporting whether `speak` executed (including alongside head-channel speech) since `sinceMs`. */
  didSpeak?: (sinceMs: number) => boolean | number;
}

export interface LanguageRegionOptions {
  read(ws: Workspace): LanguageInput | null;
  /** Minimal input for rehearsal alone, or null when the social scene needs reading. */
  quiet?(ws: Workspace): LanguageInput | null;
  lexicon?: GroundedLexicon;
  contactWords?: "personal" | "social";
  settings?: LanguageSettings;
  /** Optional summary of downstream workspace readers for research logs. */
  readBy?(ws: Workspace): Record<string, unknown>;
  /** Default: "language". */
  name?: string;
  /** Default: 1 (cortical every-tick layer). */
  layer?: number;
}

function summarizeLanguage(r: Omit<LanguageReading, "line">): string {
  const parts: string[] = [];
  if (r.latest) {
    const ref = r.latest.referent ? ` ${r.latest.referent}` : "";
    const dir = r.latest.direction ? ` ${r.latest.direction}` : "";
    parts.push(`heard ${r.latest.speaker} (${r.latest.speechAct}${ref}${dir})`);
  }
  if (r.innerSpeech) {
    parts.push(`inner "${r.innerSpeech}"`);
  }
  if (r.utterance) {
    parts.push(`say "${r.utterance.text}"`);
  }
  parts.push(`vocab ${r.vocabularySize} (${r.maxWords}w)`);
  return parts.join("; ");
}

function inferPressingNeed(ws: Workspace): { name: string; level: number } | null {
  if (!ws.needs) return null;
  if (ws.needs.desperate) {
    const reading = ws.needs.readings.find((r) => r.name === ws.needs!.desperate || r.kind === ws.needs!.desperate);
    return { name: ws.needs.desperate, level: reading ? Math.max(reading.level, reading.pressing) : 0.85 };
  }
  let best: { name: string; level: number } | null = null;
  for (const r of ws.needs.readings) {
    const weight = typeof r.weight === "number" ? r.weight : 1;
    const lvl = Math.min(1, weight * r.pressing);
    if (!best || lvl > best.level) best = { name: r.kind || r.name, level: lvl };
  }
  return best;
}

const PRAGMATIC_FILLER_WORDS = new Set([
  "danger", "watch", "careful", "beware", "need", "help", "want", "please",
  "can", "could", "would", "will", "you", "me", "some", "the", "to",
]);

function kindMatchesReferent(kind: string, referent: string): boolean {
  const k = kind.toLowerCase().replace(/^minecraft:/, "");
  const r = referent.toLowerCase().replace(/^minecraft:/, "");
  return k === r || k.includes(r) || r.includes(k);
}

function isLocallyPerceivedWarning(
  f: MeaningFrame,
  perceived: readonly PerceivedReferent[],
  activeThreat: LanguageInput["threat"],
): boolean {
  if (f.speechAct !== "warn" || f.offset || f.worldPos || f.tense) return false;
  if (activeThreat && (!f.referent || kindMatchesReferent(activeThreat.kind, f.referent))) return true;
  if (f.targetId && perceived.some((p) => p.id === f.targetId)) return true;
  if (f.referent && perceived.some((p) => kindMatchesReferent(p.kind, f.referent!))) return true;
  return false;
}

function semanticWakeSignature(f: MeaningFrame): string {
  const topic =
    f.referent ??
    f.words.find((w) => !PRAGMATIC_FILLER_WORDS.has(w)) ??
    f.speechAct;
  const spatial = f.worldPos
    ? `${Math.round(f.worldPos.x / 8)},${Math.round(f.worldPos.z / 8)}`
    : (f.direction ?? "");
  return `${f.speechAct}:${topic}:${spatial}`;
}

/**
 * Creates the Sylvian-fissure language region (`Wernicke` + `InnerSpeech` + `Broca`),
 * communicating with all other brain regions strictly through `Workspace` (`ws.language`).
 */
export function createLanguageRegion(options: LanguageRegionOptions): Region {
  const {
    lexicon = createGroundedLexicon(),
    settings = DEFAULT_LANGUAGE,
    name = "language",
    layer = 1,
  } = options;

  const wernicke = createWernicke();
  const innerSpeech = createInnerSpeech();
  const broca = createBroca();
  const notedTurns = new Set<string>();
  const habituatedSemantics = new Map<string, number>();
  let lastWakeAt = -Infinity;

  return {
    name,
    layer,
    everyMs: 0,
    inputs(ws) {
      // Rehearsal continues alone, including the fading phrase after a goal
      // or conversation ends. The first quiet tick also clears pending speech.
      if (ws.goal || ws.frontopolar?.watchFor.length || ws.language?.innerSpeech || !options.quiet?.(ws)) return null;
      return [lexicon.groundedCount(), lexicon.maxWords()];
    },
    run(ws) {
      const active =
        settings.wernicke > 0 ||
        settings.broca > 0 ||
        settings.innerSpeech > 0 ||
        settings.grounding > 0;
      if (!active) {
        ws.setLanguage(null);
        return { proposals: [] };
      }

      const input = options.quiet?.(ws) ?? options.read(ws);
      if (!input) {
        ws.setLanguage(null);
        return { proposals: [] };
      }

      const now = ws.state.timestamp;
      const peers = input.peers ?? [];
      const peersInEarshot = input.peersInEarshot ?? peers.length;
      const perceived = input.perceived ?? [];

      // 1. Wernicke comprehension & cross-situational grounding
      const comprehended =
        settings.wernicke > 0
          ? wernicke.comprehend({
              utterances: input.utterances,
              contactPeers: options.contactWords ? peers.filter(canAddress).map(p => p.name) : undefined,
              perceived,
              lexicon,
              now,
              selfName: input.selfName ?? null,
              sharedTarget: input.sharedTarget ?? ws.social?.sharedTarget ?? null,
              sharedKind: input.sharedKind ?? null,
              wernickeStrength: settings.wernicke,
              groundingStrength: settings.grounding,
            })
          : [];
      const latest = comprehended.length > 0 ? comprehended[comprehended.length - 1]! : null;
      if (settings.wernicke > 0) {
        ws.setSignal(COMPREHENSION_SIGNAL, latest ? latest.confidence : 0);
      }

      // 2. Dorsal-stream silent inner speech (phonological loop)
      const inner =
        settings.innerSpeech > 0
          ? innerSpeech.rehearse({
              latest,
              goal: ws.goal,
              pausedWatchFor: ws.frontopolar?.watchFor ?? [],
              lexicon,
              now,
              strength: settings.innerSpeech,
            })
          : { phrase: null, strength: 0 };
      if (settings.innerSpeech > 0) {
        ws.setSignal(INNER_SPEECH_SIGNAL, inner.strength);
      }

      // 3. Broca speech formulation & conversational turn-taking
      const selfLower = input.selfName?.trim().toLowerCase() ?? null;
      let lastHeardAt: number | null = null;
      for (const u of input.utterances) {
        if (!u.text?.trim()) continue;
        if (selfLower && u.speaker.trim().toLowerCase() === selfLower) continue;
        if (now - u.at <= COMPREHENSION_WINDOW_MS && (lastHeardAt === null || u.at > lastHeardAt)) {
          lastHeardAt = u.at;
        }
      }

      const fleeing = input.fleeing ?? ws.current?.skill === "flee";
      const pressingNeed = input.pressingNeed !== undefined ? input.pressingNeed : inferPressingNeed(ws);

      const brocaOut =
        settings.broca > 0
          ? broca.formulate({
              now,
              strength: settings.broca,
              contactWords: options.contactWords,
              readerStrength: settings.readers.broca,
              peersInEarshot,
              peers,
              comprehended,
              lastHeardAt,
              lexicon,
              asleep: input.asleep ?? false,
              fleeing,
              threat: input.threat ?? null,
              pressingNeed,
              surplusFood: input.surplusFood ?? null,
              spottedWatch: input.spottedWatch ?? null,
              displacedReport: input.displacedReport ?? null,
              didSpeak: (sinceMs) => {
                const bodySpoke = input.didSpeak?.(sinceMs);
                if (bodySpoke !== undefined && bodySpoke !== false) return bodySpoke;
                if (ws.current?.skill === "speak" && ws.current.startedAt >= sinceMs) {
                  return ws.current.startedAt;
                }
                const ev = [...ws.recentEvents]
                  .reverse()
                  .find(
                    (e) =>
                      e.skill === "speak" &&
                      (e.type === "started" || e.type === "done") &&
                      e.timestamp >= sinceMs,
                  );
                return ev ? ev.timestamp : false;
              },
            })
          : { utterance: null, proposal: null };

      // 4. Planner wake note on trusted-partner actionable turns (`warn`, `request`, `direct`)
      // gated by information gain: skips locally perceived threats (already handled at Layer 0)
      // and habituates identical semantic propositions across `LANGUAGE_SEMANTIC_HABITUATION_MS`.
      let note: string | null = null;
      if (now - lastWakeAt >= LANGUAGE_WAKE_GAP_MS) {
        const trustBySpeaker = new Map<string, number>();
        for (const p of peers) trustBySpeaker.set(p.name, p.trust);
        for (const u of input.utterances) {
          if (!trustBySpeaker.has(u.speaker)) trustBySpeaker.set(u.speaker, u.speakerTrust);
        }
        for (let i = comprehended.length - 1; i >= 0; i--) {
          const f = comprehended[i]!;
          if (f.speechAct !== "warn" && f.speechAct !== "request" && f.speechAct !== "direct") continue;
          const trust = trustBySpeaker.get(f.speaker) ?? 0;
          if (trust < 0.35) continue;
          const key = `${f.speaker}@${f.at}`;
          if (notedTurns.has(key)) continue;
          notedTurns.add(key);
          if (isLocallyPerceivedWarning(f, perceived, input.threat)) continue;
          const semKey = semanticWakeSignature(f);
          const prevSemAt = habituatedSemantics.get(semKey) ?? -Infinity;
          if (now - prevSemAt < LANGUAGE_SEMANTIC_HABITUATION_MS) continue;
          habituatedSemantics.set(semKey, now);
          lastWakeAt = now;
          const about = f.referent ? ` about ${f.referent}${f.direction ? ` (${f.direction})` : ""}` : "";
          note = `${f.speaker} (${f.speechAct}${about}): "${f.words.join(" ")}"`;
          break;
        }
      }

      const vocabularySize = lexicon.groundedCount();
      const maxWords = lexicon.maxWords();
      const base: Omit<LanguageReading, "line"> = {
        comprehended,
        latest,
        innerSpeech: inner.phrase,
        utterance: brocaOut.utterance,
        vocabularySize,
        maxWords,
        note,
      };
      const reading: LanguageReading = { ...base, line: summarizeLanguage(base) };
      ws.setLanguage(reading);

      const proposals: Proposal[] =
        settings.broca > 0 && settings.readers.broca > 0 && brocaOut.proposal
          ? [brocaOut.proposal]
          : [];

      const readBy = options.readBy?.(ws);
      return {
        proposals,
        trace: {
          peersInEarshot,
          comprehended: comprehended.length
            ? comprehended.map((f) => ({
                speaker: f.speaker,
                act: f.speechAct,
                words: f.words.join(" "),
                referent: f.referent,
                direction: f.direction,
                confidence: f.confidence,
              }))
            : undefined,
          innerSpeech: inner.phrase ?? undefined,
          utterance: brocaOut.utterance ?? undefined,
          vocabularySize,
          maxWords,
          ...(note ? { note } : {}),
          ...(readBy && Object.keys(readBy).length ? { readBy } : {}),
          line: reading.line,
        },
      };
    },
  };
}
