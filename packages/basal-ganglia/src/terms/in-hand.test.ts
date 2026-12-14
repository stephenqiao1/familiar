import type { Candidate, Workspace } from "@familiar/contracts";
import { describe, expect, it } from "vitest";
import { inHand } from "./body-first.js";

const c = (region: string, skill: string, urgency: number, target?: string): Candidate => ({ region, layer: region === "reflex" ? 0 : 1, urgency, reason: "", action: { skill, ...(target ? { target } : {}) } });
const ws = {} as Workspace;

describe("what the area above has in hand holds back the area below", () => {
  const term = inHand({ strength: 1, above: (x) => x.region === "motor", below: (x) => x.region === "instinct" });
  const held = c("motor", "look_for", 0.6);
  it("a different action from the area below is scaled by how much the action in hand is worth", () => {
    const home = c("instinct", "return_to_base", 0.78);
    expect(term.amount(home, ws, [held, home])).toBeCloseTo(0.7);
    // Enough that the passing choice no longer wins.
    expect(0.78 * term.amount(home, ws, [held, home])).toBeLessThan(held.urgency);
  });
  it("the same action, the action in hand itself, and anyone else are left alone", () => {
    const same = c("instinct", "look_for", 0.78);
    const reflex = c("reflex", "flee", 0.9);
    expect(term.amount(same, ws, [held, same])).toBe(1);
    expect(term.amount(held, ws, [held, same])).toBe(1);
    expect(term.amount(reflex, ws, [held, reflex])).toBe(1);
  });
  it("with nothing in hand, or switched off, nothing is held back", () => {
    const home = c("instinct", "return_to_base", 0.78);
    expect(term.amount(home, ws, [home])).toBe(1);
    expect(inHand({ strength: 0, above: () => true, below: () => true }).amount(home, ws, [held, home])).toBe(1);
  });
});
