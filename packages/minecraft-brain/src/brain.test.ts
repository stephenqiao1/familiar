import { describe, expect, it } from "vitest";
import type { Skill, State } from "@familiar/contracts";
import { createWorkspace } from "@familiar/core";
import { SCHEMA_VERSION } from "@familiar/minecraft";
import type { MinecraftStateData } from "@familiar/minecraft";
import { fakeData } from "./state.test-helper.js";
import { createChestMemory } from "@familiar/minecraft";
import { needWordsFor } from "./needs.js";
import { describeSituation } from "./situation.js";
import type { ReflexRule } from "@familiar/region-reflex";
import { drowning, inLavaOrFire, lastStand, playerReflexes } from "./reflexes.js";
import { withGoal } from "./instinct.js";

/** A bot 12 blocks from base carrying a sword and bread. */
function data(over: { self?: Partial<MinecraftStateData["self"]>; mobs?: MinecraftStateData["nearby"]["mobs"] } = {}): MinecraftStateData {
  const self = { heldItem: "stone_sword", bestWeapon: "stone_sword", inventoryFullPct: 10, foodItems: 2, inventory: { stone_sword: 1, bread: 2 }, distanceToBase: 12 };
  return fakeData({ self: { ...self, ...over.self }, nearby: { mobs: over.mobs ?? [] } });
}

function workspace(d: MinecraftStateData) {
  const store = createWorkspace();
  const state: State = { schemaVersion: SCHEMA_VERSION, tick: 0, timestamp: 0, data: { ...d } };
  store.update(state, null);
  return store;
}

const zombie = { id: "entity:7", type: "zombie", dist: 6, hostile: true, reachable: true };
const check = (rule: ReflexRule, d: MinecraftStateData) => rule.check(workspace(d).viewFor("reflex"));

describe("hard reflexes", () => {
  it("in lava, or on fire: escapes the hazard", () => {
    expect(check(inLavaOrFire, data({ self: { inLava: true } }))).toMatchObject({ action: { skill: "escape_hazard" }, reason: "in lava" });
    expect(check(inLavaOrFire, data({ self: { onFire: true } }))).toMatchObject({ action: { skill: "escape_hazard" }, reason: "on fire" });
    expect(check(inLavaOrFire, data())).toBeNull();
  });

  it("low on air under water: surfaces", () => {
    expect(check(drowning, data({ self: { inWater: true, air: 6 } }))).toMatchObject({ action: { skill: "surface" } });
    expect(check(drowning, data({ self: { inWater: true, air: 7 } }))).toBeNull();
    // Getting its breath back on land is not drowning.
    expect(check(drowning, data({ self: { inWater: false, air: 3 } }))).toBeNull();
  });

  it("nearly dead with a hostile within 4 blocks: breaks away unless sealed behind a wall", () => {
    const close = { ...zombie, dist: 4 };
    expect(check(lastStand, data({ self: { health: 6 }, mobs: [close] }))).toMatchObject({ action: { skill: "flee", target: "entity:7" } });
    expect(check(lastStand, data({ self: { health: 7 }, mobs: [close] }))).toBeNull();
    expect(check(lastStand, data({ self: { health: 6 }, mobs: [{ ...zombie, dist: 5 }] }))).toBeNull();
    // Unseen and unreachable behind a solid wall (at dist 3 or dist 8) never triggers lastStand.
    expect(check(lastStand, data({ self: { health: 6 }, mobs: [{ ...zombie, dist: 3, seen: false, reachable: false }] }))).toBeNull();
    expect(check(lastStand, data({ self: { health: 6 }, mobs: [{ ...zombie, dist: 8, seen: false, reachable: false }] }))).toBeNull();
    // Seen or reachable within 4 blocks still triggers lastStand.
    expect(check(lastStand, data({ self: { health: 6 }, mobs: [{ ...zombie, dist: 3, seen: true, reachable: false }] }))).toMatchObject({ action: { skill: "flee", target: "entity:7" } });
    expect(check(lastStand, data({ self: { health: 6 }, mobs: [{ ...zombie, dist: 2, seen: false, reachable: true }] }))).toMatchObject({ action: { skill: "flee", target: "entity:7" } });
  });

  it("are the only hard rules, and every other rule is soft", () => {
    expect(playerReflexes.filter((r) => r.kind === "hard").map((r) => r.name)).toEqual(["in_lava_or_fire", "drowning", "last_stand", "cornered_fight", "pain_withdrawal", "buried", "about_to_touch", "falling_right"]);
    expect(playerReflexes.filter((r) => r.kind === "soft").map((r) => r.name)).toEqual(["defence_fight", "defence_flee", "defence_freeze", "recuperate", "hold_ground", "edge_guard"]);
  });
});

describe("withGoal", () => {
  it("adds the goal and steps to the context", () => {
    const store = workspace(data());
    expect(withGoal("ctx", store.viewFor("i"))).toBe("ctx");
    store.viewFor("prefrontal").setGoal({ text: "build a shelter", steps: ["gather wood", "build walls"], reason: "" });
    expect(withGoal("ctx", store.viewFor("i"))).toBe("ctx\nCurrent goal: build a shelter Steps: gather wood; build walls.");
  });

  it("takes the goal it is handed (the feedback of the area above) in place of the workspace's", () => {
    const store = workspace(data());
    store.viewFor("prefrontal").setGoal({ text: "build", steps: [], reason: "" });
    const ws = store.viewFor("i");
    expect(withGoal("ctx", ws, { ...ws.goal!, text: "hide" })).toBe("ctx\nCurrent goal: hide");
    expect(withGoal("ctx", ws, null)).toBe("ctx");
  });

  it("marks the planner's goal less important as its weight falls, and drops it while the planner is offline", () => {
    const store = workspace(data());
    store.viewFor("prefrontal").setGoal({ text: "build", steps: [], reason: "" });
    const alarm = store.viewFor("noradrenaline");
    alarm.setSignal("planner_weight", 0.5);
    expect(withGoal("ctx", store.viewFor("i"))).toBe("ctx\nCurrent goal (less important right now than staying safe): build");
    alarm.setSignal("planner_offline", 1);
    expect(withGoal("ctx", store.viewFor("i"))).toBe("ctx");
    // A retreat goal set by the alarm system itself always counts.
    alarm.setGoal({ text: "retreat", steps: [], reason: "" });
    expect(withGoal("ctx", store.viewFor("i"))).toBe("ctx\nCurrent goal: retreat");
  });
});

describe("describeSituation", () => {
  it("describes the bot, its surroundings, recent events and abilities (keeping the old report at 0)", () => {
    const store = workspace(data({ mobs: [zombie] }));
    store.addEvent({ skill: "eat", type: "failed", reason: "no food", timestamp: 0 });
    const skill = { name: "flee", description: "Run away." } as Skill<unknown>;
    const text = describeSituation(store.viewFor("prefrontal"), [skill]);
    expect(text).toContain("Health 20/20, food 20/20 (2 food items).");
    expect(text).toContain("Mobs nearby: hostile zombie at 6.");
    expect(text).toContain("Recent: eat failed (no food).");
    expect(text).toContain("- flee: Run away.");
    expect(text).toContain("Carrying: 1 stone_sword, 2 bread.");
  });

  it("at full = 1 includes target ids, blocks, players and sounds without truncating at five, while 0 keeps the plain report", () => {
    const blocks = Array.from({ length: 6 }, (_, i) => ({ id: `pos:${i},63,0`, type: "chest", dist: i + 2 }));
    const mobs = Array.from({ length: 6 }, (_, i) => ({ id: `entity:${i}`, type: "zombie", dist: i + 3, hostile: true, reachable: true }));
    const d = fakeData({
      nearby: {
        mobs,
        blocks,
        players: [{ id: "entity:42", type: "player", dist: 9 }],
        heard: [{ type: "explosion", bearing: { side: "left", angle: 70 }, dist: 14, position: { x: 0, y: 63, z: 14 }, loudness: 0.8 }],
      },
    });
    const plain = describeSituation(workspace(d).viewFor("prefrontal"), [], undefined, [], "prefrontal", 0);
    expect(plain).toContain("Mobs nearby: hostile zombie at 3");
    expect(plain).not.toContain("entity:0");
    expect(plain).not.toContain("at 8");
    expect(plain).not.toContain("Blocks nearby:");
    // Who is about is said at every level of detail (without ids in the plain report).
    expect(plain).toContain("People nearby: player at 9.");
    expect(plain).not.toContain("Heard nearby:");

    const fuller = describeSituation(workspace(d).viewFor("prefrontal"), [], undefined, [], "prefrontal", 1);
    expect(fuller).toContain("Mobs nearby: hostile zombie (entity:0) at 3");
    expect(fuller).toContain("hostile zombie (entity:5) at 8.");
    expect(fuller).toContain("Blocks nearby: chest (pos:0,63,0) at 2");
    expect(fuller).toContain("chest (pos:5,63,0) at 7.");
    expect(fuller).toContain("People nearby: player (entity:42) at 9.");
    expect(fuller).toContain("Heard nearby: explosion (left, at 14).");
  });

  it("describes what the remembered chests held, base chest first", () => {
    const chests = createChestMemory();
    chests.remember("pos:9,9,9", { torch: 16 }, 20);
    chests.remember("pos:1,2,3", { bread: 8 }, 10);
    const text = describeSituation(workspace(data()).viewFor("prefrontal"), [], { chests, baseChest: "pos:1,2,3" });
    expect(text).toContain("Storage (each chest stands where it is listed; as last seen):\n- base chest pos:1,2,3 (opened 0 s ago): 8 bread\n- chest pos:9,9,9 (opened 0 s ago): 16 torch");
    const noBase = describeSituation(workspace(data()).viewFor("prefrontal"), [], { chests, baseChest: null });
    expect(noBase).toContain("- chest pos:9,9,9 (opened 0 s ago): 16 torch\n- chest pos:1,2,3 (opened 0 s ago): 8 bread");
    expect(noBase).not.toContain("Inedible bad foods");
    expect(describeSituation(workspace(data()).viewFor("prefrontal"), [], { chests: createChestMemory(), baseChest: "pos:1,2,3" })).toContain("Storage: no chest opened yet");

    chests.remember("pos:1,2,3", { rotten_flesh: 12 }, 30);
    const withBad = describeSituation(workspace(data()).viewFor("prefrontal"), [], { chests, baseChest: "pos:1,2,3" });
    expect(withBad).toContain("Inedible bad foods (rotten_flesh):");
  });

  it("reports tools available in remembered storage and grounds food_stock separately from stomach fullness", () => {
    const chests = createChestMemory();
    chests.remember("pos:1,2,3", { wooden_pickaxe: 2, wooden_axe: 1, wooden_shovel: 1 }, 10);
    const d = data({ self: { inventory: { stone_sword: 1 }, foodItems: 0, food: 20, health: 20 } });
    const ws = workspace(d);
    const view = ws.viewFor("prefrontal");
    const text = describeSituation(view, [], { chests, baseChest: "pos:1,2,3" });
    expect(text).toContain("Tools carried: stone_sword (in storage: wooden_pickaxe, wooden_axe, wooden_shovel — use take_items to equip).");

    const words = needWordsFor(view.state);
    expect(words("food_bar")).toBe("stomach food bar");
    expect(words("food_stock")).toContain("spare food stockpile (0 of 8 food items stored for later, separate from stomach fullness)");
  });

  it("says who each person is, from the kind the state gives them, and what that sort of person is once", () => {
    const d = data();
    d.nearby.players = [
      { id: "entity:12", type: "campmate", name: "Alpha", dist: 4 },
      { id: "entity:13", type: "campmate", name: "Beta", dist: 6 },
      { id: "entity:14", type: "stranger", name: "Zed", dist: 9 },
    ];
    const text = describeSituation(workspace(d).viewFor("prefrontal"), [], undefined, [], undefined, 0);
    expect(text).toContain("People nearby: campmate Alpha at 4 (a campmate lives at this camp and shares its chest and beds; no threat, carry on with your work around them), campmate Beta at 6, stranger Zed at 9 (a stranger is not yet known to you; neither friend nor threat so far).");
    expect(text).not.toMatch(/\bplayer (Alpha|Beta|Zed)\b/);
  });
});
