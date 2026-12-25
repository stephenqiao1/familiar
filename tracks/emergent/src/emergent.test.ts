import { socialNeeds } from "@familiar/minecraft-brain";
import { createBondStore } from "@familiar/neuromodulators";
import { describe, expect, it } from "vitest";
import { fakeState } from "../../../packages/minecraft-brain/src/state.test-helper.ts";
import {
  BANNED_AUTHORED_CULTURAL_SKILLS,
  createEmergentLoopOverrides,
  emergentBrainArgs,
  emergentDecisionMenu,
  emergentSkills,
} from "./index.js";

function makeMoonState(moonPhase: number) {
  return fakeState({ time: { isNight: false, lightLevel: 15, moonPhase, dayCount: moonPhase } }, 1_000);
}

describe("@familiar/track-emergent frozen-hardware invariants", () => {
  it("excludes all hand-authored cultural macro-skills while exposing raw doorway primitives on the decision menu", () => {
    const names = new Set(emergentSkills().map((s) => s.name));
    for (const banned of BANNED_AUTHORED_CULTURAL_SKILLS) {
      expect(names.has(banned)).toBe(false);
    }

    const menuNames = new Set(emergentDecisionMenu().map((s) => s.name));
    for (const primitive of ["break_block", "place_block", "use_on", "drop_item", "equip", "open", "move_item", "craft", "speak"]) {
      expect(menuNames.has(primitive)).toBe(true);
    }
  });

  it("enforces primitives=true and zero hardcoded lunar gathering conventions (Full Moon === New Moon)", () => {
    const overrides = createEmergentLoopOverrides();
    expect(overrides.stagedLunarFusion).toBe(false);
    expect(overrides.emergent).toBe(true);
    expect(overrides.knowsWays).toBeFalsy();
    expect(emergentBrainArgs({ engine: "jev", planner: "claude" }).primitives).toBe(true);

    const bonds = createBondStore();
    const needs = socialNeeds(1, bonds, () => 0.5, "Origin", { stagedLunarFusion: false });
    const affiliation = needs.find((n) => n.name === "affiliation")!;
    const ctx = { clock: null, signal: () => undefined, target: () => undefined };

    const fullMoon = affiliation.level(makeMoonState(0), ctx as never);
    const newMoon = affiliation.level(makeMoonState(4), ctx as never);
    expect(fullMoon).toBe(newMoon);
  });
});
