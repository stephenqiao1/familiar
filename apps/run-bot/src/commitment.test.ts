import type { RegionLog, State } from "@familiar/contracts";
import { createPositionProgress } from "@familiar/minecraft-brain";
import { createInstinctRegion } from "@familiar/region-instinct";
import { createBrainLoop, createWorkspace } from "@familiar/core";
import { compactTick } from "./tick-log.js";
import { SCHEMA_VERSION } from "@familiar/minecraft";
import { describe, expect, it, vi } from "vitest";
import { committedDecision, materialDecision, type MaterialLeg, sameWork, searchDecision } from "./commitment.js";

const target = "pos:8,64,0";
const action = { skill: "harvest", target };
const run = { ...action, startedAt: 1200 };
const motor: RegionLog = { region: "motor", layer: 1, ms: 0, proposals: [{ action, urgency: 0.7, reason: "goal" }] };
const escape: RegionLog = { region: "reflex", layer: 0, ms: 0, proposals: [{ action: { skill: "flee" }, urgency: 0.8, reason: "danger" }] };

function scene(timestamp: number, self = {}, nearby = {}): State {
  return {
    schemaVersion: SCHEMA_VERSION, tick: timestamp / 500, timestamp,
    data: {
      self: { inventory: {}, health: 20, air: 20, food: 20, locomotion: { stuck: false }, ...self },
      current: { ...action, secondsRunning: 1 },
      nearby: { blocks: [], hazards: [], mobs: [], sudden: [], ...nearby },
    },
  };
}
function working() {
  const store = createWorkspace();
  const ws = store.viewFor("prefrontal");
  store.update(scene(1000), null);
  ws.setGoal({ text: "Gather", reason: "", steps: [{ ...action, text: "collect" }] });
  const before = scene(1500);
  store.update(scene(2000), run);
  return { store, ws, before };
}

describe("committed action", () => {
  it("requires current motor support, a live executor and no conflicting protective proposal", () => {
    const { ws, before } = working();
    let live: typeof run | null = run;
    const gate = committedDecision(ws, before, () => live)!;
    expect(gate.skip([])).toBe(false);
    expect(gate.skip([motor, escape])).toBe(false);
    expect(gate.skip([motor])).toBe(true);
    live = null;
    expect(gate.skip([motor])).toBe(false);
  });

  it("rechecks the goal after local processing and respects speech, hazards and changes", () => {
    const { store, ws, before } = working();
    const gate = committedDecision(ws, before, () => run)!;
    for (const next of [
      scene(2000, { health: 19 }), scene(2000, { air: 10 }), scene(2000, { inventory: { oak_log: 1 } }),
      scene(2000, { displaced: true }), scene(2000, { locomotion: { stuck: true } }),
      scene(2000, {}, { spoken: [{ text: "help" }] }), scene(2000, {}, { mobs: [{ hostile: true }] }),
    ]) {
      store.update(next, run);
      expect(committedDecision(ws, before, () => run)).toBeNull();
    }
    store.update(scene(2000), run);
    ws.finishStep();
    expect(gate.skip([motor])).toBe(false);
  });

  it("compares the resolved primitive and its goal, never just the routine name", () => {
    const { ws } = working();
    const step = { primitive: "harvest", target };
    const active = { step, goal: ws.goal, since: 1300 };
    const first = { primitive: "harvest", target: "nearest:log" };
    expect(sameWork(active, ws.goal, first, target)).toBe(true);
    expect(sameWork(active, ws.goal, first, "pos:9,64,0")).toBe(false);
    expect(sameWork(active, ws.goal, { primitive: "go_to" }, target)).toBe(false);
    expect(sameWork(active, ws.goal, first, undefined)).toBe(false);
    ws.finishStep();
    expect(sameWork(active, ws.goal, first, target)).toBe(false);
  });
});

it("omits a real decision request on approach and immediately resumes for a threat or a stall", async () => {
  vi.useFakeTimers();
  try {
    const { store } = working();
    const decide = vi.fn(async () => []);
    const instinct = createInstinctRegion({ engine: { name: "test", decide }, questions: () => [] });
    const update = createPositionProgress();
    const actions: string[] = [];
    let previous: State | undefined;
    let tick = 0;
    const loop = createBrainLoop({
      workspace: store,
      getState: () => scene(2000 + tick * 500, { position: { x: Math.min(++tick, 3), y: 64, z: 0 } }),
      regions: [
        { name: "motor", everyMs: 0, layer: 1, run: () => motor },
        { name: "reflex", everyMs: 0, layer: 0, run: () => tick === 3 ? escape : { proposals: [] } },
        instinct,
      ],
      current: () => run,
      arbiter: { name: "test", pick: candidates => candidates.sort((a, b) => b.urgency - a.urgency)[0] ?? null },
      deferDecision(ws) {
        const last = previous;
        previous = ws.state;
        return last && update(last, ws.state, ws.current) ? committedDecision(ws, last, () => run) : null;
      },
      onAction: choice => { if ("skill" in choice) actions.push(choice.skill); },
      logger: { log() {} },
    });
    loop.start();
    await vi.advanceTimersByTimeAsync(1000);
    expect(decide).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    await loop.stop();
    expect(decide).toHaveBeenCalledTimes(3);
    expect(actions).toEqual(["harvest", "harvest", "flee", "harvest"]);
  } finally {
    vi.useRealTimers();
  }
});

describe("named search", () => {
  it("samples periodically and cancels omission on a new leg, discovery, or competing delivery", () => {
    const { store, ws } = working();
    const action = { skill: "look_for", target: "nearest:chest" };
    const active = { ...action, startedAt: 2300 };
    ws.setGoal({ text: "search", reason: "", steps: [{ ...action, text: "go" }] });
    const state = (n: number) => {
      const obs = scene(n);
      obs.data.current = { ...action, secondsRunning: 1 };
      return obs;
    };
    const earlier = state(2500);
    store.update(state(3000), active);
    const vote = { ...motor, proposals: [{ action, urgency: 0.5, reason: "search" }] };
    let found = false;
    const leg = { target: "pos:8,64,0", startedAt: 2350, found: () => found };
    let live = leg;
    const check = (mode: string, last = 2500) => searchDecision(ws, earlier, () => active, leg, () => live, last, mode);
    expect(check("off")).toBeNull();
    expect(check("skip", 1000)).toBeNull();
    expect(check("shadow")).toMatchObject({ shadow: "searchCandidate" });
    const decision = check("skip")!;
    expect(decision.skip([vote])).toBe(true);
    expect(decision.skip([vote, { ...escape, layer: 1, region: "obligation" }])).toBe(false);
    found = true;
    expect(decision.skip([vote])).toBe(false);
    found = false;
    live = { ...leg };
    expect(decision.skip([vote])).toBe(false);
  });
});

describe.each(["harvest", "collect_drops"])("%s decisions", skill => {
  const target = skill === "harvest" ? "nearest:spruce_log" : "item:spruce_log";
  const action = { skill, target };
  const active = { ...action, startedAt: 1200 };
  const vote = { ...motor, proposals: [{ action, urgency: 0.6, reason: "work" }] };
  function setup(planned = true) {
    const store = createWorkspace(), ws = store.viewFor("prefrontal");
    const state = (time: number, self = {}, nearby = {}) => {
      const obs = scene(time, self, nearby);
      obs.data.current = { ...action, secondsRunning: 1 };
      return obs;
    };
    store.update(state(1000), null);
    if (planned) ws.setGoal({ text: "gather", reason: "", steps: [{ ...action, text: "gather" }] });
    const before = state(1500);
    store.update(state(2000), active);
    const leg: MaterialLeg = { target: "pos:6,64,0", phase: skill === "harvest" ? "approach" : "pickup", startedAt: 1234, live: () => true };
    let current: MaterialLeg | undefined = leg;
    const check = (mode = "skip", moving = true, last = 1500) =>
      materialDecision(ws, before, () => active, leg, () => current, moving, last, mode);
    return { ws, store, state, check, leg, clear: () => { current = undefined; } };
  }

  it("rechecks equivalent physical targets before skipping a material decision", () => {
    const { ws, store, state, leg } = setup();
    const alias = { skill, target: skill === "harvest" ? "pos:6,64,0" : "entity:8" };
    store.update(state(1000), null);
    ws.setGoal({ text: "collect", reason: "", steps: [{ ...alias, text: "take it" }] });
    store.update(state(2000), active);
    let stillSame = true;
    const gate = materialDecision(ws, state(1500), () => active, leg, () => leg, true, 1500, "skip",
      candidate => stillSame && "skill" in candidate && candidate.target === alias.target);
    const support = { ...motor, proposals: [{ action: alias, urgency: 0.6, reason: "plan" }] };
    expect(gate?.skip([support])).toBe(true);
    expect(gate?.skip([support, escape])).toBe(false);
    stillSame = false;
    expect(gate?.skip([support])).toBe(false);
  });

  it("requires progress on the same live target, local support and a recent model call", () => {
    const { check, clear, leg } = setup();
    expect(check("off")).toBeNull();
    expect(check("skip", false)).toBeNull();
    expect(check("skip", true, 0)).toBeNull();
    expect(check("shadow")).toMatchObject({ shadow: "materialCandidate" });
    const gate = check()!;
    expect(gate).toMatchObject({ marker: "materialSkip" });
    expect(gate.skip([])).toBe(false);
    expect(gate.skip([vote])).toBe(true);
    expect(gate.skip([vote, escape])).toBe(false);
    expect(gate.skip([vote, { ...escape, layer: 1, region: "obligation" }])).toBe(false);
    leg.live = () => false;
    expect(gate.skip([vote])).toBe(false);
    leg.live = () => true;
    clear();
    expect(gate.skip([vote])).toBe(false);
    leg.startedAt = 1600;
    expect(check()).toBeNull();
  });

  it.each([["shadow", true], ["skip", true], ["shadow", false], ["skip", false]] as const)("records %s decisions with plan support %s and calls immediately on help", async (mode, planned) => {
    vi.useFakeTimers();
    try {
      const { store, state, leg } = setup(planned);
      const decide = vi.fn(async () => []);
      const instinct = createInstinctRegion({ engine: { name: "test", decide }, questions: () => [] });
      const traces: Array<RegionLog["trace"]> = [];
      let prior: State | undefined;
      let tick = 0;
      const loop = createBrainLoop({
        workspace: store,
        getState: () => state(2000 + tick++ * 500, {}, tick === 3 ? { spoken: [{ text: "help" }] } : {}),
        current: () => active,
        regions: planned ? [{ name: "motor", everyMs: 0, layer: 1, run: () => vote }, instinct] : [instinct],
        arbiter: { name: "test", pick: candidates => candidates[0] ?? null },
        deferDecision(view) {
          const last = prior;
          prior = view.state;
          return last ? materialDecision(view, last, () => active, leg, () => leg, true, 2000, mode,
            undefined, { requested: () => !planned }) : null;
        },
        onAction() {},
        logger: { log(entry) { traces.push(compactTick(entry).regions.find(r => r.region === "instinct")?.trace); } },
      });
      loop.start();
      await vi.advanceTimersByTimeAsync(1500);
      await loop.stop();
      expect(decide).toHaveBeenCalledTimes(mode === "skip" ? 2 : 3);
      expect(traces[1]).toMatchObject(mode === "skip"
        ? { skipped: "committed action", materialSkip: true }
        : { engine: "test", materialCandidate: true });
      expect(traces[2]?.engine).toBe("test");
      expect(traces[2]?.materialCandidate).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it("wakes for players, speech, changes to demand, injury, inventory and stalled travel", () => {
    const { check, store, state, ws } = setup();
    for (const obs of [
      state(2000, {}, { players: [{ dist: 7 }] }), state(2000, {}, { spoken: [{ text: "help" }] }),
      state(2000, {}, { heard: [{ type: "creature" }] }), state(2000, {}, { heard: [{ type: "shot" }] }),
      state(2000, { demand: [{ item: "log", count: 1 }] }), state(2000, { health: 17 }),
      state(2000, { air: 18 }), state(2000, { inWater: true }), state(2000, { food: 19 }),
      state(2000, { inventory: { spruce_log: 1 } }), state(2000, { heldItem: "axe" }),
      state(2000, { locomotion: { stuck: true } }), state(2000, {}, { hazards: [{ type: "drop" }] }),
      state(2000, {}, { mobs: [{ hostile: true }] }),
    ]) {
      store.update(obs, active);
      expect(check()).toBeNull();
    }
    store.update(state(2000), active);
    const gate = check()!;
    ws.finishStep();
    expect(gate.skip([vote])).toBe(false);
  });
  if (skill === "harvest") it("allows a bounded dig without walking only while the dig is live", () => {
    const { leg, check } = setup();
    leg.phase = "dig";
    const gate = check("skip", false)!;
    expect(gate.skip([vote])).toBe(true);
    leg.live = () => false;
    expect(gate.skip([vote])).toBe(false);
  });
});

describe("commitment from verified demand", () => {
  const leg: MaterialLeg = { phase: "approach", target, subject: target, item: "spruce_log", live: () => true, startedAt: 1250 };

  it("accepts a live cut between observations only within the same verified harvest", () => {
    const { ws, before, store } = working();
    let digging = true, needed = true;
    const cut: MaterialLeg = { ...leg, phase: "dig", startedAt: 1700, live: () => digging };
    const check = (operation = cut) => materialDecision(ws, before, () => run, operation, () => operation,
      true, 1500, "shadow", undefined, { requested: live => !live || needed });
    const gate = check()!;
    expect(gate.skip([])).toBe(true);
    expect(check({ ...cut, phase: "approach" })).toBeNull();
    expect(check({ ...cut, subject: undefined })).toBeNull();
    expect(check({ ...cut, startedAt: 2000 })).toBeNull();
    digging = false;
    expect(gate.skip([motor])).toBe(false);
    digging = true;
    needed = false;
    expect(gate.skip([motor])).toBe(false);
    needed = true;
    store.update(scene(2000), { ...run, startedAt: 1600 });
    expect(check()).toBeNull();
    store.update(scene(2000, {}, { players: [{ dist: 4 }] }), run);
    expect(check()).toBeNull();
  });

  it("keeps additional positional approaches in shadow and rechecks intent, priority and danger", () => {
    const store = createWorkspace(), ws = store.viewFor("arbiter");
    const before = scene(1500);
    store.update(scene(2000), run);
    let pending = false, needed = true, reason = "";
    const check = (mode = "shadow", moving = true, last = 1500) =>
      materialDecision(ws, before, () => run, leg, () => leg, moving, last, mode, undefined, {
        requested: () => needed, pending: () => pending, report: why => { reason = why; },
      }, true);
    expect(check("off")).toBeNull();
    expect(check("shadow", false)).toBeNull();
    expect(reason).toBe("no-progress");
    expect(check("skip", true, 0)).toBeNull();
    expect(reason).toBe("heartbeat");
    expect(check()).toMatchObject({ shadow: "materialCandidate" });
    const gate = check("skip")!;
    expect(gate).toMatchObject({ marker: "materialSkip" });
    expect(gate.skip([])).toBe(true);
    expect(reason).toBe("demand");
    expect(gate.skip([escape])).toBe(false);
    expect(gate.skip([{ ...escape, region: "motor", layer: 1 }])).toBe(false);
    expect(reason).toBe("competing-action");
    pending = true;
    expect(gate.skip([])).toBe(false);
    expect(reason).toBe("obligation");
    pending = false;
    needed = false;
    expect(gate.skip([])).toBe(false);
    expect(check()).toBeNull();
    expect(reason).toBe("no-intent");
    needed = true;
    ws.setGoal({ text: "help", reason: "", steps: ["go"] });
    expect(gate.skip([])).toBe(false);
    expect(reason).toBe("goal-changed");
  });

  it("respects an explicit competing step even if the current item is wanted", () => {
    const { ws, store, before } = working();
    store.update(scene(1000), null);
    ws.setGoal({ text: "eat", reason: "", steps: [{ skill: "eat", text: "eat" }] });
    store.update(scene(2000), run);
    const report = vi.fn();
    expect(materialDecision(ws, before, () => run, leg, () => leg, true, 1500, "skip",
      undefined, { requested: () => true, report })).toBeNull();
    expect(report).toHaveBeenCalledWith("other-step");
  });

  it("keeps planned movement independent of the mode but counts extra matches separately", () => {
    const { ws, before } = working();
    let reason = "";
    const check = (mode: string) => materialDecision(ws, before, () => run, leg, () => leg, true, 1500, mode,
      undefined, { requested: () => true, report: why => { reason = why; } }, true)!;
    expect(check("off").skip([motor])).toBe(true);
    expect(check("off").skip([])).toBe(false);
    expect(check("shadow").skip([])).toBe(false);
    expect(reason).toBe("demand-shadow");
    const gate = check("skip");
    expect(gate.skip([])).toBe(true);
    expect(gate).toMatchObject({ marker: "materialSkip" });
    expect(gate.skip([escape])).toBe(false);
  });

  it("accepts a confirmed change alone and wakes for other changes at the same location", () => {
    const store = createWorkspace(), ws = store.viewFor("arbiter");
    let confirmed = true;
    const check = (...changes: string[]) => {
      store.update(scene(2000, {}, { sudden: changes.map(what => ({ id: target, what })) }), run);
      return materialDecision(ws, scene(1500), () => run, leg, () => leg, true, 1500, "shadow", undefined,
        { requested: () => true, expected: id => confirmed && id === target });
    };
    expect(check("changed", "appeared")).toBeNull();
    const gate = check("changed")!;
    expect(gate.skip([])).toBe(true);
    confirmed = false;
    expect(gate.skip([])).toBe(false);
  });

  it.each(["look_for", "collect_drops"])("checks the active %s leg without requiring a planner", skill => {
    const store = createWorkspace(), ws = store.viewFor("arbiter");
    const active = { skill, target: skill === "look_for" ? "nearest:spruce_log" : "item:spruce_log", startedAt: 1200 };
    const before = scene(1500), after = scene(2000);
    before.data.current = after.data.current = active;
    store.update(after, active);
    let ended = false;
    const checks = { requested: () => true };
    const waypoint = { target, startedAt: 1250, found: () => ended };
    const pickup: MaterialLeg = { ...leg, phase: "pickup", live: () => !ended };
    const gate = skill === "look_for"
      ? searchDecision(ws, before, () => active, waypoint, () => waypoint, 1500, "shadow", checks)
      : materialDecision(ws, before, () => active, pickup, () => pickup, true, 1500, "shadow", undefined, checks);
    expect(gate?.skip([])).toBe(true);
    ended = true;
    expect(gate?.skip([])).toBe(false);
  });
});
