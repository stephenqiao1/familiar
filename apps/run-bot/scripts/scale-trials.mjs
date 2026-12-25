// Task 30. One scale and world per invocation. Runs are serial, including
// teardown. An existing run directory is never reused for further requests.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { appendFileSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join, resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import * as zlib from "node:zlib";
import { GroupClock } from "../dist/group-clock.js";
import { InferencePool } from "../dist/inference-pool.js";
import { RequestPool } from "../dist/request-budget.js";
import { prepareComparison } from "./model-shortlist.ts";
import { lanes, receipt, sample } from "./scale-meter.mjs";
import { home, positions, scaleWorld } from "./scale-world.mjs";

const [mode, root, size, world, attempt = "1"] = process.argv.slice(2);
const paid = mode === "--paid", n = Number(size), seed = Number(world);
assert.ok((paid || mode === "--local") && root && [3,10,25,50].includes(n) && [43001,43002,43003].includes(seed));
assert.ok(["1","2"].includes(attempt) && process.argv.length <= 7);
const camps = process.env.SCALE_CAMPS === "1";
assert.ok(!camps || n === 50);
const roster = positions(n,camps);
const arms = ["direct","shared12","shared2","paced2"];
const dir = resolve(root, mode.slice(2) + "-" + n + "-" + seed + "-" + attempt);
mkdirSync(resolve(root), { recursive: true });
mkdirSync(dir);
console.log(dir);
const json = (p, obj) => writeFileSync(p, JSON.stringify(obj) + "\n", { flag: "wx" });
const tock = (p, obj) => appendFileSync(p, JSON.stringify(obj) + "\n");

// Exercise the real providers' client, queue, compression and worker paths on
// loopback first. Scripted HTTP is deterministic and does not use credentials.
const mock = createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks);
  const { questions, model, response_format } = JSON.parse(
    (req.headers["content-encoding"] === "zstd" ? zlib.zstdDecompressSync(raw) : raw).toString());
  const plan = { goal: "Maintain eight spruce logs", reason: "Reserve", steps: [], ifThen: [], holdBack: [],
    wants: [{ item: "spruce_log", count: 8 }], stepsDone: 0, watchFor: [], detail: [] };
  for (const [k, v] of Object.entries({ priority: .5, expect: [], notes: [], dropNotes: [], under: false }))
    if (k in (response_format?.json_schema?.schema.properties ?? {})) plan[k] = v;
  const answers = Object.fromEntries(Object.entries(questions ?? {}).map(([id, q]) => {
    const options = Object.keys(q.criteria ?? {});
    const choice = options.find(o => /collect|harvest/.test(o)) ?? options[0];
    return [id, { type: q.type, choice, confidence: 1, probabilities: { [choice]: 1 }, score: 1, legend: {}, noul: 0 }];
  }));
  await wait(questions ? 75 : 350);
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify(questions ? { model, answers, usage: { input_tokens: 1, output_tokens: 1 } }
    : { model, choices: [{ message: { content: JSON.stringify(plan) } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }));
});
if (paid) {
  process.loadEnvFile();
  assert.ok(process.env.TYPESAFE_API_KEY && process.env.OPENAI_API_KEY);
  await prepareComparison(["jev","gpt41"], dir);
} else {
  mock.listen(0, "127.0.0.1");
  await once(mock, "listening");
}
const loopback = paid ? null : "http://127.0.0.1:" + mock.address().port;
const key = lane => !paid ? "scripted" : lane === "fast" ? process.env.TYPESAFE_API_KEY : process.env.OPENAI_API_KEY;

function observe(bot, path) {
  const usage = join(path, "usage.jsonl");
  bot.on("message", msg => {
    if (msg.inference && msg.body) tock(usage, { key: msg.inference + msg.id, lane: msg.inference, start: Date.now() });
  });
  const send = bot.send.bind(bot);
  bot.send = (msg, ...args) => {
    if (msg.result) tock(usage, { key: msg.inference + msg.id, end: Date.now(), ...receipt(msg.result.status, msg.result.text) });
    return send(msg, ...args);
  };
}

function client(d, name, { port }, m, pools, clock) {
  const path = join(d, name);
  mkdirSync(join(path,"logs"), { recursive: true });
  mkdirSync(join(path,"data",name), { recursive: true });
  json(join(path,"bots.json"), {});
  const env = { HOME: process.env.HOME, PATH: process.env.PATH, FAMILIAR_TRACE_BOTS: "*",
    FAMILIAR_RUN_SEED: String(seed), FAMILIAR_RUN_TRACK: "staged:stage-3", FAMILIAR_RUN_POPULATION: String(n),
    FAMILIAR_KEEP: "8:spruce_log", FAMILIAR_SKIP_COMMITTED: "0", FAMILIAR_OPENAI_MODEL: "gpt-4.1-mini",
    SCALE_DEADLINE: String(m.launch + 90000), ...(loopback && { SCALE_MOCK: loopback }),
    ...(clock && { FAMILIAR_GROUP_MEMBERS: JSON.stringify(roster.map(b => b.name)) }),
    ...(m.shared ? { FAMILIAR_SHARED_INFERENCE: "1" } : {
      FAMILIAR_BUDGET_LANES: "fast,planner", TYPESAFE_API_KEY: key("fast"), OPENAI_API_KEY: key("planner") }) };
  const bot = spawn(process.execPath, ["--import", join(import.meta.dirname,"scale-meter.mjs"),
    resolve("tracks/staged/dist/cli.js"), "--stage", "3", "--host", "127.0.0.1", "--port", String(port),
    "--name", name, "--engine", "jev", "--planner", "openai"],
    { cwd: path, env, stdio: ["ignore","pipe","pipe","ipc"] });
  if (m.shared) observe(bot, path);
  for (const pool of pools) pool.attach(bot, name);
  clock?.attach(bot, name);
  const exit = once(bot, "exit");
  const kill = () => bot.kill("SIGKILL");
  const deadline = setTimeout(kill, Math.max(0, m.launch + 90000 - Date.now()));
  bot.stdout.resume();
  bot.stderr.resume();
  const alive = () => bot.exitCode === null && bot.signalCode === null;
  return { alive, ready: () => readdirSync(join(path,"logs")).some(f => f.endsWith(".jsonl")),
    async stop() {
      if (alive()) bot.kill("SIGINT");
      const force = setTimeout(kill, 5500);
      const result = await exit;
      clearTimeout(deadline);
      clearTimeout(force);
      return result;
    } };
}

async function run(world, arm) {
  await world.restore();
  const d = join(dir, arm);
  mkdirSync(d);
  const shared = arm !== "direct", windowMs = shared ? (arm === "shared12" ? 12 : 2) : null;
  const m = { paid, n, seed, arm, attempt, camps, shared, windowMs, launch: Date.now() };
  const pools = Object.entries(lanes).map(([lane, { url, limit }]) => {
    const budget = new RequestPool(lane, { total: n * limit, perBot: limit, parallel: 8 });
    return shared ? new InferencePool(budget, { url: loopback || url, key: key(lane), deadline: m.launch + 90000 }, windowMs) : budget;
  });
  const clock = arm === "paced2" ? new GroupClock() : null;
  const until = ms => wait(Math.max(0, m.start + ms - Date.now()));
  const clients = [];
  const { cmd } = world, exposed = roster[Math.floor(n/2)];
  console.log(new Date().toISOString(), arm, "launch");
  try {
    for (const { name } of roster) {
      clients.push(client(d, name, world, m, pools, clock));
      if (clients.length % 6 === 0) await wait(420);
    }
    while (!clients.every(c => c.ready())) {
      assert.ok(Date.now() - m.launch < 45000 && clients.every(c => c.alive()), "startup limit");
      await wait(100);
    }
    m.serverStart = await world.resources();
    m.start = Date.now();
    m.hostStart = sample();
    console.log(arm, "ready", m.start-m.launch);
    await until(18000);
    m.loss = Date.now();
    m.removed = await cmd(["clear @a bread"]);
    m.lossAck = Date.now();
    await until(22000);
    m.restore = Date.now();
    await cmd(["give @a bread 16"]);
    m.restoreAck = Date.now();
    await until(27500);
    m.exposed = exposed.name;
    const { name, x, z } = exposed;
    // A shelter or hole built during free work must not occlude the test threat.
    await cmd([`fill ${x-5} 205 ${z-7} ${x+5} 205 ${z+7} stone`,
      `fill ${x-5} 206 ${z-7} ${x+5} 214 ${z+7} air`,
      ...["axes","swords","pickaxes"].map(type => "clear " + name + " #minecraft:" + type)]);
    await until(28000);
    m.threat = Date.now();
    await cmd([home(exposed), `summon husk ${x+.5} 206 ${z+2.5} {NoAI:1b,PersistenceRequired:1b}`]);
    m.threatAck = Date.now();
    await until(33000);
    m.clear = Date.now();
    await cmd(["kill @e[type=husk]"]);
    await until(35000);
    m.end = Date.now();
    m.hostEnd = sample();
    m.final = await cmd(["list", "execute as @a run clear @s spruce_log 0"]);
    m.serverEnd = await world.resources();
    m.alive = clients.filter(c => c.alive()).length;
  } finally {
    m.exits = await Promise.all(clients.map(c => c.stop()));
    for (const p of pools) p.close();
    m.reports = pools.map(p => p.report());
    m.stop = Date.now();
    json(join(d,"meta.json"),m);
    console.log(arm, "shutdown", m.stop-m.launch, m.reports.map(p => [p.granted,p.items,p.peak]));
  }
}
try {
  await scaleWorld(seed,roster,async world => {
    for(let i=0;i<arms.length;i++) await run(world,arms[(i+seed-43001)%arms.length]);
  });
} finally { if (!paid) mock.close(); }
