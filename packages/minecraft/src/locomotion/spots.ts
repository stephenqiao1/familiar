import { Vec3 } from "vec3";

/** Failing as stuck this many times, within this long and this close together, marks the spot. */
const STRIKES = 3;
const WITHIN_MS = 60_000;
const SAME_SPOT = 2;
/** A marked spot is avoided for this long, out to this many blocks. */
const AVOID_MS = 300_000;
const AVOID_RADIUS = 1.5;
/** An area that has moved this far needs the route planned again. */
const AREA_MOVED = 2;

/** Remembers places to keep away from for a while (where the bot keeps getting stuck, or was hurt), so routes can go round. */
export interface StuckSpots {
  /** Marks a spot to avoid at once (somewhere that hurt). */
  mark(pos: { x: number; y: number; z: number }, now: number): void;
  /** Notes a failure as stuck; returns true if this marks the spot to avoid. */
  failedAt(pos: Vec3, now: number): boolean;
  /**
   * Marks a round area to keep clear of for a short while (around something that moves), under a
   * name: marking the same name again moves and renews it. Returns true if the area is new or
   * has moved enough that a route planned before would no longer go round it.
   */
  area(name: string, centre: { x: number; y: number; z: number }, radius: number, ms: number, now: number): boolean;
  /**
   * Whether a position is on a spot being avoided. `ends`: where the body is and where the journey
   * is going. An area that holds either is not avoided: there is no going round the place one is
   * in or bound for (the choice to go there was made above), and counting it only hides the way.
   * "through": no area is avoided at all (no way round was found: going round is a wish, not a wall).
   */
  avoid(pos: { x: number; y: number; z: number }, now: number, ends?: readonly ({ x: number; y: number; z: number } | null)[] | "through"): boolean;
  /** Whether any area is being kept clear of right now. */
  hasAreas(now: number): boolean;
  /** What is being avoided right now, in a few words (for the log). */
  describe(now: number): string;
  /** Forgets every mark and failure. */
  clear(): void;
}

export function createStuckSpots(): StuckSpots {
  let failures: { pos: Vec3; at: number }[] = [];
  let marked: { pos: Vec3; until: number }[] = [];
  const areas = new Map<string, { centre: Vec3; radius: number; until: number }>();
  const near = (a: { x: number; y: number; z: number }, b: Vec3, d: number) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) <= d;
  return {
    mark(pos, now) {
      marked.push({ pos: new Vec3(Math.floor(pos.x), Math.floor(pos.y), Math.floor(pos.z)), until: now + AVOID_MS });
    },
    failedAt(pos, now) {
      failures = [...failures.filter((f) => now - f.at <= WITHIN_MS), { pos: pos.clone(), at: now }];
      if (failures.filter((f) => near(f.pos, pos, SAME_SPOT)).length < STRIKES) return false;
      failures = failures.filter((f) => !near(f.pos, pos, SAME_SPOT));
      marked.push({ pos: pos.floored(), until: now + AVOID_MS });
      return true;
    },
    area(name, centre, radius, ms, now) {
      const was = areas.get(name);
      const at = new Vec3(centre.x, centre.y, centre.z);
      areas.set(name, { centre: at, radius, until: now + ms });
      return !was || was.until <= now || was.centre.distanceTo(at) >= AREA_MOVED;
    },
    avoid(pos, now, ends = []) {
      marked = marked.filter((m) => m.until > now);
      for (const [name, a] of areas) if (a.until <= now) areas.delete(name);
      if (marked.some((m) => near(pos, m.pos, AVOID_RADIUS))) return true;
      if (ends === "through") return false;
      for (const a of areas.values()) if (near(pos, a.centre, a.radius) && !ends.some((end) => end !== null && near(end, a.centre, a.radius))) return true;
      return false;
    },
    hasAreas: (now) => [...areas.values()].some((a) => a.until > now),
    describe(now) {
      const live = [...areas].filter(([, a]) => a.until > now).map(([name, a]) => `${name} (${a.radius} round ${a.centre.floored()})`);
      return `${marked.filter((m) => m.until > now).length} spots${live.length ? `, areas: ${live.join(", ")}` : ", no areas"}`;
    },
    clear() {
      failures = [];
      marked = [];
      areas.clear();
    },
  };
}
