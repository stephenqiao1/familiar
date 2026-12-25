// Usage: node --experimental-strip-types apps/run-bot/scripts/contact-audit.mjs <root>
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { contactEvidence } from "./contact-evidence.ts";
import { readReplay } from "./read-replay.ts";
import { contactTurns, language, recall } from "./contact-turns.mjs";
import { paidUsage } from "./staged-bot.mjs";

const json = path => JSON.parse(readFileSync(path, "utf8"));
const names = ["Wren", "Pip", "Lark"];
async function audit(seed, arm) {
  const dir = join(process.argv[2], seed + "-" + arm);
  const { paid, personal, together, members, stop, seed: actual } = json(join(dir, "trial.json"));
  assert.deepEqual([actual, personal, ...members.map(m => m.name)], [seed, arm === "personal", ...names]);
  const spread = members[2].launch - members[0].launch;
  assert.ok(together ? spread < 1000 : spread >= 25_000);
  const saved = {}, logs = new Map(), usage = [];
  for (const { name, launch } of members) {
    const d = join(dir, name);
    const files = readdirSync(join(d, "logs")).filter(f => f.endsWith(".jsonl"));
    assert.equal(files.length, 1);
    const ticks = readReplay(join(d, "logs", files[0]));
    logs.set(name, ticks);
    const run = ticks[0].run;
    assert.deepEqual([run.track, run.contactWords, run.bot, run.seed, run.population, run.engine, run.planner],
      ["emergent", arm, name, String(seed), 3, paid ? "jev" : "echo", paid ? "openai" : "echo"]);
    assert.deepEqual(run.history, { runs: 0, memories: 0, skills: 0, recipes: 0 });
    assert.ok(ticks.every((t, i) => t.tick === i) && ticks[0].state.timestamp >= launch &&
      stop - launch < 90_000 && stop - ticks.at(-1).state.timestamp < 4_000);
    assert.equal(language(ticks[0])?.vocabularySize, 0);
    assert.ok(ticks.every(t => !t.state.data.self.reserve));
    assert.ok(ticks.every(t => !t.state.data.nearby.spoken?.some(u => !names.includes(u.speaker))));
    const legacy = join(d, "data", name);
    if (paid) {
      assert.ok(!existsSync(legacy));
      usage.push(paidUsage(d, launch, { plannerCap: 15 }));
    } else {
      assert.ok(!existsSync(join(d, "usage.jsonl")));
      assert.deepEqual(readdirSync(legacy), ["lexicon.json"]);
      assert.equal(json(join(legacy, "lexicon.json")).paduna.uses, 90);
    }
    saved[name] = await recall(join(d, "data", ".emergent", name, "lexicon.json"), "paduna");
  }
  const turns = contactTurns(logs);
  assert.ok(turns.every(t => t.word !== "paduna"));
  const measured = members.every(m => "exit" in m);
  if (measured) assert.ok(members.every(m => m.exit === 0 || ["SIGINT", "SIGKILL"].includes(m.signal)));
  const result = contactEvidence(names, turns, saved);
  const ticks = [...logs.values()].flat();
  const sum = field => usage.reduce((total, r) => total + Number(r[field]), 0);
  const models = field => [...new Set(usage.map(u => u[field]))].join("|");
  return { stage: paid ? "paid" : "echo", arrival: together ? "together" : "delayed", seed, arm, turns: turns.length, ...result, word: result.word ?? "",
    forced: measured ? members.filter(m => m.signal === "SIGKILL").length : "",
    ticks: ticks.length, minHealth: Math.min(...ticks.map(t => t.state.data.self.health)),
    deaths: Math.max(...ticks.map(t => t.state.data.self.deaths)), errors: ticks.flatMap(t => t.regions).filter(r => r.error).length,
    jev: sum("jev"), planner: sum("openai"), jevIn: sum("jevIn"), jevOut: sum("jevOut"),
    plannerIn: sum("plannerIn"), cached: sum("cached"), plannerOut: sum("plannerOut"),
    jevMissing: sum("jevMissing"), plannerMissing: sum("plannerMissing"), usd: sum("usd").toFixed(8),
    jevModel: models("jevModel"), plannerModel: models("plannerModel") };
}

const rows = [];
for (const seed of [42801, 42802, 42803]) {
  for (const arm of ["personal", "social"]) {
    const row = await audit(seed, arm);
    if (!rows.length) console.log(Object.keys(row).join(","));
    console.log(Object.values(row).join(","));
    rows.push(row);
  }
}
assert.equal(new Set(rows.map(r => r.stage + r.arrival)).size, 1);
assert.ok(rows.every(r => r.minHealth === 20 && !r.deaths && !r.errors && r.speakers === 3 && r.listeners === 3));
assert.ok(rows.filter(r => r.arm === "personal").every(r => r.variants === 3 && !r.converged));
assert.ok(new Set(rows.filter(r => r.arm === "social" && r.converged).map(r => r.word)).size >= 2);
