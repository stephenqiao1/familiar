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
  /** What might be done instead, said with the reason (it is no part of what the complaint is about: `complaintOf`). */
  hint?: string;
  /** The fault stalls the plan whatever has been learned (the step cannot start, cannot finish, or the plan does nothing): what is sent back even at no strength. One that is only unneeded, or poor by its record, does not. */
  stalls?: true;
  /** Hard structural impossibility (as opposed to soft experiential risk): sanitized before committing a goal if still present after retry. */
  impossible?: "skill";
  /** The fault goes if these conditions are left off the step (`mendPlan`): what the code puts right itself, with no second call to the planner. */
  mend?: Mend[];
  /** The fault goes if these steps are done first (what the step lacks, got by a way the agent knows): `mendPlan` puts them in before it. */
  before?: Step[];
}

/** A condition of a step that can be left off it: the step then ends when its skill does, or is never given up. */
export type Mend = "doneWhen" | "giveUpWhen";

export interface PlanCheck {
  /** One verdict for each step that came in full. */
  steps: StepCheck[];
  /** The whole plan in one line. */
  overall: string;
  /** The poor steps (the first few), as the planner would be told of them. Left out: none is poor. */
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

/** At most this many poor steps are named at once: the planner is told what is wrong in one go, so one second try can put it all right. */
export const MOST_TOLD = 3;

/** The poor steps, as the planner would be told of them (the first few, in the plan's order). Undefined: none is poor. */
function poorOf(steps: readonly StepCheck[]): string | undefined {
  const bad = steps.filter((c) => c.poor).slice(0, MOST_TOLD);
  return bad.length ? bad.map((c) => named(c, `${c.poor!}${c.hint ? `. ${c.hint}` : ""}`)).join("; also ") : undefined;
}

/** The check with only the faults that stall (see `StepCheck.stalls`) left as poor: what is worth a second call to the planner at no strength. */
export function stallsOnly(check: PlanCheck | null): PlanCheck | null {
  if (!check) return null;
  const steps = check.steps.map((c) => (c.poor && !c.stalls ? (({ poor: _poor, ...rest }) => rest)(c) : c));
  const poor = poorOf(steps);
  const { poor: _was, ...rest } = check;
  return { ...rest, steps, ...(poor ? { poor } : {}) };
}

/** A fault found in a step by something other than the check itself (the skill's own contract, what the body can start from here). */
export interface StepFault {
  step: number;
  poor: string;
  /** What might be done instead (see `StepCheck.hint`). */
  hint?: string;
  impossible?: "skill";
  /** See `StepCheck.mend`. */
  mend?: Mend[];
  /** See `StepCheck.before`. */
  before?: Step[];
}

/**
 * The plan with what the check says can be mended put right: each named condition left off its
 * step, and the steps a step needs done first put in before it. A fault the planner need not be asked about again is not worth a call; what is left
 * after this (a step that cannot start, a plan that does nothing) is. `mended` says what was
 * left off, a line each (none: the steps are the ones given).
 */
export function mendPlan(steps: readonly Step[], check: PlanCheck | null): { steps: Step[]; mended: string[] } {
  const byStep = new Map((check?.steps ?? []).filter((c) => c.mend?.length || c.before?.length).map((c) => [c.step, c]));
  const mended: string[] = [];
  const out = steps.flatMap((step, index) => {
    const fault = byStep.get(index);
    if (!fault) return [step];
    const kept: Step = { ...step };
    for (const field of fault.mend ?? []) {
      if (kept[field] === undefined) continue;
      mended.push(`step ${index + 1}, ${fault.skill}: ${field === "doneWhen" ? "done when" : "give up when"} "${kept[field]}" left off`);
      delete kept[field];
    }
    for (const first of fault.before ?? []) mended.push(`step ${index + 1}, ${fault.skill}: first ${first.skill ?? first.text}${first.target ? ` ${first.target}` : ""}`);
    return [...(fault.before ?? []), kept];
  });
  return { steps: mended.length ? out : [...steps], mended };
}

/**
 * A check with more faults put in: each on its step (a step that is poor already keeps its own
 * reason), with what the planner is told worked out again from them all. Null in, and no fault: null.
 */
export function withFaults(check: PlanCheck | null, steps: readonly Step[], faults: readonly StepFault[]): PlanCheck | null {
  if (!faults.length) return check;
  const byStep = new Map<number, StepCheck>((check?.steps ?? []).map((c) => [c.step, c]));
  for (const fault of faults) {
    const step = steps[fault.step];
    if (!step?.skill) continue;
    const had = byStep.get(fault.step) ?? { step: fault.step, skill: step.skill, ...(step.target === undefined ? {} : { target: step.target }), seconds: null, chance: null, harm: null };
    // (A fault from outside stalls the step; said in place of a reason that does not.)
    const mend = [...new Set([...(had.mend ?? []), ...(fault.mend ?? [])])];
    byStep.set(fault.step, { ...had, poor: had.poor && had.stalls ? had.poor : fault.poor, stalls: true, ...(fault.hint ? { hint: fault.hint } : {}), ...(fault.impossible ? { impossible: fault.impossible } : {}), ...(mend.length ? { mend } : {}), ...(fault.before?.length ? { before: fault.before } : {}) });
  }
  const merged = [...byStep.values()].sort((a, b) => a.step - b.step);
  const bad = merged.filter((c) => c.poor);
  const poor = poorOf(merged);
  const overall = check?.overall && !/; poor: /.test(check.overall) ? `${check.overall.replace(/\.$/, "")}; poor: ${bad.map((c) => `step ${c.step + 1}`).join(", ")}.` : (check?.overall ?? `${merged.length} of ${steps.length} steps checked; poor: ${bad.map((c) => `step ${c.step + 1}`).join(", ")}.`);
  return { steps: merged, overall, ...(poor ? { poor } : {}) };
}

/**
 * Every need is normalized from 0 (satisfied) to 1 (desperate deficit). A `doneWhen` asking for a
 * need deficit to be high (`not need <x> below ...` or `need <x> above ...`) is a polarity inversion.
 */
const INVERTED_NEED_DONE_RE =
  /(?:^|\b(?:and|or)\s+)(?:not\s+need\s+[a-z0-9_]+\s+below\s+\d+(?:\.\d+)?|need\s+[a-z0-9_]+\s+above\s+\d+(?:\.\d+)?)\b/i;

/** An atomic need-satisfaction condition (`need <x> below <level>`). */
const ATOMIC_NEED_BELOW_RE = /^need\s+[a-z0-9_]+\s+below\s+\d+(?:\.\d+)?$/i;

/**
 * The check of a plan's steps. Null when no step comes in full (there is nothing to judge).
 * `limits` say how poor is too poor (default: the limits at full strength; `limitsAt` gives them
 * for another). What is plainly wrong (a condition that cannot be read, an immediately blocked first step,
 * an already-satisfied need `doneWhen`, or an inverted need `doneWhen`) is poor at any limits. A "give up when" that is true
 * already is no fault: the motor area gives a step up when that comes true, not when it was true all along.
 */
export function checkPlan(steps: readonly Step[], sources: WorthSources, limits: typeof POOR = POOR): PlanCheck | null {
  const fullSteps = steps.filter((s) => Boolean(s.skill));
  const allAlreadyDone =
    fullSteps.length > 0 &&
    fullSteps.length === steps.length &&
    fullSteps.every((s) => s.doneWhen !== undefined && sources.holds?.(s.doneWhen) === true);
  let first = true;
  const checked = steps.flatMap((step, index): StepCheck[] => {
    if (!step.skill) return [];
    const learned = sources.value(step.skill, step.target);
    const chance = learned && (learned.runs > 0 || (learned.inARow ?? 0) > 0 || learned.asStep) ? chanceOf(learned) : null;
    const of = step.target === undefined ? null : (sources.harm?.(step.target) ?? null);
    // A way that passes where harm came counts as a harm at the feared level: the map says that much and no more.
    const way = step.target === undefined ? null : (sources.way?.(step.target) ?? null);
    const harm = way === null ? of : Math.max(of ?? 0, POOR.harm);
    // Every step's "done when" being true now makes the whole plan finish in 0 ticks without acting.
    const vacuousDone = first && allAlreadyDone;
    const blockedNow = first ? (sources.blockedNow?.(step.skill, step.target) ?? null) : null;
    const invertedNeedDone = step.doneWhen !== undefined && INVERTED_NEED_DONE_RE.test(step.doneWhen.trim());
    const alreadyMetNeedDone =
      !vacuousDone &&
      step.doneWhen !== undefined &&
      ATOMIC_NEED_BELOW_RE.test(step.doneWhen.trim()) &&
      sources.holds?.(step.doneWhen) === true;
    // A condition outside the vocabulary is read by nobody: the motor area could never judge the step finished (or given up).
    const unreads = sources.holds ? ([["done when", step.doneWhen, "doneWhen"], ["give up when", step.giveUpWhen, "giveUpWhen"]] as const).filter(([, text]) => text !== undefined && text.trim() !== "" && sources.holds!(text) === null) : [];
    const unread = unreads[0];
    first = false;
    const poor = unread
      ? `its "${unread[0]}" (${unread[1]}) is not written in a form that can be read, so the step could never be judged by it — write it exactly in one of the listed condition forms, or leave it out`
      : vacuousDone
      ? `its "done when" is true already (${step.doneWhen}), so the whole plan would finish at once without doing anything`
      : invertedNeedDone
        ? `its "done when" (${step.doneWhen}) asks for a need deficit to rise — a need is 0 when satisfied and 1 when desperate, so use "need <name> below <level>"`
        : alreadyMetNeedDone
          ? `its "done when" (${step.doneWhen}) is already satisfied right now, so this step is unnecessary`
          : blockedNow !== null
            ? `cannot start right now: ${blockedNow}`
            : learned && chance !== null && chance < limits.chance
              ? chanceWhy(step.skill, learned)
              : harm !== null && harm >= limits.harm
                ? (way ?? "it is aimed at something you have learned to fear")
                : null;
    const seconds = learned?.asStep?.seconds ?? sources.time(step.skill);
    const stalls = Boolean(unread || vacuousDone || invertedNeedDone || (!alreadyMetNeedDone && blockedNow !== null));
    return [{ step: index, skill: step.skill, ...(step.target === undefined ? {} : { target: step.target }), seconds, chance, harm, ...(poor ? { poor } : {}), ...(poor && stalls ? { stalls: true as const } : {}), ...(unreads.length ? { mend: unreads.map(([, , field]) => field) } : {}) }];
  });
  if (!checked.length) return null;
  const bad = checked.filter((c) => c.poor);
  const known = checked.filter((c) => c.seconds !== null);
  const all = checked.reduce((p, c) => p * (c.chance ?? 1), 1);
  const took = known.length ? `, about ${Math.round(known.reduce((s, c) => s + c.seconds!, 0))}s for the ${known.length} with a known time` : "";
  const judged = checked.some((c) => c.chance !== null) ? `works about ${Math.round(all * 100)}% of the time by its record` : "nothing is known of its steps yet";
  const overall = `${checked.length} of ${steps.length} steps checked: ${judged}${took}${bad.length ? `; poor: ${bad.map((c) => `step ${c.step + 1}`).join(", ")}` : ""}.`;
  const poor = poorOf(checked);
  return { steps: checked, overall, ...(poor ? { poor } : {}) };
}

/**
 * How poor is too poor at this strength, 0 to 1: at 1 the limits of `POOR`; lower, a step must be
 * worse to count (a chance below strength x 1 in 3; a harm above the feared level by the same
 * share of the way to 1).
 */
export const limitsAt = (strength: number): typeof POOR => ((s) => ({ chance: s * POOR.chance, harm: POOR.harm + (1 - s) * (1 - POOR.harm) }))(Math.max(0, Math.min(1, strength)));

/** What a check's complaint is about, whatever the numbers or the target: the same complaint made of a later plan has this same key. Null: none is poor. */
export function complaintOf(check: PlanCheck | null): string | null {
  const bad = (check?.steps ?? []).filter((c) => c.poor).slice(0, MOST_TOLD);
  return bad.length ? bad.map((c) => `${c.skill}: ${c.poor!.replace(/\d+(\.\d+)?/g, "#")}`).join("; ") : null;
}

/**
 * Strips hard structural impossibilities that still remain after `sentBack` retry before committing
 * the goal to `ws.setGoal`:
 *   - `impossible === "skill"` (unknown skill, non-terminating step with no `doneWhen`, or causal effect mismatch):
 *     drops trailing filler steps without `doneWhen` when earlier steps exist, otherwise strips the impossible
 *     skill binding to `{ text }` so the fast instinct layer handles it instead of stalling Motor.
 */
export function sanitizeImpossibleSteps(steps: readonly Step[], check: PlanCheck | null): Step[] {
  if (!check || !check.steps.some((c) => c.impossible)) return [...steps];
  const byIndex = new Map(check.steps.filter((c) => c.impossible).map((c) => [c.step, c.impossible!]));
  const out: Step[] = [];
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i]!;
    const kind = byIndex.get(i);
    if (!kind) {
      out.push(step);
      continue;
    }
    // `kind === "skill"`: drop trailing open-ended filler steps (e.g. `-> idle()[]`) if valid steps precede them
    const isTrailingFiller = i === steps.length - 1 && out.length > 0 && !step.doneWhen;
    if (isTrailingFiller) continue;
    out.push({ text: step.text });
  }
  return out.length > 0 ? out : steps.map((s) => ({ text: s.text }));
}
