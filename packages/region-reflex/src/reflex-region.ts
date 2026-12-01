import type { FiredReflex, Proposal, ReflexRule, Region, Workspace } from "@familiar/contracts";
import { fireRules, SOFT_CAP, type RuleGain } from "@familiar/core";

export { fireRules, SOFT_CAP, type FiredReflex, type ReflexRule };
/** The highest urgency any reflex proposed this tick: 0 if none fired, 1 if a hard one did. */
export const REFLEX_SIGNAL = "reflex";

export interface ReflexOptions {
  rules: ReflexRule[];
  /** How strongly a soft rule fires right now (e.g. set by the brainstem). Default: 1. Ignored for hard rules. */
  gainOf?: RuleGain;
  /** Default: "reflex". */
  name?: string;
  /** Default: 0 (the fastest layer). */
  layer?: number;
}

/**
 * The fastest region: plain rules checked every tick, no model involved. Each rule that fires
 * adds one proposal. A rule that throws is skipped and named in the trace.
 */
export function createReflexRegion({ rules, gainOf = () => 1, name = "reflex", layer = 0 }: ReflexOptions): Region {
  return {
    name,
    layer,
    everyMs: 0,
    run(ws) {
      const { proposals, fired, errors } = fireRules(rules, ws, gainOf);
      ws.setSignal(REFLEX_SIGNAL, Math.max(0, ...fired.map((f) => f.urgency)));
      return { proposals, trace: { fired: fired.map((f) => f.rule), rules: fired, ...(Object.keys(errors).length ? { errors } : {}) } };
    },
  };
}
