import type { MeaningFrame, Region, Social, SocialUtterance, Workspace } from "@familiar/contracts";
import { evaluateJointAttention, type RawPeer } from "./joint-attention.js";
import { updateJointGoal } from "./joint-goal.js";
import { sanitizeRootUtterance, type RootLexicon } from "./lexicon.js";
import { DEFAULT_TPJ, type TpjSettings } from "./settings.js";

export const JOINT_ATTENTION_SIGNAL = "joint_attention";

function utteranceFromMeaningFrame(f: MeaningFrame): SocialUtterance {
  const mapped: string[] = [];
  if (f.speechAct === "warn") mapped.push("danger");
  else if (f.speechAct === "offer") mapped.push("share");
  else if (f.speechAct === "request") mapped.push("help");
  if (f.referent) {
    if (f.referent === "campfire" || f.referent === "soul_campfire") mapped.push("hearth");
    else mapped.push(f.referent);
  }
  const words = sanitizeRootUtterance([...mapped, ...f.words]);
  return {
    speaker: f.speaker,
    words: words.length > 0 ? words : f.words.slice(0, 3),
    pointingAt: f.targetId,
    at: f.at,
  };
}

export interface TpjInput {
  /** What target id this agent's own eyes/attention are currently pointed at, or null. */
  myFocus: string | null;
  peers: RawPeer[];
  atHearth: boolean;
  utterances: SocialUtterance[];
}

export interface TpjRegionOptions {
  read(ws: Workspace): TpjInput | null;
  lexicon?: RootLexicon;
  settings?: TpjSettings;
  /** Default: "tpj". */
  name?: string;
  /** Default: 0 (runs inside every tick). */
  layer?: number;
}

function summarizeSocial(s: Omit<Social, "line">): string {
  if (s.peers.length === 0 && s.heard.length === 0) return s.atHearth ? "alone by the fire" : "alone";
  const parts: string[] = [];
  if (s.peers.length > 0) {
    const names = s.peers.slice(0, 3).map((p) => `${p.name} (${p.dist}m, trust ${p.trust.toFixed(2)})`);
    parts.push(s.atHearth ? `at hearth with ${names.join(", ")}` : `near ${names.join(", ")}`);
  }
  if (s.sharedTarget) parts.push(`jointly attending ${s.sharedTarget}`);
  if (s.jointGoal) parts.push(`we-goal: ${s.jointGoal.topic} with ${s.jointGoal.partner}`);
  if (s.heard.length > 0) {
    const last = s.heard[s.heard.length - 1]!;
    parts.push(`heard ${last.speaker}: "${last.words.join(" ")}"`);
  }
  return parts.join("; ");
}

/**
 * Temporoparietal Junction (rTPJ): tracks individual peers, computes joint attention and gaze-following,
 * filters speech through grounded single-word English roots, maintains dyadic `jointGoal` commitments,
 * and publishes `ws.social` onto the workspace.
 */
export function createTpjRegion(options: TpjRegionOptions): Region {
  const { lexicon, settings = DEFAULT_TPJ, name = "tpj", layer = 0 } = options;
  let jointGoal: Social["jointGoal"] = null;

  return {
    name,
    layer,
    everyMs: 0,
    run(ws) {
      if (settings.enabled <= 0) {
        ws.setSocial(null);
        return { proposals: [] };
      }

      const now = ws.state.timestamp;
      const input = options.read(ws);
      if (!input) {
        ws.setSocial(null);
        return { proposals: [] };
      }

      const rawHeard: SocialUtterance[] = input.utterances
        .filter((u) => now - u.at <= settings.utteranceWindowMs)
        .map((u) => ({ ...u, words: sanitizeRootUtterance(u.words) }))
        .filter((u) => u.words.length > 0);

      const comprehended = (ws.language?.comprehended ?? []).filter(
        (f) => now - f.at <= settings.utteranceWindowMs,
      );
      const rawKeys = new Set(rawHeard.map((u) => `${u.speaker}@${u.at}`));
      const fromLanguage = comprehended
        .filter((f) => !rawKeys.has(`${f.speaker}@${f.at}`))
        .map(utteranceFromMeaningFrame)
        .filter((u) => u.words.length > 0);
      const heard: SocialUtterance[] = [...rawHeard, ...fromLanguage].sort((a, b) => a.at - b.at);

      if (lexicon) {
        for (const u of heard) lexicon.record(u.words, u.pointingAt, u.at);
      }

      const focus = input.myFocus ?? ws.attended?.id ?? null;
      const { peers, sharedTarget, gazeProposal } = evaluateJointAttention(focus, input.peers, heard, settings.jointAttention);
      const trustedNear = peers.filter((p) => p.trust >= 0.4).length;

      jointGoal = updateJointGoal(jointGoal, peers, heard, input.atHearth, now, settings.jointGoalLeaseMs, settings.jointGoals, comprehended);

      const base = {
        peers,
        trustedNear,
        atHearth: input.atHearth,
        sharedTarget,
        heard,
        jointGoal,
      };
      const reading: Social = { ...base, line: summarizeSocial(base) };
      ws.setSocial(reading);

      const jointSignal = sharedTarget ? 1 : trustedNear > 0 ? 0.5 : 0;
      ws.setSignal(JOINT_ATTENTION_SIGNAL, jointSignal);

      return {
        proposals: gazeProposal ? [gazeProposal] : [],
        trace: {
          trustedNear,
          atHearth: input.atHearth,
          sharedTarget,
          jointGoal,
          heard: heard.length ? heard.map((u) => `${u.speaker}:${u.words.join(" ")}`) : undefined,
          line: reading.line,
        },
      };
    },
  };
}
