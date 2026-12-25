import type { NeedReading, RunningSkill, State } from "@familiar/contracts";
import { parseTarget } from "@familiar/minecraft";
import { minecraftDataOf } from "./read-state.js";

// Whether the bot got somewhere between two ticks, by what can be seen: a need eased, or ground
// was covered. This is what keeps a running skill protected (see persistence): one that is
// walking, eating or mending is; one standing still, or moving over the same few spots (running
// on the spot, bobbing in water, hopping in a hole), is not. Harvest also reports completed digs.

/** Ground covered in one tick counts from this much (standing and turning is not travel)... */
const SOME_GROUND = 0.2;
/** ...up to this much: further is a teleport or a respawn, not the bot's doing. */
const TOO_FAR = 8;
/** A need has eased if its level fell by at least this. */
const EASED = 0.01;

/** For a known block, walking in circles and easing unrelated needs don't extend the attempt. */
export function createPositionProgress() {
  let key = "";
  let closest = Infinity;
  let item: string | undefined;
  let most = 0;
  return (before: State, after: State, run: RunningSkill | null): boolean | null => {
    if (!run?.target || (run.skill !== "harvest" && run.skill !== "go_to")) return null;
    const target = parseTarget(run.target);
    if (target?.kind !== "pos") return null;
    const a = minecraftDataOf(before), b = minecraftDataOf(after);
    if (!a || !b || b.self.displaced || b.self.deaths !== a.self.deaths || b.self.dimension !== a.self.dimension) return false;
    const distance = ({ x, y, z }: typeof a.self.position) => Math.hypot(x - target.x, y - target.y, z - target.z);
    const attempt = [run.startedAt, run.skill, run.target].join("/");
    if (key !== attempt) {
      key = attempt;
      closest = distance(a.self.position);
      item = run.skill === "harvest" ? a.nearby.blocks.find((block) => block.id === run.target)?.type : undefined;
      most = item ? a.self.inventory[item] ?? 0 : 0;
    }
    const away = distance(b.self.position);
    const p = a.self.position, q = b.self.position;
    const moved = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
    const nearer = !b.self.locomotion.stuck && closest - away >= SOME_GROUND && moved <= TOO_FAR;
    const count = item ? b.self.inventory[item] ?? 0 : 0;
    const gained = count > most;
    if (nearer || moved > TOO_FAR || b.self.locomotion.stuck) closest = Math.min(closest, away);
    most = Math.max(most, count);
    return nearer || gained;
  };
}

/** Where the body has lately been: ground is covered only by getting somewhere it has not just been. */
export interface GroundTrail {
  /** Whether this spot is new ground (see TRAIL); the spot is remembered either way. */
  fresh(at: { x: number; y: number; z: number }, now: number): boolean;
  /** Forgets the trail. */
  reset(): void;
}

/**
 * A spot is new ground when it is at least `near` blocks from everywhere the body was between
 * `lagMs` and `keepMs` ago. (The last few seconds are where it is coming from, so they do not
 * count against it; and the trail is short, so that going back the way it came is soon ground
 * covered again, though long beside a bob or a pace.)
 */
export const TRAIL = { near: 2.5, lagMs: 3000, keepMs: 20_000 };

/** The trail of one body. Bobbing in water, pacing, or hopping in a hole goes over the same few spots: none of it is new ground. */
export function createGroundTrail(): GroundTrail {
  let trail: { x: number; y: number; z: number; at: number }[] = [];
  return {
    fresh(at, now) {
      trail = trail.filter((t) => now - t.at < TRAIL.keepMs);
      const isNew = !trail.some((t) => now - t.at >= TRAIL.lagMs && Math.hypot(t.x - at.x, t.y - at.y, t.z - at.z) < TRAIL.near);
      trail.push({ ...at, at: now });
      return isNew;
    },
    reset() {
      trail = [];
    },
  };
}

/**
 * `was` and `now` are the needs as read at each of the two ticks (the hypothalamus's reading, or needsNow).
 * With a `trail`, moving counts only where it reaches new ground; without one, any move between the two ticks does.
 */
export function madeProgress(before: State, after: State, was: readonly Pick<NeedReading, "name" | "level">[], now: readonly Pick<NeedReading, "name" | "level">[], trail?: GroundTrail): boolean {
  const [a, b] = [minecraftDataOf(before), minecraftDataOf(after)];
  if (!a || !b || b.self.deaths > a.self.deaths || b.self.displaced) return false;
  const [p, q] = [a.self.position, b.self.position];
  const moved = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
  // (The spot is put on the trail whether or not the move counts.)
  const newGround = trail ? trail.fresh(q, after.timestamp) : true;
  if (moved >= SOME_GROUND && moved <= TOO_FAR && newGround) return true;
  const levelBefore = new Map(was.map((n) => [n.name, n.level]));
  return now.some((n) => (levelBefore.get(n.name) ?? n.level) - n.level >= EASED);
}
