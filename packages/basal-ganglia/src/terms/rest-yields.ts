import type { Candidate, Workspace } from "@familiar/contracts";
import { sameAction, type Term } from "../term.js";

export interface RestYieldsOptions {
  /** How far, 0 to 1 (0: not at all; 1: a decider's rest is out of the vote while an active alternative is offered). */
  strength: number;
  /** Whether a candidate is a step of the goal being carried out (the motor area's proposal). */
  step(candidate: Candidate): boolean;
  /** Whether a candidate is a decider choosing to do nothing with the body (idling). */
  rests(candidate: Candidate, ws: Workspace): boolean;
  /** Optional: non-rest candidates beyond `step` that rest should also yield to (e.g. active motor skills when needs press, or subcortical exploration). */
  yieldTo?(other: Candidate, ws: Workspace): boolean;
}

/**
 * Doing nothing yields to a step in hand (and, when configured, to active alternatives while needs
 * press or subcortical drives propose action). While such an alternative is in the vote, a
 * decider's choice to rest is scaled by (1 − strength): idling is the null baseline, not a rival
 * motor program. Anything else a decider chooses (to eat, to run, to go home) competes normally.
 */
export function restYields({ strength, step, rests, yieldTo }: RestYieldsOptions): Term {
  return {
    name: "rest-yields",
    kind: "no-go",
    byVote: true,
    amount(candidate, ws, vote) {
      if (strength <= 0 || step(candidate) || !rests(candidate, ws)) return 1;
      const hasAlternative = vote.some(
        (other) => !sameAction(other, candidate) && (step(other) || (!rests(other, ws) && (yieldTo?.(other, ws) ?? false))),
      );
      return hasAlternative ? 1 - Math.min(1, strength) : 1;
    },
  };
}
