import { describe, expect, it } from "vitest";
import type { GoalOffer, Workspace } from "@familiar/contracts";
import { createWorkspace, goalFrom } from "@familiar/core";
import { ASIDE_MOST_MS, createGoalChannel, createGoalStack, PROTECTED_MOST_MS } from "./goal-channel.js";

const ws = {} as Workspace;
const goal = (by: string, more: Partial<GoalOffer> = {}, setAt = Date.now()) => goalFrom({ text: `${by}'s goal`, steps: [], reason: "", ...more }, by, setAt);
/** A channel in which a goal is done exactly when its "done when" says "yes". */
const channel = (strength = 1) => createGoalChannel({ strength, done: (g) => (g.doneWhen === null ? null : g.doneWhen === "yes") });

describe("the goal channel", () => {
  it("a protected goal survives an ordinary plan, and yields when its condition is true", () => {
    const plan = goal("prefrontal");
    expect(channel()(plan, goal("noradrenaline", { protected: true, doneWhen: "no", priority: 1 }), ws)).toMatch(/protected until: no/);
    expect(channel()(plan, goal("noradrenaline", { protected: true, doneWhen: "yes", priority: 1 }), ws)).toBeNull();
  });

  it("a protected goal is kept from its own setter and from another protected goal too", () => {
    const standing = goal("noradrenaline", { protected: true, doneWhen: "no" });
    expect(channel()(goal("noradrenaline"), standing, ws)).not.toBeNull();
    expect(channel()(goal("other", { protected: true, doneWhen: "no", priority: 1 }), standing, ws)).not.toBeNull();
  });

  it("a goal nobody can tell is finished cannot be protected, and none is kept longer than the limit", () => {
    expect(channel()(goal("prefrontal", { priority: 1 }), goal("noradrenaline", { protected: true }), ws)).toBeNull();
    const old = goal("noradrenaline", { protected: true, doneWhen: "no", priority: 0.5 }, Date.now() - PROTECTED_MOST_MS - 1);
    expect(channel()(goal("prefrontal"), old, ws)).toBeNull();
  });

  it("a region may always revise its own goal, and a finished goal gives way to anything", () => {
    expect(channel()(goal("prefrontal", { priority: 0.1 }), goal("prefrontal", { priority: 0.9 }), ws)).toBeNull();
    expect(channel()(goal("other", { priority: 0.1 }), goal("prefrontal", { priority: 0.9, steps: ["a"], stepsDone: 1 }), ws)).toBeNull();
    expect(channel()(goal("other", { priority: 0.1 }), goal("prefrontal", { priority: 0.9, doneWhen: "yes" }), ws)).toBeNull();
  });

  it("otherwise the offered goal must match the standing one's priority", () => {
    expect(channel()(goal("other", { priority: 0.4 }), goal("prefrontal", { priority: 0.5 }), ws)).toMatch(/priority \(0.4\) is below/);
    expect(channel()(goal("other", { priority: 0.5 }), goal("prefrontal", { priority: 0.5 }), ws)).toBeNull();
    // At half strength a rival may be up to half a point short.
    expect(channel(0.5)(goal("other", { priority: 0.4 }), goal("prefrontal", { priority: 0.8 }), ws)).toBeNull();
    expect(channel(0.5)(goal("other", { priority: 0.2 }), goal("prefrontal", { priority: 0.8 }), ws)).not.toBeNull();
  });

  it("at strength 0 every goal offered replaces the last, protected or not", () => {
    expect(channel(0)(goal("prefrontal", { priority: 0 }), goal("noradrenaline", { protected: true, doneWhen: "no", priority: 1 }), ws)).toBeNull();
  });

  it("in the workspace: a refused offer changes nothing and says why", () => {
    const store = createWorkspace({ goalGate: channel() });
    expect(store.viewFor("noradrenaline").setGoal({ text: "Retreat.", steps: [], reason: "", protected: true, doneWhen: "no", priority: 1 })).toBeUndefined();
    expect(store.viewFor("prefrontal").setGoal({ text: "Mine.", steps: [], reason: "" })).toMatch(/protected/);
    expect(store.goal()).toMatchObject({ text: "Retreat.", setBy: "noradrenaline", protected: true });
  });
});

describe("rule 5, the goal stack: a goal set aside instead of wiped", () => {
  const stack = (strength = 1) => createGoalStack({ strength, done: (g) => (g.doneWhen === null ? null : g.doneWhen === "yes") });
  const main = goal("prefrontal", { text: "store the iron" });
  const detour = { ...goal("prefrontal", { text: "get food first" }), under: true };
  const retreat = goal("noradrenaline", { text: "retreat", protected: true, doneWhen: "no", priority: 1 });

  it("a goal that asks to go above, or a protected goal from another region, sets the standing one aside", () => {
    expect(stack().place(detour, main, [])).toBe("aside");
    expect(stack().place(retreat, main, [])).toBe("aside");
    // Over a detour too: three deep at the most.
    expect(stack().place(retreat, detour, [main])).toBe("aside");
    expect(stack().place(retreat, goal("instinct"), [detour, main])).toBe("revise");
  });

  it("an ordinary goal replaces the standing one, as before", () => {
    expect(stack().place(goal("prefrontal", { text: "mine" }), main, [])).toBe("replace");
    expect(stack().place(goal("prefrontal", { text: "mine" }), detour, [main])).toBe("replace");
    // A protected goal revising itself is no detour from itself.
    expect(stack().place(retreat, retreat, [main])).toBe("revise");
  });

  it("a region revising its own detour keeps what is under it, and the standing goal said again is never set under itself", () => {
    expect(stack().place({ ...detour, text: "get food from the far chest" }, detour, [main])).toBe("revise");
    expect(stack().place({ ...main, under: true }, main, [])).toBe("revise");
  });

  it("the goal set aside, said again by its own region without asking to go above, comes back", () => {
    expect(stack().place(goal("prefrontal", { text: "store the iron" }), detour, [main])).toBe("resume");
    expect(stack().place(goal("instinct", { text: "store the iron" }), detour, [main])).toBe("replace");
  });

  it("the strength sets the depth and how long a goal waits; at 0 nothing is ever set aside", () => {
    expect(stack(1)).toMatchObject({ depth: 3, asideMostMs: ASIDE_MOST_MS });
    expect(stack(0.5)).toMatchObject({ depth: 2, asideMostMs: ASIDE_MOST_MS / 2 });
    expect(stack(0.5).place(retreat, detour, [main])).toBe("revise");
    expect(stack(0)).toMatchObject({ depth: 1 });
    expect(stack(0).place(detour, main, [])).toBe("replace");
    expect(stack(0).place(retreat, main, [])).toBe("replace");
  });

  it("the standing goal is over when its done-when is true, its steps are finished, or it is protected and has stood too long", () => {
    expect(stack().finished(retreat, ws)).toBe(false);
    expect(stack().finished({ ...retreat, doneWhen: "yes" }, ws)).toBe(true);
    expect(stack().finished(goal("noradrenaline", { protected: true, doneWhen: "no" }, Date.now() - PROTECTED_MOST_MS - 1), ws)).toBe(true);
    expect(stack().finished(goal("prefrontal", { steps: ["a"], stepsDone: 1 }), ws)).toBe(true);
    expect(stack().finished(goal("prefrontal", { steps: ["a"] }), ws)).toBe(false);
    expect(stack().finished(main, ws)).toBe(false);
  });

  describe("in the workspace", () => {
    const setUp = (strength = 1) => {
      let safe = false;
      const done = (g: { doneWhen: string | null }) => (g.doneWhen === null ? null : safe);
      const store = createWorkspace({ goalGate: createGoalChannel({ strength: 1, done }), ...(strength > 0 ? { goalStack: createGoalStack({ strength, done }) } : {}) });
      let now = 1000;
      const tick = (ms = 500) => store.update({ schemaVersion: 1, tick: 0, timestamp: (now += ms), data: {} }, null);
      tick();
      const [planner, alarm, motor] = [store.viewFor("prefrontal"), store.viewFor("noradrenaline"), store.viewFor("motor")];
      const errand = { text: "store the iron", steps: ["a", "b", "c", "d"], reason: "", holdBack: [{ name: "flee", strength: 0.5 }], ifThen: [{ when: "zombie", skill: "flee" }], watchFor: ["chest"] };
      const RETREAT = { text: "Retreat.", steps: [], reason: "", protected: true, doneWhen: "safe", priority: 1 };
      return { store, tick, planner, alarm, motor, errand, RETREAT, safe: (is: boolean) => void (safe = is) };
    };

    it("a forced retreat sets the goal aside, and it comes back at the step it left when the retreat is over", () => {
      const b = setUp();
      b.planner.setGoal(b.errand);
      b.motor.finishStep();
      b.motor.finishStep();
      expect(b.alarm.setGoal(b.RETREAT)).toBeUndefined();
      expect(b.store.goal()).toMatchObject({ text: "Retreat.", setBy: "noradrenaline" });
      expect(b.planner.goals.map((g) => g.text)).toEqual(["Retreat.", "store the iron"]);
      expect(b.planner.goals[1]).toMatchObject({ stepsDone: 2, holdBack: [{ name: "flee", strength: 0.5 }], asideAt: expect.any(Number) });
      // While set aside, nothing of it is the goal: its hold-backs, loaded responses and watch list are not in force.
      expect(b.planner.goal).toMatchObject({ holdBack: [], ifThen: [], watchFor: [] });
      // A plan is still kept out while the retreat is protected.
      expect(b.planner.setGoal({ text: "mine", steps: [], reason: "" })).toMatch(/protected/);
      b.tick();
      expect(b.store.goal()?.text).toBe("Retreat.");
      b.safe(true);
      b.tick();
      expect(b.store.goal()).toMatchObject({ text: "store the iron", stepsDone: 2, steps: ["a", "b", "c", "d"], setBy: "prefrontal", holdBack: [{ name: "flee" }], ifThen: [{ when: "zombie" }] });
      expect(b.store.goal()).not.toHaveProperty("asideAt");
      expect(b.store.goals()).toHaveLength(1);
      expect(b.store.takeGoalEvents()).toEqual([
        { what: "set aside", goal: "store the iron", stepsDone: 2, steps: 4, why: '"Retreat." (noradrenaline) comes first' },
        { what: "resumed", goal: "store the iron", stepsDone: 2, steps: 4, why: "the goal above is finished" },
      ]);
      expect(b.store.takeGoalEvents()).toEqual([]);
    });

    it("with no stack the retreat wipes the goal, as before", () => {
      const b = setUp(0);
      b.planner.setGoal(b.errand);
      b.alarm.setGoal(b.RETREAT);
      expect(b.store.goals().map((g) => g.text)).toEqual(["Retreat."]);
      b.safe(true);
      b.tick();
      expect(b.store.goal()?.text).toBe("Retreat.");
      expect(b.store.takeGoalEvents()).toEqual([]);
    });

    it("a detour the planner asks for waits on top until its steps are finished; revising it keeps what is under", () => {
      const b = setUp();
      b.planner.setGoal(b.errand);
      b.motor.finishStep();
      b.planner.setGoal({ text: "get food first", steps: ["eat"], reason: "", under: true });
      b.planner.setGoal({ text: "get food from the chest", steps: ["take", "eat"], reason: "", under: true });
      expect(b.store.goals().map((g) => g.text)).toEqual(["get food from the chest", "store the iron"]);
      b.motor.finishStep();
      b.tick();
      expect(b.store.goal()?.text).toBe("get food from the chest");
      b.motor.finishStep();
      b.tick();
      expect(b.store.goal()).toMatchObject({ text: "store the iron", stepsDone: 1 });
    });

    it("three deep at the most: a retreat over a detour over the main goal, and each comes back in turn", () => {
      const b = setUp();
      b.planner.setGoal(b.errand);
      b.planner.setGoal({ text: "get food first", steps: ["eat"], reason: "", under: true });
      b.alarm.setGoal(b.RETREAT);
      expect(b.store.goals().map((g) => g.text)).toEqual(["Retreat.", "get food first", "store the iron"]);
      b.safe(true);
      b.tick();
      expect(b.store.goals().map((g) => g.text)).toEqual(["get food first", "store the iron"]);
      b.motor.finishStep();
      b.tick();
      expect(b.store.goals().map((g) => g.text)).toEqual(["store the iron"]);
    });

    it("a different main goal drops what was under; the set-aside goal said again comes back as it was; a goal given up gives way", () => {
      const b = setUp();
      b.planner.setGoal(b.errand);
      b.motor.finishStep();
      b.planner.setGoal({ text: "get food first", steps: ["eat"], reason: "", under: true });
      b.planner.setGoal({ text: "store the iron", steps: ["something", "else"], reason: "" });
      expect(b.store.goal()).toMatchObject({ text: "store the iron", stepsDone: 1, steps: ["a", "b", "c", "d"] });
      expect(b.store.takeGoalEvents().at(-1)).toMatchObject({ what: "resumed", why: "the plan went back to it" });
      b.planner.setGoal({ text: "get food first", steps: ["eat"], reason: "", under: true });
      b.planner.setGoal({ text: "explore", steps: [], reason: "" });
      expect(b.store.goals().map((g) => g.text)).toEqual(["explore"]);
      expect(b.store.takeGoalEvents().at(-1)).toMatchObject({ what: "dropped", goal: "store the iron", why: "a different main goal was set" });
      b.planner.setGoal({ text: "rest", steps: [], reason: "", under: true });
      b.planner.clearGoal();
      expect(b.store.goal()?.text).toBe("explore");
    });

    it("a goal set aside for over ten minutes is dropped, and the trace says so", () => {
      const b = setUp();
      b.planner.setGoal(b.errand);
      b.alarm.setGoal(b.RETREAT);
      b.tick(ASIDE_MOST_MS - 1000);
      expect(b.store.goals()).toHaveLength(2);
      b.tick(2000);
      expect(b.store.goals().map((g) => g.text)).toEqual(["Retreat."]);
      expect(b.store.takeGoalEvents().at(-1)).toEqual({ what: "dropped", goal: "store the iron", stepsDone: 0, steps: 4, why: "set aside for over 10 minutes" });
    });

    it("expires a protected goal against state.timestamp even on a synthetic clock", () => {
      const b = setUp();
      b.planner.setGoal(b.errand);
      b.alarm.setGoal(b.RETREAT);
      b.tick(PROTECTED_MOST_MS - 1000);
      expect(b.planner.setGoal({ text: "mine", steps: [], reason: "" })).toMatch(/protected/);
      // At exactly PROTECTED_MOST_MS, the protected retreat yields and the set-aside goal resumes.
      b.tick(1000);
      expect(b.store.goal()?.text).toBe("store the iron");
    });
  });
});

