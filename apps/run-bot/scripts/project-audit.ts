// Offline audit of the 180-second work trials. Each directory has a launch
// timestamp in seconds (start) and a single bot's tick trace (logs/*.jsonl).
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { TickLog } from "@familiar/contracts";
import { isTreeLog } from "@familiar/minecraft";
import { minecraftDataOf } from "@familiar/minecraft-brain";

function audit(dir: string) {
  const start = Number(readFileSync(join(dir, "start"), "utf8"));
  const files = readdirSync(join(dir, "logs")).filter(x => x.endsWith(".jsonl"));
  if (!Number.isFinite(start) || files.length !== 1) throw Error("Expected a launch time and one trace");
  const rows: (TickLog & { run?: { seed?: string } })[] = readFileSync(join(dir, "logs", files[0]!), "utf8").trim().split("\n").map(x => JSON.parse(x));
  let logs = 0, sticks = 0, held = 0, first: number | undefined, previous = 0;
  let pickups = 0, gained = 0, flat = 0, harvest = 0, timber = 0, deliveries = 0;
  const products = new Set<string>(), plans = new Set<number>();
  const samples = rows.map(t => ({ time: t.state.timestamp, inv: minecraftDataOf(t.state)!.self.inventory }));
  const reversed = [...samples].reverse();
  let active: number | undefined, seed: string | undefined;
  for (const tick of rows) {
    const elapsed = tick.timestamp / 1000 - start;
    if (elapsed > 180) break;
    seed ??= tick.run?.seed;
    const inv = minecraftDataOf(tick.state)!.self.inventory;
    if (logs >= 8 && sticks >= 4) held += elapsed - previous;
    previous = elapsed;
    logs = Object.entries(inv).reduce((n, [k, count]) => n + (isTreeLog(k) ? count : 0), 0);
    sticks = inv.stick ?? 0;
    if (logs >= 8 && sticks >= 4) first ??= elapsed;
    for (const [item, count] of Object.entries(inv)) {
      if (count && /^(chest|crafting_table|wooden_(axe|sword|hoe|shovel|pickaxe))$/.test(item)) products.add(item);
    }
    const g = tick.goal;
    if (g?.steps.length && g.stepsDone === g.steps.length && g.setBy === "prefrontal") plans.add(g.setAt);
    for (const e of tick.skillEvents ?? []) {
      if (e.alongside || e.timestamp > (start + 180) * 1000) continue;
      if (e.type === "started" && logs >= 8) {
        if (e.skill === "harvest") harvest++;
        if (e.skill === "gather_timber") timber++;
      }
      if (e.type === "done" && e.skill === "share_food") deliveries++;
      if (e.skill !== "collect_drops") continue;
      if (e.type === "started") {
        active = e.timestamp;
        pickups++;
      } else if (active !== undefined) {
        // Bracket a complete attempt with observations, including interrupted
        // ones. An entity disappearing alone isn't evidence of a pickup.
        const before = reversed.find(s => s.time <= active!)?.inv;
        const after = samples.find(s => s.time >= e.timestamp && s.time <= (start + 180) * 1000)?.inv;
        if (before && after) {
          if (Object.entries(after).some(([k, n]) => n > (before[k] ?? 0))) gained++;
          else flat++;
        }
        active = undefined;
      }
    }
  }
  return { seed, first_s: first?.toFixed(1) ?? "", held_s: held.toFixed(1), logs, sticks, timber8: timber, harvest8: harvest,
    pickups, gain: gained, no_gain: flat, unknown: pickups - gained - flat, plans: plans.size, offers: deliveries, products_seen: [...products].sort().join("|") };
}

for (const [i, dir] of process.argv.slice(2).entries()) {
  const result = audit(dir);
  if (!i) console.log(Object.keys(result).join(","));
  console.log(Object.values(result).join(","));
}
