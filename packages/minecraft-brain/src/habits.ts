import type { Skill, SkillCheck, Workspace } from "@familiar/contracts";
import { createStriatum, type Habits, type SelectionSettings, type Striatum } from "@familiar/basal-ganglia";
import { thingsInView } from "./cues.js";
import { surprised } from "./focus.js";
import { activePlan, remainingWork } from "./work.js";
import { routineProblem } from "./conditions.js";
import { minecraftDataOf } from "./read-state.js";
import { needsNow } from "./needs.js";
import { situationOf } from "./situation-labels.js";
import { aimAt, BAD_SURPRISE_SIGNAL, INTERRUPT_SIGNAL, REWARD_SIGNAL } from "@familiar/neuromodulators";
import { lapsed, ORIENTING_SIGNAL, THREAT_SIGNAL } from "@familiar/region-brainstem";
import { LARGE_MISMATCH, MISMATCH_SIGNAL } from "@familiar/region-cerebellum";
import { DELIBERATE_SIGNAL, DELIBERATE_YIELDS_AT } from "@familiar/region-frontopolar";

/** A threat this pressing ("seen") or worse is no moment for a habit. */
const THREAT_SEEN = 0.5;
/** Something that stood out this strongly is no moment for a habit. */
const STRIKING = 0.5;
/** A run that paid this much less than expected is a bad surprise. */
const BAD_SURPRISE = 0.2;

/**
 * The player's striatum: habits by the scorebook's situation, aimed the way the scorebook files
 * things (this chest, or any cow), and never used while something notable is going on.
 */
/** Trouble at or above this breaks a habit. */
export const HABIT_YIELDS_AT = 0.3;

export function createPlayerStriatum<Ctx>(parts: {
  habits: Habits;
  selection: SelectionSettings;
  skills: readonly Skill<Ctx>[];
  check: SkillCheck<Ctx>;
  inhibited?: (skill: string, target: string | undefined, ws: Workspace) => boolean;
  log?: (line: string) => void;
  mismatch?: number;
  trouble?: number;
  deliberate?: number;
}): Striatum {
  const level = (ws: Workspace, signal: string, otherwise = 0) => ws.signals[signal]?.value ?? otherwise;
  const canHabit = (name: string) => {
    const skill = parts.skills.find((s) => s.name === name);
    // Procedural motor habits require a non-risky skill that uses body parts (`parts: []` is tonic rest, never a habit).
    return !!skill && !skill.risky && skill.parts?.length !== 0;
  };
  // Whether the bot's predictions hold, read the way focus reads it (the focus level itself is also up in an unfamiliar place, which is no reason to drop a habit).
  const failing = surprised();
  return createStriatum({
    habits: parts.habits,
    strength: parts.selection.habits,
    blind: parts.selection.habit.blind,
    situationOf: (ws) => situationOf(ws.state),
    // A thing that stays put is remembered as itself; one that moves, as its kind; anything else as the target it is.
    aimOf(target, ws) {
      const seen = thingsInView(ws.state).find((t) => t.id === target);
      const aim = seen && aimAt(seen);
      return aim ? (aim.id ? `id:${aim.id}` : `kind:${aim.kind}`) : `=${target}`;
    },
    targetFor(aim, ws) {
      if (!aim.startsWith("kind:")) return aim.startsWith("id:") ? aim.slice(3) : aim.slice(1);
      return thingsInView(ws.state).find((t) => t.kind === aim.slice(5))?.id ?? null;
    },
    canHabit,
    // Pausing instinct precedes arbitration. A later veto alone would
    // leave the bot without a fresh choice until the supervision timer.
    blocked(name, target, ws) {
      const skill = parts.skills.find(s => s.name === name);
      if (!skill) return "skill unavailable";
      const goal = activePlan(ws.goal);
      const step = goal?.specs[goal.stepsDone];
      if (step?.skill && (step.skill !== name || (step.target && step.target !== target))) return "different plan step";
      if (skill.deliberate && step?.skill !== name) return "no matching plan step";
      if (goal?.holdBack.some(h => h.name === name && !lapsed(h, goal, ws.state.timestamp))) return "goal restraint";
      if (step && routineProblem(skill.routine, step.doneWhen, minecraftDataOf(ws.state)?.self.inventory)) return "incompatible outcome";
      if (remainingWork(skill, target, ws) === 0) return "work complete";
      if (parts.inhibited?.(name, target, ws)) return "recently failed";
      try {
        return parts.check(skill, target) ? null : "cannot start";
      } catch {
        return "skill check failed";
      }
    },
    progressing: (ws) => level(ws, REWARD_SIGNAL) > 0,
    notable(ws) {
      const notHolding = failing.read(ws, ws.state.timestamp) > 0;
      if (level(ws, INTERRUPT_SIGNAL) > 0 || minecraftDataOf(ws.state)?.nearby.spoken?.length) return "interruption";
      if ((ws.needs?.readings ?? needsNow(ws)).some((r) => r.kind === "safety" && r.pressing > 0)) return "a safety need presses";
      if (level(ws, THREAT_SIGNAL) >= THREAT_SEEN) return "a threat is in view";
      if (level(ws, ORIENTING_SIGNAL) >= STRIKING) return "something striking just happened";
      // A movement just came out far from what the cerebellum predicted: the habit gives way to a fresh look.
      if ((parts.mismatch ?? 0) * level(ws, MISMATCH_SIGNAL) >= LARGE_MISMATCH) return "a movement went wrong";
      // There is trouble (the cingulate's reading, a tick old): the habit gives way.
      if ((parts.trouble ?? 0) * (ws.trouble?.level ?? 0) >= HABIT_YIELDS_AT) return "there is trouble";
      // Frontopolar reliability arbitration: model-based predictions are much more reliable than habits right now.
      if ((parts.deliberate ?? 0) * (ws.frontopolar?.deliberate ?? level(ws, DELIBERATE_SIGNAL)) >= DELIBERATE_YIELDS_AT) return "deliberation is more reliable";
      if (notHolding) return "predictions are not holding";
      return null;
    },
    topDrive: (ws) => ws.needs?.top?.name ?? needsNow(ws).filter((r) => r.pressing > 0).sort((a, b) => b.rank - a.rank || b.pressing * b.weight - a.pressing * a.weight)[0]?.name ?? null,
    badSurprise: (ws) => level(ws, BAD_SURPRISE_SIGNAL) > BAD_SURPRISE,
    ...(parts.log ? { onNote: parts.log } : {}),
  });
}
