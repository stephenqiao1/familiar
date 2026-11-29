import type { Goal, State, Workspace } from "@familiar/contracts";
import { createScorebook } from "@familiar/neuromodulators";
import { createAssociations, DEFAULT_AMYGDALA } from "@familiar/region-amygdala";
import { describe, expect, it } from "vitest";
import { playerLearned, SURE_ENOUGH } from "./prefrontal.js";

const NOW = 1_000_000;
const state: State = { schemaVersion: 0, tick: 0, timestamp: NOW, data: {} };
const ws = (goal: Partial<Goal> | null = null): Workspace => ({ state, goal: goal && { text: "", specs: [], steps: [], stepsDone: 0, ...goal } }) as unknown as Workspace;
const CHEST = { kind: "chest", id: "pos:3,64,5" };

/** A scorebook in which eat has run `runs` times (all but one done), and the chest has been found empty four times. */
function learnedBook(runs: number) {
  const book = createScorebook();
  for (let i = 0; i < runs; i++) {
    book.record("unknown", "eat", i > 0);
    book.learn("unknown", "eat", 0.5, 0.1);
  }
  for (let i = 0; i < 4; i++) {
    book.learn("unknown", "take_items", -0.5, 0.1, CHEST);
    book.cutShort("take_items", CHEST);
  }
  return book;
}

describe("what the bot has learned, read from its stores", () => {
  it("says nothing with nothing learned", () => {
    const learned = playerLearned({ scorebook: createScorebook(), trusted: 5 });
    expect(learned.worth(ws(), ["eat", "take_items"])).toEqual([]);
    expect(learned.check(ws(), [{ text: "eat", skill: "eat" }])).toMatchObject({ steps: [{ chance: null, seconds: null, harm: null }] });
  });

  it("says a skill's record only once it has enough runs, and its time when the cerebellum knows it", () => {
    const few = playerLearned({ scorebook: learnedBook(4), trusted: 5 });
    expect(few.worth(ws(), ["eat"])).toEqual([]);
    const enough = playerLearned({ scorebook: learnedBook(6), trusted: 5, usualMs: (skill) => (skill === "eat" ? 3200 : null) });
    expect(enough.worth(ws(), ["eat"])).toEqual(["eat: worked 5 of 6 times, about 3.2s, here it usually leaves you better off."]);
  });

  it("says a chest that has not paid four times running, though the skill itself is too new to trust", () => {
    const learned = playerLearned({ scorebook: learnedBook(0), trusted: 5 });
    expect(learned.worth(ws(), ["eat", "take_items"])).toEqual(["take_items at pos:3,64,5: not finished the last 4 times."]);
    // As a step of the goal it is said as a step.
    const goal = { specs: [{ text: "eat", skill: "eat" }, { text: "loot", skill: "take_items", target: CHEST.id }], stepsDone: 1 };
    expect(learned.worth(ws(goal), ["take_items"])).toEqual(["Step 2 (take_items at pos:3,64,5) has gone badly before: not finished the last 4 times."]);
    expect(learned.check(ws(), [{ text: "loot", skill: "take_items", target: CHEST.id }])).toMatchObject({ poor: "step 1, take_items at pos:3,64,5: not finished the last 4 times", steps: [{ chance: 1 / 5 }] });
  });

  it("names what the amygdala is sure of, among what the goal names, and leaves the unsure out", () => {
    const store = createAssociations({
      "kind:zombie": { harm: 0.9, good: 0, sure: 1, at: NOW },
      "kind:spider": { harm: 0.9, good: 0, sure: SURE_ENOUGH - 0.1, at: NOW },
      "kind:cow": { harm: 0, good: 0.8, sure: 1, at: NOW },
      "kind:husk": { harm: 0.9, good: 0, sure: 1, at: NOW },
      "area:3,4": { harm: 0.9, good: 0, sure: 1, at: NOW },
    });
    const learned = playerLearned({ scorebook: createScorebook(), trusted: 5, amygdala: { store, settings: DEFAULT_AMYGDALA, area: () => null } });
    const goal = { text: "Get past the zombie and the spider to the cow" };
    expect(learned.worth(ws(goal), [])).toEqual(["You have learned to fear: zombie.", "You have learned to like: cow."]);
    // Nothing in view and nothing named: nothing said.
    expect(learned.worth(ws(), [])).toEqual([]);
    // The check reads the harm of what a step is aimed at.
    expect(learned.check(ws(), [{ text: "go", skill: "go_to", target: "nearest:zombie" }])).toMatchObject({ steps: [{ harm: 0.9, poor: "it is aimed at something you have learned to fear" }] });
    expect(learned.check(ws(), [{ text: "go", skill: "go_to", target: "nearest:spider" }])!.steps[0]).toMatchObject({ harm: null });
  });

  it("reads the check's own sources when it is given them: how such steps have ended, a give-up-when true already, and the way", () => {
    const steps = [{ text: "walk", skill: "go_to", target: "pos:9,64,9", giveUpWhen: "need safety below 0.5" }];
    const bare = playerLearned({ scorebook: createScorebook(), trusted: 5 });
    expect(bare.check(ws(), steps)).toMatchObject({ steps: [{ chance: null, harm: null }] });
    expect(bare.check(ws(), steps)).not.toHaveProperty("poor");
    const asked: unknown[] = [];
    const tally = playerLearned({ scorebook: createScorebook(), trusted: 5, steps: (skill, target) => (asked.push([skill, target]), { steps: 6, finished: 1, ms: 40_000 }) });
    expect(tally.check(ws(), steps)).toMatchObject({ poor: "step 1, go_to at pos:9,64,9: such a step finished 1 of 6 times", steps: [{ chance: 2 / 8, seconds: 40 }] });
    expect(asked).toContainEqual(["go_to", "pos:9,64,9"]);
    expect(tally.worth(ws({ specs: steps }), ["go_to"])).toEqual(["Step 1 (go_to at pos:9,64,9) has gone badly before: such a step finished 1 of 6 times."]);
    const givesUp = playerLearned({ scorebook: createScorebook(), trusted: 5, holds: (condition) => condition === "need safety below 0.5" });
    expect(givesUp.check(ws(), steps)?.poor).toBe('step 1, go_to at pos:9,64,9: its "give up when" is true already (need safety below 0.5), so it would be given up the moment it began');
    const way = playerLearned({ scorebook: createScorebook(), trusted: 5, way: (target) => (target === "pos:9,64,9" ? "the way passes a place that led to harm" : null) });
    expect(way.check(ws(), steps)?.poor).toBe("step 1, go_to at pos:9,64,9: the way passes a place that led to harm");
  });
});
