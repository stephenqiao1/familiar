/**
 * What was different after a run: a flat record such as { moved: 1.2, gained: { dirt: 1 } }.
 * `asExpected` says whether the run did what the action said it would when it works.
 */
export type Changes = Record<string, unknown>;

/** A part of the body an action uses. Two actions that share a part cannot run at the same time. */
export type BodyPart = "head" | "legs" | "hands";

/** How a skill run ended. */
export interface SkillResult {
  status: "done" | "failed" | "interrupted";
  reason?: string;
  /** What the run changed, if the skill reports it (primitives do). */
  changes?: Changes;
  /** The thing the run was aimed at, if the skill chose it itself (a chest it picked with no target given). */
  aimedAt?: string;
}

/**
 * Declarative effect contract for a skill: which state dimensions a run can plausibly change.
 * Omitted fields mean "unrestricted / may change" so existing skills stay backward-compatible;
 * setting a field to `false` or `"none"` lets planners generically reject impossible `doneWhen` predicates.
 */
export interface SkillEffects {
  /** Whether the skill can add items to, remove items from, both, or never change `self.inventory`. */
  inventory?: "none" | "add" | "remove" | "both";
  /** Whether the skill moves the agent's position (needed to satisfy `within ...` or walk away from `sees ...`). */
  movesAgent?: boolean;
  /** Whether the skill modifies the external world / entities (false for purely passive skills like `idle`). */
  world?: boolean;
  /** Whether the skill finishes on its own (`false` for open-ended loops like `idle`, which require a valid `doneWhen`). Default: `true`. */
  terminates?: boolean;
}

/** A behaviour the agent can perform. `Ctx` is whatever the game side gives skills to act with. */
/** Something a skill lacks to start: this many of a thing must be in hand, of which so many are. */
export interface Lack {
  item: string;
  count: number;
  have: number;
}

export interface Skill<Ctx> {
  name: string;
  /** One line. Later used to build Jev's option list. */
  description: string;
  /** Can do harm or put the agent in danger (attacking, entering danger). Patience holds these back. */
  risky?: boolean;
  /** Needs care while it runs (fighting, handling storage): the gaze is held firmer and wakefulness rises. */
  demanding?: boolean;
  /** One of the body's built-in actions: tiny, quick, and what learned skills are built from. Off the decision menu by default. */
  primitive?: boolean;
  /** Only reflexes may use it; never on the decision menu. */
  reflexOnly?: boolean;
  /** The body parts it uses. Default: all of them. */
  parts?: BodyPart[];
  /** May run for many seconds (most primitives are over in about one). */
  long?: boolean;
  /** Declarative effect contract used by planners to reject unachievable `doneWhen` predicates. */
  effects?: SkillEffects;
  /**
   * Optional step-level plan validator: return a short human-readable reason if `(target, doneWhen)`
   * is impossible or self-contradictory for this skill given `ctx`, or `null` if valid.
   */
  validateStep?: (ctx: Ctx, target: string | undefined, doneWhen: string | undefined) => string | null;
  /**
   * Optional precondition explanation when `canRun(ctx, target)` is false: return a short reason
   * explaining why the skill cannot start right now (used by prefrontal to reject unrunnable step 1s).
   */
  whyBlocked?: (ctx: Ctx, target: string | undefined) => string | null;
  /**
   * Optional: what the skill lacks to start right now, as data (so many of a thing in hand). What
   * is lacking can then be got by a way the agent knows, with nobody having to read a sentence.
   * Empty or left out: nothing it can name.
   */
  lacks?: (ctx: Ctx, target: string | undefined) => Lack[];
  /**
   * True for a skill that works on things it has to find in the world (what grows, what roams):
   * when it cannot start with no target given, there is nothing of its kind in reach, and going
   * to look is what helps. Left out: with nothing to work on it just cannot start.
   */
  seeks?: boolean;
  /**
   * True for a skill that is only done for a purpose: as a step of a plan, or toward one that
   * cannot start. It is left off the menu of whoever chooses on impulse, tick by tick.
   */
  deliberate?: boolean;
  canRun(ctx: Ctx, target?: string): boolean;
  /** Must stop promptly when `signal` aborts. */
  run(ctx: Ctx, target: string | undefined, signal: AbortSignal): Promise<SkillResult>;
}

/** The skill an executor is running right now. */
export interface RunningSkill {
  skill: string;
  target: string | undefined;
  startedAt: number;
}

/** Specification for a "Parse, Don't Validate" skill where `canRun` and `run` share one pure `plan()` function. */
export interface PlannedSkillSpec<Ctx, Plan> extends Omit<Skill<Ctx>, "canRun" | "run"> {
  /** Single pure planner: returns a non-null `Plan` iff actionable work exists right now, or `null` otherwise. */
  plan(ctx: Ctx, target?: string): Plan | null;
  /** Executes the exact `Plan` produced by `plan()` without re-scanning with mismatched filters/radii. */
  execute(ctx: Ctx, plan: Plan, target: string | undefined, signal: AbortSignal): Promise<SkillResult>;
  /** Optional failure reason if `plan()` returns `null` when `run()` is invoked directly. */
  emptyReason?: string;
}

/**
 * Builds a `Skill<Ctx>` whose `canRun(ctx, target)` is automatically `plan(ctx, target) !== null`
 * and whose `run(ctx, target, signal)` executes the exact `Plan` returned by `plan()`, eliminating
 * `canRun` vs `run` precondition drift by construction.
 */
export function definePlannedSkill<Ctx, Plan>(spec: PlannedSkillSpec<Ctx, Plan>): Skill<Ctx> {
  const { plan, execute, emptyReason = "nothing actionable right now", ...meta } = spec;
  return {
    ...meta,
    canRun(ctx, target) {
      return plan(ctx, target) !== null;
    },
    async run(ctx, target, signal) {
      const work = plan(ctx, target);
      if (work === null) return { status: "failed", reason: emptyReason };
      return execute(ctx, work, target, signal);
    },
  };
}
