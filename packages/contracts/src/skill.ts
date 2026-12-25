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
  /** Can this target supply the requested item? Return undefined for uncertain outputs or drops. */
  canSupply?(item: string, target?: string): boolean | undefined;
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

/** A skill's resolved intent. Keep a live reference to a moving subject, never reselect
 * the nearest one to decide what a running skill is working on. */
export interface Work {
  subject: string;
  effect: string;
  /** Inventory outcome shared by discovery, recovery and production. */
  item?: string;
  distance(): number;
  valid(): boolean;
  /** Can perform the next operation here, without walking. */
  ready?: boolean;
  /** This operation can fulfil a live promise to another character. */
  commitment?: boolean;
  cancelIfInvalid?: boolean;
}

export interface Skill<Ctx> {
  /** Describe the current choice without starting it. */
  work?(ctx: Ctx, target?: string): Work | null;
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
  /** If an explicit target fails canRun, omit this proposal instead of picking a different target automatically. */
  strictTarget?: boolean;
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
  /** Inputs consumed by the next verifiable project phase, before deducting inventory. */
  materials?(ctx: Ctx, target: string | undefined): readonly { item: string; count: number }[];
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
  /** Learned chains carry their actual success condition, independent of the name chosen for them. */
  routine?: {
    outcome?: string;
    length: number;
    steps?: readonly { primitive: string; target?: string }[];
    /** Resolve effects from the skills bound at runtime, keeping learned steps serializable. */
    effectsAt?(index: number): SkillEffects | undefined;
  };
  /** Chains may share checks of their first step during a decision. */
  canRun(ctx: Ctx, target?: string, check?: SkillCheck<Ctx>): boolean;
  /** Must stop promptly when `signal` aborts. */
  run(ctx: Ctx, target: string | undefined, signal: AbortSignal): Promise<SkillResult>;
}

export type SkillCheck<Ctx> = (skill: Skill<Ctx>, target?: string) => boolean;

/** Share pure checks for a synchronous batch of proposals. Never pass this to the executor. */
export function decisionChecks<Ctx>(ctx: Ctx): SkillCheck<Ctx> {
  const results = new Map<Skill<Ctx>, Map<string | undefined, boolean>>();
  const check: SkillCheck<Ctx> = (skill, target) => {
    let targets = results.get(skill);
    if (!targets) {
      // The loop queues region reads together. Expire before any later async response.
      if (!results.size) queueMicrotask(() => results.clear());
      targets = new Map();
      results.set(skill, targets);
    }
    const previous = targets.get(target);
    if (previous !== undefined) return previous;
    const ok = skill.canRun(ctx, target, check);
    targets.set(target, ok);
    return ok;
  };
  return check;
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
