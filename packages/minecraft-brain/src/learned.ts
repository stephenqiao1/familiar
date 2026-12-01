import type { State } from "@familiar/contracts";
import { aimAt, type Aim } from "@familiar/neuromodulators";
import { thingsInView } from "./cues.js";
import { minecraftDataOf } from "./read-state.js";

// The game side of "what the bot has learned" for the planner: what a step's target means to the
// scorebook, and the names of what is around (to pick out what the amygdala has learned of them).

/**
 * What a skill aimed at this target is aimed at, as the scorebook files it: a thing in the state
 * (a block as itself, a creature as its kind), "nearest:<kind>" as that kind, else a thing the
 * bot remembers. Undefined: nothing the scorebook could have learned about.
 */
export function aimOfTarget(target: string, state: State, known: () => Required<Aim>[]): Aim | undefined {
  const seen = thingsInView(state).find((t) => t.id === target);
  if (seen) return aimAt(seen);
  if (target.startsWith("nearest:")) return { kind: target.slice("nearest:".length) };
  return known().find((t) => t.id === target);
}

/** The names of what is around and carried: every kind of thing in the state, and each item in the inventory. */
export function namesAround(state: State): string[] {
  const data = minecraftDataOf(state);
  return [...new Set([...thingsInView(state).map((t) => t.kind), ...Object.keys(data?.self.inventory ?? {})])];
}

/**
 * The kind of thing a step's target is, for the record of steps: a thing in the state or one the
 * bot remembers as its kind, "nearest:<kind>" as that kind, any other name-free target as itself
 * (a named place). Null: a bare spot, or a thing nothing is known of. Undefined: no target.
 */
export function kindOfTarget(target: string | undefined, state: State, known: () => Required<Aim>[]): string | null | undefined {
  if (target === undefined) return undefined;
  const kind = aimOfTarget(target, state, known)?.kind;
  return kind ?? (/^(pos|entity|player):/.test(target) ? null : target);
}
