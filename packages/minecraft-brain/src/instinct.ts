import type { Answer, Feedback, Goal, Proposal, Question, Skill, SkillCheck, Workspace } from "@familiar/contracts";
import { NORADRENALINE, PLANNER_OFFLINE_SIGNAL, PLANNER_WEIGHT_SIGNAL } from "@familiar/neuromodulators";
import { actionProposal, buildActionQuestion, buildTargetQuestion } from "@familiar/region-instinct";
import { PLAYER_CONTEXT, playerQuestions } from "./player-questions.js";
import { menuSkills } from "@familiar/minecraft";
import { activePlan } from "./work.js";
import { actionMenu } from "./decision-menu.js";
import { thingsInView } from "./cues.js";
import { minecraftDataOf } from "./read-state.js";

/** What the instinct region needs from the player (everything but the engine). */
export interface PlayerInstinct {
  /** `feedback`: what the area above says (the goal it holds). With none, the goal is read from the workspace. */
  questions(ws: Workspace, feedback?: Feedback | null): Question[];
  toProposals(answers: Answer[], ws: Workspace): Proposal[];
}

/** The name the instinct region reads its view under. */
const INSTINCT = "instinct";
/** Below this weight the planner's goal is passed on as less important than staying safe. */
const GOAL_COUNTS_FULLY = 0.75;
/** With options widened, this many of the engine's options are proposed, down to this probability. */
const WIDE = { maxOptions: 5, minProbability: 0.05 };
/** Narrowed (frazzled): only this many, and only likely ones. */
const NARROW = { maxOptions: 2, minProbability: 0.2 };

/**
 * The player's questions each tick: the usual set, with the current goal (if any) added to the
 * next_action context, as far as the planner's weight allows. The next_action answers become the
 * proposals; `widen` says when to offer more of them (e.g. when search is high), and `narrow`
 * when to offer fewer (too wound up to think widely); narrow wins. Reflex-only
 * skills are never on the menu, nor those only done for a purpose (`deliberate`), and primitives only with `showPrimitives`.
 */
export function playerInstinct<Ctx>(skills: Skill<Ctx>[], ctx: Ctx, widen: (ws: Workspace) => boolean = () => false, showPrimitives = false, narrow: (ws: Workspace) => boolean = () => false, check?: SkillCheck<Ctx>): PlayerInstinct {
  // The menu is read afresh each time: a skill the bot saves for itself is on it from then on.
  const menuNow = () => menuSkills(skills, showPrimitives).filter((s) => !s.deliberate);
  const acceptsTarget = (name: string, target: string) => {
    const skill = skills.find(s => s.name === name);
    if (skill?.canRun(ctx, target)) return true;
    return skill?.strictTarget ? "reject" as const : false;
  };
  return {
    questions(ws, feedback) {
      // Jev is asked about what it is told (the thalamus's view), and offered only targets in it.
      const told = ws.view(INSTINCT);
      if (!minecraftDataOf(told)) return [];
      const menu = menuNow();
      const goal = feedback ? feedback.goal : ws.goal;
      return playerQuestions({
        nextAction: buildActionQuestion(
          menu,
          ctx,
          withCloserLook(withGoal(withNeeds(PLAYER_CONTEXT, ws, minecraftDataOf(told)?.self.health !== undefined), ws, goal, feedback?.step?.text), ws),
          ws.current?.skill,
          check,
          (ready) => actionMenu(ready, ws, goal, widen(ws)),
        ),
        target: buildTargetQuestion(thingsInView(told).map((t) => t.id)),
      }, menu.some((s) => s.name === "return_to_base"));
    },
    toProposals: (answers, ws) => actionProposal(answers, { acceptsTarget, ...(narrow(ws) ? NARROW : widen(ws) ? WIDE : {}) }),
  };
}

/** Appends pressing hypothalamic drives so subcortical instinct acts on unmet Survival needs even before a cortical plan arrives. */
export function withNeeds(context: string, ws: Workspace, numbers = true): string {
  const readings = (ws.needs?.readings ?? []).filter((r) => r.pressing >= 0.25 && r.name !== "novelty");
  if (readings.length === 0) return context;
  const summary = [...readings]
    .sort((a, b) => b.pressing - a.pressing)
    .slice(0, 4)
    .map((r) => numbers ? `${r.name} (${r.pressing.toFixed(2)})` : r.name)
    .join(", ");
  return `${context}\nPressing needs: ${summary}.`;
}

/** The context, plus one line when the eye has been caught by something small on the ground that is worth a closer look (the colliculus's lean). */
export function withCloserLook(context: string, ws: Workspace): string {
  const seen = ws.attended;
  return seen?.lean === "approach" && !ws.needs?.desperate ? `${context}\nSomething small and slow is moving on the ground close by (${seen.kind}, ${seen.id}). Consider a closer look.` : context;
}

/**
 * The context, plus the current goal and its steps. Alarm can take the planner out of charge: its
 * goal is then marked less important, or left out while the planner is offline. A goal the alarm
 * system set itself (a retreat) always counts fully. `focus` is the step the area above leaves to
 * instinct right now (the motor area passes down a step that names no skill): it is said last.
 */
export function withGoal(context: string, ws: Workspace, goal: Goal | null = ws.goal, focus?: string): string {
  goal = activePlan(goal);
  if (!goal) return context;
  const ownGoal = goal.setBy === NORADRENALINE;
  const weight = ownGoal ? 1 : (ws.signals[PLANNER_WEIGHT_SIGNAL]?.value ?? 1);
  if (!ownGoal && (ws.signals[PLANNER_OFFLINE_SIGNAL]?.value ?? 0) > 0) return context;
  const remaining = goal.steps.slice(goal.stepsDone, goal.stepsDone + 2);
  const steps = remaining.length && !focus ? ` Steps: ${remaining.join("; ")}.` : "";
  const label = weight < GOAL_COUNTS_FULLY ? "Current goal (less important right now than staying safe)" : "Current goal";
  return `${context}\n${label}: ${goal.text}${steps}${focus ? `\nThe step to do now: ${focus}` : ""}`;
}
