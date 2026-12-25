import type { Goal, HoldBack, NameRequest, Plan, Planner, Region, Step, Workspace } from "@familiar/contracts";
import type { Area } from "@familiar/neocortex";
import { complaintOf, limitsAt, mendPlan, POOR, sanitizeImpossibleSteps, stallsOnly, type PlanCheck } from "./check.js";
import { createCommitment } from "./commitment.js";
import type { Notes } from "./notes.js";
import { shownWorth, worthBlock } from "./worth.js";

export interface PrefrontalOptions {
  /** What makes the plan (an LLM, or a stand-in). */
  planner: Planner;
  /** Interpret domain-specific names before checking either planner answer. */
  normalizePlan?(plan: Plan): Plan;
  /** The situation in plain words, for the planner. */
  describe(ws: Workspace): string | { situation: string; staticContext: string; abilityNames: string[] };
  /** Extra guidance for this plan: an instruction added to the situation, and a cap on steps. Default: none. */
  guidance?(ws: Workspace): { instruction?: string; maxSteps?: number };
  /** True to skip planning for now (e.g. while an alarm has the planner offline). Default: never. */
  paused?(ws: Workspace): boolean;
  /** True to plan at the next tick without waiting (e.g. to re-plan after an alarm). Default: never. */
  wake?(ws: Workspace): boolean;
  /**
   * A reason from the cortex to plan at once (a step is stuck): what to tell the planner, and a
   * key that says which reason it is, so each is answered once. Such plans are at least
   * `URGENT_GAP_MS` after the plan before. With `wait` the plan is not brought forward: the note
   * goes with the next plan in its turn (the trace says `told`, not `woken`). Default: never.
   */
  urgent?(ws: Workspace): { key: string | number; note: string; wait?: boolean } | null;
  /** Whether code can tell when this step is finished (it has a "done when" that can be read): the planner's own count does not move past such a step. Default: none can. */
  checkable?(step: Step): boolean;
  /**
   * The planner's notes (its working memory): shown to it with each plan, and changed by what the
   * plan says of them. While a protected goal keeps the plan out, the notes are held as they are. Default: none are kept.
   */
  notes?: Notes;
  /** Whether a note's `dropWhen` is so right now (null: it cannot be read). With it, a note the world has shown wrong is dropped before the planner reads its notes. Default: none is checked. */
  noteHolds?(condition: string, ws: Workspace): boolean | null;
  /**
   * Routines waiting for a name (a chain of abilities that has worked often enough to be kept as
   * a skill). After a plan, the planner is asked once to name the next one in a word and describe
   * it in a line; `named` is told what it said (null if it could not say).
   */
  naming?: { next(): NameRequest | null; named(request: NameRequest, given: { name: string; description: string } | null): string };
  /**
   * A review, when one is due: at rest, in place of one plan, the planner is shown its notes, the
   * day's notable memories and the feeling, and may only change its notes. `key` says which spell
   * of rest it is, so each has one review; reviews are at least `REVIEW_EVERY_MS` apart. With no
   * goal standing the plan comes first (a review never sets a goal). Needs `notes` and a planner
   * that can review. A review that is due goes ahead even while `paused` holds plans back, so
   * whoever gives this says when not to (asleep). Default: never.
   */
  review?(ws: Workspace): { key: string | number; memories: string[]; feeling: string | null } | null;
  /**
   * What the bot has learned: `worth` gives it in a few lines (worth.ts) as things stand, and
   * `check` judges a plan's steps by it (check.ts; null with no step to judge). Both are worked
   * out with each plan and go to the trace, and nothing waits on them. `show` (0 to 1) is how much
   * of `worth` the planner is shown, added to the situation under "What you have learned:"
   * (default 0: none, and the situation is as it was).
   *
   * `sendBack` (0 to 1) is how readily a plan the check thinks poor is sent back: the plan is not
   * set, and the planner is asked once more with one line naming the step and why. Whatever it
   * answers the second time is set. The strength says how poor a step must be (`limitsAt`); at 0
   * (the default) only what is plainly wrong whatever has been learned is sent back (a condition nobody
   * can read, a first step that cannot start, a skill that cannot bring its own "done when" about). Never sent back: a plan while a protected goal stands
   * (it would be kept out anyway), a plan `exempt` says not to delay (the planner was woken for
   * danger), a plan with no step to judge, and one whose first answer took over half the time allowed.
   * A complaint whose second answer came back poor too is not made again for a while (`SENT_BACK_REST`:
   * 2 minutes, doubling each time in a row up to 16; one answered well starts afresh): what a second
   * call is worth is learned by what it gets, so its cost is bounded however the planner answers.
   */
  learned?: {
    worth(ws: Workspace): string[];
    check(ws: Workspace, steps: Step[], limits?: typeof POOR): PlanCheck | null;
    show?: number;
    sendBack?: number;
    /** `woken`: what the planner was woken out of turn for, or null when asked in its turn. */
    exempt?(ws: Workspace, woken: string | null): boolean;
  };
  /**
   * Commitment (commitment.ts): a plan is given time to act before the planner is asked again.
   * Every answer that is asked about again before one step got finished under it doubles the
   * rest before the next (5 s up to 80 s); a finished step ends the run. It holds for every plan
   * whatever it is wanted for, and for calls that fail; a review is not a plan and is not held.
   * The strength scales the rest. Default: 0 (the planner is asked whenever it is wanted).
   */
  commitment?: number;
  /** How often to re-plan, in ms. Default: 15 000. */
  everyMs?: number;
  /** Give up on a plan after this long. Default: 60 000. */
  timeoutMs?: number;
  /** Default: "prefrontal". */
  name?: string;
  /** Default: 2 (the slowest layer). */
  layer?: number;
}

/** A goal carries at most this many loaded responses. */
const MAX_IF_THEN = 3;
/** A plan may ask to be told in full about this many kinds or ids of things. */
const MAX_DETAIL = 5;
/** A goal carries at most this many expectations. */
const MAX_EXPECT = 3;
/** A plan the cortex asked for at once comes no sooner than this after the plan before. */
export const URGENT_GAP_MS = 5000;
/** One review comes no sooner than this after the one before. */
export const REVIEW_EVERY_MS = 600_000;

/** From this many plans in a row that got no step finished, the planner is told so. */
export const TOLD_FRUITLESS = 2;
/** What it is told. */
export const fruitlessNote = (plans: number) => `Your last ${plans} plans each got no step finished before you were asked again. The same steps again will go the same way. Plan so that the first step can be started and finished from where things stand now: a "done when" that this step itself can bring about, and nothing that is already so or cannot be so here.`;

/** What the planner is told when its plan is sent back. */
/** A complaint whose second answer was poor too is not made again for this long: doubling each time in a row, up to the most. First guesses. */
export const SENT_BACK_REST = { first: 120_000, most: 960_000 };

/** A plan is mended at most this many times over (each round may put in a step that lacks something itself). */
export const MEND_ROUNDS = 4;

export const sentBackNote = (why: string) => `Your plan was checked against what the agent itself has learned before it was set, and this looks poor: ${why}. Plan again: another way if there is one, or the same plan if there is none.`;

/** A record of lists without the empty ones, for the trace. */
const trimmed = <T extends object>(lists: T) => Object.fromEntries(Object.entries(lists).filter(([, list]) => (list as unknown[]).length > 0));
const asStep = (step: string | Step): Step => (typeof step === "string" ? { text: step } : step);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * How many steps are finished after a plan that reports `reported`: the planner's count moves the
 * goal on only past steps the code cannot judge, and stops at the first one it can.
 */
export function stepsDoneAfter(shown: Goal, reported: number, checkable: (step: Step) => boolean): number {
  let done = shown.stepsDone;
  while (done < reported && done < shown.specs.length && !checkable(shown.specs[done]!)) done++;
  return done;
}

/** A plan's hold-backs: one the goal already held, with the same target scope and end, keeps the time and the step it started at (so planning again does not start it afresh). */
export function heldOver(wanted: NonNullable<Plan["holdBack"]>, shown: Goal | null): (string | HoldBack)[] {
  return wanted.map((held) => {
    if (typeof held === "string") return held;
    const before = shown?.holdBack.find((h) => h.name === held.name && h.of === held.of && h.until === held.until && h.until !== undefined);
    return before ? { ...held, ...(before.step === undefined ? {} : { step: before.step }), ...(before.since === undefined ? {} : { since: before.since }) } : held;
  });
}

/**
 * The slow, deliberate region: in the background, describes the situation to a planner and
 * writes the plan into the workspace as the goal. It only sets goals; it never proposes actions.
 * Faster regions read the goal and decide how to pursue it.
 *
 * The planner also says how many steps of the goal it was shown are finished. The count carries
 * over while the steps stay the same and starts again at 0 when they change; whenever it goes
 * up, the goal notes the time a step was last finished.
 *
 * A plan can also tune the fastest layer: `ifThen` loads responses to fire on sight, and
 * `holdBack` names soft reflexes to damp. Both last only as long as the goal that set them.
 *
 * A step may come in full (a skill, a target, a "done when"): the motor area carries those out
 * and finishes them itself, so the planner's count only moves past steps the code cannot judge.
 * The goal is offered to the workspace: if the goal channel keeps the standing one, the trace says why.
 */
export function createPrefrontalRegion(options: PrefrontalOptions): Region {
  const { planner, describe, everyMs = 15_000, timeoutMs = 60_000, name = "prefrontal", layer = 2 } = options;
  let lastRun = -Infinity;
  let lastMenu: string | undefined;
  let answered: string | number | null = null;
  /** Complaints that asking again did not answer (the second plan was poor too): how often in a row, and until when each is not made again. */
  const unanswered = new Map<string, { times: number; until: number }>();
  let reviewed: { key: string | number | null; at: number } = { key: null, at: -Infinity };
  const commitment = (options.commitment ?? 0) > 0 ? createCommitment(options.commitment) : null;
  /** How long the planner must still rest, after a look at how the goal stands. */
  const restLeft = (ws: Workspace) => (commitment ? (commitment.watch(ws.goal, Date.now()), commitment.restLeft(Date.now())) : 0);
  /** The review to do in place of this plan, if one is due. */
  const reviewNow = (ws: Workspace) => {
    if (!options.notes || !planner.review || ws.goal === null) return null;
    const review = options.review?.(ws) ?? null;
    return review && review.key !== reviewed.key && Date.now() - reviewed.at >= REVIEW_EVERY_MS ? review : null;
  };
  /** The cortex's reason to plan at once, if there is one not yet answered and the last plan is long enough ago. */
  const urgentNow = (ws: Workspace) => {
    const urgent = options.urgent?.(ws) ?? null;
    // (One that can wait does not bring the plan forward: its note goes with the next plan in turn.)
    return urgent && urgent.key !== answered && (urgent.wait || Date.now() - lastRun >= URGENT_GAP_MS) ? urgent : null;
  };
  return {
    name,
    layer,
    everyMs,
    timeoutMs,
    dueNow: (ws) => !planner.coolingDown?.() && restLeft(ws) <= 0 && !options.paused?.(ws) && ((options.wake?.(ws) ?? false) || ((urgent) => urgent !== null && !urgent.wait)(urgentNow(ws))),
    async run(ws, signal) {
      // A review that is due does not wait on `paused`: it is what a mind at rest does, and at rest plans are few.
      if (planner.coolingDown?.()) return { proposals: [], trace: { paused: true, skipped: "provider cooldown" } };
      const review = reviewNow(ws);
      if (!review && options.paused?.(ws)) return { proposals: [], trace: { paused: true } };
      if (review) {
        // Marked before it is asked, so one that fails is not asked again this spell.
        reviewed = { key: review.key, at: Date.now() };
        lastRun = Date.now();
        const shown = { notes: options.notes!.list().map(({ key, text, dropWhen }) => ({ key, text, ...(dropWhen ? { dropWhen } : {}) })), memories: review.memories, feeling: review.feeling };
        const said = await planner.review!(shown, signal);
        // Its word on the notes counts as a plan's would; the goal and everything else stay as they are.
        const change = options.notes!.plan(said.notes ?? [], said.dropNotes ?? []);
        const usage = planner.takeUsage?.() ?? null;
        return { proposals: [], trace: { planner: planner.name, ...(usage ? { usage } : {}), review: { shown, said, notes: { ...trimmed(change), now: options.notes!.list().map((n) => n.key) } } } };
      }
      // A plan in its usual turn rests too: the last answer has not had its time.
      const rest = restLeft(ws);
      if (rest > 0) return { proposals: [], trace: { resting: { ms: Math.round(rest), fruitless: commitment!.fruitless() } } };
      const woken = urgentNow(ws);
      if (woken) answered = woken.key;
      lastRun = Date.now();
      commitment?.asked();
      // The planner is told what its asking has come to: it alone can plan another way.
      const fruitless = commitment ? commitment.fruitless() - 1 : 0;
      // A call that fails is an answer that got nothing done: the rest holds for it as well.
      let landed = false;
      try {
        const { instruction, maxSteps } = options.guidance?.(ws) ?? {};
        const cap = maxSteps === undefined ? [] : [`Plan at most ${maxSteps} steps.`];
        // What the bot has learned, as things stood when the planner was asked; and as much of it as the planner is shown.
        const worth = options.learned?.worth(ws) ?? [];
        const worthShown = shownWorth(worth, options.learned?.show ?? 0);
        const described = describe(ws);
        const context = typeof described === "string" ? { situation: described } : described;
        const situation = [context.situation, ...(worthShown.length ? [worthBlock(worthShown)] : []), ...(instruction ? [instruction] : []), ...(fruitless >= TOLD_FRUITLESS ? [fruitlessNote(fruitless)] : []), ...cap].join("\n");
        const shown = ws.goal;
        const refuted = options.notes && options.noteHolds ? options.notes.settle((condition) => options.noteHolds!(condition, ws)) : [];
        const noted = options.notes?.list().map(({ key, text, dropWhen }) => ({ key, text, ...(dropWhen ? { dropWhen } : {}) }));
        // The goals set aside under the standing one, a line each (none: the request is as it was).
        const setAside = ws.goals.slice(1).map((g) => `${g.text}${g.steps.length ? ` (step ${Math.min(g.stepsDone + 1, g.steps.length)} of ${g.steps.length})` : ""}`);
        const request = { ...context, situation, currentGoal: shown, ...(noted ? { notes: noted } : {}), ...(woken ? { woken: woken.note } : {}), ...(setAside.length ? { setAside } : {}) };
        const stepsOf = (p: Plan) => p.steps.slice(0, maxSteps).map(asStep);
        const menu = typeof described === "string" ? undefined : JSON.stringify(described.abilityNames);
        const menuState = menu === undefined ? undefined : lastMenu === undefined ? "first" : menu === lastMenu ? "stable" : "changed";
        lastMenu = menu;
        const normalize = options.normalizePlan ?? ((value: Plan) => value);
        let plan = normalize(await planner.plan(request, signal));
        // What the code can put right in a plan itself, it does (check.ts, `mendPlan`): only what is left is worth asking the planner about again.
        const mendedAll: string[] = [];
        const mendedSteps = (p: Plan): Step[] => {
          let steps = stepsOf(p);
          if (!options.learned) return steps;
          // (A step put in before another may lack something itself: a few rounds, and never a longer plan than twice the most.)
          for (let round = 0; round < MEND_ROUNDS && steps.length <= 2 * (maxSteps ?? 8); round++) {
            const { steps: put, mended } = mendPlan(steps, options.learned.check(ws, steps, limitsAt(options.learned.sendBack ?? 0)));
            if (!mended.length) break;
            mendedAll.push(...mended);
            steps = put;
          }
          return steps;
        };
        let steps = mendedSteps(plan);
        // A plan the check thinks poor is sent back once: the planner is asked again, told which step and why, and its second answer stands.
        let sentBack: Record<string, unknown> | undefined;
        const strength = options.learned?.sendBack ?? 0;
        if (options.learned && ws.goal?.protected !== true && !options.learned!.exempt?.(ws, woken && !woken.wait ? woken.note : null)) {
          // At no strength only what stalls the plan is worth a second call; a step that is merely unneeded, or poor by its record, is not.
          const judge = (steps: Step[]) => ((check) => (strength > 0 ? check : stallsOnly(check)))(options.learned!.check(ws, steps, limitsAt(strength)));
          const judged = judge(steps);
          const [why, complaint] = [judged?.poor, complaintOf(judged)];
          // (A complaint goes by its first poor step: the rest of the plan changes from one answer to the next.)
          const about = complaint?.split("; ")[0] ?? "";
          if (why && (unanswered.get(about)?.until ?? -Infinity) > Date.now()) sentBack = { why, skipped: "asking again about this has not helped lately" };
          else if (why) {
            const first = { goal: plan.goal, steps: plan.steps };
            if (Date.now() - lastRun > timeoutMs / 2) sentBack = { why, skipped: "no time left for a second try" };
            else {
              try {
                const second = await planner.plan({ ...request, sentBack: sentBackNote(why) }, signal);
                plan = normalize(second);
                mendedAll.length = 0;
                steps = mendedSteps(plan);
                const again = judge(steps);
                // What a second call is worth is learned by what it gets: one that comes back poor makes this complaint rest, twice as long each time in a row.
                const times = again?.poor ? (unanswered.get(about)?.times ?? 0) + 1 : 0;
                if (times) unanswered.set(about, { times, until: Date.now() + Math.min(SENT_BACK_REST.most, SENT_BACK_REST.first * 2 ** (times - 1)) });
                else unanswered.delete(about);
                sentBack = { why, first, ...(again?.poor ? { stillPoor: again.poor } : {}) };
              } catch (error) {
                // Keep the first plan. Usage includes any tokens reported for the failed retry.
                sentBack = { why, failed: error instanceof Error ? error.message : String(error) };
              }
            }
          }
        }
        const check = options.learned?.check(ws, steps) ?? null;
        steps = sanitizeImpossibleSteps(steps, check);
        const reported = Math.min(shown?.steps.length ?? 0, Math.max(0, Math.round(plan.stepsDone ?? 0)));
        // The goal may have moved on while the planner thought (the motor area finishes steps itself): go by how it stands now.
        const now = ws.goal?.setAt === shown?.setAt ? ws.goal : shown;
        const stepsDone = now ? stepsDoneAfter(now, reported, options.checkable ?? (() => false)) : 0;
        const advanced = now !== null && stepsDone > now.stepsDone;
        const sameSteps = now !== null && same(now.specs, steps);
        const refused = ws.setGoal({
          text: plan.goal,
          steps,
          reason: plan.reason,
          ...(plan.priority === undefined ? {} : { priority: plan.priority }),
          wants: plan.wants ?? [],
          watchFor: plan.watchFor ?? [],
          ifThen: (plan.ifThen ?? []).slice(0, MAX_IF_THEN),
          holdBack: heldOver(plan.holdBack ?? [], now),
          detail: (plan.detail ?? []).slice(0, MAX_DETAIL),
          expect: (plan.expect ?? []).slice(0, MAX_EXPECT),
          stepsDone: sameSteps ? stepsDone : 0,
          stepDoneAt: advanced ? (ws.state.timestamp > 0 ? ws.state.timestamp : Date.now()) : (now?.stepDoneAt ?? null),
          ...(plan.under ? { under: true } : {}),
        });
        // The goal channel gates the notes too: a plan a protected goal kept out changes nothing it holds.
        const held = Boolean(refused) && ws.goal?.protected === true;
        const notes = options.notes && (held ? { held: true } : { ...trimmed(options.notes.plan(plan.notes ?? [], plan.dropNotes ?? [])), ...(refuted.length ? { refuted } : {}), now: options.notes.list().map((n) => n.key) });
        // A routine that has earned a name is named now, once: one short question beside the plan.
        const routine = options.naming?.next() ?? null;
        let named: Record<string, unknown> | undefined;
        if (routine) {
          const given = await (planner.nameRoutine?.(routine, signal) ?? Promise.resolve(null)).catch(() => null);
          named = { routine: routine.steps, doneWhen: routine.doneWhen, ...(given ? { given } : {}), as: options.naming!.named(routine, given) };
        }
        const usage = planner.takeUsage?.() ?? null;
        // What was finished while the planner thought counts for the answer before; the planner's own count of a step finished is progress too.
        commitment?.watch(now, Date.now());
        commitment?.landed(Date.now(), advanced);
        landed = true;
        const committed = commitment && commitment.fruitless() > 1 ? { commitment: { fruitless: commitment.fruitless() - 1, restMs: Math.round(commitment.restLeft(Date.now())) } } : {};
        return { proposals: [], trace: { planner: planner.name, ...(usage ? { usage } : {}), ...committed, ...context, ...(menuState && { menuState }), situation, plan, ...(worth.length ? { worth } : {}), ...(worthShown.length ? { worthShown: worthShown.length } : {}), ...(check ? { check } : {}), ...(sentBack ? { sentBack } : {}), ...(mendedAll.length ? { mended: mendedAll } : {}), ...(woken ? { [woken.wait ? "told" : "woken"]: woken.note } : {}), ...(refused ? { goalKept: refused } : advanced ? { stepFinished: true } : {}), ...(notes ? { notes } : {}), ...(named ? { named } : {}) } };
      } finally {
        if (!landed) commitment?.landed(Date.now());
      }
    },
  };
}

/**
 * The prefrontal cortex as an area: the same planning, in the background. What it holds is said
 * again every tick: the goal as it now stands is its feedback to the areas below, and the goal's
 * `detail` is its ask of the thalamus. It makes no proposals and reports nothing upward (it is the top).
 */
export function createPrefrontalArea(options: PrefrontalOptions): Area {
  const region = createPrefrontalRegion(options);
  return {
    name: region.name,
    layer: region.layer,
    everyMs: region.everyMs,
    ...(region.timeoutMs === undefined ? {} : { timeoutMs: region.timeoutMs }),
    dueNow: (ws) => region.dueNow?.(ws) ?? false,
    input: region.name,
    async run({ ws }, signal) {
      const { trace } = await region.run(ws, signal);
      return { action: [], ...(trace ? { trace } : {}) };
    },
    holdInputs: (ws) => [ws.goal],
    hold: (ws) => ({ feedback: { goal: ws.goal }, ask: ws.goal?.detail ?? [] }),
  };
}
