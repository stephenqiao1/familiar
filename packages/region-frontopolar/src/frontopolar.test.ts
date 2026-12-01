import { createWorkspace } from "@familiar/core";
import { describe, expect, it } from "vitest";
import {
  createAlternative,
  createArbitrator,
  createFrontopolarRegion,
  createProspective,
  DEFAULT_FRONTOPOLAR,
  DELIBERATE_SIGNAL,
  DELIBERATE_YIELDS_AT,
  DETOUR_BUDGET_MS,
  EXPLORE_AFTER_MS,
  EXPLORE_SIGNAL,
  frontopolarProblem,
  NO_FRONTOPOLAR,
  OVERRUN_RAMP_MS,
  PROSPECTIVE_GAP_MS,
  PROSPECTIVE_URGENCY,
  readBranches,
  SHADOW_FRONTOPOLAR,
} from "./index.js";

const signal = new AbortController().signal;

function stackedWorkspace(now = 10_000) {
  const store = createWorkspace({
    goalStack: {
      depth: 3,
      asideMostMs: 600_000,
      place: (offered, standing) => (offered.under || (offered.protected && offered.setBy !== standing.setBy) ? "aside" : "replace"),
      finished: () => false,
    },
  });
  store.update({ schemaVersion: 1, tick: 1, timestamp: now, data: {} }, null);
  return store;
}

describe("frontopolar settings", () => {
  it("accepts valid settings and rejects out-of-range dials or readers", () => {
    expect(frontopolarProblem(DEFAULT_FRONTOPOLAR)).toBeNull();
    expect(frontopolarProblem(SHADOW_FRONTOPOLAR)).toBeNull();
    expect(frontopolarProblem(NO_FRONTOPOLAR)).toBeNull();
    expect(frontopolarProblem({ ...DEFAULT_FRONTOPOLAR, branch: 1.5 })).toMatch(/frontopolar\.branch/);
    expect(frontopolarProblem({ ...DEFAULT_FRONTOPOLAR, readers: { ...DEFAULT_FRONTOPOLAR.readers, habit: -0.1 } })).toMatch(/frontopolar\.readers\.habit/);
  });
});

describe("cognitive branching timekeeper", () => {
  it("detects set-aside goals whose doneWhen came true while paused, and ramps overrun past the detour budget", () => {
    const store = stackedWorkspace(10_000);
    const ws = store.viewFor("prefrontal");
    ws.setGoal({ text: "mine iron", steps: ["find cave", "mine ore"], stepsDone: 1, priority: 0.6, doneWhen: "carrying 3 raw_iron", reason: "" });
    ws.setGoal({ text: "craft torch", steps: ["chop wood"], priority: 0.5, under: true, reason: "" });

    let hasIron = false;
    const done = (g: { doneWhen: string | null }) => (g.doneWhen === "carrying 3 raw_iron" ? hasIron : false);

    // Within the detour's fair budget (90s * (0.5 + 0.5) / 0.6 = 150s): overrun is 0
    expect(readBranches(ws.goals, done, ws, 100_000).overrun).toBe(0);

    // Past 150s without finishing a step: overrun rises toward 1 over 60s
    const mid = readBranches(ws.goals, done, ws, 10_000 + 150_000 + OVERRUN_RAMP_MS / 2);
    expect(mid.overrun).toBeCloseTo(0.5, 2);
    expect(mid.reason).toContain('Detour "craft torch"');
    expect(mid.reason).toContain('"mine iron"');

    // Protected standing goal (emergency retreat) never counts as detour overrun
    store.viewFor("noradrenaline").setGoal({ text: "retreat", steps: ["flee"], protected: true, doneWhen: "health at least 14", reason: "" });
    expect(readBranches(ws.goals, done, ws, 500_000).overrun).toBe(0);

    // Satisfied paused goal is reported
    hasIron = true;
    expect(readBranches(ws.goals, done, ws, 500_000).satisfiedAside).toEqual(["mine iron"]);
  });
});

describe("prospective memory across paused branches", () => {
  it("watches cues and fires deferred non-startle ifThen rules on a detour, but stays silent during a protected retreat", () => {
    const store = stackedWorkspace(1_000);
    const ws = store.viewFor("prefrontal");
    ws.setGoal({
      text: "stock base",
      steps: ["gather"],
      watchFor: ["iron_ore", "coal_ore"],
      ifThen: [
        { when: "chest", skill: "take_items" },
        { when: "creeper", skill: "flee", onStartle: true },
      ],
      reason: "",
    });
    ws.setGoal({ text: "fetch wood", steps: ["chop"], watchFor: ["oak_log"], under: true, reason: "" });

    const keeper = createProspective();
    // Initial tick: nothing in view yet, watchFor keeps paused goal's kinds
    const t1 = keeper.tick({ goals: ws.goals, inView: [], now: 1_000, strength: 1 });
    expect(t1.watchFor).toEqual(["iron_ore", "coal_ore"]);
    expect(t1.fire).toBeNull();

    // Fresh chest enters view during the detour: fires take_items, sustains while orienting, stops once started!
    const t2 = keeper.tick({ goals: ws.goals, inView: [{ id: "pos:4,64,2", kind: "chest" }], now: 1_500 + PROSPECTIVE_GAP_MS, strength: 1 });
    expect(t2.cue).toMatchObject({ kind: "chest", id: "pos:4,64,2", goal: "stock base", skill: "take_items" });
    expect(t2.fire).toEqual({ cue: t2.cue!, skill: "take_items", target: "pos:4,64,2" });

    // Next tick (e.g., right after a 1-tick colliculus look_at saccade) before take_items started: still offers take_items
    const t2b = keeper.tick({ goals: ws.goals, inView: [{ id: "pos:4,64,2", kind: "chest" }], now: 2_000 + PROSPECTIVE_GAP_MS, strength: 1, didStart: () => false });
    expect(t2b.fire).toEqual({ cue: t2.cue!, skill: "take_items", target: "pos:4,64,2" });

    // Once take_items actually starts, stops proposing immediately
    const t2c = keeper.tick({ goals: ws.goals, inView: [{ id: "pos:4,64,2", kind: "chest" }], now: 2_250 + PROSPECTIVE_GAP_MS, strength: 1, didStart: () => true });
    expect(t2c.fire).toBeNull();

    // During a protected emergency goal, prospective watch and deferred intentions stay silent
    store.viewFor("noradrenaline").setGoal({ text: "retreat", steps: ["flee"], protected: true, doneWhen: "safe", reason: "" });
    const t3 = keeper.tick({ goals: ws.goals, inView: [{ id: "pos:9,64,2", kind: "chest" }], now: 20_000, strength: 1 });
    expect(t3).toEqual({ watchFor: [], cue: null, fire: null });
  });
});

describe("counterfactual alternative tracker and reliability arbitrator", () => {
  it("raises explore only after the ongoing course has settled and an alternative beats it by more than the margin", () => {
    const alt = createAlternative();
    // Before EXPLORE_AFTER_MS, ongoing goal gets time to work
    expect(alt.tick({ label: "dig dirt", value: 0.3, since: 1_000 }, [{ label: "harvest wheat", value: 0.9 }], 5_000).explore).toBe(0);

    // After EXPLORE_AFTER_MS, explore rises smoothly toward the stronger alternative
    let explore = 0;
    let note: string | null = null;
    for (let t = 1_000 + EXPLORE_AFTER_MS; t <= 40_000; t += 2_000) {
      const r = alt.tick({ label: "dig dirt", value: 0.3, since: 1_000 }, [{ label: "harvest wheat", value: 0.9 }], t);
      explore = r.explore;
      note = r.note;
    }
    expect(explore).toBeGreaterThan(0.75);
    expect(note).toContain("harvest wheat");
  });

  it("stays at 0 deliberate at equilibrium, rises when habits fail while plans hold, and stays 0 when habits outperform plans", () => {
    const arb = createArbitrator();
    expect(arb.tick({}, 1_000).deliberate).toBe(0);

    // Repeated habit failures while deliberate steps succeed -> deliberate crosses DELIBERATE_YIELDS_AT
    arb.tick({ habitOutcome: false, planOutcome: true }, 2_000);
    const up = arb.tick({ habitOutcome: false, planOutcome: true, surprise: 0.4 }, 3_000);
    expect(up.deliberate).toBeGreaterThanOrEqual(DELIBERATE_YIELDS_AT);

    // Conversely, if plans fail while habits succeed, deliberate drops back to 0
    const arb2 = createArbitrator();
    arb2.tick({ habitOutcome: true, planOutcome: false }, 1_000);
    expect(arb2.tick({ habitOutcome: true, planOutcome: false }, 2_000).deliberate).toBe(0);
  });
});

describe("createFrontopolarRegion end-to-end", () => {
  it("prunes satisfied set-aside goals, proposes deferred intentions, shares signals, and clears a fully overrun detour", async () => {
    const store = stackedWorkspace(1_000);
    const pre = store.viewFor("prefrontal");
    pre.setGoal({ text: "already done", steps: ["a"], doneWhen: "done", reason: "" });
    pre.setGoal({ text: "main iron", steps: ["mine", "smelt"], priority: 0.6, ifThen: [{ when: "chest", skill: "take_items" }], reason: "", under: true });
    pre.setGoal({ text: "slow detour", steps: ["wander"], priority: 0.5, reason: "", under: true });
    store.takeGoalEvents();

    let items = [{ id: "pos:1,64,1", kind: "chest" }];
    const region = createFrontopolarRegion({
      settings: DEFAULT_FRONTOPOLAR,
      done: (g) => g.doneWhen === "done",
      thingsOf: () => items,
      ongoing: () => ({ label: "slow detour", value: 0.3, since: 1_000 }),
      alternatives: () => [{ label: "smelt iron", value: 0.85 }],
      evidence: () => ({ habitOutcome: false, planOutcome: true }),
    });

    // Tick 1: drops "already done", fires deferred "take_items" for "main iron", shares explore & deliberate
    store.update({ schemaVersion: 1, tick: 2, timestamp: 7_000, data: {} }, null);
    const out1 = await region.run(store.viewFor("frontopolar"), signal);
    expect(store.goals().map((g) => g.text)).toEqual(["slow detour", "main iron"]);
    expect(out1.proposals).toEqual([
      {
        action: { skill: "take_items", target: "pos:1,64,1" },
        urgency: PROSPECTIVE_URGENCY,
        reason: 'deferred intention (chest) from set-aside goal "main iron"',
      },
    ]);
    expect(store.signals()[DELIBERATE_SIGNAL]?.value).toBeGreaterThan(0);
    expect(store.signals()[EXPLORE_SIGNAL]).toBeDefined();

    // Fast-forward past full detour overrun: "slow detour" is cleared and "main iron" resumes!
    items = [];
    const farFuture = 1_000 + DETOUR_BUDGET_MS * 2 + OVERRUN_RAMP_MS + 10_000;
    store.update({ schemaVersion: 1, tick: 3, timestamp: farFuture, data: {} }, null);
    await region.run(store.viewFor("frontopolar"), signal);
    expect(store.goal()?.text).toBe("main iron");
  });

  it("in shadow mode computes readings and trace without acting on the stack or proposing actions", async () => {
    const store = stackedWorkspace(1_000);
    const pre = store.viewFor("prefrontal");
    pre.setGoal({ text: "already done", steps: ["a"], doneWhen: "done", ifThen: [{ when: "chest", skill: "take_items" }], reason: "" });
    pre.setGoal({ text: "detour", steps: ["b"], under: true, reason: "" });

    const region = createFrontopolarRegion({
      settings: SHADOW_FRONTOPOLAR,
      done: (g) => g.doneWhen === "done",
      thingsOf: () => [{ id: "pos:1,64,1", kind: "chest" }],
    });
    store.update({ schemaVersion: 1, tick: 2, timestamp: 8_000, data: {} }, null);
    const out = await region.run(store.viewFor("frontopolar"), signal);
    expect(out.proposals).toEqual([]);
    expect(store.goals().map((g) => g.text)).toEqual(["detour", "already done"]);
    expect(store.frontopolar()?.satisfiedAside).toEqual(["already done"]);
  });
});
