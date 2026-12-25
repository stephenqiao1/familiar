// Explicit paid opt-in. Only the fixed synthetic cases below go to the providers.
import assert from "node:assert/strict";
import { appendFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ClaudePlanner } from "@familiar/engine-claude";
import { OpenAIPlanner } from "@familiar/engine-openai";
import { prepareComparison } from "./model-shortlist.ts";

const models = { luna: "gpt-6-luna", gpt41: "gpt-4.1-mini", haiku: "claude-haiku-5-5",
  claude: "claude-sonnet-5-5", sonnet: "claude-sonnet-5-6" };
const [mode, ...only] = process.argv.slice(2);
assert.equal(mode, "--paid");
const efforts = ["medium", "high", "xhigh", "max"];
const effortOnly = only[0] === "--efforts";
const keys = effortOnly ? ["luna"] : only.length ? only : Object.keys(models);
assert.ok(keys.every(k => Object.hasOwn(models, k)) && keys.length === new Set(keys).size);
const dir = mkdtempSync(join(tmpdir(), "familiar-probes-"));
console.log(dir);
await prepareComparison(keys, dir);
process.loadEnvFile();
const remaining = { openai: 16, anthropic: 6 };
const extras = { steps: true, holdBack: true, priority: true, expect: true, notes: true, worth: true, stack: true, veto: true };
const request = {
  abilityNames: ["harvest", "collect", "idle"], currentGoal: null,
  staticContext: "Abilities:\n- harvest: chop a visible log.\n- collect: pick up a dropped item.\n- idle: stay still.\nCondition: carrying N spruce_log.",
  situation: "Day. Healthy. Carrying 7 spruce_log. One dropped spruce_log within reach. Keep 8 spruce_log in reserve.",
};
const cases = {
  plan: request,
  retry: { ...request, sentBack: "A tree is out of reach. Use the nearby dropped item." },
  review: { notes: [], memories: ["A spruce log was within reach."], feeling: null },
  nameRoutine: { steps: [{ skill: "collect", target: "spruce_log" }], doneWhen: "carrying 8 spruce_log", taken: request.abilityNames },
  explain: { way: "Pick up the log", tries: [{ gave: true, facts: ["near"] }, { gave: false, facts: ["far"] }],
    abilities: request.abilityNames, mayBe: ["far"], ruledOut: [] },
};
let failures = 0;
async function probe(key, action, effort) {
  const model = models[key];
  const claude = model.startsWith("claude");
  const provider = claude ? "anthropic" : "openai";
  const row = { model, action, effort: "", status: 0 };
  const transport = async (url, init) => {
    const endpoint = new URL(url);
    assert.equal(endpoint.origin, "https://api." + provider + ".com");
    assert.equal(endpoint.pathname, claude ? "/v1/messages" : "/v1/chat/completions");
    const body = JSON.parse(init.body);
    assert.equal(body.model, model);
    row.effort = body.output_config?.effort ?? body.reasoning_effort ?? "";
    if (effort) row.requested = effort;
    assert.equal(row.effort, effort === "max" ? "xhigh" : effort ?? (claude ? "low" : key === "luna" ? "none" : ""));
    if (claude) {
      assert.equal(body.output_config.format.type, "json_schema");
      assert.equal(body.fallbacks, key === "haiku" ? undefined : "default");
    } else assert.equal(body.response_format.json_schema.strict, true);
    assert.ok(remaining[provider]-- > 0);
    appendFileSync(join(dir, "attempts.txt"), model + " " + action + "\n");
    const start = Date.now();
    const response = await fetch(url, { ...init, redirect: "error" });
    row.ms = Date.now() - start;
    row.status = response.status;
    const data = await response.clone().json();
    if (!response.ok) {
      row.code = data.error?.code ?? data.error?.type;
      return response;
    }
    const u = data.usage;
    assert.ok(data.model === model || data.model.startsWith(model + "-"));
    row.returned = data.model;
    row.read = u.cache_read_input_tokens ?? u.prompt_tokens_details?.cached_tokens ?? 0;
    row.written = u.cache_creation_input_tokens ?? u.prompt_tokens_details?.cache_write_tokens ?? 0;
    row.input = claude ? u.input_tokens : u.prompt_tokens - row.read - row.written;
    row.output = u.output_tokens ?? u.completion_tokens;
    row.stop = data.stop_reason ?? data.choices[0].finish_reason;
    return response;
  };
  const planner = claude ? new ClaudePlanner({ model, extras, fetch: transport }) :
    new OpenAIPlanner({ model, extras, reasoningEffort: effort, baseUrl: "https://api.openai.com/v1", fetch: transport });
  const method = action === "retry" ? "plan" : action;
  try {
    const result = await planner[method](cases[action], AbortSignal.timeout(40000));
    if (method === "plan") {
      assert.ok(result.goal.trim() && result.steps.length);
      assert.ok([...result.steps, ...result.ifThen].every(s => !s.skill || request.abilityNames.includes(s.skill)));
      assert.ok(result.steps.some(s => s.skill === "collect"));
    }
    if (method === "explain") assert.equal(result.because, "far");
    const usage = planner.takeUsage();
    assert.equal(planner.takeUsage(), null);
    // Independent short-context price check in USD per million, including cache traffic.
    const [plain, read, write, output] = key === "gpt41" ? [0.4, 0.1, 0.4, 1.6] :
      key === "luna" || key === "haiku" ? [0.1, 0.01, 0.125, 0.5] : [2, 0.1, 2.5, 10];
    row.usd = Math.round((plain * row.input + read * row.read + write * row.written + output * row.output) * 1000) / 1e9;
    assert.deepEqual(usage, { calls: 1, model: row.returned, inputTokens: row.input, cacheReadTokens: row.read,
      cacheWriteTokens: row.written, outputTokens: row.output, costUsd: row.usd });
    row.pass = true;
  } catch (err) {
    failures++;
    row.pass = false;
    row.issue = err.name;
    row.location = err.stack?.split("\n").find(l => l.includes("planner-probes.mjs:"))?.split("planner-probes.mjs:").pop()?.replace(")", "");
  }
  console.log(JSON.stringify(row));
  appendFileSync(join(dir, "results.jsonl"), JSON.stringify(row) + "\n");
  return row.pass;
}
for (const key of keys) {
  if (effortOnly) {
    for (const effort of efforts) await probe(key, "plan", effort);
    continue;
  }
  const ok = await probe(key, "plan");
  if (!ok || models[key].startsWith("claude")) continue;
  for (const action of ["retry", "review", "nameRoutine", "explain"]) await probe(key, action);
  if (key === "luna") {
    for (const effort of ["low", ...efforts]) await probe(key, "plan", effort);
  }
}
if (failures) process.exitCode = 1;
