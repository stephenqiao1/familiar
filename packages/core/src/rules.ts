import type { FiredReflex, Proposal, ReflexRule, Workspace } from "@familiar/contracts";

/** A soft reflex can never reach full urgency, so it always competes and never wins outright. */
export const SOFT_CAP = 0.95;

export type RuleGain = (rule: ReflexRule, ws: Workspace, proposal: Proposal) => number;

/**
 * Checks each rule once and scales what fires: a hard rule to urgency 1, a soft rule to its base
 * urgency times its gain, capped below 1. A rule that throws is skipped and named in `errors`.
 * Any region that runs reflex-like rules uses this, so they all behave the same.
 */
export function fireRules(rules: readonly ReflexRule[], ws: Workspace, gainOf: RuleGain = () => 1): { proposals: Proposal[]; fired: FiredReflex[]; errors: Record<string, string> } {
  const proposals: Proposal[] = [];
  const fired: FiredReflex[] = [];
  const errors: Record<string, string> = {};
  for (const rule of rules) {
    try {
      const proposal = rule.check(ws);
      if (!proposal) continue;
      const gain = rule.kind === "hard" ? 1 : gainOf(rule, ws, proposal);
      const urgency = rule.kind === "hard" ? 1 : Math.min(SOFT_CAP, Math.max(0, proposal.urgency * gain));
      proposals.push({ ...proposal, urgency });
      fired.push({ rule: rule.name, kind: rule.kind, skill: "skill" in proposal.action ? proposal.action.skill : null, base: proposal.urgency, gain, urgency });
    } catch (error) {
      errors[rule.name] = error instanceof Error ? error.message : String(error);
    }
  }
  return { proposals, fired, errors };
}
