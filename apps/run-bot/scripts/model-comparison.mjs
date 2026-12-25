// M4 only. Live Minecraft finalists belong to M5.
import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { candidates, caps, loads, schedule } from "./comparison.ts";
import { directory, inputOf, score, verify } from "./decision-set.ts";
import { prepareComparison } from "./model-shortlist.ts";
import { panel } from "./comparison-panel.mjs";

const keys = ["q4", "q9", "jev", "luna", "haiku"];
const json = file => JSON.parse(readFileSync(file, "utf8"));
const hash = file => createHash("sha256").update(readFileSync(file)).digest("hex");
export const thresholds = {
  correct: 0.90, category: 0.75, invalid: 0, urgentMisses: 0,
  fastP95Ms: 250, plannerP95Ms: 5000, urgentP95Ms: 250,
  fastPerHour: 5357 / 0.754, plannerPerHour: 240,
};
export const folder = (root, width) => join(root, width ? String(width) : "dev");

export function readPanel(dir, arm) {
  return {
    ...json(join(dir, arm + ".json")),
    rows: readFileSync(join(dir, arm + ".jsonl"), "utf8").trim().split("\n").map(JSON.parse),
  };
}

// Freeze the exact adapters, prompts, rules, gates and dev evidence before dispatch.
// Keep live metadata timestamps separate, but reject a different rate or revision.
export function configuration(root) {
  const dir = folder(root, 0);
  const dev = verify().panels.get("dev");
  const scripts = ["comparison.ts", "comparison-panel.mjs", "comparison-hosted.mjs", "comparison-mlx.py",
    "decision-set.ts", "model-comparison.mjs", "../../../packages/engine-openai/dist/openai-planner.js",
    "../../../packages/engine-claude/dist/claude-planner.js", "../../../packages/engine-jev/dist/jev-engine.js"];
  return {
    candidates, loads, caps, thresholds, dataset: hash(join(directory, "manifest.json")),
    code: Object.fromEntries(scripts.map(file => [file, hash(join(import.meta.dirname, file))])),
    models: json(join(dir, "model-shortlist.json")).models,
    development: Object.fromEntries(candidates.map(arm => {
      const { rows } = readPanel(dir, arm);
      const result = score(dev, rows);
      return [arm, { digest: hash(join(dir, arm + ".jsonl")), correct: result.correct, missed: result.missed }];
    })),
  };
}

async function runGroup(root, width) {
  const dir = folder(root, width);
  const lock = width ? json(join(root, "lock.json")) : null;
  if (lock) assert.deepEqual(configuration(root), lock.configuration, "Benchmark changed after lock");
  mkdirSync(dir, { recursive: true });
  const snapshot = await prepareComparison(keys, dir);
  if (lock) assert.deepEqual(snapshot.models, lock.configuration.models);
  const run = async arm => {
    const child = fork(import.meta.filename, ["panel", root, "--paid", String(width), arm], { stdio: "inherit" });
    const [code] = await once(child, "exit");
    assert.equal(code, 0, arm + " panel failed");
  };
  // Same-provider and same-GPU panels are sequential. Independent services may overlap.
  const jobs = await Promise.allSettled([run("rules"), run("q4").then(() => run("q9")),
    run("jev"), run("haiku"), run("luna").then(() => run("hybrid"))]);
  for (const j of jobs) if (j.status === "rejected") throw j.reason;
  const cases = verify().panels.get(width ? "comparison" : "dev").map(inputOf);
  const expected = schedule(cases, width || 1).flat().map(x => x.id);
  for (const arm of candidates) assert.deepEqual(readPanel(dir, arm).rows.map(r => r.id), expected);
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const [mode, root, flag, width, arm] = process.argv.slice(2);
  assert.ok(root, "Supply a fresh run directory");
  if (mode === "lock") {
    const configurationAtLock = configuration(root);
    for (const w of loads) assert.ok(!existsSync(folder(root, w)));
    writeFileSync(join(root, "lock.json"), JSON.stringify({
      lockedUTC: new Date().toISOString(), configuration: configurationAtLock,
    }, null, 2) + "\n", { flag: "wx" });
  } else {
    assert.equal(flag, "--paid", "Explicit paid opt-in required");
    if (mode === "dev") await runGroup(root, 0);
    else if (mode === "compare") {
      for (const n of loads) await runGroup(root, n);
    } else {
      assert.ok(mode === "panel" && process.send && candidates.includes(arm));
      assert.ok(["0", "1", "3", "10"].includes(width));
      await panel(root, folder(root, +width), arm, +width, true);
    }
  }
}
