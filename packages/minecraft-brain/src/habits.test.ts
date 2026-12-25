import { fakeState } from "./state.test-helper.js";
import { createHabits, DEFAULT_SELECTION } from "@familiar/basal-ganglia";
import { decisionChecks, type Skill, type State } from "@familiar/contracts";
import { createWorkspace } from "@familiar/core";
import { situationOf } from "./situation-labels.js";
import { MISMATCH_SIGNAL } from "@familiar/region-cerebellum";
import { describe, expect, it } from "vitest";
import { createPlayerStriatum } from "./habits.js";

const eat: Skill<null> = { name: "eat", description: "eat", parts: ["hands"], canRun: () => true, run: async () => ({ status: "done" }) };
const state = (timestamp: number): State => ({ schemaVersion: 0, tick: 0, timestamp, data: {} });

/** A bot with a well-worn habit of eating here, asked what its striatum proposes while `mismatch` stands at this level. */
function habitWith(level: number, strength: number) {
  const habits = createHabits();
  for (let i = 0; i < 14; i++) habits.won(situationOf(state(0)), "eat", { urgency: 0.7, drive: null }, 0);
  const striatum = createPlayerStriatum({ habits, selection: DEFAULT_SELECTION, skills: [eat], check: decisionChecks(null), mismatch: strength });
  const store = createWorkspace();
  store.update(state(1000), null);
  const view = store.viewFor("striatum");
  if (level > 0) store.viewFor("cerebellum").setSignal(MISMATCH_SIGNAL, level);
  const out = striatum.region.run(view, new AbortController().signal) as { proposals: { action: { skill?: string } }[]; trace?: { why?: string } };
  return { acted: out.proposals.some((p) => p.action.skill === "eat"), why: out.trace?.why };
}

describe("the striatum reads the cerebellum's mismatch", () => {
  it("a habit acts while movements come out as predicted, and after a small mismatch", () => {
    expect(habitWith(0, 1).acted).toBe(true);
    expect(habitWith(0.3, 1).acted).toBe(true);
  });

  it("a habit gives way while a large mismatch stands", () => {
    expect(habitWith(0.8, 1)).toEqual({ acted: false, why: "a movement went wrong" });
  });

  it("at strength 0 the mismatch is not read", () => {
    expect(habitWith(0.8, 0).acted).toBe(true);
  });
});

describe("the striatum reads the cingulate's trouble", () => {
  /** The same well-worn habit, with the cingulate's reading of trouble at this level. */
  function habitInTrouble(level: number, strength: number) {
    const habits = createHabits();
    for (let i = 0; i < 14; i++) habits.won(situationOf(state(0)), "eat", { urgency: 0.7, drive: null }, 0);
    const striatum = createPlayerStriatum({ habits, selection: DEFAULT_SELECTION, skills: [eat], check: decisionChecks(null), trouble: strength });
    const store = createWorkspace();
    store.update(state(1000), null);
    store.viewFor("cingulate").setTrouble({ level, events: [], control: 0, verdict: "carry on", leave: 0, changeable: 0 });
    const out = striatum.region.run(store.viewFor("striatum"), new AbortController().signal) as { proposals: { action: { skill?: string } }[]; trace?: { why?: string } };
    return { acted: out.proposals.some((p) => p.action.skill === "eat"), why: out.trace?.why };
  }

  it("a habit gives way when trouble is above a low level, and acts below it", () => {
    expect(habitInTrouble(0.2, 1).acted).toBe(true);
    expect(habitInTrouble(0.3, 1)).toEqual({ acted: false, why: "there is trouble" });
  });

  it("at strength 0 the trouble is not read", () => {
    expect(habitInTrouble(1, 0).acted).toBe(true);
  });
});

describe("the striatum reads the frontopolar arbitrator's deliberate signal", () => {
  function habitUnderArbitration(deliberateLevel: number, readerStrength: number) {
    const habits = createHabits();
    for (let i = 0; i < 14; i++) habits.won(situationOf(state(0)), "eat", { urgency: 0.7, drive: null }, 0);
    const striatum = createPlayerStriatum({ habits, selection: DEFAULT_SELECTION, skills: [eat], check: decisionChecks(null), deliberate: readerStrength });
    const store = createWorkspace();
    store.update(state(1000), null);
    store.viewFor("frontopolar").setFrontopolar({
      overrun: 0,
      satisfiedAside: [],
      watchFor: [],
      cue: null,
      explore: 0,
      note: null,
      deliberate: deliberateLevel,
      reliability: { plan: 0.8, habit: 0.2 },
    });
    const out = striatum.region.run(store.viewFor("striatum"), new AbortController().signal) as { proposals: { action: { skill?: string } }[]; trace?: { why?: string } };
    return { acted: out.proposals.some((p) => p.action.skill === "eat"), why: out.trace?.why };
  }

  it("gives way when deliberate outweighs habit reliability, and acts when below threshold or reader is 0", () => {
    expect(habitUnderArbitration(0.3, 1).acted).toBe(true);
    expect(habitUnderArbitration(0.6, 1)).toEqual({ acted: false, why: "deliberation is more reliable" });
    expect(habitUnderArbitration(0.9, 0).acted).toBe(true);
  });
});

describe("rechecking a familiar choice before pausing instinct", () => {
  function setup() {
    let ready = true, inhibited = false;
    const store = createWorkspace(), habits = createHabits();
    const view = store.viewFor("striatum");
    const target = "nearest:spruce_log";
    const skill = { ...eat, name: "harvest", canRun: (_: null, aim?: string) => ready && aim === target };
    const skills = [skill];
    const s = createPlayerStriatum({ habits, skills, check: decisionChecks(null), inhibited: () => inhibited,
      selection: { ...DEFAULT_SELECTION, habit: { blind: 1 } } });
    const sample = (time: number, count = 0) => fakeState({ self: { inventory: { spruce_log: count },
      demand: [{ item: "spruce_log", count: 12 }] } }, time);
    const key = situationOf(sample(0));
    for (let i = 0; i < 12; i++) habits.won(key, skill.name, { drive: null, urgency: 0.7, aim: "=" + target }, i);
    store.update(sample(100), null);
    const answer = { region: "instinct", layer: 1, action: { skill: skill.name, target }, urgency: 0.7, reason: "practice" };
    s.observe({ candidates: [answer], winner: answer, alongside: [], conflicts: [] }, view);
    let now = 100;
    async function tick(count = 0) {
      store.update(sample(now += 200, count), null);
      const result = await s.region.run(view, new AbortController().signal);
      const paused = (store.signals().habit?.value ?? 0) > 0;
      expect(paused).toBe(result.proposals.length > 0);
      return paused;
    }
    return { tick, view, skills, allow: (value: boolean) => ready = value, inhibit: (value: boolean) => inhibited = value };
  }

  it("releases a vanished source, a cooldown and a satisfied order on the very next tick", async () => {
    const f = setup();
    expect(await f.tick()).toBe(true);
    f.allow(false);
    expect(await f.tick()).toBe(false);
    f.allow(true);
    f.inhibit(true);
    expect(await f.tick()).toBe(false);
    f.inhibit(false);
    expect(await f.tick(12)).toBe(false);
    expect(await f.tick(11)).toBe(true);
    f.skills.pop();
    expect(await f.tick()).toBe(false);
  });

  it("leaves a new objective, restraint or alert to fresh selection and resumes once clear", async () => {
    const f = setup();
    expect(await f.tick()).toBe(true);
    f.view.setGoal({ text: "oak", reason: "", steps: [{ text: "oak", skill: "harvest", target: "nearest:oak_log" }] });
    expect(await f.tick()).toBe(false);
    f.view.setGoal({ text: "wait", reason: "", steps: [], holdBack: ["harvest"] });
    expect(await f.tick()).toBe(false);
    f.view.clearGoal();
    f.view.setSignal("interrupt", 1);
    expect(await f.tick()).toBe(false);
    f.view.setSignal("interrupt", 0);
    expect(await f.tick()).toBe(true);
  });
});
