import type { Candidate, Workspace } from "@familiar/contracts";
import { sameAction, type Term } from "../term.js";

/** How much of a rival's score a full-urgency request of the body would take off. */
export const BODY_FIRST = 0.25;

export interface BodyFirstOptions {
  /** How strongly, 0 to 1 (0: not at all). */
  strength: number;
  /** Whether a candidate is a request of the body itself (a reflex, an urge). Default: any from layer 0. */
  body?(candidate: Candidate): boolean;
  /** Whether two candidates would use the same part of the body. Default: always. */
  clash?(a: Candidate, b: Candidate, ws: Workspace): boolean;
}

/** While one of `holders` is in the vote with urgency u, each of `yielders` that is a different action and would use the same body parts is scaled by (1 − most × strength × u). */
function yielding(name: string, most: number, strength: number, holders: (c: Candidate) => boolean, yielders: (c: Candidate) => boolean, clash: (a: Candidate, b: Candidate, ws: Workspace) => boolean): Term {
  return {
    name,
    kind: "no-go",
    layers: { from: 1 },
    byVote: true,
    amount(candidate, ws, vote) {
      if (strength <= 0 || !yielders(candidate)) return 1;
      const u = Math.max(0, ...vote.filter((other) => holders(other) && !sameAction(other, candidate) && clash(other, candidate, ws)).map((other) => other.urgency));
      return 1 - most * strength * u;
    },
  };
}

/**
 * The body's requests hold back the deciders' rivals. While a request of the body is in the vote
 * with urgency u, every option of a deciding layer that would use the same body parts and is a
 * different action is scaled by (1 − 0.25 × u): the stronger the reflex, the more clearly a
 * decider must want something else to override it.
 */
export function bodyFirst({ strength, body = (c) => c.layer === 0, clash = () => true }: BodyFirstOptions): Term {
  return yielding("body-first", BODY_FIRST, strength, body, () => true, clash);
}

/** How much of the score of the area below a full-urgency action in hand takes off. */
export const IN_HAND = 0.5;

export interface InHandOptions {
  /** How strongly, 0 to 1 (0: not at all). */
  strength: number;
  /** Whether a candidate is the action the area above has in hand (the goal's step, or what is done toward it). */
  above(candidate: Candidate): boolean;
  /** Whether a candidate comes from the area below it. */
  below(candidate: Candidate): boolean;
  clash?(a: Candidate, b: Candidate, ws: Workspace): boolean;
}

/**
 * What the area above has in hand holds back the area below. While the action in hand is in the
 * vote with urgency u, a different action from the area below that would use the same body parts
 * is scaled by (1 − 0.5 × u): the more the goal is worth, the less a passing choice cuts it
 * short. The body's own requests (layer 0) are not held back: a need that presses still wins.
 */
export function inHand({ strength, above, below, clash = () => true }: InHandOptions): Term {
  return yielding("in-hand", IN_HAND, strength, above, below, clash);
}
