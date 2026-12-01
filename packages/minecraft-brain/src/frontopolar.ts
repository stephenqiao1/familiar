import type { Goal, Skill, Workspace } from "@familiar/contracts";
import type { Conditions } from "@familiar/neocortex";
import { BAD_SURPRISE_SIGNAL, DOPAMINE_SIGNAL, skillValue, type Scorebook } from "@familiar/neuromodulators";
import { LARGE_MISMATCH, MISMATCH_SIGNAL } from "@familiar/region-cerebellum";
import type { AlternativeOption, FrontopolarOptions, OngoingCourse, ReliabilityEvidence } from "@familiar/region-frontopolar";
import { UNEXPECTED_SIGNAL } from "@familiar/region-sensory";
import { thingsInView } from "./cues.js";
import { situationOf } from "./situation-labels.js";

/** Minimum runs in the scorebook before an unchosen skill counts as a trusted alternative. */
export const TRUSTED_ALTERNATIVE_RUNS = 3;

export interface PlayerFrontopolarParts<Ctx> {
  skills: readonly Skill<Ctx>[];
  ctx: Ctx;
  scorebook: Scorebook;
  conditions?: Conditions;
  /** Stuck step reader from the motor area (`ws.cortex.motor.up.stuck`), if any. */
  stuckStep?(ws: Workspace): { step: number; text: string; at: number } | null;
  /** Striatum disagreement counter (`striatum.counts().wrong`), if a striatum is wired. */
  habitWrongCount?(): number;
  /** Cerebellum mismatch strength (`cerebellum.mismatch`). Default: 0. */
  mismatch?: number;
  /** Asleep or upper-layers paused. Default: false. */
  paused?(ws: Workspace): boolean;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/**
 * Translates Minecraft skills, scorebook values, conditions, striatum supervision and cortical
 * step events into the game-free inputs of `@familiar/region-frontopolar`.
 */
export function playerFrontopolar<Ctx>(parts: PlayerFrontopolarParts<Ctx>): Omit<FrontopolarOptions, "settings" | "readBy"> {
  const { skills, ctx, scorebook, mismatch = 0 } = parts;
  const find = (name: string) => skills.find((s) => s.name === name);
  const level = (ws: Workspace, signal: string, otherwise = 0) => ws.signals[signal]?.value ?? otherwise;

  let lastEventKey = "";
  let lastWrong = parts.habitWrongCount?.() ?? 0;
  let lastGoalKey = "";
  let lastStepsDone = 0;
  let lastStuckAt = -Infinity;

  const responseProblem = (name: string): string | null => {
    const skill = find(name);
    if (!skill) return "unknown skill";
    if (skill.reflexOnly) return "reflex-only skill";
    return skill.primitive ? "a primitive, not a skill" : null;
  };

  return {
    done: (goal: Goal, ws: Workspace) => parts.conditions?.parse(goal.doneWhen)?.holds(ws) ?? null,
    thingsOf: (ws) => thingsInView(ws.state),
    responseProblem,
    acceptsTarget: (name, target) => find(name)?.canRun(ctx, target) ?? false,
    canStart: (name) => find(name)?.canRun(ctx) ?? false,
    ...(parts.paused ? { paused: parts.paused } : {}),

    ongoing(ws): OngoingCourse {
      const goal = ws.goal;
      const sit = situationOf(ws.state);
      const da = level(ws, DOPAMINE_SIGNAL, 0.5);
      const activeSkill = goal?.specs[goal.stepsDone]?.skill ?? ws.current?.skill;
      const learned = activeSkill ? skillValue(scorebook.get(sit, activeSkill), da) : 0;
      if (!goal) {
        return { label: ws.current?.skill ?? null, value: clamp01(0.25 + 0.25 * learned), since: ws.current?.startedAt ?? 0 };
      }
      return {
        label: goal.text,
        value: clamp01(goal.priority + 0.2 * learned),
        since: Math.max(goal.setAt, goal.stepDoneAt ?? goal.setAt),
        ...(goal.protected ? { protected: true } : {}),
      };
    },

    alternatives(ws): AlternativeOption[] {
      if (ws.goal?.protected) return [];
      const out: AlternativeOption[] = [];
      const inView = thingsInView(ws.state);
      const seenKinds = new Set(inView.map((t) => t.kind));

      // 1. Paused goals on the stack whose next step can run right here or whose watched kind is in view
      for (const paused of ws.goals.slice(1)) {
        const nextStep = paused.specs[paused.stepsDone];
        const stepReady = nextStep?.skill !== undefined && (find(nextStep.skill)?.canRun(ctx, nextStep.target) ?? false);
        const cueHere = paused.watchFor.some((k) => seenKinds.has(k));
        if (stepReady || cueHere) {
          out.push({
            label: `resumable goal "${paused.text}"`,
            value: clamp01(paused.priority + (cueHere ? 0.2 : 0.1)),
          });
        }
      }

      // 2. Proven high-payoff unchosen skills that can run right now
      const sit = situationOf(ws.state);
      const da = level(ws, DOPAMINE_SIGNAL, 0.5);
      const activeSkill = ws.goal?.specs[ws.goal.stepsDone]?.skill ?? ws.current?.skill;
      const topWant = Math.max(0, ...Object.values(ws.wants));
      for (const skill of skills) {
        if (skill.primitive || skill.reflexOnly || skill.parts?.length === 0 || skill.name === activeSkill) continue;
        const entry = scorebook.get(sit, skill.name);
        if (entry.runs < TRUSTED_ALTERNATIVE_RUNS || entry.expected <= 0.15) continue;
        if (!skill.canRun(ctx)) continue;
        const val = skillValue(entry, da);
        out.push({
          label: `ability "${skill.name}"`,
          value: clamp01(0.45 + 0.45 * val + 0.15 * topWant),
        });
      }
      return out;
    },

    evidence(ws): ReliabilityEvidence {
      let habitOutcome: boolean | null = null;
      let planOutcome: boolean | null = null;

      // Did the striatum disagree with instinct when supervised?
      const wrongNow = parts.habitWrongCount?.() ?? lastWrong;
      if (wrongNow > lastWrong) {
        habitOutcome = false;
      }
      lastWrong = wrongNow;

      // Latest finished/failed skill event started by the striatum
      const latest = ws.recentEvents.at(-1);
      if (latest) {
        const key = `${latest.timestamp}:${latest.skill}:${latest.type}:${latest.by ?? ""}`;
        if (key !== lastEventKey) {
          lastEventKey = key;
          if (latest.by === "striatum" && latest.type !== "started" && latest.type !== "interrupted") {
            const bad = latest.type === "failed" || level(ws, BAD_SURPRISE_SIGNAL) > 0.2 || mismatch * level(ws, MISMATCH_SIGNAL) >= LARGE_MISMATCH;
            habitOutcome = !bad;
          }
        }
      }

      // Deliberate step progress vs stuck step on the standing goal
      const goal = ws.goal;
      const goalKey = goal ? `${goal.setAt}:${goal.text}` : "";
      if (goalKey !== lastGoalKey) {
        lastGoalKey = goalKey;
        lastStepsDone = goal?.stepsDone ?? 0;
      } else if (goal && goal.stepsDone > lastStepsDone) {
        planOutcome = true;
        lastStepsDone = goal.stepsDone;
      }

      const stuck = parts.stuckStep?.(ws) ?? null;
      if (stuck && stuck.at > lastStuckAt) {
        lastStuckAt = stuck.at;
        planOutcome = false;
      }

      const surprise = clamp01(Math.max(level(ws, UNEXPECTED_SIGNAL), mismatch * level(ws, MISMATCH_SIGNAL)));
      return { habitOutcome, planOutcome, surprise };
    },
  };
}
