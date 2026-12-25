import { DEFAULT_OXYTOCIN, type OxytocinSettings } from "./settings.js";

/** Explicit social commitment ("later share flint", "later gather north eighty fullmoon"). */
export interface CommitmentRecord {
  id: string;
  promisor: string;
  promisee: string;
  topic: string;
  where?: { x: number; z: number };
  createdAt: number;
  dueAt: number;
  status: "pending" | "kept" | "broken";
}

export type VerdictKind = "kept_word" | "broke_word" | "broke_rule" | "restored_rule";

export interface ReputationEvent {
  subject: string;
  verdict: VerdictKind;
  at: number;
}

/** Saved dyadic bond state for one named individual (`data/<bot>/bonds.json`). */
export interface SavedBond {
  /** Parochial trust in this partner, 0 (hostile/betrayer) to 1 (deeply bonded campmate). */
  trust: number;
  /** Accumulated familiarity from shared time, 0 to 1. */
  familiarity: number;
  /** Net reciprocity balance: positive when they have given/helped us, negative when we gave more. */
  reciprocity: number;
  /** Last timestamp (ms) this individual was observed. */
  lastSeen: number;
  /** Active and historical commitments involving this partner. */
  commitments?: CommitmentRecord[];
}

export type SocialAct =
  | "shared"
  | "received"
  | "helped"
  | "betrayed"
  | "kept_word"
  | "broke_word"
  | "broke_rule"
  | "restored_rule"
  | "truthful"
  | "deceived";

export interface BondStore {
  /** Current bond for `peer` (returns default stranger baseline without mutating when unknown). */
  get(peer: string, now?: number): SavedBond;
  /** Shortcut for `get(peer, now).trust`. */
  trustOf(peer: string, now?: number): number;
  /** Updates familiarity and trust for `dtSeconds` of co-presence (`atHearth` / `synchrony` accelerate bonding). */
  observeCoPresence(peer: string, dtSeconds: number, opts: { atHearth?: boolean; synchrony?: boolean; now: number }): SavedBond;
  /** Records a discrete cooperative, epistemic, or harmful social act with `peer`. */
  recordAct(peer: string, act: SocialAct, now: number): SavedBond;
  /** Registers a displaced promise (`"later share flint"`, `"later gather ..."`). */
  recordPromise(commitment: Omit<CommitmentRecord, "id" | "status"> & { id?: string }): CommitmentRecord;
  /** Marks a matching pending promise from `promisor` as fulfilled (`"kept"`), boosting trust and logging a shareable verdict. */
  fulfillPromise(promisor: string, topic: string | null, now: number, recipient?: string, id?: string): CommitmentRecord | null;
  /** Earliest pending deadline, including promises made by others. Infinity when clear. */
  nextPromiseDueAt(): number;
  /** Checks all pending commitments past `dueAt`, marking overdue promises `"broken"` and penalizing the promisor's trust. */
  expirePromises(now: number): CommitmentRecord[];
  /** Applies third-party reputation/norm gossip (`"<subject> kept/broke word|rule"`) weighted by `trustOf(witness)`. */
  applyGossip(witness: string, subject: string, verdict: VerdictKind, now: number): SavedBond | null;
  /** Records a firsthand property/village norm violation (`"<violator> broke rule"`), creating a restitution obligation for `topic`. */
  recordRuleViolation(violator: string, topic: string, victim: string, now: number, windowMs?: number): CommitmentRecord;
  /** Marks a pending restitution obligation on `violator` fulfilled when `topic` is returned, restoring trust (`"restored_rule"`). */
  fulfillRestitution(violator: string, topic: string | null, now: number, recipient?: string, id?: string): CommitmentRecord | null;
  /** Updates trust in `informant` when firsthand exploration verifies or falsifies their displaced spatial claim. */
  recordEpistemicCheck(informant: string, verified: boolean, now: number): SavedBond;
  /** Pending commitments where `promisor === actorName` (`actorName` owes an unfulfilled obligation). */
  pendingObligationsOf(actorName: string, now: number): CommitmentRecord[];
  /** Recent firsthand commitment verdicts worth gossiping to trusted allies at the hearth. */
  recentVerdicts(sinceMs: number): ReputationEvent[];
  /** Plain JSON snapshot for persistence. */
  entries(): Record<string, SavedBond>;
}

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const round3 = (v: number) => Math.round(v * 1000) / 1000;
/** Firelight / synchronous endorphin multiplier (Dunbar 2014; Tarr et al. 2016). */
const HEARTH_MULTIPLIER = 2.5;
const SYNCHRONY_MULTIPLIER = 1.6;
/** Familiarity saturates over roughly 8 minutes of close company. */
const FAMILIARITY_MINUTES = 8;

/** Creates a partner-specific parochial bond & commitment-reputation store. */
export function createBondStore(
  saved: Record<string, SavedBond> = {},
  settings: Pick<
    OxytocinSettings,
    "strangerTrust" | "hearthRate" | "shareBoost" | "helpBoost" | "betrayalDrop" | "decayPerHour"
  > = DEFAULT_OXYTOCIN,
): BondStore {
  const map = new Map<string, SavedBond>(
    Object.entries(saved).map(([k, v]) => [
      k,
      {
        ...v,
        ...(v.commitments ? { commitments: v.commitments.map((c) => ({ ...c })) } : {}),
      },
    ]),
  );
  const verdicts: ReputationEvent[] = [];
  const appliedGossipKeys = new Set<string>();

  function decayed(b: SavedBond, now?: number): SavedBond {
    if (now === undefined || b.lastSeen <= 0 || now <= b.lastSeen || settings.decayPerHour <= 0) return b;
    const hours = (now - b.lastSeen) / 3_600_000;
    const step = Math.min(1, hours * settings.decayPerHour);
    const trust = b.trust + (settings.strangerTrust - b.trust) * step;
    return {
      ...b,
      trust: round3(clamp(trust)),
      ...(b.commitments ? { commitments: b.commitments.map((c) => ({ ...c })) } : {}),
    };
  }

  function ensure(peer: string, now: number): SavedBond {
    const existing = map.get(peer);
    if (!existing) {
      const fresh: SavedBond = { trust: settings.strangerTrust, familiarity: 0, reciprocity: 0, lastSeen: now };
      map.set(peer, fresh);
      return fresh;
    }
    const cur = decayed(existing, now);
    map.set(peer, cur);
    return cur;
  }

  return {
    get(peer, now) {
      const found = map.get(peer);
      if (!found) return { trust: settings.strangerTrust, familiarity: 0, reciprocity: 0, lastSeen: 0 };
      return { ...decayed(found, now) };
    },

    trustOf(peer, now) {
      return this.get(peer, now).trust;
    },

    observeCoPresence(peer, dtSeconds, { atHearth = false, synchrony = false, now }) {
      const cur = ensure(peer, now);
      const minutes = Math.max(0, dtSeconds) / 60;
      const mult = (atHearth ? HEARTH_MULTIPLIER : 1) * (synchrony ? SYNCHRONY_MULTIPLIER : 1);
      const trustGain = minutes * settings.hearthRate * mult;
      const famGain = (minutes / FAMILIARITY_MINUTES) * (atHearth ? 1.5 : 1);
      const next: SavedBond = {
        ...cur,
        trust: round3(clamp(cur.trust + trustGain)),
        familiarity: round3(clamp(cur.familiarity + famGain)),
        reciprocity: cur.reciprocity,
        lastSeen: now,
      };
      map.set(peer, next);
      return { ...next };
    },

    recordAct(peer, act, now) {
      const cur = ensure(peer, now);
      let trust = cur.trust;
      let reciprocity = cur.reciprocity;
      if (act === "shared") {
        trust += settings.shareBoost * 0.75;
        reciprocity -= 1;
      } else if (act === "received") {
        trust += settings.shareBoost;
        reciprocity += 1;
      } else if (act === "helped") {
        trust += settings.helpBoost;
        reciprocity += 1;
      } else if (act === "kept_word") {
        trust += settings.shareBoost * 1.15;
        reciprocity += 1;
      } else if (act === "restored_rule") {
        trust += Math.max(settings.shareBoost * 1.4, settings.betrayalDrop * 0.65);
        reciprocity += 1;
      } else if (act === "truthful") {
        trust += settings.shareBoost * 0.6;
      } else if (act === "deceived") {
        trust -= settings.betrayalDrop * 0.55;
      } else if (act === "broke_word") {
        trust -= settings.betrayalDrop * 0.75;
        reciprocity -= 1.5;
      } else if (act === "broke_rule") {
        trust -= settings.betrayalDrop * 0.9;
        reciprocity -= 2;
      } else if (act === "betrayed") {
        trust -= settings.betrayalDrop;
        reciprocity -= 2;
      }
      const next: SavedBond = {
        ...cur,
        trust: round3(clamp(trust)),
        familiarity: round3(clamp(cur.familiarity + 0.08)),
        reciprocity: Math.max(-10, Math.min(10, reciprocity)),
        lastSeen: now,
      };
      map.set(peer, next);
      return { ...next };
    },

    recordPromise(input) {
      const partner = input.promisor;
      const cur = ensure(partner, input.createdAt);
      const id = input.id ?? `${input.promisor}->${input.promisee}:${input.topic}@${input.createdAt}`;
      const rec: CommitmentRecord = {
        id,
        promisor: input.promisor,
        promisee: input.promisee,
        topic: input.topic.toLowerCase(),
        ...(input.where ? { where: { ...input.where } } : {}),
        createdAt: input.createdAt,
        dueAt: input.dueAt,
        status: "pending",
      };
      // Keep the latest history plus every unsettled commitment, even after a long absence.
      const commitments = [...(cur.commitments ?? []).filter((c) => c.id !== id), rec]
        .filter((c, i, all) => c.status === "pending" || i >= all.length - 12);
      map.set(partner, { ...cur, commitments });
      return { ...rec };
    },

    fulfillPromise(promisor, topic, now, recipient, id) {
      const cur = map.get(promisor);
      if (!cur?.commitments) return null;
      const cleanTopic = topic?.toLowerCase() ?? null;
      const match = cur.commitments.find(
        (c) =>
          c.status === "pending" &&
          !c.id.startsWith("restitution:") &&
          (id === undefined || (c.id === id && c.dueAt >= now && c.topic === cleanTopic)) &&
          (!recipient || c.promisee.toLowerCase() === recipient.toLowerCase()) &&
          c.promisor.toLowerCase() === promisor.toLowerCase() &&
          (cleanTopic === null || c.topic.includes(cleanTopic) || cleanTopic.includes(c.topic) || c.topic === "share"),
      );
      if (!match) return null;
      match.status = "kept";
      this.recordAct(promisor, "kept_word", now);
      verdicts.push({ subject: promisor, verdict: "kept_word", at: now });
      return { ...match };
    },

    nextPromiseDueAt() {
      let due = Infinity;
      for (const bond of map.values()) for (const c of bond.commitments ?? []) {
        if (c.status === "pending") due = Math.min(due, c.dueAt);
      }
      return due;
    },

    expirePromises(now) {
      const broken: CommitmentRecord[] = [];
      for (const [peer, bond] of map.entries()) {
        if (!bond.commitments) continue;
        let penalties = 0;
        for (const c of bond.commitments) {
          if (c.status === "pending" && now > c.dueAt) {
            c.status = "broken";
            broken.push({ ...c });
            if (c.promisor.toLowerCase() === peer.toLowerCase()) {
              penalties++;
              verdicts.push({ subject: peer, verdict: "broke_word", at: now });
            }
          }
        }
        // recordAct can replace the saved bond, so settle all its commitments first.
        for (let i = 0; i < penalties; i++) this.recordAct(peer, "broke_word", now);
      }
      return broken;
    },

    applyGossip(witness, subject, verdict, now) {
      if (witness.toLowerCase() === subject.toLowerCase()) return null;
      const witnessTrust = this.trustOf(witness, now);
      // Untrusted gossipers (< 0.3) cannot poison or inflate third-party reputation!
      if (witnessTrust < 0.3) return null;
      const dedupKey = `${witness.toLowerCase()}->${subject.toLowerCase()}:${verdict}`;
      if (appliedGossipKeys.has(dedupKey)) return this.get(subject, now);
      appliedGossipKeys.add(dedupKey);

      const matchedKey = [...map.keys()].find((k) => k.toLowerCase() === subject.toLowerCase()) ?? subject;
      const cur = ensure(matchedKey, now);
      const delta =
        verdict === "kept_word"
          ? witnessTrust * 0.16
          : verdict === "restored_rule"
            ? witnessTrust * 0.22
            : verdict === "broke_rule"
              ? -witnessTrust * 0.34
              : -witnessTrust * 0.28;
      const next: SavedBond = {
        ...cur,
        trust: round3(clamp(cur.trust + delta)),
        lastSeen: cur.lastSeen || now,
      };
      map.set(matchedKey, next);
      return { ...next };
    },

    recordRuleViolation(violator, topic, victim, now, windowMs = 300_000) {
      const matchedKey = [...map.keys()].find((k) => k.toLowerCase() === violator.toLowerCase()) ?? violator;
      this.recordAct(matchedKey, "broke_rule", now);
      verdicts.push({ subject: matchedKey, verdict: "broke_rule", at: now });
      return this.recordPromise({
        id: `restitution:${matchedKey}->${victim}:${topic.toLowerCase()}@${now}`,
        promisor: matchedKey,
        promisee: victim,
        topic: topic.toLowerCase(),
        createdAt: now,
        dueAt: now + windowMs,
      });
    },

    fulfillRestitution(violator, topic, now, recipient, id) {
      const matchedKey = [...map.keys()].find((k) => k.toLowerCase() === violator.toLowerCase()) ?? violator;
      const cur = map.get(matchedKey);
      if (!cur?.commitments) return null;
      const cleanTopic = topic?.toLowerCase() ?? null;
      const match = cur.commitments.find(
        (c) =>
          c.status === "pending" &&
          c.id.startsWith("restitution:") &&
          (id === undefined || (c.id === id && c.dueAt >= now && c.topic === cleanTopic)) &&
          (!recipient || c.promisee.toLowerCase() === recipient.toLowerCase()) &&
          (cleanTopic === null || c.topic.includes(cleanTopic) || cleanTopic.includes(c.topic)),
      );
      if (!match) return null;
      match.status = "kept";
      this.recordAct(matchedKey, "restored_rule", now);
      verdicts.push({ subject: matchedKey, verdict: "restored_rule", at: now });
      return { ...match };
    },

    recordEpistemicCheck(informant, verified, now) {
      const matchedKey = [...map.keys()].find((k) => k.toLowerCase() === informant.toLowerCase()) ?? informant;
      return this.recordAct(matchedKey, verified ? "truthful" : "deceived", now);
    },

    pendingObligationsOf(actorName, now) {
      const lower = actorName.toLowerCase();
      const out: CommitmentRecord[] = [];
      for (const bond of map.values()) {
        for (const c of bond.commitments ?? []) {
          if (c.status === "pending" && c.dueAt >= now && c.promisor.toLowerCase() === lower) {
            out.push({ ...c });
          }
        }
      }
      return out;
    },

    recentVerdicts(sinceMs) {
      return verdicts.filter((v) => v.at >= sinceMs).map((v) => ({ ...v }));
    },

    entries() {
      return Object.fromEntries(
        [...map.entries()].map(([k, v]) => [
          k,
          {
            ...v,
            ...(v.commitments ? { commitments: v.commitments.map((c) => ({ ...c })) } : {}),
          },
        ]),
      );
    },
  };
}
