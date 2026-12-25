import type { PeerView, Proposal, SocialUtterance } from "@familiar/contracts";

export interface RawPeer {
  id: string;
  name: string;
  dist: number;
  lookingAt: string | null;
  holding: string | null;
  trust: number;
  familiarity: number;
  /** Observable physical/situational distress (`0..1`) before spoken boosts. */
  distress?: number;
  /** Visibly unequipped newcomer relative to an experienced observer. */
  novice?: boolean;
}

const TRUSTED = 0.4;
const FOLLOW_GAZE_MAX_DIST = 14;
const FOLLOW_GAZE_URGENCY = 0.48;

/**
 * Resolves each nearby peer's joint-attention status (`sharedTarget`) and, when a trusted peer
 * points/gazes at an unattended target, proposes a head-channel `look_at` to establish joint attention.
 */
export function evaluateJointAttention(
  myFocus: string | null,
  rawPeers: readonly RawPeer[],
  heard: readonly SocialUtterance[],
  strength: number,
  imitationGain = 1,
  alreadyLooked?: (peer: string, target: string, pointedAt?: number) => boolean,
): { peers: PeerView[]; sharedTarget: string | null; gazeProposal: Proposal | null } {
  const sorted = [...rawPeers].sort((a, b) => a.dist - b.dist);
  let primaryShared: string | null = null;
  let gazeProposal: Proposal | null = null;

  const peers: PeerView[] = sorted.map((p) => {
    let point: SocialUtterance | undefined;
    for (const u of heard) {
      if (u.speaker === p.name && u.pointingAt !== null && (!point || u.at > point.at)) point = u;
    }
    const peerTarget = point?.pointingAt ?? p.lookingAt;
    const followed = peerTarget && alreadyLooked?.(p.id, peerTarget, point?.at);
    const shared = myFocus !== null && peerTarget !== null && myFocus === peerTarget ? peerTarget : null;
    if (shared && primaryShared === null) primaryShared = shared;

    if (
      strength > 0 &&
      !followed && gazeProposal === null &&
      shared === null &&
      peerTarget !== null &&
      peerTarget !== "self" &&
      p.trust >= TRUSTED &&
      p.dist <= FOLLOW_GAZE_MAX_DIST
    ) {
      const spoken = !!point;
      const urgency = Math.min(0.88, FOLLOW_GAZE_URGENCY * strength * imitationGain * (0.5 + 0.5 * p.trust) * (spoken ? 1.35 : 1));
      gazeProposal = {
        action: { skill: "look_at", target: peerTarget },
        urgency: Math.round(urgency * 1000) / 1000,
        reason: spoken ? `${p.name} pointed at ${peerTarget}` : `${p.name} looking at ${peerTarget}`,
      };
    }

    return {
      id: p.id,
      name: p.name,
      dist: p.dist,
      lookingAt: p.lookingAt,
      holding: p.holding,
      trust: p.trust,
      familiarity: p.familiarity,
      sharedTarget: shared,
      ...(p.distress !== undefined && p.distress > 0 ? { distress: p.distress } : {}),
      ...(p.novice ? { novice: true } : {}),
    };
  });

  return { peers, sharedTarget: primaryShared, gazeProposal };
}
