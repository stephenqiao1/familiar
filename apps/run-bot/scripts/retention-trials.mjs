// Task 26. Each arm uses a new directory, a live demonstration and two learner processes.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { collectDrops, connect, craftItem, createLocomotion, createRecipeBook, tinker } from "@familiar/minecraft";
import { loadBonds, saveBonds, saveKnownRecipes } from "../dist/memory-store.js";
import { trialDirectory, launchTrialBot } from "./staged-bot.mjs";
import { stagedWorld, wait } from "./staged-world.mjs";

const paid = process.argv.includes("--paid");
assert.ok(process.argv.slice(2).every(arg => arg === "--paid"));
if (paid) {
  process.loadEnvFile();
  assert.ok(process.env.TYPESAFE_API_KEY && process.env.OPENAI_API_KEY);
}
const root = await trialDirectory("retention", paid);
console.log("Trial directory", root);
const learner = "Learner", product = "spruce_planks";
const reset = "tp Learner 0.5 206 0.5 0 0";
const stock = (who, item) => "clear " + who + " " + item + " 0";
const notebook = (dir, name) => join(dir, "data", name, "known-recipes.json");
const saved = dir => JSON.parse(readFileSync(notebook(dir, learner), "utf8"));
const context = bot => ({ bot, locomotion: createLocomotion(bot), base: { camp: null, chest: null, bed: null }, log() {} });

async function trial({ i, seed, port, cmd }, kind) {
  const dir = join(root, seed + "-" + kind);
  const study = join(dir, "study"), recall = join(dir, "recall");
  for (const d of [study, recall]) {
    mkdirSync(join(d, "logs"), { recursive: true });
    mkdirSync(join(d, "data"));
    writeFileSync(join(d, "bots.json"), "{}");
  }
  const m = { seed, kind, paid, z: 5 + i };
  const login = username => connect({ host: "127.0.0.1", port: Number(port), username });
  async function roster(expected) {
    for (let n = 0; n < 25; n++) {
      const list = cmd(["list"]);
      if (list.includes(expected.length + " of a max") && expected.every(name => list.includes(name))) return list;
      await wait(100);
    }
    throw Error("Unexpected players in " + dir);
  }
  async function resetBody(work) {
    const body = await login(learner);
    try {
      cmd([reset, "clear Learner", "effect clear Learner", "effect give Learner instant_health 1 4 true",
        "effect give Learner saturation 1 10 true", "give Learner spruce_log 8", ...(work ? ["give Learner iron_axe"] : [])]);
      await wait(300);
    } finally { body.quit(); }
    await roster([]);
  }
  async function session(d, phase, run) {
    const s = m[phase] = { launch: Date.now() };
    const child = launchTrialBot(d, learner, port, { seed, paid, launch: s.launch });
    s.pid = child.bot.pid;
    try {
      await child.ready();
      s.start = Date.now();
      await run(s);
      s.end = Date.now();
      assert.ok(child.bot.exitCode === null && s.end - s.launch < 90000);
    } finally {
      // Let the process finish closing after its notebook and bonds are flushed.
      await child.stop(15000);
      s.exit = child.bot.exitCode;
      s.stopped = Date.now();
    }
  }

  await roster([]);
  m.setup = cmd(["seed", "kill @e[type=!player]", "fill -22 206 -22 22 213 22 air",
    "time set 1000", "gamerule mob_drops false"]);
  await resetBody(false);
  const inventor = await login("Inventor");
  try {
    // The inventor starts without recipes and probes the game's real crafting grid.
    const ctx = { ...context(inventor), recipes: createRecipeBook() };
    cmd(["tp Inventor 1.5 206 2.5 180 0", "clear Inventor", "give Inventor spruce_log 1"]);
    await wait(300);
    m.probe = await tinker.run(ctx, undefined, AbortSignal.timeout(12000));
    assert.ok(ctx.recipes.has(product), JSON.stringify(m.probe));
    await saveKnownRecipes(ctx.recipes, notebook(study, "Inventor"));
    // A probe can spend its result on further experiments. Show a fresh batch.
    cmd(["clear Inventor", "give Inventor spruce_log 1"]);
    await wait(300);
    m.batch = await craftItem.run(ctx, "item:" + product, AbortSignal.timeout(5000));
    assert.equal(m.batch.status, "done", JSON.stringify(m.batch));
    cmd(["give Inventor flint"]);
    await wait(300);
    const display = kind === "lesson" ? product : "flint";
    await inventor.equip(inventor.inventory.items().find(item => item.name === display), "hand");
    assert.equal(inventor.heldItem?.name, display);
    m.display = Date.now();
    await session(study, "study", async s => {
      s.present = await roster(["Inventor", learner]);
      await wait(4500);
      m.beforeDeparture = existsSync(notebook(study, learner)) ? saved(study) : null;
      inventor.quit();
      m.alone = await roster([learner]);
      m.departed = Date.now();
      await wait(3000);
    });
  } finally { if (!m.departed) inventor.quit(); }
  await roster([]);
  m.saved = saved(study);
  // Move the learner's own complete state unchanged into an otherwise empty launch.
  // The inventor and all their files stay behind. No recipe is seeded on the learner.
  renameSync(join(study, "data", learner), join(recall, "data", learner));
  m.reset = cmd(["kill @e[type=!player]", "fill -22 206 -22 22 213 22 air",
    "time add 24000", "time query day", "fill -3 206 " + m.z + " 3 206 " + m.z + " spruce_log"]);
  await resetBody(true);
  const customer = await login("Customer");
  try {
    cmd(["clear Customer", "tp Customer 1.5 206 2.5 180 0"]);
    await wait(250);
    m.empty = cmd([stock("Customer", product)]);
    const file = join(recall, "data", learner, "bonds.json");
    const bonds = await loadBonds(file);
    m.order = Date.now();
    bonds.recordPromise({ id: "new-order", promisor: learner, promisee: "Customer", topic: product,
      createdAt: m.order, dueAt: m.order + 30000 });
    await saveBonds(bonds, file);
    m.reloaded = saved(recall);
    m.peers = readdirSync(join(recall, "data"));
    await session(recall, "recall", async s => {
      s.present = await roster([learner, "Customer"]);
      const ctx = context(customer);
      // A toss has a 40-tick pickup delay. Trying while it's still airborne
      // can put an entirely reachable drop on the failed-pickup cooldown.
      const drops = new Map();
      customer.on("itemDrop", e => {
        if (e.getDroppedItem?.()?.name === product && !drops.has(e)) drops.set(e, Date.now());
      });
      m.pickups = [];
      while (Date.now() < s.start + 20000) {
        if (customer.inventory.items().some(item => item.name === product)) {
          m.receipt ??= Date.now();
          await wait(100);
        } else if ([...drops].some(([e, time]) => e.isValid && Date.now() - time >= 2000) &&
            collectDrops.canRun(ctx, "item:" + product)) {
          const start = Date.now();
          const result = await collectDrops.run(ctx, "item:" + product, AbortSignal.timeout(1800));
          m.pickups.push({ start, end: Date.now(), status: result.status });
        } else await wait(100);
      }
      m.final = cmd(["list", stock(learner, "spruce_log"), stock("Customer", product)]);
    });
  } finally { customer.quit(); }
  await roster([]);
  writeFileSync(join(dir, "trial.json"), JSON.stringify(m, null, 2));
  console.log(seed, kind, "finished");
}

for (const i of [0, 1, 2]) {
  await stagedWorld(i, 42601 + i, async server => {
    for (const kind of i === 1 ? ["control", "lesson"] : ["lesson", "control"]) await trial(server, kind);
  });
}
