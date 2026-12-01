export const EXPLORE_SIGNAL = "explore";
/** An ongoing goal is given at least this long before unchosen alternatives pull for a switch. */
export const EXPLORE_AFTER_MS = 12_000;
/** Minimum advantage an unchosen alternative must hold over the ongoing course before `explore` rises. */
export const ADVANTAGE_MARGIN = 0.2;
/** Advantage above the margin that brings `explore` to 1. */
export const ADVANTAGE_SPAN = 0.45;
/** Smoothing time constant for `explore` (ms). */
export const EXPLORE_TAU_MS = 5_000;
/** `explore` at or above this warrants waking the planner to reconsider the course. */
export const EXPLORE_WAKE = 0.65;

export interface OngoingCourse {
  /** Name of the standing goal or running activity, or null when idle with no goal. */
  label: string | null;
  /** Estimated worth of staying on the current course, 0 to 1. */
  value: number;
  /** When this course started (or last advanced a step), in ms. */
  since: number;
  /** True when the standing goal is protected (e.g. emergency retreat): never explore away from it. */
  protected?: boolean;
}

export interface AlternativeOption {
  /** Short description (e.g. `take_items at chest` or `resumable goal "mine iron"`). */
  label: string;
  /** Estimated worth of switching to this alternative right now, 0 to 1. */
  value: number;
}

export interface AlternativeKeeper {
  tick(ongoing: OngoingCourse, alternatives: readonly AlternativeOption[], now: number, strength?: number): {
    explore: number;
    best: AlternativeOption | null;
    ongoing: number;
    note: string | null;
  };
}

/**
 * Counterfactual alternative tracker (Boorman, Behrens, Woolrich & Rushworth 2009; Daw et al. 2006):
 * Weighs the best unchosen alternative course of action against the ongoing course.
 */
export function createAlternative(): AlternativeKeeper {
  let smoothed = 0;
  let lastAt: number | null = null;

  return {
    tick(ongoing, alternatives, now, strength = 1) {
      const dt = lastAt === null ? 500 : Math.max(0, now - lastAt);
      lastAt = now;

      if (!(strength > 0) || ongoing.protected) {
        smoothed = 0;
        return { explore: 0, best: null, ongoing: ongoing.value, note: null };
      }

      const best = [...alternatives].sort((a, b) => b.value - a.value)[0] ?? null;
      const settled = ongoing.label === null || now - ongoing.since >= EXPLORE_AFTER_MS;
      const rawAdvantage = best && settled ? best.value - ongoing.value - ADVANTAGE_MARGIN : 0;
      const target = rawAdvantage > 0 ? Math.min(1, rawAdvantage / ADVANTAGE_SPAN) : 0;

      const alpha = dt <= 0 ? 1 : 1 - Math.exp(-dt / EXPLORE_TAU_MS);
      smoothed = smoothed + alpha * (target - smoothed);
      if (smoothed < 0.005) smoothed = 0;

      const explore = Math.min(1, Math.max(0, strength * smoothed));
      const note =
        best && explore >= EXPLORE_WAKE
          ? `A stronger alternative is at hand (${best.label}, worth ${best.value.toFixed(2)} vs ${ongoing.value.toFixed(2)} for ${ongoing.label ? `"${ongoing.label}"` : "doing nothing"}). Consider switching or detouring.`
          : null;
      return { explore, best, ongoing: ongoing.value, note };
    },
  };
}
