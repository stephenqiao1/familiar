import { isDoing, type Workspace } from "@familiar/contracts";
import { skillOf, type Term } from "../term.js";

/** Go: the running action (the skill at the target it is running at) is raised while it is getting somewhere, so a challenger must be clearly better. The same skill aimed elsewhere is a challenger. */
export function stay(options: { bonusOf(skill: string, ws: Workspace): number }): Term {
  return {
    name: "stay",
    kind: "go",
    amount: (candidate, ws) => {
      const skill = skillOf(candidate);
      return skill === null || (ws.current !== null && !isDoing(ws.current, candidate.action)) ? 0 : options.bonusOf(skill, ws);
    },
  };
}
