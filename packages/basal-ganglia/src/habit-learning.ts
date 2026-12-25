import type { Candidate, SkillEvent, Workspace } from "@familiar/contracts";
import { HABIT, type Habits } from "./habits.js";
import { skillOf } from "./term.js";

/** A choice still under way with nothing gone wrong counts as a win each time this long passes (a skill that never ends can be a habit too). */
export const STILL_GOING_MS = 5000;

export interface HabitLearningOptions {
  habits: Habits;
  /** How fast habits form, 0 to 1. */
  strength: number;
  situationOf(ws: Workspace): string;
  aimOf(target: string, ws: Workspace): string;
  topDrive(ws: Workspace): string | null;
  /** Whether a skill is eligible to form a procedural motor habit (e.g. non-risky and uses body parts). Default: all. */
  canHabit?(skill: string): boolean;
  /** Whether positive progress/reward occurred on this tick (gates `STILL_GOING_MS` mid-run habit reinforcement when provided). */
  progressing?(ws: Workspace): boolean;
  badSurprise?(ws: Workspace): boolean;
  /** The striatum's own region name: its wins are followed like a decider's. */
  own: string;
  say(line: string): void;
}

/** The choice being followed to its end: whose it was, where it was made, and whether anything went wrong. */
interface Tracking {
  situation: string;
  skill: string;
  target: string | undefined;
  aim: string | undefined;
  /** The urgency the decider gave it (null for the habit's own proposal, which keeps what it had). */
  urgency: number | null;
  startedAt: number;
  creditedAt: number;
  progressed: boolean;
  bad: boolean;
}

/**
 * How habits are learned: the choice of a deciding layer (or of a habit) is followed while it
 * has the body. It is a win when it ends "done", and each few seconds it is still under way
 * (when progressing and with no bad surprise). A failed skill or a bad surprise weakens the habit sharply.
 */
export function createHabitLearning({ habits, strength, situationOf, aimOf, topDrive, canHabit = () => true, progressing, badSurprise, own, say }: HabitLearningOptions) {
  let tracking: Tracking | null = null;
  let lastEvent: SkillEvent | undefined;
  const win = (t: Tracking, ws: Workspace, now: number) => habits.won(t.situation, t.skill, { aim: t.aim, urgency: t.urgency ?? habits.get(t.situation, t.skill, now)?.urgency ?? 0, drive: topDrive(ws) }, now, strength);
  return {
    /** Learns from how the choice under way ended, from how long it has gone well, and from a bad surprise while it ran. */
    learn(ws: Workspace, now: number): void {
      // Event timestamps can tie when the executor switches targets.
      const events = ws.recentEvents;
      const first = lastEvent ? events.lastIndexOf(lastEvent) + 1 : 0;
      lastEvent = events.at(-1);
      for (let i = first; i < events.length; i++) {
        const event = events[i]!;
        if (!tracking || event.alongside || event.type === "started" || event.timestamp < tracking.startedAt) continue;
        if (event.skill !== tracking.skill || event.target !== tracking.target) continue;
        if (event.type === "done" && !tracking.bad) win(tracking, ws, now);
        if (event.type === "failed" && habits.fell(tracking.situation, tracking.skill, HABIT.fall, now)) say(`habit ${tracking.skill} weakened: the skill failed (${event.reason ?? "no reason"})`);
        tracking = null;
      }
      // A vote can lose the race to execution. Progress elsewhere cannot
      // reinforce a choice that never took the body.
      if (!tracking || ws.current?.skill !== tracking.skill || ws.current.target !== tracking.target) {
        tracking = null;
        return;
      }
      if (!tracking.bad && badSurprise?.(ws)) {
        tracking.bad = true;
        if (habits.fell(tracking.situation, tracking.skill, HABIT.fall, now)) say(`habit ${tracking.skill} weakened: a bad surprise`);
      }
      if (tracking.bad) return;
      if (!progressing || progressing(ws)) tracking.progressed = true;
      if (tracking.progressed && now - tracking.creditedAt >= STILL_GOING_MS) {
        win(tracking, ws, now);
        tracking.creditedAt = now;
        tracking.progressed = false;
      }
    },
    /** Whose choice has the body now: a decider's or a habit's is followed to its end; a reflex's or non-habitable skill's is not. */
    follow(winner: Candidate | null, ws: Workspace, now: number): void {
      const skill = winner ? skillOf(winner) : null;
      if (!winner || skill === null) return;
      const target = "target" in winner.action ? winner.action.target : undefined;
      if ((winner.region !== own && winner.layer < 1) || !canHabit(skill)) tracking = null;
      else if (!tracking || tracking.skill !== skill || tracking.target !== target) tracking = { situation: situationOf(ws), skill, target, aim: target === undefined ? undefined : aimOf(target, ws), urgency: winner.region === own ? null : winner.urgency, startedAt: now, creditedAt: now, progressed: false, bad: false };
    },
  };
}
