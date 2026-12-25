// One isolated client process per panel. The parent preflights and orders panels.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { join, basename } from "node:path";
import { createInterface } from "node:readline";
import { inputOf, verify } from "./decision-set.ts";
import { menu, reflex, schedule } from "./comparison.ts";
import { budget, client } from "./comparison-hosted.mjs";

function power() {
  // macOS whole-machine load in mW, including Minecraft and background work.
  const samples = [];
  const child = spawn("ioreg", ["-rc", "AppleSmartBattery", "-w", "0"]);
  let data = "";
  child.stdout.on("data", d => { data += d; });
  child.on("error", () => {});
  child.on("exit", () => {
    const value = data.match(/"SystemLoad"\s*=\s*(\d+)/);
    if (value) samples.push(Number(value[1]));
  });
  return samples;
}

async function mlx(version) {
  const dir = process.env[version.key.toUpperCase() + "_PATH"];
  assert.equal(basename(dir), version.version.split("@")[1]);
  const child = spawn(process.env.MLX_PYTHON, [join(import.meta.dirname, "comparison-mlx.py"), dir], {
    env: { PATH: process.env.PATH, HOME: process.env.HOME, HF_HUB_OFFLINE: "1" },
    stdio: ["pipe", "pipe", "inherit"],
  });
  const done = once(child, "exit");
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const receive = async () => JSON.parse((await lines.next()).value);
  assert.ok((await receive()).ready);
  return {
    async ask(inputs) {
      const choices = inputs.map(menu);
      const batch = choices.map(({ prompt, actions }) => ({ prompt, count: actions.length }));
      child.stdin.write(JSON.stringify(batch) + "\n");
      const { results, serviceMs, peak, rss } = await receive();
      assert.equal(results.length, inputs.length);
      return results.map(({ tokens, probs }, i) => {
        assert.equal(probs.length, choices[i].actions.length);
        assert.ok(Math.abs(probs.reduce((a, b) => a + b, 0) - 1) < 1e-4);
        const confidence = Math.max(...probs);
        return { ...choices[i].actions[probs.indexOf(confidence)], tokens, confidence, serviceMs, peak, rss };
      });
    },
    async stop() {
      child.stdin.end();
      assert.equal((await done)[0], 0);
    },
  };
}

export async function panel(root, dir, arm, width, paid) {
  const split = width === 0 ? "dev" : "comparison";
  const rounds = schedule(verify().panels.get(split).map(inputOf), width || 1);
  const file = join(dir, arm + ".jsonl");
  const snapshot = JSON.parse(readFileSync(join(dir, "model-shortlist.json")));
  const key = arm === "hybrid" ? "luna" : arm;
  const local = key === "q4" || key === "q9";
  const hosted = !local && key !== "rules";
  const init = performance.now();
  const clients = [];
  if (hosted) {
    assert.ok(paid);
    process.loadEnvFile();
    const reserve = budget(root, key);
    for (const _ of rounds[0]) clients.push(client(key, reserve));
  }
  const worker = local && await mlx(snapshot.models.find(m => m.key === key));
  const samples = [];
  const timer = local && setInterval(() => samples.push(power()), 1000);
  try {
    writeFileSync(file, "", { flag: "wx" });
    const started = Date.now();
    const start = performance.now();
    const initMs = start - init;
    let failures = 0;
    for (const [round, cases] of rounds.entries()) {
      const inputs = cases.map(({ state, questions, plan }) => ({ state, questions, plan }));
      const begin = performance.now();
      const answers = worker ? await worker.ask(inputs) : await Promise.all(inputs.map(async (input, lane) => {
        const queueMs = performance.now() - begin;
        const immediate = (arm === "rules" || arm === "hybrid") && reflex(input);
        const action = immediate || (hosted ? await clients[lane](input) : { skill: "idle", target: null });
        return { ...action, queueMs, ms: performance.now() - begin };
      }));
      const ms = performance.now() - begin;
      const rows = answers.map((answer, lane) => ({
        round, lane, id: cases[lane].id, ms, queueMs: 0, ...answer,
      }));
      appendFileSync(file, rows.map(row => JSON.stringify(row) + "\n").join(""));
      failures += rows.filter(r => r.status !== undefined && r.status !== 200).length;
      if (round === 0 || (round + 1) % 14 === 0)
        console.log(new Date().toISOString(), split, width, arm, round + 1, { failures });
      assert.ok(round > 1 || failures < (width || 1) * 2, "Check provider access");
    }
    const summary = { started, end: Date.now(), initMs, elapsedMs: performance.now() - start,
      clientPeakKiB: process.resourceUsage().maxRSS, systemMW: samples.flat() };
    writeFileSync(join(dir, arm + ".json"), JSON.stringify(summary) + "\n", { flag: "wx" });
  } finally {
    if (timer) clearInterval(timer);
    if (worker) await worker.stop();
  }
}
