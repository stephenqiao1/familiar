import { DEFAULT_OXYTOCIN, type OxytocinSettings } from "./settings.js";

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
}

export type SocialAct = "shared" | "received" | "helped" | "betrayed";

export interface BondStore {
  /** Current bond for `peer` (returns default stranger baseline without mutating when unknown). */
  get(peer: string, now?: number): SavedBond;
  /** Shortcut for `get(peer, now).trust`. */
  trustOf(peer: string, now?: number): number;
  /** Updates familiarity and trust for `dtSeconds` of co-presence (`atHearth` / `synchrony` accelerate bonding). */
  observeCoPresence(peer: string, dtSeconds: number, opts: { atHearth?: boolean; synchrony?: boolean; now: number }): SavedBond;
  /** Records a discrete cooperative or harmful social act with `peer`. */
  recordAct(peer: string, act: SocialAct, now: number): SavedBond;
  /** Plain JSON snapshot for persistence. */
  entries(): Record<string, SavedBond>;
}

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const round3 = (v: number) => Math.round(v * 1000) / 1000;
/** Firelight / synchronous endorphin multiplier (Dunbar 2014; Tarr et al. 2016). */
const HEARTH_MULTIPLIER = 2.5;
const SYNCHRONY_MULTIPLIER = 1.6;
/**Familiarity saturates over roughly 8 minutes of close company. */
const FAMILIARITY_MINUTES = 8;

/** Creates a partner-specific parochial bond store. */
export function createBondStore(saved: Record<string, SavedBond> = {}, settings: Pick<OxytocinSettings, "strangerTrust" | "hearthRate" | "shareBoost" | "helpBoost" | "betrayalDrop" | "decayPerHour"> = DEFAULT_OXYTOCIN): BondStore {
  const map = new Map<string, SavedBond>(Object.entries(saved).map(([k, v]) => [k, { ...v }]));

  function decayed(b: SavedBond, now?: number): SavedBond {
    if (now === undefined || b.lastSeen <= 0 || now <= b.lastSeen || settings.decayPerHour <= 0) return b;
    const hours = (now - b.lastSeen) / 3_600_000;
    const step = Math.min(1, hours * settings.decayPerHour);
    const trust = b.trust + (settings.strangerTrust - b.trust) * step;
    return { ...b, trust: round3(clamp(trust)) };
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
      const famGain = minutes / FAMILIARITY_MINUTES * (atHearth ? 1.5 : 1);
      const next: SavedBond = {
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
      } else if (act === "betrayed") {
        trust -= settings.betrayalDrop;
        reciprocity -= 2;
      }
      const next: SavedBond = {
        trust: round3(clamp(trust)),
        familiarity: round3(clamp(cur.familiarity + 0.08)),
        reciprocity: Math.max(-10, Math.min(10, reciprocity)),
        lastSeen: now,
      };
      map.set(peer, next);
      return { ...next };
    },

    entries() {
      return Object.fromEntries([...map.entries()].map(([k, v]) => [k, { ...v }]));
    },
  };
}
