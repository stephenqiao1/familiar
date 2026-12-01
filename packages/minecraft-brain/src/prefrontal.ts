import type { Step, Workspace } from "@familiar/contracts";
import { aimOfTarget, namesAround } from "./learned.js";
import { situationOf } from "./situation-labels.js";
import type { Scorebook } from "@familiar/neuromodulators";
import { goodOf, harmOf, sureness, typeOf, type AmygdalaSettings, type AssociationStore } from "@familiar/region-amygdala";
import { checkPlan, WORTH, worthLines, type PlanCheck, type POOR, type WorthSources } from "@familiar/region-prefrontal";

// What the bot has learned, for the prefrontal cortex: the scorebook, the amygdala's associations
// and the cerebellum's models, read as the plain sources that worth.ts and check.ts take.

/** An association at least this sure is said to the planner (the amygdala has no line of its own for "sure enough": a first guess). */
export const SURE_ENOUGH = 0.5;
/** The kinds of cue the planner can do something with: a kind of creature, a block, a food. */
const SAID = ["kind", "block", "food"];

export interface LearnedParts {
  scorebook: Scorebook;
  /** A skill's record is trusted from this many finished runs on (the cerebellum's own number for a model, so there is one opinion of "enough runs"). */
  trusted: number;
  /** The amygdala's associations and settings. Left out: nothing is feared or liked. */
  amygdala?: { store: AssociationStore; settings: AmygdalaSettings; area(): string | null };
  /** How long a skill usually takes, in ms, as the cerebellum has learned (null: not known). Left out: no time is known. */
  usualMs?(skill: string, now: number): number | null;
  /** How steps of this kind have ended (the record of steps), or null with none. Left out: no step record is read. */
  steps?(skill: string, target: string | undefined, state: Workspace["state"]): { steps: number; finished: number; ms: number } | null;
  /** Whether a condition is true right now (null: it cannot be read). Left out: none is read. */
  holds?(condition: string, ws: Workspace): boolean | null;
  /** What the known way to a target passes that led to harm, in words (null: nothing). Left out: no way is looked at. */
  way?(target: string): string | null;
}

/** What the prefrontal cortex is handed: the lines as things stand, and the check of a plan's steps. */
export interface PlayerLearned {
  worth(ws: Workspace, abilities: readonly string[]): string[];
  check(ws: Workspace, steps: Step[], limits?: typeof POOR): PlanCheck | null;
}

export function playerLearned(parts: LearnedParts): PlayerLearned {
  const { scorebook, trusted, amygdala } = parts;
  const known = () => scorebook.things();
  /** The cues the amygdala is sure enough of, among the names given: what each predicts here and now. */
  const felt = (names: (name: string) => boolean, now: number) => {
    if (!amygdala) return [];
    const area = amygdala.area();
    return amygdala.store.keys().flatMap((cue) => {
      const a = amygdala.store.get(cue)!;
      const name = cue.slice(cue.indexOf(":") + 1);
      if (!SAID.includes(typeOf(cue)) || !names(name) || sureness(a, now) < SURE_ENOUGH) return [];
      return [{ name, harm: harmOf(a, area, now, amygdala.settings.safeHere), good: goodOf(a, now) }];
    });
  };
  const sources = (ws: Workspace): WorthSources => {
    const now = ws.state.timestamp;
    const situation = situationOf(ws.state);
    const around = new Set(namesAround(ws.state));
    const goal = ws.goal ? [ws.goal.text, ...ws.goal.specs.flatMap((s) => [s.text, s.target ?? ""])].join(" ").toLowerCase() : "";
    return {
      value(skill, target) {
        const aim = target === undefined ? undefined : aimOfTarget(target, ws.state, known);
        const entry = scorebook.get(situation, skill, aim);
        const sure = entry.runs >= trusted;
        const there = aim ? scorebook.particular(skill, aim) : null;
        const inARow = there?.unfinished ?? 0;
        const tally = parts.steps?.(skill, target, ws.state) ?? null;
        if (!sure && inARow < WORTH.inARow && !tally) return null;
        const asStep = tally ? { asStep: { steps: tally.steps, finished: tally.finished, ...(tally.finished > 0 ? { seconds: tally.ms / 1000 } : {}) } } : {};
        // An untrusted record is not said: only the runs in a row at this thing are, and how such steps have ended.
        return { runs: sure ? entry.runs : 0, successes: sure ? entry.successes : 0, expected: sure ? entry.expected : 0, ...(inARow > 0 ? { inARow } : {}), ...(there && sure ? { there: there.expected } : {}), ...asStep };
      },
      time(skill) {
        const ms = parts.usualMs?.(skill, now) ?? null;
        return ms === null ? null : ms / 1000;
      },
      feared: () => felt((name) => around.has(name) || goal.includes(name.toLowerCase().replaceAll("_", " ")) || goal.includes(name.toLowerCase()), now),
      harm(target) {
        const kind = aimOfTarget(target, ws.state, known)?.kind;
        const harms = kind === undefined ? [] : felt((name) => name === kind, now).map((f) => f.harm);
        return harms.length ? Math.max(...harms) : null;
      },
      ...(parts.holds ? { holds: (condition: string) => parts.holds!(condition, ws) } : {}),
      ...(parts.way ? { way: parts.way } : {}),
    };
  };
  return {
    worth(ws, abilities) {
      const goal = ws.goal;
      const steps = goal ? goal.specs.map((s, index) => ({ index, ...(s.skill ? { skill: s.skill } : {}), ...(s.target ? { target: s.target } : {}) })).slice(goal.stepsDone) : [];
      return worthLines({ abilities, things: known().map((t) => t.id), steps }, sources(ws));
    },
    check: (ws, steps, limits) => checkPlan(steps, sources(ws), limits),
  };
}
