import { describe, expect, it } from "vitest";
import { checkPlan, complaintOf, limitsAt, mendPlan, POOR, sanitizeImpossibleSteps, stallsOnly, withFaults } from "./check.js";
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

  it("a give-up-when that is true already is no fault: it gives a step up when it comes true, not when it was true all along", () => {
    const steps = [
      { text: "a", skill: "go_to", giveUpWhen: "need safety below 0.5" },
      { text: "b", skill: "eat", giveUpWhen: "need safety below 0.5" },
    ];
    for (const holds of [() => true, () => false]) expect(checkPlan(steps, sources({ holds }), limitsAt(0.01))!.poor).toBeUndefined();
  });

  it("a condition nobody can read is a fault at any limits: the step could never be judged by it", () => {
    const readable = (condition: string) => (condition.startsWith("carrying") ? false : null);
    const done = checkPlan([{ text: "a", skill: "go_to", doneWhen: "not hazard nearby" }], sources({ holds: readable }), limitsAt(0))!;
    expect(done.poor).toContain('its "done when" (not hazard nearby) is not written in a form that can be read');
    const giveUp = checkPlan([{ text: "a", skill: "harvest", doneWhen: "carrying 3 log", giveUpWhen: "it gets dark" }], sources({ holds: readable }), limitsAt(0))!;
    expect(giveUp.poor).toContain('its "give up when" (it gets dark)');
    // One that can be read is none, and with nothing to read conditions by none is asked.
    expect(checkPlan([{ text: "a", skill: "harvest", doneWhen: "carrying 3 log" }], sources({ holds: readable }), limitsAt(0))!.poor).toBeUndefined();
    expect(checkPlan([{ text: "a", skill: "go_to", doneWhen: "not hazard nearby" }], sources({}), limitsAt(0))!.poor).toBeUndefined();
  });

  it("flags a vacuous plan when every step's done-when is true already, at any limits, while allowing multi-step plans whose later steps still need work", () => {
    const holds = (condition: string) =>
      condition === "not need health below 0.5" || condition === "within 3 of chest" ? true : false;
    const vacuous = checkPlan(
      [{ text: "Stand still and heal", skill: "idle", doneWhen: "not need health below 0.5" }],
      sources({ holds }),
      limitsAt(0.01),
    )!;
    expect(vacuous.poor).toBe(
      'step 1, idle: its "done when" is true already (not need health below 0.5), so the whole plan would finish at once without doing anything',
    );

    // Step 1 holds already, but step 2 ("carrying 1 sword") does not -> plan still has real work to do!
    const partial = checkPlan(
      [
        { text: "Reach chest", skill: "go_to", doneWhen: "within 3 of chest" },
        { text: "Take sword", skill: "take_items", doneWhen: "carrying 1 sword" },
      ],
      sources({ holds }),
      limitsAt(1),
    )!;
    expect(partial.poor).toBeUndefined();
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

  it("flags an immediately blocked first step, an already-met need doneWhen on any step, and inverted need doneWhen conditions", () => {
    // 1. Step 1 immediately blocked (e.g. eat when full)
    const blocked = checkPlan(
      [{ text: "eat food", skill: "eat" }],
      sources({ blockedNow: (skill) => (skill === "eat" ? "already full (food 20/20)" : null) }),
    )!;
    expect(blocked.poor).toBe("step 1, eat: cannot start right now: already full (food 20/20)");

    // 2. Step 2 has an atomic `need <x> below <level>` doneWhen that is ALREADY true right now (even though Step 1 is not done yet)
    const alreadyFed = checkPlan(
      [
        { text: "go to chest", skill: "go_to", target: "base chest", doneWhen: "within 2 of base chest" },
        { text: "eat", skill: "eat", doneWhen: "need hunger below 0.2" },
      ],
      sources({ holds: (cond) => cond === "need hunger below 0.2" }),
    )!;
    expect(alreadyFed.poor).toContain('step 2, eat: its "done when" (need hunger below 0.2) is already satisfied right now');

    // 3. Inverted need deficit in doneWhen (`not need hunger below 0.8` or `need hunger above 0.6`)
    const invertedNot = checkPlan(
      [{ text: "craft planks", skill: "craft_item", doneWhen: "not need hunger below 0.8" }],
      sources(),
    )!;
    expect(invertedNot.poor).toContain("asks for a need deficit to rise");

    const invertedAbove = checkPlan(
      [{ text: "craft planks", skill: "craft_item", doneWhen: "need hunger above 0.6" }],
      sources(),
    )!;
    expect(invertedAbove.poor).toContain("asks for a need deficit to rise");
  });

  it("sanitizeImpossibleSteps removes impossible skill bindings while preserving soft poor steps", () => {
    const steps = [
      { text: "Deposit coal", skill: "deposit_items", target: "base chest", giveUpWhen: "not need health above 0.5" },
      { text: "Wait around", skill: "idle" },
    ];
    const cleaned = sanitizeImpossibleSteps(steps, {
      overall: "poor",
      poor: "step 1",
      steps: [
        { step: 0, skill: "deposit_items", seconds: 2, chance: 0.2, harm: 0, poor: "deposit_items worked 1 of 5 times" },
        { step: 1, skill: "idle", seconds: null, chance: 0, harm: null, poor: "never finishes", impossible: "skill" },
      ],
    });
    // Step 1 is only thought poor, so it stays whole; the trailing open-ended idle filler step is dropped.
    expect(cleaned).toEqual([steps[0]]);

    // A standalone impossible skill step degrades cleanly to `{ text }` so instinct chooses instead of stalling Motor
    const degraded = sanitizeImpossibleSteps(
      [{ text: "Watch for coal", skill: "idle", doneWhen: "sees coal_ore" }],
      {
        overall: "poor",
        poor: "step 1",
        steps: [{ step: 0, skill: "idle", seconds: null, chance: 0, harm: null, poor: "impossible", impossible: "skill" }],
      },
    );
    expect(degraded).toEqual([{ text: "Watch for coal" }]);

    // Soft experiential poor (no `impossible` flag) is left untouched
    const soft = sanitizeImpossibleSteps(
      [{ text: "Risky walk", skill: "go_to", target: "pos:1,2,3" }],
      {
        overall: "poor",
        poor: "step 1",
        steps: [{ step: 0, skill: "go_to", target: "pos:1,2,3", seconds: 10, chance: 0.2, harm: 0, poor: "worked 1 of 5 times" }],
      },
    );
    expect(soft).toEqual([{ text: "Risky walk", skill: "go_to", target: "pos:1,2,3" }]);
  });

  it("names every poor step at once (the first few), and takes in faults found outside it", () => {
    const readable = (condition: string) => (condition.startsWith("carrying") ? false : null);
    const steps = [
      { text: "a", skill: "go_to", doneWhen: "be near home" },
      { text: "b", skill: "harvest", doneWhen: "carrying 3 log" },
      { text: "c", skill: "eat", doneWhen: "feel better" },
    ];
    const check = checkPlan(steps, sources({ holds: readable }), limitsAt(0))!;
    expect(check.poor).toMatch(/^step 1, go_to: its "done when" \(be near home\).*; also step 3, eat: its "done when" \(feel better\)/);
    // A fault from outside goes on its own step; a step that is poor already keeps its reason; the complaint is of them all.
    const more = withFaults(check, steps, [{ step: 1, poor: "cannot start right now: no tree in reach" }, { step: 0, poor: "another reason", impossible: "skill" }])!;
    expect(more.steps.map((c) => c.poor?.slice(0, 16))).toEqual(['its "done when" ', "cannot start rig", 'its "done when" ']);
    expect(more.steps[0]).toMatchObject({ impossible: "skill" });
    expect(more.poor).toContain("; also step 2, harvest: cannot start right now: no tree in reach; also step 3");
    expect(complaintOf(more)).toContain("harvest: cannot start right now");
    // With no check to add to, the faults make one; with no faults, the check is as it was.
    expect(withFaults(null, steps, [{ step: 1, poor: "x" }])).toMatchObject({ poor: "step 2, harvest: x", steps: [{ step: 1, skill: "harvest", poor: "x" }] });
    expect(withFaults(check, steps, [])).toBe(check);
  });

  it("what can be put right by leaving a condition off is mended, and what is left is the planner's to answer", () => {
    const readable = (condition: string) => (condition.startsWith("carrying") ? false : null);
    const steps = [
      { text: "a", skill: "tinker", doneWhen: "recipe bread discovered", giveUpWhen: "feel bad" },
      { text: "b", skill: "harvest", doneWhen: "carrying 3 log", giveUpWhen: "sees monster maybe" },
      { text: "c", skill: "deposit_items", doneWhen: "carrying 0 axe" },
    ];
    const check = withFaults(checkPlan(steps, sources({ holds: readable }), limitsAt(0)), steps, [{ step: 2, poor: "keeps your axe", impossible: "skill", mend: ["doneWhen"] }, { step: 1, poor: "cannot start right now: no tree" }])!;
    const { steps: put, mended } = mendPlan(steps, check);
    expect(put).toEqual([{ text: "a", skill: "tinker" }, { text: "b", skill: "harvest", doneWhen: "carrying 3 log" }, { text: "c", skill: "deposit_items" }]);
    expect(mended).toHaveLength(4);
    expect(mended[0]).toBe('step 1, tinker: done when "recipe bread discovered" left off');
    // The mended plan is checked again: only what leaving a condition off does not answer is still poor.
    const again = withFaults(checkPlan(put, sources({ holds: readable }), limitsAt(0)), put, [{ step: 1, poor: "cannot start right now: no tree" }])!;
    expect(again.poor).toBe("step 2, harvest: cannot start right now: no tree");
    // Nothing to mend: the steps as given.
    expect(mendPlan(put, checkPlan(put, sources({ holds: readable }), limitsAt(0)))).toEqual({ steps: put, mended: [] });
  });

  it("what a step lacks and the agent knows a way to get is put in before it", () => {
    const steps = [{ text: "make light", skill: "craft_item", target: "item:torch", doneWhen: "carrying 4 torch" }];
    const before = [{ text: "Take coal from a chest", skill: "take_items", target: "item:coal", doneWhen: "carrying 1 coal" }];
    const check = withFaults(null, steps, [{ step: 0, poor: "cannot start right now: needs 1 coal", before }])!;
    const { steps: put, mended } = mendPlan(steps, check);
    expect(put).toEqual([...before, ...steps]);
    expect(mended).toEqual(["step 1, craft_item: first take_items item:coal"]);
  });

  it("tells apart a fault that stalls the plan from a step that is only unneeded or poor by its record", () => {
    const holds = (condition: string) => (condition === "need hunger below 0.2" ? true : condition.startsWith("carrying") ? false : null);
    const steps = [
      { text: "a", skill: "harvest", doneWhen: "carrying 3 log" },
      { text: "b", skill: "eat", doneWhen: "need hunger below 0.2" },
      { text: "c", skill: "go_to", doneWhen: "be near home" },
    ];
    const check = checkPlan(steps, sources({ holds }), limitsAt(0))!;
    expect(check.steps.map((c) => [Boolean(c.poor), Boolean(c.stalls)])).toEqual([[false, false], [true, false], [true, true]]);
    // At no strength only what stalls is said; a plan with nothing that stalls has no complaint.
    expect(stallsOnly(check)!.poor).toMatch(/^step 3, go_to: its "done when" \(be near home\)/);
    expect(stallsOnly(checkPlan(steps.slice(0, 2), sources({ holds }), limitsAt(0)))!.poor).toBeUndefined();
    // A fault from outside stalls, takes the place of a reason that does not, and its hint is told but is no part of the complaint.
    const more = withFaults(check, steps, [{ step: 1, poor: "cannot start right now: no food", hint: "Abilities that can start right now: forage" }])!;
    expect(more.steps[1]).toMatchObject({ poor: "cannot start right now: no food", stalls: true });
    expect(more.poor).toContain("cannot start right now: no food. Abilities that can start right now: forage; also step 3");
    expect(complaintOf(more)).not.toContain("forage");
  });
});
