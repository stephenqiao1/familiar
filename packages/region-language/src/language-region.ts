// Language areas (`@familiar/region-language`, `layer: 1`, `everyMs: 0`):
// runs Wernicke's comprehension, dorsal inner-speech rehearsal, and Broca's grounded speech
// production each tick, writing `ws.language` and sharing `comprehension` and `inner_speech` signals.

import type { LanguageReading, MeaningFrame, Proposal, Region, Workspace } from "@familiar/contracts";
import { createBroca, type BrocaPeer } from "./broca.js";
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
}

export interface LanguageRegionOptions {
  read(ws: Workspace): LanguageInput | null;
  lexicon?: GroundedLexicon;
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
    const lvl = Math.max(r.level, r.pressing);
    if (!best || lvl > best.level) best = { name: r.kind || r.name, level: lvl };
  }
  return best;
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
  let lastWakeAt = -Infinity;

  return {
    name,
    layer,
    everyMs: 0,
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

      const input = options.read(ws);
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
              didSpeak: (sinceMs) => {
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
