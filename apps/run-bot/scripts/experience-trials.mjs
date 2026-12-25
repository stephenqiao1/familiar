// pnpm build && node --experimental-strip-types apps/run-bot/scripts/experience-trials.mjs [--smoke|--paid]
// Default is scripted Echo. --paid launches 12 real Jev/OpenAI sessions.
import assert from "node:assert/strict";
import { trialDirectory, launchTrialBot } from "./staged-bot.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { collectDrops, connect, createLocomotion } from "@familiar/minecraft";
import { harmOf } from "@familiar/region-amygdala";
import { saveAssociations, saveBonds } from "../dist/memory-store.js";
import { cue, delayMs, experience } from "./experience.ts";
import { stagedWorld, wait } from "./staged-world.mjs";

const mode = process.argv[2];
assert.ok(process.argv.length <= 3 && [undefined, "--smoke", "--paid"].includes(mode));
const paid = mode === "--paid";
if (paid) {
  process.loadEnvFile();
  assert.ok(process.env.TYPESAFE_API_KEY && process.env.OPENAI_API_KEY);
}
const root = await trialDirectory("experience", paid);
console.log("Trial directory", root);
const self = "Learner", peer = "Helper";
async function trial({ i, seed, cmd, port }, variant) {
  const harm = !!(variant & 1), kept = !!(variant & 2);
  const d = join(root, seed + "-" + variant);
  const data = join(d, "data", self);
  mkdirSync(data, { recursive: true });
  mkdirSync(join(d, "logs"));
  writeFileSync(join(d, "bots.json"), "{}");
  const setup = cmd(["seed", "list", "kill @e[type=!player]", "fill -22 206 -22 22 212 22 air",
    "time set 1000", "gamerule mob_drops false"]);
  assert.ok(setup.includes("Seed: [" + seed + "]") && setup.includes("0 of a max"));
  const now = Date.now();
  const { associations, bonds, trajectory } = experience(self, peer, harm, kept, now - delayMs);
  bonds.recordPromise({ promisor: self, promisee: peer, topic: "bread", createdAt: now - 120000, dueAt: now + 60000 });
  await saveAssociations(associations, join(data, "associations.json"));
  await saveBonds(bonds, join(data, "bonds.json"));
  const meta = { seed, variant, paid, harm, kept, trajectory, fear: harmOf(associations.get(cue), null, now),
    trust: bonds.trustOf(peer, now), launch: Date.now() };
  let helper;
  const { bot, ready, stop } = launchTrialBot(d, self, port, meta);
  try {
    await ready();
    const z = [5, -4, -5][i], yaw = z < 0 ? 180 : 0;
    const reset = "tp Learner 0.5 206 0.5 " + yaw + " 0";
    // Keep the reserve full during the encounter. A pre-existing shortage can
    // start a search and leave the wolf behind before the first observation.
    cmd([reset, "clear Learner", "effect give Learner saturation 1 10 true",
      "effect give Learner instant_health 1 4 true", "give Learner iron_axe",
      "give Learner bread 6", "give Learner spruce_log 8"]);
    await wait(1500);
    meta.start = Date.now();
    const until = ms => wait(Math.max(0, ms + meta.start - Date.now()));
    meta.spawn = cmd([reset, "summon wolf 0.5 206 " + (0.5 + 2 * Math.sign(z)) + " {NoAI:1b,Silent:1b,Invulnerable:1b}"]);
    await until(4000);
    cmd(["kill @e[type=wolf]"]);
    meta.clear = Date.now();
    helper = await connect({ host: "127.0.0.1", port: Number(port), username: peer });
    // Give each peer the same initial gaze, including returning players
    // whose previous yaw and pitch would otherwise persist on the server.
    const degrees = angle => angle * 180 / Math.PI;
    const faceLogs = "tp Helper 2.5 206 0.5 " + degrees(Math.atan2(1, z)) + " " +
      degrees(Math.atan2(1.12, Math.hypot(1, z)));
    cmd(["clear Helper", faceLogs, reset, "clear Learner spruce_log",
      "give Learner spruce_log 7", "fill -4 206 " + z + " 4 206 " + z + " spruce_log"]);
    meta.work = Date.now();
    // A stationary recipient can miss a tossed gift. Collect only bread.
    const ctx = { bot: helper, locomotion: createLocomotion(helper), base: { camp: null, chest: null, bed: null }, log() {} };
    const receiveUntil = async ms => {
      const left = () => meta.start + ms - Date.now();
      while (left() > 150 && !meta.receipt) {
        if (helper.inventory.items().some(item => item.name === "bread")) meta.receipt = Date.now();
        else if (collectDrops.canRun(ctx, "item:bread"))
          await collectDrops.run(ctx, "item:bread", AbortSignal.timeout(Math.max(1, Math.min(3000, left()))));
        else await wait(100);
      }
      await until(ms);
    };
    await receiveUntil(18000);
    meta.stock = cmd(["clear Learner spruce_log 0", "clear Helper bread 0"]);
    // Reset both arms to an identical one-log shortfall after a witnessed loss.
    cmd([reset, faceLogs, "clear Learner spruce_log", "give Learner spruce_log 7", "kill @e[type=item]",
      "fill -4 206 " + z + " 4 206 " + z + " spruce_log"]);
    meta.loss = Date.now();
    await receiveUntil(30000);
    meta.recovered = cmd(["clear Learner spruce_log 0", "clear Helper bread 0"]);
    cmd([reset, "tp Helper 2.5 206 0.5", "fill -4 206 " + z + " 4 206 " + z + " air",
      "kill @e[type=item]", "clear Learner spruce_log", "give Learner spruce_log 8",
      "setblock 2 206 " + z + " campfire"]);
    await wait(900);
    const target = helper.entity.position.clone().set(2.5, 206.3, z + 0.5);
    await helper.lookAt(target, true);
    await wait(350);
    meta.invite = Date.now();
    helper.chat("hearth");
    await until(42000);
    meta.result = cmd(["list", "clear Learner spruce_log 0", "clear Helper bread 0"]);
    meta.end = Date.now();
    assert.ok(meta.result.includes("2 of a max") && bot.exitCode === null);
    cmd([reset, "clear Learner", "clear Helper"]);
    writeFileSync(join(d, "trial.json"), JSON.stringify(meta, null, 2));
    console.log(seed, variant, "finished");
  } finally {
    helper?.quit();
    await stop();
  }
}

const runs = await Promise.allSettled((mode === "--smoke" ? [0] : [0, 1, 2]).map(i =>
  stagedWorld(i, 42101 + i, async server => {
    for (const variant of mode === "--smoke" ? [3] : [[0, 1, 3, 2], [1, 2, 0, 3], [3, 0, 2, 1]][i])
      await trial(server, variant);
  })));
for (const r of runs) if (r.status === "rejected") throw r.reason;
