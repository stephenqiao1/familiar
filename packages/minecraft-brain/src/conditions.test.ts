import { describe, expect, it } from "vitest";
import type { State } from "@familiar/contracts";
import { createWorkspace } from "@familiar/core";
import { SCHEMA_VERSION } from "@familiar/minecraft";
import type { MinecraftStateData } from "@familiar/minecraft";
import { fakeData } from "./state.test-helper.js";
import { conditionsNote, playerConditions } from "./conditions.js";

type Over = Parameters<typeof fakeData>[0];
function ws(over: Over = {}) {
  const store = createWorkspace();
  const state: State = { schemaVersion: SCHEMA_VERSION, tick: 0, timestamp: 0, data: { ...(fakeData(over) as MinecraftStateData) } };
  store.update(state, null);
  return store.viewFor("motor");
}
const conditions = playerConditions(() => [{ name: "base chest", place: { x: 10, y: 64, z: 0, dimension: "overworld" } }]);
const holds = (text: string, over: Over = {}) => {
  const condition = conditions.parse(text);
  if (!condition) throw new Error(`"${text}" was not understood`);
  return condition.holds(ws(over));
};
const chest = { id: "pos:3,64,0", type: "chest", dist: 3 };
const zombie = { id: "entity:7", type: "zombie", dist: 6, hostile: true, reachable: true };

describe("the player's conditions", () => {
  it("reads trailing modifiers on inventory quantities without inventing an item or an alternative", () => {
    const data = { self: { inventory: { iron_axe: 1, oak_log: 8, stick: 4 } } };
    expect(holds("carrying 1 iron_axe already and carrying 6 log", data)).toBe(true);
    expect(holds("carrying 4 stick or more", data)).toBe(true);
    expect(holds("carrying 5 stick or more", data)).toBe(false);
    expect(holds("carrying 5 stick or more and carrying 6 log", data)).toBe(false);
  });

  it("carrying at least so many of an item", () => {
    expect(holds("carrying 3 bread", { self: { inventory: { bread: 3 } } })).toBe(true);
    expect(holds("carrying 3 bread", { self: { inventory: { bread: 2 } } })).toBe(false);
    expect(holds("carrying at least 1 stone sword", { self: { inventory: { stone_sword: 1 } } })).toBe(true);
    expect(holds("carrying 1 bread", { self: { inventory: {} } })).toBe(false);
  });

  it("checks each quantity when the planner abbreviates a list of items", () => {
    const both = "carrying at least 20 oak_log and 45 spruce_log";
    expect(holds(both, { self: { inventory: { oak_log: 20, spruce_log: 45 } } })).toBe(true);
    expect(holds(both, { self: { inventory: { oak_log: 50, spruce_log: 44 } } })).toBe(false);
    expect(holds("carrying 3 oak_log or 4 birch_log", { self: { inventory: { birch_log: 4 } } })).toBe(true);
  });

  it("within a distance of a kind of thing in view", () => {
    expect(holds("within 3 of chest", { nearby: { blocks: [chest] } })).toBe(true);
    expect(holds("within 2 blocks of a chest", { nearby: { blocks: [chest] } })).toBe(false);
    expect(holds("within 3 of chest")).toBe(false);
    expect(holds("within 8 of hostile", { nearby: { mobs: [zombie] } })).toBe(true);
  });

  it("within a distance of a spot, of base, or of a place known by name", () => {
    const at = (x: number) => ({ self: { position: { x, y: 64, z: 0 }, distanceToBase: Math.abs(x) } });
    expect(holds("within 2 of pos:5,64,0", at(4))).toBe(true);
    expect(holds("within 2 of pos:5,64,0", at(0))).toBe(false);
    expect(holds("within 4 of base", at(4))).toBe(true);
    expect(holds("within 4 of base", at(5))).toBe(false);
    expect(holds("within 2 of the base chest", at(9))).toBe(true);
    expect(holds("within 2 of base chest", at(0))).toBe(false);
  });

  it("a place is read as a skill reads its target: a label with its spot, as the planner is shown its known places", () => {
    const at = (x: number) => ({ self: { position: { x, y: 64, z: 0 } } });
    expect(holds("within 2 of bed at 5,64,0", at(4))).toBe(true);
    expect(holds("within 2 of bed at 5,64,0", at(0))).toBe(false);
    expect(holds("within 2 of the base chest at pos:5,64,0", at(6))).toBe(true);
    expect(holds("within 3 of nearest:chest", { nearby: { blocks: [chest] } })).toBe(true);
    expect(holds("within 2 of nearest:chest", { nearby: { blocks: [chest] } })).toBe(false);
    expect(holds("within 8 of entity:7", { nearby: { mobs: [zombie] } })).toBe(true);
    expect(holds("within 5 of entity:7", { nearby: { mobs: [zombie] } })).toBe(false);
    expect(holds("within 3 of player:Beta", { nearby: { players: [{ id: "player:Beta", type: "campmate", dist: 2 }] } })).toBe(true);
    expect(holds("within 3 of player:Beta")).toBe(false);
    expect(holds("sees chest at 3,64,0", { nearby: { blocks: [chest] } })).toBe(true);
    expect(holds("sees chest at 4,64,0", { nearby: { blocks: [chest] } })).toBe(false);
  });

  it("a need below a level, by its name or by what it is about", () => {
    expect(holds("need food_bar below 0.3", { self: { food: 18 } })).toBe(true);
    expect(holds("need food_bar below 0.3", { self: { food: 10 } })).toBe(false);
    expect(holds("need hunger below 0.3", { self: { food: 18 } })).toBe(true);
    // Every need about safety must be below the level: hurt, the bot is not safe.
    expect(holds("need safety below 0.5", { self: { health: 20 } })).toBe(true);
    expect(holds("need safety below 0.5", { self: { health: 8 } })).toBe(false);
    expect(holds("need nothing_like_it below 0.5")).toBe(false);
  });

  it("the time of day", () => {
    expect(holds("time is night", { time: { isNight: true, lightLevel: 4 } })).toBe(true);
    expect(holds("time is day", { time: { isNight: true, lightLevel: 4 } })).toBe(false);
    expect(holds("time is day")).toBe(true);
  });

  it("something in view, and not", () => {
    expect(holds("sees zombie", { nearby: { mobs: [zombie] } })).toBe(true);
    expect(holds("sees a zombie")).toBe(false);
    expect(holds("not sees zombie")).toBe(true);
    expect(holds("not carrying 1 bread", { self: { inventory: { bread: 4 } } })).toBe(false);
  });

  it("says what each is about: where the bot is and what it carries are its own; what is in view is the world's", () => {
    const about = (text: string) => conditions.parse(text)!.about;
    expect(about("within 2 of base chest")).toBe("self");
    expect(about("carrying 3 bread")).toBe("self");
    expect(about("not carrying 3 bread and within 2 of base")).toBe("self");
    expect(about("sees chest")).toBe("world");
    expect(about("time is night")).toBe("world");
    expect(about("carrying 1 bread and sees chest")).toBe("world");
  });

  it("a place known by name is seen when what stands there is in view", () => {
    const there = { id: "pos:10,64,0", type: "chest", dist: 7 };
    expect(holds("sees base chest", { nearby: { blocks: [there] } })).toBe(true);
    expect(holds("sees the base chest", { nearby: { blocks: [chest] } })).toBe(false);
    expect(holds("sees base chest")).toBe(false);
  });

  it("people by who they are: a campmate in view is not a stranger in view", () => {
    const campmate = { nearby: { players: [{ id: "entity:9", type: "campmate", name: "Alpha", dist: 4 }] } };
    expect(holds("sees campmate", campmate)).toBe(true);
    expect(holds("sees stranger", campmate)).toBe(false);
    expect(holds("not sees stranger", campmate)).toBe(true);
    // Anyone at all.
    expect(holds("sees person", campmate)).toBe(true);
    expect(holds("sees player", campmate)).toBe(true);
    expect(holds("sees person")).toBe(false);
    expect(holds("within 5 of campmate", campmate)).toBe(true);
  });

  it("anything else is not understood, and nothing holds before the first state", () => {
    for (const text of ["when the chest is full", "carrying some bread", "within reach of chest", "need hunger under 0.3", "time is noon"]) expect(conditions.parse(text)).toBeNull();
    expect(conditions.parse("time is day")!.holds(createWorkspace().viewFor("motor"))).toBe(false);
    expect(conditions.parse("not time is day")!.holds(createWorkspace().viewFor("motor"))).toBe(true);
  });

  it("is shown to the planner with every form and the needs' names", () => {
    const note = conditionsNote(conditions, ["food_bar", "hunger"]);
    for (const form of conditions.forms) expect(note).toContain(form);
    expect(note).toContain("Needs: food_bar, hunger.");
  });

  it("supports Survival item and block family aliases across wood, tools, beds, trees, ores, and furnaces", () => {
    expect(holds("carrying 4 log", { self: { inventory: { oak_log: 2, birch_log: 2 } } })).toBe(true);
    expect(holds("carrying 4 log", { self: { inventory: { oak_log: 3 } } })).toBe(false);
    expect(holds("carrying 1 pickaxe", { self: { inventory: { wooden_pickaxe: 1 } } })).toBe(true);
    expect(holds("carrying 1 bed", { self: { inventory: { red_bed: 1 } } })).toBe(true);
    expect(holds("carrying 2 cooked_food", { self: { inventory: { cooked_beef: 1, bread: 1 } } })).toBe(true);
    expect(holds("sees tree", { nearby: { blocks: [{ id: "pos:2,64,0", type: "spruce_log", dist: 2 }] } })).toBe(true);
    expect(holds("sees ore", { nearby: { blocks: [{ id: "pos:4,62,0", type: "deepslate_iron_ore", dist: 4 }] } })).toBe(true);
    expect(holds("within 3 of furnace", { nearby: { blocks: [{ id: "pos:2,64,0", type: "smoker", dist: 2 }] } })).toBe(true);
  });

  it("supports need above, bare carrying item ids, and compound and/or expressions", () => {
    expect(holds("need safety above 0.5", { self: { health: 6 } })).toBe(true);
    expect(holds("need safety above 0.5", { self: { health: 20 } })).toBe(false);
    expect(holds("not carrying birch_log", { self: { inventory: { birch_log: 2 } } })).toBe(false);
    expect(holds("not carrying birch_log", { self: { inventory: {} } })).toBe(true);
    expect(
      holds("carrying 1 wooden_axe and carrying 1 wooden_pickaxe", {
        self: { inventory: { wooden_axe: 1, wooden_pickaxe: 1 } },
      }),
    ).toBe(true);
    expect(
      holds("carrying 1 wooden_axe and carrying 1 wooden_pickaxe", {
        self: { inventory: { wooden_axe: 1 } },
      }),
    ).toBe(false);
    expect(
      holds("sees chest or within 2 of pos:0,64,0", {
        self: { position: { x: 0, y: 64, z: 1 } },
      }),
    ).toBe(true);
  });
});

it("uses the same resource family for seeing and carrying, without guessing species or drops", () => {
  const over = { self: { inventory: { oak_log: 3, birch_log: 5, oak_planks: 12 } },
    nearby: { blocks: [{ id: "pos:1,63,0", type: "birch_log", dist: 1 }] } };
  expect(holds("sees tree_log", over)).toBe(true);
  expect(holds("sees oak_log", over)).toBe(false);
  expect(holds("carrying 8 tree_log", over)).toBe(true);
  expect(holds("carrying 9 tree_log", over)).toBe(false);
  expect(holds("carrying 4 oak_log", over)).toBe(false);
  expect(holds("carrying 1 iron_log", over)).toBe(false);
});
