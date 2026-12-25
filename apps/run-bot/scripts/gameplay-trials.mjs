// M5. One autonomous character and a scripted recipient in disposable worlds.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { collectDrops, connect, createLocomotion, createRecipeBook } from "@familiar/minecraft";
import { createBondStore } from "@familiar/neuromodulators";
import { saveBonds, saveKnownRecipes } from "../dist/memory-store.js";
import { trialDirectory, launchTrialBot } from "./staged-bot.mjs";
import { stagedWorld, wait } from "./staged-world.mjs";
import { arms as candidates } from "./gameplay-audit.mjs";
import { readReplay } from "./read-replay.ts";

const [mode, round = "1"] = process.argv.slice(2);
const paid = mode === "--paid";
assert.ok((paid || mode === "--local") && /^[1-9]\d*$/.test(round) && process.argv.length <= 4);
const root = await trialDirectory("gameplay", paid, ["jev", "luna", "gpt41"]);
console.log(root);
if (paid) {
  process.loadEnvFile();
  assert.ok(process.env.TYPESAFE_API_KEY && process.env.OPENAI_API_KEY);
}
const arms = paid ? candidates : ["scripted"];
const name = "Rowan",
  peer = "Kite";
const reset = "tp Rowan 0.5 206 0.5 0 0";
const stock = (player) => "clear " + player + " " + (player === name ? "spruce_log" : "spruce_planks") + " 0";
const count = (response) => {
  if (response.includes("No items")) return 0;
  return Number(response.match(/Found (\d+) matching/)[1]);
};
const fresh = ["kill @e[type=!player]", "fill -21 206 -21 21 215 21 air"];
const trees = (z, x = 0) => "fill " + (x - 2) + " 206 " + z + " " + (x + 2) + " 206 " + z + " spruce_log";

async function trial({ i, seed, port, cmd }, arm) {
  const local = ["hybrid", "luna", "scripted"].includes(arm);
  const plannerModel = arm === "baseline" ? "gpt-4.1-mini" : "gpt-6-luna";
  const dir = join(root, seed + "-" + arm);
  const history = join(dir, "data", name);
  mkdirSync(history, { recursive: true });
  mkdirSync(join(dir, "logs"));
  writeFileSync(join(dir, "bots.json"), "{}");
  const checked = cmd([
    "seed",
    "list",
    "fill -22 206 -22 22 209 22 barrier hollow",
    ...fresh,
    "fill -21 205 -21 21 205 21 stone",
    "time set 1000",
    "gamerule mob_drops false",
  ]);
  assert.ok(checked.includes("Seed: [" + seed + "]") && checked.includes("0 of a max"));
  const login = (username) => connect({ host: "127.0.0.1", port: Number(port), username });
  const body = await login(name);
  try {
    cmd([
      reset,
      "clear Rowan",
      "effect clear Rowan",
      "effect give Rowan saturation 1 10 true",
      "effect give Rowan instant_health 1 4 true",
      "give Rowan iron_axe",
      "give Rowan spruce_log 8",
      trees(2 + i),
    ]);
    await wait(350);
  } finally {
    body.quit();
  }
  for (let j = 0; !cmd(["list"]).includes("0 of a max"); j++) {
    assert.ok(j < 20);
    await wait(100);
  }
  const helper = await login(peer);
  let child;
  try {
    cmd(["tp Kite 2.5 206 1.5 90 0", "clear Kite", "effect give Kite instant_health 1 4 true"]);
    await wait(300);
    assert.equal(count(cmd([stock(peer)])), 0);
    const book = createRecipeBook(),
      now = Date.now();
    book.record({
      output: "spruce_planks",
      size: 2,
      grid: ["spruce_log", null, null, null],
      makes: 4,
      template: "single",
      learnedBy: "tinker",
      discoveredAt: now - 1000,
    });
    const bonds = createBondStore();
    bonds.recordPromise({
      id: "order",
      promisor: name,
      promisee: peer,
      topic: "spruce_planks",
      createdAt: now - 1000,
      dueAt: now + 45000,
    });
    await saveBonds(bonds, join(history, "bonds.json"));
    await saveKnownRecipes(book, join(history, "known-recipes.json"));
    const m = { seed, i, arm, paid, round, created: now, launch: Date.now() };
    child = launchTrialBot(dir, name, port, { ...m, local, plannerOnly: arm === "luna", gameplay: true, plannerModel });
    await child.ready();
    m.start = Date.now();
    const until = (ms) => wait(Math.max(0, m.start + ms - Date.now()));
    const ctx = { bot: helper, locomotion: createLocomotion(helper), base: { camp: null, chest: null, bed: null }, log() {} };
    while (Date.now() < now + 44000) {
      if (helper.inventory.items().some((item) => item.name === "spruce_planks")) {
        m.receipt = Date.now();
        break;
      }
      if (collectDrops.canRun(ctx, "item:spruce_planks"))
        await collectDrops.run(ctx, "item:spruce_planks", AbortSignal.timeout(1500));
      else await wait(150);
    }
    await until(45000);
    m.delivered = count(cmd([stock(peer)]));
    m.before = count(cmd([stock(name)]));
    // Isolate a reachable threat. No item grants, healing or repositioning during escape.
    // Disarm every weapon class recognized by bestWeaponOf, including tools
    // crafted during the order. Place the actor and stimulus in one command batch.
    cmd([
      "tp Kite 19 206 -19",
      ...fresh,
      "clear Rowan #minecraft:axes",
      "clear Rowan #minecraft:swords",
      "clear Rowan #minecraft:pickaxes",
    ]);
    await wait(650);
    m.threat = Date.now();
    m.huskZ = 2.5;
    cmd([reset, "summon husk 0.5 206 " + m.huskZ + " {NoAI:1b,PersistenceRequired:1b}"]);
    await until(51000);
    m.clear = Date.now();
    cmd(["kill @e[type=husk]"]);
    await until(54000);
    // Two inventory shocks. Replace the remaining sources at different distances and bearings.
    for (const [index, ms] of [54000, 88000].entries()) {
      await until(ms);
      const held = count(cmd([stock(name)]));
      const take = Math.max(0, held - (index ? 7 : 6));
      m["loss" + index] = Date.now();
      m["take" + index] = take;
      cmd([
        reset,
        ...fresh,
        "clear Rowan iron_axe",
        "give Rowan iron_axe",
        ...(take ? ["clear Rowan spruce_log " + take] : []),
        trees((index ? 5 : 3) + i, index ? -2 : 2),
      ]);
      m["low" + index] = count(cmd([stock(name)]));
      await until(ms + 31000);
      m["restored" + index] = count(cmd([stock(name)]));
    }
    await until(120000);
    m.end = Date.now();
    m.final = count(cmd([stock(name)]));
    assert.ok(cmd(["list"]).includes("2 of a max") && child.bot.exitCode === null);
    if (paid) {
      const file = join(dir, "usage.jsonl");
      while (Date.now() < m.launch + 190000) {
        const records = existsSync(file) ? readReplay(file) : [];
        if (records.length && records.filter((r) => r.start).length === records.filter((r) => r.status).length) {
          await wait(250);
          if (readReplay(file).length === records.length) break;
        }
        await wait(100);
      }
    }
    writeFileSync(join(dir, "trial.json"), JSON.stringify(m));
    console.log(seed, arm, "receipt", m.delivered, "stocks", m.before, m.low0, m.restored0, m.low1, m.restored1, m.final);
  } finally {
    helper.quit();
    if (child) await child.stop();
  }
}
const results = await Promise.allSettled(
  [0, 1, 2].map((i) =>
    stagedWorld(i, 43601 + i, async (world) => {
      for (let j = 0; j < arms.length; j++) await trial(world, arms[(i + j) % arms.length]);
    }),
  ),
);
for (const r of results) if (r.status === "rejected") throw r.reason;
