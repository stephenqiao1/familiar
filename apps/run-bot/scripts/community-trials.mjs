// Three complete world cycles with persistent player data. Daily admission is
// controlled. Once admitted, bots receive no commands, roles or suggested words.
import assert from "node:assert/strict";
import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { connect } from "@familiar/minecraft";
import { trialDirectory, launchTrialBot } from "./staged-bot.mjs";
import { trialWorld, wait } from "./staged-world.mjs";

const [mode, option] = process.argv.slice(2);
assert.ok(["--local", "--paid", "--pilot"].includes(mode) && process.argv.length <= 4);
assert.ok(!option || ["--social", "--personal"].includes(option));
const paid = mode === "--paid";
if (paid) {
  process.loadEnvFile();
  assert.ok(process.env.TYPESAFE_API_KEY && process.env.OPENAI_API_KEY);
}
const root = await trialDirectory("community", paid);
console.log("Trial directory", root);
const cohorts = [["Pip","Lark","Wren"], ["Pip","Lark","Finch"], ["Pip","Wren","Finch"]];
const save = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2));
const inventory = name => "data get entity " + name + " Inventory";
const abilities = name => "data get entity " + name + " abilities";
const store = "data get block 0 206 4 Items";
const clock = ["time query day", "time query daytime", "time query gametime"];

// A client can walk through a shrinking world border and take rapid damage
// at 400 TPS. Use physical walls, leaving all inherited blocks untouched.
function walls(radius) {
  return [-radius, radius].flatMap(k => [
    `fill ${k} 206 ${-radius} ${k} 210 ${radius} barrier replace air`,
    `fill ${1-radius} 206 ${k} ${radius-1} 210 ${k} barrier replace air`,
  ]);
}
function meetingPoint(plot) {
  for (const x of [0,-1,1]) for (const z of [0,-1,1]) {
    if (!plot[[x,206,z].join(",")] && !plot[[x,207,z].join(",")]) return `${x+0.5} 206 ${z+0.5}`;
  }
  throw Error("No clear meeting point");
}

// Same opportunities in both arms, varied patch placement across seeds.
// The plot is built once. Depleted stock and player changes carry forward.
function plot(i) {
  const materials = ["oak_log", "birch_log", "clay", "pumpkin"];
  const patches = [[-4,-3], [4,-3], [-4,3], [4,3]];
  return ["difficulty peaceful", "fill -14 205 -14 14 205 14 bedrock",
    "setworldspawn 0 206 0", ...walls(13),
    "setblock 0 206 4 chest", "setblock 0 206 -4 crafting_table",
    "item replace block 0 206 4 container.0 with apple 6",
    "item replace block 0 206 4 container.1 with oak_planks 6",
    ...patches.map(([x,z], k) => `fill ${x} 206 ${z} ${x*2} 206 ${z*2} ${materials[(k+i)%4]}`),
    "fill -2 206 9 2 206 9 hay_block", "fill -2 206 -9 2 206 -9 melon"];
}

// Read the inherited plot before the meeting. No placements or replenishment.
async function survey(body) {
  await body.waitForChunksToLoad();
  const blocks = {};
  for (let x = -12; x <= 12; x++) for (let z = -12; z <= 12; z++) for (let y = 206; y <= 210; y++) {
    const block = body.blockAt(body.entity.position.floored().set(x, y, z));
    assert.ok(block);
    if (block.name !== "air") blocks[[x,y,z].join(",")] = block.name;
  }
  return blocks;
}

async function community({ i, seed, port, cmd, stats }, personal) {
  const arm = personal ? "personal" : "social";
  const dir = join(root, seed + "-" + arm);
  mkdirSync(dir);
  const previous = new Map();
  const setup = cmd(["seed", ...plot(i), store]);
  save(join(dir, "setup.json"), { i, seed, arm, paid, setup, enclosure:"walls", allowFlight:true });
  async function empty() {
    for (let n = 0; n < 25; n++) {
      if (cmd(["list"]).includes("0 of a max")) return;
      await wait(150);
    }
    throw Error("Logout timeout");
  }
  for (const [index, names] of cohorts.entries()) {
    const day = index + 1;
    const dayDir = join(dir, String(day));
    console.log("Starting", seed, arm, day);
    mkdirSync(dayDir);
    const m = { day, seed, arm, paid, names, sessions: [] };
    // Attach the existing Minecraft accounts before the decision loops.
    // Keep their inventories untouched on re-entry, including the absentee's.
    const bodies = await Promise.all(names.map(username => connect({ host: "127.0.0.1", port: Number(port), username })));
    try {
      m.inherited = await survey(bodies[0]);
      const first = names.filter(n => !previous.has(n));
      m.arrival = cmd(["list", ...names.map(n => "data get entity "+n+" Pos"),
        ...names.map(inventory), store, ...clock]);
      m.start = cmd(["tp @a "+meetingPoint(m.inherited)+" 0 0", ...walls(2),
        ...first.flatMap(n => ["emerald 1","bread 2","iron_axe 1","spruce_log 2"].map(s => "give "+n+" "+s)),
        ...names.map(inventory)]);
      await wait(350);
    } finally { bodies.forEach(b => b.quit()); }
    await empty();
    const children = [];
    try {
      await Promise.all(names.map(async name => {
        const d = join(dayDir, name);
        mkdirSync(join(d, "logs"), { recursive: true });
        const prior = previous.get(name);
        if (prior) cpSync(join(prior,"data"), join(d,"data"), { recursive: true });
        previous.set(name, d);
        const session = { name, launch: Date.now() };
        const child = launchTrialBot(d, name, port, { seed, launch: session.launch, paid, emergent: true,
          personal, communityDay: true, population: 3,
          choices: name === "Pip" ? ["drop_item","idle"] : ["collect_drops","idle"] });
        children.push(child);
        m.sessions.push(session);
        await child.ready();
      }));
      await wait(1800);
      // Only disable the server's airborne timeout. A jump on the client
      // takes many more server ticks at 400 TPS. Verify survival abilities.
      m.opening = cmd(["list", ...names.map(abilities), ...clock, "gamerule advance_time true", "tick rate 400"]);
      m.begin = Date.now();
      await wait(22000);
      m.release = cmd(["fill -2 206 -2 2 210 2 air replace barrier", ...clock]);
      m.free = Date.now();
      const start = Number([...m.opening.matchAll(/The time is (\d+)/g)][2][1]);
      for (;;) {
        assert.ok(Date.now() - m.sessions[0].launch < 192000, "Server below required rate");
        const age = Number(cmd(["time query gametime"]).match(/The time is (\d+)/)[1]);
        if (age - start >= 24200) break;
        await wait(Math.max(250, Math.min(10000, (24200 - age + start) * 2.5)));
      }
      m.closing = cmd(["tick rate 20", "gamerule advance_time false", ...clock, "list", store, ...names.map(inventory), ...names.map(abilities)]);
      await wait(1400);
    } finally {
      m.stop = Date.now();
      await Promise.all(children.map(child => child.stop(12000)));
      children.forEach(({ bot }, k) => Object.assign(m.sessions[k], { exit: bot.exitCode, signal: bot.signalCode }));
      save(join(dayDir,"day.json"),m);
    }
    await empty();
    cmd(["save-all flush"]);
    m.stats = stats();
    m.stock = cmd([store]);
    save(join(dayDir,"day.json"),m);
    console.log("Finished", seed, arm, day, m.stop - m.begin);
    if (mode === "--pilot") break;
  }
}

const seeds = mode === "--pilot" ? [42901] : [42901,42902,42903];
for (const personal of option ? [option === "--personal"] : mode === "--pilot" ? [false] : [false,true]) {
  const runs = await Promise.allSettled(seeds.map((seed,i) =>
    trialWorld(i, seed, world => community(world, personal), { longitudinal: true })));
  for (const run of runs) if (run.status === "rejected") throw run.reason;
}
