import type { Answer, DecisionEngine, Feedback, Proposal, Question, Region, RegionOutput, Workspace } from "@familiar/contracts";
import type { Area } from "@familiar/neocortex";
import { actionFor, type TargetCheck } from "./answers-to-action.js";
import { ACTION_QUESTION_ID } from "./questions/build-action-question.js";

export interface InstinctOptions {
  /** What answers the questions (Jev, echo, ...). */
  engine: DecisionEngine;
  /** The questions to ask this tick, shaped by the workspace and by what the area above says (the goal). Run as a plain region, it is told nothing. */
  questions(ws: Workspace, feedback?: Feedback | null): Question[];
  /** Turns the answers into proposals. Default: `actionProposal` with no target check. */
  toProposals?(answers: Answer[], ws: Workspace): Proposal[];
  /** True to skip this tick without asking the engine (e.g. while asleep). Default: never. */
  paused?(ws: Workspace): boolean;
  /** Optional: true for non-motor rest skills (e.g. `idle` with `parts: []`). When the action menu contains only rest, skips the engine call and emits no proposals so subcortical drives can act unopposed. */
  rests?(skill: string): boolean;
  /** Default: "instinct". */
  name?: string;
  /** Default: 1. */
  layer?: number;
  /** Default: none (the engine's own timeout applies). */
  timeoutMs?: number;
}

/**
 * The fast-intuition region: every tick, asks a decision engine a set of questions about the
 * workspace. Every noul and score answer is shared as a signal named after its question
 * (scores scaled to 0..1), so other regions can read e.g. `in_danger`. The trace keeps the
 * questions, answers and engine time.
 */
export function createInstinctRegion(options: InstinctOptions): Region {
  const { name = "instinct", layer = 1, timeoutMs } = options;
  return { name, layer, everyMs: 0, ...(timeoutMs === undefined ? {} : { timeoutMs }), run: (ws, signal) => ask(options, ws, undefined, signal) };
}

/**
 * Instinct as an area of the cortex: the same questions and proposals, with the goal read from
 * the feedback of the area above it. It reports nothing upward and asks the thalamus for nothing.
 */
export function createInstinctArea(options: InstinctOptions): Area {
  const { name = "instinct", layer = 1, timeoutMs } = options;
  return {
    name,
    layer,
    everyMs: 0,
    ...(timeoutMs === undefined ? {} : { timeoutMs }),
    input: name,
    async run({ ws, feedback }, signal) {
      const { proposals, trace } = await ask(options, ws, feedback, signal);
      return { action: proposals, ...(trace ? { trace } : {}) };
    },
  };
}

async function ask(options: InstinctOptions, ws: Workspace, feedback?: Feedback | null, signal?: AbortSignal): Promise<RegionOutput> {
  const { engine, questions, toProposals = (answers) => actionProposal(answers), name = "instinct" } = options;
  if (options.paused?.(ws)) return { proposals: [], trace: { paused: true } };
  if (engine.coolingDown?.()) return { proposals: [], trace: { paused: true, skipped: "provider cooldown" } };
  const asked = questions(ws, feedback);
  const actionQ = asked.find((q) => q.kind === "choice" && q.id === ACTION_QUESTION_ID);
  if (options.rests && actionQ?.kind === "choice" && actionQ.options.length > 0 && actionQ.options.every((s) => options.rests!(s))) {
    return { proposals: [], trace: { skipped: "rest-only menu", options: actionQ.options } };
  }
  const started = performance.now();
  // The engine is shown what this reader is told (the thalamus's view), not the full state.
  const answers = await engine.decide(ws.view(name), asked, signal);
  const timing = engine.lastTiming?.();
  const engineMs = timing?.totalMs ?? performance.now() - started;
  shareSignals(ws, asked, answers);
  return { proposals: seconding(toProposals(answers, ws), feedback?.inHand), trace: { engine: engine.name, engineMs, ...(timing?.usage && { engineUsage: timing.usage }), questions: asked, answers } };
}

/**
 * The proposals, with any that choose the skill the area above has in hand turned into that very
 * action: the area below seconds what is being done and does not do its own version of it (the
 * same skill at another target would cut the one in hand short, tick after tick). A choice of
 * another skill stands as it is.
 */
export function seconding(proposals: Proposal[], inHand: Feedback["inHand"]): Proposal[] {
  if (!inHand) return proposals;
  const out: Proposal[] = [];
  for (const p of proposals) {
    const same = "skill" in p.action && p.action.skill === inHand.skill;
    if (same && out.some((o) => "skill" in o.action && o.action.skill === inHand.skill)) continue;
    out.push(same ? { ...p, action: { ...inHand }, reason: `${p.reason}; seconding what is in hand` } : p);
  }
  return out;
}

export interface ActionProposalOptions {
  /** Check the shared target separately for each candidate skill. */
  acceptsTarget?: TargetCheck;
  /** Urgency given at probability 1. Keeping it below 1 leaves room for reflexes. Default: 0.8. */
  maxUrgency?: number;
  /** Most options to propose. Default: 3. */
  maxOptions?: number;
  /** Options less likely than this are left out. Default: 0.1. */
  minProbability?: number;
}

/**
 * The engine's most likely next_action options (and the target, for skills that accept it), one
 * proposal each, with urgency = probability × maxUrgency. Offering a few options, not just the
 * top one, lets the arbiter weigh them. None if next_action wasn't answered.
 */
export function actionProposal(answers: Answer[], options: ActionProposalOptions = {}): Proposal[] {
  const { acceptsTarget, maxUrgency = 0.8, maxOptions = 3, minProbability = 0.1 } = options;
  const choice = answers.find((a) => a.kind === "choice" && a.id === ACTION_QUESTION_ID);
  if (choice?.kind !== "choice") return [];
  const ranked = Object.entries(choice.probabilities)
    .filter(([, p]) => p >= minProbability)
    .sort(([, a], [, b]) => b - a);
  const proposals: Proposal[] = [];
  for (const [skill, p] of ranked) {
    if (proposals.length >= maxOptions) break;
    const action = actionFor(skill, answers, acceptsTarget);
    if (!action) continue;
    proposals.push({
      action,
      urgency: p * maxUrgency,
      reason: `${skill === choice.choice ? "chose" : "option"} ${skill} (p=${p.toFixed(2)}, conf=${choice.confidence.toFixed(2)})`,
    });
  }
  return proposals;
}

function shareSignals(ws: Workspace, questions: Question[], answers: Answer[]): void {
  for (const answer of answers) {
    if (answer.kind === "noul") ws.setSignal(answer.id, answer.value);
    if (answer.kind === "score") {
      const q = questions.find((x) => x.id === answer.id);
      if (q?.kind === "score" && q.max > q.min) ws.setSignal(answer.id, (answer.score - q.min) / (q.max - q.min));
    }
  }
}
