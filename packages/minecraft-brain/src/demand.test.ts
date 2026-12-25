import type { Skill, Step } from "@familiar/contracts";
import { createChainSkill, createWorkspace } from "@familiar/core";
import { createBondStore } from "@familiar/neuromodulators";
import { createRecipeBook, type MinecraftCtx } from "@familiar/minecraft";
import { expect, it, vi } from "vitest";
import { createMaterialDemand, materialTargets, requirement } from "./demand.js";
import { fakeState } from "./state.test-helper.js";
import { minecraftDataOf } from "./read-state.js";
import { remainingWork, routineTargets, stockTargets } from "./work.js";

const log = (count: number) => ({ item: "log", count });
const skill = (name: string): Skill<MinecraftCtx> => ({
  name, description: name, canRun: () => true, run: async () => ({ status: "done" }),
});
const harvest = skill("harvest");
const timber = createChainSkill({ name: "timber", description: "", steps: [
  { primitive: "harvest", target: "nearest:log" }, { primitive: "harvest", target: "nearest:log" },
] }, [harvest]);
const gather = { text: "gather", skill: "timber", doneWhen: "carrying 12 oak_log" };
const build = { text: "build", skill: "build" };

function setup() {
  const bonds = createBondStore();
  const book = createRecipeBook();
  const ctx = { recipes: book, bot: { registry: { itemsByName: { oak_log: {}, bread: {} } } } } as unknown as MinecraftCtx;
  const controller = createMaterialDemand(ctx, [harvest, timber, skill("tinker"),
    { ...skill("build"), materials: () => [log(2)] },
    { ...skill("craft_item"), lacks: () => [{ item: "oak_log", count: 1, have: 0 }] },
  ], bonds, "Bo");
  const store = createWorkspace(controller);
  const ws = store.viewFor("prefrontal");
  function tick(held: number, at = 100, dayTick = 5000) {
    const state = fakeState({ time: { dayTick }, self: { reserve: log(8), inventory: { oak_log: held } } }, at);
    const data = minecraftDataOf(state)!;
    data.self.demand = controller.derive(data, null, at, data.self.inventory);
    store.update(state, null);
  }
  const plan = (...steps: Step[]) => ws.setGoal({ text: "keep chopping", reason: "because I want twelve", steps, wants: [log(12)] });
  const deficit = () => requirement(stockTargets(ws)!, minecraftDataOf(ws.state)!.self.inventory, "log")?.missing;
  return { controller, ws, tick, plan, deficit, bonds, book, ctx };
}

it("refuses a planner quota without displacing other work or granting an exact-species loophole", () => {
  const { ws, tick, plan, deficit } = setup();
  tick(9);
  plan({ text: "rest", skill: "idle" });
  const prior = ws.goal;
  for (const step of [gather, { ...gather, skill: "harvest", target: "nearest:oak_log" }]) {
    expect(plan(step)).toBe("no outstanding requirements");
    expect(ws.goal).toBe(prior);
    expect(deficit()).toBe(0);
    expect(remainingWork(timber, undefined, ws)).toBe(0);
    expect(remainingWork(harvest, "nearest:oak_log", ws)).toBe(0);
  }
  tick(7, 200);
  expect(deficit()).toBe(1);
});

it("uses one project cost across plan, selection and chain continuation and retires it on completion or cancellation", () => {
  const { ws, tick, plan, deficit } = setup();
  tick(9);
  plan(gather, build);
  expect(ws.goal?.specs[0]?.doneWhen).toBe("carrying 10 log");
  expect(deficit()).toBe(1);
  expect(remainingWork(timber, undefined, ws)).toBe(0.1);
  expect(remainingWork(harvest, "nearest:oak_log", ws)).toBe(0.1);
  expect(routineTargets(ws, timber.routine!.steps!)).toEqual([[log(10)]]);
  const prior = ws.goal;
  tick(9, 110);
  expect(ws.goal).toBe(prior);
  tick(10, 200);
  expect(ws.goal?.stepsDone).toBe(1);
  ws.finishStep();
  tick(8, 300);
  expect(deficit()).toBe(0);
  plan(build);
  expect(deficit()).toBe(2);
  ws.clearGoal();
  expect(deficit()).toBe(0);
});

it("keeps an explicit order until first fulfilment and then restores the original reserve", () => {
  const { ws, tick, plan, deficit, controller } = setup();
  controller.setOrder(log(12));
  tick(9);
  expect(deficit()).toBe(3);
  plan(gather);
  tick(12, 200);
  expect(ws.goal?.stepsDone).toBe(1);
  tick(9, 300);
  expect(deficit()).toBe(0);
  expect(() => controller.setOrder(log(-1))).toThrow();
});

it("caps proposed craft counts and does not reacquire materials for a satisfied product", () => {
  const { tick, ws, plan, deficit } = setup();
  tick(9);
  plan({ text: "stockpile", skill: "craft_item", target: "item:chest", doneWhen: "carrying 99 chest" });
  expect(ws.goal?.specs[0]?.doneWhen).toBe("carrying 1 chest");
  expect(deficit()).toBe(0);
});

it("counts distinct commitments once and releases fulfilled and expired deliveries", () => {
  const { tick, plan, deficit, bonds } = setup();
  const promise = { promisor: "Bo", promisee: "Ada", topic: "oak_log", createdAt: 1, dueAt: 200, id: "a" };
  bonds.recordPromise(promise);
  bonds.recordPromise(promise);
  bonds.recordPromise({ ...promise, promisee: "Cy", id: "b" });
  tick(9);
  plan(gather, build);
  expect(deficit()).toBe(3);
  bonds.fulfillPromise("Bo", "oak_log", 120, "Ada");
  tick(9, 130);
  expect(deficit()).toBe(2);
  tick(9, 201);
  expect(deficit()).toBe(1);
});

it("limits an unknown recipe to one sample even across repeated plans and spending", () => {
  const { tick, plan, deficit } = setup();
  const trial = { skill: "craft_item", target: "item:torch", text: "try a torch" };
  tick(8);
  plan(gather, trial);
  expect(deficit()).toBe(1);
  tick(9, 200);
  tick(8, 300);
  plan(gather, trial);
  expect(deficit()).toBe(0);
});

it("anticipates dusk only with a known use and expires the allowance even without success", () => {
  const { tick, book, deficit } = setup();
  tick(8, 100, 11500);
  expect(deficit()).toBe(0);
  book.record({ output: "torch", makes: 4, size: 2, grid: ["coal", null, "stick", null], learnedBy: "tinker", template: "torch", discoveredAt: 200 });
  tick(8, 300, 11500);
  expect(deficit()).toBe(1);
  tick(8, 31_000, 11950);
  expect(deficit()).toBe(0);
});

it("reserves mixed families while keeping the required species and independent quantities", () => {
  const targets = materialTargets(log(8), log(9), [log(1), { item: "oak_log", count: 1 }]);
  expect(requirement(targets, { birch_log: 9 }, "log")).toMatchObject({ item: "oak_log", missing: 1 });
  expect(requirement(targets, { birch_log: 9 }, "birch_log")?.missing).toBe(0);
  expect(requirement(targets, { birch_log: 9, oak_log: 1 }, "log")?.missing).toBe(0);
});


it("defers replacement only while a gift is in flight, then restores an unreceived order", () => {
  const { ctx, tick, deficit, bonds } = setup();
  bonds.recordPromise({ promisor: "Bo", promisee: "Ada", topic: "oak_log", createdAt: 1, dueAt: 200, id: "gift" });
  tick(8);
  expect(deficit()).toBe(1);
  ctx.giftsInTransit = new Map([["gift", { peer: ctx.bot.entity }]]);
  tick(8, 110);
  expect(deficit()).toBe(0);
  ctx.giftsInTransit.clear();
  tick(8, 120);
  expect(deficit()).toBe(1);
});

it("funds a known promised recipe once and drops its inputs on pickup, expiry or settlement", () => {
  const { bonds, book, ctx, controller } = setup();
  Object.assign(ctx.bot.registry.itemsByName, { oak_planks: {} });
  const self = { reserve: { item: "oak_log", count: 8 }, inventory: { oak_log: 8 } };
  const data = minecraftDataOf(fakeState({ self }))!;
  const want = (at: number, inventory = data.self.inventory) =>
    controller.derive(data, null, at, inventory).find(w => w.item === "oak_log")?.count;
  const delivery = bonds.recordPromise({ promisor: "Bo", promisee: "Ada", topic: "oak_planks", createdAt: 5, dueAt: 500 });
  expect(want(10)).toBe(8);
  book.record({ output: "oak_planks", makes: 4, size: 2, grid: ["oak_log", null, null, null],
    template: "single", learnedBy: "observed", discoveredAt: 15 });
  expect(want(20)).toBe(9);
  expect(want(21, { oak_planks: 4, oak_log: 8 })).toBe(8);
  ctx.giftsInTransit = new Map();
  const pending = vi.spyOn(ctx.giftsInTransit, "has").mockImplementation(id => id === delivery.id);
  expect(want(22)).toBe(8);
  pending.mockRestore();
  expect(want(23)).toBe(9);
  expect(want(501)).toBe(8);
  bonds.fulfillPromise("Bo", "oak_planks", 30, "Ada", delivery.id);
  expect(want(31)).toBe(8);
});
