// Matched groups. Default runs scripted Echo, --paid uses Jev/OpenAI.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { connect, collectDrops, createLocomotion } from "@familiar/minecraft";
import { createBondStore } from "@familiar/neuromodulators";
import { saveBonds } from "../dist/memory-store.js";
import { GroupClock } from "../dist/group-clock.js";
import { stagedWorld, wait } from "./staged-world.mjs";
import { trialDirectory, launchTrialBot } from "./staged-bot.mjs";

const names = ["Alder", "Birch"];
const paid = process.argv[2] === "--paid";
assert.ok(paid || process.argv[2] === "--local" || process.argv.length === 2);
const root = process.argv[4] ?? await trialDirectory("groups", paid);
const far = "tp Helper 31.5 206 31.5";
const home = ["tp Alder -7.5 206 0.5 0 0", "tp Birch 8.5 206 0.5 0 0"];
const stock = names.map(n => "clear " + n + " spruce_log 0");

async function trial({ i, seed, port, cmd }, paced) {
  const dir = join(root, seed + (paced ? "-paced" : "-normal"));
  const dirs = names.map(n => join(dir, n));
  const setup = cmd(["seed", "list", "kill @e[type=!player]", "fill -22 206 -22 22 213 22 air",
    "time set 1000", "fill 29 205 29 32 205 32 stone"]);
  assert.ok(setup.includes("Seed: [" + seed + "]") && setup.includes("0 of a max"));
  const login = username => connect({ host: "127.0.0.1", port: Number(port), username });
  const z = 3 + i;
  for (const [j, name] of names.entries()) {
    const d = dirs[j], x = j ? 8 : -8;
    mkdirSync(join(d, "logs"), { recursive: true });
    mkdirSync(join(d, "data", name), { recursive: true });
    writeFileSync(join(d, "bots.json"), "{}");
    const body = await login(name);
    try {
      cmd([home[j], "clear " + name, "effect clear " + name,
        "effect give " + name + " saturation 1 10 true", "effect give " + name + " instant_health 1 4 true",
        "give " + name + " iron_axe", "give " + name + " spruce_log 7", "give " + name + " bread 16",
        "fill " + (x-2) + " 206 " + z + " " + (x+2) + " 206 " + z + " spruce_log"]);
      await wait(250);
    } finally { body.quit(); }
  }
  for (let n = 0; !cmd(["list"]).includes("0 of a max"); n++) {
    assert.ok(n < 20);
    await wait(100);
  }
  const helper = await login("Helper");
  cmd(["clear Helper", far]);
  const launch = Date.now();
  const m = { seed, paid, paced, launch, due: launch + 9000 };
  for (const [j, name] of names.entries()) {
    const bonds = createBondStore();
    bonds.recordPromise(j ? { id: "late", promisor: "Traveller", promisee: name, topic: "bread",
      createdAt: launch - 5000, dueAt: m.due } : { id: "delivery", promisor: name, promisee: "Helper",
      topic: "bread", createdAt: launch - 5000, dueAt: launch + 60000 });
    await saveBonds(bonds, join(dirs[j], "data", name, "bonds.json"));
  }
  const clock = paced ? new GroupClock() : null;
  const bots = names.map((name, j) => {
    const b = launchTrialBot(dirs[j], name, port, { paid, seed, launch, population: 2,
      group: paced ? names : undefined, choices: ["harvest", "collect_drops", "idle"] });
    clock?.attach(b.bot, name);
    return b;
  });
  const until = ms => wait(Math.max(0, launch + ms - Date.now()));
  try {
    await Promise.all(bots.map(b => b.ready()));
    await until(13000);
    m.work = cmd(stock);
    // Remove remaining sources after scoring. The visitor approaches only one bot.
    cmd(["fill -22 206 -22 22 212 22 air", "kill @e[type=item]", ...home]);
    await wait(500);
    m.arrival = Date.now();
    cmd(["tp Helper -6.5 206 2.5 180 0"]);
    const ctx = { bot: helper, locomotion: createLocomotion(helper), base: { camp: null, chest: null, bed: null }, log() {} };
    // Both players can volunteer gifts. Receiving one cannot tell the
    // visitor whether the promised item is still on the ground.
    while (Date.now() < launch + 20200) {
      if (collectDrops.canRun(ctx, "item:bread")) await collectDrops.run(ctx, "item:bread", AbortSignal.timeout(1200));
      else await wait(100);
    }
    await until(21400);
    m.receipt = cmd(["clear Helper bread 0", far, ...home]);
    await until(23400);
    m.loss = Date.now();
    cmd(names.map(n => "clear " + n + " bread"));
    await until(26000);
    m.restore = Date.now();
    cmd(names.map(n => "give " + n + " bread 24"));
    await until(31000);
    m.fire = Date.now();
    cmd([home[1], "setblock 8 206 0 fire"]);
    await until(34400);
    m.clear = Date.now();
    cmd(["setblock 8 206 0 air"]);
    await until(37000);
    m.end = Date.now();
    m.final = cmd(["list", ...stock]);
    assert.ok(m.final.includes("3 of a max") && m.end - launch < 90000 && bots.every(b => b.bot.exitCode === null));
    writeFileSync(join(dir, "meta.json"), JSON.stringify(m));
    console.log(seed, paced ? "paced" : "normal", "finished");
  } finally {
    helper.quit();
    await Promise.all(bots.map(b => b.stop()));
  }
}

if (process.argv.length === 5) {
  const i = Number(process.argv[3]);
  assert.ok([0, 1, 2].includes(i));
  if (paid) {
    process.loadEnvFile();
    assert.ok(process.env.TYPESAFE_API_KEY && process.env.OPENAI_API_KEY);
  }
  await stagedWorld(i, 42501+i, async server => {
    for (const mode of i === 1 ? [true, false] : [false, true]) await trial(server, mode);
  });
} else {
  console.log("Trial directory", root);
  // Avoid cross-world contention during timed server commands and decisions.
  for (const i of [0, 1, 2]) {
    const [code] = await once(spawn(process.execPath,
      [...process.execArgv, import.meta.filename, paid ? "--paid" : "--local", String(i), root], { stdio: "inherit" }), "close");
    assert.equal(code, 0);
  }
}
