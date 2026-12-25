// Offline only. Compare candidate skip rules with the next recorded choice.
// Usage after pnpm build: node apps/run-bot/scripts/commitment-audit.ts <full logs...>
import { isDoing, type TickLog } from "@familiar/contracts";
import { parseTarget, type MinecraftStateData } from "@familiar/minecraft";
import { minecraftDataOf } from "@familiar/minecraft-brain";
import { readReplay } from "./read-replay.ts";

const files = process.argv.slice(2);
if (!files.length) throw new Error("Give one or more full tick logs");
const summary = () => ({ candidates: 0, switched: 0, byRegion: {} as Record<string, number> });
const materialStats = () => ({
  ticks: 0, calls: 0, withoutGoal: 0, matchingStep: 0, matchingMotorAndStep: 0,
  candidates: 0, candidatesWithoutCall: 0, skips: 0, switches: 0,
});
const result = {
  harvest: materialStats(), collect_drops: materialStats(),
  decisions: 0, committedSkips: 0, commitment: {} as Record<string, number>,
  searchTicks: 0, searchCalls: 0, searchSkips: 0,
  searchCandidates: 0, searchSwitches: 0, searchCandidatesWithoutCall: 0,
  repeated: summary(), approaching: summary(), quiet: summary(), planned: summary(), unopposed: summary(),
};

function quiet(tick: TickLog, before: MinecraftStateData, data: MinecraftStateData) {
  const { self, nearby } = data;
  if (self.displaced || self.locomotion.stuck || self.health < before.self.health || self.deaths !== before.self.deaths ||
      self.air < 20 || self.onFire || self.inLava || self.falling || self.food !== before.self.food ||
      nearby.spoken?.length || nearby.hazards.length || nearby.mobs.some(m => m.hostile) || nearby.sudden.length) return false;
  if (["reflex", "interrupt", "startle", "loaded_response", "cue", "stuck", "replan", "threat", "desperate", "hurt"].some(
    key => (tick.signals[key]?.value ?? 0) > 0)) return false;
  const old = before.self.inventory;
  return Object.keys(old).length === Object.keys(self.inventory).length && Object.entries(old).every(([k, n]) => self.inventory[k] === n);
}

for (const file of files) {
  let previous: TickLog | undefined;
  for (const tick of readReplay<TickLog>(file)) {
    const prior = previous;
    previous = tick;
    const instinct = tick.regions.find(r => r.region === "instinct");
    const active = minecraftDataOf(tick.state)?.current;
    const searching = active?.skill === "look_for" && active.target?.startsWith("nearest:");
    if (searching) result.searchTicks++;
    if (active?.skill === "harvest" || active?.skill === "collect_drops") {
      const stats = result[active.skill];
      const trace = instinct?.trace;
      stats.ticks++;
      // Logged goals are end-of-tick snapshots. Only the runtime marker proves eligibility.
      if (trace?.engine) {
        stats.calls++;
        if (!tick.goal) stats.withoutGoal++;
        const step = tick.goal?.specs[tick.goal.stepsDone];
        const target = active.target ?? undefined;
        if (step?.skill === active.skill && step.target === target) {
          stats.matchingStep++;
          if (tick.regions.some(r => !r.background && r.region === "motor" && r.proposals.some(p =>
            "skill" in p.action && p.action.skill === active.skill && p.action.target === target))) stats.matchingMotorAndStep++;
        }
      }
      if (trace?.materialSkip) stats.skips++;
      if (trace?.materialCandidate && !trace.engine) stats.candidatesWithoutCall++;
      if (trace?.materialCandidate && trace.engine) {
        stats.candidates++;
        if ("skill" in tick.action && !isDoing({ skill: active.skill, target: active.target ?? undefined }, tick.action)) stats.switches++;
      }
    }
    // A rest-only menu can pass the guard in shadow mode without using the engine.
    if (instinct?.trace?.searchCandidate && !instinct.trace.engine) result.searchCandidatesWithoutCall++;
    if (instinct?.trace?.skipped === "committed action") {
      result.committedSkips++;
      if (searching) result.searchSkips++;
    }
    if (!instinct?.trace?.engine) continue;
    result.decisions++;
    const reason = instinct.trace.commitment;
    if (typeof reason === "string") result.commitment[reason] = (result.commitment[reason] ?? 0) + 1;
    if (searching) result.searchCalls++;
    if (instinct.trace.searchCandidate) {
      result.searchCandidates++;
      if (active && "skill" in tick.action && !isDoing({ skill: active.skill, target: active.target ?? undefined }, tick.action)) result.searchSwitches++;
    }
    if (!prior || prior.tick + 1 !== tick.tick) continue;
    const a = minecraftDataOf(prior.state), b = minecraftDataOf(tick.state);
    const run = b?.current;
    if (!a || !b || !run || run.skill !== a.current?.skill || run.target !== a.current.target ||
        !["go_to", "harvest", "return_to_base", "look_for"].includes(run.skill) ||
        prior.skillEvents?.some(e => !e.alongside) || prior.goal?.setAt !== tick.goal?.setAt ||
        prior.goal?.stepsDone !== tick.goal?.stepsDone) continue;
    // Eligibility above uses observation history. Only scoring reads this tick's winner.
    const count = (row: ReturnType<typeof summary>) => {
      row.candidates++;
      if ("skill" in tick.action && !isDoing({ skill: run.skill, target: run.target ?? undefined }, tick.action)) {
        row.switched++;
        const region = tick.winner?.region ?? "unknown";
        row.byRegion[region] = (row.byRegion[region] ?? 0) + 1;
      }
    };
    count(result.repeated);
    if (!run.target || (run.skill !== "harvest" && run.skill !== "go_to")) continue;
    const target = parseTarget(run.target);
    if (target?.kind !== "pos" || a.self.dimension !== b.self.dimension) continue;
    const distance = ({ x, y, z }: typeof a.self.position) => Math.hypot(x - target.x, y - target.y, z - target.z);
    const gain = distance(a.self.position) - distance(b.self.position);
    if (gain < 0.2 || gain > 8) continue;
    count(result.approaching);
    if (!quiet(tick, a, b)) continue;
    count(result.quiet);
    const step = tick.goal?.specs[tick.goal.stepsDone];
    if (step?.skill !== run.skill || step.target !== run.target) continue;
    count(result.planned);
    const motor = tick.regions.find(r => r.region === "motor");
    const same = (p: typeof tick.action) => "skill" in p && p.skill === run.skill && p.target === run.target;
    if (motor?.proposals.some(p => same(p.action)) &&
        !tick.regions.some(r => r.layer === 0 && r.proposals.some(p => !same(p.action)))) count(result.unopposed);
  }
}
console.log(JSON.stringify(result));
