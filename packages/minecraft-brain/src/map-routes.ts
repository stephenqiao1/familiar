import { bestPatchesForKinds, nearestCell, previewRoute, routeThrough, FEARED_CELL, type MapStore, type Spot } from "@familiar/memory";
import { Vec3 } from "vec3";
import type { RouteHint } from "@familiar/minecraft";
import { CELL_BLOCKS, cellKey, dimensionOf } from "./place.js";

// Journeys on the hippocampus's map: before one starts the route is played forward, locomotion
// is given the known spots to pass and the cells to go round, and the planner one line on what
// lies on the way. Every number is a first guess.

/** A journey's end counts as on the map when a known cell's spot is within this many blocks of it. */
const END_WITHIN = 12;
/** Known spots are given only for a way of at least this many cells (nearer than that, the end is as good as in sight). */
const FAR_CELLS = 3;
/** Known spots are not given when the way by them is more than this many times the straight line: the pathfinder is left to find its own way. */
const DETOUR = 1.5;
/** Cells that led to harm are gone round out to this far from either end, at most this many. */
const AVOID = { within: 64, most: 8, radius: CELL_BLOCKS * 0.75 };

/** Looking over new ground: how far off the spots to pick from lie, in how many directions, and how near to somewhere it has stood ground counts as already looked over. */
const LOOK = { walks: [24, 40], ways: 8, seenWithin: 20 };

export interface MapRoutesOptions {
  map: MapStore;
  /** The dimension the bot is in. */
  dimension(): string;
  /** 0: no spots are given to locomotion. */
  waypoints: number;
  /** 0: nothing is gone round and the planner is told nothing. */
  replay: number;
  /** What happened at a spot, in a few words, for the planner's line. Default: nothing said. */
  whatHappened?(spot: Spot): string | null;
  size?: number;
}

export interface MapRoutes {
  /** For locomotion, as a journey starts. */
  hint(from: Spot, to: Spot): RouteHint | null;
  /** For the planner: one line on what lies on the known way from here to there, or null. */
  wayTo(from: Spot, to: Spot): string | null;
  /** Hippocampal patch-foraging lookup: returns remembered hunting/foraging grounds ranked by payoff over distance. */
  huntingGrounds(from: Spot, kinds: readonly string[], now?: number): { x: number; y: number; z: number; kinds: string[]; score: number }[];
  /**
   * Where to go and look from here: for a kind of thing, the best place it is remembered at;
   * failing that (or with no kind), the spot a walk off that lies furthest from everywhere the
   * bot has been, and not toward where harm came. Looking is kept on a leash: only spots within
   * `reach` blocks of `home` count (no home: no leash). Null: there is nowhere new left within
   * reach, which is an answer in itself (it is not here; think again).
   */
  whereToLook(from: Spot, kind?: string, leash?: { home: Spot; reach: number } | null, now?: number): { x: number; y: number; z: number; remembered: boolean } | null;
  /** How often the map was used, for the trace. */
  counts(): { journeys: number; bySpots: number; wentRound: number };
}

export function createMapRoutes(options: MapRoutesOptions): MapRoutes {
  const { map, dimension, waypoints, replay, whatHappened, size = CELL_BLOCKS } = options;
  const counts = { journeys: 0, bySpots: 0, wentRound: 0 };
  const here = (key: string) => dimensionOf(key) === dimension();
  const centre = (key: string) => {
    const [x, y, z] = key.slice(key.lastIndexOf(":") + 1).split(",").map(Number) as [number, number, number];
    return { x: (x + 0.5) * size, y: (y + 0.5) * size, z: (z + 0.5) * size };
  };
  const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  function known(from: Spot, to: Spot): string[] | null {
    const start = cellKey(dimension(), from, size);
    const end = nearestCell(map, to, END_WITHIN, here);
    return end ? routeThrough(map, start, end, replay > 0 ? 1 : 0) : null;
  }
  return {
    hint(from, to) {
      counts.journeys++;
      const route = known(from, to);
      const spots = waypoints > 0 && route && route.length >= FAR_CELLS ? route.slice(1, -1).map((key) => map.cell(key)!.spot) : [];
      // A known way that is a long way round (the bot once walked the other three sides of a field) is no help.
      const byThem = [from, ...spots, to].reduce((sum, spot, i, all) => (i ? sum + far(all[i - 1]!, spot) : 0), 0);
      const via = byThem <= DETOUR * far(from, to) ? spots.map((s) => new Vec3(s.x, s.y, s.z)) : [];
      const endCell = cellKey(dimension(), to, size);
      const avoid =
        replay > 0
          ? map.cells().filter((c) => here(c.key) && (c.led?.harm ?? 0) >= FEARED_CELL && c.key !== endCell && !route?.includes(c.key) && Math.min(far(c.spot, from), far(c.spot, to)) <= AVOID.within)
              .map((c) => ({ c, centre: centre(c.key) }))
              // Not one whose circle would shut in either end of the journey, or a spot it is to pass.
              .filter(({ centre }) => [from, to, ...via].every((spot) => far(centre, spot) > AVOID.radius))
              .sort((a, b) => b.c.led!.harm - a.c.led!.harm).slice(0, AVOID.most).map(({ c, centre }) => ({ name: `map:${c.key}`, centre, radius: AVOID.radius }))
          : [];
      if (via.length) counts.bySpots++;
      if (avoid.length) counts.wentRound++;
      return via.length || avoid.length ? { via, avoid } : null;
    },
    wayTo(from, to) {
      if (replay <= 0) return null;
      const route = known(from, to);
      const worst = route && previewRoute(map, route).feared[0];
      if (!worst) return null;
      const what = whatHappened?.(worst.spot);
      return `the way passes ${what ? `where this happened: ${what}` : "a place that led to harm"}`;
    },
    huntingGrounds(from, kinds, now = Date.now()) {
      const startKey = cellKey(dimension(), from, size);
      return bestPatchesForKinds(map, from, kinds, now, {
        sameSpace: here,
        fromCellKey: map.cell(startKey) ? startKey : nearestCell(map, from, END_WITHIN, here),
      }).map((p) => ({
        x: Math.round(p.spot.x),
        y: Math.round(p.spot.y),
        z: Math.round(p.spot.z),
        kinds: Object.keys(p.kinds),
        score: p.score,
      }));
    },
    whereToLook(from, kind, leash = null, now = Date.now()) {
      const flat = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
      const inReach = (spot: Spot) => !leash || flat(spot, leash.home) <= leash.reach;
      const startKey = cellKey(dimension(), from, size);
      const patch = kind ? bestPatchesForKinds(map, from, [kind], now, { sameSpace: here, fromCellKey: map.cell(startKey) ? startKey : nearestCell(map, from, END_WITHIN, here) }).find((p) => inReach(p.spot)) : undefined;
      if (patch) return { x: Math.round(patch.spot.x), y: Math.round(patch.spot.y), z: Math.round(patch.spot.z), remembered: true };
      const been = map.cells().filter((c) => here(c.key));
      // Each spot a walk off is worth how far it lies from the nearest place been (a feared place pushes away twice as hard).
      const ends = LOOK.walks.flatMap((far) => Array.from({ length: LOOK.ways }, (_, i) => ((angle) => ({ x: from.x + Math.cos(angle) * far, y: from.y, z: from.z + Math.sin(angle) * far }))((i / LOOK.ways) * 2 * Math.PI)));
      const newness = (end: Spot) => been.reduce((least, c) => Math.min(least, flat(c.spot, end) / ((c.led?.harm ?? 0) >= FEARED_CELL ? 2 : 1)), Infinity);
      // (Ground within sight of somewhere it has stood is not new: it was looked over from there.)
      const best = ends.filter(inReach).map((end) => ({ end, worth: newness(end) })).filter((e) => e.worth >= LOOK.seenWithin).sort((a, b) => b.worth - a.worth)[0]?.end;
      return best ? { x: Math.round(best.x), y: Math.round(best.y), z: Math.round(best.z), remembered: false } : null;
    },
    counts: () => ({ ...counts }),
  };
}
