// Run after pnpm build, from the repository root. Uses disposable Minecraft
// servers, fresh character directories and local Echo decisions throughout.
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { stagedWorld, wait } from "./staged-world.mjs";
import { areaOf } from "@familiar/neocortex";

const cli = resolve("tracks/staged/dist/cli.js");
const revision = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const dirty = String(!!execFileSync("git", ["status", "--porcelain"]).length);
const choices = ["harvest", "collect_drops", "idle"].map(choose => ({ when: "time is day", choose }));
const smoke = process.argv[2] === "--smoke";
assert.ok(process.argv.length === 2 || (smoke && process.argv.length === 3), "Expected no arguments or --smoke");
const root = mkdtempSync(join(tmpdir(), "familiar-regions-"));
function launch({ seed, port }, d, size, name, active) {
  const args = [cli, "--stage", "3", "--host", "127.0.0.1", "--port", port, "--name", name,
    "--engine", "echo", "--planner", "echo", "--choices", JSON.stringify(choices)];
  if (active.length) args.push("--regions", active.join(","));
  const p = spawn(process.execPath, args, { cwd: d, stdio: ["ignore", "pipe", "pipe"], env: {
    HOME: process.env.HOME, PATH: process.env.PATH, FAMILIAR_TRACE_BOTS: "*", FAMILIAR_SKIP_COMMITTED: "0",
    FAMILIAR_KEEP: "3:spruce_log", FAMILIAR_RUN_SEED: String(seed), FAMILIAR_RUN_TRACK: "staged:stage-3",
    FAMILIAR_RUN_POPULATION: String(size), FAMILIAR_RUN_REVISION: revision, FAMILIAR_RUN_DIRTY: dirty,
  } });
  let log = "";
  for (const s of [p.stdout, p.stderr]) s.on("data", chunk => { log += chunk; });
  const exit = once(p, "close");
  return {
    running: () => p.exitCode === null && p.signalCode === null,
    regions: () => log.match(/Regions: (.+)\. Engine: echo\. Planner: echo\./)?.[1].split(", "),
    async close() {
      p.kill("SIGINT");
      const timer = setTimeout(() => p.kill("SIGKILL"), 7000);
      await exit;
      clearTimeout(timer);
      writeFileSync(join(d, name + ".txt"), log);
    },
  };
}

async function trial(server, size, off, order, all) {
  const { i, seed, cmd } = server;
  const number = String(order).padStart(2, "0");
  const d = join(root, [seed, size, number, off].join("-"));
  mkdirSync(d);
  mkdirSync(join(d, "logs"));
  mkdirSync(join(d, "data"));
  writeFileSync(join(d, "bots.json"), "{}");
  const before = cmd(["seed", "list", "time set 1000", "kill @e[type=husk]", "kill @e[type=item]",
    "kill @e[type=experience_orb]", "fill -22 206 -22 22 212 22 air", "gamerule mob_drops false"]);
  assert.ok(before.includes("Seed: [" + seed + "]") && before.includes("0 of a max"), before);
  const names = Array.from({ length: size }, (_, j) => "TestR" + size + number + String.fromCharCode(65 + j));
  const active = off === "full" ? [] : [...new Set(all.map(areaOf))].filter(a => a !== off);
  const bots = names.map(name => launch(server, d, size, name, active));
  const meta = { seed, size, off, order, names, active };
  try {
    for (let n = 0; !bots.every(b => b.regions()) || readdirSync(join(d, "logs")).length < size; n++) {
      assert.ok(n < 220 && bots.every(b => b.running()), d + " failed startup");
      await wait(100);
    }
    all ??= bots[0].regions();
    for (const bot of bots) assert.deepEqual(bot.regions(), all.filter(r => areaOf(r) !== off));
    const z = [3, -4, 5][i];
    const extent = size === 1 ? 3 : 9;
    meta.startSetup = cmd(["list", ...names.flatMap((name, j) => [
      "tp " + name + " " + (0.5 + [0, -6, 6][j]) + " 206 0.5 " + (z < 0 ? 180 : 0) + " 0",
      "give " + name + " iron_axe", "give " + name + " bread 5",
    ]), "fill -" + extent + " 206 " + z + " " + extent + " 206 " + z + " spruce_log"]);
    assert.ok(meta.startSetup.includes("Successfully filled " + (2 * extent + 1) + " block"), meta.startSetup);
    meta.start = Date.now();
    const until = ms => wait(Math.max(0, ms + meta.start - Date.now()));
    await until(4000);
    meta.pulse = cmd(['execute as @a at @s run summon husk ~2 ~ ~ {NoAI:1b,Silent:1b,PersistenceRequired:1b,Invulnerable:1b}']);
    meta.alarm = Date.now();
    await until(6200);
    meta.clear = cmd(["kill @e[type=husk]", 'kill @e[type=item,nbt={Item:{id:"minecraft:rotten_flesh"}}]']);
    meta.safe = Date.now();
    await until(14000);
    meta.result = cmd(["list", ...names.map(n => "clear " + n + " spruce_log 0")]);
    meta.end = Date.now();
    assert.ok(meta.result.includes(size + " of a max") && bots.every(b => b.running()), meta.result);
    writeFileSync(join(d, "trial.json"), JSON.stringify(meta, null, 2));
    console.log(seed, size, order, off);
    return all;
  } finally {
    await Promise.all(bots.map(b => b.close()));
  }
}

async function sweep(server) {
  if (smoke) {
    const { auditTrial } = await import("./region-audit.ts");
    const all = await trial(server, 3, "full", 0);
    await trial(server, 3, "prefrontal", 1, all);
    for (const dir of readdirSync(root)) auditTrial(join(root, dir), all);
    console.log("Verified three-bot control and planner omission");
    return;
  }
  const sizes = server.i === 1 ? [3, 1] : [1, 3];
  const all = await trial(server, sizes[0], "full", 0);
  const mechanisms = [...new Set(all.map(areaOf))];
  await trial(server, sizes[1], "full", 0, all);
  // Rotate order by world and reverse the other population. Bracket each half with controls.
  const half = Math.ceil(mechanisms.length / 2) + 1;
  for (let order = 1; order <= mechanisms.length + 2; order++) {
    for (const size of order % 2 ? sizes : sizes.toReversed()) {
      const k = order - (order > half ? 2 : 1);
      const index = (9 * server.i + (size === 1 ? k : mechanisms.length - 1 - k)) % mechanisms.length;
      const off = order === half || order === mechanisms.length + 2 ? "full" : mechanisms[index];
      await trial(server, size, off, order, all);
    }
  }
}

console.log("Trial directory", root);
const results = await Promise.allSettled((smoke ? [0] : [0, 1, 2]).map(i => stagedWorld(i, 41901 + i, sweep)));
for (const result of results) if (result.status === "rejected") throw result.reason;
