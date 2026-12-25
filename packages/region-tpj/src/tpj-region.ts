import type { MeaningFrame, ObservedAction, Region, Social, SocialUtterance, Workspace } from "@familiar/contracts";
import { evaluateJointAttention, type RawPeer } from "./joint-attention.js";
import { updateJointGoal } from "./joint-goal.js";
import { sanitizeRootUtterance, type RootLexicon } from "./lexicon.js";
import { DEFAULT_TPJ, type TpjSettings } from "./settings.js";

export const JOINT_ATTENTION_SIGNAL = "joint_attention";
export const CARE_DEMAND_SIGNAL = "care_demand";
const SPOKEN_DISTRESS_WORDS = new Set(["help", "hurt", "hungry", "starving", "food", "danger", "low"]);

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
  /** Most recent successful head turn outside the main action stream. */
  lastSideLook?: { target: string; at: number };
  /** What target id this agent's own eyes/attention are currently pointed at, or null. */
  myFocus: string | null;
  peers: RawPeer[];
  atHearth: boolean;
  utterances: SocialUtterance[];
  /** Physical actions observed from nearby peers (`Mirror System` action stream). */
  observedActions?: ObservedAction[];
  /** Developmental imitation multiplier (`>= 1` for juveniles/novices, `1` for elders). */
  imitationGain?: number;
}

export interface TpjRegionOptions {
  read(ws: Workspace): TpjInput | null;
  /** World inputs when alone. Null while there are peers or incoming utterances. */
  inputs?: Region["inputs"];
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
  if ((s.careDemand ?? 0) >= 0.2) parts.push(`peer needs care (${s.careDemand!.toFixed(2)})`);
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
  // Keep only uninterrupted cues from peers still present. A proposal that
  // lost the vote, failed or was interrupted never counts as a completed look.
  type Cue = { target: string; since: number; followed: boolean };
  let cues = new Map<string, Cue>();

  return {
    name,
    layer,
    everyMs: 0,
    inputs(ws) {
      // A lease can expire without a new perception. Language may have
      // decoded an inscription in the immediately preceding slot.
      if (jointGoal || ws.language?.comprehended.length) return null;
      return options.inputs?.(ws) ?? null;
    },
    run(ws) {
      if (settings.enabled <= 0) {
        cues.clear();
        ws.setSocial(null);
        return { proposals: [] };
      }

      const now = ws.state.timestamp;
      const input = options.read(ws);
      if (!input) {
        cues.clear();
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

      const enrichedRawPeers: RawPeer[] = input.peers.map((p) => {
        const spokenDistress =
          heard.some((u) => u.speaker === p.name && u.words.some((w) => SPOKEN_DISTRESS_WORDS.has(w))) ||
          comprehended.some((f) => f.speaker === p.name && (f.speechAct === "request" || f.speechAct === "warn"));
        const rawDistress = Math.min(1, (p.distress ?? 0) + (spokenDistress ? 0.55 : 0));
        return rawDistress > 0 ? { ...p, distress: Math.round(rawDistress * 1000) / 1000 } : p;
      });

      const focus = input.myFocus ?? ws.attended?.id ?? null;
      const nextCues = new Map<string, Cue>();
      const events = cues.size ? ws.recentEvents : [];
      const { peers, sharedTarget, gazeProposal } = evaluateJointAttention(
        focus,
        enrichedRawPeers,
        heard,
        settings.jointAttention,
        input.imitationGain ?? 1,
        (peer, target, pointedAt) => {
          const prior = cues.get(peer);
          const since = prior?.target === target ? prior.since : now;
          const renewed = pointedAt !== undefined && pointedAt > since;
          const cue = prior?.target === target && !renewed ? prior : { target, since: now, followed: false };
          if (!cue.followed) {
            const side = input.lastSideLook;
            cue.followed = (side?.target === target && side.at >= cue.since) ||
              events.some(e => e.skill === "look_at" && e.type === "done" &&
                e.timestamp >= cue.since && (e.aimedAt ?? e.target) === target);
          }
          nextCues.set(peer, cue);
          return cue.followed;
        },
      );
      cues = nextCues;
      const trustedNear = peers.filter((p) => p.trust >= 0.4).length;

      let careDemand = 0;
      for (const p of peers) {
        const d = p.distress ?? 0;
        if (d <= 0) continue;
        const v = Math.min(1, p.trust * d * (p.novice ? 1.2 : 1));
        if (v > careDemand) careDemand = v;
      }
      careDemand = Math.round(careDemand * 1000) / 1000;

      const trustedActors = new Set(peers.filter((p) => p.trust >= 0.3).map((p) => p.name));
      const observedActions = (input.observedActions ?? []).filter((a) => trustedActors.has(a.actor));

      jointGoal = updateJointGoal(jointGoal, peers, heard, input.atHearth, now, settings.jointGoalLeaseMs, settings.jointGoals, comprehended);

      const base = {
        peers,
        trustedNear,
        atHearth: input.atHearth,
        sharedTarget,
        heard,
        jointGoal,
        ...(careDemand > 0 ? { careDemand } : {}),
        ...(observedActions.length > 0 ? { observedActions } : {}),
      };
      const reading: Social = { ...base, line: summarizeSocial(base) };
      ws.setSocial(reading);

      const jointSignal = sharedTarget ? 1 : trustedNear > 0 ? 0.5 : 0;
      ws.setSignal(JOINT_ATTENTION_SIGNAL, jointSignal);
      ws.setSignal(CARE_DEMAND_SIGNAL, careDemand);

      return {
        proposals: gazeProposal ? [gazeProposal] : [],
        trace: {
          trustedNear,
          atHearth: input.atHearth,
          sharedTarget,
          jointGoal,
          ...(careDemand > 0 ? { careDemand } : {}),
          ...(observedActions.length > 0 ? { observedActions: observedActions.map((a) => `${a.actor}:${a.skill}`) } : {}),
          heard: heard.length ? heard.map((u) => `${u.speaker}:${u.words.join(" ")}`) : undefined,
          line: reading.line,
        },
      };
    },
  };
}
