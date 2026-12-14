import type { Candidate } from "@familiar/contracts";
import { createWorkspace } from "@familiar/core";
import { describe, expect, it } from "vitest";
import { createBasalGanglia, createRefractoryTracker, givenUp, holdForWant, learnedValue, refractory, runnable, stay, type Term } from "./index.js";

const cand = (skill: string, urgency: number, layer = 1): Candidate => ({ region: layer === 0 ? "reflex" : "instinct", layer, urgency, action: { skill }, reason: skill });
const view = () => createWorkspace().viewFor("arbiter");
const pick = (terms: Term[], candidates: Candidate[]) => {
  const arbiter = createBasalGanglia({ terms });
  return { winner: arbiter.pick(candidates, view()), trace: arbiter.trace!() as { candidates: { skill: string; terms: unknown[]; go: number; noGo: number; score: number; won?: boolean }[]; decidedBy?: string[]; removed?: unknown[]; urgent?: boolean; ms: number } };
};

describe("the basal ganglia", () => {
  it("with no terms, the most urgent wins; a tie goes to the faster layer, then the first listed", () => {
    expect(pick([], [cand("a", 0.5), cand("b", 0.6)]).winner?.action).toEqual({ skill: "b" });
    expect(pick([], [cand("a", 0.6), cand("b", 0.6, 0)]).winner?.action).toEqual({ skill: "b" });
    expect(pick([], [cand("a", 0.6), cand("b", 0.6)]).winner?.action).toEqual({ skill: "a" });
    expect(pick([], []).winner).toBeNull();
  });

  it("score = (urgency + go) × no-go, and the trace says what each term did to each candidate", () => {
    const terms = [learnedValue({ valueOf: (skill) => (skill === "mine" ? 1 : 0) }), holdForWant({ holdOf: (skill) => (skill === "mine" ? 0.5 : 1) })];
    const { winner, trace } = pick(terms, [cand("mine", 0.9), cand("idle", 0.6)]);
    expect(trace.candidates).toMatchObject([
      { skill: "mine", terms: [{ term: "learned-value", kind: "go", effect: 0.2 }, { term: "hold-for-want", kind: "no-go", effect: 0.5 }], go: 0.2, noGo: 0.5, score: 0.55 },
      { skill: "idle", terms: [], go: 0, noGo: 1, score: 0.6, won: true },
    ]);
    // Without the hold, mining would have won: the hold decided it.
    expect(trace.decidedBy).toEqual(["hold-for-want"]);
    expect(winner?.reason).toBe("idle; decided by hold-for-want");
    expect(trace.ms).toBeLessThan(1);
  });

  it("the winner's reason names what moved its score and which terms decided", () => {
    const { winner, trace } = pick([stay({ bonusOf: (skill) => (skill === "mine" ? 0.15 : 0) })], [cand("mine", 0.5), cand("idle", 0.6)]);
    expect(winner?.reason).toBe("mine; stay +0.15; decided by stay");
    expect(trace.decidedBy).toEqual(["stay"]);
    // A term that moved a score without changing who won decided nothing.
    expect(pick([stay({ bonusOf: (skill) => (skill === "mine" ? 0.15 : 0) })], [cand("mine", 0.7), cand("idle", 0.6)]).winner?.reason).toBe("mine; stay +0.15");
  });

  it("a full-urgency candidate wins at once: no term is asked, nothing can remove it", () => {
    const never: Term = { name: "never", kind: "no-go", amount: () => 0 };
    const { winner, trace } = pick([never, givenUp({ heldBack: () => true })], [cand("flee", 1, 0), cand("mine", 0.9)]);
    expect(winner).toMatchObject({ action: { skill: "flee" }, reason: "flee" });
    expect(trace).toMatchObject({ urgent: true, removed: [{ skill: "mine", by: "given-up" }] });
  });

  it("settles early only when nothing still running could beat a full-urgency candidate", () => {
    const arbiter = createBasalGanglia({ terms: [] });
    const flee = cand("flee", 1, 0);
    expect(arbiter.settledEarly!([flee], [1, 2], view())).toBe(flee);
    expect(arbiter.settledEarly!([cand("flee", 0.99, 0)], [1], view())).toBeNull();
    expect(arbiter.settledEarly!([cand("run", 1, 1)], [0], view())).toBeNull();
  });

  it("the same inputs give the same winner and the same trace", () => {
    const terms = () => [learnedValue({ valueOf: (skill) => skill.length / 10 })];
    const candidates = [cand("mine", 0.5), cand("explore", 0.45), cand("look", 0.5, 0)];
    const [a, b] = [pick(terms(), candidates), pick(terms(), candidates)];
    expect(a.winner).toEqual(b.winner);
    expect({ ...a.trace, ms: 0, worstMs: 0 }).toEqual({ ...b.trace, ms: 0, worstMs: 0 });
  });

  it("invariant: runnable gate blocks unrunnable candidates across all layers (including urgency-1 settledEarly reflexes) while preserving ws.current", () => {
    const allowed = new Set(["go_to", "forage"]);
    const arbiter = createBasalGanglia({
      terms: [runnable({ canRun: (skill) => allowed.has(skill) })],
    });
    const airSteer = cand("air_steer", 1, 0);
    const goTo = cand("go_to", 0.6, 1);

    // Unrunnable layer-0 urgency-1 reflex cannot hijack settledEarly OR win choose/pick!
    expect(arbiter.settledEarly!([airSteer, goTo], [1], view())).toBeNull();
    expect(arbiter.pick([airSteer, goTo], view())).toMatchObject({ action: { skill: "go_to" } });

    // An already-running skill (e.g. `sleep` after lying down) is never self-evicted by `runnable`
    const store = createWorkspace();
    store.update({ schemaVersion: 1, tick: 1, timestamp: 1000, data: {} }, { skill: "sleep", target: undefined, startedAt: 500 });
    expect(arbiter.pick([cand("sleep", 0.7, 1), cand("go_to", 0.5, 1)], store.viewFor("arbiter"))).toMatchObject({
      action: { skill: "sleep" },
    });
  });

  it("invariant: state-keyed refractory gate inhibits zero-progress failure loops (including layer-0 after 2 consecutive failures) and auto-releases on state change", () => {
    let now = 10_000;
    let fp = "93,64,-176|wooden_axe:1";
    const tracker = createRefractoryTracker({ baseCooldownMs: 2_000, reflexThreshold: 2 });
    const arbiter = createBasalGanglia({
      terms: [refractory({ tracker, fingerprintOf: () => fp, now: () => now })],
    });

    // 1. Decider skill (`build_shelter`, layer 1) fails rapidly with unchanged state -> gated immediately on next tick!
    tracker.recordEvent({ skill: "build_shelter", type: "started", timestamp: now }, fp, now);
    now += 400;
    tracker.recordEvent({ skill: "build_shelter", type: "failed", reason: "could not place any shelter blocks", timestamp: now }, fp, now);
    expect(arbiter.pick([cand("build_shelter", 0.8, 1), cand("forage", 0.5, 1)], view())).toMatchObject({
      action: { skill: "forage" },
    });

    // 2. Layer-0 reflex (`air_steer`) failing once is allowed one retry; failing twice at the identical state gates it on tick 3!
    tracker.recordEvent({ skill: "air_steer", type: "failed", reason: "cannot run", timestamp: now }, fp, now);
    expect(arbiter.settledEarly!([cand("air_steer", 1, 0)], [1], view())).not.toBeNull();
    now += 500;
    tracker.recordEvent({ skill: "air_steer", type: "failed", reason: "cannot run", timestamp: now }, fp, now);
    expect(arbiter.settledEarly!([cand("air_steer", 1, 0), cand("go_to", 0.6, 1)], [1], view())).toBeNull();
    expect(arbiter.pick([cand("air_steer", 1, 0), cand("go_to", 0.6, 1)], view())).toMatchObject({
      action: { skill: "go_to" },
    });

    // 3. The instant the physical state fingerprint changes (moved 1 block or inventory changed), inhibition lifts immediately!
    fp = "94,64,-176|wooden_axe:1";
    expect(arbiter.settledEarly!([cand("air_steer", 1, 0)], [1], view())).toMatchObject({
      action: { skill: "air_steer" },
    });
    expect(arbiter.pick([cand("build_shelter", 0.8, 1), cand("forage", 0.5, 1)], view())).toMatchObject({
      action: { skill: "build_shelter" },
    });

    // 4. Slow pathfinding failure ("No path to the goal!" after 6s) in the same coarse cell is also inhibited!
    tracker.recordEvent({ skill: "return_to_base", type: "started", timestamp: now }, fp, now);
    now += 6_000;
    tracker.recordEvent({ skill: "return_to_base", type: "failed", reason: "No path to the goal!", timestamp: now }, fp, now);
    expect(arbiter.pick([cand("return_to_base", 0.9, 1), cand("forage", 0.5, 1)], view())).toMatchObject({
      action: { skill: "forage" },
    });
  });
});
