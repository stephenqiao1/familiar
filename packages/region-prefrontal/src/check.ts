import type { Step } from "@familiar/contracts";
import { chanceOf, WORTH, type WorthSources } from "./worth.js";

// A check of a plan before it runs: for each step that comes in full (a skill, with its target if it has one), how
// long it should take, the chance it works and any learned harm on the way, from what the bot
// has learned. It never asks a model, and a step that is only words is not judged.

/** At full strength a step is poor when it is expected to work less often than this, or the harm learned of its target is at least what counts as feared. First guesses. */
export const POOR = { chance: 1 / 3, harm: WORTH.feared };

export interface StepCheck {
  /** The step's place in the plan, from 0. */
  step: number;
  skill: string;
  /** Left out: the skill takes none. */
  target?: string;
  /** How long it usually takes, in seconds. Null: not known. */
  seconds: number | null;
  /** The chance it works, 0 to 1. Null: nothing trusted is known of it. */
  chance: number | null;
  /** The learned harm of what it is aimed at, 0 to 1. Null: none known. */
  harm: number | null;
  /** Why it looks poor, in a few words. Left out: it does not. */
  poor?: string;
}

export interface PlanCheck {
  /** One verdict for each step that came in full. */
  steps: StepCheck[];
  /** The whole plan in one line. */
  overall: string;
  /** The first poor step, as the planner would be told of it. Left out: none is poor. */
  poor?: string;
}

/** Why a step is poor at these limits, or null. */
function poorWhy(skill: string, learned: ReturnType<WorthSources["value"]>, chance: number | null, harm: number | null, limits: typeof POOR): string | null {
  if (learned && chance !== null && chance < limits.chance) {
    // Whichever record gives the lower chance is the one named.
    const byRuns = (learned.successes + 1) / (learned.runs + 2);
    return 1 / ((learned.inARow ?? 0) + 1) <= byRuns ? `not finished the last ${learned.inARow} times` : `${skill} worked ${learned.successes} of ${learned.runs} times`;
  }
  return harm !== null && harm >= limits.harm ? "it is aimed at something you have learned to fear" : null;
}

/**
 * The check of a plan's steps. Null when no step comes in full (there is nothing to judge).
 * `limits` say how poor is too poor (default: the limits at full strength).
 */
export function checkPlan(steps: readonly Step[], sources: WorthSources, limits: typeof POOR = POOR): PlanCheck | null {
  const checked = steps.flatMap((step, index): StepCheck[] => {
    if (!step.skill) return [];
    const learned = sources.value(step.skill, step.target);
    const chance = learned && (learned.runs > 0 || (learned.inARow ?? 0) > 0) ? chanceOf(learned) : null;
    const harm = step.target === undefined ? null : (sources.harm?.(step.target) ?? null);
    const poor = poorWhy(step.skill, learned, chance, harm, limits);
    return [{ step: index, skill: step.skill, ...(step.target === undefined ? {} : { target: step.target }), seconds: sources.time(step.skill), chance, harm, ...(poor ? { poor } : {}) }];
  });
  if (!checked.length) return null;
  const bad = checked.filter((c) => c.poor);
  const known = checked.filter((c) => c.seconds !== null);
  const all = checked.reduce((p, c) => p * (c.chance ?? 1), 1);
  const took = known.length ? `, about ${Math.round(known.reduce((s, c) => s + c.seconds!, 0))}s for the ${known.length} with a known time` : "";
  const judged = checked.some((c) => c.chance !== null) ? `works about ${Math.round(all * 100)}% of the time by its record` : "nothing is known of its steps yet";
  const overall = `${checked.length} of ${steps.length} steps checked: ${judged}${took}${bad.length ? `; poor: ${bad.map((c) => `step ${c.step + 1}`).join(", ")}` : ""}.`;
  const first = bad[0];
  return { steps: checked, overall, ...(first ? { poor: `step ${first.step + 1}, ${first.skill}${first.target ? ` at ${first.target}` : ""}: ${first.poor}` } : {}) };
}
