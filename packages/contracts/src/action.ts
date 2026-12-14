/** Run a skill, or keep doing the current one. */
export type Action = { skill: string; target?: string } | { keepGoing: true };

/**
 * Whether a run is the doing of an action: the same skill, aimed where the action says. An action
 * is a skill and its target together, so a run of the same skill at another target is another
 * action. An action that names no target leaves the aim to the skill: any run of the skill is it.
 * Everything that asks "is this what the body is doing?" asks it here.
 */
export function isDoing(running: { skill: string; target?: string | undefined } | null | undefined, action: Action): boolean {
  if (!running || !("skill" in action)) return false;
  return running.skill === action.skill && (action.target === undefined || action.target === running.target);
}
