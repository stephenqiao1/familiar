// Task 28. Match admission times across arms. Vary only word adoption.
// Each arm creates a fresh unbuilt world. No commands after entry, no scripted peer.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { trialDirectory, launchTrialBot } from "./staged-bot.mjs";
import { trialWorld, wait } from "./staged-world.mjs";

const [mode, schedule] = process.argv.slice(2);
assert.ok(process.argv.length <= 4 && [undefined, "--smoke", "--local", "--paid"].includes(mode));
assert.ok(schedule === undefined || schedule === "--together");
const together = schedule === "--together";
const paid = mode === "--paid";
if (paid) {
  process.loadEnvFile();
  assert.ok(process.env.TYPESAFE_API_KEY && process.env.OPENAI_API_KEY);
}
const root = await trialDirectory("contact", paid);
console.log("Trial directory", root);
const names = ["Wren", "Pip", "Lark"];
const seeds = [42801, 42802, 42803];

async function community({ seed, port }, personal) {
  const dir = join(root, seed + (personal ? "-personal" : "-social"));
  const meta = { seed, paid, personal, together, members: [] };
  const children = [];
  async function enter(name) {
    const d = join(dir, name);
    mkdirSync(join(d, "logs"), { recursive: true });
    if (!paid) {
      const legacy = join(d, "data", name);
      mkdirSync(legacy, { recursive: true });
      writeFileSync(join(legacy, "lexicon.json"), JSON.stringify({
        paduna: { word: "paduna", referent: "social:contact", uses: 90, lastUsedAt: 1 }
      }));
    }
    const launch = Date.now();
    const child = launchTrialBot(d, name, port, { seed, paid, launch, population: 3, emergent: true, personal });
    children.push(child);
    meta.members.push({ name, launch });
    await child.ready();
  }
  console.log("Starting", seed, personal ? "personal" : "social");
  try {
    if (together) await Promise.all(names.map(enter));
    else {
      await Promise.all(names.slice(0, 2).map(enter));
      await wait(25000);
      await enter(names[2]);
    }
    await wait(35000);
  } finally {
    meta.stop = Date.now();
    await Promise.all(children.map(child => child.stop()));
    children.forEach(({ bot }, i) => {
      meta.members[i].exit = bot.exitCode;
      meta.members[i].signal = bot.signalCode;
    });
    writeFileSync(join(dir, "trial.json"), JSON.stringify(meta));
  }
  console.log("Finished", seed, personal ? "personal" : "social");
}

for (const [i, seed] of seeds.entries()) {
  const runs = mode === "--smoke" ? [false] : [false, true];
  const results = await Promise.allSettled(runs.map(personal => trialWorld(i, seed, world => community(world, personal))));
  for (const result of results) if (result.status === "rejected") throw result.reason;
  if (mode === "--smoke") break;
}
