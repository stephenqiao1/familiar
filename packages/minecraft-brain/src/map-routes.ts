import { bestPatchesForKinds, nearestCell, previewRoute, routeThrough, FEARED_CELL, type MapStore, type Spot } from "@familiar/memory";
import { Vec3 } from "vec3";
import { matchesBlockFamily, USEFUL_BLOCK_RADIUS, type RouteHint } from "@familiar/minecraft";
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
  /** Bounded local observations, only needed when committing to a leg. */
  survey?(end: Spot, kind?: string): { cost: number; yieldFactor: number };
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
   * Rank remembered sources and new ground by expected yield per travel effort.
   * A preview checks availability without sampling terrain. Only spots within
   * `reach` blocks of `home` count (no home: no leash). Null: there is nowhere new left within
   * reach, which is an answer in itself (it is not here; think again).
   */
  whereToLook(from: Spot, kind?: string, leash?: { home: Spot; reach: number } | null, now?: number, preview?: boolean): { x: number; y: number; z: number; remembered: boolean } | null;
  /** A failed search leg should not immediately send the bot back to the same place. */
  missed(end: Spot, kind?: string, now?: number): void;
  /** Preserve a sighting that may fall between the regular perception snapshots. */
  discovered(from: Spot, kind: string, at: Spot, now?: number): void;
  /** Retire only the block just harvested, including sightings from nearby cells. */
  depleted(kind: string, at: Spot): void;
  /** How often the map was used, for the trace. */
  counts(): { journeys: number; bySpots: number; wentRound: number };
}

export function createMapRoutes(options: MapRoutesOptions): MapRoutes {
  const { map, dimension, waypoints, replay, whatHappened, size = CELL_BLOCKS } = options;
  const misses: { end: Spot; kind?: string; space: string; until: number }[] = [];
  let lastHarvest: { space: string; kind: string; at: Spot; until: number } | undefined;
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
    missed(end, kind, now = Date.now()) {
      misses.push({ end, ...(kind && { kind }), space: dimension(), until: now + 60_000 });
      if (misses.length > 8) misses.shift();
    },
    discovered(from, kind, at, now = Date.now()) {
      const cell = map.cell(cellKey(dimension(), from, size));
      if (cell) cell.seen[kind] = { count: Math.max(1, map.seenIn(cell.key, now)[kind] ?? 0), at: now, spot: { x: at.x, y: at.y, z: at.z } };
      for (let i = misses.length - 1; i >= 0; i--) {
        const m = misses[i]!;
        if (m.space === dimension() && m.kind && matchesBlockFamily(kind, m.kind) && far(at, m.end) <= 8) misses.splice(i, 1);
      }
    },
    depleted(kind, at) {
      lastHarvest = { space: dimension(), kind, at, until: Date.now() + 60_000 };
      // Bound the work by sight range even when the map spans a long lifetime.
      const radius = Math.ceil(USEFUL_BLOCK_RADIUS / size);
      const space = dimension();
      for (let x = -radius; x <= radius; x++) for (let y = -radius; y <= radius; y++) for (let z = -radius; z <= radius; z++) {
        const cell = map.cell(cellKey(space, { x: at.x + x * size, y: at.y + y * size, z: at.z + z * size }, size));
        const spot = cell?.seen[kind]?.spot;
        if (cell && spot && far(spot, at) === 0) delete cell.seen[kind];
      }
    },
    whereToLook(from, kind, leash = null, now = Date.now(), preview = false) {
      const flat = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
      const allowed = (spot: Spot) => (!leash || flat(spot, leash.home) <= leash.reach) &&
        !misses.some(m => m.until > now && m.kind === kind && m.space === dimension() && far(m.end, spot) <= 8);
      const startKey = cellKey(dimension(), from, size);
      const patches = kind ? bestPatchesForKinds(map, from, [kind], now, {
        sameSpace: here, match: name => matchesBlockFamily(name, kind),
        fromCellKey: map.cell(startKey) ? startKey : nearestCell(map, from, END_WITHIN, here),
      }) : [];
      const been = map.cells().filter(c => here(c.key));
      let best: { x: number; y: number; z: number; remembered: boolean } | null = null;
      let highest = 0;
      // Compare expected evidence per effort. Patch scores already include distance and remembered harm.
      const directions = new Map<number, { cost: number; yieldFactor: number }>();
      function consider(spot: Spot, remembered: boolean, value: number, direction?: number) {
        const end = { x: Math.round(spot.x), y: Math.round(spot.y), z: Math.round(spot.z), remembered };
        if (!allowed(end)) return;
        let terrain = direction === undefined ? undefined : directions.get(direction);
        if (!preview && !terrain && options.survey) {
          terrain = options.survey(spot, kind);
          if (direction !== undefined) directions.set(direction, terrain);
        }
        const score = value * (remembered ? 1 : terrain?.yieldFactor ?? 1) / (terrain?.cost ?? 1);
        if (score > highest) { best = end; highest = score; }
      }
      for (const patch of patches) consider(patch.spot, true, 3 * patch.score);
      // After a harvest, sample the edge of the productive area before heading
      // far afield. Include the return journey so each find needn't pull us farther from home.
      const patch = kind && lastHarvest?.space === dimension() && now < lastHarvest.until &&
        matchesBlockFamily(lastHarvest.kind, kind) && flat(from, lastHarvest.at) <= 2 * USEFUL_BLOCK_RADIUS
        ? lastHarvest.at : undefined;
      for (const walk of LOOK.walks) for (let i = 0; i < LOOK.ways; i++) {
        const angle = i * 2 * Math.PI / LOOK.ways;
        const end = { x: from.x + Math.cos(angle) * walk, y: from.y, z: from.z + Math.sin(angle) * walk };
        const novelty = been.reduce((n, c) => Math.min(n, flat(c.spot, end) / ((c.led?.harm ?? 0) >= FEARED_CELL ? 2 : 1)), walk);
        if (patch && leash) {
          if (novelty < USEFUL_BLOCK_RADIUS) continue;
          const effort = walk + flat(end, leash.home) + flat(end, patch);
          consider(end, false, USEFUL_BLOCK_RADIUS / effort, i);
        } else if (novelty >= LOOK.seenWithin) consider(end, false, novelty / (16 + walk), i);
      }
      return best;
    },
    counts: () => ({ ...counts }),
  };
}
