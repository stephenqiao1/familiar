import assert from "node:assert/strict";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { JevEngine } from "@familiar/engine-jev";
import { OpenAIPlanner } from "@familiar/engine-openai";
import { ClaudePlanner } from "@familiar/engine-claude";
import { caps, role } from "./comparison.ts";

const endpoints = {
  jev: "https://api.typesafe.ai/v1/systemone",
  luna: "https://api.openai.com/v1/chat/completions",
  haiku: "https://api.anthropic.com/v1/messages",
};

// One directory for the entire authorization. Reserve an attempt before dispatch,
// including connection failures. A collision stops the run rather than overspending.
export function budget(root, key) {
  assert.ok(Object.hasOwn(caps, key));
  const dir = join(root, "attempts", key);
  mkdirSync(dir, { recursive: true });
  let count = readdirSync(dir).length;
  return () => {
    assert.ok(count < caps[key], "Request cap reached");
    writeFileSync(join(dir, String(++count)), "", { flag: "wx" });
  };
}

export function client(key, reserve, send = fetch) {
  let status, attempted;
  const transport = async (url, init) => {
    assert.equal(String(url), endpoints[key]);
    assert.ok(!attempted);
    reserve();
    attempted = true;
    const response = await send(url, { ...init, redirect: "error" });
    status = response.status;
    return response;
  };
  const options = { role, extras: { steps: true }, fetch: transport };
  const engine = key === "jev" ? new JevEngine({ model: "jev-latest", fetch: transport, timeoutMs: 1500 }) :
    key === "luna" ? new OpenAIPlanner({ ...options, model: "gpt-6-luna", reasoningEffort: "none",
      baseUrl: "https://api.openai.com/v1" }) :
    new ClaudePlanner({ ...options, model: "claude-haiku-5-5", effort: "low" });

  return async ({ state, questions, plan }) => {
    status = 0;
    attempted = false;
    let action;
    try {
      if (key === "jev") {
        const [skill, target] = await engine.decide(state, questions);
        action = { skill: skill.choice, target: target.choice };
      } else {
        const output = await engine.plan(plan, AbortSignal.timeout(15000));
        action = output.steps[0];
      }
    } catch {
      // Never print provider errors or raw responses. Unusable answers still count.
      assert.ok(attempted, "Client failed before reaching approved transport");
    }
    assert.ok(attempted);
    const usage = key === "jev" ? engine.lastTiming()?.usage : engine.takeUsage();
    if (key === "jev" && usage?.inputTokens != null) usage.costUsd = usage.inputTokens * 0.042 / 1e6;
    return { skill: action?.skill ?? "", target: action?.target ?? null, status, usage: usage ?? null };
  };
}
