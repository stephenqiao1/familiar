import type { Candidate, Workspace } from "@familiar/contracts";
import { skillOf, type Term } from "../term.js";

export interface HeldBackOptions {
  /** How far a hold-back on a choice counts, 0 to 1 (0: not at all; 1: a choice held back in full is out of the running). */
  strength: number;
  /** Whether the term applies to this candidate at all: a decider's choice (instinct's, a habit's, a step of the goal). Never a reflex or the body's own upkeep. */
  chosen(candidate: Candidate): boolean;
  /** How strongly the goal holds this choice back right now, 0 to 1 (0: it does not). */
  holdOf(skill: string, candidate: Candidate, ws: Workspace): number;
  /** How hard a vital need presses, 0 to 1: the hold-back eases by as much, and at 1 is off. */
  pressing(ws: Workspace): number;
}

/**
 * No-go: a choice the goal holds back. The planner may name one ability (with the kind of thing
 * it is aimed at) as held back while its goal stands; a decider's choice of it is scaled by
 * 1 − setting × the hold-back's strength. It never touches a reflex or the body's upkeep, and it
 * eases as a vital need presses: a veto is for what the bot would otherwise prefer, not for what
 * it needs to stay alive.
 */
export function heldBack({ strength, chosen, holdOf, pressing }: HeldBackOptions): Term {
  return {
    name: "held-back",
    kind: "no-go",
    amount(candidate, ws) {
      const skill = skillOf(candidate);
      if (strength <= 0 || skill === null || !chosen(candidate)) return 1;
      const hold = Math.min(1, Math.max(0, holdOf(skill, candidate, ws)));
      return hold <= 0 ? 1 : 1 - Math.min(1, strength) * hold * (1 - Math.min(1, Math.max(0, pressing(ws))));
    },
  };
}
