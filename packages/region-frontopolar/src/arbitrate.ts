export const DELIBERATE_SIGNAL = "deliberate";
/** At or above this `deliberate` level (scaled by `readers.habit`), striatum habits give way to deliberation. */
export const DELIBERATE_YIELDS_AT = 0.55;

const RESTING_RELIABILITY = 0.6;
const STEP_ALPHA = 0.28;
/** Over quiet stretches without new evidence, reliabilities drift back toward resting over 3 minutes. */
const DRIFT_TAU_MS = 180_000;

export interface ReliabilityEvidence {
  /** Outcome of a habit episode/check this tick: true = worked/agreed, false = disagreed/cut-short/bad-surprise. */
  habitOutcome?: boolean | null;
  /** Outcome of a deliberate step/expectation this tick: true = step finished, false = step stuck or expectation broke. */
  planOutcome?: boolean | null;
  /** Instantaneous unpredictability / surprise in the world, 0 to 1 (penalises rigid habits faster than planning). */
  surprise?: number;
}

export interface ArbitratorKeeper {
  tick(evidence: ReliabilityEvidence, now: number, strength?: number): {
    deliberate: number;
    reliability: { plan: number; habit: number };
  };
}

/**
 * Model-based vs model-free reliability arbitrator (Lee, Shimojo & O'Doherty 2014):
 * Tracks rolling prediction reliability of deliberate steps vs habitual responses, and computes
 * `deliberate` (0 to 1), which turns down the striatum's influence when deliberation is more reliable.
 */
export function createArbitrator(): ArbitratorKeeper {
  let plan = RESTING_RELIABILITY;
  let habit = RESTING_RELIABILITY;
  let lastAt: number | null = null;

  return {
    tick(evidence, now, strength = 1) {
      const dt = lastAt === null ? 0 : Math.max(0, now - lastAt);
      lastAt = now;
      if (dt > 0) {
        const drift = 1 - Math.exp(-dt / DRIFT_TAU_MS);
        plan += drift * (RESTING_RELIABILITY - plan);
        habit += drift * (RESTING_RELIABILITY - habit);
      }

      if (evidence.habitOutcome !== undefined && evidence.habitOutcome !== null) {
        habit += STEP_ALPHA * ((evidence.habitOutcome ? 1 : 0) - habit);
      }
      if (evidence.planOutcome !== undefined && evidence.planOutcome !== null) {
        plan += STEP_ALPHA * ((evidence.planOutcome ? 1 : 0) - plan);
      }

      const surprise = Math.min(1, Math.max(0, evidence.surprise ?? 0));
      // At resting equilibrium (plan = 0.6, habit = 0.6, surprise = 0), gap = 0 -> deliberate = 0.
      const gap = plan - habit + 0.35 * surprise;
      const raw = gap > 0 ? Math.min(1, gap / 0.55) : 0;
      const deliberate = !(strength > 0) ? 0 : Math.min(1, Math.max(0, strength * raw));
      return {
        deliberate,
        reliability: {
          plan: Math.min(1, Math.max(0, plan)),
          habit: Math.min(1, Math.max(0, habit)),
        },
      };
    },
  };
}
