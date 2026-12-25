// Offline only. A role describes repeated outcomes, never a preference sent to a bot.
import type { SkillEvent } from "@familiar/contracts";
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";

export type Contribution = { role: string; item: string; at: number };

const positive = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n > 0;
function gained(items: unknown, item: string) {
  return !!items && typeof items === "object" && positive((items as Record<string, unknown>)[item]);
}

/** Count one completed operation once, irrespective of its batch size or proposing region. */
export function contribution(e: SkillEvent): Contribution | undefined {
  const c = e.changes;
  if (e.type !== "done" || e.alongside || !c) return;
  const at = e.timestamp;
  if (typeof c.harvested === "string" && positive(c.count) && positive(c.collected))
    return { role: "gatherer", item: c.harvested, at };
  if (typeof c.crafted === "string" && gained(c.gained, c.crafted))
    return { role: "crafter", item: c.crafted, at };
  if (typeof c.placed === "string" && c.placed)
    return { role: "builder", item: c.placed, at };
  if (typeof c.smelted === "string" || typeof c.cooked === "string")
    return { role: "processor", item: String(c.smelted ?? c.cooked), at };
  if (c.stored && typeof c.stored === "object") {
    const stored = Object.keys(c.stored).filter(item => gained(c.stored, item));
    if (stored.length) return { role: "storekeeper", item: stored.join("+"), at };
  }
}

/** Two consecutive contributions establish a role. A one-off task cannot flip it.
 * Start a new episode after a gap instead of joining unrelated bouts of work. */
export function roleHistory(work: readonly Contribution[], gapMs = 30_000) {
  const changes: { role: string; since: number; confirmed: number }[] = [];
  let previous: Contribution | undefined;
  let active: string | undefined;
  for (const result of work) {
    if (previous && result.at < previous.at) throw Error("Work is out of order");
    if (!previous || result.at - previous.at > gapMs) active = undefined;
    else if (result.role === previous.role && active !== result.role && result.at > previous.at) {
      active = result.role;
      changes.push({ role: active, since: previous.at, confirmed: result.at });
    }
    previous = result;
  }
  return changes;
}

// Full and compact logs both carry skill outcomes. Each file is a separate life segment.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.argv[2]) throw Error("Supply one or more bot .jsonl logs");
  for (const file of process.argv.slice(2)) {
    const lines = createInterface({ input: createReadStream(file), crlfDelay: Infinity });
    let run: { bot: string; seed?: string } | undefined;
    const work: Contribution[] = [];
    for await (const line of lines) {
      if (!line.trim()) continue;
      const tick = JSON.parse(line);
      run ??= tick.run;
      if (!run?.bot) throw Error("Missing run metadata in " + file);
      for (const event of tick.skillEvents ?? []) {
        const result = contribution(event);
        if (result) work.push(result);
      }
    }
    if (!run) throw Error("Empty log in " + file);
    console.log(JSON.stringify({ bot: run.bot, seed: run.seed, contributions: work.length, changes: roleHistory(work) }));
  }
}
