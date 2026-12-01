// The frontopolar cortex's part of the brain report, from a tick log: branch overruns and pruned
// set-aside goals, prospective watches and deferred intentions fired, counterfactual `explore`
// peaks, and model-based vs habit reliability arbitration (`deliberate`).
//   pnpm brain-report logs/player-....jsonl     (the FRONTOPOLAR section)

export interface FrontopolarTick {
  timestamp: number;
  regions: { region: string; proposals?: { action: { skill?: string }; reason: string }[]; trace?: Record<string, unknown> }[];
}

interface Trace {
  overrun?: number;
  droppedAside?: string[];
  clearedOverrun?: boolean;
  watchFor?: string[];
  cue?: { kind: string; id: string; goal: string; skill?: string };
  explore?: { level: number; ongoing: number; best?: { label: string; value: number } };
  deliberate?: number;
  reliability?: { plan: number; habit: number };
  would?: { wakePlanner: boolean; yieldHabit: boolean; fireDeferred: boolean };
  readBy?: { habit?: string; search?: number };
}

const traceOf = (t: FrontopolarTick) => (t.regions.find((r) => r.region === "frontopolar")?.trace ?? null) as Trace | null;

export function frontopolarReport(ticks: FrontopolarTick[]): string[] {
  const traces = ticks.flatMap((t) => ((tr) => (tr ? [tr] : []))(traceOf(t)));
  if (!traces.length) return ["  no frontopolar cortex in this run (or all its parts are off)"];

  const maxOverrun = Math.max(0, ...traces.map((t) => t.overrun ?? 0));
  const cleared = traces.filter((t) => t.clearedOverrun).length;
  const pruned = traces.flatMap((t) => t.droppedAside ?? []);
  const watchedTicks = traces.filter((t) => (t.watchFor?.length ?? 0) > 0).length;
  const deferredFired = ticks.flatMap((t) => t.regions.find((r) => r.region === "frontopolar")?.proposals ?? []);
  const maxExplore = Math.max(0, ...traces.map((t) => t.explore?.level ?? 0));
  const maxDeliberate = Math.max(0, ...traces.map((t) => t.deliberate ?? 0));
  const habitYieldTicks = traces.filter((t) => t.readBy?.habit === "gives way").length;
  const plannerWakes = traces.filter((t) => t.would?.wakePlanner).length;

  return [
    `  branches: overrun peaked at ${maxOverrun.toFixed(2)}; stalled detours ended: ${cleared}; satisfied set-aside goals pruned: ${pruned.length}${pruned.length ? ` (${[...new Set(pruned)].join(", ")})` : ""}`,
    `  prospective: watched set-aside cues on ${watchedTicks} of ${traces.length} ticks; deferred intentions proposed: ${deferredFired.length}`,
    `  alternatives: explore peaked at ${maxExplore.toFixed(2)}; would wake planner on ${plannerWakes} occasions`,
    `  arbitration: deliberate peaked at ${maxDeliberate.toFixed(2)}; habits gave way to deliberation on ${habitYieldTicks} ticks`,
  ];
}
