import type { Feedback, Goal, Proposal, SkillEvent, Step, Workspace } from "@familiar/contracts";
import { isDoing } from "@familiar/contracts";
import type { Area, AreaOutput, Condition } from "@familiar/neocortex";
import type { Chain, Link } from "./chunks.js";
import { begin, counted, endsWithSkill, keyOf, MOST_ENDS, REPORT_AGAIN_MS, retryWait, stuckWhy, type StepRun } from "./step-run.js";

export interface MotorOptions {
  /** How much of the goal's priority its proposals carry, 0 to 1. At 0 it does nothing: the goal passes straight through to the area below. */
  strength: number;
  /** Reads a condition's text (null: not in the vocabulary). With conditions off, give one that reads nothing. */
  parse(text: string | undefined): Condition | null;
  /** Why a skill cannot be a step's skill at all (unknown, not for deciders), or null. */
  skillProblem(skill: string): string | null;
  /** Whether the skill can be started on this target right now. */
  canStart(skill: string, target: string | undefined, ws: Workspace): boolean;
  /** Non-null when a blocked `canStart` is an immediate step-level blocker (e.g. "all nearby beds are occupied") that should report stuck at once instead of waiting 90s. */
  blockedWhy?(skill: string, target: string | undefined, ws: Workspace): string | null;
  /** How long the skill usually takes, in ms, as far as anything has learned (null: not known yet). */
  usualMs?(skill: string, now: number): number | null;
  /** Whether a skill ends on its own: a step of it with no "done when" is finished when the skill ends done (`endsWithSkill`). Default: none does (such a step is words, as before). */
  endsItself?(skill: string): boolean;
  /**
   * What to do so that a step whose skill cannot start can: get what it lacks, or go and look for
   * what it has nothing of in reach. The motor area does that in the step's place, so a step that
   * cannot start is worked toward and not waited on. Null: nothing would help (the step is then
   * blocked, as before). Default: nothing is done toward it.
   */
  towards?(skill: string, target: string | undefined, ws: Workspace, tried: readonly string[]): { skill: string; target?: string } | null;
  /** Something that has to be done before the step goes on, though the step could start (what a way that let the agent down left undone). Null: nothing. */
  mend?(ws: Workspace): { skill: string; target?: string } | null;
  /** Whether a skill only rests (it uses no part of the body: idling): a step that waits is never stuck by time. Default: none does. */
  rests?(skill: string): boolean;
  /** How much the goal counts right now, 0 to 1 (alarm can take the planner out of charge). Default: in full. */
  weightOf?(goal: Goal, ws: Workspace): number;
  /** True to do nothing this tick (asleep). Default: never. */
  paused?(ws: Workspace): boolean;
  /** Chunks: the chain of abilities that got each step finished is noted, to be saved as a skill once it has worked often enough. Default: nothing is noted. */
  chains?: ChainOptions;
  /**
   * Told how each step with a skill ended, once: finished by its "done when", or reported stuck
   * by its skill (it failed, ran too long, or never got to run), with the time since the step
   * began. A step given up by its own "give up when" is not told of: that says nothing of the
   * skill. Default: nothing is told.
   */
  stepEnded?(step: Step, how: "finished" | "stuck", ms: number, ws: Workspace): void;
  /** Default: "motor". */
  name?: string;
  /** Default: 1. */
  layer?: number;
}

export interface ChainOptions {
  /** Whether a run counts toward a chain. What a reflex or an urge of the body did is left out. */
  counts(event: SkillEvent): boolean;
  /**
   * One run as a link: its target written as a kind of thing (for a run given no target, the
   * thing it chose to aim at, if it says). Null if the target cannot be written so (a bare
   * spot): the chain is then not kept.
   */
  link(skill: string, target: string | undefined, ws: Workspace): Link | null;
  /** Told each chain that finished a step by its "done when". Returns the chain's record, or why it was not kept. */
  finished(doneWhen: string, links: Link[]): Chain | string;
  /** Told of every run that ended, with the workspace as it stands just after (for judging a learned skill by its own test). */
  ended?(event: SkillEvent, ws: Workspace): void;
}

/**
 * The most a step's proposal is ever worth, whatever the goal's priority: the same ceiling as
 * instinct's choices. Full urgency is the hard reflexes' alone, and an urge of the body can still outbid a goal.
 */
/** The longest a step that cannot start is worked toward before it is reported stuck. */
export const TOWARD_MOST_MS = 90_000;
/** A way crossed off is left alone this long, then may be tried again. */
export const CROSSED_MS = 180_000;

/** A run's count without its "own skill ended done" mark (what was done toward a step is not the step done). */
const withoutDone = ({ done: _done, ...rest }: StepRun): StepRun => rest;

export const MOST_URGENCY = 0.8;

/** What the motor area reports upward when the step under way is stuck. */
export interface Stuck {
  step: number;
  text: string;
  why: string;
  at: number;
}

/**
 * The motor area: carries out the step the goal is at. A step with a "done when" the code can
 * check and a skill is proposed, as an ordinary proposal worth the goal's priority (0.8 at the most). One with no
 * skill is passed down to the area below as its focus. The tick its "done when" comes true the
 * step is finished. A step that is stuck is reported upward with the reason; its "give up when"
 * counts only once it has come true during the step (one true as the step begins is how things
 * stood when it was planned). A step whose
 * "done when" cannot be read is left as it was before: words for the area below, judged by the planner.
 */
export function createMotorArea(options: MotorOptions): Area {
  const { strength, parse, name = "motor", layer = 1 } = options;
  let run: StepRun | null = null;
  let stuck: Stuck | null = null;
  /** Since when the step under way has been worked toward (it cannot start), and why that has just been given up. */
  let towardSince: { key: string; at: number } | null = null;
  let towardFailed: string | null = null;
  /** The way toward the step under way that was last proposed. */
  let towardNow: { key: string; way: { skill: string; target?: string } } | null = null;
  /** The ways toward the step under way that ended without making it able to start ("skill target"), and what came of each. */
  let crossed: { key: string; ways: Map<string, string> } = { key: "", ways: new Map() };
  /** When each way was crossed off. */
  const crossedAt = new Map<string, number>();
  /** The step under way, for the record of steps: when it began, and whether its end has been told. */
  let began: { key: string; at: number; told: boolean } = { key: "", at: 0, told: false };
  /** Tells how the step under way ended, once. */
  const tell = (key: string, step: Step, how: "finished" | "stuck", ws: Workspace) => {
    if (!step.skill || began.key !== key || began.told) return;
    began.told = true;
    options.stepEnded?.(step, how, ws.state.timestamp - began.at, ws);
  };
  /** The chain so far for the step under way: the runs a decider started that finished, in order (null where one could not be written as a kind). */
  let links: { key: string; chain: (Link | null)[] } = { key: "", chain: [] };
  /** Skill events up to this time have been looked at for the chain. */
  let eventsTo = -Infinity;
  /** The run under way, if a decider started it. */
  let underWay: { skill: string; target: string | undefined } | null = null;

  /** The chain belongs to one step: with another step under way (or none: an empty key), it starts again. */
  const chainFor = (key: string) => {
    if (links.key !== key) links = { key, chain: [] };
  };

  /** Reads the skill events since last tick: finished runs join the chain of the step under way, and the run under way is kept in mind. */
  function follow(ws: Workspace): void {
    const chains = options.chains;
    if (!chains) return;
    for (const event of ws.recentEvents) {
      if (event.timestamp <= eventsTo || event.alongside) continue;
      eventsTo = event.timestamp;
      if (event.type !== "started") chains.ended?.(event, ws);
      if (event.type === "started") underWay = chains.counts(event) ? { skill: event.skill, target: event.target } : null;
      else {
        if (event.type === "done" && links.key && chains.counts(event)) links.chain.push(chains.link(event.skill, event.target ?? event.aimedAt, ws));
        underWay = null;
      }
    }
  }

  /** The step is finished: its chain, with the run still under way as its last link, is handed over. */
  function chainFinished(ws: Workspace, doneWhen: string): Chain | string | undefined {
    const chains = options.chains;
    if (!chains) return undefined;
    const last = underWay && ws.current?.skill === underWay.skill ? [chains.link(underWay.skill, underWay.target, ws)] : [];
    const chain = [...links.chain, ...last];
    links = { key: "", chain: [] };
    if (chain.some((l) => l === null)) return "a target that cannot be written as a kind of thing";
    return chains.finished(doneWhen, chain as Link[]);
  }

  /** One tick on the step the goal is at. `mayFinish` is false for a step just moved on to: its turn to finish is next tick. */
  function carryOut(ws: Workspace, goal: Goal, mayFinish: boolean, trace: Record<string, unknown>): AreaOutput {
    const now = ws.state.timestamp;
    const index = goal.stepsDone;
    const step: Step | undefined = goal.specs[index];
    // A report stands for as long as the step it is about is the one under way: a plan that leaves the step as it was has not answered it.
    const report = () => (stuck ? { stuck } : {});
    if (!step) {
      run = null;
      stuck = null;
      chainFor("");
      return { action: [], feedback: { goal }, up: { step: null, ...report() }, trace };
    }
    const key = keyOf(index, step);
    // No "done when" on a skill that ends on its own: the step is finished when the skill ends done.
    const bySkill = endsWithSkill(step, options.endsItself ?? (() => false));
    const done = bySkill ? { text: `${step.skill} done`, holds: () => run?.key === key && run.done === true } : parse(step.doneWhen);
    trace.step = { index, text: step.text, ...(step.skill ? { skill: step.skill, ...(step.target ? { target: step.target } : {}) } : {}) };
    if (!done) {
      // Not a step the code can judge: words for the area below, as before.
      run = null;
      stuck = null;
      chainFor("");
      if (step.doneWhen) trace.unread = { doneWhen: step.doneWhen };
      return { action: [], feedback: { goal }, up: { step: index, as: "words", ...report() }, trace };
    }
    if (run?.key !== key) {
      run = begin(key, now);
      stuck = null;
    }
    run = counted(run, step, ws.recentEvents);
    if (began.key !== key) began = { key, at: now, told: false };
    chainFor(key);
    if (mayFinish && index < goal.steps.length && ws.goal?.setAt === goal.setAt && done.holds(ws)) {
      ws.finishStep();
      trace.advanced = { step: index, why: `done when: ${done.text}` };
      tell(key, step, "finished", ws);
      // (A chain is kept under the "done when" it brought about: a step with none has nothing to keep it under.)
      const chain = bySkill ? undefined : chainFinished(ws, done.text);
      if (chain !== undefined) trace.chain = chain;
      // On to the next step in the same tick (it may finish next tick at the soonest).
      return carryOut(ws, ws.goal ?? goal, false, trace);
    }
    const problem = step.skill ? options.skillProblem(step.skill) : null;
    if (problem) trace.skillProblem = `${step.skill}: ${problem}`;
    const skill = step.skill && !problem ? step.skill : null;
    const giveUp = parse(step.giveUpWhen);
    if (step.giveUpWhen && !giveUp) trace.unread = { giveUpWhen: step.giveUpWhen };
    // A "give up when" gives the step up when it comes true, not when it was true all along (step-run.ts, `armed`).
    const givesUp = giveUp?.holds(ws) ?? false;
    if (giveUp && !givesUp && !run.armed) run = { ...run, armed: true };
    if (givesUp && !run.armed) trace.notArmed = { giveUpWhen: giveUp!.text };
    // (Its skill running at another target is another region's action, not this step under way.)
    const running = skill !== null && isDoing(ws.current, { skill, ...(step.target === undefined ? {} : { target: step.target }) });
    const able = skill !== null ? options.canStart(skill, step.target, ws) : false;
    // What is done toward the step is the step's own trying, and it is a ladder: a way that ends (failed, or done) with the step
    // still unable to start is crossed off and the next way is asked for. With no way left, or after `TOWARD_MOST_MS`
    // of it in all, the step is stuck, and says what was tried.
    // The ladder belongs to what cannot start (the skill and what it is aimed at), not to the step's words: a new plan
    // that asks the same again finds the ways already crossed off. A cross-off is forgotten after `CROSSED_MS`.
    const aim = `${skill ?? ""} ${step.target ?? ""}`;
    if (crossed.key !== aim) crossed = { key: aim, ways: new Map() };
    for (const [what, at] of crossedAt) if (now - at > CROSSED_MS || !crossed.ways.has(what)) (crossedAt.delete(what), crossed.ways.delete(what));
    const whatOf = (way: { skill: string; target?: string }) => `${way.skill}${way.target ? ` ${way.target}` : ""}`;
    const next = () => {
      const mend = skill !== null && !running ? (options.mend?.(ws) ?? null) : null;
      if (mend) return mend;
      if (skill === null || able || running) return null;
      // A way that is under way is kept until it ends: asking afresh each tick would swap it for another as the body moves.
      if (towardNow?.key === aim && !crossed.ways.has(whatOf(towardNow.way)) && isDoing(ws.current, towardNow.way)) return towardNow.way;
      const way = options.towards?.(skill, step.target, ws, [...crossed.ways.keys()]) ?? null;
      return way && !crossed.ways.has(whatOf(way)) ? way : null;
    };
    let toward = next();
    if (!toward) towardSince = null;
    else {
      if (towardSince?.key !== aim) towardSince = { key: aim, at: now };
      const fails = run.fails;
      const ended = counted({ ...withoutDone(run), fails: 0 }, { text: step.text, ...toward }, ws.recentEvents);
      run = ((prior) => ({ ...withoutDone(counted(prior, { text: step.text, ...toward! }, ws.recentEvents)), ...(prior.done ? { done: true as const } : {}) }))(run);
      const what = `${toward.skill}${toward.target ? ` ${toward.target}` : ""}`;
      if (run.fails > fails) crossed.ways.set(what, `tried ${what}: ${run.failedWith ?? "it failed"}`);
      // (A way that was done changed something: what failed before it may work now, so only it stays crossed off.)
      else if (ended.done) crossed.ways = new Map([[what, `did ${what}, and ${skill} still cannot start`]]);
      if (crossed.ways.has(what)) toward = next();
      // (Too long at one way with nothing to show: it is crossed off like one that failed, so the same is not taken up again for this step.)
      else if (toward && now - towardSince.at > TOWARD_MOST_MS) {
        crossed.ways.set(whatOf(toward), `${Math.round((now - towardSince.at) / 1000)} s of ${whatOf(toward)} did not make it able to`);
        [toward, towardSince] = [null, null];
      }
      if (!toward) towardFailed = [...crossed.ways.values()].join("; ");
      if (towardFailed) towardSince = null;
    }
    for (const what of crossed.ways.keys()) if (!crossedAt.has(what)) crossedAt.set(what, now);
    towardNow = toward ? { key: aim, way: toward } : null;
    const blocked = skill !== null && !able && !running && !toward ? (towardFailed ?? (crossed.ways.size ? [...crossed.ways.values()].join("; ") : null) ?? options.blockedWhy?.(skill, step.target, ws) ?? null) : null;
    towardFailed = null;
    // A skill that is running is timed from when it started.
    if (running) run = { ...run, since: Math.max(run.since, ws.current!.startedAt) };
    // Its skill just ended and the step is not finished: it is offered again only after a wait, longer each time in a row.
    const retryIn = running || run.endedAt === undefined ? 0 : Math.max(0, run.endedAt + retryWait(run.ends ?? 0) - now);
    const why = stuckWhy(run, skill, now, {
      // (Given up while something was being done toward it: the planner is told that too, or it plans the same again.)
      giveUp: givesUp && run.armed ? `${giveUp!.text}${toward ? `, which came true while doing ${toward.skill}${toward.target ? ` ${toward.target}` : ""} toward it (${skill} cannot start${((why) => (why ? `: ${why}` : ""))(options.blockedWhy?.(skill!, step.target, ws) ?? null)})` : ""}` : null,
      usualMs: skill ? (options.usualMs?.(skill, now) ?? null) : null,
      running,
      rests: skill !== null && (options.rests?.(skill) ?? false),
      waiting: retryIn > 0 || toward !== null,
      blocked,
    });
    // One report at a time: a step that goes on being stuck is reported again only after a while.
    if (why && (!stuck || now - stuck.at >= REPORT_AGAIN_MS)) {
      stuck = { step: index, text: step.text, why, at: now };
      trace.stuck = { step: index, why };
      if (!(givesUp && run.armed)) tell(key, step, "stuck", ws);
      // (The ends in a row start again with the report; the wait before the next offer stays as long as it had become.)
      run = { ...begin(key, now), seenTo: run.seenTo, ...(run.armed ? { armed: true } : {}), ...(run.endedAt === undefined ? {} : { ends: Math.min(run.ends ?? 0, MOST_ENDS - 1), endedAt: run.endedAt }), ...(run.startedAt === undefined ? {} : { startedAt: run.startedAt }) };
    }
    // Never pass a blocked skill step down as instinct's focus ("The step to do now"): the skill is unrunnable,
    // so telling instinct to execute it causes instinct to stall on idle instead of letting subcortical drives act while prefrontal replans.
    const focus: Feedback = { goal, step: skill ? null : { index, text: step.text } };
    if (!skill) return { action: [], feedback: focus, up: { step: index, as: "focus", ...report() }, trace };
    const urgency = strength * Math.min(goal.priority, MOST_URGENCY) * (options.weightOf?.(goal, ws) ?? 1);
    if (!able) trace.cannotStart = skill;
    if (toward) {
      trace.toward = `${toward.skill}${toward.target ? ` ${toward.target}` : ""}`;
      return { action: urgency > 0 ? [{ action: toward, urgency, reason: `toward step ${index + 1} of the goal (${skill} cannot start yet): ${step.text}` }] : [], feedback: urgency > 0 ? { ...focus, inHand: toward } : focus, up: { step: index, as: "skill", ...report() }, trace };
    }
    if (retryIn > 0) trace.retryIn = Math.round(retryIn);
    const action: Proposal[] = able && urgency > 0 && retryIn <= 0 ? [{ action: { skill, ...(step.target ? { target: step.target } : {}) }, urgency, reason: `step ${index + 1} of the goal: ${step.text}` }] : [];
    return { action, feedback: action.length ? { ...focus, inHand: action[0]!.action as { skill: string; target?: string } } : focus, up: { step: index, as: "skill", ...report() }, trace };
  }

  return {
    name,
    layer,
    everyMs: 0,
    input: name,
    inputs(ws, feedback) {
      // A running plan checks live preconditions, retries and step deadlines.
      // Even without a plan, follow() must see completions and unpausing.
      const goal = feedback ? feedback.goal : ws.goal;
      if (goal?.specs[goal.stepsDone]) return null;
      return [goal, options.paused?.(ws), options.chains && ws.recentEvents.at(-1)];
    },
    run({ ws, feedback }) {
      const goal = feedback ? feedback.goal : ws.goal;
      // Off, asleep, or nothing to work toward: it says nothing, so the goal passes straight through to the area below.
      if (strength > 0 && !options.paused?.(ws)) follow(ws);
      if (!(strength > 0) || !goal || options.paused?.(ws)) {
        if (!goal) {
          run = null;
          stuck = null;
          chainFor("");
        }
        return { action: [] };
      }
      return carryOut(ws, goal, true, {});
    },
  };
}
