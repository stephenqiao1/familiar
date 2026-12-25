import type { JointGoal, MeaningFrame, PeerView, SocialUtterance } from "@familiar/contracts";

const ACTIONABLE_TOPICS = new Set(["hearth", "fire", "hunt", "share", "food", "help", "danger", "gather", "mine", "build"]);
const TRUSTED = 0.4;
const MAX_PARTNER_DIST = 20;

function normalizeTopic(raw: string): string {
  if (raw === "fire" || raw === "campfire" || raw === "soul_campfire") return "hearth";
  if (raw === "food" || raw === "bread" || raw === "meat" || raw === "cooked_beef" || raw === "cooked_porkchop") return "share";
  return raw;
}

function topicFromMeaningFrame(f: MeaningFrame): string | null {
  if (f.speechAct === "warn") return "danger";
  if (f.speechAct === "offer") return "share";

  // Check concrete domain words before generic "help" so "Can you help me mine iron?" forms topic "mine".
  const specificWord = f.words.find((w) => ACTIONABLE_TOPICS.has(w) && w !== "help");
  if (specificWord) return normalizeTopic(specificWord);
  if (f.words.includes("campfire")) return "hearth";

  if (f.referent) {
    const ref = f.referent.toLowerCase();
    if (ref === "campfire" || ref === "soul_campfire" || ref === "hearth" || ref === "fire") return "hearth";
    if (f.speechAct === "request" || f.speechAct === "direct") {
      if (ref.endsWith("_ore") || ref === "stone" || ref === "cobblestone") return "mine";
      if (ref.endsWith("_log") || ref === "log" || ref === "wood") return "gather";
      if (ref === "food" || ref === "bread" || ref.startsWith("cooked_")) return "share";
    }
    if (ACTIONABLE_TOPICS.has(ref)) return normalizeTopic(ref);
  }

  if (f.speechAct === "request" || f.words.includes("help")) return "help";
  return null;
}

/**
 * Maintains or forms a dyadic `JointGoal` ("we-goal", Tomasello 2005/2014) with a trusted partner
 * from comprehended `ws.language` frames, grounded root-word invitations, or shared presence around a lit hearth.
 */
export function updateJointGoal(
  standing: JointGoal | null,
  peers: readonly PeerView[],
  heard: readonly SocialUtterance[],
  atHearth: boolean,
  now: number,
  leaseMs: number,
  strength: number,
  comprehended: readonly MeaningFrame[] = [],
): JointGoal | null {
  if (strength <= 0) return null;

  const byName = new Map(peers.map((p) => [p.name, p]));

  // 1. Check comprehended `ws.language` meaning frames from trusted partners first.
  for (let i = comprehended.length - 1; i >= 0; i--) {
    const f = comprehended[i]!;
    const partner = byName.get(f.speaker);
    if (!partner || partner.trust < TRUSTED || partner.dist > MAX_PARTNER_DIST) continue;
    const topic = topicFromMeaningFrame(f);
    if (topic) {
      return {
        partner: partner.name,
        topic,
        target: f.targetId ?? partner.sharedTarget ?? partner.lookingAt ?? partner.id,
        since: standing?.partner === partner.name && standing.topic === topic ? standing.since : now,
      };
    }
  }

  // 2. Check if a trusted peer just uttered a grounded root-word invitation.
  for (let i = heard.length - 1; i >= 0; i--) {
    const u = heard[i]!;
    const partner = byName.get(u.speaker);
    if (!partner || partner.trust < TRUSTED || partner.dist > MAX_PARTNER_DIST) continue;
    const topic = u.words.find((w) => ACTIONABLE_TOPICS.has(w));
    if (topic) {
      const normalized = normalizeTopic(topic);
      return {
        partner: partner.name,
        topic: normalized,
        target: u.pointingAt ?? partner.sharedTarget ?? partner.lookingAt ?? partner.id,
        since: standing?.partner === partner.name && standing.topic === normalized ? standing.since : now,
      };
    }
  }

  // Co-presence around a lit hearth with a trusted ally naturally forms/renews a shared hearth bond.
  const hearthAlly = atHearth ? peers.find((p) => p.trust >= TRUSTED && p.dist <= 8) : undefined;
  if (hearthAlly) {
    return {
      partner: hearthAlly.name,
      topic: "hearth",
      target: hearthAlly.sharedTarget ?? hearthAlly.id,
      since: standing?.partner === hearthAlly.name && standing.topic === "hearth" ? standing.since : now,
    };
  }

  // Keep an unexpired joint goal while the partner stays within range.
  if (standing && now - standing.since <= leaseMs) {
    const partner = byName.get(standing.partner);
    if (partner && partner.trust >= TRUSTED && partner.dist <= MAX_PARTNER_DIST) return standing;
  }

  return null;
}
