import type { Goal } from "@familiar/contracts";

// Commitment: a plan is given time to act before the planner is asked again, and the time grows
// with how little asking has achieved. The one measure is whether a step got finished under the
// plan that stands: an answer that was asked about again before a single step was finished was
// fruitless, and each fruitless answer in a row doubles the rest before the next. A finished step
// ends the run. Nothing here knows why the planner is wanted (a stuck step, a surprise, a poll, a
// call that failed): the rule sits at the one doorway every plan goes through, so a loop of plans
// that get nothing done slows itself whatever started it.

/** The rest after a fruitless answer: this long after the first, doubling for each one more in a row, up to the most. */
export const REST_MS = { first: 5_000, most: 80_000 };
/** A step under way for less than this when it finished was true already: nothing was done to finish it. */
export const STEP_TOOK_MS = 1_000;

/** How long the planner rests after its `fruitless`-th answer in a row that got no step finished (0: none). */
export const restFor = (fruitless: number): number => (fruitless <= 0 ? 0 : Math.min(REST_MS.most, REST_MS.first * 2 ** (fruitless - 1)));

export interface Commitment {
  /** Looks at the goal as it stands (every tick, or as often as may be): a step finished since the last look is noted. */
  watch(goal: Goal | null, now: number): void;
  /** How long the planner must still rest, in ms (0: it may be asked). */
  restLeft(now: number): number;
  /** The planner is being asked: the answer that stands is judged, fruitless or not. */
  asked(): void;
  /** Its answer is in (or the call failed). `advanced`: the planner itself counted a step finished, which is progress the code could not see. */
  landed(now: number, advanced?: boolean): void;
  /** For the trace: answers in a row that got nothing done, counting the one that stands if it has not yet. */
  fruitless(): number;
}

/** `strength` scales the rest (0: no rest at all, the planner is asked whenever it is wanted). */
export function createCommitment(strength = 1): Commitment {
  /** Fruitless answers in a row before the one that stands. */
  let streak = 0;
  /** When the answer that stands came in; null before the first. */
  let landedAt: number | null = null;
  /** A step was finished under the answer that stands. */
  let progressed = false;
  /** The goal's step under way when last looked at, and since when. */
  let seen: { setAt: number; stepsDone: number; since: number } | null = null;
  const run = () => (landedAt === null || progressed ? 0 : streak + 1);
  return {
    watch(goal, now) {
      if (!goal) {
        seen = null;
        return;
      }
      if (!seen || seen.setAt !== goal.setAt) {
        seen = { setAt: goal.setAt, stepsDone: goal.stepsDone, since: now };
        return;
      }
      if (goal.stepsDone === seen.stepsDone) return;
      // A step that was true the moment it began was not finished by doing anything.
      if (goal.stepsDone > seen.stepsDone && now - seen.since >= STEP_TOOK_MS) progressed = true;
      seen = { setAt: goal.setAt, stepsDone: goal.stepsDone, since: now };
    },
    restLeft: (now) => (landedAt === null ? 0 : Math.max(0, landedAt + strength * restFor(run()) - now)),
    asked() {
      streak = run();
    },
    landed(now, advanced = false) {
      // A step finished while the planner thought, or one it counted finished itself: the answer before was not fruitless after all.
      if (advanced || progressed) streak = 0;
      landedAt = now;
      progressed = false;
    },
    fruitless: run,
  };
}
