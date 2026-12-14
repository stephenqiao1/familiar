// General Delayed-Return Site Memory (`data/<bot>/sites.json`):
// tracks constructed passive yield sites (pitfall/hazard snares, fish weirs, fishing banks, caches,
// and in later stages crop plots or livestock pens) so `forage` visits mature sites on a circuit
// by expected marginal yield (`meanYieldPerCheck * readiness / distance`).

export type DelayedSiteKind =
  | "snare"
  | "weir"
  | "fish_spot"
  | "cache"
  | "crop_field"
  | "pasture"
  | "woodlot";

export interface DelayedSiteRecord {
  id: string;
  x: number;
  y: number;
  z: number;
  kind: DelayedSiteKind;
  /** Physical mechanism used (e.g. `"sweet_berry_bush"`, `"irrigated_farmland"`, `"fenced_pasture"`). */
  mechanism?: string;
  /** Optional household owner or `"village"` communal designation for Stage 3 property norms. */
  owner?: string;
  communal?: boolean;
  builtAt: number;
  lastCheckedAt: number;
  checks: number;
  totalYield: number;
}

export interface SavedDelayedSites {
  sites: DelayedSiteRecord[];
}

export interface DelayedSiteStore {
  register(site: Omit<DelayedSiteRecord, "id" | "checks" | "totalYield"> & { id?: string }): DelayedSiteRecord;
  list(): DelayedSiteRecord[];
  dueSites(now: number, minIntervalMs?: number): DelayedSiteRecord[];
  recordCheck(id: string, yieldCount: number, now: number): DelayedSiteRecord | null;
  remove(id: string): void;
  entries(): SavedDelayedSites;
}

/** Minimum elapsed time before a passive trap/weir is worth revisiting unless visible loot already lies there. */
export const DEFAULT_SITE_REPLENISH_MS = 25_000;

export function createDelayedSiteStore(saved?: Partial<SavedDelayedSites> | null): DelayedSiteStore {
  const byId = new Map<string, DelayedSiteRecord>();
  for (const s of saved?.sites ?? []) {
    if (s && typeof s.id === "string") {
      byId.set(s.id, { ...s });
    }
  }

  return {
    register(input) {
      const id = input.id ?? `${input.kind}:${Math.floor(input.x)},${Math.floor(input.y)},${Math.floor(input.z)}`;
      const existing = byId.get(id);
      const record: DelayedSiteRecord = existing
        ? { ...existing, ...input, id }
        : {
            id,
            x: Math.floor(input.x),
            y: Math.floor(input.y),
            z: Math.floor(input.z),
            kind: input.kind,
            ...(input.mechanism ? { mechanism: input.mechanism } : {}),
            ...(input.owner ? { owner: input.owner } : {}),
            ...(input.communal !== undefined ? { communal: input.communal } : {}),
            builtAt: input.builtAt,
            lastCheckedAt: input.lastCheckedAt,
            checks: 0,
            totalYield: 0,
          };
      byId.set(id, record);
      return { ...record };
    },

    list() {
      return [...byId.values()].map((s) => ({ ...s }));
    },

    dueSites(now, minIntervalMs = DEFAULT_SITE_REPLENISH_MS) {
      return [...byId.values()]
        .filter((s) => now - s.lastCheckedAt >= minIntervalMs)
        .sort((a, b) => {
          const rateA = a.checks > 0 ? (a.totalYield + 0.5) / (a.checks + 1) : 1.0;
          const rateB = b.checks > 0 ? (b.totalYield + 0.5) / (b.checks + 1) : 1.0;
          const scoreA = rateA * ((now - a.lastCheckedAt) / Math.max(1, minIntervalMs));
          const scoreB = rateB * ((now - b.lastCheckedAt) / Math.max(1, minIntervalMs));
          return scoreB - scoreA;
        })
        .map((s) => ({ ...s }));
    },

    recordCheck(id, yieldCount, now) {
      const found = byId.get(id);
      if (!found) return null;
      found.lastCheckedAt = now;
      found.checks += 1;
      found.totalYield += Math.max(0, yieldCount);
      return { ...found };
    },

    remove(id) {
      byId.delete(id);
    },

    entries() {
      return { sites: [...byId.values()].map((s) => ({ ...s })) };
    },
  };
}
