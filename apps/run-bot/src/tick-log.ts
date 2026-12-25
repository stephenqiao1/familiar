import type { DecisionEngine, Planner, TickLog } from "@familiar/contracts";

export function fullTraceFor(name: string, selected = process.env.FAMILIAR_TRACE_BOTS ?? ""): boolean {
  const names = selected.toLowerCase().split(",").map((bot) => bot.trim()).filter(Boolean);
  return names.includes("*") || names.includes(name.toLowerCase());
}

type Stack = { name: string; count: number };

// A grid click can lift the entire stack out of inventory between ticks.
// Snapshot it before decisions run. External windows have separate slots.
export function inventoryCursor(bot: { currentWindow: unknown; inventory: { selectedItem: Stack | null } }) {
  const stack = !bot.currentWindow && bot.inventory.selectedItem;
  return stack ? { name: stack.name, count: stack.count } : undefined;
}

// Fields read by the broadcast, plus errors, provider usage and cooldowns.
const KEEP = ["groupRate", "brokenPromises", "engine", "engineMs", "engineUsage", "planner", "menuState", "usage", "plan", "review", "sentBack", "paused", "skipped", "commitment", "searchCandidate", "materialCandidate", "materialSkip", "errors", "error"];
const SIGNALS = ["dopamine", "patience", "alarm", "focus", "arousal"];

/** Compact only at the file boundary. Preserve state, actions, outcomes and timing. */
export function compactTick(entry: TickLog): TickLog & { logDetail: "compact" } {
  const { selection: _selection, regions, signals, ...rest } = entry;
  return {
    ...rest,
    logDetail: "compact",
    signals: Object.fromEntries(SIGNALS.filter((key) => signals[key]).map((key) => [key, signals[key]!])),
    regions: regions.map(({ trace, ...region }) => {
      if (!trace) return region;
      const kept: Record<string, unknown> = {};
      for (const key of KEEP) if (trace[key] !== undefined) kept[key] = trace[key];
      if (region.region === "insula") kept.line = trace.line;
      if (region.region === "cingulate") {
        kept.trouble = trace.trouble;
        kept.control = trace.control;
      }
      return Object.keys(kept).length ? { ...region, trace: kept } : region;
    }),
  };
}

/** Record startup conditions once. Resource samples cover the bot process only. */
export function recordTicks(full: boolean, bot: string, engine: DecisionEngine | null, planner: Planner,
  history: { runs: number; skills: number; recipes: number; memories: number }, contactWords?: "personal" | "social") {
  const env = process.env;
  const run = {
    bot, history, node: process.version,
    revision: env.FAMILIAR_RUN_REVISION || null, dirty: env.FAMILIAR_RUN_DIRTY ? env.FAMILIAR_RUN_DIRTY === "true" : null,
    seed: env.FAMILIAR_RUN_SEED || null, track: contactWords ? "emergent" : env.FAMILIAR_RUN_TRACK || null,
    ...(contactWords && { contactWords }), population: Number(env.FAMILIAR_RUN_POPULATION) || null,
    engine: engine?.name ?? "local", engineModel: engine?.model, planner: planner.name, plannerModel: planner.model,
  };
  let lastSample: number | undefined;
  return (entry: TickLog, cursor?: Stack) => {
    const tick = !full ? compactTick(entry) : cursor ? { ...entry, inventoryCursor: cursor } : entry;
    if (lastSample !== undefined && entry.timestamp - lastSample < 30_000) return tick;
    const first = lastSample === undefined;
    lastSample = entry.timestamp;
    const { userCPUTime, systemCPUTime, maxRSS } = process.resourceUsage();
    const resources = { cpuMs: (userCPUTime + systemCPUTime) / 1000, peakRssKiB: maxRSS };
    return { ...tick, ...(first && { run }), resources };
  };
}
