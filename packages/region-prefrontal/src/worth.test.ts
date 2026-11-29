import { describe, expect, it } from "vitest";
import { chanceOf, shownWorth, WORTH_HEADING, worthBlock, worthRoom, WORTH, worthLines, type Learned, type WorthSources } from "./worth.js";

const sources = (over: Partial<WorthSources> = {}): WorthSources => ({ value: () => null, time: () => null, feared: () => [], ...over });
const record = (runs: number, successes: number, expected = 0, more: Partial<Learned> = {}): Learned => ({ runs, successes, expected, ...more });

describe("what the bot has learned, in lines", () => {
  it("says nothing at all when nothing is learned", () => {
    expect(worthLines({ abilities: ["eat", "sleep"], things: ["chest_1"], steps: [{ index: 0, skill: "eat" }] }, sources())).toEqual([]);
  });

  it("says how often an ability worked, how long it takes and how it leaves the bot", () => {
    const lines = worthLines({ abilities: ["eat"] }, sources({ value: (skill) => (skill === "eat" ? record(10, 9, 0.2) : null), time: () => 3 }));
    expect(lines).toEqual(["eat: worked 9 of 10 times, about 3s, here it usually leaves you better off."]);
  });

  it("leaves out what the source does not trust", () => {
    // The source answers null for a record it does not trust, and leaves an unsure fear out of its list.
    const lines = worthLines({ abilities: ["eat", "dig"] }, sources({ value: (skill) => (skill === "eat" ? record(6, 6) : null), feared: () => [] }));
    expect(lines).toEqual(["eat: worked 6 of 6 times."]);
  });

  it("names what is feared and what is liked, the strongest first", () => {
    const lines = worthLines({ abilities: [] }, sources({ feared: () => [{ name: "lava", harm: 0.5, good: 0 }, { name: "zombie", harm: 0.9, good: 0 }, { name: "cow", harm: 0, good: 0.6 }, { name: "pig", harm: 0.1, good: 0.1 }] }));
    expect(lines).toEqual(["You have learned to fear: zombie, lava.", "You have learned to like: cow."]);
  });

  it("says which step of the goal has gone badly before, first", () => {
    const value: WorthSources["value"] = (skill, target) => (skill === "take_items" && target === "chest_3" ? record(8, 6, 0, { inARow: 4 }) : skill === "eat" ? record(5, 5) : null);
    const lines = worthLines({ abilities: ["eat", "take_items"], things: ["chest_3"], steps: [{ index: 0, skill: "eat" }, { index: 1, skill: "take_items", target: "chest_3" }, { index: 2 }] }, sources({ value }));
    expect(lines[0]).toBe("Step 2 (take_items at chest_3) has gone badly before: not finished the last 4 times.");
    // The step's thing is not said a second time as a thing of its own.
    expect(lines.filter((l) => l.includes("chest_3"))).toHaveLength(1);
    expect(lines).toContain("eat: worked 5 of 5 times.");
  });

  it("says a skill's own poor record once, for every step that uses it", () => {
    const value: WorthSources["value"] = (skill) => (skill === "go_to" ? record(16, 0, -0.1) : null);
    const steps = [{ index: 0, skill: "go_to", target: "pos:1,2,3" }, { index: 1, skill: "go_to", target: "pos:4,5,6" }, { index: 2, skill: "eat" }];
    expect(worthLines({ abilities: ["go_to", "eat"], steps }, sources({ value, time: () => 12 }))).toEqual([
      "Steps 1 and 2 (go_to) have gone badly before: go_to worked 0 of 16 times.",
      "go_to: about 12s, here it usually leaves you worse off.",
      "eat: about 12s.",
    ]);
  });

  it("says how such a step has ended before, when that is poor", () => {
    const value: WorthSources["value"] = (skill) => (skill === "go_to" ? record(216, 176, 0, { asStep: { steps: 6, finished: 1 } }) : null);
    const lines = worthLines({ abilities: ["go_to"], steps: [{ index: 1, skill: "go_to", target: "pos:1,2,3" }] }, sources({ value }));
    expect(lines[0]).toBe("Step 2 (go_to at pos:1,2,3) has gone badly before: such a step finished 1 of 6 times.");
    expect(chanceOf({ runs: 216, successes: 176, asStep: { steps: 6, finished: 1 } })).toBe(2 / 8);
  });

  it("says what a skill aimed at one thing has come to", () => {
    const value: WorthSources["value"] = (skill, target) => (skill === "take_items" && target === "chest_3" ? record(8, 6, 0, { inARow: 3, there: -0.1 }) : null);
    expect(worthLines({ abilities: ["take_items"], things: ["chest_3", "chest_4"] }, sources({ value }))).toEqual(["take_items at chest_3: not finished the last 3 times, turns out worse than elsewhere."]);
  });

  it("keeps to its caps, in whole lines", () => {
    const abilities = Array.from({ length: 30 }, (_, i) => `skill_${i}`);
    const all = sources({ value: () => record(10, 5, 0.1), time: () => 12 });
    const lines = worthLines({ abilities }, all);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.length).toBeLessThanOrEqual(WORTH.lines);
    expect(lines.join("\n").length).toBeLessThanOrEqual(WORTH.chars);
    // Short lines: the count of lines is what stops it.
    expect(worthLines({ abilities }, sources({ value: () => record(10, 5) }))).toHaveLength(WORTH.lines);
    const short = worthLines({ abilities }, all, { lines: 8, chars: 150 });
    expect(short.join("\n").length).toBeLessThanOrEqual(150);
    expect(short.length).toBeGreaterThan(0);
    expect(short.every((line) => line.endsWith("."))).toBe(true);
  });

  it("puts the chance a skill works from its record and from the runs in a row that did not finish", () => {
    expect(chanceOf({ runs: 10, successes: 9 })).toBeCloseTo(10 / 12);
    expect(chanceOf({ runs: 10, successes: 9, inARow: 4 })).toBeCloseTo(1 / 5);
    expect(chanceOf({ runs: 10, successes: 9, inARow: 1 })).toBe(0.5);
    expect(chanceOf({ runs: 0, successes: 0 })).toBe(0.5);
  });
});

describe("how much of it the planner is shown", () => {
  const lines = Array.from({ length: 8 }, (_, i) => `skill_${i}: worked ${i} of 9 times.`);

  it("shows none at 0, all at 1, and the first of them between", () => {
    expect(shownWorth(lines, 0)).toEqual([]);
    expect(shownWorth(lines, 1)).toEqual(lines);
    expect(shownWorth(lines, 0.5)).toEqual(lines.slice(0, 4));
    expect(shownWorth(lines, 0.01)).toEqual([]); // one line allowed, but only 6 characters
    expect(shownWorth(lines, 2)).toEqual(lines);
    expect(shownWorth(lines, -1)).toEqual([]);
  });

  it("puts the lines under a heading, and nothing at all with no lines", () => {
    expect(worthBlock(["a.", "b."])).toBe(`${WORTH_HEADING}\n- a.\n- b.`);
    expect(worthBlock([])).toBe("");
  });

  it("is never longer than its room, whatever the lines", () => {
    const long = Array.from({ length: 30 }, (_, i) => `${"x".repeat(20 + ((i * 37) % 90))}.`);
    for (const strength of [0, 0.1, 0.25, 0.5, 0.75, 1]) {
      for (let from = 0; from < long.length; from++) expect(worthBlock(shownWorth(long.slice(from), strength)).length).toBeLessThanOrEqual(worthRoom(strength));
    }
    expect(worthRoom(0)).toBe(0);
    expect(worthRoom(1)).toBe(WORTH_HEADING.length + 1 + 600 + 16);
  });
});
