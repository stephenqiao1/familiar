import type { Skill } from "@familiar/contracts";
import { createChainSkill, createWorkspace } from "@familiar/core";
import { gatherAtHearth, harvest, shareFood } from "@familiar/minecraft";
import { entity, fakeBot, item } from "../../minecraft/src/primitives/fake-bot.test-helper.js";
import { createMemory, memoryNotes } from "@familiar/memory";
import { createBondStore } from "@familiar/neuromodulators";
import { expect, it } from "vitest";
import { actionMenu, selectRoutines } from "./decision-menu.js";
import { decisionView, socialNotes } from "./decision-view.js";
import { playerInstinct } from "./instinct.js";
import { rememberSocial } from "./memories.js";
import { confirmGift, playerOxytocinMoment } from "./tpj.js";
import { fakeState, inView } from "./state.test-helper.js";

const routine = (name: string, length: number, outcome = "carrying 1 log", ready = true): Skill<null> => ({
  name, description: name, routine: { length, outcome }, canRun: () => ready,
  run: async () => ({ status: "done" }),
});

it("keeps active, planned and prepared actions plus two feasible alternatives per outcome", () => {
  const skills = [
    routine("running", 8, undefined, false), routine("planned", 7), routine("prepared", 6),
    routine("blocked", 1, undefined, false), routine("long", 5), routine("short", 2),
    routine("medium", 3, "carrying  1 log"), routine("different", 8, "carrying 2 log"), routine("unknown", 8, ""),
  ];
  const store = createWorkspace();
  store.update(fakeState({}, 100), { skill: "running", target: undefined, startedAt: 0 });
  store.viewFor("prefrontal").setGoal({
    text: "collect wood", reason: "", steps: [{ text: "get a log", skill: "planned" }],
    ifThen: [{ when: "tree", skill: "prepared" }],
  });
  const ws = store.viewFor("instinct");
  const options = () => {
    const q = playerInstinct(skills, null).questions(ws)[0]!;
    if (q.kind !== "choice") throw new Error("expected a choice");
    return q.options;
  };
  const expected = ["running", "planned", "prepared", "short", "medium", "different", "unknown"];
  expect(options()).toEqual(expected);
  expect(selectRoutines(skills, ws, ws.goal, false, (s) => s.canRun(null)).map((s) => s.name)).toEqual(expected);
  expect(selectRoutines(skills, ws, ws.goal, true)).toEqual(skills);
  store.addEvent({ type: "failed", skill: "short", timestamp: 100 });
  expect(options()).toContain("long");
  expect(options()).not.toContain("blocked");
  store.update(fakeState({}, 5200), { skill: "running", target: undefined, startedAt: 0 });
  expect(options()).toEqual(expected);
});

it("keeps an explicit mismatch off the current action menu even during recovery", () => {
  const store = createWorkspace();
  store.update(fakeState({}, 100), null);
  const ws = store.viewFor("instinct");
  const plan = (skill: string) => ws.setGoal({ text: "wood", steps: [{ text: "logs", skill, doneWhen: "carrying 2 oak_log" }], reason: "" });
  const chain = (target: string) => createChainSkill({ name: "gather", description: "", doneWhen: "carrying 1 grass_block",
    steps: [{ primitive: "harvest", target }] }, [routine("harvest", 1)]);
  const grass = chain("nearest:grass_block");
  const tree = chain("nearest:tree");
  const other = routine("another", 1);
  plan("gather");
  expect(actionMenu([grass, other], ws, ws.goal, true)).toEqual([other]);
  expect(actionMenu([tree, other], ws, ws.goal, false)).toEqual([tree, other]);
  plan("another");
  expect(actionMenu([grass, other], ws, ws.goal, false)).toEqual([grass, other]);
});

it("sends felt needs, hazards and shared observations once while leaving diagnostics local", () => {
  const state = fakeState({ self: { air: 1, inWater: true, health: 3 } });
  Object.assign(state.data.self as object, { feels: "hungry" });
  state.data.social = { jointGoal: { partner: "Ada", topic: "gather", target: "hill" }, sharedTarget: "hill" };
  state.data.language = { heard: ["Ada: here", "Ada: here"], innerSpeech: "private" };
  state.data.defence = { danger: 0.6 };
  const view = decisionView(state);
  expect(view.data.self).toMatchObject({ feels: "hungry", air: 1, inWater: true, health: 3 });
  expect(view.data.social).toEqual(["Joint goal with Ada: gather at hill.", 'Heard: "Ada: here"']);
  expect(JSON.stringify(view)).not.toMatch(/private|balance|defence|velocity/);
  expect(state.data.self).toHaveProperty("velocity");
  expect(state.data.defence).toEqual({ danger: 0.6 });
});

it("grounds joint work in the visible resource without repurposing social goals or leaking hidden blocks", () => {
  const target = "pos:-1,63,-5";
  const view = (topic: string, type: string, seen = true) => {
    const state = fakeState({ nearby: { blocks: [{ id: target, type, dist: 5, ...inView({ seen }) }] } });
    state.data.social = { jointGoal: { partner: "Ada", topic, target }, sharedTarget: target };
    return decisionView(state).data.social;
  };
  expect(view("gather", "oak_log")).toEqual(["Joint goal with Ada: gather oak_log at " + target + "."]);
  expect(view("gather", "wheat")).toEqual(["Joint goal with Ada: gather wheat at " + target + "."]);
  expect(view("mine", "coal_ore")).toEqual(["Joint goal with Ada: mine coal_ore at " + target + "."]);
  expect(view("gather", "oak_log", false)).toEqual(["Joint goal with Ada: gather at " + target + "."]);
  expect(view("hearth", "campfire")).toEqual(["Joint goal with Ada: hearth at " + target + "."]);
  expect(view("gather", "campfire")).toEqual(["Joint goal with Ada: gather at " + target + "."]);
});

it("keeps valid alternatives when a model pairs a gathering skill with the wrong target", () => {
  const { ctx } = fakeBot({ blocks: { "1,63,-5": "oak_log", "4,63,-3": "campfire" },
    entities: [entity(2, "Ada", 6, 0, "player")], items: [item("bread", 4)] });
  const instinct = playerInstinct([gatherAtHearth, harvest, shareFood], ctx);
  const ws = createWorkspace().viewFor("instinct");
  const proposals = (target: string, probabilities = { gather_at_hearth: 0.6, share_food: 0.25, harvest: 0.15 }) =>
    instinct.toProposals([
      { kind: "choice", id: "next_action", choice: "gather_at_hearth", probabilities, confidence: 0.6 },
      { kind: "choice", id: "target", choice: target, probabilities: { [target]: 1 }, confidence: 1 },
    ], ws).map(p => p.action);
  expect(proposals("pos:1,63,-5")).toEqual([{ skill: "harvest", target: "pos:1,63,-5" }]);
  expect(proposals("pos:4,63,-3")).toEqual([{ skill: "gather_at_hearth", target: "pos:4,63,-3" }]);
  expect(proposals("entity:2")).toEqual([{ skill: "gather_at_hearth", target: "entity:2" }, { skill: "share_food", target: "entity:2" }]);
  expect(proposals("entity:3")).toEqual([]);
  expect(proposals("none")).toEqual([{ skill: "gather_at_hearth" }, { skill: "share_food" }, { skill: "harvest" }]);
  expect(proposals("pos:1,63,-5", { gather_at_hearth: 0.9, share_food: 0.05, harvest: 0.05 })).toEqual([]);
});

it("remembers repeated exchanges, the exception and who helped whom after rest and reload", () => {
  const memory = createMemory();
  const state = fakeState();
  for (let i = 0; i < 2000; i++) rememberSocial(memory, state, "Ada", "gave food to", "Bo", true, i * 1000);
  rememberSocial(memory, state, "Bo", "gave food to", "Ada", true, 2000000);
  rememberSocial(memory, state, "Ada", "broke a promise to", "Bo", false, 2000001);
  rememberSocial(memory, state, "Ada", "gave wood to", "Bo", true, 2000002);
  memory.consolidate("merge", 2000003);
  memory.consolidate("generalise", 2000003, 1);
  const loaded = createMemory({ saved: JSON.parse(JSON.stringify(memory.entries())) });
  const recalled = loaded.recall({ limit: 10, involving: "Ada" }, 2000004);
  expect(recalled).toHaveLength(4);
  expect(recalled.find((m) => m.summary === "Ada gave food to Bo")?.encounters).toBe(2000);
  expect(recalled.find((m) => m.outcome.feeling === "bad")?.summary).toBe("Ada broke a promise to Bo");
  expect(loaded.facts({ limit: 10 })).toEqual([]);
  expect(memoryNotes(loaded, null, 2000004).join(" ")).toContain("Ada gave food to Bo (×2000)");
});

it("preserves outstanding debts beyond the history window and settles only the correct recipient", () => {
  const bonds = createBondStore();
  for (let i = 0; i < 20; i++) bonds.recordPromise({
    promisor: "Ada", promisee: i === 0 ? "Bo" : "Cy", topic: "food", createdAt: i + 1, dueAt: 100 + i,
  });
  const loaded = createBondStore(JSON.parse(JSON.stringify(bonds.entries())));
  expect(loaded.pendingObligationsOf("Ada", 50)).toHaveLength(20);
  const state = fakeState({ nearby: { players: [{ ...inView(), id: "entity:2", name: "Ada", type: "campmate", dist: 2 }] } }, 50);
  expect(socialNotes(state, loaded, "Bo").join(" ")).toContain("Ada owes Bo food");
  expect(loaded.fulfillPromise("Ada", "food", 51, "Cy")?.promisee).toBe("Cy");
  expect(loaded.pendingObligationsOf("Ada", 51)[0]?.promisee).toBe("Bo");
  const before = loaded.trustOf("Ada", 51);
  expect(loaded.expirePromises(200)).toHaveLength(19);
  expect(loaded.trustOf("Ada", 200)).toBeLessThan(before);
  expect(loaded.expirePromises(201)).toEqual([]);
});

it("recovers a longer route when both short routes fail after starting", async () => {
  const store = createWorkspace();
  store.update(fakeState({}, 200), null);
  const ws = store.viewFor("instinct");
  let logs = 0;
  const primitives: Skill<null>[] = ["walk", "blocked", "take"].map((name) => ({
    name, description: name, canRun: () => name !== "blocked",
    run: async () => {
      if (name === "take") logs++;
      return { status: "done" };
    },
  }));
  const route = (name: string, steps: string[]) => createChainSkill({
    name, description: name, doneWhen: "carrying 1 log", steps: steps.map((primitive) => ({ primitive })),
  }, primitives);
  const routes = [route("north", ["walk", "blocked"]), route("east", ["walk", "blocked"]), route("south", ["walk", "walk", "take"])];
  const run = (s: Skill<null>) => s.run(null, undefined, new AbortController().signal);
  const short = selectRoutines(routes, ws);
  expect(short.map((s) => s.name)).toEqual(["north", "east"]);
  for (const s of short) {
    const result = await run(s);
    expect(result.status).toBe("failed");
    store.addEvent({ type: result.status, skill: s.name, timestamp: 200 });
  }
  expect(logs).toBe(0);
  const recovery = selectRoutines(routes, ws).find((s) => s.name === "south")!;
  expect((await run(recovery)).status).toBe("done");
  expect(logs).toBe(1);
});

it("attributes an observed gift to the actual target once even when another player is closer", () => {
  const memory = createMemory();
  const bonds = createBondStore();
  const observe = playerOxytocinMoment(bonds, { self: "Bo", memory });
  for (const promisee of ["Ada", "Cy"]) {
    bonds.recordPromise({ promisor: "Bo", promisee, topic: "food", createdAt: 1, dueAt: 300 });
  }
  const store = createWorkspace();
  store.update(fakeState({ nearby: { players: ["Ada", "Cy"].map((name, i) =>
    ({ ...inView(), name, id: `entity:${i}`, type: "campmate", dist: i + 1 })) } }, 200), null);
  store.addEvent({ type: "done", skill: "share_food", timestamp: 100, aimedAt: "entity:1", changes: { shared: "bread", foodGift: true } });
  store.addEvent({ type: "done", skill: "share_food", timestamp: 150, aimedAt: "entity:9", changes: { shared: "wood" } });
  expect(observe(store.viewFor("oxytocin")).acts).toEqual([{ peer: "Cy", act: "shared" }]);
  expect(observe(store.viewFor("oxytocin")).acts).toBeUndefined();
  expect(memory.entries().memories.map((m) => m.summary)).toEqual(["Bo offered bread to Cy"]);
  expect(bonds.pendingObligationsOf("Bo", 200).map(c => c.promisee)).toEqual(["Ada"]);
});

it("fits a large recovery menu without dropping the current action or a planned step", () => {
  const store = createWorkspace();
  store.update(fakeState({}, 100), { skill: "route299", target: undefined, startedAt: 0 });
  store.viewFor("prefrontal").setGoal({ text: "get logs", reason: "", steps: [{ text: "walk", skill: "route298" }] });
  const ws = store.viewFor("instinct");
  const skills = Array.from({ length: 300 }, (_, i) => routine(`route${i}`, i + 1));
  const options = actionMenu(skills, ws, ws.goal, true);
  expect(options).toHaveLength(255);
  expect(options.map((s) => s.name)).toEqual(expect.arrayContaining(["route299", "route298"]));
});

it("keeps an offer open until the matching receipt, even with two identical promises", () => {
  const bonds = createBondStore();
  const observe = playerOxytocinMoment(bonds, { self: "Bo", memory: createMemory() });
  for (const id of ["later", "first"]) {
    bonds.recordPromise({ id, promisor: "Bo", promisee: "Ada", topic: "food", createdAt: 1, dueAt: id === "later" ? 900 : 300 });
  }
  const store = createWorkspace();
  store.update(fakeState({ nearby: { players: [{ ...inView(), name: "Ada", id: "entity:1", type: "campmate", dist: 1 }] } }, 200), null);
  store.addEvent({ type: "done", skill: "share_food", timestamp: 100, aimedAt: "entity:1",
    changes: { shared: "bread", foodGift: true, awaitingReceipt: true } });
  const before = bonds.trustOf("Ada");
  for (const timestamp of [130, 160, 190]) {
    store.addEvent({ type: "done", skill: "share_food", timestamp, aimedAt: "entity:1",
      changes: { shared: "bread", foodGift: true, awaitingReceipt: true } });
    expect(observe(store.viewFor("oxytocin")).acts).toBeUndefined();
  }
  expect(bonds.pendingObligationsOf("Bo", 200)).toHaveLength(2);
  const receipt = (peer: string, id: string, now: number) => confirmGift(bonds, "Bo", peer, id, "food", now);
  expect(receipt("Cy", "first", 211)).toBeNull();
  expect(bonds.trustOf("Cy")).toBe(before);
  expect(receipt("Ada", "first", 212)?.id).toBe("first");
  const earned = bonds.trustOf("Ada");
  expect(earned).toBeGreaterThan(before);
  expect(receipt("Ada", "first", 213)).toBeNull();
  expect(bonds.pendingObligationsOf("Bo", 214).map(c => c.id)).toEqual(["later"]);
  expect(receipt("Ada", "later", 901)).toBeNull();
  expect(bonds.trustOf("Ada")).toBe(earned);
});

it("keeps the direction of reciprocity independent of trust, and clears the imbalance after a return", () => {
  const bonds = createBondStore();
  const players = ["Ada", "Cy"].map((name, i) => ({ ...inView(), name, id: "entity:" + i, type: "player", dist: 2 }));
  bonds.recordAct("Ada", "received", 100);
  bonds.recordAct("Cy", "shared", 100);
  const before = socialNotes(fakeState({ nearby: { players } }, 110), bonds, "Bo");
  expect(before.some(s => s.startsWith("Ada:") && s.includes("has helped me more"))).toBe(true);
  expect(before.some(s => s.startsWith("Cy:") && s.includes("I have helped more"))).toBe(true);
  bonds.recordAct("Ada", "shared", 200);
  bonds.recordAct("Cy", "received", 200);
  const after = socialNotes(fakeState({ nearby: { players } }, 210), createBondStore(bonds.entries()), "Bo");
  expect(after.join(" ")).not.toContain("helped");
});

it("reports the end of an outstanding commitment briefly and never hides a new one", () => {
  const bonds = createBondStore();
  const notes = (now: number) => socialNotes(fakeState({}, now), bonds, "Bo").join(" ");
  const job = { promisor: "Bo", promisee: "Ada", topic: "bread", createdAt: 10, dueAt: 500 };
  expect(notes(10)).toBe("");
  bonds.recordPromise(job);
  expect(notes(40)).toContain("Bo owes Ada bread");
  bonds.fulfillPromise("Bo", "bread", 55, "Ada");
  expect(notes(70)).toContain("no outstanding promises");
  bonds.recordPromise({ ...job, createdAt: 80 });
  expect(notes(90)).not.toContain("no outstanding promises");
  expect(notes(90)).toContain("Bo owes Ada bread");
  bonds.fulfillPromise("Bo", "bread", 100, "Ada");
  expect(notes(110)).toContain("no outstanding promises");
  expect(notes(130000)).toBe("");
});
