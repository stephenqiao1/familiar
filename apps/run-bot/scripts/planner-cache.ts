// pnpm lint && node apps/run-bot/scripts/planner-cache.ts checks the pairs offline.
// With --live, provide OPENAI_API_KEY and redirect stdout to a fresh CSV. No real bot data.
import { prepareComparison } from "./model-shortlist.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { PlanRequest } from "@familiar/contracts";
import { createWorkspace } from "@familiar/core";
import { CORTEX_ROLE, plannerContext } from "@familiar/engine-claude";
import { OpenAIPlanner } from "@familiar/engine-openai";
import { menuSkills, minecraftSkills } from "@familiar/minecraft";
import { conditionsNote, describeSituation, needsNow, playerConditions, reflexNote } from "@familiar/minecraft-brain";
import { fakeState, inView } from "../../../packages/minecraft-brain/src/state.test-helper.ts";

const old = JSON.parse(readFileSync(new URL("./planner-cache-b4d82c5.json", import.meta.url), "utf8")) as {
  role: string; reflexes: string; conditions: string;
};
const model = "gpt-4.1-mini";
const extras = { steps: true, holdBack: true, priority: true, expect: true, notes: true };
const oldRole = [old.role, CORTEX_ROLE.steps, CORTEX_ROLE.holdBack, CORTEX_ROLE.priority, CORTEX_ROLE.expect, CORTEX_ROLE.notes].join(" ");
const builtins = menuSkills(minecraftSkills);
const ability = (s: { name: string; description: string }) => `- ${s.name}: ${s.description}`;
const reference = [
  reflexNote(new Set(minecraftSkills.map(s => s.name))), conditionsNote(playerConditions(), []),
  "Abilities:", ...builtins.map(ability),
].join("\n");
const routines = [
  { name: "timber", description: "Walk to a tree and harvest two logs." },
  { name: "meal", description: "Take bread from the base chest and eat." },
];
const sequence = [0, 0, 0, 1, 1, 1, 0, 0, 2, 2, 1, 1];
const arms = ["earlier", "current"] as const;
type Arm = typeof arms[number];

function pair(i: number, count: number) {
  const store = createWorkspace();
  const x = i % 12, night = x >= 8;
  const wood = i < 12 ? "oak_log" : "birch_log";
  const logs = x % 4;
  store.update(fakeState({
    self: { position: { x, y: 63, z: i < 12 ? 0 : 8 }, food: 19 - x, foodItems: 2,
      inventory: { bread: 2, [wood]: logs }, distanceToBase: x },
    time: { isNight: night, lightLevel: night ? 5 : 15 },
    nearby: { blocks: [{ id: `pos:${x + 3},63,4`, type: wood, dist: 5, ...inView() }] },
  }, 1000 + i * 5000), null);
  const ws = store.viewFor("prefrontal");
  const needs = [...new Set(needsNow(ws).flatMap(n => [n.name, n.kind]))].join(", ");
  const learned = routines.slice(0, count);
  const offered = [...builtins, ...learned];
  const common = { currentGoal: null, notes: [], woken: "Collect four logs for a shared project. Choose one useful next step." };
  // Keep dynamic observations identical. Only the reference, role and placement of needs/routines vary.
  const facts = describeSituation(ws, [], undefined, [], "prefrontal", 1);
  const earlier: PlanRequest = { ...common, situation: [
    "You plan for a Minecraft player bot. It stays alive and keeps its things at base.", facts,
    old.reflexes, old.conditions.replace("{needs}", needs), "Abilities:", ...offered.map(ability),
  ].join("\n") };
  const current: PlanRequest = { ...common, staticContext: reference, abilityNames: offered.map(s => s.name),
    situation: [facts, `Needs: ${needs}.`, ...(count ? ["Learned routines:", ...learned.map(ability)] : [])].join("\n") };
  assert.deepEqual(plannerContext(earlier).abilityNames, current.abilityNames);
  assert.equal(plannerContext(earlier).dynamicSituation, facts);
  return { earlier, current };
}

const cases = [...sequence, ...sequence].map((count, i, all) => ({
  i, count, menu: i === 0 ? "first" : count === all[i - 1] ? "stable" : "changed",
  requests: pair(i, count),
}));
const limit = 48;
assert.equal(cases.length * arms.length, limit);
const live = process.argv.includes("--live");
let calls = 0;
function client(arm: Arm, transport: typeof fetch) {
  return new OpenAIPlanner({ model, extras, role: arm === "earlier" ? oldRole : undefined,
    apiKey: live ? process.env.OPENAI_API_KEY : "offline", baseUrl: "https://api.openai.com/v1", fetch: transport });
}

// Compare actual serialized schemas, including enum order, before any paid calls.
const captured: { response_format: unknown; messages: { content: string }[] }[] = [];
const capture: typeof fetch = async (_, init) => {
  captured.push(JSON.parse(String(init!.body)));
  return Response.json({ choices: [{ message: { content: JSON.stringify({
    goal: "collect", steps: [], reason: "project", stepsDone: 0, watchFor: [], ifThen: [], detail: [], holdBack: [], wants: [],
    priority: 0.5, expect: [], notes: [], dropNotes: [],
  }) } }] });
};
const mock = { earlier: client("earlier", capture), current: client("current", capture) };
for (const { requests } of cases) {
  for (const arm of arms) await mock[arm].plan(requests[arm]);
  const [a, b] = captured.splice(0);
  assert.deepEqual(a!.response_format, b!.response_format);
  assert.ok(!b!.messages[0]!.content.includes("Learned routines:"));
  assert.ok(b!.messages[0]!.content.endsWith(reference));
}
if (!live) {
  console.log("24 pairs checked with identical observations and schemas. No network calls.");
  process.exit(0);
}
assert.ok(process.env.OPENAI_API_KEY);
console.error(JSON.stringify(await prepareComparison(["gpt41"])));
const transport: typeof fetch = async (url, init) => {
  assert.ok(++calls <= limit);
  assert.equal(url, "https://api.openai.com/v1/chat/completions");
  const body = JSON.parse(String(init!.body));
  body.temperature = 0;
  return fetch(url, { ...init, body: JSON.stringify(body), redirect: "error" });
};
const clients = { earlier: client("earlier", transport), current: client("current", transport) };
console.log("pair,order,arm,menu,routines,model,input,cached,output,ms,usd");
for (const { i, count, menu, requests } of cases) {
  // Repeat the same menu schedule with the opposite arm first in the second half.
  const order = (i + Math.floor(i / sequence.length)) % 2 ? [...arms].reverse() : arms;
  for (const [j, arm] of order.entries()) {
    const planner = clients[arm];
    const start = performance.now();
    await planner.plan(requests[arm], AbortSignal.timeout(45000));
    const ms = (performance.now() - start).toFixed(1);
    const usage = planner.takeUsage()!;
    assert.ok(usage.calls === 1 && usage.model.startsWith(model) && usage.inputTokens + usage.cacheReadTokens > 0);
    const { inputTokens: fresh, cacheReadTokens: cached, outputTokens: output } = usage;
    // Units of one tenth of a microdollar. Round once after adding the tokens.
    const usd = ((4 * fresh + cached + 16 * output) / 1e7).toFixed(7);
    assert.ok(Math.abs(Number(usd) - usage.costUsd) < 0.00000051);
    console.log([i + 1, j + 1, arm, menu, count, usage.model, fresh + cached, cached, output, ms, usd].join(","));
  }
}
assert.equal(calls, limit);
