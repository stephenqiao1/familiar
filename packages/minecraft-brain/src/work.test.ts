import { createWorkspace, createChainSkill } from "@familiar/core";
import { minecraftSkills } from "@familiar/minecraft";
import { createBondStore, createScorebook } from "@familiar/neuromodulators";
import { expect, it } from "vitest";
import { actionMenu } from "./decision-menu.js";
import { routineProblem } from "./conditions.js";
import { withGoal } from "./instinct.js";
import { fakeState, inView } from "./state.test-helper.js";
import { followUp, remainingWork, routineAim, routineTargets } from "./work.js";

const timber = createChainSkill({ name: "timber", description: "", doneWhen: "carrying 2 log",
  steps: [{ primitive: "harvest", target: "nearest:log" }] }, []);
const reserve = { item: "log", count: 8 };
const peer = { ...inView(), id: "entity:2", name: "Ada", type: "campmate", dist: 2 };
const observation = (n: number, food = 20) => fakeState({
  self: { reserve, inventory: { oak_log: n, bread: 3 }, food }, nearby: { players: [peer] },
}, 500);

it("checks the actual operations against every missing outcome and preserves valid alternatives", () => {
  const check = (text: string, inventory = {}) => routineProblem(timber.routine, text, inventory);
  const search = { primitive: "look_for", target: "nearest:log" };
  const trip = { length: 2, steps: [search, ...timber.routine!.steps!] };
  expect(routineProblem(trip, "carrying 4 stick")).toContain("no step supplies stick");
  expect(routineProblem(trip, "carrying 8 log")).toBeNull();
  expect(check("carrying 8 stick")).toContain("no step supplies stick");
  expect(check("carrying 8 birch_planks and carrying 8 stick")).toContain("birch_planks");
  expect(check("carrying 8 log and 3 stick")).toContain("stick");
  expect(check("carrying 8 log and 3 stick", { stick: 3 })).toBeNull();
  expect(check("carrying 8 log or carrying 3 stick")).toBeNull();
  expect(check("carrying 8 spruce_log")).toBeNull();
  expect(check("not carrying 8 stick")).toBeNull();
  expect(routineProblem({ ...timber.routine!, outcome: "carrying 8 stick" }, "carrying 8 stick")).toContain("stick");
});

it("requires a possible source of missing sticks in mixed routines, including on the action menu", () => {
  const store = createWorkspace();
  store.update(observation(1), null);
  const ws = store.viewFor("motor");
  const doneWhen = "carrying 4 stick";
  ws.setGoal({ text: "sticks", reason: "", steps: [{ text: "make sticks", skill: "bundle", doneWhen }] });
  const log = { primitive: "harvest", target: "nearest:log" };
  const craft = { primitive: "craft_item", target: "item:stick" };
  const chain = (...steps: { primitive: string; target?: string }[]) =>
    createChainSkill({ name: "bundle", description: "", doneWhen, steps }, minecraftSkills);
  for (const skill of [chain(log), chain(log, { primitive: "eat" }), chain(log, { primitive: "equip_gear" }),
    chain(log, { primitive: "look_at" }, { primitive: "craft_item", target: "item:oak_planks" })]) {
    expect(routineProblem(skill.routine, doneWhen, { stick: 3 })).toContain("no step supplies stick");
    expect(routineProblem(skill.routine, doneWhen, { stick: 4 })).toBeNull();
    expect(actionMenu([skill], ws, ws.goal, true)).toEqual([]);
  }
  const valid = chain(log, { primitive: "eat" }, craft);
  expect(routineProblem(valid.routine, doneWhen)).toBeNull();
  expect(actionMenu([valid], ws, ws.goal, true)).toEqual([valid]);
});

it("keeps uncertain drops and unknown operations eligible while respecting explicit targets", () => {
  const check = (primitive: string, target: string, item: string) => routineProblem({
    length: 2, steps: [{ primitive, target }, { primitive: "eat" }],
  }, "carrying 1 " + item);
  expect(check("harvest", "nearest:stone", "cobblestone")).toBeNull();
  expect(check("harvest", "pos:0,64,1", "stick")).toBeNull();
  expect(check("harvest", "oak_log", "spruce_log")).toContain("spruce_log");
  expect(check("craft_item", "auto", "stick")).toBeNull();
  expect(check("craft_item", "oak_planks", "stick")).toContain("stick");
  expect(check("craft", "item:oak_planks", "planks")).toBeNull();
  expect(check("craft", "item:oak_planks", "stick")).toContain("stick");
  expect(check("break_block", "nearest:oak_log", "stick")).toContain("stick");
  expect(check("move_item", "item:stick:in", "stick")).toContain("stick");
  expect(check("move_item", "item:stick:out", "stick")).toBeNull();
  expect(check("take_items", "item:planks", "stick")).toContain("stick");
  expect(check("take_items", "pos:0,64,1", "stick")).toBeNull();
  expect(check("unknown", "item:log", "stick")).toBeNull();
});

it("uses the bound skill effects even for new or replaced skills without changing saved steps", () => {
  const steps = [{ primitive: "custom" }, { primitive: "eat", target: "item:stick" }];
  const learned = { name: "test", description: "", steps };
  const check = (item: string) => {
    const chain = createChainSkill(learned, [
      { ...minecraftSkills[0]!, name: "custom", effects: { inventory: "remove" } },
      { ...minecraftSkills[0]!, name: "eat", effects: { inventory: "add", canSupply: (name, target) => target === "item:" + name } },
    ]);
    return routineProblem(chain.routine, "carrying 1 " + item);
  };
  expect(check("stick")).toBeNull();
  expect(check("log")).toContain("log");
  expect(steps).toEqual([{ primitive: "custom" }, { primitive: "eat", target: "item:stick" }]);
});

it("keeps a reserve dormant, restores it after loss, and drops finished wants and instructions", () => {
  const store = createWorkspace();
  const ws = store.viewFor("motor");
  store.update(observation(8), null);
  ws.setGoal({ text: "collect", reason: "", wants: [{ item: "log", count: 12 }],
    steps: [{ text: "gather", skill: "timber", doneWhen: "carrying 12 log" }] });
  const steps = timber.routine!.steps!;
  expect(routineTargets(ws, steps)).toEqual([[{ item: "log", count: 12 }]]);
  expect(remainingWork(timber, undefined, ws)).toBeCloseTo(4 / 12);
  expect(actionMenu([timber], ws, ws.goal, false)).toEqual([timber]);
  ws.finishStep();
  expect(withGoal("context", ws)).toBe("context");
  expect(actionMenu([timber], ws, ws.goal, true)).toEqual([]);
  const next = () => followUp(ws, () => true, createBondStore(), "Bo");
  expect(next()).toEqual([]);
  expect(routineTargets(ws, steps)).toEqual([[reserve]]);
  expect(routineTargets(ws, [...steps, { primitive: "craft_item", target: "item:stick" }])).toBeNull();
  store.update(observation(7), null);
  expect(remainingWork(timber, undefined, ws)).toBe(1 / 8);
  expect(next()[0]?.action).toEqual({ skill: "harvest", target: "nearest:log" });
  store.update(observation(8, 12), null);
  expect(next()[0]?.action).toEqual({ skill: "eat" });
});

it("narrows a learned family to the species still needed without changing explicit targets", () => {
  const store = createWorkspace();
  store.update(observation(8), null);
  const ws = store.viewFor("motor");
  ws.setGoal({ text: "mix", reason: "", steps: [{ text: "gather", skill: "timber", doneWhen: "carrying 8 oak_log and 4 spruce_log" }] });
  expect(routineAim("nearest:log", ws.goal, { oak_log: 8 })).toBe("nearest:spruce_log");
  expect(routineAim("nearest:oak_log", ws.goal, { oak_log: 8 })).toBe("nearest:oak_log");
  expect(remainingWork(timber, undefined, ws)).toBe(1);
  store.update(fakeState({ self: { inventory: { oak_log: 8, spruce_log: 4 } } }), null);
  expect(remainingWork(timber, undefined, ws)).toBe(0);
});

it("offers a runnable pending delivery only to its recipient and yields to safety", () => {
  const store = createWorkspace(), bonds = createBondStore();
  const ws = store.viewFor("obligation");
  const offers = () => followUp(ws, () => true, bonds, "Bo");
  bonds.recordPromise({ promisor: "Bo", promisee: "Ada", topic: "bread", createdAt: 1, dueAt: 700 });
  store.update(fakeState({ self: { inventory: { bread: 3 } }, nearby: { players: [{ ...peer, name: "Cy" }] } }, 500), null);
  expect(offers()).toEqual([]);
  store.update(observation(8), null);
  expect(offers()[0]?.action).toEqual({ skill: "share_food", target: peer.id });
  expect(followUp(ws, () => false, bonds, "Bo")).toEqual([]);
  store.update(fakeState({ self: { inventory: { bread: 3 }, air: 4 }, nearby: { players: [peer] } }, 550), null);
  expect(offers()).toEqual([]);
  bonds.fulfillPromise("Bo", "bread", 600, "Ada");
  store.update(observation(8), null);
  expect(offers()).toEqual([]);
});

it("values an immediate handoff while preserving deadline pressure and emergency priority", () => {
  const store = createWorkspace(), bonds = createBondStore();
  const ws = store.viewFor("obligation");
  bonds.recordPromise({ promisor: "Bo", promisee: "Ada", topic: "bread", createdAt: 0, dueAt: 60_000 });
  const priority = (dist: number, now: number) => {
    store.update(fakeState({ self: { inventory: { bread: 3 } }, nearby: { players: [{ ...peer, dist }] } }, now), null);
    return followUp(ws, () => true, bonds, "Bo")[0]!.urgency;
  };
  expect(priority(2, 1000)).toBeGreaterThan(priority(15, 1000));
  expect(priority(15, 55_000)).toBeGreaterThan(priority(15, 1000));
  expect(priority(2, 59_999)).toBeLessThan(1);
});

it.each([
  { steps: [] },
  { steps: [{ text: "Stay nearby and keep supplies available" }] },
])("keeps a verified order available through an intention without an action ($steps)", ({ steps }) => {
  const store = createWorkspace(), ws = store.viewFor("prefrontal");
  const want = { item: "spruce_log", count: 4 };
  store.update(fakeState({ self: { demand: [want], inventory: { oak_log: 4 } } }), null);
  ws.setGoal({ text: "stay safe", reason: "", steps, wants: [want] });
  const next = () => followUp(ws, () => true, createBondStore(), "Bo",
    item => ({ skill: "harvest", target: "nearest:" + item }));
  expect(next()[0]?.action).toEqual({ skill: "harvest", target: "nearest:spruce_log" });
  ws.setGoal({ text: "build", reason: "", steps: [{ text: "shelter", skill: "build_shelter" }], wants: [want] });
  expect(next()).toEqual([]);
});

it.each([
  ["share_food", "player:Ada:spruce_planks"],
  ["craft_item", "item:stick"],
  ["look_for", "nearest:campmate"],
])("restores a verified shortfall while %s is blocked without replacing the plan", (skill, target) => {
  const store = createWorkspace(), ws = store.viewFor("prefrontal");
  const bonds = createBondStore();
  const floor = { item: "spruce_log", count: 8 };
  const action = { skill: "harvest", target: "nearest:spruce_log" } as const;
  const update = (count: number, busy = false, onFire = false) => store.update(fakeState({
    self: { reserve: floor, demand: [floor], inventory: { spruce_log: count }, onFire },
  }), busy ? { skill: "go_to", target: "player:Ada", startedAt: 1 } : null);
  const next = (ready = false) => followUp(ws, (name, aim) => name === "harvest" || (ready && name === skill && aim === target),
    bonds, "Bo", (item, missing) => {
      expect([item, missing]).toEqual([floor.item, 2]);
      return action;
    }).map(p => p.action);
  update(8);
  ws.setGoal({ text: "finish work", reason: "", steps: [{ text: "next", skill, target }],
    wants: [{ item: "oak_log", count: 32 }] });
  expect(next()).toEqual([]);
  update(6);
  expect(next()).toEqual([action]);
  expect(next(true)).toEqual([]);
  update(6, true);
  expect(next()).toEqual([]);
  update(6, false, true);
  expect(next()).toEqual([]);
  update(8);
  expect(next()).toEqual([]);
  expect(ws.goal?.stepsDone).toBe(0);
});

it("turns an active search into a pickup or harvest only for its outstanding material", () => {
  const store = createWorkspace(), bonds = createBondStore();
  const ws = store.viewFor("obligation");
  const want = { item: "spruce_log", count: 4 };
  const seek = (name: string) => ws.setGoal({ text: "find", reason: "", wants: [want],
    steps: [{ text: "find", skill: "look_for", target: "nearest:" + name }] });
  const state = (n: number) => fakeState({ self: { inventory: { spruce_log: n }, demand: [want] } }, 500);
  const offers = (pickup: boolean) => followUp(ws, skill => skill === "harvest" || pickup, bonds, "Bo");
  store.update(state(0), null);
  seek("spruce_log");
  expect(offers(false)[0]?.action).toEqual({ skill: "harvest", target: "nearest:spruce_log" });
  expect(offers(true)[0]?.action).toEqual({ skill: "collect_drops", target: "item:spruce_log" });
  seek("oak_log");
  expect(offers(true)).toEqual([]);
  seek("spruce_log");
  store.update(state(4), null);
  expect(offers(true)).toEqual([]);
});

it("can replace a dropped resource away from a cliff while respecting immediate danger and current work", () => {
  const store = createWorkspace(), bonds = createBondStore();
  const ws = store.viewFor("obligation");
  const want = { item: "spruce_log", count: 4 };
  const action = { skill: "harvest" as const, target: "nearest:spruce_log" };
  const offers = (enabled = true) => followUp(ws, () => enabled, bonds, "Bo", (item, missing) => {
    expect([item, missing]).toEqual(["spruce_log", 1]);
    return action;
  });
  const state = (type: string, dist: number) => fakeState({
    self: { demand: [want], inventory: { spruce_log: 3 } },
    nearby: { hazards: [{ id: "pos:3,63,0", type, dist }] },
  });
  store.update(state("drop", 5), null);
  ws.setGoal({ text: "get wood", reason: "", wants: [want],
    steps: [{ text: "pickup", skill: "collect_drops", target: "item:spruce_log" }] });
  expect(offers()[0]?.action).toEqual(action);
  expect(offers(false)).toEqual([]);
  store.update(state("drop", 5), { skill: "collect_drops", target: "item:spruce_log", startedAt: 1 });
  expect(offers()).toEqual([]);
  store.update(state("drop", 1), null);
  expect(offers()).toEqual([]);
  store.update(state("lava", 5), null);
  expect(offers()).toEqual([]);
});

it("supports a pickup in progress only while the same stack type still wins for outstanding demand", () => {
  const store = createWorkspace(), bonds = createBondStore();
  const ws = store.viewFor("obligation");
  const action = { skill: "collect_drops" as const, target: "item:spruce_log" };
  const want = { item: "spruce_log", count: 4 };
  const update = (n: number, spoken = false, displaced = false) => store.update(fakeState({
    self: { demand: [want], inventory: { spruce_log: n }, displaced },
    nearby: { spoken: spoken ? [{ speaker: "Ada", text: "help", at: 100, pointingAt: null }] : [] },
  }),
    { ...action, startedAt: 100 });
  const offer = (choice: typeof action | null) => followUp(ws, () => true, bonds, "Bo", () => choice);
  update(3);
  expect(offer(action)[0]?.action).toEqual(action);
  expect(offer(null)).toEqual([]);
  expect(offer({ ...action, target: "item:oak_log" })).toEqual([]);
  update(3, true);
  expect(offer(action)).toEqual([]);
  update(3, false, true);
  expect(offer(action)).toEqual([]);
  update(4);
  expect(offer(action)).toEqual([]);
});

it("serves the earliest feasible recipient and keeps a second debt open for its own receipt", () => {
  const store = createWorkspace(), bonds = createBondStore();
  const ws = store.viewFor("obligation");
  const cy = { ...peer, name: "Cy", id: "entity:3", dist: 7 };
  const later = bonds.recordPromise({ promisor: "Bo", promisee: "Ada", topic: "bread", createdAt: 1, dueAt: 950 });
  const first = bonds.recordRuleViolation("Bo", "bread", "Cy", 10, 600);
  store.update(fakeState({ self: { inventory: { bread: 4, oak_log: 3 }, reserve },
    nearby: { players: [peer, cy] } }, 500), { skill: "harvest", target: "nearest:log", startedAt: 450 });
  const proposals = (blocked?: string) => followUp(ws, (_, target) => target !== blocked, bonds, "Bo").map(p => p.action);
  expect(proposals()).toEqual([{ skill: "share_food", target: cy.id }]);
  expect(proposals(cy.id)).toEqual([{ skill: "share_food", target: peer.id }]);
  expect(bonds.fulfillRestitution("Bo", "bread", 520, "Cy", later.id)).toBeNull();
  expect(bonds.fulfillRestitution("Bo", "bread", 521, "Cy", first.id)?.status).toBe("kept");
  expect(proposals()).toEqual([{ skill: "share_food", target: peer.id }]);
  expect(bonds.fulfillPromise("Bo", "bread", 530, "Ada", later.id)?.status).toBe("kept");
  expect(proposals()).toEqual([]);
});

it("seeks a missing direct source only for live demand with a clear route and no competing cue", () => {
  const store = createWorkspace(), ws = store.viewFor("obligation");
  const seek = { skill: "look_for" as const, target: "nearest:spruce_log" };
  const update = (count: number, talking = false, target?: string) => store.update(fakeState({
    self: { inventory: { spruce_log: count }, demand: [{ item: "spruce_log", count: 4 }] },
    nearby: { spoken: talking ? [{ speaker: "Ada", text: "help", pointingAt: null, at: 1 }] : [] },
  }), target ? { skill: "look_for", target, startedAt: 0 } : null);
  const offer = (ok = true) => followUp(ws, () => ok, createBondStore(), "Bo", () => seek);
  update(3);
  expect(offer()[0]?.action).toEqual(seek);
  expect(offer(false)).toEqual([]);
  const start = offer()[0]!.urgency;
  store.update(fakeState({ self: { demand: [{ item: "spruce_log", count: 4 }],
    locomotion: { moving: true, pattern: null, gait: "walk", stuck: false } } }), { ...seek, startedAt: 0 });
  expect(offer()[0]!.urgency).toBeGreaterThan(start);
  update(3, true);
  expect(offer()).toEqual([]);
  update(3, false, "nearest:iron_ore");
  expect(offer()).toEqual([]);
  store.update(ws.state, { skill: "return_to_base", target: undefined, startedAt: 0 });
  expect(offer()).toEqual([]);
  update(4);
  expect(offer()).toEqual([]);
});

it("requires the partner's actual gesture and a compatible visible object for joint work", () => {
  const store = createWorkspace(), ws = store.viewFor("obligation");
  const target = "pos:3,63,0";
  function proposal(topic: string, type: string, pointingAt: string | null = target) {
    store.update(fakeState({ nearby: { players: [peer], blocks: [{ ...inView(), type, id: target, dist: 3 }],
      spoken: [{ speaker: "Ada", text: topic, pointingAt, at: 1 }] } }), null);
    ws.setSocial({ peers: [], trustedNear: 1, atHearth: false, sharedTarget: null, heard: [], line: "",
      jointGoal: { partner: "Ada", topic, target, since: 1 } });
    return followUp(ws, () => true, createBondStore(), "Bo")[0]?.action;
  }
  expect(proposal("gather", "oak_log")).toEqual({ skill: "harvest", target });
  expect(proposal("hearth", "campfire")).toEqual({ skill: "gather_at_hearth", target });
  expect(proposal("hearth", "oak_log")).toBeUndefined();
  expect(proposal("gather", "campfire")).toBeUndefined();
  expect(proposal("gather", "oak_log", null)).toBeUndefined();
});

it("offers craft only for a live short delivery, respecting safety, the available menu and completion", () => {
  const store = createWorkspace(), bonds = createBondStore();
  const ws = store.viewFor("obligation");
  const item = "spruce_planks";
  const offer = (time: number, canCraft = true, count = 0, onFire = false) => {
    store.update(fakeState({ self: { inventory: { [item]: count }, demand: [{ item, count: 1 }], onFire },
      nearby: { players: [peer] } }, time), null);
    return followUp(ws, (name, target) => canCraft && name === "craft_item" && target === "item:" + item,
      bonds, "Bo", () => null).map(p => p.action);
  };
  expect(offer(100)).toEqual([]);
  bonds.recordPromise({ promisor: "Bo", promisee: peer.name, topic: item, createdAt: 200, dueAt: 900 });
  expect(offer(300)).toEqual([{ skill: "craft_item", target: "item:spruce_planks" }]);
  expect(offer(400, false)).toEqual([]);
  expect(offer(500, true, 0, true)).toEqual([]);
  expect(offer(600, true, 4)).toEqual([]);
  expect(offer(901)).toEqual([]);
});

function competingOrders(practiced: string, noveltyBonus: number, craftDue = 60_000) {
  const store = createWorkspace(), ws = store.viewFor("obligation");
  const scorebook = createScorebook(), bonds = createBondStore();
  const demand = ["oak_log", "acacia_planks"].map(item => ({ item, count: 1 }));
  for (const { item } of demand) bonds.recordPromise({ promisor: "Bo", promisee: "Ada",
    topic: item, createdAt: 1, dueAt: item === "oak_log" ? 60_000 : craftDue });
  for (let i = 0; i < 8; i++) scorebook.record("day", practiced, true);
  const choose = (inventory = {}, reverse = false, canCraft = true, food = 20, busy = false) => {
    store.update(fakeState({ self: { inventory, food, demand: reverse ? [...demand].reverse() : demand } }, 500),
      busy ? { skill: "harvest", target: "nearest:oak_log", startedAt: 1 } : null);
    return followUp(ws, (name, target) => name === "eat" || name === "harvest" ||
      (canCraft && name === "craft_item" && target === "item:acacia_planks"), bonds, "Bo",
      item => item === "oak_log" ? { skill: "harvest", target: "nearest:oak_log" } : null,
      { scorebook, personality: { noveltyBonus } }).map(p => p.action);
  };
  return { choose, scorebook, ws };
}

it("uses curiosity and completed practice to choose between available promises independent of list order", () => {
  for (const known of ["craft_item", "harvest"]) {
    const other = known === "harvest" ? "craft_item" : "harvest";
    for (const reverse of [true, false]) {
      expect(competingOrders(known, 0).choose({}, reverse)).toEqual([{ skill: known, target: expect.any(String) }]);
      expect(competingOrders(known, 1).choose({}, reverse)).toEqual([{ skill: other, target: expect.any(String) }]);
    }
  }
});

it("reconsiders work after new experience, a changed supply or a pressing deadline", () => {
  const { choose, scorebook } = competingOrders("craft_item", 0);
  const gather = [{ skill: "harvest", target: "nearest:oak_log" }];
  expect(choose({ acacia_planks: 4 })).toEqual(gather);
  expect(choose({}, false, false)).toEqual(gather);
  expect(choose({ acacia_planks: 4, oak_log: 1 })).toEqual([]);
  for (let n = 0; n < 10; n++) scorebook.record("day", "craft_item", false);
  expect(choose()).toEqual(gather);
  expect(competingOrders("harvest", 0, 1000).choose()).toEqual([{ skill: "craft_item", target: "item:acacia_planks" }]);
});

it("does not displace a meal, active harvest or protected goal for a preferred order", () => {
  const { choose, ws } = competingOrders("craft_item", 0);
  expect(choose({}, false, true, 5)).toEqual([{ skill: "eat" }]);
  expect(choose({}, false, true, 20, true)).toEqual([]);
  ws.setGoal({ text: "escape", reason: "unsafe", steps: [], protected: true });
  expect(choose()).toEqual([]);
});

it("lets a reachable reserve compete with optional travel without diverting a current promise", () => {
  const store = createWorkspace(), ws = store.viewFor("prefrontal"), bonds = createBondStore();
  const floor = { item: "spruce_log", count: 8 };
  const update = (qty: number) => store.update(fakeState({
    self: { reserve: floor, demand: [floor], inventory: { spruce_log: qty } },
  }, 200), { skill: "go_to", target: "player:Ada", startedAt: 0 });
  const next = (search = false) => followUp(ws, () => true, bonds, "Bo",
    item => ({ skill: search ? "look_for" : "harvest", target: "nearest:" + item }),
    { scorebook: createScorebook(), personality: { noveltyBonus: 0 } }).map(p => p.action);
  update(8);
  ws.setGoal({ text: "visit", reason: "", wants: [floor], steps: [{ text: "meet", skill: "go_to", target: "player:Ada" }] });
  expect(next()).toEqual([]);
  update(7);
  expect(next()).toEqual([{ skill: "harvest", target: "nearest:spruce_log" }]);
  expect(next(true)).toEqual([]);
  bonds.recordPromise({ promisor: "Bo", promisee: "Ada", topic: "food", createdAt: 150, dueAt: 300 });
  expect(next()).toEqual([]);
});

it("keeps directly available promises visible under an optional travel plan without starting a rival search", () => {
  const store = createWorkspace(), ws = store.viewFor("prefrontal");
  const bonds = createBondStore();
  const demand = ["oak_log", "acacia_planks"].map(item => ({ item, count: 1 }));
  const practice = { scorebook: createScorebook(), personality: { noveltyBonus: 0.5 } };
  for (const { item } of demand)
    bonds.recordPromise({ promisor: "Bo", promisee: "Ada", topic: item, createdAt: 0, dueAt: 10000 });
  store.update(fakeState({ self: { demand } }, 200), null);
  ws.setGoal({ text: "travel", reason: "", wants: demand, steps: [{ text: "storage", skill: "look_for", target: "nearest:chest" }] });
  const offer = (craft: boolean) => followUp(ws, (skill, target) => skill === "look_for" ||
    (skill === "craft_item" && craft && target === "item:acacia_planks"), bonds, "Bo",
    item => ({ skill: "look_for", target: "nearest:" + item }), practice);
  expect(offer(false)).toEqual([]);
  expect(offer(true).map(p => p.action)).toEqual([{ skill: "craft_item", target: "item:acacia_planks" }]);
});

it("preserves a runnable prerequisite when both promised products are blocked", () => {
  const store = createWorkspace(), ws = store.viewFor("obligation"), bonds = createBondStore();
  const demand = ["oak_log", "oak_planks", "stick"].map(item => ({ item, count: 1 }));
  for (const { item } of demand.slice(1))
    bonds.recordPromise({ promisor: "Bo", promisee: "Ada", topic: item, createdAt: 0, dueAt: 60_000 });
  store.update(fakeState({ self: { demand } }, 300), null);
  const offer = followUp(ws, name => name === "harvest", bonds, "Bo",
    item => item === "oak_log" ? { skill: "harvest", target: "nearest:oak_log" } : null,
    { scorebook: createScorebook(), personality: { noveltyBonus: 1 } });
  expect(offer.map(p => p.action)).toEqual([{ skill: "harvest", target: "nearest:oak_log" }]);
});

it("renews the executor's actual operation after a transient interruption without needing a fresh start", () => {
  const store = createWorkspace(), ws = store.viewFor("obligation");
  const action = { skill: "harvest", target: "pos:1,63,2" };
  store.update(fakeState({ self: { demand: [{ item: "oak_log", count: 1 }] } }, 800), { ...action, startedAt: 0 });
  const offer = (live: boolean) => followUp(ws, () => false, createBondStore(), "Bo", () => null,
    { scorebook: createScorebook(), personality: { noveltyBonus: 0 }, sustaining: () => live });
  expect(offer(false)).toEqual([]);
  expect(offer(true).map(p => p.action)).toEqual([action]);
  expect(offer(false)).toEqual([]);
});

it("considers the next requested batch as soon as the first arrives, even while its skill is unwinding", () => {
  const store = createWorkspace(), ws = store.viewFor("obligation");
  const bonds = createBondStore(), scorebook = createScorebook();
  const demand = ["oak_log", "acacia_planks", "jungle_planks"].map(item => ({ item, count: 1 }));
  for (const { item } of demand)
    bonds.recordPromise({ promisor: "Bo", promisee: "Ada", topic: item, createdAt: 1, dueAt: 60_000 });
  scorebook.record("day", "craft_item", true);
  store.update(fakeState({ self: { demand, inventory: { acacia_planks: 4 } } }, 300),
    { skill: "craft_item", target: "item:acacia_planks", startedAt: 10 });
  const offer = followUp(ws, (name, target) => name === "harvest" || target === "item:jungle_planks",
    bonds, "Bo", item => item === "oak_log" ? { skill: "harvest", target: "nearest:oak_log" } : null,
    { scorebook, personality: { noveltyBonus: 0 }, sustaining: () => false });
  expect(offer.map(p => p.action)).toEqual([{ skill: "craft_item", target: "item:jungle_planks" }]);
});
