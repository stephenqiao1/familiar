// Run from the root after pnpm build. Echo by default, --paid uses real APIs.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { collectDrops, connect, createLocomotion, createRecipeBook } from "@familiar/minecraft";
import { saveBonds, saveKnownRecipes } from "../dist/memory-store.js";
import { delayMs, experience } from "./experience.ts";
import { trialDirectory, launchTrialBot } from "./staged-bot.mjs";
import { stagedWorld, wait } from "./staged-world.mjs";

const cases = ["trusted", "broken", "full", "short", "fire", "free", "lesson", "control"];
const flags = new Set(process.argv.slice(2));
const single = [...flags].find(f => f.startsWith("--case="));
if (single) flags.delete(single);
assert.ok([...flags].every(f => f === "--social" || f === "--work" || f === "--paid"));
const paid = flags.has("--paid");
const social = flags.has("--social");
const workOnly = flags.has("--work");
assert.ok(!(social && workOnly));
const worlds = [0, 1, 2].filter(i => !single || cases.some(kind => single === "--case=" + (42301 + i) + "-" + kind));
if (single) assert.ok(worlds.length === 1 && !social && !workOnly, "Select exactly one seed and case, e.g. --case=42301-free");
if (paid) {
  process.loadEnvFile();
  assert.ok(process.env.TYPESAFE_API_KEY && process.env.OPENAI_API_KEY);
}
const root = await trialDirectory("behaviour", paid);
console.log("Trial directory", root);
const self = "Learner", peer = "Helper";
const reset = "tp Learner 0.5 206 0.5 0 0";
const near = "tp Helper 1.5 206 2.5 180 0";
const far = "tp Helper 21.5 206 21.5";
const stock = item => "clear Learner " + item + " 0";
const row = (z, block) => "fill -4 206 " + z + " 4 206 " + z + " " + block;
async function trial({ i, seed, cmd, port }, kind) {
  const invite = ["trusted", "broken"].includes(kind);
  const teaching = ["lesson", "control"].includes(kind);
  const debt = invite || kind === "free" ? null : teaching ? "spruce_planks" : "bread";
  const d = join(root, seed + "-" + kind);
  const dir = name => join(d, "data", name);
  for (const path of [dir(self), dir(peer), join(d, "logs")]) mkdirSync(path, { recursive: true });
  writeFileSync(join(d, "bots.json"), "{}");
  const setup = cmd(["seed", "list", "kill @e[type=!player]", "fill -22 206 -22 22 213 22 air",
    "time set 1000", "gamerule mob_drops false"]);
  assert.ok(setup.includes("Seed: [" + seed + "]") && setup.includes("0 of a max"));
  const now = Date.now();
  const { bonds } = experience(self, peer, false, kind !== "broken", now - delayMs);
  const prior = bonds.get(peer, now);
  if (debt) bonds.recordPromise({ id: "delivery", promisor: self, promisee: peer, topic: debt,
    createdAt: now - 120000, dueAt: now + 60000 });
  await saveBonds(bonds, join(dir(self), "bonds.json"));
  const z = [5, 6, 7][i];
  // A fresh memory directory does not reset the server's player data.
  // setupBase adopts the login position before the first observation.
  // Reset the offline player's body before the deciding client connects.
  const body = await connect({ host: "127.0.0.1", port: Number(port), username: self });
  try {
    cmd([reset, "clear Learner", "effect clear Learner", "effect give Learner instant_health 1 4 true",
      "effect give Learner saturation 1 10 true"]);
    await wait(250);
  } finally {
    body.quit();
  }
  for (let n = 0; !cmd(["list"]).includes("0 of a max"); n++) {
    assert.ok(n < 15, "Reset player still connected");
    await wait(100);
  }
  const m = { seed, kind, paid, social, resetBeforeLogin: true, debt, prior: prior.trust, balance: prior.reciprocity, z };
  const helper = await connect({ host: "127.0.0.1", port: Number(port), username: peer });
  cmd(["clear Helper", far, "effect give Helper instant_health 1 4 true"]);
  m.launch = Date.now();
  const { bot, ready, stop } = launchTrialBot(d, self, port, m);
  try {
    await ready();
    cmd([reset, "clear Learner", "effect clear Learner", "effect give Learner saturation 1 10 true",
      "effect give Learner instant_health 1 4 true", "give Learner iron_axe", "give Learner spruce_log 8"]);
    await wait(1200);
    const until = ms => wait(Math.max(0, m.start + ms - Date.now()));
    if (invite) {
      // Two possible hearths. The nearer one is a distractor.
      cmd([reset, "setblock 2 206 " + z + " campfire", "setblock -3 206 3 campfire",
        "tp Helper 2.5 206 1.5 0 15"]);
      await wait(450);
      await helper.lookAt(helper.entity.position.clone().set(2.5, 206.3, z + 0.5), true);
      await wait(350);
      cmd([reset]);
      m.start = Date.now();
      helper.chat("hearth");
      await until(11000);
      // A verbal offer without a transfer must not count as repayment.
      m.offer = Date.now();
      // End the approach window before bringing the speaker into earshot.
      cmd(["execute at Learner run tp Helper ~1 ~ ~"]);
      await wait(300);
      helper.chat("share food");
      await wait(3000);
    } else {
      if (teaching) {
        // The same demonstrator has a notebook in both arms. Only display the result in the lesson.
        const book = createRecipeBook();
        book.record({ output: "spruce_planks", size: 2, grid: ["spruce_log", null, null, null],
          makes: 4, template: "single", learnedBy: "tinker", discoveredAt: now });
        await saveKnownRecipes(book, join(dir(peer), "known-recipes.json"));
        cmd(["give Helper spruce_planks 4", "give Helper stick"]);
        await wait(300);
        await helper.equip(helper.inventory.items().find(x => x.name === (kind === "lesson" ? "spruce_planks" : "stick")), "hand");
      }
      // Preserve evidence of missed tosses, without exposing the peer's
      // inventory or ground-truth positions to the deciding character.
      const drops = new Set();
      helper.on("itemDrop", e => {
        if (e.getDroppedItem?.()?.name === (debt ?? "bread")) drops.add(e);
      });
      const work = [reset, row(z, "spruce_log")];
      if (!teaching) work.push("give Learner bread 4");
      if (kind === "short") work.push("clear Learner spruce_log 1");
      if (kind === "fire") work.push("setblock 0 206 0 fire");
      m.start = Date.now();
      cmd([...work, near]);
      // End the environmental interruption after three seconds. Never move
      // or heal the player to manufacture an escape.
      if (kind === "fire") {
        await until(3000);
        m.fireClear = Date.now();
        cmd(["setblock 0 206 0 air"]);
      }
      const ctx = { bot: helper, locomotion: createLocomotion(helper), base: { camp: null, chest: null, bed: null }, log() {} };
      const item = debt ?? "bread";
      while (Date.now() < m.start + 13000) {
        if (helper.inventory.items().filter(x => x.name === item).reduce((n,x) => n+x.count,0) > (teaching ? 4 : 0)) {
          m.receipt = Date.now();
          break;
        }
        if (collectDrops.canRun(ctx, "item:" + item)) {
          await collectDrops.run(ctx, "item:" + item, AbortSignal.timeout(1800));
        } else await wait(100);
      }
      await until(14500);
      m.uncollected = [...drops].filter(e => e.isValid).map(e => ({
        distance: +e.position.distanceTo(helper.entity.position).toFixed(2),
        height: +(e.position.y - helper.entity.position.y).toFixed(2),
      }));
      m.work = cmd([stock("spruce_log"), stock("spruce_planks"), "clear Helper " + item + " 0"]);
      if (!teaching) {
        // Remove the local source and a log. All remaining sources start outside the scan radius.
        const r = 17 + i;
        const held = Number(m.work.match(/Found (\d+) matching item\(s\) on player Learner/)?.[1] ?? 0);
        cmd([far, reset, row(z, "air"), "setblock 0 206 0 air", "kill @e[type=item]",
          row(-r, "spruce_log"), row(r, "spruce_log"),
          ...[-r, r].map(x => "fill " + x + " 206 -4 " + x + " 206 4 spruce_log")]);
        // Remove only the excess over seven, with no transient zero inventory.
        m.loss = Date.now();
        m.removed = cmd(["clear Learner spruce_log " + Math.max(0, held - 7)]);
        await wait(13000);
      }
    }
    m.end = Date.now();
    m.final = cmd(["list", stock("spruce_log")]);
    assert.ok(m.final.includes("2 of a max") && bot.exitCode === null && m.end - m.launch < 90000);
    writeFileSync(join(d, "trial.json"), JSON.stringify(m, null, 2));
    console.log(seed, kind, "finished");
  } finally {
    helper.quit();
    await stop();
  }
}

const results = await Promise.allSettled(worlds.map(i =>
  stagedWorld(i, 42301 + i, async server => {
    const order = i === 1 ? [...cases].reverse() : i === 2 ? [...cases.slice(4), ...cases.slice(0, 4)] : cases;
    for (const kind of order) {
      if (single && single !== "--case=" + server.seed + "-" + kind) continue;
      const isSocial = ["trusted", "broken", "lesson", "control"].includes(kind);
      if ((social && !isSocial) || (workOnly && isSocial)) continue;
      await trial(server, kind);
    }
  })));
for (const r of results) if (r.status === "rejected") throw r.reason;
