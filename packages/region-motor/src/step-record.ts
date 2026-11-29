// A record of steps: how each kind of step (a skill, aimed at a kind of thing) has ended when the
// motor area carried it out: finished by its "done when", or reported stuck by its skill. A
// skill's own record (runs that ended "done") is not this: one step can be many short runs.
// Game-free: a kind is whatever name the caller files the target under.

export interface StepTally {
  /** Steps of this kind that ended: finished or stuck. */
  steps: number;
  finished: number;
  /** How long a finished one usually took, in ms (0 with none finished). */
  ms: number;
}

export interface StepRecord {
  /** Told of one step that ended. A step is told of once. */
  ended(key: string, how: "finished" | "stuck", ms: number): void;
  get(key: string): StepTally | null;
  entries(): Record<string, StepTally>;
}

/** The time of the last few finished steps counts: each new one moves the usual time by at least this share. */
const LEAST_SHARE = 0.2;

/** The key a step is filed under: its skill, and the kind of thing it was aimed at (null: a bare spot; left out: no target). */
export const stepKey = (skill: string, kind?: string | null): string => (kind === undefined ? skill : `${skill} at ${kind ?? "a spot"}`);

const isTally = (v: unknown): v is StepTally => typeof v === "object" && v !== null && [(v as StepTally).steps, (v as StepTally).finished, (v as StepTally).ms].every((n) => typeof n === "number" && n >= 0) && (v as StepTally).finished <= (v as StepTally).steps;

/** The record, from what was saved (anything broken is left out). */
export function createStepRecord(saved: unknown = {}): StepRecord {
  const tallies = new Map<string, StepTally>(saved !== null && typeof saved === "object" && !Array.isArray(saved) ? Object.entries(saved as Record<string, unknown>).filter((e): e is [string, StepTally] => isTally(e[1])).map(([k, t]) => [k, { steps: t.steps, finished: t.finished, ms: t.ms }]) : []);
  return {
    ended(key, how, ms) {
      const tally = tallies.get(key) ?? { steps: 0, finished: 0, ms: 0 };
      tally.steps += 1;
      if (how === "finished") {
        tally.finished += 1;
        tally.ms += (Math.max(0, ms) - tally.ms) * Math.max(LEAST_SHARE, 1 / tally.finished);
      }
      tallies.set(key, tally);
    },
    get: (key) => ((t) => (t ? { ...t } : null))(tallies.get(key)),
    entries: () => Object.fromEntries([...tallies].map(([k, t]) => [k, { ...t }])),
  };
}
