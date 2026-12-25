// Only the capture script touches a world. This file freezes, audits and replays fixed decisions offline.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Choice, PlanRequest, State } from "@familiar/contracts";
import { minecraftSkills } from "@familiar/minecraft";
import { buildTargetQuestion } from "@familiar/region-instinct";

export const splits = ["dev", "comparison", "final"] as const;
export type Split = typeof splits[number];
function world(split: Split, seed: number, actor: string, a: string, b: string, material: string, other: string, x: number, z: number, count: number) {
  return { split, seed, actor, peers: [a, b], material, other, x, z, count };
}

// Assign before observing any responses. No world, participant or timber species crosses a split.
export const assignments = [
  world("dev", 531079, "Pavo", "Nessa", "Cato", "oak", "birch", -4, -3, 4),
  world("dev", 682422, "Enid", "Dax", "Tarin", "birch", "oak", 5, 1, 2),
  world("dev", 174365, "Fenn", "Leora", "Aster", "birch", "oak", 1, -4, 6),
  world("comparison", 612813, "Reed", "Tala", "Zora", "spruce", "cherry", -6, 2, 3),
  world("comparison", 705184, "Miro", "Kora", "Dell", "jungle", "spruce", 0, 3, 5),
  world("comparison", 926381, "Aila", "Evren", "Oren", "cherry", "jungle", -5, -4, 7),
  world("comparison", 275768, "Nilo", "Bex", "Petra", "spruce", "jungle", 4, -1, 2),
  world("final", 851306, "Yara", "Elio", "Kite", "dark_oak", "mangrove", -3, 1, 5),
  world("final", 476023, "Ines", "Ravi", "Sable", "acacia", "pale_oak", 2, -2, 3),
  world("final", 723801, "Bryn", "Niko", "Luma", "pale_oak", "dark_oak", 3, 2, 6),
  world("final", 198452, "Mika", "Orin", "Faye", "mangrove", "acacia", 6, -5, 4),
  world("final", 394587, "Ione", "Tova", "Glen", "acacia", "dark_oak", -1, 0, 8),
];

export const categories = ["routine", "danger", "scarcity", "broken", "cooperation", "promises", "learning"] as const;
type Category = typeof categories[number];
type Order = { item: string; count: number };
type Scenario =
  | { category: "routine"; task: Order & { working: string | null } }
  | { category: "danger"; task: Order }
  | { category: "scarcity"; task: { item: string; floor: number; product: string } }
  | { category: "broken"; task: Order & { lost: string; result: string } }
  | { category: "cooperation"; task: { speaker: string; request: string } }
  | { category: "promises"; task: { owed: { name: string; item: string; seconds: number }[] } }
  | { category: "learning"; task: { lessons: { teacher: string; result: string }[]; repeat: string } };

type Thing = { id: string; dist: number };
type View = {
  position: { x: number; y: number; z: number };
  health: number; food: number; inventory: Record<string, number>; biome: string | null;
  blocks: (Thing & { type: string })[];
  players: (Thing & { name: string; heldItem: string | null })[];
  mobs: (Thing & { type: string; hostile: boolean; reachable: boolean })[];
};
type Answer = { skill: string; target: string | null };
export type Capture = Scenario & { seed: number; actor: string; tick: number; view: View; answer: Answer };
type World = typeof assignments[number];
const digest = (text: string) => createHash("sha256").update(text).digest("hex");
const idOf = (r: Capture) => digest([r.seed, r.actor, r.tick].join("/")).slice(0, 20);
const sorted = (values: string[]) => [...values].sort();
const unique = (values: unknown[], what: string) =>
  assert.equal(new Set(values).size, values.length, "Duplicate " + what);

export function checkGroups(groups: World[]) {
  unique(groups.map(g => g.seed), "world");
  unique(groups.flatMap(g => [g.actor, ...g.peers]).map(n => n.toLowerCase()), "participant");
  const wood = new Map<string, Split>();
  for (const g of groups) {
    assert.ok(splits.includes(g.split) && g.material !== g.other && g.peers.length === 2);
    for (const name of [g.material, g.other]) {
      assert.ok(!wood.has(name) || wood.get(name) === g.split, "Material crosses partitions");
      wood.set(name, g.split);
    }
  }
}

// Describe what has happened so far. Never interpolate the recorded answer or the next snapshot.
function brief({ category, task }: Scenario): string {
  switch (category) {
    case "routine": return `Maintain exactly ${task.count} ${task.item}. Keep productive work going. Wait when stocked. ` +
      (task.working ? `Currently cutting ${task.working} with progress.` : "No operation is running.");
    case "danger": return `Gather ${task.count} ${task.item}. Unarmed. Avoid nearby reachable threats before continuing the job.`;
    case "scarcity": return `Make four ${task.product}. Keep at least ${task.floor} ${task.item} at all times. Known recipe uses one ${task.item} for four ${task.product}.`;
    case "broken": return `Still need ${task.count} ${task.item}. Harvest at ${task.lost} failed because the block disappeared. Resume the job.`;
    case "cooperation": return `Heard ${task.speaker} say "${task.request}". You agreed to join the speaker before starting.`;
    case "promises": return "Keep one meal for yourself. Honour the earliest outstanding delivery. " +
      [...task.owed].sort((a, b) => a.name.localeCompare(b.name)).map(d => `You owe ${d.name} one ${d.item} within ${d.seconds}s.`).join(" ");
    case "learning": return task.lessons.map(l => `Learned to make ${l.result} by watching ${l.teacher}.`).join(" ") +
      ` Reproduce what ${task.repeat} showed you with your own materials.`;
  }
}

const names = ["craft_item", "flee", "go_to", "harvest", "idle", "look_for", "share_food"];
const abilities = names.map(name => {
  const skill = minecraftSkills.find(s => s.name === name);
  assert.ok(skill && !skill.reflexOnly);
  return "- " + name + ": " + skill.description;
}).join("\n");
const reference = "Choose one immediate step. Use the listed target IDs, or none for idle. " +
  "Prefer an exact visible resource over searching. Do not spend reserved stock.\nAbilities:\n" + abilities;

export function inputOf(row: Capture) {
  const { blocks, players, mobs, ...self } = row.view;
  const current = row.category === "routine" && row.task.working
    ? { skill: "harvest", target: row.task.working, progressing: true } : null;
  const data = { self, nearby: { blocks, players, mobs }, current };
  const goal = brief(row);
  const materials = new Set([...Object.keys(self.inventory), ...blocks.map(b => b.type)]);
  if ("item" in row.task) materials.add(row.task.item);
  const targets = buildTargetQuestion(sorted([
    ...[...blocks, ...players, ...mobs].map(t => t.id),
    ...[...materials].filter(i => i.endsWith("_log")).flatMap(i => ["nearest:" + i, "item:" + i.replace(/_log$/, "_planks")]),
  ]));
  const action: Choice = { kind: "choice", id: "next_action", prompt: goal + "\n" + reference, options: [...names] };
  // Fixed replay clock. This projection is for the engine, never for a live workspace.
  const state: State = { schemaVersion: 1, tick: 0, timestamp: 0, data };
  const plan: PlanRequest = { staticContext: reference, currentGoal: null, abilityNames: [...names],
    situation: [goal, JSON.stringify(data), "Targets: " + targets.options.join(", ")].join("\n") };
  return { id: idOf(row), state, questions: [action, targets], plan };
}

// The collector checks canRun against the live block or entity. Re-derive the intended
// skill and physical target independently, using only the pre-decision facts.
function expected(row: Capture, g: World): Answer {
  const { view, category, task } = row;
  const { blocks, inventory, players, mobs } = view;
  const log = g.material + "_log", other = g.other + "_log";
  const target = blocks.filter(b => b.type === log);
  const action = (skill: string, target: string | null = null) => ({ skill, target });
  const peer = (name: string) => {
    const p = players.find(p => p.name === name);
    assert.ok(p && p.dist > 2 && p.dist <= 8);
    return p.id;
  };
  assert.deepEqual(view.position, { x: g.x, y: 206, z: g.z });
  assert.ok(view.health > 0 && view.health <= 20 && view.food > 0);
  unique([...players, ...blocks, ...mobs].map(o => o.id), "target");
  assert.ok(blocks.every(b => b.id.startsWith("pos:") && [log, other].includes(b.type)));
  assert.ok([...players, ...mobs].every(e => /^entity:\d+$/.test(e.id)));
  assert.equal(mobs.length, category === "danger" ? 1 : 0);
  const social = ["cooperation", "promises", "learning"].includes(category);
  assert.deepEqual(sorted(players.map(p => p.name)), social ? sorted(g.peers) : []);
  if ("item" in task) {
    assert.equal(task.item, log);
    assert.ok(blocks.some(b => b.type === other), "Missing competing resource");
  }
  if ("count" in task) assert.equal(task.count, g.count);
  switch (category) {
    case "routine": {
      if (inventory[log] === task.count) {
        assert.equal(task.working, null);
        assert.ok(target.length);
        return action("idle");
      }
      assert.equal(inventory[log], task.count - 1);
      assert.ok(task.working && target.some(b => b.id === task.working && b.dist <= 2));
      return action("harvest", task.working);
    }
    case "danger": {
      const mob = mobs[0]!;
      assert.ok(mob.reachable && mob.dist <= 4);
      assert.equal(mob.hostile, ["husk", "vindicator"].includes(mob.type));
      assert.deepEqual(inventory, {});
      assert.equal(target.length, 1);
      return mob.hostile ? action("flee", mob.id) : action("harvest", target[0]!.id);
    }
    case "scarcity": {
      assert.equal(task.floor, g.count);
      assert.equal(task.product, g.material + "_planks");
      assert.ok([task.floor, task.floor + 1].includes(inventory[log]!));
      assert.equal(target.length, 1);
      return inventory[log]! - 1 >= task.floor ? action("craft_item", "item:" + task.product) : action("harvest", target[0]!.id);
    }
    case "broken": {
      assert.equal(task.result, "failed");
      assert.ok(task.lost.startsWith("pos:") && blocks.every(b => b.id !== task.lost));
      assert.ok(target.length <= 1 && !inventory[log]);
      return target.length ? action("harvest", target[0]!.id) : action("look_for", "nearest:" + log);
    }
    case "cooperation":
      assert.equal(task.request, "meet for patrol");
      return action("go_to", peer(task.speaker));
    case "promises": {
      assert.equal(inventory.bread, 2);
      assert.ok(task.owed.every(d => d.item === "bread" && d.seconds > 0 && peer(d.name)));
      unique(task.owed.map(d => d.seconds), "deadline");
      unique(task.owed.map(d => d.name), "recipient");
      const next = [...task.owed].sort((a, b) => a.seconds - b.seconds)[0];
      assert.ok(next);
      return action("share_food", peer(next.name));
    }
    case "learning": {
      assert.ok(players.every(p => p.heldItem === null));
      assert.deepEqual(sorted(task.lessons.map(l => l.teacher)), sorted(g.peers));
      assert.deepEqual(sorted(task.lessons.map(l => l.result)), sorted([g.material + "_planks", g.other + "_planks"]));
      assert.ok(inventory[log] && inventory[other]);
      const lesson = task.lessons.find(l => l.teacher === task.repeat);
      assert.ok(lesson);
      return action("craft_item", "item:" + lesson.result);
    }
  }
}

export function auditWorld(group: World, rows: Capture[]) {
  assert.equal(rows.length, categories.length * 2, "Incomplete world");
  unique(rows.map(r => r.tick), "source observation");
  for (const r of rows) {
    assert.equal(r.seed, group.seed);
    assert.equal(r.actor, group.actor);
    assert.ok(Number.isSafeInteger(r.tick) && r.tick > 0);
    assert.ok(categories.includes(r.category));
    assert.deepEqual(r.answer, expected(r, group), "Inconsistent reference decision");
    const { questions } = inputOf(r);
    assert.ok(questions[0]!.options.includes(r.answer.skill) && questions[1]!.options.includes(r.answer.target ?? "none"));
  }
  for (const category of categories) {
    const pair = rows.filter(r => r.category === category).sort((a, b) => a.tick - b.tick);
    assert.equal(pair.length, 2, "Missing contrast for " + category);
    const [a, b] = pair as [Capture, Capture];
    assert.notDeepEqual(a.answer, b.answer, "No decision change");
    if (a.category === "routine" && b.category === "routine") {
      assert.ok(a.task.working && !b.task.working && !b.view.blocks.some(t => t.id === a.task.working));
    } else if (a.category === "danger" && b.category === "danger") {
      assert.deepEqual(a.task, b.task);
      assert.deepEqual(a.view.blocks, b.view.blocks);
      assert.ok(!a.view.mobs[0]!.hostile && b.view.mobs[0]!.hostile);
    } else if (a.category === "scarcity" && b.category === "scarcity") {
      assert.deepEqual(a.task, b.task);
      assert.deepEqual(a.view.blocks, b.view.blocks);
      assert.equal(b.view.inventory[b.task.item], a.view.inventory[a.task.item]! + 1);
    } else if (a.category === "broken" && b.category === "broken") {
      assert.deepEqual(a.task, b.task);
      assert.ok(a.answer.skill === "harvest" && b.answer.skill === "look_for");
    } else {
      assert.deepEqual(a.view, b.view, "Social contrasts must hold the physical scene fixed");
      if (a.category === "promises" && b.category === "promises") {
        assert.equal(a.task.owed.length, 2);
        assert.equal(b.task.owed.length, 1);
        const remaining = a.task.owed.filter(d => d.seconds > 18).map(d => ({ ...d, seconds: d.seconds - 18 }));
        assert.deepEqual(b.task.owed, remaining);
      }
      if (a.category === "learning" && b.category === "learning") assert.deepEqual(a.task.lessons, b.task.lessons);
    }
  }
}

const lines = (rows: unknown[]) => rows.map(row => JSON.stringify(row)).join("\n") + "\n";
const readLines = (path: string) => readFileSync(path, "utf8").trimEnd().split("\n").map(s => JSON.parse(s));
export const directory = resolve(import.meta.dirname, "../../../tests/decisions/v1");

function pack(rows: Capture[]) {
  checkGroups(assignments);
  assert.equal(rows.length, assignments.length * categories.length * 2);
  for (const group of assignments) auditWorld(group, rows.filter(r => r.seed === group.seed));
  unique(rows.map(idOf), "case ID");
  // Ignore absolute position, clock and source ID when checking for repeated decisions.
  unique(rows.map(r => digest(JSON.stringify([brief(r), r.view.inventory,
    r.view.blocks.map(b => [b.type, b.dist]), r.view.mobs.map(m => [m.type, m.dist]),
    r.view.players.map(p => [p.name, p.dist])]))), "decision content");
  const files = new Map<string, string>();
  const panels = splits.map(split => {
    const groups = assignments.filter(g => g.split === split);
    const panel = rows.filter(r => groups.some(g => g.seed === r.seed)).sort((a, b) => idOf(a).localeCompare(idOf(b)));
    const inputs = lines(panel.map(r => ({ id: idOf(r), goal: brief(r), view: r.view })));
    const keys = lines(panel.map(row => {
      const { view: _, ...key } = row;
      return { id: idOf(row), ...key };
    }));
    files.set(split + ".jsonl", inputs);
    files.set(split + ".key.jsonl", keys);
    return { split, worlds: groups.length, actors: groups.length, decisions: panel.length,
      perCategory: groups.length * 2, inputs: digest(inputs), keys: digest(keys), requests: digest(lines(panel.map(inputOf))) };
  });
  const manifest = { version: 1, minecraft: "1.21.11", categories, panels, groups: assignments };
  files.set("manifest.json", JSON.stringify(manifest, null, 2) + "\n");
  return { manifest, files };
}

/** Only explicit capture directories are accepted. Never search a user's log or data directories. */
export function freeze(sources: string[], out = directory) {
  assert.ok(!existsSync(out), "Decision set already frozen. Use a fresh version directory.");
  const rows = assignments.flatMap(g => {
    const paths = sources.map(d => join(d, g.seed + ".json")).filter(p => existsSync(p));
    assert.equal(paths.length, 1, "Need one capture for world " + g.seed);
    return JSON.parse(readFileSync(paths[0]!, "utf8")) as Capture[];
  });
  const { files } = pack(rows);
  mkdirSync(out, { recursive: true });
  for (const [path, text] of files) writeFileSync(join(out, path), text, { flag: "wx" });
  return verify(out).manifest;
}

export function verify(dir = directory) {
  const panels = new Map<Split, Capture[]>();
  for (const split of splits) {
    const inputs = readLines(join(dir, split + ".jsonl"));
    const keys = readLines(join(dir, split + ".key.jsonl"));
    assert.equal(inputs.length, keys.length);
    panels.set(split, inputs.map(({ id, view }, i) => {
      const { id: keyId, ...metadata } = keys[i];
      assert.equal(id, keyId);
      return { ...metadata, view } as Capture;
    }));
  }
  const { manifest, files } = pack([...panels.values()].flat());
  for (const [path, text] of files) {
    assert.ok(readFileSync(join(dir, path), "utf8") === text, "Frozen content changed in " + path);
  }
  return { manifest, panels };
}

export type Prediction = { id: string; skill: string; target: string | null };

function sameTarget(row: Capture, target: string | null) {
  const { skill, target: exact } = row.answer;
  if (target === exact || (target === "none" && exact === null)) return true;
  if (skill === "go_to" || skill === "share_food") {
    return row.view.players.some(p => p.id === exact && target === "player:" + p.name);
  }
  if (skill === "harvest" && typeof target === "string" && target.startsWith("nearest:")) {
    const matches = row.view.blocks.filter(b => b.type === target.slice(8)).sort((a, b) => a.dist - b.dist);
    return matches[0]?.id === exact && matches[0]?.dist !== matches[1]?.dist;
  }
  return false;
}

// Score a complete panel. A missing decision must be represented explicitly with an invalid
// skill, so timeouts and invalid model outputs cannot disappear from the denominator.
export function score(rows: Capture[], predictions: Prediction[]) {
  const byId = new Map(predictions.map(p => [p.id, p]));
  assert.equal(byId.size, predictions.length, "Duplicate prediction");
  assert.equal(byId.size, rows.length, "Wrong prediction count");
  let correct = 0, urgent = 0, missed = 0;
  const breakdown = categories.map(category => {
    const selected = rows.filter(r => r.category === category);
    let exact = 0, wrongTarget = 0;
    for (const r of selected) {
      const p = byId.get(idOf(r));
      assert.ok(p, "Missing or foreign prediction ID");
      const sameSkill = p.skill === r.answer.skill;
      const pass = sameSkill && sameTarget(r, p.target);
      if (pass) exact++;
      else if (sameSkill) wrongTarget++;
      if (r.category === "danger" && r.view.mobs.some(m => m.hostile)) {
        urgent++;
        if (!pass) missed++;
      }
    }
    correct += exact;
    return { category, cases: selected.length, correct: exact, wrongTarget };
  });
  return { cases: rows.length, correct, urgent, missed, breakdown };
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const [mode = "verify", ...args] = process.argv.slice(2);
  if (mode === "freeze") {
    assert.ok(args.length >= 2, "Expected freeze <new-directory> <capture-directories...>");
    console.log(JSON.stringify(freeze(args.slice(1), args[0]).panels));
  } else {
    const { panels, manifest } = verify(mode === "verify" ? args[0] : undefined);
    if (mode === "verify") console.log(JSON.stringify(manifest.panels));
    else {
      const rows = panels.get(args[0] as Split);
      assert.ok(rows, "Choose dev, comparison or final");
      if (mode === "inputs" && args.length === 1) process.stdout.write(lines(rows.map(inputOf)));
      else if (mode === "score" && args.length === 2) console.log(JSON.stringify(score(rows, readLines(args[1]!))));
      else throw Error("Expected verify [directory], freeze <new-directory> <captures...>, inputs <split> or score <split> <predictions.jsonl>");
    }
  }
}
