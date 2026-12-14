import { isDoing, type Candidate, type Workspace } from "@familiar/contracts";
import { skillOf, type Term } from "../term.js";

export interface StandingChoiceOptions {
  /** Whether a settled candidate may be recalled across silent ticks (default: always). Exclude non-motor rest so idling does not lock out active drives. */
  keep?(candidate: Candidate, ws: Workspace): boolean;
}

/**
 * Keeps the running skill in the vote. A deciding layer is not asked every tick; while the one
 * that chose the running skill says nothing, its choice stands as it was made, so the skill is
 * not dropped for whatever else happens to speak. Once that layer speaks again, what it says counts.
 */
export function standingChoice(options: StandingChoiceOptions = {}): Term {
  let standing: Candidate | null = null;
  return {
    name: "standing-choice",
    kind: "go",
    amount: () => 0,
    recall(candidates, ws) {
      const kept = standing;
      if (kept !== null && options.keep && !options.keep(kept, ws)) return [];
      const silent = kept !== null && isDoing(ws.current, kept.action) && !candidates.some((c) => c.region === kept.region);
      return silent && kept ? [kept] : [];
    },
    settled(winner) {
      if (!winner || winner.layer < 1 || skillOf(winner) === null) return;
      standing = winner === standing ? winner : { ...winner, reason: `${winner.reason} (still under way)` };
    },
  };
}
