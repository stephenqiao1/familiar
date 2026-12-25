// Only loaded in the paid experiment's bot subprocess. Meter attempts before
// dispatch (including retries). Never log request bodies, headers or responses.
import { appendFileSync } from "node:fs";
const deadline = Number(process.env.TRIAL_END);
const communityDay = process.env.TRIAL_COMMUNITY_DAY === "1";
const gameplay = process.env.TRIAL_GAMEPLAY === "1";
const budget = new Map([
  ["https://api.typesafe.ai", gameplay || communityDay ? 550 : 240],
  ["https://api.openai.com", gameplay ? 100 : communityDay ? 32 : process.env.TRIAL_PLANNER_CAP === "15" ? 15 : 8],
]);
const send = globalThis.fetch;
const log = data => appendFileSync("usage.jsonl", JSON.stringify(data) + "\n");
globalThis.fetch = async (input, options) => {
  const origin = new URL(input?.url ?? input).origin;
  const remaining = budget.get(origin);
  const start = Date.now();
  if (!remaining || !(start < deadline)) {
    log({ blocked: true, start });
    throw new Error("Outside trial budget");
  }
  budget.set(origin, remaining - 1);
  const key = origin + "/" + remaining;
  const planner = origin === "https://api.openai.com" ? JSON.parse(options.body) : null;
  log({ key, start, schema: planner?.response_format?.json_schema?.name, effort: planner?.reasoning_effort });
  const result = await send(input, { ...options, redirect: "error" });
  const ms = Date.now() - start;
  const { usage, model } = result.ok ? await result.clone().json() : {};
  log({ key, status: result.status, ms, model, input: usage?.input_tokens ?? usage?.prompt_tokens,
    written: usage?.prompt_tokens_details?.cache_write_tokens ?? 0,
    cached: usage?.prompt_tokens_details?.cached_tokens ?? 0, output: usage?.output_tokens ?? usage?.completion_tokens });
  return result;
};
