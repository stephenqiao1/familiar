import { describe, expect, it } from "vitest";
import { checkPlan, POOR } from "./check.js";
import type { Learned, WorthSources } from "./worth.js";

const sources = (over: Partial<WorthSources> = {}): WorthSources => ({ value: () => null, time: () => null, feared: () => [], ...over });
const record = (runs: number, successes: number, more: Partial<Learned> = {}): Learned => ({ runs, successes, expected: 0, ...more });

describe("the check of a plan", () => {
  it("flags a full step with a poor record, and says why", () => {
    const value: WorthSources["value"] = (skill, target) => (target === "chest_3" ? record(8, 6, { inARow: 4 }) : skill === "eat" ? record(10, 9) : null);
    const check = checkPlan([{ text: "eat", skill: "eat" }, { text: "loot", skill: "take_items", target: "chest_3" }], sources({ value, time: (skill) => (skill === "eat" ? 3 : null) }))!;
    expect(check.steps).toEqual([
      { step: 0, skill: "eat", seconds: 3, chance: 10 / 12, harm: null },
      { step: 1, skill: "take_items", target: "chest_3", seconds: null, chance: 1 / 5, harm: null, poor: "not finished the last 4 times" },
    ]);
    expect(check.poor).toBe("step 2, take_items at chest_3: not finished the last 4 times");
    expect(check.overall).toBe("2 of 2 steps checked: works about 17% of the time by its record, about 3s for the 1 with a known time; poor: step 2.");
  });

  it("names the skill's own record when that is the poor one", () => {
    const check = checkPlan([{ text: "dig", skill: "dig", target: "nearest:stone" }], sources({ value: () => record(10, 1) }))!;
    expect(check.steps[0]!.poor).toBe("dig worked 1 of 10 times");
  });

  it("flags a step aimed at something feared", () => {
    const check = checkPlan([{ text: "go", skill: "go_to", target: "nearest:zombie" }], sources({ harm: () => POOR.harm }))!;
    expect(check.steps[0]).toMatchObject({ chance: null, harm: POOR.harm, poor: "it is aimed at something you have learned to fear" });
  });

  it("does not judge a step that is only words", () => {
    const check = checkPlan([{ text: "look around" }, { text: "eat", skill: "eat" }], sources({ value: () => record(4, 4) }))!;
    expect(check.steps.map((s) => s.step)).toEqual([1]);
    expect(checkPlan([{ text: "look around" }, { text: "wait" }], sources({ value: () => record(10, 0) }))).toBeNull();
  });

  it("has no opinion of a step nothing is known about", () => {
    const check = checkPlan([{ text: "eat", skill: "eat" }], sources())!;
    expect(check.steps[0]).toEqual({ step: 0, skill: "eat", seconds: null, chance: null, harm: null });
    expect(check.poor).toBeUndefined();
    expect(check.overall).toBe("1 of 1 steps checked: nothing is known of its steps yet.");
  });

  it("goes by the limits it is given", () => {
    const value = () => record(10, 3);
    expect(checkPlan([{ text: "dig", skill: "dig" }], sources({ value }))!.poor).toBeUndefined();
    expect(checkPlan([{ text: "dig", skill: "dig" }], sources({ value }), { chance: 0.5, harm: 1 })!.poor).toBeDefined();
  });
});
