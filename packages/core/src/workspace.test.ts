import { describe, expect, it } from "vitest";
import { createWorkspace } from "./workspace.js";

describe("clearGoal", () => {
  it("drops the goal", () => {
    const store = createWorkspace();
    store.viewFor("prefrontal").setGoal({ text: "g", steps: [], reason: "" });
    store.viewFor("noradrenaline").clearGoal();
    expect(store.goal()).toBeNull();
  });
});

describe("createWorkspace", () => {
  it("shares read-only maps until publication, including changes within a tick", () => {
    const store = createWorkspace();
    const writer = store.viewFor("brainstem");
    const reader = store.viewFor("instinct");
    writer.setSignal("threat", 0.5);
    const first = reader.signals;
    expect(writer.signals).toBe(first);
    expect(Object.isFrozen(first)).toBe(true);
    expect(Reflect.deleteProperty(first, "threat")).toBe(false);
    // An equal value can have a different source and time.
    reader.setSignal("threat", 0.5);
    expect(first.threat?.source).toBe("brainstem");
    expect(writer.signals.threat?.source).toBe("instinct");
    writer.setSignal("threat", 1);
    expect(reader.signals.threat?.value).toBe(1);
    expect(first.threat?.value).toBe(0.5);
    const input = { oak: 2 };
    writer.setWants(input);
    writer.setDamped(input);
    const { wants, damped } = reader;
    expect(wants).toBe(writer.wants);
    expect(damped).toBe(writer.damped);
    input.oak = 0;
    writer.setDamped({});
    writer.setWants({});
    for (const view of [wants, damped]) {
      expect(Object.isFrozen(view)).toBe(true);
      expect(view).toEqual({ oak: 1 });
    }
    expect(reader.wants).toEqual({});
    expect(reader.damped).toEqual({});
    expect(createWorkspace().viewFor("instinct").signals).toEqual({});
    // The logger owns a separate, writable record.
    delete store.signals().threat;
    expect(reader.signals.threat?.value).toBe(1);
  });

  it("stamps each region's writes with its name", () => {
    const store = createWorkspace();
    store.viewFor("prefrontal").setGoal({ text: "build a shelter", steps: ["gather wood"], reason: "night is coming" });
    store.viewFor("instinct").setSignal("fear", 0.4);

    const reader = store.viewFor("reflex");
    expect(reader.goal).toMatchObject({ text: "build a shelter", setBy: "prefrontal" });
    expect(reader.signals.fear).toMatchObject({ value: 0.4, source: "instinct" });
  });

  it("clamps signals to 0..1", () => {
    const store = createWorkspace();
    store.viewFor("x").setSignal("a", 3);
    store.viewFor("x").setSignal("b", Number.NaN);
    expect(store.signals().a!.value).toBe(1);
    expect(store.signals().b!.value).toBe(0);
  });

  it("keeps the last 20 skill events", () => {
    const store = createWorkspace();
    for (let i = 0; i < 25; i++) store.addEvent({ skill: `s${i}`, type: "started", timestamp: i });
    const events = store.viewFor("x").recentEvents;
    expect(events).toHaveLength(20);
    expect(events[0]!.skill).toBe("s5");
  });

  it("shows the latest state and running skill", () => {
    const store = createWorkspace();
    store.update({ schemaVersion: 1, tick: 3, timestamp: 0, data: {} }, { skill: "eat", target: undefined, startedAt: 0 });
    const view = store.viewFor("x");
    expect(view.state.tick).toBe(3);
    expect(view.current?.skill).toBe("eat");
  });

  it("keeps what each area of the cortex last said; ports left out are emptied", () => {
    const store = createWorkspace();
    const ws = store.viewFor("motor");
    expect(ws.cortex).toEqual({});
    ws.setCortex("motor", { up: { stuck: true }, ask: ["chest"] });
    expect(ws.cortex.motor).toMatchObject({ up: { stuck: true }, feedback: null, ask: ["chest"] });
    ws.setCortex("motor", { feedback: { goal: null } });
    expect(store.cortex().motor).toMatchObject({ up: null, feedback: { goal: null }, ask: [] });
  });

  it("fills in a goal's defaults: steps in full beside their text, plain hold-backs in full, an ordinary priority", () => {
    const ws = createWorkspace().viewFor("prefrontal");
    ws.setGoal({ text: "g", steps: ["look", { text: "walk", skill: "go_to", doneWhen: "within 3 of chest" }], reason: "", holdBack: ["flee", { name: "eat", strength: 2, until: "step" }], stepsDone: 1 });
    expect(ws.goal).toMatchObject({
      steps: ["look", "walk"],
      specs: [{ text: "look" }, { text: "walk", skill: "go_to", doneWhen: "within 3 of chest" }],
      holdBack: [{ name: "flee", strength: 1 }, { name: "eat", strength: 1, until: "step", step: 1 }],
      priority: 0.5,
      protected: false,
      doneWhen: null,
    });
    expect(ws.goal!.holdBack[1]!.since).toBe(ws.goal!.setAt);
  });

  it("finishStep moves the goal on one step and leaves who set it and when alone", () => {
    const ws = createWorkspace().viewFor("prefrontal");
    ws.finishStep();
    ws.setGoal({ text: "g", steps: ["a", "b"], reason: "" });
    const { setAt } = ws.goal!;
    const motor = ws;
    motor.finishStep();
    expect(ws.goal).toMatchObject({ stepsDone: 1, setBy: "prefrontal", setAt });
    expect(ws.goal!.stepDoneAt).not.toBeNull();
    motor.finishStep();
    motor.finishStep();
    expect(ws.goal!.stepsDone).toBe(2);
  });

  it("asks the goal gate only when a goal already stands, and keeps that one when it gives a reason", () => {
    const asked: string[] = [];
    const store = createWorkspace({ goalGate: (offered, standing) => (asked.push(`${offered.text} against ${standing.text}`), offered.text === "weak" ? "too weak" : null) });
    const ws = store.viewFor("x");
    expect(ws.setGoal({ text: "first", steps: [], reason: "" })).toBeUndefined();
    expect(ws.setGoal({ text: "weak", steps: [], reason: "" })).toBe("too weak");
    expect(ws.setGoal({ text: "strong", steps: [], reason: "" })).toBeUndefined();
    expect(asked).toEqual(["weak against first", "strong against first"]);
    expect(store.goal()!.text).toBe("strong");
  });

  it("uses state.timestamp when present for goals, stepDoneAt and surprises, and keeps pre-tick set-aside goals alive", () => {
    const store = createWorkspace({
      goalStack: { depth: 3, asideMostMs: 600_000, place: (offered) => (offered.under ? "aside" : "replace"), finished: () => false },
    });
    const ws = store.viewFor("prefrontal");
    ws.setGoal({ text: "main", steps: ["a"], reason: "" });
    ws.setGoal({ text: "detour", steps: ["b"], reason: "", under: true });
    // First world state arrives with an epoch timestamp: the pre-tick set-aside goal is stamped then, not dropped.
    store.update({ schemaVersion: 1, tick: 1, timestamp: 1_700_000_000_000, data: {} }, null);
    expect(store.goals().map((g) => g.text)).toEqual(["detour", "main"]);
    ws.finishStep();
    expect(ws.goal!.stepDoneAt).toBe(1_700_000_000_000);
    store.viewFor("dopamine").setSurprise("reward", 0);
    expect(ws.surprises.reward).toMatchObject({ value: 0, source: "dopamine", at: 1_700_000_000_000, seq: 1 });
  });

  it("stores frontopolar readings and drops satisfied set-aside goals with goalEvents", () => {
    const store = createWorkspace({
      goalStack: { depth: 3, asideMostMs: 600_000, place: (offered) => (offered.under ? "aside" : "replace"), finished: () => false },
    });
    const ws = store.viewFor("prefrontal");
    ws.setGoal({ text: "gather bread", steps: ["a", "b"], stepsDone: 1, reason: "" });
    ws.setGoal({ text: "craft torch", steps: ["c"], reason: "", under: true });
    store.takeGoalEvents();

    const fp = store.viewFor("frontopolar");
    fp.setFrontopolar({
      overrun: 0.4,
      satisfiedAside: ["gather bread"],
      watchFor: ["wheat"],
      cue: null,
      explore: 0.2,
      note: null,
      deliberate: 0.6,
      reliability: { plan: 0.7, habit: 0.3 },
    });
    expect(ws.frontopolar).toMatchObject({ overrun: 0.4, deliberate: 0.6, watchFor: ["wheat"] });

    const dropped = fp.dropAside((g) => (g.text === "gather bread" ? "finished while set aside" : null));
    expect(dropped).toEqual(["gather bread"]);
    expect(store.goals().map((g) => g.text)).toEqual(["craft torch"]);
    expect(store.takeGoalEvents()).toEqual([
      { what: "dropped", goal: "gather bread", stepsDone: 1, steps: 2, why: "finished while set aside" },
    ]);
  });

  it("stores and defensively clones language readings across ws.language and store.language()", () => {
    const store = createWorkspace();
    const lang = store.viewFor("language");
    const reader = store.viewFor("tpj");

    const frame = {
      speaker: "Ada",
      speechAct: "warn" as const,
      words: ["danger", "zombie", "north"],
      referent: "zombie",
      targetId: "entity:12",
      direction: "north" as const,
      confidence: 0.92,
      at: 5_000,
    };
    const utterance = { text: "careful zombie", speechAct: "warn" as const, targetPeer: "Ada" };
    const reading = {
      comprehended: [frame],
      latest: frame,
      innerSpeech: "watch zombie",
      utterance,
      vocabularySize: 6,
      maxWords: 3,
      note: "Ada warned of zombie (north)",
      line: "heard Ada (warn zombie north); inner: \"watch zombie\"; say: \"careful zombie\"",
    };

    lang.setLanguage(reading);
    frame.words.push("mutated");
    reading.comprehended.push({ ...frame, speaker: "Ghost" });
    utterance.text = "mutated";

    expect(reader.language).toMatchObject({
      comprehended: [{ speaker: "Ada", words: ["danger", "zombie", "north"] }],
      latest: { speaker: "Ada", words: ["danger", "zombie", "north"] },
      innerSpeech: "watch zombie",
      utterance: { text: "careful zombie", speechAct: "warn", targetPeer: "Ada" },
      vocabularySize: 6,
      maxWords: 3,
    });
    expect(store.language()).toEqual(reader.language);

    lang.setLanguage(null);
    expect(reader.language).toBeNull();
    expect(store.language()).toBeNull();
  });
});
