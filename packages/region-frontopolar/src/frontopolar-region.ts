import type { Frontopolar, Goal, Proposal, Region, Workspace } from "@familiar/contracts";
import { createAlternative, EXPLORE_SIGNAL, EXPLORE_WAKE, type AlternativeOption, type OngoingCourse } from "./alternative.js";
import { createArbitrator, DELIBERATE_SIGNAL, DELIBERATE_YIELDS_AT, type ReliabilityEvidence } from "./arbitrate.js";
import { OVERRUN_WAKE, readBranches } from "./branch.js";
import { createProspective, PROSPECTIVE_URGENCY, PROSPECTIVE_WAKE, type SightedThing } from "./prospective.js";
import type { FrontopolarSettings } from "./settings.js";

/** Minimum gap between frontopolar planner wake requests. */
export const FRONTOPOLAR_WAKE_GAP_MS = 10_000;

export interface FrontopolarOptions {
  settings: FrontopolarSettings;
  /** Whether a goal's `doneWhen` holds right now; null when none is checkable. Default: always null. */
  done?(goal: Goal, ws: Workspace): boolean | null;
  /** Sighted things in view this tick, for prospective cues across set-aside goals. Default: none. */
  thingsOf?(ws: Workspace): readonly SightedThing[];
  /** Why a skill may not be used in a deferred `ifThen` rule, or null if valid. Default: always valid. */
  responseProblem?(skill: string): string | null;
  acceptsTarget?(skill: string, target: string): boolean;
  canStart?(skill: string): boolean;
  /** Worth of the ongoing course right now. Default: standing goal priority (or 0.25 with none). */
  ongoing?(ws: Workspace): OngoingCourse;
  /** Unchosen alternative options in view or on set-aside branches. Default: none. */
  alternatives?(ws: Workspace): readonly AlternativeOption[];
  /** This tick's evidence of habit vs deliberate step reliability. Default: none. */
  evidence?(ws: Workspace): ReliabilityEvidence;
  /** Asleep or upper-layers paused: proposes no deferred action. Default: false. */
  paused?(ws: Workspace): boolean;
  /** Optional summary of what downstream readers took from `ws.frontopolar`, for the trace. */
  readBy?(ws: Workspace): Record<string, unknown>;
  /** Default: "frontopolar". */
  name?: string;
  /** Default: 1 (cortical every-tick layer, so bodily urges and reflexes take precedence via bodyFirst). */
  layer?: number;
}

const round = (n: number) => Math.round(n * 1000) / 1000;

/**
 * The frontopolar cortex (Brodmann area 10): runs every tick with no model call, managing what
 * lies beyond the immediate task:
 *   1. `branch`: spots set-aside goals that finished while paused, and flags detour task-capture (`overrun`);
 *   2. `prospective`: keeps `watchFor` and non-startle `ifThen` cues from set-aside goals armed during detours;
 *   3. `alternative`: compares the best unchosen alternative against the ongoing course (`explore`);
 *   4. `arbitrate`: tracks model-based vs habit prediction reliability (`deliberate`).
 */
export function createFrontopolarRegion(options: FrontopolarOptions): Region {
  const { settings, name = "frontopolar", layer = 1 } = options;
  const prospective = createProspective();
  const alternative = createAlternative();
  const arbitrator = createArbitrator();
  let wokeAt = -Infinity;

  return {
    name,
    layer,
    everyMs: 0,
    run(ws) {
      const active = settings.branch > 0 || settings.prospective > 0 || settings.alternative > 0 || settings.arbitrate > 0;
      if (!active) {
        ws.setFrontopolar(null);
        return { proposals: [] };
      }

      const now = ws.state.timestamp;
      const done = options.done ?? (() => null);

      // 1. Branch timekeeping & pruning already-satisfied set-aside goals
      const branch = readBranches(ws.goals, done, ws, now, settings.branch);
      let droppedAside: string[] = [];
      let clearedOverrun = false;
      if (settings.readers.stack > 0 && branch.satisfiedAside.length > 0) {
        const satisfied = new Set(branch.satisfiedAside);
        droppedAside = ws.dropAside((g) => (satisfied.has(g.text) ? "finished while set aside" : null));
      }
      if (settings.readers.stack > 0 && settings.readers.stack * branch.overrun >= 1 && ws.goals.length > 1 && !ws.goal?.protected) {
        ws.clearGoal();
        clearedOverrun = true;
      }

      // 2. Prospective watch & deferred intentions across remaining set-aside goals
      const pros = prospective.tick({
        goals: ws.goals,
        inView: options.thingsOf?.(ws) ?? [],
        now,
        strength: settings.prospective,
        didStart: (skill, since) =>
          ws.current?.skill === skill || ws.recentEvents.some((e) => e.type === "started" && e.skill === skill && e.timestamp >= since),
        ...(options.responseProblem ? { responseProblem: options.responseProblem } : {}),
        ...(options.acceptsTarget ? { acceptsTarget: options.acceptsTarget } : {}),
        ...(options.canStart ? { canStart: options.canStart } : {}),
      });

      // 3. Counterfactual evaluation of unchosen alternatives vs ongoing course
      const defaultOngoing = (): OngoingCourse => ({
        label: ws.goal?.text ?? null,
        value: ws.goal ? ws.goal.priority : 0.25,
        since: ws.goal ? Math.max(ws.goal.setAt, ws.goal.stepDoneAt ?? ws.goal.setAt) : 0,
        ...(ws.goal?.protected ? { protected: true } : {}),
      });
      const alt = alternative.tick(options.ongoing?.(ws) ?? defaultOngoing(), options.alternatives?.(ws) ?? [], now, settings.alternative);

      // 4. Reliability arbitration between model-based planning and model-free habits
      const arb = arbitrator.tick(options.evidence?.(ws) ?? {}, now, settings.arbitrate);

      if (settings.alternative > 0) ws.setSignal(EXPLORE_SIGNAL, alt.explore);
      if (settings.arbitrate > 0) ws.setSignal(DELIBERATE_SIGNAL, arb.deliberate);

      const cueNote =
        pros.cue && pros.cue.at === now && settings.prospective >= PROSPECTIVE_WAKE
          ? `Set-aside goal "${pros.cue.goal}" was watching for ${pros.cue.kind} (${pros.cue.id}), which is right here.`
          : null;
      const note = (!clearedOverrun && branch.overrun >= OVERRUN_WAKE ? branch.reason : null) ?? cueNote ?? alt.note;

      const reading: Frontopolar = {
        overrun: clearedOverrun ? 0 : branch.overrun,
        satisfiedAside: branch.satisfiedAside,
        watchFor: pros.watchFor,
        cue: pros.cue,
        explore: alt.explore,
        note,
        deliberate: arb.deliberate,
        reliability: arb.reliability,
      };
      ws.setFrontopolar(reading);

      const proposals: Proposal[] = [];
      const paused = options.paused?.(ws) ?? false;
      if (!paused && settings.readers.loaded > 0 && pros.fire) {
        proposals.push({
          action: { skill: pros.fire.skill, ...(pros.fire.target ? { target: pros.fire.target } : {}) },
          urgency: Math.min(0.9, PROSPECTIVE_URGENCY * settings.prospective * settings.readers.loaded),
          reason: `deferred intention (${pros.fire.cue.kind}) from set-aside goal "${pros.fire.cue.goal}"`,
        });
      }

      const wouldWake = note !== null && now - wokeAt >= FRONTOPOLAR_WAKE_GAP_MS;
      if (wouldWake) wokeAt = now;
      const readBy = options.readBy?.(ws);

      return {
        proposals,
        trace: {
          overrun: round(reading.overrun),
          ...(droppedAside.length ? { droppedAside } : {}),
          ...(clearedOverrun ? { clearedOverrun: true } : {}),
          ...(pros.watchFor.length ? { watchFor: pros.watchFor } : {}),
          ...(pros.cue ? { cue: pros.cue } : {}),
          explore: {
            level: round(alt.explore),
            ongoing: round(alt.ongoing),
            ...(alt.best ? { best: { label: alt.best.label, value: round(alt.best.value) } } : {}),
          },
          deliberate: round(arb.deliberate),
          reliability: { plan: round(arb.reliability.plan), habit: round(arb.reliability.habit) },
          would: {
            wakePlanner: wouldWake,
            yieldHabit: arb.deliberate >= DELIBERATE_YIELDS_AT,
            fireDeferred: pros.fire !== null,
          },
          ...(readBy && Object.keys(readBy).length ? { readBy } : {}),
        },
      };
    },
  };
}
