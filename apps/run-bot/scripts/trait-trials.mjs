// pnpm build && node --experimental-strip-types apps/run-bot/scripts/trait-trials.mjs [--smoke|--paid]
// Default is scripted Echo. --paid launches 12 real Jev/OpenAI sessions.
import assert from "node:assert/strict";
import { trialDirectory, launchTrialBot } from "./staged-bot.mjs";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { stagedWorld, wait } from "./staged-world.mjs";

const mode = process.argv[2];
assert.ok(process.argv.length <= 3 && [undefined, "--smoke", "--paid"].includes(mode));
const paid = mode === "--paid";
if (paid) {
  process.loadEnvFile();
  assert.ok(process.env.TYPESAFE_API_KEY && process.env.OPENAI_API_KEY);
}
const root = await trialDirectory("traits", paid);
console.log("Trial directory", root);
const self = "Probe";
const bots = JSON.parse(readFileSync("bots.json", "utf8"));
async function trial({ i, seed, cmd, port }, variant) {
  const profile = variant & 1 ? "Timid" : "Brave";
  const legacy = variant < 2;
  const d = join(root, seed + "-" + variant);
  mkdirSync(join(d, "logs"), { recursive: true });
  const bravery = profile === "Timid" ? 0.2 : 0.8;
  const config = legacy ? { brainstem: { bravery } } : bots[profile];
  writeFileSync(join(d, "bots.json"), JSON.stringify({ [self]: config }));
  const setup = cmd(["seed", "list", "kill @e[type=!player]", "fill -22 206 -22 22 212 22 air",
    "time set 1000", "gamerule mob_drops false"]);
  assert.ok(setup.includes("Seed: [" + seed + "]") && setup.includes("0 of a max"));
  const meta = { seed, variant, profile, legacy, paid, bravery, launch: Date.now() };
  const { bot, ready, stop } = launchTrialBot(d, self, port, meta);
  try {
    await ready();
    const reset = "tp Probe 0.5 206 0.5 0 0";
    cmd([reset, "clear Probe", "effect clear Probe", "effect give Probe saturation 1 10 true",
      "effect give Probe instant_health 1 4 true", "give Probe bread 6", "give Probe spruce_log 8"]);
    await wait(1700);
    // Same stationary, facing mob in each exposure. Reduce movement
    // until the first response. Sprint jumps can still change later distances.
    const expose = distance => cmd([reset, "kill @e[type=husk]",
      "summon husk 0.5 206 " + (0.5 + distance) + " {NoAI:1b,Silent:1b,Invulnerable:1b,Rotation:[180f,0f]}"]);
    cmd(["effect give Probe slowness infinite 255 true"]);
    meta.start = Date.now();
    assert.match(expose(8), /Summoned new Husk/);
    await wait(4800);
    meta.close = Date.now();
    assert.match(expose(2), /Summoned new Husk/);
    await wait(3300);
    meta.clear = Date.now();
    cmd(["kill @e[type=husk]", "effect clear Probe", reset]);
    await wait(1800);
    const z = [3, 4, 5][i];
    meta.work = Date.now();
    cmd([reset, "fill -4 206 " + z + " 4 206 " + z + " spruce_log",
      "give Probe iron_axe", "clear Probe spruce_log 1"]);
    await wait(13000);
    meta.end = Date.now();
    meta.result = cmd(["list", "clear Probe spruce_log 0"]);
    assert.ok(meta.result.includes("1 of a max") && bot.exitCode === null);
    cmd([reset, "clear Probe"]);
    writeFileSync(join(d, "trial.json"), JSON.stringify(meta, null, 2));
    console.log(seed, variant, "finished");
  } finally {
    await stop();
  }
}

const runs = await Promise.allSettled((mode === "--smoke" ? [0] : [0, 1, 2]).map(i =>
  stagedWorld(i, 42201 + i, async server => {
    for (const variant of mode === "--smoke" ? [2, 3] : [[0, 1, 3, 2], [1, 2, 0, 3], [3, 0, 2, 1]][i])
      await trial(server, variant);
  })));
for (const r of runs) if (r.status === "rejected") throw r.reason;
