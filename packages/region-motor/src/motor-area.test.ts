import { describe, expect, it } from "vitest";
import type { GoalOffer, Region, SkillEvent, Step } from "@familiar/contracts";
import { createWorkspace } from "@familiar/core";
import { areaRegions, createConditions, type ConditionKind } from "@familiar/neocortex";
import { createMotorArea, TOWARD_MOST_MS, type MotorOptions } from "./motor-area.js";
import { UNLEARNED_MS } from "./step-run.js";

const signal = new AbortController().signal;
const LADDER = ["instinct", "motor", "prefrontal"];
/** "has <key>": true while the state's data has that key. */
const has: ConditionKind = { form: "has <key>", read: (text) => ((key) => (key ? (ws) => key in ws.state.data : null))(/^has (\w+)$/.exec(text)?.[1]) };
const conditions = createConditions([has]);

/** The motor area on a workspace of its own, with a goal held above it. */
function setUp(steps: (string | Step)[], more: Partial<MotorOptions> = {}, goal: Partial<GoalOffer> = {}) {
  const store = createWorkspace();
  const [motor] = areaRegions(createMotorArea({ strength: 1, parse: conditions.parse, skillProblem: (skill) => (skill === "nonsense" ? "not one of the listed abilities" : null), canStart: () => true, ...more }), LADDER) as [Region];
  const top = store.viewFor("prefrontal");
  top.setGoal({ text: "g", steps, reason: "", ...goal });
  let ms = 1000;
  /** One tick `afterMs` later, in a world whose data is `data`. The goal above is said again first, as the prefrontal cortex does. */
  let running: { skill: string; target?: string; startedAt: number } | null = null;
  async function tick(data: Record<string, unknown> = {}, afterMs = 500) {
    ms += afterMs;
    store.update({ schemaVersion: 1, tick: 0, timestamp: ms, data }, running && { ...running, target: running.target });
    top.setCortex("prefrontal", { feedback: { goal: store.goal() } });
    const out = await motor.run(store.viewFor("motor"), signal);
    return { proposals: out.proposals, trace: out.trace as Record<string, any>, ports: store.cortex().motor! };
  }
  const event = (skill: string, type: SkillEvent["type"], reason?: string, target?: string) => store.addEvent({ skill, type, timestamp: ms + 1, ...(reason ? { reason } : {}), ...(target ? { target } : {}) });
  /** The skill starts running now (or, with null, nothing runs any more). */
  const run = (skill: string | null, target?: string) => void (running = skill === null ? null : { skill, ...(target ? { target } : {}), startedAt: ms });
  return { store, tick, event, run, now: () => ms };
}

describe("the motor area", () => {
  it("a step with a skill becomes an ordinary proposal worth the goal's priority", async () => {
    const m = setUp([{ text: "walk to the chest", skill: "go_to", target: "pos:1,2,3", doneWhen: "has chest" }]);
    const { proposals, ports } = await m.tick();
    expect(proposals).toEqual([{ action: { skill: "go_to", target: "pos:1,2,3" }, urgency: 0.5, reason: "step 1 of the goal: walk to the chest" }]);
    expect(ports.up).toEqual({ step: 0, as: "skill" });
    // The area below is given the goal, and no step to attend to: the motor area has it in hand.
    expect(ports.feedback).toMatchObject({ goal: { text: "g" }, step: null });
    const urgent = setUp([{ text: "walk", skill: "go_to", doneWhen: "has chest" }], { strength: 0.5, weightOf: () => 0.5 }, { priority: 0.8 });
    expect((await urgent.tick()).proposals[0]!.urgency).toBeCloseTo(0.2);
    // Whatever the priority, it is never worth more than instinct's surest choice: full urgency is the reflexes' alone.
    const most = setUp([{ text: "walk", skill: "go_to", doneWhen: "has chest" }], {}, { priority: 1 });
    expect((await most.tick()).proposals[0]!.urgency).toBe(0.8);
  });

  it("a step with no skill becomes the focus of the area below", async () => {
    const m = setUp([{ text: "find a chest", doneWhen: "has chest" }]);
    const { proposals, ports } = await m.tick();
    expect(proposals).toEqual([]);
    expect(ports.feedback).toMatchObject({ goal: { text: "g" }, step: { index: 0, text: "find a chest" } });
    expect(ports.up).toEqual({ step: 0, as: "focus" });
  });

  it("the tick its done-when comes true the step is finished, and the next one is under way", async () => {
    const m = setUp([{ text: "walk", skill: "go_to", doneWhen: "has chest" }, { text: "eat", skill: "eat", doneWhen: "has fed" }, { text: "rest", doneWhen: "has rested" }]);
    expect((await m.tick()).trace.advanced).toBeUndefined();
    const arrived = await m.tick({ chest: 1 });
    expect(arrived.trace.advanced).toEqual({ step: 0, why: "done when: has chest" });
    expect(m.store.goal()).toMatchObject({ stepsDone: 1, setBy: "prefrontal" });
    expect(m.store.goal()!.stepDoneAt).toBe(m.now());
    // The same tick already proposes the next step's skill.
    expect(arrived.proposals.map((p) => p.action)).toEqual([{ skill: "eat" }]);
    // Two conditions true at once: one step a tick.
    const fed = await m.tick({ fed: 1, rested: 1 });
    expect(m.store.goal()!.stepsDone).toBe(2);
    expect(fed.ports.feedback).toMatchObject({ step: { index: 2, text: "rest" } });
    await m.tick({ fed: 1, rested: 1 });
    expect(m.store.goal()!.stepsDone).toBe(3);
    // Nothing left to do: the goal passes down and nothing is proposed.
    expect(await m.tick()).toMatchObject({ proposals: [], ports: { up: { step: null } } });
  });

  it("a step whose done-when is not understood, or missing, is left as words: nothing is proposed or passed on, and the trace says so", async () => {
    const m = setUp([{ text: "walk", skill: "go_to", doneWhen: "when it feels right" }]);
    const { proposals, ports, trace } = await m.tick();
    expect(proposals).toEqual([]);
    expect(trace.unread).toEqual({ doneWhen: "when it feels right" });
    expect(ports).toMatchObject({ up: { step: 0, as: "words" }, feedback: { goal: { text: "g" } } });
    expect(ports.feedback?.step).toBeUndefined();
    const plain = setUp(["walk about"]);
    expect((await plain.tick()).ports).toMatchObject({ up: { step: 0, as: "words" } });
    expect(plain.store.goal()!.stepsDone).toBe(0);
  });

  it("a step with no done-when on a skill that ends on its own is finished when the skill ends done: its own run, not one at another target", async () => {
    const m = setUp([{ text: "try things", skill: "tinker", target: "table" }, { text: "eat", skill: "eat", doneWhen: "has fed" }], { endsItself: (skill) => skill === "tinker" });
    const first = await m.tick();
    expect(first.proposals.map((p) => p.action)).toEqual([{ skill: "tinker", target: "table" }]);
    expect(first.ports.up).not.toMatchObject({ as: "words" });
    // The same skill ending at another target is not this step's end; a failure is not either.
    m.event("tinker", "done", undefined, "bench");
    m.event("tinker", "failed", "no parts", "table");
    await m.tick();
    expect(m.store.goal()!.stepsDone).toBe(0);
    m.event("tinker", "done", undefined, "table");
    const ended = await m.tick();
    expect(ended.trace.advanced).toEqual({ step: 0, why: "done when: tinker done" });
    expect(m.store.goal()!.stepsDone).toBe(1);
    // A skill that does not end on its own is words with no done-when, as before.
    const idle = setUp([{ text: "wait", skill: "idle" }], { endsItself: (skill) => skill === "tinker" });
    expect((await idle.tick()).ports).toMatchObject({ up: { step: 0, as: "words" } });
  });

  it("a step whose skill cannot start is worked toward, not waited on; what is done toward it fails as the step's own and never finishes it", async () => {
    let able = false;
    const m = setUp([{ text: "hunt", skill: "forage" }], { endsItself: () => true, canStart: () => able, towards: () => ({ skill: "look_for", target: "nearest:pig" }), blockedWhy: () => "nothing in reach" });
    const first = await m.tick();
    expect(first.proposals.map((p) => p.action)).toEqual([{ skill: "look_for", target: "nearest:pig" }]);
    expect(first.trace.toward).toBe("look_for nearest:pig");
    expect(first.trace.stuck).toBeUndefined();
    // Past the grace a step that cannot start is given: it is being worked toward.
    expect((await m.tick({}, 30_000)).trace.stuck).toBeUndefined();
    // Looked and found nothing: the step is stuck, and says what was tried.
    m.event("look_for", "failed", "looked over 90 blocks and saw no pig", "nearest:pig");
    expect((await m.tick()).trace.stuck).toMatchObject({ why: "forage cannot start (tried look_for nearest:pig: looked over 90 blocks and saw no pig)" });
    // Looking ended done and still it cannot start, with no other way: the step is not finished by that; it is stuck.
    const seen = setUp([{ text: "hunt", skill: "forage" }], { endsItself: () => true, canStart: () => false, towards: () => ({ skill: "look_for", target: "nearest:pig" }) });
    await seen.tick();
    seen.event("look_for", "done", undefined, "nearest:pig");
    expect((await seen.tick()).trace.stuck.why).toBe("forage cannot start (did look_for nearest:pig, and forage still cannot start)");
    expect(seen.store.goal()!.stepsDone).toBe(0);
    // Worked toward for too long with nothing to show: stuck as well.
    const long = setUp([{ text: "hunt", skill: "forage" }], { endsItself: () => true, canStart: () => false, towards: () => ({ skill: "look_for" }) });
    await long.tick();
    expect((await long.tick({}, TOWARD_MOST_MS + 1000)).trace.stuck.why).toMatch(/^forage cannot start \(\d+ s of look_for did not make it able to\)$/);
    // Once it can start, the step's own skill is proposed.
    const found = setUp([{ text: "hunt", skill: "forage" }], { endsItself: () => true, canStart: () => able, towards: () => ({ skill: "look_for" }) });
    await found.tick();
    able = true;
    expect((await found.tick()).proposals.map((p) => p.action)).toEqual([{ skill: "forage" }]);
  });

  it("working toward a step is a ladder: a way that ends without making it able is crossed off and the next is asked for", async () => {
    const ways = [{ skill: "go_to", target: "nearest:oak_log" }, { skill: "look_for" }];
    const m = setUp([{ text: "cut wood", skill: "harvest", target: "nearest:oak_log", doneWhen: "has wood" }], {
      canStart: () => false,
      towards: (_s, _t, _ws, tried) => ways.find((w) => !tried.includes(`${w.skill}${w.target ? ` ${w.target}` : ""}`)) ?? null,
    });
    expect((await m.tick()).trace.toward).toBe("go_to nearest:oak_log");
    // Gone to, and still it cannot start: the next way.
    m.event("go_to", "done", undefined, "nearest:oak_log");
    expect((await m.tick()).trace.toward).toBe("look_for");
    // A way that was done changed something: what was crossed off before it may be tried again.
    m.event("look_for", "done");
    expect((await m.tick()).trace.toward).toBe("go_to nearest:oak_log");
    // That fails too: no way is left, and the step says all that was tried.
    m.event("go_to", "failed", "no route", "nearest:oak_log");
    expect((await m.tick()).trace.stuck.why).toBe("harvest cannot start (did look_for, and harvest still cannot start; tried go_to nearest:oak_log: no route)");
  });

  it("a way toward a step that is under way is kept until it ends, whatever would be answered afresh", async () => {
    let way: { skill: string; target?: string } = { skill: "harvest", target: "nearest:iron_ore" };
    const m = setUp([{ text: "make a sword", skill: "craft_item", target: "item:stone_sword", doneWhen: "has sword" }], { canStart: () => false, towards: () => way });
    expect((await m.tick()).trace.toward).toBe("harvest nearest:iron_ore");
    m.run("harvest", "nearest:iron_ore");
    way = { skill: "look_for", target: "nearest:iron_ore" };
    expect((await m.tick()).trace.toward).toBe("harvest nearest:iron_ore");
    // It ended: the way is asked for afresh.
    m.run(null);
    expect((await m.tick()).trace.toward).toBe("look_for nearest:iron_ore");
  });

  it("a step given up while it was being worked toward says so, and why it could not start", async () => {
    const m = setUp([{ text: "make torches", skill: "craft_item", doneWhen: "has torch", giveUpWhen: "has far" }], { canStart: () => false, towards: () => ({ skill: "look_for", target: "nearest:coal" }), blockedWhy: () => "needs 1 coal" });
    await m.tick();
    expect((await m.tick({ far: true })).trace.stuck.why).toBe("give up when: has far, which came true while doing look_for nearest:coal toward it (craft_item cannot start: needs 1 coal)");
  });

  it("a skill the planner was not shown is not proposed: the step becomes the focus instead", async () => {
    const m = setUp([{ text: "do it", skill: "nonsense", doneWhen: "has chest" }]);
    const { proposals, ports, trace } = await m.tick();
    expect(proposals).toEqual([]);
    expect(trace.skillProblem).toBe("nonsense: not one of the listed abilities");
    expect(ports.feedback).toMatchObject({ step: { index: 0 } });
  });

  it("stuck when its give-up-when is true", async () => {
    const m = setUp([{ text: "walk", skill: "go_to", doneWhen: "has chest", giveUpWhen: "has night" }]);
    expect((await m.tick()).ports.up).toEqual({ step: 0, as: "skill" });
    const { ports, trace } = await m.tick({ night: 1 });
    expect(trace.stuck).toEqual({ step: 0, why: "give up when: has night" });
    expect(ports.up).toMatchObject({ stuck: { step: 0, text: "walk", why: "give up when: has night", at: m.now() } });
  });

  it("a give-up-when that is true as the step begins gives nothing up: it counts once it has passed and comes true again", async () => {
    const m = setUp([{ text: "walk", skill: "go_to", doneWhen: "has chest", giveUpWhen: "has night" }]);
    // Night already: that is how things stood when the step was planned. The step goes ahead.
    for (let i = 0; i < 5; i++) {
      const { proposals, ports, trace } = await m.tick({ night: 1 }, 10_000);
      expect(proposals).toHaveLength(1);
      expect(ports.up).toEqual({ step: 0, as: "skill" });
      expect(trace.notArmed).toEqual({ giveUpWhen: "has night" });
    }
    // Day comes, then night again: now it is something that happened to the step.
    expect((await m.tick()).trace.notArmed).toBeUndefined();
    expect((await m.tick({ night: 1 })).trace.stuck).toEqual({ step: 0, why: "give up when: has night" });
    // And it stays armed through the report: half a minute on, still night, it is reported again.
    expect((await m.tick({ night: 1 }, 31_000)).trace.stuck).toEqual({ step: 0, why: "give up when: has night" });
  });

  it("stuck when its skill has failed three times, and backs off between pre-launch failures", async () => {
    const m = setUp([{ text: "walk", skill: "go_to", doneWhen: "has chest" }]);
    await m.tick();
    for (const [i, reason] of ["no path", "no path"].entries()) {
      m.event("go_to", "failed", reason);
      m.event("eat", "failed");
      // Immediately after a pre-launch failure (no "started" event), retryIn holds the proposal back.
      expect((await m.tick({}, 200)).proposals).toEqual([]);
      const ready = await m.tick({}, 1000 * (i + 1));
      expect(ready.ports.up).toEqual({ step: 0, as: "skill" });
      expect(ready.proposals).toHaveLength(1);
    }
    m.event("go_to", "failed", "blocked");
    expect((await m.tick()).ports.up).toMatchObject({ stuck: { why: "go_to failed 3 times (blocked)" } });
  });

  it("stuck when its skill has run three times its usual time, counted from when it started", async () => {
    const m = setUp([{ text: "walk", skill: "go_to", doneWhen: "has chest" }], { usualMs: () => 2000 });
    await m.tick();
    await m.tick({}, 3000);
    m.run("go_to");
    expect((await m.tick({}, 5900)).ports.up).toEqual({ step: 0, as: "skill" });
    expect((await m.tick({}, 200)).ports.up).toMatchObject({ stuck: { why: "go_to has run 6 s, over 3 times its usual 2 s" } });
  });

  it("its skill running at another target is not the step under way: it goes on being offered, and that run's time and failures are not its own", async () => {
    const m = setUp([{ text: "walk", skill: "go_to", target: "pos:1,2,3", doneWhen: "has chest" }], { usualMs: () => 2000 });
    await m.tick();
    // Another region's go_to, aimed elsewhere, runs and fails: none of it is the step's.
    m.run("go_to", "pos:9,9,9");
    for (let i = 0; i < 3; i++) m.event("go_to", "failed", "no way there", "pos:9,9,9");
    const other = await m.tick({}, 5000);
    expect(other.proposals).toMatchObject([{ action: { skill: "go_to", target: "pos:1,2,3" } }]);
    expect(other.ports.up).toEqual({ step: 0, as: "skill" });
    // Not having got to run at all, for three times its usual time, is what is wrong.
    expect((await m.tick({}, 1500)).ports.up).toMatchObject({ stuck: { why: "go_to has not got to run for 7 s" } });
    // Its own run is timed from when that started.
    m.run("go_to", "pos:1,2,3");
    expect((await m.tick({}, 500)).ports.up).toMatchObject({ step: 0, as: "skill" });
  });

  it("a skill that only rests is not judged by time while it runs, however long the wait; any other is, at 30 s while nothing is learned", async () => {
    const m = setUp([{ text: "wait", skill: "idle", doneWhen: "has night" }], { rests: (skill) => skill === "idle" });
    await m.tick();
    m.run("idle");
    expect((await m.tick({}, 3_600_000)).ports.up).toEqual({ step: 0, as: "skill" });
    const walk = setUp([{ text: "walk", skill: "go_to", doneWhen: "has chest" }], { rests: (skill) => skill === "idle" });
    await walk.tick();
    walk.run("go_to");
    expect((await walk.tick({}, 3 * UNLEARNED_MS - 1000)).ports.up).toEqual({ step: 0, as: "skill" });
    expect((await walk.tick({}, 2000)).ports.up).toMatchObject({ stuck: { why: "go_to has run 91 s, over 3 times its usual 30 s" } });
  });

  it("stuck when its skill has not got to run at all for three times its usual time (30 s while none is learned)", async () => {
    const m = setUp([{ text: "walk", skill: "go_to", doneWhen: "has chest" }], { canStart: () => false });
    await m.tick();
    expect((await m.tick({}, 3 * UNLEARNED_MS - 1000)).ports.up).toEqual({ step: 0, as: "skill" });
    expect((await m.tick({}, 2000)).ports.up).toMatchObject({ stuck: { step: 0, why: "go_to has not got to run for 91 s" } });
    // A run that ended a moment ago starts that clock again.
    const ended = setUp([{ text: "walk", skill: "go_to", doneWhen: "has chest" }], { usualMs: () => 2000 });
    await ended.tick();
    await ended.tick({}, 5000);
    ended.event("go_to", "done");
    expect((await ended.tick({}, 5000)).ports.up).toEqual({ step: 0, as: "skill" });
    expect((await ended.tick({}, 1500)).ports.up).toMatchObject({ stuck: { why: "go_to has not got to run for 6 s" } });
  });

  it("a stuck step is reported for as long as it is the step under way: a plan that leaves it as it was is no answer", async () => {
    const step = { text: "walk", skill: "go_to", doneWhen: "has chest", giveUpWhen: "has night" };
    const m = setUp([step]);
    await m.tick();
    const first = (await m.tick({ night: 1 })).ports.up as { stuck: { at: number } };
    // Still proposing, still reporting the same thing.
    const next = await m.tick();
    expect(next.proposals).toHaveLength(1);
    expect(next.ports.up).toMatchObject({ stuck: { at: first.stuck.at } });
    // The same step planned again (a plan that was already on its way, say): the report stands, as it was.
    m.store.viewFor("prefrontal").setGoal({ text: "g again", steps: [step], reason: "" });
    expect((await m.tick()).ports.up).toMatchObject({ stuck: { at: first.stuck.at } });
    // A plan that changes the step is the answer.
    m.store.viewFor("prefrontal").setGoal({ text: "g", steps: [{ ...step, target: "pos:1,2,3" }], reason: "" });
    expect((await m.tick()).ports.up).toEqual({ step: 0, as: "skill" });
  });

  it("a step that goes on being stuck is reported once, and again only half a minute later", async () => {
    const m = setUp([{ text: "walk", skill: "go_to", doneWhen: "has chest", giveUpWhen: "has night" }]);
    await m.tick();
    const first = (await m.tick({ night: 1 })).ports.up as { stuck: { at: number } };
    // Its give-up-when stays true, and its skill fails again and again: still the one report.
    for (let i = 0; i < 20; i++) {
      m.event("go_to", "failed", "no path");
      const next = await m.tick({ night: 1 }, 1000);
      expect(next.trace.stuck).toBeUndefined();
      expect(next.ports.up).toMatchObject({ stuck: { at: first.stuck.at } });
    }
    const again = await m.tick({ night: 1 }, 10_000);
    expect(again.trace.stuck).toBeDefined();
    expect((again.ports.up as { stuck: { at: number } }).stuck.at).toBe(first.stuck.at + 30_000);
  });

  it("tells how each step with a skill ended, once: finished, or stuck by its skill; not one its own give-up-when ended", async () => {
    const ended: unknown[] = [];
    const stepEnded: MotorOptions["stepEnded"] = (step, how, ms) => void ended.push([step.text, how, ms]);
    // Finished by its done-when, 1 s after it began; the next step has no skill, and is not told of.
    const m = setUp([{ text: "walk", skill: "go_to", doneWhen: "has chest" }, { text: "look", doneWhen: "has night" }], { stepEnded });
    await m.tick();
    await m.tick();
    await m.tick({ chest: 1 });
    await m.tick({ chest: 1, night: 1 });
    expect(ended).toEqual([["walk", "finished", 1000]]);
    // Stuck by its skill: told once, however long it goes on, and not again when it finishes after all.
    const failing = setUp([{ text: "walk", skill: "go_to", doneWhen: "has chest" }], { stepEnded });
    await failing.tick();
    for (let i = 0; i < 3; i++) failing.event("go_to", "failed", "no path");
    await failing.tick();
    await failing.tick({}, 40_000);
    await failing.tick({ chest: 1 });
    expect(ended.slice(1)).toEqual([["walk", "stuck", 500]]);
    // Given up by its own give-up-when: that says nothing of the skill.
    const givenUp = setUp([{ text: "walk", skill: "go_to", doneWhen: "has chest", giveUpWhen: "has night" }], { stepEnded });
    await givenUp.tick();
    expect((await givenUp.tick({ night: 1 })).trace.stuck).toBeDefined();
    expect(ended).toHaveLength(2);
  });

  it("a skill that ends at once with the step not finished is offered again only after a wait, longer each time; five in a row and the step is stuck", async () => {
    const m = setUp([{ text: "walk", skill: "go_to", doneWhen: "has chest" }]);
    expect((await m.tick()).proposals).toHaveLength(1);
    /** The skill starts and is done 100 ms later. */
    const spin = () => {
      m.store.addEvent({ skill: "go_to", type: "started", timestamp: m.now() + 1 });
      m.store.addEvent({ skill: "go_to", type: "done", timestamp: m.now() + 101 });
    };
    spin();
    // 500 ms after the first: not yet at 400 ms, offered at 600 ms.
    expect(await m.tick({}, 400)).toMatchObject({ proposals: [], trace: { retryIn: expect.any(Number) } });
    expect((await m.tick({}, 250)).proposals).toHaveLength(1);
    spin();
    // 1 s after the second.
    expect((await m.tick({}, 800)).proposals).toEqual([]);
    expect((await m.tick({}, 400)).proposals).toHaveLength(1);
    // Waiting is not "has not got to run": no stuck report for it, even past the usual time.
    for (let i = 0; i < 2; i++) {
      spin();
      expect((await m.tick({}, 300)).trace.stuck).toBeUndefined();
      await m.tick({}, 8000);
    }
    spin();
    expect((await m.tick({}, 300)).trace.stuck).toEqual({ step: 0, why: "go_to has ended at once 5 times and the step is still not finished" });
  });

  it("a run that took a while is work, however many it takes: no wait, and no count", async () => {
    const m = setUp([{ text: "mine five", skill: "break_block", doneWhen: "has chest" }]);
    await m.tick();
    for (let i = 0; i < 8; i++) {
      m.store.addEvent({ skill: "break_block", type: "started", timestamp: m.now() + 1 });
      m.store.addEvent({ skill: "break_block", type: "done", timestamp: m.now() + 1500 });
      const out = await m.tick({}, 1600);
      expect(out.proposals).toHaveLength(1);
      expect(out.trace.stuck).toBeUndefined();
    }
    // One cut short from outside is neither.
    m.store.addEvent({ skill: "break_block", type: "started", timestamp: m.now() + 1 });
    m.store.addEvent({ skill: "break_block", type: "interrupted", timestamp: m.now() + 50 });
    expect((await m.tick({}, 100)).proposals).toHaveLength(1);
  });

  it("does what has to be mended first, though the step could start, and then the step", async () => {
    const step = { text: "mine coal", skill: "harvest", target: "nearest:coal_ore", doneWhen: "has chest" };
    let mend: { skill: string } | null = { skill: "collect_drops" };
    const run = setUp([step], { mend: () => mend });
    expect((await run.tick()).proposals[0]?.action).toEqual({ skill: "collect_drops" });
    mend = null;
    expect((await run.tick()).proposals[0]?.action).toEqual({ skill: "harvest", target: "nearest:coal_ore" });
  });

  it("proposes nothing for a skill that cannot start, or while the goal counts for nothing", async () => {
    const step = { text: "walk", skill: "go_to", doneWhen: "has chest" };
    expect((await setUp([step], { canStart: () => false }).tick()).trace.cannotStart).toBe("go_to");
    expect((await setUp([step], { canStart: () => false }).tick()).proposals).toEqual([]);
    expect((await setUp([step], { weightOf: () => 0 }).tick()).proposals).toEqual([]);
  });

  it("reports stuck immediately on tick 1 when blockedWhy gives a step-level blocker (e.g. occupied bed)", async () => {
    const step = { text: "sleep through the night", skill: "sleep", doneWhen: "has morning" };
    const m = setUp([step], {
      canStart: () => false,
      blockedWhy: (skill) => (skill === "sleep" ? "all nearby beds are occupied" : null),
    });
    const { proposals, ports, trace } = await m.tick();
    expect(proposals).toEqual([]);
    expect(trace.cannotStart).toBe("sleep");
    expect(trace.stuck).toEqual({
      step: 0,
      why: "sleep cannot start (all nearby beds are occupied)",
    });
    expect(ports.up).toMatchObject({
      stuck: { step: 0, why: "sleep cannot start (all nearby beds are occupied)" },
    });
    // Blocked skill steps are NOT passed down as instinct focus ("The step to do now") so instinct isn't ordered to execute an unrunnable skill while prefrontal replans.
    expect(ports.feedback).toMatchObject({
      step: null,
    });
  });

  it("off, asleep or with no goal it says nothing, so the goal passes straight through to the area below", async () => {
    const step = { text: "walk", skill: "go_to", doneWhen: "has chest" };
    for (const more of [{ strength: 0 }, { paused: () => true }]) {
      const m = setUp([step], more);
      const { proposals, ports } = await m.tick({ chest: 1 });
      expect(proposals).toEqual([]);
      expect(ports).toMatchObject({ up: null, feedback: null });
      expect(m.store.goal()!.stepsDone).toBe(0);
    }
  });

  it("takes far under a millisecond a tick", async () => {
    const m = setUp([{ text: "walk", skill: "go_to", doneWhen: "not has chest", giveUpWhen: "has night" }, { text: "rest", doneWhen: "has rested" }]);
    await m.tick({ chest: 1 });
    const started = performance.now();
    for (let i = 0; i < 2000; i++) await m.tick({ chest: 1 }, 1);
    expect((performance.now() - started) / 2000).toBeLessThan(0.5);
  });
});
