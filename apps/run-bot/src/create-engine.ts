import type { DecisionEngine, Plan, Planner, State } from "@familiar/contracts";
import { ClaudePlanner, type PlannerExtras } from "@familiar/engine-claude";
import { EchoEngine, EchoPlanner } from "@familiar/engine-echo";
import { JevEngine } from "@familiar/engine-jev";
import { OpenAIPlanner } from "@familiar/engine-openai";
import { sharedTransport } from "./shared-transport.js";
import { budgetTransport } from "./request-budget.js";
import { protectEngine, protectPlanner } from "./provider-backoff.js";
import type { EngineName, PlannerName } from "./args.js";

/** The engine the instinct region asks. `choose` is the echo engine's fixed way of choosing, if one was given. */
export function createEngine(name: EngineName, choose?: (state: State) => string[]): DecisionEngine | null {
  // Local reflexes, obligations and motor control run without a fast provider.
  if (name === "local") return null;
  if (name !== "jev") return new EchoEngine(choose ? { choose } : {});
  const shared = process.env.FAMILIAR_SHARED_INFERENCE === "1";
  const { fetch, exhausted } = shared ? sharedTransport("fast") : budgetTransport("fast");
  return protectEngine(new JevEngine({ fetch, ...(shared && { apiKey: "worker", compression: false }) }), exhausted);
}

/** The planner the prefrontal region uses. `plan` is the echo planner's fixed plan (or plans), if given; `extras` is what more a plan may say. */
export function createPlanner(name: PlannerName, plan?: Plan | Plan[], extras: PlannerExtras = {}): Planner {
  if (name === "echo") return new EchoPlanner(plan);
  const shared = process.env.FAMILIAR_SHARED_INFERENCE === "1" && name === "openai";
  const { fetch, exhausted } = shared ? sharedTransport("planner") : budgetTransport("planner");
  const planner = name === "openai" ? new OpenAIPlanner({ extras, fetch, ...(shared && { apiKey: "worker" }) }) : new ClaudePlanner({ extras, fetch });
  return protectPlanner(planner, exhausted);
}
