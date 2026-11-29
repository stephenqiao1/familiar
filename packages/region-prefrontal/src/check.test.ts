import { describe, expect, it } from "vitest";
import { checkPlan, complaintOf, limitsAt, POOR } from "./check.js";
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

  it("goes by how such steps have ended, whatever the skill's own record says", () => {
    // The skill's runs mostly end "done" (short hops), but as a step it has finished 1 time in 6.
    const value: WorthSources["value"] = () => record(216, 176, { asStep: { steps: 6, finished: 1, seconds: 40 } });
    const check = checkPlan([{ text: "walk", skill: "go_to", target: "pos:1,2,3" }], sources({ value, time: () => 2.9 }))!;
    expect(check.steps[0]).toMatchObject({ chance: 2 / 8, seconds: 40, poor: "such a step finished 1 of 6 times" });
    // A step record alone is enough to have an opinion.
    expect(checkPlan([{ text: "walk", skill: "go_to" }], sources({ value: () => record(0, 0, { asStep: { steps: 3, finished: 3 } }) }))!.steps[0]).toMatchObject({ chance: 4 / 5 });
  });

  it("flags the first step when its give-up-when is true already, at any limits; a later step's is not judged", () => {
    const steps = [
      { text: "a", skill: "go_to", giveUpWhen: "need safety below 0.5" },
      { text: "b", skill: "eat", giveUpWhen: "need safety below 0.5" },
    ];
    const holds = (condition: string) => (condition === "need safety below 0.5" ? true : null);
    const check = checkPlan(steps, sources({ holds }), limitsAt(0.01))!;
    expect(check.poor).toBe('step 1, go_to: its "give up when" is true already (need safety below 0.5), so it would be given up the moment it began');
    expect(check.steps[1]).not.toHaveProperty("poor");
    expect(checkPlan(steps, sources({ holds: () => false }))!.poor).toBeUndefined();
    expect(checkPlan(steps, sources({ holds: () => null }))!.poor).toBeUndefined();
    // Words first, then the full step: that one is the first step judged.
    expect(checkPlan(["look", steps[0]!].map((x) => (typeof x === "string" ? { text: x } : x)), sources({ holds }))!.poor).toContain("step 2, go_to");
  });

  it("flags a step whose way passes where harm came, as a harm at the feared level", () => {
    const way = (target: string) => (target === "pos:9,9,9" ? "the way passes a place that led to harm" : null);
    const check = checkPlan([{ text: "walk", skill: "go_to", target: "pos:9,9,9" }, { text: "back", skill: "go_to", target: "pos:1,1,1" }], sources({ way }))!;
    expect(check.steps[0]).toMatchObject({ harm: POOR.harm, poor: "the way passes a place that led to harm" });
    expect(check.steps[1]).toMatchObject({ harm: null });
    // Below full strength a harm must be above the feared level to count.
    expect(checkPlan([{ text: "walk", skill: "go_to", target: "pos:9,9,9" }], sources({ way }), limitsAt(0.5))!.poor).toBeUndefined();
  });

  it("asks for worse the lower the strength", () => {
    expect(limitsAt(1)).toEqual(POOR);
    expect(limitsAt(0.5).chance).toBeCloseTo(1 / 6);
    expect(limitsAt(0.5).harm).toBeCloseTo(0.65);
    expect(limitsAt(0)).toEqual({ chance: 0, harm: 1 });
    expect(limitsAt(7)).toEqual(POOR);
  });

  it("says what a complaint is about, whatever the numbers and the target", () => {
    const value: WorthSources["value"] = (skill) => (skill === "go_to" ? record(12, 0) : null);
    const a = checkPlan([{ text: "walk", skill: "go_to", target: "pos:1,2,3" }], sources({ value }));
    const b = checkPlan([{ text: "look", skill: "idle" }, { text: "walk", skill: "go_to", target: "nearest:cow" }], sources({ value: (skill) => (skill === "go_to" ? record(14, 1) : null) }));
    expect(complaintOf(a)).toBe("go_to: go_to worked # of # times");
    expect(complaintOf(b)).toBe(complaintOf(a));
    expect(complaintOf(checkPlan([{ text: "eat", skill: "eat" }], sources()))).toBeNull();
    expect(complaintOf(null)).toBeNull();
  });
});
