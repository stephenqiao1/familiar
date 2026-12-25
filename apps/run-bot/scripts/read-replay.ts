import { readFileSync } from "node:fs";

/** Older full logs have no detail marker. Never silently replay missing traces. */
export function readReplay<T>(file: string): T[] {
  return readFileSync(file, "utf8").split("\n").filter(Boolean).map((line) => {
    const tick = JSON.parse(line);
    if (tick.logDetail === "compact") throw new Error(`${file} contains compact ticks. Record a full replay with FAMILIAR_TRACE_BOTS='*'.`);
    return tick as T;
  });
}
