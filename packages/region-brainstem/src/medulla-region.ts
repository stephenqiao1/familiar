import type { ReflexRule, Region, State, Workspace } from "@familiar/contracts";
import { fireRules, type RuleGain } from "@familiar/core";
import { AIR_SIGNAL, HUNGER_SIGNAL, HURT_SIGNAL, SICK_SIGNAL, URGE_SIGNAL } from "./signals.js";

/** The body's vanilla-accessible readings right now. Each is 0 to 1, where 1 is the worst (except `health`, where 1 is full). */
export interface Vitals {
  /** Health as a share of full health (hearts). */
  health: number;
  /** How short of breath (bubbles). */
  air: number;
  /** How hungry (food bar). */
  hunger: number;
  /** How sick (active harmful status effects). */
  sick: number;
  /** How many times the body has died: a new body's signs start afresh. */
  deaths?: number;
}

export interface MedullaOptions {
  /** The body's readings, or null before the first state. */
  vitals(state: State): Vitals | null;
  /** Share the vital signs as signals. On above 0. */
  share: number;
  /**
   * The graded urges of upkeep (the urge to breathe, to eat enough to heal, to take a cure): soft
   * rules, so the layers above can outvote them and a goal can hold them back. Default: none.
   */
  urges?: ReflexRule[];
  /** How strongly each urge fires right now. Default: 1. */
  gainOf?: RuleGain;
  /**
   * How far hurt is dulled right now, 0 to 1 (the defence circuit's analgesia). Only the shared
   * `hurt` signal is scaled: the raw trace, the urges and the hard reflexes see the damage as it is. Default: 0.
   */
  analgesiaOf?(ws: Workspace): number;
  /** Whether the body is asleep (an urge that fires then may wake it). Default: never. */
  asleep?(ws: Workspace): boolean;
  /** Default: "medulla". */
  name?: string;
  /** Default: 0 (runs inside every tick). */
  layer?: number;
}

/**
 * The medulla: the body's automatic upkeep, and its report upward of the signs directly readable
 * from a vanilla body (`air`, `hunger`, `hurt` from missing health, and `sick` from status effects).
 * Every tick, whether or not the rest of the brain is paying attention (it keeps running while the
 * bot sleeps), it shares those four vital signs plus `urge` (the strongest upkeep urge that fired).
 */
export function createMedullaRegion(options: MedullaOptions): Region {
  const { urges = [], name = "medulla", layer = 0 } = options;

  return {
    name,
    layer,
    everyMs: 0,
    run(ws) {
      const body = options.vitals(ws.state);
      const trace: Record<string, unknown> = {};
      if (body) {
        const hurt = Math.min(1, Math.max(0, 1 - body.health));
        const signs = { air: body.air, hunger: body.hunger, hurt, sick: body.sick };
        trace.vitals = signs;
        if (options.share > 0) {
          ws.setSignal(AIR_SIGNAL, body.air);
          ws.setSignal(HUNGER_SIGNAL, body.hunger);
          const dulled = Math.min(1, Math.max(0, options.analgesiaOf?.(ws) ?? 0));
          ws.setSignal(HURT_SIGNAL, hurt * (1 - dulled));
          if (dulled > 0 && hurt > 0) trace.hurtDulled = { felt: hurt * (1 - dulled), analgesia: dulled };
          ws.setSignal(SICK_SIGNAL, body.sick);
        }
      }
      const { proposals, fired, errors } = fireRules(urges, ws, options.gainOf);
      if (urges.length) ws.setSignal(URGE_SIGNAL, Math.max(0, ...proposals.map((p) => p.urgency)));
      if (fired.length) {
        trace.urges = fired.map((f, i) => ({ ...f, why: proposals[i]!.reason }));
        if (options.asleep?.(ws)) trace.urgeWhileAsleep = fired.map((f) => f.rule);
      }
      if (errors.length) trace.errors = errors;
      return Object.keys(trace).length ? { proposals, trace } : { proposals };
    },
  };
}
