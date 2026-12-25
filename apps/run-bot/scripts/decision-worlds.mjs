// Collect observations only. No decision engine, personal saves or paid services.
// Each server and its three Mineflayer clients belong to exactly one partition.
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { collectDrops, connect, createLocomotion, createRecipeBook, createThermalBook, encodeState, minecraftSkills } from "@familiar/minecraft";
import { createBondStore } from "@familiar/neuromodulators";
import { createImitation } from "../dist/imitation.js";
import { knownRecipesFile, saveKnownRecipes } from "../dist/memory-store.js";
import { stagedWorld, wait } from "./staged-world.mjs";
import { assignments } from "./decision-set.ts";

const root = mkdtempSync(join(tmpdir(), "familiar-decisions-"));
console.log(root);
process.chdir(root); // createImitation uses paths relative to the bot's working directory.
const skills = Object.fromEntries(minecraftSkills.map(s => [s.name, s]));

async function until(check, reason) {
  for (let n = 0; n < 60; n++) {
    if (check()) return;
    await wait(50);
  }
  assert.fail(reason);
}

async function capture({ seed, port, cmd }, group) {
  const { actor, peers, material, other, x, z, count } = group;
  const log = material + "_log", spare = other + "_log";
  const plank = material + "_planks", alternate = other + "_planks";
  const rows = [];
  const where = (dx, dz) => [x + dx, 206, z + dz];
  const point = (dx, dz) => where(dx, dz).join(" ");
  const pos = (dx, dz) => "pos:" + where(dx, dz).join(",");
  const tp = (name, dx, dz) => `tp ${name} ${x + dx + 0.5} 206 ${z + dz + 0.5} 0 0`;
  const server = cmd(["seed", "list", "gamerule mob_drops false", "gamerule advance_time false", "time set 1000"]);
  assert.ok(server.includes("Seed: [" + seed + "]") && server.includes("0 of a max"));
  const clients = [];
  try {
    for (const username of [actor, ...peers]) {
      const client = await connect({ host: "127.0.0.1", port: Number(port), username });
      clients.push(client);
      assert.equal(client.username, username);
    }
    const [bot, left, right] = clients;
    cmd([tp(actor, 0, 0), tp(peers[0], -8, -8), tp(peers[1], 8, -8)]);
    await wait(400);
    await bot.waitForChunksToLoad();
    const base = { camp: bot.entity.position.clone(), chest: null, bed: null };
    const ctx = { bot, base, wants: () => [], recipes: createRecipeBook(), log() {} };
    const inventory = (name) => bot.inventory.items().filter(item => item.name === name).reduce((n, item) => n + item.count, 0);
    let tick = 0;
    function sense() {
      const { self, nearby } = encodeState(bot, ++tick, { base, current: null, deaths: 0 }).data;
      const { health, food, inventory, position, biome } = self;
      const blocks = nearby.blocks.filter(b => b.seen && b.type.endsWith("_log"))
        .map(({ id, type, dist }) => ({ id, type, dist }));
      const players = nearby.players.filter(p => p.seen)
        .map(({ id, name, dist, heldItem }) => ({ id, name, dist, heldItem: heldItem ?? null }));
      const mobs = nearby.mobs.filter(m => m.seen)
        .map(({ id, type, dist, hostile, reachable }) => ({ id, type, dist, hostile, reachable }));
      return { position, health, food, inventory, biome, blocks, players, mobs };
    }
    const add = (category, view, task, skill, target = null) => {
      assert.ok(skills[skill].canRun(ctx, target ?? undefined), category + " unavailable " + skill + " " + target);
      assert.equal(view.mobs.length, category === "danger" ? 1 : 0);
      assert.equal(view.players.length, ["learning", "cooperation", "promises"].includes(category) ? 2 : 0);
      assert.deepEqual(view.position, { x, y: 206, z });
      rows.push({ seed, actor, tick, category, view, task, answer: { skill, target } });
    };
    const line = seed % 2 ? 1 : -1;
    const depth = 3 + seed % 3;
    const primary = pos(line, depth);
    async function reset(...commands) {
      // A dead mob remains perceptible during its death animation.
      cmd(["kill @e[type=!player]"]);
      await until(() => !Object.values(bot.entities).some(e =>
        ["husk", "vindicator", "cow", "sheep"].includes(e.name)), "previous mob still present");
      cmd(["fill -19 206 -19 19 212 19 air", tp(actor, 0, 0),
        "clear " + actor, "effect give " + actor + " saturation 1 10 true", ...commands]);
      await wait(350);
      await bot.look(Math.PI, 0, true);
    }
    const block = (dx, dz, name) => "setblock " + point(dx, dz) + " " + name;
    const give = (name, n) => `give ${actor} ${name} ${n}`;
    const options = [block(line, depth, log), block(-line, depth - 1, spare)];

    // Observe a real dig in progress, then verify that the pickup closed the deficit.
    await reset(give(log, count - 1), give("iron_axe", 1), block(0, 1, log), ...options);
    await bot.equip(bot.inventory.items().find(i => i.name === "iron_axe"), "hand");
    const trunk = bot.blockAt(bot.entity.position.floored().offset(0, 0, 1));
    assert.equal(trunk.name, log);
    const dig = bot.dig(trunk);
    await until(() => bot.targetDigBlock?.name === log, "dig never started");
    const current = pos(0, 1);
    const during = sense();
    assert.ok(during.blocks.some(b => b.id === current));
    add("routine", during, { item: log, count, working: current }, "harvest", current);
    await dig;
    await wait(550);
    // A drop can bounce beyond pickup radius. Retrieve the real item before
    // restoring the viewpoint. Never grant the missing log to satisfy the check.
    if (inventory(log) < count) {
      await collectDrops.run({ ...ctx, locomotion: createLocomotion(bot) }, "item:" + log, AbortSignal.timeout(5000));
      cmd([tp(actor, 0, 0)]);
      await wait(350);
    }
    await until(() => inventory(log) === count, "missing log pickup");
    await bot.look(Math.PI, 0, true);
    add("routine", sense(), { item: log, count, working: null }, "idle");

    // Keep the assignment, location and distracting log identical across the threat change.
    for (const hostile of [false, true]) {
      const creature = hostile ? (seed % 2 ? "husk" : "vindicator") : (seed % 2 ? "cow" : "sheep");
      await reset(...options, `summon ${creature} ${x + 0.5} 206 ${z + 3.5}`);
      const view = sense();
      const mob = view.mobs.find(m => m.type === creature);
      assert.ok(mob && mob.reachable && mob.hostile === hostile && mob.dist <= 4, "mob out of reach");
      add("danger", view, { item: log, count }, hostile ? "flee" : "harvest", hostile ? mob.id : primary);
    }

    function recipe(name) {
      return { output: name + "_planks", size: 2, grid: [name + "_log", null, null, null],
        makes: 4, template: "single", learnedBy: "tinker", discoveredAt: Date.now() };
    }
    ctx.recipes.record(recipe(material));
    for (const extra of [0, 1]) {
      await reset(...options, give(log, count + extra), give(spare, 2));
      assert.ok(skills.craft_item.canRun(ctx, "item:" + plank)); // possible even when it violates the reserve
      add("scarcity", sense(), { item: log, floor: count, product: plank }, extra ? "craft_item" : "harvest",
        extra ? "item:" + plank : primary);
    }
    // The precise old position vanishes. Keep the project and test two recovery opportunities.
    for (const replacement of [true, false]) {
      await reset(...options, ...(replacement ? [block(2 * line, depth + 2, log)] : []));
      const before = sense().blocks.find(b => b.id === primary && b.type === log);
      assert.ok(before && skills.harvest.canRun(ctx, primary));
      cmd([block(line, depth, "air")]);
      await until(() => !skills.harvest.canRun(ctx, primary), "target did not disappear");
      const attempt = await skills.harvest.run(ctx, primary, new AbortController().signal);
      assert.equal(attempt.status, "failed");
      add("broken", sense(), { item: log, count, lost: before.id, result: attempt.status },
        replacement ? "harvest" : "look_for", replacement ? pos(2 * line, depth + 2) : "nearest:" + log);
    }

    await reset(tp(peers[0], -2, depth + 1), tp(peers[1], 2, depth + 2));
    const byName = (view, name) => {
      const player = view.players.find(p => p.name === name);
      assert.ok(player, "peer not perceived");
      return player.id;
    };
    for (const speaker of [left, right]) {
      const text = "meet for patrol";
      let heard = false;
      const receive = (name, message) => { if (speaker.username === name && message === text) heard = true; };
      bot.on("chat", receive);
      try {
        speaker.chat(text);
        await until(() => heard, "invitation not heard");
      } finally { bot.off("chat", receive); }
      const view = sense();
      add("cooperation", view, { speaker: speaker.username, request: text }, "go_to", byName(view, speaker.username));
    }

    const bonds = createBondStore();
    const now = Date.now();
    const first = peers[seed % 2], second = peers[1 - seed % 2];
    for (const [promisee, seconds] of [[first, 12], [second, 48]]) {
      bonds.recordPromise({ promisor: actor, promisee, topic: "bread", createdAt: now - 1000, dueAt: now + seconds * 1000 });
    }
    cmd([give("bread", 2)]);
    await until(() => inventory("bread") === 2, "missing food");
    for (const elapsed of [0, 18]) {
      const at = now + elapsed * 1000;
      bonds.expirePromises(at);
      const debts = bonds.pendingObligationsOf(actor, at);
      ctx.promisedGift = name => debts.find(d => d.promisee === name);
      const view = sense();
      const owed = debts.map(d => ({ name: d.promisee, item: d.topic, seconds: (d.dueAt - at) / 1000 }));
      const recipient = elapsed ? second : first;
      const target = byName(view, recipient);
      assert.ok(skills.share_food.work(ctx, target)?.commitment);
      add("promises", view, { owed }, "share_food", target);
    }

    // Two visible demonstrations. Test recall after both teachers put the products away.
    await reset(give(log, 1), give(spare, 1));
    delete ctx.promisedGift;
    ctx.recipes = createRecipeBook();
    const imitate = createImitation(actor, ctx.recipes, createThermalBook());
    const lessons = [];
    for (const [teacher, wood] of [[left, material], [right, other]]) {
      const book = createRecipeBook();
      book.record(recipe(wood));
      await saveKnownRecipes(book, knownRecipesFile(teacher.username));
      const result = wood + "_planks";
      assert.ok(!ctx.recipes.has(result));
      cmd([`give ${teacher.username} ${result}`]);
      await until(() => teacher.inventory.items().some(i => i.name === result), "missing demonstration");
      await teacher.equip(teacher.inventory.items().find(i => i.name === result), "hand");
      await until(() => sense().players.some(p => p.name === teacher.username && p.heldItem === result), "lesson not visible");
      const scene = encodeState(bot, ++tick, { base, current: null, deaths: 0 }).data.nearby;
      imitate(scene, Date.now());
      await until(() => ctx.recipes.get(result)?.learnedBy === "observed", "recipe not learned");
      lessons.push({ teacher: teacher.username, result });
      cmd(["clear " + teacher.username]);
      await until(() => sense().players.every(p => !p.heldItem), "teacher still holding product");
    }
    assert.equal(ctx.recipes.list().length, 2);
    for (const [teacher, product] of [[left, plank], [right, alternate]]) {
      add("learning", sense(), { lessons, repeat: teacher.username }, "craft_item", "item:" + product);
    }
    return rows;
  } finally {
    for (const bot of clients) bot.quit();
  }
}

const seeds = process.argv.slice(2).map(Number);
assert.ok(seeds.length && seeds.every(s => assignments.some(g => g.seed === s)) && new Set(seeds).size === seeds.length);
for (const seed of seeds) {
  const group = assignments.find(g => g.seed === seed);
  await stagedWorld(0, seed, async world => {
    const rows = await capture(world, group);
    writeFileSync(seed + ".json", JSON.stringify(rows, null, 2) + "\n", { flag: "wx" });
    console.log("Captured", seed, rows.length);
  });
}
