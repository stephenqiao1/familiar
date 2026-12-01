import type { SkillEvent, Step } from "@familiar/contracts";

// What the motor area keeps about the step under way: how long it has been at it, and how often
// its skill has failed. Kept apart from the area so the three ways of being stuck can be read
// (and tested) on their own.

/** A step is stuck once its skill has failed this many times. */
export const MOST_FAILS = 3;
/** A step is stuck once its skill has run this many times its usual time. */
export const TIMES_USUAL = 3;
/** A step already reported stuck is reported again no sooner than this, however fast it fails: the planner needs time to answer. */
export const REPORT_AGAIN_MS = 30_000;
/** The usual time taken for a skill nothing has learned about yet, in ms. */
export const UNLEARNED_MS = 30_000;

/** A step is stuck once its skill has ended at once this many times in a row (done or failed) with the step still not finished. */
export const MOST_ENDS = 5;
/** A run that ends sooner than this after it started did nothing worth the name: the step is going round in circles. A longer run is work (a step can take many runs). */
export const QUICK_END_MS = 1000;
/** After its skill ends with the step not finished, the step is offered again only after a wait: this long the first time, doubling each time in a row, up to the most. */
export const RETRY_MS = { first: 500, most: 8000 };

/** How long a step waits before its skill is offered again, after `ends` ends in a row that left it unfinished. */
export const retryWait = (ends: number): number => (ends <= 0 ? 0 : Math.min(RETRY_MS.most, RETRY_MS.first * 2 ** (ends - 1)));

export interface StepRun {
  /** Which step this is: its place in the goal and everything it says. */
  key: string;
  /** When the clock last started: the step began, its skill last started or ended, or it was last reported stuck. */
  since: number;
  fails: number;
  /** Why its skill last failed. */
  failedWith?: string;
  /** Events up to this time have been counted. */
  seenTo: number;
  /** How many times in a row its skill has ended at once (done or failed, within `QUICK_END_MS` of starting) with the step still not finished, and when it last did. Left out: none yet. */
  ends?: number;
  endedAt?: number;
  /** When its skill last started, for telling a run that ended at once. */
  startedAt?: number;
}

export const keyOf = (index: number, step: Step) => `${index}|${JSON.stringify(step)}`;

export const begin = (key: string, now: number): StepRun => ({ key, since: now, fails: 0, seenTo: now });

/** The run with the step's skill events since last time counted: a failure adds one, and a start or an end restarts the clock. */
export function counted(run: StepRun, step: Step, events: readonly SkillEvent[]): StepRun {
  const fresh = events.filter((e) => e.timestamp > run.seenTo && e.skill === step.skill && !e.alongside);
  if (!fresh.length) return run;
  const failed = fresh.filter((e) => e.type === "failed");
  const failedWith = failed.at(-1)?.reason ?? run.failedWith;
  const last = fresh.at(-1)!.timestamp;
  // Ends that leave the step unfinished (it is still the step under way). A run that ended at once, done or failed, got nowhere;
  // one that ran a while was work, and starts the count again. One cut short from outside says nothing either way.
  let { ends, endedAt, startedAt } = run;
  for (const e of fresh) {
    if (e.type === "started") startedAt = e.timestamp;
    else if (e.type === "interrupted") startedAt = undefined;
    else if (e.type === "done" || e.type === "failed") {
      const quick = startedAt === undefined ? e.type === "failed" : e.timestamp - startedAt < QUICK_END_MS;
      [ends, endedAt] = quick ? [(ends ?? 0) + 1, e.timestamp] : [0, undefined];
      startedAt = undefined;
    }
  }
  const { ends: _e, endedAt: _a, startedAt: _s, ...rest } = run;
  return { ...rest, fails: run.fails + failed.length, ...(failedWith === undefined ? {} : { failedWith }), since: Math.max(run.since, last), seenTo: last, ...(ends ? { ends, endedAt: endedAt! } : {}), ...(startedAt === undefined ? {} : { startedAt }) };
}

/**
 * Why the step is stuck, or null: its "give up when" is true; its skill has failed three times;
 * its skill has ended five times in a row and the step is still not finished (it goes round in
 * circles); its skill has run three times its usual time; or its skill has not got to run at all
 * for that long (it cannot start, or something else keeps winning). While the step waits to be
 * offered again (`waiting`), not getting to run is no sign of anything. The usual time is the learned one, or
 * 30 s while none is learned. A skill that only rests (it uses no part of the body: waiting) is
 * never judged by time while it runs: waiting has no usual length.
 */
export function stuckWhy(run: StepRun, skill: string | null, now: number, facts: { giveUp: string | null; usualMs: number | null; running: boolean; rests?: boolean; waiting?: boolean }): string | null {
  if (facts.giveUp !== null) return `give up when: ${facts.giveUp}`;
  if (!skill) return null;
  if (run.fails >= MOST_FAILS) return `${skill} failed ${run.fails} times${run.failedWith ? ` (${run.failedWith})` : ""}`;
  if ((run.ends ?? 0) >= MOST_ENDS) return `${skill} has ended at once ${run.ends} times and the step is still not finished`;
  if ((facts.running && facts.rests) || (!facts.running && facts.waiting)) return null;
  const usual = facts.usualMs ?? UNLEARNED_MS;
  const spent = now - run.since;
  if (spent <= TIMES_USUAL * usual) return null;
  const seconds = `${Math.round(spent / 1000)} s`;
  return facts.running ? `${skill} has run ${seconds}, over ${TIMES_USUAL} times its usual ${Math.round(usual / 100) / 10} s` : `${skill} has not got to run for ${seconds}`;
}
