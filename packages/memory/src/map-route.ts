import type { MapStore, Spot } from "./map.js";

// Routes on the map: only through cells the bot has been in, along ways it has walked. A map
// allows a shortcut that no single remembered journey took.

/** A way never timed is taken to cost this long. */
const UNTIMED_MS = 4000;
/** A cell that led to harm costs this much extra, times how strongly (so another way is taken when there is one). */
const HARM_MS = 120_000;
/** A cell at or above this "led to harm" is worth going round, and worth telling the planner about. */
export const FEARED_CELL = 0.5;

/** The known cell whose spot is nearest a point (within `within` blocks), or null. `sameSpace`: keeps to cells of one dimension. */
export function nearestCell(map: MapStore, spot: Spot, within: number, sameSpace: (key: string) => boolean = () => true): string | null {
  let best: { key: string; d: number } | null = null;
  for (const c of map.cells()) {
    if (!sameSpace(c.key)) continue;
    const d = Math.hypot(c.spot.x - spot.x, c.spot.y - spot.y, c.spot.z - spot.z);
    if (d <= within && (!best || d < best.d)) best = { key: c.key, d };
  }
  return best?.key ?? null;
}

/**
 * The quickest known way from one cell to another: the cells in order, both ends included, or
 * null if the map does not connect them. Well-worn and rehearsed ways count as quicker; a cell
 * that led to harm counts as slow (`avoidHarm` 0 switches that off).
 */
export function routeThrough(map: MapStore, from: string, to: string, avoidHarm = 1): string[] | null {
  if (!map.cell(from) || !map.cell(to)) return null;
  const out = new Map<string, { to: string; ms: number }[]>();
  for (const l of map.links()) {
    const worn = 1 - 0.5 ** ((l.walks + l.rehearsed) / 3);
    const ms = (l.ms || UNTIMED_MS) / (0.5 + worn);
    out.set(l.a, [...(out.get(l.a) ?? []), { to: l.b, ms }]);
    out.set(l.b, [...(out.get(l.b) ?? []), { to: l.a, ms }]);
  }
  const cost = new Map([[from, 0]]);
  const came = new Map<string, string>();
  const open = new Set([from]);
  while (open.size) {
    let at = "";
    for (const key of open) if (at === "" || cost.get(key)! < cost.get(at)!) at = key;
    if (at === to) break;
    open.delete(at);
    for (const step of out.get(at) ?? []) {
      const harm = step.to === to ? 0 : (map.cell(step.to)?.led?.harm ?? 0) * HARM_MS * avoidHarm;
      const total = cost.get(at)! + step.ms + harm;
      if (total >= (cost.get(step.to) ?? Infinity)) continue;
      cost.set(step.to, total);
      came.set(step.to, at);
      open.add(step.to);
    }
  }
  if (from !== to && !came.has(to)) return null;
  const route = [to];
  while (route[0] !== from) route.unshift(came.get(route[0]!)!);
  return route;
}

export interface RememberedPatch {
  key: string;
  spot: Spot;
  kinds: Record<string, number>;
  score: number;
}

/**
 * Finds explored, unfeared cells where any of `kinds` were previously seen, ranked by marginal
 * foraging payoff (`fadedSightings / (1 + dist / 16) * (1 - harm)`). Pure and game-agnostic.
 */
export function bestPatchesForKinds(
  map: MapStore,
  from: Spot,
  kinds: readonly string[],
  now: number,
  options: {
    minDistance?: number;
    maxDistance?: number;
    sameSpace?: (key: string) => boolean;
    fromCellKey?: string | null;
    /** Named searches can recognise related kinds and approach stationary sightings directly. */
    match?: (kind: string) => boolean;
    limit?: number;
  } = {},
): RememberedPatch[] {
  const {
    minDistance = 9,
    maxDistance = 96,
    sameSpace = () => true,
    fromCellKey = null,
    limit = 6,
  } = options;
  if (kinds.length === 0) return [];
  const wanted = new Set(kinds);
  const patches: RememberedPatch[] = [];

  for (const c of map.cells()) {
    if (!sameSpace(c.key)) continue;
    const harm = c.led?.harm ?? 0;
    if (harm >= FEARED_CELL) continue;
    const seen = map.seenIn(c.key, now);
    const matched: Record<string, number> = {};
    let total = 0;
    let location: Spot | undefined;
    let latest = -Infinity;
    for (const [k, count] of Object.entries(seen)) {
      if ((wanted.has(k) || options.match?.(k)) && count > 0) {
        matched[k] = count;
        total += count;
        const observation = c.seen[k];
        if (options.match && observation?.spot && observation.at > latest) {
          location = observation.spot;
          latest = observation.at;
        }
      }
    }
    // Include trust-weighted unverified secondhand testimony priors (`"find obsidian west eighty"`):
    for (const rep of c.reported ?? []) {
      if (rep.sign === "good" && rep.verified !== false && wanted.has(rep.kind)) {
        const prior = Math.round(rep.trust * 1.5 * 10) / 10;
        if (prior > 0) {
          matched[rep.kind] = (matched[rep.kind] ?? 0) + prior;
          total += prior;
        }
      }
    }
    if (total <= 0) continue;
    const spot = location ?? c.spot;
    const dist = Math.hypot(spot.x - from.x, spot.y - from.y, spot.z - from.z);
    if (!Number.isFinite(dist) || dist < minDistance || dist > maxDistance) continue;

    let routeFactor = 1;
    const hasUnvisitedReport = c.visits === 0 && (c.reported?.some((r) => r.sign === "good" && r.verified !== false) ?? false);
    if (fromCellKey && map.cell(fromCellKey) && !hasUnvisitedReport) {
      const route = routeThrough(map, fromCellKey, c.key, 1);
      if (!route && dist > 24 && !location) continue;
      if (!route) routeFactor = 0.75;
    } else if (hasUnvisitedReport) {
      routeFactor = 0.85;
    }

    const score = Math.round(((total / (1 + dist / 16)) * (1 - harm) * routeFactor) * 1000) / 1000;
    patches.push({ key: c.key, spot: { ...spot }, kinds: matched, score });
  }

  return patches.sort((a, b) => b.score - a.score).slice(0, limit);
}
