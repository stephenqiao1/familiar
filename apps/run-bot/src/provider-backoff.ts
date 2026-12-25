import type { DecisionEngine, Planner } from "@familiar/contracts";
import { decisionView } from "@familiar/minecraft-brain";
import { JevValidationError } from "@familiar/engine-jev";

/** Per client. A failed recovery probe extends the pause. Other bots and local regions keep running. */
function providerBackoff(exhausted?: () => boolean) {
  let failures = 0;
  let retryAt = 0;
  let probing = false;
  const coolingDown = () => !!exhausted?.() || probing || Date.now() < retryAt;

  async function call<T>(request: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    signal?.throwIfAborted();
    if (coolingDown()) throw new Error("provider cooling down");
    const probe = failures > 0;
    if (probe) probing = true;
    try {
      const result = await request();
      // A successful request started before an outage cannot clear the pause.
      if (probe) {
        failures = 0;
        retryAt = 0;
      }
      return result;
    } catch (error) {
      // Shutdown/cancellation is local. A region deadline is a timeout.
      if (signal?.aborted && !/timeout|timed out/i.test(String(signal.reason))) throw error;
      // Local question validation fails before Jev sends a request.
      if (error instanceof JevValidationError) throw error;
      const cause = error instanceof Error && error.cause ? error.cause : error;
      const failure = cause as { status?: number; code?: string } | null;
      const status = failure?.status;
      const credit = status === 401 || status === 402 || status === 403 || failure?.code === "insufficient_quota" ||
        /insufficient_quota|exceeded your current quota|credit balance|no available .*credits|API_KEY is not set/i.test(String(error));
      const delay = credit ? 300_000 : Math.min(60_000, 2_000 * 2 ** failures);
      failures++;
      retryAt = Math.max(retryAt, Date.now() + delay);
      throw error;
    } finally {
      if (probe) probing = false;
    }
  }
  return { coolingDown, call };
}

export function protectEngine(engine: DecisionEngine, exhausted?: () => boolean): DecisionEngine {
  const { coolingDown, call } = providerBackoff(exhausted);
  return {
    name: engine.name, model: engine.model,
    coolingDown,
    decide: (state, questions, signal) => call(() => engine.decide(decisionView(state), questions, signal), signal),
    ...(engine.lastTiming && { lastTiming: () => engine.lastTiming!() }),
  };
}

export function protectPlanner(planner: Planner, exhausted?: () => boolean): Planner {
  const { coolingDown, call } = providerBackoff(exhausted);
  return {
    name: planner.name, model: planner.model,
    coolingDown,
    plan: (request, signal) => call(() => planner.plan(request, signal), signal),
    ...(planner.review && { review: (request, signal) => call(() => planner.review!(request, signal), signal) }),
    ...(planner.nameRoutine && { nameRoutine: (request, signal) => call(() => planner.nameRoutine!(request, signal), signal) }),
    ...(planner.explain && { explain: (request, signal) => call(() => planner.explain!(request, signal), signal) }),
    ...(planner.takeUsage && { takeUsage: () => planner.takeUsage!() }),
  };
}
