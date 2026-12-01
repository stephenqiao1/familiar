import type { Goal, Workspace } from "@familiar/contracts";

// The goal channel: the contest for what the prefrontal cortex holds. A goal a region offers
// replaces the standing one only if it wins here. The rules, in order:
//   1. a protected goal stands until its own "done when" is true (or it has stood too long);
//   2. a finished goal gives way to anything;
//   3. a region may always revise its own goal;
//   4. otherwise the offered goal must match the standing one's priority.
// A goal that wins is then placed by one rule more (the goal stack, below):
//   5. set aside: a goal that asks to go above the standing one, or a protected goal from another
//      region (the forced retreat), sets the standing goal aside instead of replacing it. The
//      goal set aside comes back when the one above is finished or given up.

/** A protected goal is kept at most this long, whatever its "done when" says: nothing can lock the planner out for good. */
export const PROTECTED_MOST_MS = 10 * 60_000;

export interface GoalChannelOptions {
  /** 0: every goal offered replaces the last. Up to 1: how much of the standing goal's priority a rival must match. */
  strength: number;
  /** Whether a goal's own "done when" is true now; null if it has none that can be checked. */
  done(goal: Goal, ws: Workspace): boolean | null;
  /** The longest a protected goal is kept, in ms. Default: ten minutes. */
  protectedMostMs?: number;
}

/** Whether every step of a goal that has steps is finished. */
const stepsFinished = (goal: Goal) => goal.steps.length > 0 && goal.stepsDone >= goal.steps.length;
const nowOf = (ws: Workspace) => (ws.state && ws.state.timestamp > 0 ? ws.state.timestamp : Date.now());

/** The goal channel as the workspace asks it: why the standing goal is kept (in words), or null when the offered one replaces it. */
export function createGoalChannel(options: GoalChannelOptions): (offered: Goal, standing: Goal, ws: Workspace) => string | null {
  const { strength, protectedMostMs = PROTECTED_MOST_MS } = options;
  return (offered, standing, ws) => {
    if (!(strength > 0)) return null;
    const done = options.done(standing, ws);
    // A goal nobody can tell is finished cannot be protected: it would never give way.
    if (standing.protected && done === false && nowOf(ws) - standing.setAt < protectedMostMs) return `the goal "${standing.text}" is protected until: ${standing.doneWhen}`;
    if (done || stepsFinished(standing) || offered.setBy === standing.setBy) return null;
    const needed = standing.priority - (1 - strength);
    return offered.priority >= needed ? null : `its priority (${offered.priority}) is below the standing goal's (${standing.priority})`;
  };
}

/** At full strength the standing goal and those set aside under it are at most this many. */
export const STACK_DEPTH = 3;
/** At full strength a goal set aside is kept at most this long: after that it is dropped, so nothing waits for good. */
export const ASIDE_MOST_MS = 10 * 60_000;

/** Where a goal that won the channel goes. */
export type Placing =
  /** It replaces the standing goal (and with goals set aside, they are dropped: it is a different main goal). */
  | "replace"
  /** The standing goal is set aside under it. */
  | "aside"
  /** It replaces the standing goal, and the goals set aside stay (its region is revising its own detour, or there is no room for one goal more). */
  | "revise"
  /** It is the goal set aside, said again: the standing goal is given up and that one comes back as it was. */
  | "resume";

export interface GoalStackOptions {
  /** 0: no goal is ever set aside (every goal that wins replaces the last). Up to 1: how deep the stack may be (1 + 2 x strength goals) and how long a goal set aside is kept (strength x ten minutes). */
  strength: number;
  /** Whether a goal's own "done when" is true now; null if it has none that can be checked. */
  done(goal: Goal, ws: Workspace): boolean | null;
  /** The longest a protected goal stands, in ms (as the goal channel has it). Default: ten minutes. */
  protectedMostMs?: number;
}

export interface GoalStack {
  /** The most goals at once: the standing one and those set aside. */
  depth: number;
  /** A goal set aside is dropped after this long, in ms of the bot's clock. */
  asideMostMs: number;
  /** Rule 5: where a goal that won the channel goes. `under`: the goals already set aside, the latest first. */
  place(offered: Goal & { under?: boolean }, standing: Goal, under: readonly Goal[]): Placing;
  /** Whether the standing goal is over, so that the one set aside under it comes back: its "done when" is true, its steps are all finished, or it is protected and has stood too long. */
  finished(goal: Goal, ws: Workspace): boolean;
}

/** The goal stack as the workspace asks it. */
export function createGoalStack(options: GoalStackOptions): GoalStack {
  const strength = Math.max(0, Math.min(1, options.strength));
  const depth = 1 + Math.round((STACK_DEPTH - 1) * strength);
  return {
    depth,
    asideMostMs: strength * ASIDE_MOST_MS,
    place(offered, standing, under) {
      if (depth <= 1) return "replace";
      // The goal set aside, said again by its own region with no wish to go above: back to it.
      if (!offered.under && under[0] && offered.text === under[0].text && offered.setBy === under[0].setBy) return "resume";
      const above = offered.under === true || (offered.protected && offered.setBy !== standing.setBy);
      // A region revising its own goal that stands over another region's keeps what is under: only the owner of the main goal can name a different one.
      if (!above) return under[0] && offered.setBy === standing.setBy && under[0].setBy !== offered.setBy ? "revise" : "replace";
      // The standing goal said again is the same goal, never a detour from itself; a region revising its own detour keeps what is under it.
      if (offered.setBy === standing.setBy && (under.length > 0 || offered.text === standing.text)) return "revise";
      return under.length + 2 <= depth ? "aside" : "revise";
    },
    finished: (goal, ws) => options.done(goal, ws) === true || stepsFinished(goal) || (goal.protected && nowOf(ws) - goal.setAt >= (options.protectedMostMs ?? PROTECTED_MOST_MS)),
  };
}
