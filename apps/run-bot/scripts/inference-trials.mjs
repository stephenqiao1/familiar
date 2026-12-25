// Disposable two-bot worlds. By default use one local scripted server.
// --paid pairs direct and shared Jev/OpenAI clients on three seeds.
import * as zlib from "node:zlib";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { appendFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { connect } from "@familiar/minecraft";
import { InferencePool } from "../dist/inference-pool.js";
import { RequestPool } from "../dist/request-budget.js";
import { readReplay } from "./read-replay.ts";
import { trialDirectory, launchTrialBot, paidUsage } from "./staged-bot.mjs";
import { stagedWorld, wait } from "./staged-world.mjs";

const paid = process.argv[2] === "--paid";
const child = paid && process.argv.length === 5;
if (!child) assert.equal(process.argv.length, paid ? 3 : 2);
const root = child ? process.argv[4] : await trialDirectory("inference", paid);
if (!child) console.log("Trial directory", root);
const names = ["Alder", "Birch"];
const markers = ["violet6719", "silver8263"];
const urls = { fast: "https://api.typesafe.ai/v1/systemone", planner: "https://api.openai.com/v1/chat/completions" };
const local = createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks);
  const body = (req.headers["content-encoding"] === "zstd" ? zlib.zstdDecompressSync(raw) : raw).toString();
  const { questions, model, response_format } = JSON.parse(body);
  const plan = { goal: "Maintain eight spruce logs", reason: "Reserve", steps: [], ifThen: [], holdBack: [],
    wants: [{ item: "spruce_log", count: 8 }], stepsDone: 0, watchFor: [], detail: [] };
  const fields = response_format?.json_schema?.schema.properties ?? {};
  for (const [key, value] of Object.entries({ priority: 0.5, expect: [], notes: [], dropNotes: [], under: false }))
    if (key in fields) plan[key] = value;
  const answers = Object.fromEntries(Object.entries(questions ?? {}).map(([id, q]) => {
    const options = Object.keys(q.criteria ?? {});
    const choice = options.find(o => /collect|harvest/.test(o)) ?? options[0];
    return [id, { type: q.type, choice, confidence: 1, probabilities: { [choice]: 1 }, score: 1, legend: {}, noul: 0 }];
  }));
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify(questions ? { model, answers, usage: { input_tokens: 1, output_tokens: 1 } }
    : { model, choices: [{ message: { content: JSON.stringify(plan) } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }));
});
if (paid && child) {
  process.loadEnvFile();
  assert.ok(process.env.TYPESAFE_API_KEY && process.env.OPENAI_API_KEY);
} else if (!paid) {
  local.listen(0, "127.0.0.1");
  await once(local, "listening");
}

function observe(bot, dir, i) {
  const audit = { own: 0, foreign: 0 };
  const record = r => appendFileSync(join(dir, "usage.jsonl"), JSON.stringify(r) + "\n");
  const key = m => new URL(urls[m.inference]).origin + "/" + m.id;
  bot.on("message", m => {
    if (!m.body) return;
    if (m.body.includes(markers[1-i])) audit.foreign++;
    if (m.inference === "planner" && m.body.includes(markers[i])) audit.own++;
    record({ key: key(m), start: Date.now() });
  });
  const send = bot.send.bind(bot);
  bot.send = (m, ...args) => {
    if (m.result) {
      const { text, status } = m.result;
      if (text.includes(markers[1-i])) audit.foreign++;
      const { usage, model } = status === 200 ? JSON.parse(text) : {};
      record({ key: key(m), model, status, input: usage?.input_tokens ?? usage?.prompt_tokens,
        output: usage?.output_tokens ?? usage?.completion_tokens, cached: usage?.prompt_tokens_details?.cached_tokens ?? 0 });
    }
    return send(m, ...args);
  };
  return audit;
}

async function run({ i, seed, cmd, port }, shared) {
  const dir = join(root, seed + (shared ? "-shared" : "-direct"));
  const dirs = names.map(n => join(dir, n));
  const setup = cmd(["seed", "list", "kill @e[type=!player]", "fill -22 206 -22 22 213 22 air", "time set 1000"]);
  assert.ok(setup.includes("Seed: [" + seed + "]") && setup.includes("0 of a max"));
  for (const [j, name] of names.entries()) {
    const d = dirs[j];
    mkdirSync(join(d, "logs"), { recursive: true });
    mkdirSync(join(d, "data", name), { recursive: true });
    writeFileSync(join(d, "bots.json"), "{}");
    writeFileSync(join(d, "data", name, "notes.json"), JSON.stringify([{ key: "label", text: markers[j], unkept: 0 }]));
    const x = j ? 11 : -11;
    const z = 3 + i;
    const body = await connect({ host: "127.0.0.1", port: Number(port), username: name });
    try {
      cmd(["tp " + name + " " + (x + 0.5) + " 206 0.5 0 0", "clear " + name, "effect clear " + name,
        "effect give " + name + " saturation 1 10 true", "effect give " + name + " instant_health 1 4 true",
        "give " + name + " iron_axe", "give " + name + " spruce_log 7",
        "fill " + (x-2) + " 206 " + z + " " + (x+2) + " 206 " + z + " spruce_log"]);
      await wait(250);
    } finally { body.quit(); }
  }
  for (let j = 0; !cmd(["list"]).includes("0 of a max"); j++) {
    assert.ok(j < 20);
    await wait(100);
  }
  const launch = Date.now();
  const pools = shared ? Object.entries(urls).map(([lane, url]) => {
    const perBot = lane === "fast" ? 240 : 8;
    return new InferencePool(new RequestPool(lane, { total: 2 * perBot, perBot, parallel: 8 }), {
      key: paid ? (lane === "fast" ? process.env.TYPESAFE_API_KEY : process.env.OPENAI_API_KEY) : "local",
      url: paid ? url : "http://127.0.0.1:" + local.address().port, deadline: launch + 90000,
    });
  }) : [];
  const bots = names.map((name, j) => {
    const b = launchTrialBot(dirs[j], name, port, { paid, shared, seed, launch, population: 2 });
    if (shared) b.audit = observe(b.bot, dirs[j], j);
    for (const pool of pools) pool.attach(b.bot, name);
    return b;
  });
  let final, end;
  try {
    await Promise.all(bots.map(b => b.ready()));
    await wait(paid ? 35000 : 12000);
    end = Date.now();
    final = cmd(["list", ...names.map(name => "clear " + name + " spruce_log 0")]);
    assert.ok(final.includes("2 of a max") && end - launch < 90000 && bots.every(b => b.bot.exitCode === null));
  } finally {
    await Promise.all(bots.map(b => b.stop()));
    for (const pool of pools) pool.close();
  }
  const reports = pools.map(p => p.report());
  const meta = { launch, end, final, reports, checks: bots.map(b => b.audit) };
  writeFileSync(join(dir, "meta.json"), JSON.stringify(meta));
  const rows = names.map((name, j) => {
    const d = dirs[j];
    const logs = join(d, "logs");
    const file = join(logs, readdirSync(logs).find(f => f.endsWith(".jsonl")));
    const ticks = readReplay(file).filter(t => t.state.timestamp <= end);
    const selves = ticks.map(t => t.state.data.self);
    const stock = s => s.inventory.spruce_log ?? 0;
    const line = final.split("\n").find(l => l.endsWith("player " + name));
    const held = Number(line.match(/Found (\d+) matching/)[1]);
    const foreign = [file, join(d, "data", name, "notes.json"), join(d, "console.txt")]
      .some(f => readFileSync(f, "utf8").includes(markers[1-j]));
    return { seed, shared, name, ticks: ticks.length, start: stock(selves[0]), held,
      firstMs: ticks.find(t => stock(t.state.data.self) >= 8)?.state.timestamp - launch,
      deaths: Math.max(...selves.map(s => s.deaths)), minHealth: Math.min(...selves.map(s => s.health)),
      errors: ticks.flatMap(t => t.regions).filter(r => r.error).length,
      own: bots[j].audit?.own, foreign: +foreign + (bots[j].audit?.foreign ?? 0),
      ...paidUsage(d, launch) };
  });
  console.log(JSON.stringify({ rows, reports }));
  writeFileSync(join(dir, "results.json"), JSON.stringify({ rows, reports }));
  return { rows, reports };
}

// Docker/RCON setup and teardown use synchronous subprocesses. Each world
// needs its own event loop so those waits cannot delay another world's IPC.
async function pair(i) {
  await stagedWorld(i, 42401+i, async server => {
    for (const mode of paid ? (i === 1 ? [true, false] : [false, true]) : [true])
      await run(server, mode);
  });
}

if (child) {
  const i = Number(process.argv[3]);
  assert.ok([0, 1, 2].includes(i));
  await pair(i);
} else try {
  if (paid) {
    const exits = await Promise.all([0, 1, 2].map(i => once(spawn(process.execPath,
      [...process.execArgv, import.meta.filename, "--paid", String(i), root], { stdio: "inherit" }), "close")));
    for (const [code] of exits) assert.equal(code, 0);
  } else await pair(0);
  const results = readdirSync(root, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => JSON.parse(readFileSync(join(root, entry.name, "results.json"), "utf8")));
  assert.equal(results.length, paid ? 6 : 1);
  for (const { rows, reports } of results) {
    for (const r of rows) {
      assert.ok(r.start === 7 && r.held >= 8 && !r.foreign && !r.deaths && !r.errors && (!r.shared || r.own > 0));
    }
    for (const r of reports) {
      const calls = rows.reduce((n, row) => n + (r.lane === "fast" ? row.jev : row.openai), 0);
      for (const [i, bot] of r.bots.entries()) {
        assert.equal(bot.granted, r.lane === "fast" ? rows[i].jev : rows[i].openai);
        assert.equal(bot.denied + bot.queued + bot.cancelled, 0);
      }
      assert.equal(r.items, calls);
      assert.equal(r.granted, calls);
      assert.equal(r.active, 0);
    }
  }
  assert.ok(results.some(r => r.reports.some(p => p.multiBotBatches)));
} finally {
  if (!paid) local.close();
}
