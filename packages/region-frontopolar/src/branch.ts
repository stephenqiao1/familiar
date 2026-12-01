import type { Goal, Workspace } from "@familiar/contracts";

/** Base fair time a non-protected detour may run without finishing a step while a main goal waits underneath. */
export const DETOUR_BUDGET_MS = 90_000;
/** Past its fair budget, `overrun` ramps from 0 to 1 over this window. */
export const OVERRUN_RAMP_MS = 60_000;
/** `overrun` at or above this is worth waking the planner to wrap up or drop the detour. */
export const OVERRUN_WAKE = 0.6;

export interface BranchReading {
  overrun: number;
  satisfiedAside: string[];
  reason: string | null;
}

/**
 * Cognitive branching timekeeper (Koechlin et al. 1999; Shallice & Burgess 1991):
 *   1. Spots set-aside goals whose own `doneWhen` has already come true while paused;
 *   2. Prevents task capture when a non-protected detour dwells past its fair time budget
 *      without finishing a step while a main goal waits underneath.
 */
export function readBranches(
  goals: readonly Goal[],
  done: (goal: Goal, ws: Workspace) => boolean | null,
  ws: Workspace,
  now: number,
  strength = 1,
): BranchReading {
  if (!(strength > 0) || goals.length <= 1) {
    return { overrun: 0, satisfiedAside: [], reason: null };
  }
  const [standing, ...paused] = goals;
  const satisfiedAside = paused
    .filter((g) => !g.protected && (done(g, ws) === true || (g.steps.length > 0 && g.stepsDone >= g.steps.length)))
    .map((g) => g.text);

  const waiting = paused.find((g) => !satisfiedAside.includes(g.text));
  if (!standing || standing.protected || !waiting) {
    return { overrun: 0, satisfiedAside, reason: null };
  }

  const lastProgressAt = Math.max(standing.setAt, standing.stepDoneAt ?? standing.setAt);
  const sinceProgress = Math.max(0, now - lastProgressAt);
  const ratio = (0.5 + standing.priority) / Math.max(0.25, waiting.priority);
  const budgetMs = DETOUR_BUDGET_MS * ratio;
  if (sinceProgress <= budgetMs) {
    return { overrun: 0, satisfiedAside, reason: null };
  }

  const raw = Math.min(1, (sinceProgress - budgetMs) / OVERRUN_RAMP_MS);
  const overrun = Math.min(1, Math.max(0, strength * raw));
  const stepNote = waiting.steps.length > 0 ? ` (waiting at step ${Math.min(waiting.stepsDone + 1, waiting.steps.length)} of ${waiting.steps.length})` : "";
  const reason = `Detour "${standing.text}" has gone ${Math.round(sinceProgress / 1000)}s without finishing a step while main goal "${waiting.text}" waits underneath${stepNote}. Finish or drop the detour.`;
  return { overrun, satisfiedAside, reason };
}
