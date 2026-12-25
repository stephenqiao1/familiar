// node --experimental-strip-types apps/run-bot/scripts/community-audit.mjs <trial-directory>
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readReplay } from "./read-replay.ts";
import { paidUsage } from "./staged-bot.mjs";
import { contactTurns, language, recall } from "./contact-turns.mjs";
import { contactEvidence } from "./contact-evidence.ts";
import { dominant, gini, persistence, persistentRole, settlement, transfers, units } from "./community-evidence.ts";

const root = process.argv[2];
const json = file => JSON.parse(readFileSync(file,"utf8"));
const stamp = t => t.state.timestamp;
const body = t => t.state.data.self;
const total = (items, f) => items.reduce((sum, v) => sum + f(v), 0);
const compact = counts => Object.keys(counts).sort().map(k => k + "*" + counts[k]).join("|");
function additions(before, after) {
  const blocks = {};
  for (const [pos, item] of Object.entries(after)) {
    if (before[pos] !== item) blocks[item] = (blocks[item] ?? 0) + 1;
  }
  return compact(blocks);
}
const schedules = [["Pip","Lark","Wren"], ["Pip","Lark","Finch"], ["Pip","Wren","Finch"]];
const days = [], actors = [], communities = [];
function table(file, rows) {
  const keys = Object.keys(rows[0]);
  const lines = rows.map(row => keys.map(k => {
    const val = String(row[k] ?? "");
    assert.doesNotMatch(val, /[,\r\n]/);
    return val;
  }).join(","));
  writeFileSync(join(root, file + ".csv"), [keys.join(","), ...lines].join("\n") + "\n");
}
function clock(text) {
  const fields = [...text.matchAll(/The time is (\d+)/g)].map(m => Number(m[1]));
  assert.equal(fields.length, 3);
  return { solar: fields[0] * 24000 + fields[1], age: fields[2] };
}
function inventory(text, name) {
  const key = name + " has the following entity data: ";
  const raw = text.split("\n").findLast(l => l.includes(key+"[") && (l.includes("Slot:") || l.endsWith("[]")));
  assert.ok(raw);
  const items = {};
  // The server prepends a components compound for damaged equipment.
  const stacks = [...raw.matchAll(/\bcount: (\d+), Slot: -?\d+b, id: "minecraft:([a-z_0-9]+)"/g)];
  assert.equal([...raw.matchAll(/Slot:/g)].length, stacks.length);
  for (const [,count,item] of stacks) items[item] = (items[item] ?? 0) + Number(count);
  assert.ok(raw.endsWith("[]") || units(items) > 0, raw);
  return items;
}
function chest(text) {
  const raw = text.split("\n").find(l => l.includes("has the following block data:"));
  return raw ? inventory(raw.replace("block data:", "entity data:"), "0, 206, 4") : {};
}
function daily(after, before, category) {
  const key = "minecraft:" + category, changes = {};
  for (const [k,n] of Object.entries(after[key] ?? {})) {
    const delta = n - (before?.[key]?.[k] ?? 0);
    if (delta > 0) changes[k.slice(10)] = delta;
  }
  return changes;
}
function samples(ticks, from, until) {
  const result = [];
  let index = 0;
  for (let at = from; at + 1000 <= until; at += 1000) {
    while (index < ticks.length && stamp(ticks[index]) < at) index++;
    const t = ticks[index];
    if (t && stamp(t) < at + 1000) result.push(t);
  }
  return result;
}

// Pickup can precede the donor's completion callback. Match a real gain
// after release began, bounded to the time around the successful toss.
function receipt(logs, { from, to, item, amount }) {
  const donor = logs.get(from), recipient = logs.get(to);
  const events = donor.flatMap(t => t.skillEvents ?? []).filter(e => e.skill === "drop_item");
  for (const done of events) {
    if (done.type !== "done" || !(done.changes?.lost?.[item] >= amount)) continue;
    const start = events.findLast(e => e.type === "started" && e.target === done.target && e.timestamp <= done.timestamp);
    if (!start) continue;
    const gain = recipient.find((t,i) => i && stamp(t) >= start.timestamp && stamp(t) <= done.timestamp + 3000 &&
      (body(t).inventory[item] ?? 0) - (body(recipient[i-1]).inventory[item] ?? 0) >= amount);
    if (gain) return { delay: stamp(gain) - start.timestamp, requested: donor.some(t =>
      stamp(t) < start.timestamp && language(t)?.comprehended?.some(f => f.speaker === to &&
        f.act === "request" && (f.referent === item || f.words.split(" ").includes(item)))) };
  }
}
function usageTotals(usage) {
  const sum = field => total(usage, u => Number(u[field]));
  return Object.fromEntries(["jev","openai","jevIn","jevOut","plannerIn","cached","plannerOut","jevMissing","plannerMissing","usd"]
    .map(k => [k, k === "usd" ? sum(k).toFixed(8) : sum(k)]));
}

async function community(seed, arm) {
  const dir = join(root, seed + "-" + arm);
  const setup = json(join(dir,"setup.json"));
  const paid = setup.paid;
  assert.deepEqual([setup.arm, setup.seed], [arm,seed]);
  assert.ok(setup.setup.includes("Seed: [" + seed + "]"));
  const group = { enclosure:setup.enclosure ?? "border", allowFlight:setup.allowFlight ?? false,
    stage: paid ? "paid" : "echo", seed, arm };
  const previous = new Map(), meetings = [], work = new Map(), plots = [];
  let prev, founder;
  for (const [index,names] of schedules.entries()) {
    const day = index + 1;
    const d = join(dir,String(day)), m = json(join(d,"day.json"));
    assert.deepEqual([m.seed,m.arm,m.paid,m.day,m.names,m.sessions.map(s=>s.name)], [seed,arm,paid,day,names,names]);
    const open = clock(m.opening), release = clock(m.release), close = clock(m.closing);
    assert.equal(Math.floor(open.solar/24000), index);
    assert.ok(close.solar - open.solar >= 24000 && close.solar - open.solar < 26000);
    assert.ok(Math.abs(close.solar - open.solar - (close.age - open.age)) <= 5);
    assert.ok(open.age < release.age && release.age < close.age);
    if (prev) {
      const last = clock(prev.closing);
      assert.equal(open.solar,last.solar);
      assert.ok(open.age > last.age);
      assert.deepEqual(chest(m.arrival),chest(prev.stock));
    }
    for (const text of [m.opening,m.closing]) {
      const list = text.match(/3 of a max of 20 players online: ([^\n]+)/);
      assert.deepEqual(list?.[1].trim().split(", ").sort(),[...names].sort());
      if (setup.allowFlight) for (const name of names) {
        const abilities = text.split("\n").find(l=>l.includes(name+" has the following entity data: {") && l.includes("mayfly:"));
        for (const flag of ["invulnerable","mayfly","instabuild","flying"]) assert.ok(abilities?.includes(flag+": 0b"));
      }
    }
    plots.push(m.inherited);
    const logs = new Map(), saved = {}, workers = [], usage = [];
    const alternative = new Set(["apple","oak_planks","oak_log","birch_log","clay_ball","pumpkin","melon_slice","hay_block"]);
    for (const s of m.sessions) {
      const name = s.name, folder = join(d,name);
      const files = readdirSync(join(folder,"logs")).filter(f => f.endsWith(".jsonl"));
      assert.equal(files.length,1);
      const ticks = readReplay(join(folder,"logs",files[0]));
      logs.set(name,ticks);
      const run = ticks[0].run;
      assert.deepEqual([run.bot,run.seed,run.population,run.track,run.contactWords,run.engine,run.planner],
        [name,String(seed),3,"emergent",arm,paid?"jev":"echo",paid?"openai":"echo"]);
      assert.ok(!existsSync(join(folder,"data", name)));
      const prior = previous.get(name);
      const start = inventory(m.start,name);
      if (prior) {
        assert.deepEqual(inventory(m.arrival,name),start);
        assert.equal(language(ticks[0]).vocabularySize,prior.vocab);
      } else {
        assert.deepEqual(run.history,{ runs:0, skills:0, memories:0, recipes:0 });
        assert.equal(language(ticks[0]).vocabularySize,0);
        assert.deepEqual(start, { emerald:1, bread:2, iron_axe:1, spruce_log:2 });
      }
      assert.ok(m.stop - s.launch < 210000 && (s.exit === 0 || ["SIGINT","SIGKILL"].includes(s.signal)));
      assert.ok(ticks.every((t,i) => t.tick === i && !body(t).reserve &&
        (t.state.data.nearby.spoken ?? []).every(u => names.includes(u.speaker))));
      assert.ok(stamp(ticks[0]) <= m.begin && m.stop - stamp(ticks.at(-1)) < 4000);
      const times = ticks.map(t => t.state.data.time);
      assert.ok(times.some(t => t.isNight) && times[0].dayCount === index && times.at(-1).dayCount === day);
      const stats = category => daily(m.stats[name], prior?.stats, category);
      const play = stats("custom").play_time;
      assert.ok(play >= 24000);
      const nearby = samples(ticks,m.begin,m.free).filter(t => names.every(n => n === name ||
        t.state.data.nearby.players.some(p => p.name === n && p.dist <= 5))).length;
      const free = samples(ticks,m.free+3000,m.stop-1500);
      assert.ok(free.length >= 25);
      const place = settlement(free.map(t=>body(t).position));
      const events = ticks.flatMap(t => t.skillEvents ?? []).filter(e => e.type === "done");
      const actions = skill => events.filter(e => e.skill === skill);
      const mined = stats("mined"), crafted = stats("crafted"), dropped = stats("dropped"), picked = stats("picked_up");
      for (const k of [...Object.keys(crafted), ...Object.keys(mined)]) alternative.add(k);
      const moved = actions("move_item").filter(e => e.changes?.gained || e.changes?.lost);
      for (const e of moved) for (const k of Object.keys(e.changes?.gained ?? {})) alternative.add(k);
      // Minecraft can place a held block via ordinary use_on. Require both
      // a consumed item in the act and an independent server use counter.
      const consumed = {};
      for (const e of [...actions("place_block"), ...actions("use_on")]) {
        for (const [k,n] of Object.entries(e.changes?.lost ?? {})) consumed[k] = (consumed[k] ?? 0) + n;
      }
      const used = stats("used");
      const siteUse = Object.fromEntries(Object.entries(consumed).filter(([k])=>used[k])
        .map(([k,n])=>[k,Math.min(n,used[k])]));
      const profile = { harvest:units(mined), production:units(crafted), siteUse:units(siteUse), storage:moved.length };
      if (!work.has(name)) work.set(name,[]);
      work.get(name).push(profile);
      // A client can optimistically consume an item that the server keeps.
      // Use the server snapshot for balances and keep mismatches auditable.
      const end = inventory(m.closing,name);
      const clientEnd = body(ticks.at(-1)).inventory;
      const agrees = compact(clientEnd) === compact(end);
      const home = join(folder,"data",".emergent",name);
      const lexicon = join(home,"lexicon.json");
      // A process can linger after shutdown. Verify the files were actually
      // flushed after the stop request, including on returning sessions.
      const filesSaved = readdirSync(home).filter(f=>f.endsWith(".json"));
      for (const f of filesSaved) {
        const path = join(home,f);
        assert.ok(statSync(path).mtimeMs >= m.stop - 2, path);
        json(path);
      }
      for (const f of ["lexicon","base","bonds","memories","scorebook","learned-skills"])
        assert.ok(filesSaved.includes(f+".json"));
      saved[name] = await recall(lexicon);
      const vocab = Object.values(json(lexicon)).filter(e=>e.referent && (e.confidence ?? 1) >= 0.45).length;
      const tossed = actions("drop_item").flatMap(e=>Object.keys(e.changes?.lost ?? {}));
      const night = free.filter(t=>t.state.data.time.isNight);
      const food = body(ticks.at(-1)).foodItems;
      const nightCore = night.filter(t=>Math.hypot(body(t).position.x,body(t).position.z)<=4).length;
      const deaths = stats("custom").deaths ?? 0, damage = (stats("custom").damage_taken ?? 0) / 10;
      workers.push({ name, start, end, picked, dropped, tossed, nearby, place, food, nightCore, nights:night.length, deaths, damage });
      previous.set(name,{ end, stats:m.stats[name], vocab });
      const calls = paid ? paidUsage(folder,s.launch,{ communityDay:true }) : undefined;
      if (calls) usage.push(calls);
      else assert.ok(!existsSync(join(folder,"usage.jsonl")));
      actors.push({ ...group, day, name, play, nearSeconds:nearby, freeSamples:place.samples, coreSamples:place.inside,
        returns:place.returns, nightCore, nightSamples:night.length, food,
        endMatchesServer:agrees, differingClientStock:agrees ? "" : compact(clientEnd), start:compact(start), end:compact(end), carried:units(end), mined:compact(mined),
        crafted:compact(crafted), siteItems:compact(siteUse), savedFiles:filesSaved.length, picked:compact(picked), dropped:compact(dropped), ...profile, dominant:dominant(profile) ?? "",
        chestOpens:stats("custom").open_chest ?? 0, openActions:actions("open").length, useOn:actions("use_on").length,
        dropActions:actions("drop_item").length, heardRequest:ticks.some(t=>language(t)?.comprehended?.some(f=>f.act==="request")),
        vocab, openingVocab:language(ticks[0]).vocabularySize, carriedOver:prior ? compact(prior.end) === compact(start) : "",
        msToStop:m.stop-s.launch, jev:calls?.jev ?? 0, openai:calls?.openai ?? 0, forced:s.signal === "SIGKILL", deaths, damage });
    }
    const all = [...logs.values()].flat(), turns = contactTurns(logs);
    meetings.push({ turns, recall:saved });
    const evidence = contactEvidence(names, turns, saved);
    if (index === 0 && evidence.converged) founder = evidence.word;
    const handoffs = transfers(workers, alternative).flatMap(h => {
      const check = receipt(logs,h);
      return check ? [{ ...h, ...check }] : [];
    });
    const requested = handoffs.filter(h => h.requested).length;
    const core = total(workers,w=>w.place.inside), free = total(workers,w=>w.place.samples);
    const health = Math.min(...all.map(t=>body(t).health));
    const errors = all.flatMap(t=>t.regions).filter(r=>r.error).length;
    const absent = [...previous].filter(([name])=>!names.includes(name)).map(([n,a])=>n+"="+compact(a.end));
    days.push({ ...group, day, solarTicks:close.solar-open.solar, serverTicks:close.age-open.age,
      nearSeconds:Math.min(...workers.map(w=>w.nearby)), speakers:evidence.speakers, listeners:evidence.listeners,
      forms:evidence.variants, word:evidence.word ?? "", turns:turns.length, reused:evidence.reused, recall:evidence.retained,
      founderSpeakers:founder ? names.filter(n=>turns.some(t=>t.speaker===n && t.word===founder)).length : "",
      requested, handoffs:total(handoffs,h=>h.amount), exchanges:handoffs.map(h=>h.from+">"+h.to+"="+h.item+"*"+h.amount).join("|"),
      receiptMs:handoffs.map(h=>h.delay).join("|"),
      carried:total(workers,w=>units(w.end)), gini:gini(workers.map(w=>units(w.end)))?.toFixed(4),
      food:total(workers,w=>w.food), foodGini:gini(workers.map(w=>w.food))?.toFixed(4),
      stored:compact(chest(m.stock)), absent:absent.join("|"),
      newSincePreviousMorning:prev ? additions(prev.inherited,m.inherited) : "",
      removedSincePreviousMorning:prev ? additions(m.inherited,prev.inherited) : "", core, free,
      nightCore:total(workers,w=>w.nightCore), nightSamples:total(workers,w=>w.nights),
      returns:total(workers,w=>w.place.returns), ticks:all.length, health,
      deaths:total(workers,w=>w.deaths), damage:total(workers,w=>w.damage), errors, ...usageTotals(usage),
      jevModel:[...new Set(usage.map(u=>u.jevModel))].join("|"), plannerModel:[...new Set(usage.map(u=>u.plannerModel))].join("|") });
    prev = m;
  }
  const survived = persistence(founder, meetings[1], meetings[2]);
  const roles = [...work].map(([n,jobs])=>[n,persistentRole(jobs)]).filter(([,role])=>role);
  const carried = Object.keys(plots[1]).filter(k => plots[1][k] !== plots[0][k]);
  const same = carried.filter(k => plots[1][k] === plots[2][k]);
  const metrics = ["residents","exposed","adopted","adoptionMs","carried","returned","unprompted","exchange","retained","survived"];
  const record = { ...group, established:founder ?? "",
    ...Object.fromEntries(metrics.map(k=>[k, survived?.[k] ?? ""])),
    specialists:roles.map(pair=>pair.join("=")).join("|"), distinctRoles:new Set(roles.map(([,role])=>role)).size,
    additions:carried.length, persistentAdditions:same.length,
    fixtures:plots.filter(plot=>plot["0,206,4"]==="chest" && plot["0,206,-4"]==="crafting_table").length };
  communities.push(record);
  console.log(seed, arm, "founding word", founder ?? "-", "survived", survived?.survived ?? "n/a");
}
for (const arm of ["social","personal"])
  for (const seed of [42901,42902,42903]) await community(seed,arm);
table("members",actors);
table("days",days);
table("communities",communities);
assert.equal(new Set(days.map(d=>d.stage+d.enclosure+d.allowFlight)).size,1);
assert.ok(days.every(d=>d.health===20 && !d.errors && !d.deaths && !d.damage));
assert.ok(days.every(d=>d.nearSeconds>=15 && d.speakers===3 && d.listeners===3));
assert.ok(communities.filter(c=>c.arm==="personal").every(c=>!c.established));
assert.ok(new Set(communities.map(c=>c.established).filter(Boolean)).size >= 2);
assert.ok(communities.filter(c=>c.established).every(c=>c.exposed));
