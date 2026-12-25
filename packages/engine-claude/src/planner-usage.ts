import type { PlannerUsage } from "@familiar/contracts";

/** Sum individually priced responses. A retry or server fallback can change model or price tier. */
export function addPlannerUsage(previous: PlannerUsage | null, next: PlannerUsage): PlannerUsage {
  if (!previous) return next;
  return {
    model: previous.model === next.model ? next.model : "mixed",
    calls: previous.calls + next.calls,
    inputTokens: previous.inputTokens + next.inputTokens,
    cacheReadTokens: previous.cacheReadTokens + next.cacheReadTokens,
    cacheWriteTokens: previous.cacheWriteTokens + next.cacheWriteTokens,
    outputTokens: previous.outputTokens + next.outputTokens,
    costUsd: Math.round((previous.costUsd + next.costUsd) * 1e9) / 1e9,
  };
}
