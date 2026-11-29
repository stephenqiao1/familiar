import { DEFAULT_SELECTION } from "@familiar/basal-ganglia";
import type { Candidate, GoalOffer, Skill, State } from "@familiar/contracts";
import { createWorkspace } from "@familiar/core";
import { SCHEMA_VERSION } from "@familiar/minecraft";
import { DEFAULT_CORTEX, NO_CORTEX, type CortexSettings } from "@familiar/neocortex";
import { createScorebook, DEFAULT_PATIENCE, DEFAULT_PERSONALITY } from "@familiar/neuromodulators";
import { DESPERATE_SIGNAL } from "@familiar/region-hypothalamus";
import { describe, expect, it } from "vitest";
import { createArbiter } from "./brain.js";

// The veto as the bot wires it: a hold-back that names an ability holds back the deciders' choice of it.

const skill = (name: string, parts: Skill<null>["parts"] = ["legs", "hands"]): Skill<null> => ({ name, description: name, canRun: () => true, run: async () => ({ status: "done" }), parts });
const skills = [skill("idle", []), skill("go_to"), skill("attack"), skill("eat", ["hands"]), skill("flee")];
const cand = (name: string, urgency: number, region = "instinct", layer = region === "instinct" || region === "motor" ? 1 : 0, target?: string): Candidate => ({ region, layer, urgency, action: { skill: name, ...(target ? { target } : {}) }, reason: name });
const VETO: CortexSettings = { ...DEFAULT_CORTEX, veto: 1 };
/** A zombie and a cow in view, so a choice's target has a kind. */
const data = {
  time: { isNight: false, lightLevel: 15 },
  self: {
    position: { x: 0, y: 63, z: 0 }, dimension: "overworld", health: 20, food: 20, heldItem: null, bestWeapon: null, inventoryFullPct: 0, foodItems: 0, badFoodItems: 0, saturation: 5, effects: [], freezing: 0,
    sinceSleepMinutes: 0, healing: false, inventory: {}, distanceToBase: 40, biome: "plains", skyLight: 15, enclosed: false, asleep: false, deaths: 0, air: 20, onFire: false, inLava: false, inWater: false, falling: false,
    lastHurt: null, touching: { feet: "air", head: "air", below: "stone", sides: ["air", "air", "air", "air"] }, inBlock: false, pushed: null, motion: null, support: { on: "stone", kind: "solid", edges: 0 },
    velocity: { x: 0, y: 0, z: 0, onGround: true }, landing: null, displaced: false, balance: 1, gaze: { id: null, yaw: 0 }, locomotion: { moving: false, pattern: null, gait: "walk", stuck: false },
  },
  nearby: { hazards: [], mobs: [{ id: "entity:1", type: "zombie", dist: 5, hostile: true }, { id: "entity:2", type: "cow", dist: 5, hostile: false }], blocks: [], players: [], sudden: [], heard: [] },
  memory: null,
  current: null,
};

function choose(candidates: Candidate[], holdBack: GoalOffer["holdBack"], cortex: CortexSettings = VETO, desperate = 0) {
  const store = createWorkspace();
  store.update({ schemaVersion: SCHEMA_VERSION, tick: 0, timestamp: 1000, data } as unknown as State, null);
  if (holdBack) store.viewFor("prefrontal").setGoal({ text: "g", steps: [], reason: "", holdBack });
  if (desperate > 0) store.viewFor("hypothalamus").setSignal(DESPERATE_SIGNAL, desperate);
  const arbiter = createArbiter({ scorebook: createScorebook(), personality: DEFAULT_PERSONALITY, patience: DEFAULT_PATIENCE, skills, selection: { ...DEFAULT_SELECTION, wait: 0 }, cortex, now: () => 1000 });
  const out = arbiter.choose!(candidates, store.viewFor("arbiter"));
  return { won: out.winner && "skill" in out.winner.action ? out.winner.action.skill : null, reason: out.winner?.reason ?? "" };
}

describe("the veto", () => {
  const vote = [cand("attack", 0.7), cand("go_to", 0.5)];

  it("a choice the goal holds back loses to one it would have beaten, and the reason says the term decided it", () => {
    expect(choose(vote, undefined).won).toBe("attack");
    expect(choose(vote, [{ name: "attack", strength: 1 }])).toMatchObject({ won: "go_to", reason: "go_to; decided by held-back" });
    // A habit's choice and a step of the goal are held back too.
    expect(choose([cand("attack", 0.7, "striatum"), cand("go_to", 0.5)], [{ name: "attack", strength: 1 }]).won).toBe("go_to");
    expect(choose([cand("attack", 0.7, "motor"), cand("go_to", 0.5)], [{ name: "attack", strength: 1 }]).won).toBe("go_to");
  });

  it("scales by the hold-back's strength times the setting: a weak one may not change who wins", () => {
    // 0.7 x (1 - 0.2) = 0.56 still beats 0.5; at 0.5, 0.35 does not.
    expect(choose(vote, [{ name: "attack", strength: 0.2 }]).won).toBe("attack");
    expect(choose(vote, [{ name: "attack", strength: 0.5 }]).won).toBe("go_to");
    expect(choose(vote, [{ name: "attack", strength: 1 }], { ...VETO, veto: 0.2 }).won).toBe("attack");
  });

  it("never holds back a reflex or the body's upkeep", () => {
    expect(choose([cand("attack", 0.7, "reflex"), cand("go_to", 0.5)], [{ name: "attack", strength: 1 }]).won).toBe("attack");
    expect(choose([cand("eat", 0.7, "medulla"), cand("go_to", 0.5)], [{ name: "eat", strength: 1 }]).won).toBe("eat");
  });

  it("gives way while a vital need presses: the choice wins again", () => {
    const hungry = [cand("eat", 0.7), cand("go_to", 0.5)];
    expect(choose(hungry, [{ name: "eat", strength: 1 }]).won).toBe("go_to");
    expect(choose(hungry, [{ name: "eat", strength: 1 }], VETO, 1).won).toBe("eat");
  });

  it("with a kind of thing, holds the ability back only against that kind", () => {
    const held = [{ name: "attack", of: "zombie", strength: 1 }];
    expect(choose([cand("attack", 0.7, "instinct", 1, "entity:1"), cand("go_to", 0.5)], held).won).toBe("go_to");
    expect(choose([cand("attack", 0.7, "instinct", 1, "entity:2"), cand("go_to", 0.5)], held).won).toBe("attack");
    expect(choose([cand("attack", 0.7, "instinct", 1, "nearest:zombie"), cand("go_to", 0.5)], held).won).toBe("go_to");
  });

  it("at most two of a goal's hold-backs on choices count, and a hold-back that names no ability is not one", () => {
    const three = [{ name: "defence_flee", strength: 1 }, { name: "go_to", strength: 1 }, { name: "flee", strength: 1 }, { name: "attack", strength: 1 }];
    expect(choose(vote, three).won).toBe("attack");
    expect(choose([cand("flee", 0.7), cand("idle", 0.5)], three).won).toBe("idle");
  });

  it("ends when its own end comes, and with the goal", () => {
    const store = [{ name: "attack", strength: 1, until: 30, since: 1000 - 31_000 }];
    expect(choose(vote, store).won).toBe("attack");
    expect(choose(vote, [{ name: "attack", strength: 1, until: 30, since: 1000 - 5000 }]).won).toBe("go_to");
  });

  it("at a setting of 0 (and with every part off) a hold-back does nothing to a choice, as before", () => {
    expect(choose(vote, [{ name: "attack", strength: 1 }], DEFAULT_CORTEX)).toMatchObject({ won: "attack", reason: "attack" });
    expect(choose(vote, [{ name: "attack", strength: 1 }], NO_CORTEX).won).toBe("attack");
    expect(choose(vote, [{ name: "attack", strength: 1 }], DEFAULT_CORTEX).reason).toBe(choose(vote, undefined, DEFAULT_CORTEX).reason);
  });
});
