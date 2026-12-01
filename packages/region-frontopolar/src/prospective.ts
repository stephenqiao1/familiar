import type { Goal, ProspectiveCue } from "@familiar/contracts";

/** At most this many distinct `watchFor` kinds from set-aside goals stay armed during a detour. */
export const MAX_PROSPECTIVE_WATCH = 4;
/** A spotted prospective cue stays on `ws.frontopolar.cue` for this long so slower readers can see it. */
export const PROSPECTIVE_HOLD_MS = 8_000;
/** Minimum gap between firing deferred `ifThen` intentions from set-aside goals. */
export const PROSPECTIVE_GAP_MS = 5_000;
/** Brief window to sustain a deferred proposal while an orienting glance (`colliculus`) finishes turning the head. */
export const PROSPECTIVE_FIRE_WINDOW_MS = 1_500;
/** Base cortical urgency for an opportunistic deferred intention (beats routine 0.5 detour steps, yields to urgent needs & reflexes). */
export const PROSPECTIVE_URGENCY = 0.72;
/** Strength at which a spotted prospective cue wakes the planner. */
export const PROSPECTIVE_WAKE = 0.6;

export interface SightedThing {
  id: string;
  kind: string;
}

export interface ProspectiveFire {
  cue: ProspectiveCue;
  skill: string;
  target?: string;
}

export interface ProspectiveKeeper {
  tick(input: {
    goals: readonly Goal[];
    inView: readonly SightedThing[];
    now: number;
    strength: number;
    responseProblem?(skill: string): string | null;
    acceptsTarget?(skill: string, target: string): boolean;
    canStart?(skill: string): boolean;
    didStart?(skill: string, since: number): boolean;
  }): { watchFor: string[]; cue: ProspectiveCue | null; fire: ProspectiveFire | null };
}

/**
 * Prospective memory across paused branches (Burgess, Dumontheil & Gilbert 2007):
 * While a main goal sits paused under an ordinary (non-protected) detour, keeps its `watchFor`
 * cues and non-startle `ifThen` intentions armed in the background. During a protected emergency
 * retreat, paused cues stay silent so nothing distracts survival.
 */
export function createProspective(): ProspectiveKeeper {
  let seen = new Set<string>();
  let heldCue: ProspectiveCue | null = null;
  let pendingFire: ProspectiveFire | null = null;
  let lastFiredAt = -Infinity;

  return {
    tick({
      goals,
      inView,
      now,
      strength,
      responseProblem = () => null,
      acceptsTarget = () => true,
      canStart = () => true,
      didStart = () => false,
    }) {
      const fresh = inView.filter((t) => !seen.has(t.id));
      seen = new Set(inView.map((t) => t.id));

      const [standing, ...paused] = goals;
      if (!(strength > 0) || paused.length === 0 || standing?.protected) {
        heldCue = null;
        pendingFire = null;
        return { watchFor: [], cue: null, fire: null };
      }

      const activeWatch = new Set(standing?.watchFor ?? []);
      const watchFor: string[] = [];
      for (const g of paused) {
        for (const kind of g.watchFor) {
          if (!activeWatch.has(kind) && !watchFor.includes(kind) && watchFor.length < MAX_PROSPECTIVE_WATCH) {
            watchFor.push(kind);
          }
        }
      }

      const deferredRules = paused.flatMap((g) =>
        g.ifThen
          .filter((r) => !r.onStartle && responseProblem(r.skill) === null)
          .map((rule) => ({ rule, goal: g.text })),
      );

      if (pendingFire) {
        const stillArmed = deferredRules.some((d) => d.rule.when === pendingFire!.cue.kind && d.rule.skill === pendingFire!.skill);
        const stillInView = inView.some((t) => t.id === pendingFire!.cue.id);
        if (
          !stillArmed ||
          !stillInView ||
          now - pendingFire.cue.at > PROSPECTIVE_FIRE_WINDOW_MS ||
          didStart(pendingFire.skill, pendingFire.cue.at)
        ) {
          pendingFire = null;
        }
      }

      for (const item of fresh) {
        const matchedRule = deferredRules.find((d) => d.rule.when === item.kind);
        if (matchedRule) {
          const cue: ProspectiveCue = { kind: item.kind, id: item.id, goal: matchedRule.goal, skill: matchedRule.rule.skill, at: now };
          heldCue = cue;
          if (now - lastFiredAt >= PROSPECTIVE_GAP_MS) {
            const withTarget = acceptsTarget(matchedRule.rule.skill, item.id);
            if (withTarget || canStart(matchedRule.rule.skill)) {
              pendingFire = { cue, skill: matchedRule.rule.skill, ...(withTarget ? { target: item.id } : {}) };
              lastFiredAt = now;
            }
          }
          break;
        }
        const watchedGoal = paused.find((g) => g.watchFor.includes(item.kind));
        if (watchedGoal) {
          heldCue = { kind: item.kind, id: item.id, goal: watchedGoal.text, at: now };
          break;
        }
      }

      let fire: ProspectiveFire | null = null;
      if (pendingFire) {
        const ok = pendingFire.target ? acceptsTarget(pendingFire.skill, pendingFire.target) : canStart(pendingFire.skill);
        if (ok) fire = pendingFire;
      }

      if (heldCue && now - heldCue.at > PROSPECTIVE_HOLD_MS) {
        heldCue = null;
      }

      return { watchFor, cue: heldCue, fire };
    },
  };
}
