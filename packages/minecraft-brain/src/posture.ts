import type { State } from "@familiar/contracts";
import { DEFAULT_POSTURE, postureProblem, type PostureNotes, type PostureSettings } from "@familiar/minecraft";
import { minecraftDataOf } from "./read-state.js";

export { DEFAULT_POSTURE, postureProblem, type PostureSettings };

// The brain's reading of posture from the state: how unsteady the body is, the tick's trace, and
// whether the body was displaced without travelling there.

/**
 * How unsteady the body is right now, 0 to 1 (1 − balance, scaled by the bot's strength).
 *
 * HOOK(focus-unsteady): only locomotion's caution reads the `unsteady` signal so far. The focus
 * dial could read it too (a body on a ledge has reason to pay attention); that is not wired.
 */
export function unsteadyOf(state: State, strength: number): number {
  const self = minecraftDataOf(state)?.self;
  return self ? Math.min(1, Math.max(0, (1 - self.balance) * strength)) : 0;
}

/** What the tick's trace says of posture: what holds the bot up, its balance, a fall under way, and what the posture system did. */
export function postureTrace(state: State, notes: PostureNotes): Record<string, unknown> | null {
  const self = minecraftDataOf(state)?.self;
  if (!self) return null;
  return { support: self.support, balance: self.balance, ...(self.landing ? { landing: self.landing } : {}), ...(self.displaced ? { displaced: true } : {}), ...notes };
}

/** The bot's position has just jumped without it travelling there. */
export function wasDisplaced(state: State): boolean {
  return minecraftDataOf(state)?.self.displaced ?? false;
}
