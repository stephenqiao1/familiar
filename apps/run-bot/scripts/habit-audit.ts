// Offline. Run with node apps/run-bot/scripts/habit-audit.ts spruce_log <full logs...>
import { pathToFileURL } from "node:url";
import type { SkillEvent, TickLog } from "@familiar/contracts";
import { carriedFamilyCount } from "@familiar/minecraft";
import { minecraftDataOf } from "@familiar/minecraft-brain";
import { readReplay } from "./read-replay.ts";
import { byHabit } from "./selection-report.ts";

type Sample = Pick<TickLog, "state" | "regions" | "winner" | "signals" | "skillEvents" | "timestamp">;

/** Count actual main-channel launches separately from votes, repeats and supervision.
 * Inventory gain is an additional check for resource trials, not a universal reward. */
export function auditHabits(ticks: Sample[], item: string) {
  if (!ticks.length) throw new Error("Empty trial");
  const r = { calls: 0, wins: 0, supervised: 0, independent: 0, done: 0, gained: 0,
    failed: 0, interrupted: 0, unresolved: 0, blocked: 0 };
  const amounts = ticks.map(t => {
    const data = minecraftDataOf(t.state);
    if (!data) throw new Error("Expected Minecraft observations");
    return carriedFamilyCount(data.self.inventory, item);
  });
  let run: { start: SkillEvent; before: number } | undefined;
  for (const [i, t] of ticks.entries()) {
    const habit = t.regions.find(a => a.region === "striatum")?.trace;
    const reader = t.regions.find(a => a.region === "instinct");
    if (reader?.trace?.engine !== undefined) r.calls++;
    if (habit?.why) r.blocked++;
    if (byHabit(t)) r.wins++;
    for (const e of t.skillEvents ?? []) {
      if (e.alongside) continue;
      if (e.type === "started") {
        run = undefined;
        const a = t.winner?.action;
        if (e.by !== "striatum" || !byHabit(t) || !a || !("skill" in a) || a.skill !== e.skill || a.target !== e.target) continue;
        if (habit?.asking === true) { r.supervised++; continue; }
        if (habit?.use !== true || habit.asking !== false || (t.signals.habit?.value ?? 0) <= 0 ||
            reader?.error || reader?.trace?.paused !== true || reader.trace.engine !== undefined) continue;
        run = { start: e, before: amounts[i]! };
        r.independent++;
      } else if (run && e.by === "striatum" && e.skill === run.start.skill && e.target === run.start.target &&
                 e.timestamp >= run.start.timestamp) {
        r[e.type]++;
        // A completion can arrive after this tick's state has been sampled.
        const after = t.state.timestamp >= e.timestamp ? i : i + 1;
        if (e.type === "done" && after < ticks.length && amounts[after]! > run.before) r.gained++;
        run = undefined;
      }
    }
  }
  r.unresolved = r.independent - r.done - r.failed - r.interrupted;
  return r;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [item, ...files] = process.argv.slice(2);
  if (!item || !files.length) throw new Error("Expected an inventory item and full log files");
  console.log(JSON.stringify(files.map(file => auditHabits(readReplay<Sample>(file), item))));
}
