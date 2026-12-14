import { describe, expect, it, vi } from "vitest";
import type { Plan, Planner, PlanRequest, Step } from "@familiar/contracts";
import { createWorkspace } from "@familiar/core";
import { areaRegions } from "@familiar/neocortex";
import { POOR, type PlanCheck } from "./check.js";
import { createPrefrontalArea, createPrefrontalRegion, SENT_BACK_REST, sentBackNote, type PrefrontalOptions } from "./prefrontal-region.js";

describe("createPrefrontalRegion", () => {
  it("runs in the background on the slowest layer by default", () => {
    const planner: Planner = { name: "p", plan: async () => ({ goal: "", steps: [], reason: "" }) };
    expect(createPrefrontalRegion({ planner, describe: () => "" })).toMatchObject({ name: "prefrontal", layer: 2, everyMs: 15_000 });
  });

  it("writes the plan as the goal and proposes nothing", async () => {
    const requests: PlanRequest[] = [];
    const planner: Planner = {
      name: "fixed",
      plan: async (request) => {
        requests.push(request);
        return { goal: "build a shelter", steps: ["gather wood"], reason: "night is coming", wants: [{ item: "torch", count: 8 }] };
      },
    };
    const store = createWorkspace();
    const region = createPrefrontalRegion({ planner, describe: () => "in a forest, holding a sword" });

    const out = await region.run(store.viewFor("prefrontal"), new AbortController().signal);

    expect(out.proposals).toEqual([]);
    expect(requests).toEqual([{ situation: "in a forest, holding a sword", currentGoal: null }]);
    expect(store.goal()).toMatchObject({ text: "build a shelter", steps: ["gather wood"], wants: [{ item: "torch", count: 8 }], setBy: "prefrontal" });
    expect(out.trace).toMatchObject({ planner: "fixed", plan: { goal: "build a shelter" } });
  });

  describe("steps done", () => {
    /** Plans in turn: each entry is the steps to return and how many of the shown goal's steps are done. */
    async function replan(plans: { steps: string[]; stepsDone?: number }[]) {
      const queue = [...plans];
      const planner: Planner = { name: "fixed", plan: async () => ({ goal: "g", reason: "", ...queue.shift()! }) };
      const store = createWorkspace();
      const region = createPrefrontalRegion({ planner, describe: () => "" });
      const goals = [];
      for (let i = 0; i < plans.length; i++) {
        await region.run(store.viewFor("prefrontal"), new AbortController().signal);
        goals.push(store.goal()!);
      }
      return goals;
    }

    it("starts a goal with no steps done, then counts them and notes when one was finished", async () => {
      const steps = ["a", "b", "c"];
      const [first, second, third] = await replan([{ steps, stepsDone: 2 }, { steps, stepsDone: 1 }, { steps, stepsDone: 1 }]);
      expect(first).toMatchObject({ stepsDone: 0, stepDoneAt: null }); // nothing was shown yet, so nothing can be done
      expect(second).toMatchObject({ stepsDone: 1, stepDoneAt: expect.any(Number) });
      expect(third).toMatchObject({ stepsDone: 1, stepDoneAt: second!.stepDoneAt }); // no new step: the time stays
    });

    it("never counts more steps than the goal has, and never goes backwards", async () => {
      const steps = ["a", "b"];
      const goals = await replan([{ steps }, { steps, stepsDone: 9 }, { steps, stepsDone: 0 }]);
      expect(goals.map((g) => g.stepsDone)).toEqual([0, 2, 2]);
    });

    it("starts the count again when the steps change, but remembers when a step was last finished", async () => {
      const goals = await replan([{ steps: ["a", "b"] }, { steps: ["a", "b"], stepsDone: 1 }, { steps: ["x", "y"], stepsDone: 2 }]);
      expect(goals[2]).toMatchObject({ steps: ["x", "y"], stepsDone: 0, stepDoneAt: expect.any(Number) });
      expect(goals[2]!.stepDoneAt).toBeGreaterThanOrEqual(goals[1]!.stepDoneAt!);
    });
  });

  it("skips planning while paused, and asks to run early when woken", async () => {
    let calls = 0;
    const planner: Planner = { name: "fixed", plan: async () => (calls++, { goal: "g", steps: [], reason: "" }) };
    const state = { paused: true, wake: true };
    const region = createPrefrontalRegion({ planner, describe: () => "", paused: () => state.paused, wake: () => state.wake });
    const ws = createWorkspace().viewFor("prefrontal");
    expect(await region.run(ws, new AbortController().signal)).toEqual({ proposals: [], trace: { paused: true } });
    expect(calls).toBe(0);
    expect(region.dueNow?.(ws)).toBe(false); // paused wins over a wake
    state.paused = false;
    expect(region.dueNow?.(ws)).toBe(true);
    await region.run(ws, new AbortController().signal);
    expect(calls).toBe(1);
  });

  it("adds guidance to the situation and caps the steps", async () => {
    let asked = "";
    const planner: Planner = {
      name: "fixed",
      plan: async ({ situation }) => ((asked = situation), { goal: "g", steps: ["a", "b", "c"], reason: "" }),
    };
    const store = createWorkspace();
    const region = createPrefrontalRegion({ planner, describe: () => "calm", guidance: () => ({ instruction: "Think short.", maxSteps: 2 }) });
    await region.run(store.viewFor("prefrontal"), new AbortController().signal);
    expect(asked).toBe("calm\nThink short.\nPlan at most 2 steps.");
    expect(store.goal()?.steps).toEqual(["a", "b"]);
  });

  it("sets a goal that wants nothing when the plan lists no items", async () => {
    const planner: Planner = { name: "fixed", plan: async () => ({ goal: "explore", steps: [], reason: "" }) };
    const store = createWorkspace();
    await createPrefrontalRegion({ planner, describe: () => "" }).run(store.viewFor("prefrontal"), new AbortController().signal);
    expect(store.goal()?.wants).toEqual([]);
  });

  it("carries over a timed hold-back's start only when both its name and `of` target scope match", async () => {
    const store = createWorkspace();
    store.update({ schemaVersion: 1, tick: 1, timestamp: 1000, data: {} }, null);
    store.viewFor("prefrontal").setGoal({ text: "g", steps: [], reason: "", holdBack: [{ name: "attack", of: "villager", strength: 1, until: 20 }] });
    store.update({ schemaVersion: 1, tick: 2, timestamp: 5000, data: {} }, null);
    const planner: Planner = {
      name: "fixed",
      plan: async () => ({
        goal: "g",
        steps: [],
        reason: "",
        holdBack: [
          { name: "attack", of: "villager", strength: 1, until: 20 },
          { name: "attack", of: "wolf", strength: 1, until: 20 },
        ],
      }),
    };
    await createPrefrontalRegion({ planner, describe: () => "" }).run(store.viewFor("prefrontal"), new AbortController().signal);
    expect(store.goal()?.holdBack).toMatchObject([
      { name: "attack", of: "villager", since: 1000 },
      { name: "attack", of: "wolf", since: 5000 },
    ]);
  });
});

describe("what the bot has learned, beside a plan", () => {
  const planner: Planner = { name: "fixed", plan: async () => ({ goal: "eat", steps: [{ text: "loot", skill: "take_items", target: "chest_3" }, "then eat"], reason: "" }) };

  it("logs the lines and the check, and the planner is shown neither", async () => {
    const requests: PlanRequest[] = [];
    const asking: Planner = { name: "fixed", plan: async (request) => (requests.push(request), planner.plan(request)) };
    const store = createWorkspace();
    const judged: unknown[] = [];
    const region = createPrefrontalRegion({
      planner: asking,
      describe: () => "calm",
      // (Poor by what was learned: under the limits at no strength, so only the check with no limits given, the one for the log, says so.)
      learned: { worth: () => ["eat: worked 9 of 10 times."], check: (_ws, steps, limits) => limits ? null : (judged.push(steps), { steps: [{ step: 0, skill: "take_items", target: "chest_3", seconds: null, chance: 1 / 6, harm: null, poor: "not finished the last 4 times" }], overall: "poor", poor: "step 1" }) },
    });
    const out = await region.run(store.viewFor("prefrontal"), new AbortController().signal);
    expect(out.trace).toMatchObject({ worth: ["eat: worked 9 of 10 times."], check: { overall: "poor", poor: "step 1" } });
    expect(judged).toEqual([[{ text: "loot", skill: "take_items", target: "chest_3" }, { text: "then eat" }]]);
    // Only logged: the situation is as it was, and the plan is set whatever the check says.
    expect(requests).toEqual([{ situation: "calm", currentGoal: null }]);
    expect(store.goal()).toMatchObject({ text: "eat", steps: ["loot", "then eat"] });
  });

  it("shows the planner the lines under a heading, by the strength, and says how many", async () => {
    const lines = ["eat: worked 9 of 10 times.", "go_to: worked 1 of 9 times.", "idle: about 3s.", "sleep: about 8s."];
    const ask = async (show: number | undefined, guidance = false) => {
      const requests: PlanRequest[] = [];
      const asking: Planner = { name: "fixed", plan: async (request) => (requests.push(request), planner.plan(request)) };
      const out = await createPrefrontalRegion({ planner: asking, describe: () => "calm", ...(guidance ? { guidance: () => ({ instruction: "Think again.", maxSteps: 2 }) } : {}), learned: { worth: () => lines, check: () => null, ...(show === undefined ? {} : { show }) } }).run(createWorkspace().viewFor("prefrontal"), new AbortController().signal);
      return { situation: requests[0]!.situation, trace: out.trace as Record<string, unknown> };
    };
    const full = await ask(1);
    expect(full.situation).toBe(`calm\nWhat you have learned:\n${lines.map((l) => `- ${l}`).join("\n")}`);
    expect(full.trace).toMatchObject({ worth: lines, worthShown: 4 });
    // A quarter strength: a quarter of the lines the cap allows (2 of 8), and of the characters.
    expect((await ask(0.25)).situation).toBe(`calm\nWhat you have learned:\n- ${lines[0]}\n- ${lines[1]}`);
    // Before any guidance for this plan.
    expect((await ask(1, true)).situation).toBe(`${full.situation}\nThink again.\nPlan at most 2 steps.`);
    // At 0 (and with no strength given): the situation and the trace are as they were.
    const [off, unset] = [await ask(0), await ask(undefined)];
    expect(off.situation).toBe("calm");
    expect(off.trace).not.toHaveProperty("worthShown");
    expect(off).toEqual(unset);
  });

  it("logs neither when nothing is learned and no step can be judged", async () => {
    const store = createWorkspace();
    const out = await createPrefrontalRegion({ planner, describe: () => "", learned: { worth: () => [], check: () => null } }).run(store.viewFor("prefrontal"), new AbortController().signal);
    expect(out.trace).not.toHaveProperty("worth");
    expect(out.trace).not.toHaveProperty("check");
    const bare = await createPrefrontalRegion({ planner, describe: () => "" }).run(createWorkspace().viewFor("prefrontal"), new AbortController().signal);
    expect(out.trace).toEqual(bare.trace);
  });
});

describe("a plan the check thinks poor is sent back once", () => {
  const signal = new AbortController().signal;
  const poorPlan = { goal: "loot", steps: [{ text: "loot", skill: "take_items", target: "chest_3" }], reason: "" };
  const otherPlan = { goal: "hunt", steps: [{ text: "hunt", skill: "attack", target: "cow" }], reason: "" };
  /** Poor: any step aimed at chest_3, with a chance of 0.2 (so past the limits from a strength of 0.6 up). */
  const check = (_ws: unknown, steps: Step[], limits = POOR): PlanCheck | null => {
    const judged = steps.filter((s) => s.skill).map((s, step) => ({ step, skill: s.skill!, seconds: null, chance: s.target === "chest_3" ? 0.2 : null, harm: null, ...(s.target === "chest_3" && 0.2 < limits.chance ? { poor: "not finished the last 4 times" } : {}) }));
    const bad = judged.find((j) => j.poor);
    return judged.length ? { steps: judged, overall: "", ...(bad ? { poor: `step ${bad.step + 1}, take_items at chest_3: ${bad.poor}` } : {}) } : null;
  };
  const setUp = (answers: Plan[], learned: Partial<NonNullable<PrefrontalOptions["learned"]>> = {}, more: Partial<PrefrontalOptions> = {}) => {
    const requests: PlanRequest[] = [];
    const queue = [...answers];
    const planner: Planner = { name: "fixed", plan: async (request) => (requests.push(request), queue.shift()!) };
    const store = createWorkspace();
    const region = createPrefrontalRegion({ planner, describe: () => "calm", learned: { worth: () => [], check, sendBack: 1, ...learned }, ...more });
    return { requests, store, run: async () => (await region.run(store.viewFor("prefrontal"), signal)).trace as Record<string, any> };
  };

  it("a fault the check says can be mended is put right with no second call, and the trace says what was left off", async () => {
    const plan = { goal: "bake", steps: [{ text: "try", skill: "tinker", doneWhen: "recipe known" }], reason: "" };
    const mendable = (_ws: unknown, steps: Step[]): PlanCheck | null => {
      const bad = steps[0]?.doneWhen === "recipe known";
      return { steps: [{ step: 0, skill: "tinker", seconds: null, chance: null, harm: null, ...(bad ? { poor: "unreadable", stalls: true as const, mend: ["doneWhen" as const] } : {}) }], overall: "", ...(bad ? { poor: "step 1, tinker: unreadable" } : {}) };
    };
    const b = setUp([plan], { check: mendable, sendBack: 0 });
    const trace = await b.run();
    expect(b.requests).toHaveLength(1);
    expect(trace.sentBack).toBeUndefined();
    expect(trace.mended).toEqual(['step 1, tinker: done when "recipe known" left off']);
    expect(b.store.goal()!.specs).toEqual([{ text: "try", skill: "tinker" }]);
  });

  it("asks again with one line naming the step and why, and sets the second answer", async () => {
    const b = setUp([poorPlan, otherPlan]);
    const trace = await b.run();
    expect(b.requests).toHaveLength(2);
    expect(b.requests[0]).not.toHaveProperty("sentBack");
    expect(b.requests[1]).toEqual({ ...b.requests[0], sentBack: sentBackNote("step 1, take_items at chest_3: not finished the last 4 times") });
    expect(b.store.goal()).toMatchObject({ text: "hunt" });
    expect(trace).toMatchObject({ plan: otherPlan, sentBack: { why: "step 1, take_items at chest_3: not finished the last 4 times", first: { goal: "loot" } } });
    expect(trace.sentBack).not.toHaveProperty("stillPoor");
  });

  it("sets the second answer whatever it is: at most one second try, and the trace says it is still poor", async () => {
    const b = setUp([poorPlan, poorPlan, otherPlan]);
    const trace = await b.run();
    expect(b.requests).toHaveLength(2);
    expect(b.store.goal()).toMatchObject({ text: "loot" });
    expect(trace.sentBack).toMatchObject({ stillPoor: "step 1, take_items at chest_3: not finished the last 4 times" });
    expect(trace.check).toMatchObject({ poor: "step 1, take_items at chest_3: not finished the last 4 times" });
  });

  it("a complaint whose second answer was poor too rests, longer each time in a row; one answered well starts afresh", async () => {
    vi.useFakeTimers();
    try {
      const b = setUp([poorPlan, poorPlan, poorPlan, poorPlan, poorPlan, poorPlan, poorPlan, otherPlan, poorPlan, otherPlan]);
      // Sent back; the second answer is poor too: the complaint rests.
      expect((await b.run()).sentBack).toMatchObject({ stillPoor: expect.any(String) });
      expect(b.requests).toHaveLength(2);
      // Within the rest it is not made again, and the trace says why.
      expect((await b.run()).sentBack).toEqual({ why: expect.any(String), skipped: "asking again about this has not helped lately" });
      expect(b.requests).toHaveLength(3);
      // After the rest it is made again; poor again, and the rest is twice as long.
      vi.advanceTimersByTime(SENT_BACK_REST.first + 1);
      expect((await b.run()).sentBack).toMatchObject({ stillPoor: expect.any(String) });
      expect(b.requests).toHaveLength(5);
      vi.advanceTimersByTime(SENT_BACK_REST.first + 1);
      expect((await b.run()).sentBack).toMatchObject({ skipped: expect.any(String) });
      vi.advanceTimersByTime(SENT_BACK_REST.first);
      // Answered well: the complaint is new again the next time.
      expect((await b.run()).sentBack).toMatchObject({ first: { goal: "loot" } });
      expect((await b.run()).sentBack).toMatchObject({ first: { goal: "loot" } });
      expect(b.requests).toHaveLength(10);
      expect(b.store.goal()).toMatchObject({ text: "hunt" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("at 0 sends nothing back, and the trace is as it was", async () => {
    for (const b of [setUp([poorPlan, otherPlan], { sendBack: 0 }), setUp([poorPlan, otherPlan], { sendBack: undefined as unknown as number })]) {
      const trace = await b.run();
      expect(b.requests).toHaveLength(1);
      expect(b.store.goal()).toMatchObject({ text: "loot" });
      expect(trace).not.toHaveProperty("sentBack");
      expect(trace.check).toMatchObject({ poor: expect.any(String) });
    }
  });

  it("what is plainly wrong whatever has been learned is sent back at any strength, 0 too", async () => {
    // A fault that goes by no limits (a "done when" nobody can read): poor however low the strength.
    const unread = { goal: "be safe", steps: [{ text: "get safe", skill: "go_to", target: "chest_1", doneWhen: "not hazard nearby" }], reason: "" };
    const plain = (_ws: unknown, steps: Step[]): PlanCheck | null => {
      const judged = steps.filter((s) => s.skill).map((s, step) => ({ step, skill: s.skill!, seconds: null, chance: null, harm: null, ...(s.doneWhen === "not hazard nearby" ? { poor: "its \"done when\" cannot be read", stalls: true as const } : {}) }));
      const bad = judged.find((j) => j.poor);
      return judged.length ? { steps: judged, overall: "", ...(bad ? { poor: `step ${bad.step + 1}, go_to: ${bad.poor}` } : {}) } : null;
    };
    const b = setUp([unread, otherPlan], { sendBack: 0, check: plain });
    const trace = await b.run();
    expect(b.requests).toHaveLength(2);
    expect(b.requests[1]!.sentBack).toContain('its "done when" cannot be read');
    expect(b.store.goal()).toMatchObject({ text: "hunt" });
    expect(trace.sentBack).toMatchObject({ first: { goal: "be safe" } });
    // A step that is poor but stalls nothing (unneeded, or poor by its record) is not worth the second call at no strength.
    const mild = (_ws: unknown, steps: Step[]): PlanCheck | null => ({ steps: steps.filter((s) => s.skill).map((s, step) => ({ step, skill: s.skill!, seconds: null, chance: null, harm: null, poor: "unneeded" })), overall: "", poor: "step 1: unneeded" });
    const c = setUp([unread, otherPlan], { sendBack: 0, check: mild });
    expect(await c.run()).not.toHaveProperty("sentBack");
    expect(c.requests).toHaveLength(1);
  });

  it("the strength says how poor: a chance of 0.2 is sent back at 0.7 and not at 0.5", async () => {
    const [low, high] = [setUp([poorPlan, otherPlan], { sendBack: 0.5 }), setUp([poorPlan, otherPlan], { sendBack: 0.7 })];
    await low.run();
    await high.run();
    expect([low.requests.length, high.requests.length]).toEqual([1, 2]);
  });

  it("never delays a plan while a protected goal stands, one the planner was woken for danger for, or one with no step to judge", async () => {
    const guarded = setUp([poorPlan, otherPlan]);
    guarded.store.viewFor("noradrenaline").setGoal({ text: "get away", steps: [], reason: "", protected: true });
    await guarded.run();
    expect(guarded.requests).toHaveLength(1);
    const seen: (string | null)[] = [];
    const danger = setUp([poorPlan, otherPlan], { exempt: (_ws, woken) => (seen.push(woken), woken !== null) }, { urgent: () => ({ key: 1, note: "A creeper is close." }) });
    const trace = await danger.run();
    expect(seen).toEqual(["A creeper is close."]);
    expect(danger.requests).toHaveLength(1);
    expect(trace).not.toHaveProperty("sentBack");
    expect(danger.store.goal()).toMatchObject({ text: "loot" });
    // Told in its turn (not woken): not exempt by that.
    const told = setUp([poorPlan, otherPlan], { exempt: (_ws, woken) => woken !== null }, { urgent: () => ({ key: 1, note: "A step is stuck.", wait: true }) });
    await told.run();
    expect(told.requests).toHaveLength(2);
    const words = setUp([{ goal: "rest", steps: ["sit"], reason: "" }, otherPlan]);
    await words.run();
    expect(words.requests).toHaveLength(1);
  });

  it("a second try that fails, or has no time left, costs nothing: the first plan is set", async () => {
    const requests: PlanRequest[] = [];
    const planner: Planner = { name: "fixed", plan: async (request) => (requests.push(request), request.sentBack ? Promise.reject(new Error("timed out")) : poorPlan) };
    const store = createWorkspace();
    const out = await createPrefrontalRegion({ planner, describe: () => "", learned: { worth: () => [], check, sendBack: 1 } }).run(store.viewFor("prefrontal"), signal);
    expect(requests).toHaveLength(2);
    expect(store.goal()).toMatchObject({ text: "loot" });
    expect(out.trace).toMatchObject({ sentBack: { why: expect.any(String), failed: "timed out" } });
    // The first answer took over half the time allowed: no second try.
    const late: Planner = { name: "fixed", plan: async () => (await new Promise((r) => setTimeout(r, 5)), poorPlan) };
    const lateStore = createWorkspace();
    const lateOut = await createPrefrontalRegion({ planner: late, describe: () => "", timeoutMs: 4, learned: { worth: () => [], check, sendBack: 1 } }).run(lateStore.viewFor("prefrontal"), signal);
    expect(lateOut.trace).toMatchObject({ sentBack: { skipped: "no time left for a second try" } });
    expect(lateStore.goal()).toMatchObject({ text: "loot" });
  });
});

describe("the goal stack, as the planner meets it", () => {
  const signal = new AbortController().signal;
  /** A stack that sets a goal aside when asked to (the rule itself is the basal ganglia's, tested there). */
  const stacked = () => createWorkspace({ goalStack: { depth: 3, asideMostMs: 600_000, place: (offered) => (offered.under ? "aside" : "replace"), finished: () => false } });

  it("a plan that says under sets the standing goal aside, and the planner is shown what is set aside, a line each", async () => {
    const requests: PlanRequest[] = [];
    const answers: Plan[] = [
      { goal: "store the iron", steps: ["a", "b", "c", "d"], reason: "", stepsDone: 0 },
      { goal: "get food first", steps: ["eat"], reason: "", under: true },
      { goal: "get food first", steps: ["eat"], reason: "", under: true },
    ];
    const planner: Planner = { name: "fixed", plan: async (request) => (requests.push(request), answers.shift()!) };
    const store = stacked();
    const region = createPrefrontalRegion({ planner, describe: () => "s" });
    await region.run(store.viewFor("prefrontal"), signal);
    store.viewFor("motor").finishStep();
    await region.run(store.viewFor("prefrontal"), signal);
    expect(store.goals().map((g) => [g.text, g.stepsDone])).toEqual([["get food first", 0], ["store the iron", 1]]);
    await region.run(store.viewFor("prefrontal"), signal);
    // With nothing set aside the request is as it was; with a goal waiting, it is listed with the step it is at.
    expect(requests[0]).toEqual({ situation: "s", currentGoal: null });
    expect(requests[1]).not.toHaveProperty("setAside");
    expect(requests[2]).toMatchObject({ currentGoal: { text: "get food first" }, setAside: ["store the iron (step 2 of 4)"] });
  });

  it("with no stack a plan that says under replaces the goal, as any plan does", async () => {
    const planner: Planner = { name: "fixed", plan: async () => ({ goal: "get food first", steps: ["eat"], reason: "", under: true }) };
    const store = createWorkspace();
    store.viewFor("prefrontal").setGoal({ text: "store the iron", steps: ["a"], reason: "" });
    await createPrefrontalRegion({ planner, describe: () => "s" }).run(store.viewFor("prefrontal"), signal);
    expect(store.goals().map((g) => g.text)).toEqual(["get food first"]);
  });
});

describe("createPrefrontalArea", () => {
  const signal = new AbortController().signal;
  const plans = [
    { goal: "build", steps: ["wood", "walls"], reason: "night", detail: ["chest"], holdBack: ["flee"] },
    { goal: "build", steps: ["wood", "walls"], reason: "night", stepsDone: 1, detail: ["chest", "bed"] },
    { goal: "hide", steps: ["dig in"], reason: "zombies", stepsDone: 2 },
  ];
  const options = () => {
    const queue = [...plans];
    const planner: Planner = { name: "fixed", plan: async () => queue.shift()! };
    return { planner, describe: () => "s", guidance: () => ({ maxSteps: 2 }), wake: () => true, everyMs: 5000, timeoutMs: 100 };
  };
  const plain = ({ setAt: _setAt, stepDoneAt, ...goal }: NonNullable<ReturnType<ReturnType<typeof createWorkspace>["goal"]>>) => ({ ...goal, stepped: stepDoneAt !== null });

  it("sets the same goals as the region, plan after plan, and feeds each down with its ask", async () => {
    const [old, now] = [createWorkspace(), createWorkspace()];
    const region = createPrefrontalRegion(options());
    const [hold, area] = areaRegions(createPrefrontalArea(options()), ["instinct", "prefrontal"]);
    expect(area).toMatchObject({ name: region.name, layer: region.layer, everyMs: 5000, timeoutMs: 100 });
    expect(area!.dueNow?.(now.viewFor("prefrontal"))).toBe(true);
    for (const plan of plans) {
      const before = await region.run(old.viewFor("prefrontal"), signal);
      const after = await area!.run(now.viewFor("prefrontal"), signal);
      expect(after.proposals).toEqual(before.proposals);
      const { ports, ...trace } = after.trace as Record<string, unknown>;
      expect(trace).toEqual(before.trace);
      expect(plain(now.goal()!)).toEqual(plain(old.goal()!));
      expect(ports).toMatchObject({ input: "prefrontal", up: null, action: [], ask: plan.detail ?? [], down: { goal: now.goal() } });
      expect(now.cortex().prefrontal).toMatchObject({ feedback: { goal: now.goal() }, ask: plan.detail ?? [] });
    }
    // Paused, it plans nothing, like the region; what it holds is still said every tick.
    const paused = { ...options(), paused: () => true };
    const was = await createPrefrontalRegion(paused).run(old.viewFor("prefrontal"), signal);
    const is = await areaRegions(createPrefrontalArea(paused), ["prefrontal"])[1]!.run(now.viewFor("prefrontal"), signal);
    expect(is.trace).toMatchObject(was.trace!);
    now.viewFor("noradrenaline").clearGoal();
    await hold!.run(now.viewFor("prefrontal-hold"), signal);
    expect(now.cortex().prefrontal).toMatchObject({ feedback: { goal: null }, ask: [] });
  });
});
