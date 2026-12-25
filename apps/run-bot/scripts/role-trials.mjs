// Task 27. A common set of orders, no assigned profession or scripted work choice.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { connect, createRecipeBook } from "@familiar/minecraft";
import { createScorebook, createBondStore } from "@familiar/neuromodulators";
import { saveBonds, saveKnownRecipes, saveScorebook } from "../dist/memory-store.js";
import { trialDirectory, launchTrialBot } from "./staged-bot.mjs";
import { stagedWorld, wait } from "./staged-world.mjs";

const mode = process.argv[2];
assert.ok(process.argv.length <= 3 && [undefined, "--smoke", "--pressure", "--paid"].includes(mode));
const paid = mode === "--paid";
if (paid) {
  process.loadEnvFile();
  assert.ok(process.env.TYPESAFE_API_KEY && process.env.OPENAI_API_KEY);
}
const root = await trialDirectory("roles", paid);
console.log("Trial directory", root);
const self = "Worker";
const timber = ["oak_log", "birch_log"];
const boards = ["acacia_planks", "jungle_planks"];
const orders = [...timber, ...boards];
const reset = "tp Worker 0.5 206 0.5 0 0";
const inputs = ["acacia_log", "jungle_log"];
const inspect = ["list", ...[...orders, ...inputs, "spruce_log"].map(item => "clear Worker " + item + " 0")];
const rotations = [[0,3,2,1], [3,1,0,2], [2,0,1,3]];

async function trial({ i, seed, port, cmd }, variant) {
  const d = join(root, seed + "-" + variant);
  const data = join(d, "data", self);
  mkdirSync(data, { recursive: true });
  mkdirSync(join(d, "logs"));
  const curiosity = variant & 1 ? 1 : 0;
  const practiced = variant & 2 ? "craft_item" : "harvest";
  const meta = { seed, variant, paid, curiosity, practiced, phases: [] };
  // Challenge every profile with the same competing scripted suggestion.
  if (mode === "--pressure") meta.choices = ["harvest", "collect_drops", "idle"];
  writeFileSync(join(d, "bots.json"), JSON.stringify({ [self]: { traits: { curiosity } } }));
  const scores = createScorebook();
  for (let n = 0; n < 8; n++) scores.record("day/safe/fed/at_base/alone/steady", practiced, true);
  meta.initialScores = scores.entries();
  await saveScorebook(scores, join(data, "scorebook.json"));
  const book = createRecipeBook();
  boards.forEach((output,k) => book.record({ output, size: 2, grid: [inputs[k], null, null, null],
    makes: 4, learnedBy: "observed", template: "single", discoveredAt: Date.now() - 60000 }));
  await saveKnownRecipes(book, join(data, "known-recipes.json"));

  const z = 3 + i;
  meta.z = z;
  const arena = ["kill @e[type=!player]", "fill -22 206 -22 22 212 22 air",
    "fill -22 205 -22 22 205 22 stone", "time set 1000", "gamerule mob_drops false",
    ...timber.map((item,k) => "setblock " + (k ? 1 : -1) + " 206 " + z + " " + item)];
  // Restore a controlled physical state without touching the brain, its goals,
  // or its scorebook. Only the missing outputs change between later phases.
  function setup(missing) {
    return [...arena, reset, "clear Worker", "effect clear Worker",
      "effect give Worker saturation 1 10 true", "give Worker spruce_log 8", "give Worker iron_axe",
      ...inputs.map(item => "give Worker " + item),
      ...orders.filter(item => !missing.includes(item)).map(item => "give Worker " + item)];
  }
  const body = await connect({ host: "127.0.0.1", port: Number(port), username: self });
  try {
    meta.setup = cmd(["seed", ...setup(orders), "effect give Worker instant_health 1 4 true", ...inspect]);
    assert.ok(meta.setup.includes("Seed: [" + seed + "]"));
    await wait(350);
  } finally { body.quit(); }
  for (let n = 0; !cmd(["list"]).includes("0 of a max"); n++) {
    assert.ok(n < 30);
    await wait(100);
  }
  const bonds = createBondStore();
  meta.topics = i === 0 ? orders : i === 1 ? [...orders].reverse() : [boards[0], timber[0], boards[1], timber[1]];
  const createdAt = Date.now();
  for (const topic of meta.topics)
    bonds.recordPromise({ id: topic, promisor: self, promisee: "Depot", topic, createdAt, dueAt: createdAt + 120000 });
  await saveBonds(bonds, join(data, "bonds.json"));
  meta.launch = Date.now();
  const child = launchTrialBot(d, self, port, meta);
  try {
    await child.ready();
    for (const missing of [orders, ...i === 1 ? [boards, timber] : [timber, boards]]) {
      const start = Date.now();
      const before = missing === orders ? meta.setup : cmd([...setup(missing), ...inspect]);
      const ready = Date.now();
      await wait(missing === orders ? 14000 : missing === timber ? 10500 : 7500);
      const end = Date.now();
      const stock = cmd(inspect);
      meta.phases.push({ missing, start, ready, end, before, stock });
      assert.ok(child.bot.exitCode === null);
    }
  } finally {
    await child.stop(12000);
    meta.exit = child.bot.exitCode;
    meta.stopped = Date.now();
    writeFileSync(join(d, "trial.json"), JSON.stringify(meta, null, 2));
  }
  console.log(seed, variant, "finished");
}

const runs = await Promise.allSettled((mode === "--smoke" ? [0] : [0,1,2]).map(i =>
  stagedWorld(i, 42701 + i, async server => {
    for (const variant of rotations[i]) await trial(server, variant);
  })));
for (const r of runs) if (r.status === "rejected") throw r.reason;
