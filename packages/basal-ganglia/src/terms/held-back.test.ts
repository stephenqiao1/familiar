import { describe, expect, it } from "vitest";
import type { Candidate, Workspace } from "@familiar/contracts";
import { heldBack } from "./held-back.js";

const ws = {} as Workspace;
const candidate = (region: string, skill: string, layer = 1, target?: string): Candidate => ({ region, layer, action: { skill, ...(target ? { target } : {}) }, urgency: 0.5, reason: "" });
const DECIDERS = ["instinct", "striatum", "motor"];
/** The goal holds back attack at 0.8, and nothing else. */
const term = (strength = 1, pressing = 0) => heldBack({ strength, chosen: (c) => DECIDERS.includes(c.region), holdOf: (skill) => (skill === "attack" ? 0.8 : 0), pressing: () => pressing });

describe("held-back", () => {
  it("scales a decider's choice the goal holds back by 1 less the setting times the hold-back's strength", () => {
    for (const region of DECIDERS) expect(term().amount(candidate(region, "attack"), ws, [])).toBeCloseTo(0.2);
    expect(term(0.5).amount(candidate("instinct", "attack"), ws, [])).toBeCloseTo(0.6);
    expect(heldBack({ strength: 1, chosen: () => true, holdOf: () => 1, pressing: () => 0 }).amount(candidate("instinct", "attack"), ws, [])).toBe(0);
  });

  it("leaves alone a choice that is not held back, a reflex, the body's upkeep, and a candidate with no skill", () => {
    expect(term().amount(candidate("instinct", "eat"), ws, [])).toBe(1);
    expect(term().amount(candidate("reflex", "attack", 0), ws, [])).toBe(1);
    expect(term().amount(candidate("medulla", "attack", 0), ws, [])).toBe(1);
    expect(term().amount({ region: "instinct", layer: 1, action: { control: "stop" }, urgency: 0.5, reason: "" } as unknown as Candidate, ws, [])).toBe(1);
  });

  it("eases as a vital need presses, and is off when it presses in full", () => {
    expect(term(1, 0.5).amount(candidate("instinct", "attack"), ws, [])).toBeCloseTo(0.6);
    expect(term(1, 1).amount(candidate("instinct", "attack"), ws, [])).toBe(1);
  });

  it("at a setting of 0 it does nothing", () => {
    expect(term(0).amount(candidate("instinct", "attack"), ws, [])).toBe(1);
  });
});
