import type { Workspace } from "@familiar/contracts";
import { skillOf, type Term } from "../term.js";

/**
 * Gate, all layers (including layer-0 hard reflexes): removes any proposal whose skill cannot
 * physically start right now (`canRun === false`) before voting or early settlement.
 * An action matching the skill & target already actively running (`ws.current`) is kept eligible
 * so mid-run state transitions (e.g. `sleep` once lying in bed) never self-evict a running skill.
 */
export function runnable(options: {
  canRun(skill: string, target: string | undefined, ws: Workspace): boolean;
}): Term {
  return {
    name: "runnable",
    kind: "gate",
    amount: (candidate, ws) => {
      const skill = skillOf(candidate);
      if (skill === null) return 1;
      const target = "target" in candidate.action ? candidate.action.target : undefined;
      if (ws.current && ws.current.skill === skill && ws.current.target === target) return 1;
      return options.canRun(skill, target, ws) ? 1 : 0;
    },
  };
}
