import type { Step } from "@familiar/contracts";
import { chanceOf, stepChance, WORTH, type WorthSources } from "./worth.js";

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
  /** How long it usually takes, in seconds (as a step, where that is known; else the skill's own time). Null: not known. */
  seconds: number | null;
  /** The chance it works, 0 to 1. Null: nothing trusted is known of it. */
  chance: number | null;
  /** The learned harm of what it is aimed at, or of the way there, 0 to 1. Null: none known. */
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

/** What the lowest of a step's chances goes by, in words. */
function chanceWhy(skill: string, learned: NonNullable<ReturnType<WorthSources["value"]>>): string {
  const ways: [number, string][] = [
    [1 / ((learned.inARow ?? 0) + 1), `not finished the last ${learned.inARow} times`],
    learned.asStep ? [stepChance(learned.asStep), `such a step finished ${learned.asStep.finished} of ${learned.asStep.steps} times`] : [(learned.successes + 1) / (learned.runs + 2), `${skill} worked ${learned.successes} of ${learned.runs} times`],
  ];
  return ways.sort((a, b) => a[0] - b[0])[0]![1];
}

const named = (c: StepCheck, why: string) => `step ${c.step + 1}, ${c.skill}${c.target ? ` at ${c.target}` : ""}: ${why}`;

/**
 * The check of a plan's steps. Null when no step comes in full (there is nothing to judge).
 * `limits` say how poor is too poor (default: the limits at full strength; `limitsAt` gives them
 * for another). What is plainly wrong (a "give up when" that is true already) is poor at any limits.
 */
export function checkPlan(steps: readonly Step[], sources: WorthSources, limits: typeof POOR = POOR): PlanCheck | null {
  let first = true;
  const checked = steps.flatMap((step, index): StepCheck[] => {
    if (!step.skill) return [];
    const learned = sources.value(step.skill, step.target);
    const chance = learned && (learned.runs > 0 || (learned.inARow ?? 0) > 0 || learned.asStep) ? chanceOf(learned) : null;
    const of = step.target === undefined ? null : (sources.harm?.(step.target) ?? null);
    // A way that passes where harm came counts as a harm at the feared level: the map says that much and no more.
    const way = step.target === undefined ? null : (sources.way?.(step.target) ?? null);
    const harm = way === null ? of : Math.max(of ?? 0, POOR.harm);
    // Only the step the plan starts at is under way at once: its "give up when" being true now ends it before it begins.
    const givesUp = first && step.giveUpWhen !== undefined && sources.holds?.(step.giveUpWhen) === true;
    first = false;
    const poor = givesUp
      ? `its "give up when" is true already (${step.giveUpWhen}), so it would be given up the moment it began`
      : learned && chance !== null && chance < limits.chance
        ? chanceWhy(step.skill, learned)
        : harm !== null && harm >= limits.harm
          ? (way ?? "it is aimed at something you have learned to fear")
          : null;
    const seconds = learned?.asStep?.seconds ?? sources.time(step.skill);
    return [{ step: index, skill: step.skill, ...(step.target === undefined ? {} : { target: step.target }), seconds, chance, harm, ...(poor ? { poor } : {}) }];
  });
  if (!checked.length) return null;
  const bad = checked.filter((c) => c.poor);
  const known = checked.filter((c) => c.seconds !== null);
  const all = checked.reduce((p, c) => p * (c.chance ?? 1), 1);
  const took = known.length ? `, about ${Math.round(known.reduce((s, c) => s + c.seconds!, 0))}s for the ${known.length} with a known time` : "";
  const judged = checked.some((c) => c.chance !== null) ? `works about ${Math.round(all * 100)}% of the time by its record` : "nothing is known of its steps yet";
  const overall = `${checked.length} of ${steps.length} steps checked: ${judged}${took}${bad.length ? `; poor: ${bad.map((c) => `step ${c.step + 1}`).join(", ")}` : ""}.`;
  return { steps: checked, overall, ...(bad[0] ? { poor: named(bad[0], bad[0].poor!) } : {}) };
}

/**
 * How poor is too poor at this strength, 0 to 1: at 1 the limits of `POOR`; lower, a step must be
 * worse to count (a chance below strength x 1 in 3; a harm above the feared level by the same
 * share of the way to 1).
 */
export const limitsAt = (strength: number): typeof POOR => ((s) => ({ chance: s * POOR.chance, harm: POOR.harm + (1 - s) * (1 - POOR.harm) }))(Math.max(0, Math.min(1, strength)));

/** What a check's complaint is about, whatever the numbers or the target: the same complaint made of a later plan has this same key. Null: none is poor. */
export function complaintOf(check: PlanCheck | null): string | null {
  const first = check?.steps.find((c) => c.poor);
  return first ? `${first.skill}: ${first.poor!.replace(/\d+(\.\d+)?/g, "#")}` : null;
}
