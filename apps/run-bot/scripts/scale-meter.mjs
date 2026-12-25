// A preload in each isolated trial process. No prompts, headers or reply text
// enter the measurement files. Shared HTTP is metered at the launcher instead.
import { appendFileSync } from "node:fs";
import { setInterval } from "node:timers";

export const lanes = {
  fast: { url: "https://api.typesafe.ai/v1/systemone", limit: 160 },
  planner: { url: "https://api.openai.com/v1/chat/completions", limit: 8 },
};

export function receipt(status, text) {
  let model, usage;
  try { ({ model, usage } = JSON.parse(text)); } catch { /* count a missing receipt */ }
  return { status, model, input: usage?.input_tokens ?? usage?.prompt_tokens,
    output: usage?.output_tokens ?? usage?.completion_tokens, cached: usage?.prompt_tokens_details?.cached_tokens ?? 0 };
}

export function sample() {
  const { user, system } = process.cpuUsage();
  return { at: Date.now(), cpu: (user + system) / 1000, rss: process.memoryUsage.rss() };
}

if (process.env.SCALE_DEADLINE) {
  const write = (file, row) => appendFileSync(file, JSON.stringify(row) + "\n");
  setInterval(() => write("cpu.jsonl", sample()), 500).unref();
  const send = globalThis.fetch;
  const counts = { fast: 0, planner: 0 };
  globalThis.fetch = async (url, options) => {
    const lane = Object.keys(lanes).find(l => lanes[l].url === String(url));
    const start = Date.now();
    if (process.env.FAMILIAR_SHARED_INFERENCE || !lane || start >= Number(process.env.SCALE_DEADLINE) ||
        counts[lane] >= lanes[lane].limit) throw Error("Outside trial bounds");
    const key = lane + ++counts[lane];
    write("usage.jsonl", { key, lane, start });
    const result = await send(process.env.SCALE_MOCK || url, { ...options, redirect: "error" });
    const bytes = await result.arrayBuffer();
    write("usage.jsonl", { key, end: Date.now(), ...receipt(result.status, Buffer.from(bytes).toString()) });
    return new Response(bytes, result);
  };
}
