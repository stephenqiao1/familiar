// Offline. Run with node apps/run-bot/scripts/order-audit.ts 12:spruce_log <full logs...>
import { pathToFileURL } from "node:url";
import type { ItemWant, SkillEvent, TickLog } from "@familiar/contracts";
import { carriedFamilyCount } from "@familiar/minecraft";
import { minecraftDataOf } from "@familiar/minecraft-brain";
import { readReplay } from "./read-replay.ts";

type Sample = Pick<TickLog, "state" | "skillEvents" | "regions">;

/** Score one continuous order. Offers and observations alone cannot prove receipt. */
export function auditOrder(ticks: Sample[], order: ItemWant) {
  const counts = ticks.map(t => {
    const data = minecraftDataOf(t.state);
    if (!data) throw new Error("Expected Minecraft observations");
    return carriedFamilyCount(data.self.inventory, order.item);
  });
  const met = counts.findIndex(n => n >= order.count);
  const end = met < 0 ? ticks.length - 1 : met;
  const r = { completed: met >= 0, deliveryVotes: 0, competing: 0, deliveryStarts: 0, offers: 0, resumed: false,
    harvestStarts: 0, retargets: 0, noGainRetargets: 0, rejectedRetargets: 0, failedReplacements: 0, interruptedReplacements: 0 };
  if (end < 0) throw new Error("Empty trial");
  const cutoff = ticks[end]!.state.timestamp;
  let run: { start: SkillEvent; base: number; replacement: boolean } | undefined;
  let afterOffer: number | undefined;
  let observation = 0;
  for (let i = 0; i <= end; i++) {
    const tick = ticks[i]!;
    if (i < end && tick.regions.some(region => region.region === "obligation" &&
        region.proposals.some(p => "skill" in p.action && p.action.skill === "share_food"))) {
      r.deliveryVotes++;
      const skill = minecraftDataOf(tick.state)?.current?.skill;
      if (skill === "harvest" || skill === "collect_drops") r.competing++;
    }
    // Only adjacent lifecycle events in the same batch are immediate retargets.
    let interrupted: { target?: string; noGain: boolean } | undefined;
    for (const e of tick.skillEvents ?? []) {
      if (e.alongside || e.timestamp >= cutoff) continue;
      while (observation < end && ticks[observation]!.state.timestamp < e.timestamp) observation++;
      const before = ticks[observation]!.state.timestamp > e.timestamp ? Math.max(0, observation - 1) : observation;
      const replacement = !!interrupted && e.skill === "harvest" && e.target !== interrupted.target;
      if (e.type === "started") {
        if (e.skill === "share_food") r.deliveryStarts++;
        if (e.skill === "harvest") r.harvestStarts++;
        if (replacement) {
          r.retargets++;
          if (interrupted?.noGain) r.noGainRetargets++;
        }
        run = { start: e, base: counts[before]!, replacement };
        interrupted = undefined;
        continue;
      }
      if (e.type === "failed" && (e.reason === "cannot run" || e.reason === "unknown skill")) {
        if (replacement) r.rejectedRetargets++;
        interrupted = undefined;
        continue; // A rejected proposal may leave the old run active.
      }
      interrupted = undefined;
      if (!run || run.start.skill !== e.skill || run.start.target !== e.target) continue;
      if (e.skill === "share_food" && e.type === "done" && e.changes?.shared) {
        r.offers++;
        afterOffer ??= observation;
      }
      if (e.skill === "harvest" && e.type === "interrupted")
        interrupted = { ...e, noGain: counts[observation]! <= run.base };
      if (run.replacement && e.type === "failed") r.failedReplacements++;
      if (run.replacement && e.type === "interrupted" && counts[observation]! <= run.base) r.interruptedReplacements++;
      run = undefined;
    }
    if (afterOffer !== undefined && i > afterOffer && counts[i]! > counts[afterOffer]!) r.resumed = true;
  }
  return r;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [raw, ...files] = process.argv.slice(2);
  const match = /^([1-9]\d*):([a-z0-9_]+)$/.exec(raw ?? "");
  if (!match || !files.length) throw new Error("Expected count:item and full log files");
  const order = { count: Number(match[1]), item: match[2]! };
  console.log(JSON.stringify(files.map(file => auditOrder(readReplay<Sample>(file), order))));
}
