// One isolated bot per session. Echo rehearses the arena locally.
// --paid compares two explicit planners with the same fast engine on each seed.
// --hybrid adds the live default to each paid panel or runs it with scripted Echo offline.
import assert from "node:assert/strict";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { connect } from "@familiar/minecraft";
import { launchTrialBot, paidUsage, trialDirectory } from "./staged-bot.mjs";
import { readReplay } from "./read-replay.ts";
import { stagedWorld, wait } from "./staged-world.mjs";

const hybrid = process.argv[2] === "--hybrid";
const args = process.argv.slice(hybrid ? 3 : 2);
const audit = args[0] === "--audit";
const paid = audit ? readdirSync(args[1]).includes("model-shortlist.json") : args[0] === "--paid";
assert.equal(args.length, audit ? 2 : paid ? 1 : 0);
const root = audit ? args[1] : await trialDirectory(hybrid ? "hybrid" : "planner", paid, ["jev", "gpt41", "luna"]);
console.log(root);
if (paid && !audit) {
  process.loadEnvFile();
  assert.ok(process.env.TYPESAFE_API_KEY && process.env.OPENAI_API_KEY);
}
const models = ["gpt-4.1-mini", "gpt-6-luna", ...(hybrid ? ["local"] : [])];
const name = "Alder";

function replay(dir) {
  const logs = join(dir, "logs");
  return readReplay(join(logs, readdirSync(logs).find(f => f.endsWith(".jsonl"))));
}

// Keep the outcome deadline fixed. Stopping midway through a retry loses its
// receipt and the trace for the entire batch. Wait for a quiet tick instead.
async function settle(dir, deadline) {
  const file = join(dir, "usage.jsonl");
  while (Date.now() < deadline) {
    const events = readReplay(file);
    const starts = events.filter(r => r.start);
    if (starts.length && starts.length === events.filter(r => r.status).length) {
      const expected = starts.filter(r => r.key.startsWith("https://api.openai.com/")).length;
      const landed = replay(dir).flatMap(t => t.regions).reduce((n, r) =>
        n + (r.region === "prefrontal" ? r.trace?.usage?.calls ?? 0 : 0), 0);
      if (expected > 0 && landed === expected && readReplay(file).length === events.length) return;
    }
    await wait(100);
  }
  throw Error("Unsettled trial requests");
}

async function run({ i, seed, cmd, port }, plannerModel) {
  const dir = join(root, seed + "-" + plannerModel);
  mkdirSync(join(dir, "logs"), { recursive: true });
  mkdirSync(join(dir, "data", name), { recursive: true });
  writeFileSync(join(dir, "bots.json"), "{}");
  const setup = cmd(["seed", "list", "kill @e[type=!player]", "fill -22 206 -22 22 213 22 air", "time set 1000"]);
  assert.ok(setup.includes("Seed: [" + seed + "]") && setup.includes("0 of a max"));
  // Set spawn, inventory and facing before the bot learns its home.
  const body = await connect({ host: "127.0.0.1", port: Number(port), username: name });
  try {
    const z = 2 + i;
    cmd([`tp ${name} 0.5 206 0.5 0 0`, "clear " + name, "effect clear " + name,
      `effect give ${name} saturation 1 10 true`, `effect give ${name} instant_health 1 4 true`,
      `give ${name} iron_axe`, `give ${name} spruce_log 7`, `fill -2 206 ${z} 2 206 ${z} spruce_log`]);
    await wait(250);
  } finally { body.quit(); }
  for (let j = 0; !cmd(["list"]).includes("0 of a max"); j++) {
    assert.ok(j < 20);
    await wait(100);
  }
  const launch = Date.now();
  const child = launchTrialBot(dir, name, port, { seed, paid, launch, plannerModel, local: plannerModel === "local", choices: ["harvest", "collect", "idle"] });
  let end, final;
  try {
    await child.ready();
    await wait(paid ? 24000 : 10000);
    end = Date.now();
    final = cmd(["list", `clear ${name} spruce_log 0`]);
    assert.ok(final.includes("1 of a max") && child.bot.exitCode === null && end - launch < 90000);
    if (paid) await settle(dir, Math.min(end + 15000, launch + 80000));
  } finally { await child.stop(); }
  writeFileSync(join(dir, "meta.json"), JSON.stringify({ launch, end, final }));
}

function summarize(seed, arm) {
  const dir = join(root, seed + "-" + arm);
  const local = arm === "local";
  const plannerModel = local ? paid ? "gpt-6-luna" : "echo" : arm;
  const { launch, end, final } = JSON.parse(readFileSync(join(dir, "meta.json"), "utf8"));
  assert.ok(end > launch && end - launch < 90000);
  const ticks = replay(dir);
  const regions = ticks.flatMap(t => t.regions);
  const planners = regions.filter(r => r.region === "prefrontal").map(r => r.trace).filter(Boolean);
  const traced = planners.flatMap(p => p.usage ?? []);
  const selves = ticks.filter(t => t.state.timestamp <= end).map(t => t.state.data.self);
  const row = { seed, planner: plannerModel, start: selves[0].inventory.spruce_log,
    final: Number(final.match(/Found (\d+) matching/)[1]),
    firstMs: ticks.find(t => t.state.timestamp <= end && t.state.data.self.inventory.spruce_log >= 8)?.state.timestamp - launch,
    minHealth: Math.min(...selves.map(s => s.health)), deaths: Math.max(...selves.map(s => s.deaths)),
    errors: regions.filter(r => r.error).length, plans: planners.filter(p => p.plan).length };
  if (hybrid) {
    row.engine = ticks[0].run.engine;
    assert.equal(row.engine, local ? "local" : paid ? "jev" : "echo");
    if (paid) assert.equal(ticks[0].run.plannerModel, plannerModel);
    if (local) assert.ok(!regions.some(r => r.region === "instinct"));
    const timed = ticks.filter(t => t.state.timestamp <= end);
    const decisionMs = timed.map(t => t.decideMs).sort((a, b) => a - b);
    const middle = Math.floor(timed.length / 2);
    const first = selves.findIndex(s => s.inventory.spruce_log >= 8);
    const counts = first < 0 ? [0] : selves.slice(first).map(s => s.inventory.spruce_log ?? 0);
    Object.assign(row, {
      openingAction: timed[0].action.skill ?? "continue",
      harvestMs: timed.find(t => t.action.skill === "harvest")?.timestamp - launch,
      minAfter: Math.min(...counts), maxAfter: Math.max(...counts), ticks: timed.length,
      medianDecisionMs: Number(((decisionMs[middle] + decisionMs[Math.floor((timed.length - 1) / 2)]) / 2).toFixed(2)),
    });
  }
  if (paid) {
    const usage = paidUsage(dir, launch, { plannerModel, restOnly: local });
    if (local) assert.equal(usage.jev, 0);
    const events = readReplay(join(dir, "usage.jsonl"));
    const records = events.filter(r => r.key.startsWith("https://api.openai.com/"));
    const extra = events.filter(r => r.start > end).length;
    const durationMs = end - launch;
    const sum = field => traced.reduce((n, u) => n + u[field], 0);
    const written = records.reduce((n, r) => n + (r.written ?? 0), 0);
    const firstPlanMs = ticks.find(t => t.regions.some(r => r.region === "prefrontal" && r.trace?.plan))?.state.timestamp - launch;
    const stillPoor = planners.filter(p => p.sentBack?.stillPoor).length;
    const planCalls = records.filter(r => r.schema === "familiar_plan").length;
    const retries = planners.filter(p => p.sentBack?.first).length;
    const failedRetries = planners.filter(p => p.sentBack?.failed).length;
    const settings = records.filter(r => r.start).every(r => r.schema?.startsWith("familiar_") &&
      r.effort === (plannerModel === "gpt-6-luna" ? "none" : undefined));
    const plannerUsd = sum("costUsd");
    const matched = planCalls === row.plans + retries && !failedRetries &&
      traced.every(u => u.model === usage.plannerModel) && sum("calls") === usage.openai && sum("outputTokens") === usage.plannerOut &&
      sum("cacheWriteTokens") === written && sum("cacheReadTokens") === usage.cached &&
      sum("inputTokens") + written + usage.cached === usage.plannerIn &&
      Math.abs(plannerUsd + usage.jevIn * 0.042 / 1e6 - Number(usage.usd)) < 1e-8;
    Object.assign(row, usage, { durationMs, extra, written, planCalls, firstPlanMs, retries,
      failedRetries, stillPoor, settings, matched, plannerUsd: plannerUsd.toFixed(9) });
  }
  console.log(JSON.stringify(row));
  return row;
}

// Rotate the three configurations and reset the arena and bot between arms.
const rows = [];
for (const i of [0, 1, 2]) {
  const seed = (hybrid ? 43501 : 43201) + i;
  const order = hybrid ? paid ? [...models.slice(i), ...models.slice(0, i)] : ["local"]
    : paid ? (i === 1 ? models.toReversed() : models) : ["echo"];
  if (!audit) await stagedWorld(i, seed, async world => {
    for (const model of order) await run(world, model);
  });
  for (const model of order) rows.push(summarize(seed, model));
}
const columns = Object.keys(rows[0]);
writeFileSync(join(root, "summary.csv"), [columns, ...rows.map(r => columns.map(k => r[k]))].map(r => r.join(",")).join("\n") + "\n");
for (const r of rows) {
  assert.ok(r.start === 7 && r.final >= 8 && r.firstMs > 0 && r.minHealth === 20 && !r.deaths && !r.errors && r.plans > 0);
  if (hybrid) assert.ok(r.harvestMs > 0 && r.minAfter >= 8);
  if (paid) assert.ok(r.settings && r.matched && !r.jevMissing && !r.plannerMissing);
}
