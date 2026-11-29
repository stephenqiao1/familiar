// The prefrontal cortex's part of the brain report, from a tick log: the lines of what the bot
// has learned (the worth block), and the check of each plan set against what then happened to
// the steps it judged. That table says whether the check is worth switching on.
//   pnpm brain-report logs/player-....jsonl     (the PREFRONTAL section)

export interface PrefrontalTick {
  timestamp: number;
  regions: { region: string; trace?: Record<string, unknown> }[];
  skillEvents?: { skill: string; type: string; target?: string }[];
  winner?: { region: string; reason: string; action: { skill?: string } } | null;
  /** What happened to the goals set aside on this tick (the goal stack). */
  goalEvents?: { what: "set aside" | "resumed" | "dropped"; goal: string; stepsDone: number; steps: number; why: string }[];
}
interface StepCheck {
  step: number;
  skill: string;
  target?: string;
  seconds: number | null;
  chance: number | null;
  harm: number | null;
  poor?: string;
}
interface PlanTrace {
  plan?: { goal: string; steps: (string | { text: string; skill?: string; target?: string })[] };
  worth?: string[];
  /** How many of the lines the planner was shown (left out: none). */
  worthShown?: number;
  check?: { steps: StepCheck[]; overall: string; poor?: string };
  goalKept?: string;
  /** The plan was sent back once: why, the first answer, and whether the second was still poor (or the second try failed or was skipped). */
  sentBack?: { why: string; first?: { goal: string; steps: unknown[] }; stillPoor?: string; failed?: string; skipped?: string };
}
interface MotorTrace {
  step?: { index: number };
  advanced?: { step: number };
  stuck?: { step: number; why: string };
}

const trace = <T>(t: PrefrontalTick, region: string) => (t.regions.find((r) => r.region === region)?.trace ?? {}) as T;
const stepsKey = (plan: NonNullable<PlanTrace["plan"]>) => JSON.stringify(plan.steps.map((s) => (typeof s === "string" ? s : [s.skill, s.target, s.text])));

/** One judged step of a plan that was set, and what became of it while that plan's steps stood. */
export interface Judged extends StepCheck {
  at: number;
  goal: string;
  /** "failed": its skill failed while it was the step under way; "stuck": the motor area reported it stuck; "finished"; "not reached": the steps changed first. */
  outcome: "failed" | "stuck" | "finished" | "not reached";
  /** The plan was the second answer after the first was sent back. */
  secondTry: boolean;
}

/** Every judged step, once for each stretch in which the plan's steps stayed the same, with its outcome. */
export function judgedSteps(ticks: PrefrontalTick[]): Judged[] {
  const plans = ticks.flatMap((t, index) => ((p) => (p.plan && !p.goalKept ? [{ index, at: t.timestamp, plan: p.plan, check: p.check, secondTry: p.sentBack?.first !== undefined }] : []))(trace<PlanTrace>(t, "prefrontal")));
  const judged: Judged[] = [];
  plans.forEach((made, i) => {
    // The same steps planned again are the same plan still standing.
    if (!made.check || (i > 0 && stepsKey(plans[i - 1]!.plan) === stepsKey(made.plan))) return;
    const next = plans.slice(i + 1).find((p) => stepsKey(p.plan) !== stepsKey(made.plan));
    const stood = ticks.slice(made.index, next?.index ?? ticks.length);
    for (const check of made.check.steps) {
      const under = stood.filter((t) => trace<MotorTrace>(t, "motor").step?.index === check.step);
      const outcome = stood.some((t) => trace<MotorTrace>(t, "motor").stuck?.step === check.step)
        ? "stuck"
        : under.some((t) => (t.skillEvents ?? []).some((e) => e.type === "failed" && e.skill === check.skill))
          ? "failed"
          : stood.some((t) => trace<MotorTrace>(t, "motor").advanced?.step === check.step)
            ? "finished"
            : "not reached";
      judged.push({ ...check, at: made.at, goal: made.plan.goal, outcome, secondTry: made.secondTry });
    }
  });
  return judged;
}

const share = (part: number, whole: number) => (whole ? `${part} of ${whole} (${Math.round((100 * part) / whole)}%)` : "none");

/** Plans sent back, and how the second try did. */
function sentBackLines(plans: PlanTrace[], judged: Judged[]): string[] {
  const sent = plans.filter((p) => p.sentBack);
  if (!sent.length) return ["  plans sent back: none"];
  const second = sent.filter((p) => p.sentBack!.first);
  const changed = second.filter((p) => !p.sentBack!.stillPoor);
  const steps = judged.filter((j) => j.secondTry);
  const count = (outcome: Judged["outcome"]) => steps.filter((j) => j.outcome === outcome).length;
  return [
    `  plans sent back: ${sent.length} of ${plans.length}; second answer no longer poor: ${changed.length}, still poor (set all the same): ${second.length - changed.length}; second try failed: ${sent.filter((p) => p.sentBack!.failed).length}, not asked again (heard already, or no time): ${sent.filter((p) => p.sentBack!.skipped).length}`,
    `  the second answers' steps: ${steps.length} judged; finished ${count("finished")}, failed ${count("failed")}, stuck ${count("stuck")}, not reached ${count("not reached")}`,
    ...sent.slice(0, 6).map((p) => `    sent back: ${p.sentBack!.why} -> ${p.sentBack!.first ? `"${p.plan!.goal.slice(0, 60)}"${p.sentBack!.stillPoor ? " (still poor)" : ""}` : (p.sentBack!.failed ?? p.sentBack!.skipped)}`),
  ];
}

/** The goal stack: goals set aside, resumed and dropped. */
function stackLines(ticks: PrefrontalTick[]): string[] {
  const events = ticks.flatMap((t) => t.goalEvents ?? []);
  if (!events.length) return ["  goals set aside: none"];
  const count = (what: string) => events.filter((e) => e.what === what).length;
  return [
    `  goals set aside: ${count("set aside")}; resumed: ${count("resumed")}; dropped: ${count("dropped")}`,
    ...events.slice(0, 8).map((e) => `    ${e.what}: "${e.goal.slice(0, 50)}" at step ${Math.min(e.stepsDone + 1, Math.max(e.steps, 1))} of ${e.steps} (${e.why.slice(0, 70)})`),
  ];
}

/** The veto: choices the "held-back" term changed (the winner's reason names it). */
function vetoLines(ticks: PrefrontalTick[]): string[] {
  const changed = ticks.filter((t) => /decided by [^;]*held-back/.test(t.winner?.reason ?? ""));
  if (!changed.length) return ["  choices the veto changed: none"];
  const by = [...changed.reduce((m, t) => m.set(`${t.winner!.action.skill ?? "?"} (${t.winner!.region})`, (m.get(`${t.winner!.action.skill ?? "?"} (${t.winner!.region})`) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);
  return [`  choices the veto changed: ${changed.length} ticks; what won in its place: ${by.map(([k, n]) => `${k} x${n}`).join(", ")}`];
}

export function prefrontalReport(ticks: PrefrontalTick[]): string[] {
  const plans = ticks.map((t) => trace<PlanTrace>(t, "prefrontal")).filter((p) => p.plan);
  if (!plans.length) return ["  no plans in this log"];
  const withWorth = plans.filter((p) => p.worth?.length);
  const blocks = [...new Set(withWorth.map((p) => p.worth!.join("\n")))];
  const checked = plans.filter((p) => p.check);
  const poorPlans = checked.filter((p) => p.check!.poor);
  const judged = judgedSteps(ticks);
  const wrong = (list: Judged[]) => list.filter((j) => j.outcome === "failed" || j.outcome === "stuck");
  const reached = (list: Judged[]) => list.filter((j) => j.outcome !== "not reached");
  const [poor, fine] = [judged.filter((j) => j.poor), judged.filter((j) => !j.poor)];
  const row = (name: string, list: Judged[]) => `  ${name.padEnd(28)}| ${String(list.length).padStart(5)} | ${String(reached(list).length).padStart(7)} | ${share(wrong(list).length, reached(list).length).padEnd(16)} | ${reached(list).filter((j) => j.outcome === "finished").length}`;
  return [
    `  plans: ${plans.length}; with something learned to say: ${withWorth.length} (${blocks.length} different blocks, ${withWorth.length ? (withWorth.reduce((n, p) => n + p.worth!.length, 0) / withWorth.length).toFixed(1) : 0} lines and ${withWorth.length ? Math.round(withWorth.reduce((n, p) => n + p.worth!.join("\n").length, 0) / withWorth.length) : 0} characters on average); shown to the planner in ${plans.filter((p) => p.worthShown).length} of them`,
    `  plans with a step to check: ${checked.length}; with a step the check thought poor: ${poorPlans.length}`,
    "  The check against what happened (each judged step once while its plan's steps stood):",
    `  ${"".padEnd(28)}| steps | reached | failed or stuck  | finished`,
    row("steps the check thought poor", poor),
    row("steps it did not", fine),
    ...sentBackLines(plans, judged),
    ...stackLines(ticks),
    ...vetoLines(ticks),
    ...poor.slice(0, 8).map((j) => `    poor: step ${j.step + 1} ${j.skill}${j.target ? ` at ${j.target}` : ""} (${j.poor}; chance ${j.chance === null ? "unknown" : j.chance.toFixed(2)}) of "${j.goal.slice(0, 50)}": ${j.outcome}`),
    ...wrong(fine).slice(0, 8).map((j) => `    missed: step ${j.step + 1} ${j.skill}${j.target ? ` at ${j.target}` : ""} (chance ${j.chance === null ? "unknown" : j.chance.toFixed(2)}) of "${j.goal.slice(0, 50)}": ${j.outcome}`),
  ];
}
