import type { Candidate, Skill, Work } from "@familiar/contracts";
import { createWorkspace } from "@familiar/core";
import { SCHEMA_VERSION } from "@familiar/minecraft";
import { describe, expect, it } from "vitest";
import type { MaterialLeg } from "./commitment.js";
import { ongoingWork } from "./ongoing-work.js";

const subject = "pos:8,64,2";
const cut = { skill: "cut", target: "nearest:log" };
const move = { skill: "walk", target: subject };
const seek = { skill: "seek", target: "nearest:log" };
function setup(latestChange?: () => object | undefined) {
  let distance = 8, valid = true, aim = subject;
  let leg: MaterialLeg | undefined;
  const skill = (name: string, effect: string, item?: string): Skill<null> => ({
    name, strictTarget: name === "harvest", description: "", canRun: () => true, run: async () => ({ status: "done" }),
    work: (_, target): Work => ({
      subject: target?.startsWith("pos:") ? target : aim, effect, ...(item && { item }),
      commitment: effect === "give", ready: effect === "produce", distance: () => distance, valid: () => valid, cancelIfInvalid: effect === "give",
    }),
  });
  const skills = [skill("harvest", "harvest", "oak_log"), skill("cut", "produce", "oak_log"), skill("other", "produce", "birch_log"), skill("walk", "approach"), skill("place", "place"),
    skill("fetch", "collect", "oak_log"), skill("seek", "search", "log"), skill("deliver", "give"), skill("explore", "search"),
    skill("supply", "search", "oak_log")];
  const work = ongoingWork(skills, null, () => leg, latestChange);
  const store = createWorkspace();
  const ws = store.viewFor("arbiter");
  let current: { skill: string; target: string; startedAt: number } | null = null;
  function tick(timestamp: number, count = 0, nearby = {}, dimension = "overworld") {
    store.update({ schemaVersion: SCHEMA_VERSION, timestamp, tick: timestamp, data: {
      self: { health: 20, air: 20, dimension, locomotion: {}, inventory: { oak_log: count }, demand: [{ item: "oak_log", count: 4 }] },
      nearby: { mobs: [], blocks: [], sudden: [], hazards: [], ...nearby },
    } }, current);
    work.observe(ws);
  }
  function start(action: typeof cut, timestamp = 100) {
    current = { ...action, startedAt: timestamp };
    work.event(ws, { ...action, timestamp, type: "started" });
  }
  function end(timestamp: number, type: "failed" | "interrupted" = "interrupted") {
    work.event(ws, { ...current!, timestamp, type });
    current = null;
  }
  tick(0);
  return { work, ws, start, end, tick, gate: (action: typeof cut, live = false) => work.gate(ws, action, live),
    advance: () => distance--, invalidate: () => valid = false, retarget: () => aim = "pos:4,63,1",
    dig: (item = "oak_log", at = subject) => leg = { phase: "dig", subject: at, item, target: at, startedAt: 100, live: () => valid } };
}

describe("continuing resolved work", () => {
  it("keeps a live dig when another block of the same material is proposed", () => {
    const f = setup();
    f.start({ skill: "harvest", target: "nearest:log" });
    f.dig();
    f.tick(500, 0, { players: [{ id: "entity:1", closing: 0.1 }],
      sudden: [{ id: "entity:1", what: "started_moving", dist: 16 }] });
    const other = { skill: "harvest", target: "pos:9,64,2" };
    expect(f.gate(other, true)).toBe(true);
    expect(f.gate({ skill: "deliver", target: "entity:1" }, true)).toBe(false);
    f.tick(700, 0, { sudden: [{ id: "entity:1", what: "looming", dist: 6 }] });
    expect(f.gate(other, true)).toBe(false);
  });

  it("gives a valid delivery time to start and only renews that time on progress", () => {
    const f = setup();
    f.start({ skill: "deliver", target: "entity:2" });
    const explore = { skill: "explore", target: "" };
    f.tick(500);
    expect(f.gate(explore, true)).toBe(true);
    expect(f.gate({ skill: "supply", target: "nearest:oak_log" }, true)).toBe(false);
    f.tick(1700);
    expect(f.gate(explore, true)).toBe(false);
    f.advance();
    f.tick(2000);
    expect(f.gate(explore, true)).toBe(true);
    f.invalidate();
    expect(f.gate(explore, true)).toBe(false);
  });

  it("finishes pickup despite distant motion and redundant rest or replacement votes", () => {
    const f = setup();
    f.start({ skill: "harvest", target: subject });
    f.work.progress(300, subject);
    const peer = (dist: number, closing: number) => ({
      players: [{ id: "entity:1", dist, closing }],
      sudden: [{ id: "entity:1", what: "started_moving", dist }, { id: subject, what: "changed" }],
    });
    const rest = { skill: "idle", target: "" };
    f.tick(600, 0, peer(16, 0.2));
    expect(f.gate(rest, true)).toBe(true);
    expect(f.gate({ skill: "harvest", target: "pos:9,64,2" }, true)).toBe(true);
    expect(f.gate({ skill: "fetch", target: "entity:2" }, true)).toBe(true);
    expect(f.gate({ skill: "deliver", target: "entity:1" }, true)).toBe(false);
    f.tick(700, 0, peer(10, 3));
    expect(f.gate(rest, true)).toBe(false);
    f.tick(800, 0, { ...peer(16, 0), spoken: [{ text: "help" }] });
    expect(f.gate(rest, true)).toBe(false);
    f.tick(900, 0, { ...peer(16, 0), mobs: [{ hostile: true }] });
    expect(f.gate(rest, true)).toBe(false);
    f.tick(1801, 0, peer(16, 0));
    expect(f.gate(rest, true)).toBe(false);
  });

  it("does not restart a strict alias while setting up the same required operation", () => {
    const f = setup();
    f.start({ skill: "harvest", target: "nearest:log" });
    f.tick(200);
    const same = { skill: "harvest", target: subject };
    expect(f.gate(same, true)).toBe(true);
    expect(f.gate({ ...same, target: "pos:9,64,2" }, true)).toBe(false);
    f.tick(300, 0, { mobs: [{ hostile: true }] });
    expect(f.gate(same, true)).toBe(false);
    f.tick(1800);
    expect(f.gate(same, true)).toBe(false);
  });

  it("yields discretionary exploration only to a feasible competing commitment", () => {
    const f = setup();
    const search: Candidate = { action: { skill: "explore" }, layer: 1, region: "motor", urgency: 0.8, reason: "" };
    const deliver = { ...search, action: { skill: "deliver", target: "entity:3" }, region: "obligation" };
    const value = (clash: boolean) => f.work.alternativeValue(f.ws, search, [search, deliver], () => clash);
    expect(value(true)).toBe(0);
    expect(value(false)).toBe(1);
    f.invalidate();
    expect(value(true)).toBe(1);
  });

  it("only treats two votes as equivalent when the same live work resolves for both", () => {
    const f = setup();
    const vote = (action: typeof cut) => ({ action, layer: 1, urgency: 0.7, region: "test", reason: "test" });
    const exact = vote({ ...cut, target: subject });
    expect(f.work.sameOperation(vote(cut), exact)).toBe(true);
    expect(f.work.sameOperation(vote(move), exact)).toBe(false);
    f.retarget();
    expect(f.work.sameOperation(vote(cut), exact)).toBe(false);
    f.invalidate();
    expect(f.work.sameOperation(vote(cut), vote({ ...cut, target: "pos:4,63,1" }))).toBe(false);
  });

  it("requires a live matching shortage, never the implicit wood limit or another species", () => {
    const f = setup();
    const wanted = [{ item: "oak_log", count: 4 }];
    const check = (targets = wanted, count = 0) => f.work.requested(f.ws, targets, { oak_log: count });
    f.start(cut);
    f.tick(200);
    expect(check()).toBe(false);
    f.dig();
    expect(check()).toBe(true);
    expect(f.work.requested(f.ws)).toBe(true);
    expect(f.work.requested(f.ws, wanted, { oak_log: 0, stick: 1 })).toBe(false);
    expect(check([])).toBe(false);
    expect(check([{ item: "spruce_log", count: 4 }])).toBe(false);
    expect(check([{ item: "oak_log", count: 8 }])).toBe(false);
    expect(check(wanted, 1)).toBe(false);
    expect(check(wanted, 4)).toBe(false);
    f.dig("spruce_log");
    expect(check()).toBe(false);
    f.dig("oak_log", "pos:8,65,2");
    expect(check()).toBe(false);
    f.work.progress(210, subject);
    expect(check()).toBe(true);
    f.tick(250, 4);
    expect(check(wanted, 4)).toBe(false);
    f.tick(300);
    f.ws.setGoal({ text: "new task", reason: "", steps: ["plant"] });
    expect(check()).toBe(false);
  });

  it("does not infer an exact species from a generic search", () => {
    const f = setup();
    f.start(seek);
    f.tick(200);
    expect(f.work.requested(f.ws, [{ item: "oak_log", count: 4 }], {})).toBe(false);
  });

  it("only recognizes the exact sensed change confirmed during this attempt", () => {
    let update: object | undefined;
    const f = setup(() => update);
    f.start(cut);
    f.work.progress(200, subject);
    update = {};
    expect(f.work.expected(subject, 210)).toBe(false);
    f.work.progress(220, subject);
    expect(f.work.expected(subject, 230)).toBe(true);
    update = {};
    expect(f.work.expected(subject, 230)).toBe(false);
    f.work.progress(240, subject);
    f.end(245);
    f.start(cut, 250);
    expect(f.work.expected(subject, 260)).toBe(false);
  });

  it("pins the original subject, keeps distinct effects, and releases stale and stalled work", () => {
    const f = setup();
    f.start(cut);
    f.tick(200);
    expect(f.gate(move)).toBe(false);
    f.advance();
    f.tick(500);
    expect(f.gate(move)).toBe(true);
    expect(f.gate({ ...cut, target: subject })).toBe(true);
    expect(f.gate({ skill: "place", target: subject })).toBe(false);
    const alias = { ...move, target: "nearest:log" };
    expect(f.gate(alias)).toBe(true);
    f.retarget();
    expect(f.gate(alias, true)).toBe(false);
    expect(f.gate(move, true)).toBe(true);
    f.tick(2300);
    expect(f.gate(move)).toBe(false);
  });

  it("rechecks actual dig, goal changes, safety and speech", () => {
    const f = setup();
    f.start(cut);
    f.dig();
    f.tick(200);
    expect(f.gate(move)).toBe(true);
    expect(f.work.equivalent({ ...cut, target: subject })).toBe(true);
    expect(f.work.equivalent(move)).toBe(false);
    f.tick(250, 0, { spoken: [{ text: "help" }] });
    expect(f.gate(move)).toBe(false);
    f.tick(300, 0, { mobs: [{ hostile: true }] });
    expect(f.gate(move)).toBe(false);
    f.tick(350);
    f.ws.setGoal({ text: "build", reason: "shelter", steps: ["place wall"] });
    expect(f.gate(move)).toBe(false);
    f.invalidate();
    expect(f.work.equivalent({ ...cut, target: subject })).toBe(false);
  });

  it("prefers a feasible requested species to optional stock without forcing a switch for urgent work", () => {
    const f = setup();
    const spare: Candidate = { action: { skill: "other" }, layer: 1, region: "instinct", urgency: 0.7, reason: "" };
    const order = { ...spare, action: cut, region: "obligation", urgency: 0.5 };
    const score = () => f.work.alternativeValue(f.ws, spare, [spare, order], () => true);
    expect(f.work.alternativeValue(f.ws, spare, [spare], () => true)).toBe(1);
    expect(score()).toBe(0);
    expect(f.work.alternativeValue(f.ws, order, [spare, order], () => true)).toBe(1);
    expect(f.work.alternativeValue(f.ws, { ...spare, urgency: 1 }, [order], () => true)).toBe(1);
    f.tick(300, 4);
    expect(score()).toBe(1);
    f.tick(400);
    f.invalidate();
    expect(score()).toBe(1);
  });

  it("rechecks progress made during inference before accepting an optional replacement", () => {
    const f = setup();
    const optional = { skill: "other", target: "nearest:birch_log" };
    f.start(cut);
    f.tick(200);
    const leg: MaterialLeg = f.dig();
    leg.phase = "approach";
    expect(f.gate(optional, true)).toBe(false);
    f.advance();
    expect(f.gate(optional, true)).toBe(true);
    f.invalidate();
    expect(f.gate(optional, true)).toBe(false);
  });

  it("only discounts duplicate travel for a feasible, equally pressing operation in reach", () => {
    const f = setup();
    const c: Candidate = { action: move, layer: 0, region: "cue", urgency: 0.6, reason: "" };
    const value = (urgency: number) => f.work.alternativeValue(f.ws, c, [c, { ...c, action: cut, urgency }], () => true);
    expect(value(0.5)).toBe(1);
    expect(value(0.7)).toBe(0);
    f.invalidate();
    expect(value(0.7)).toBe(1);
  });

  it("distinguishes confirmed changes from surprises, including at the same coordinates", () => {
    const f = setup();
    f.start(cut);
    f.work.progress(200, subject);
    f.tick(250, 0, { sudden: [{ id: subject, what: "changed" }] });
    expect(f.gate(move)).toBe(true);
    f.tick(300, 0, { sudden: [{ id: subject, what: "appeared" }] });
    expect(f.gate(move)).toBe(false);
    f.tick(350, 0, { sudden: [{ id: "pos:8,65,2", what: "changed" }] });
    expect(f.gate(move)).toBe(false);
    f.tick(2200, 0, { sudden: [{ id: subject, what: "changed" }] });
    f.work.progress(2200);
    expect(f.gate(move)).toBe(false);
  });

  it("discards only the stale alias when a dig started during inference and awaits confirmation", () => {
    const f = setup();
    f.start(cut);
    f.tick(200);
    const leg: MaterialLeg = f.dig();
    leg.startedAt = 300;
    leg.live = () => false;
    const same = { ...cut, target: subject };
    expect(f.gate(same)).toBe(false);
    expect(f.gate(same, true)).toBe(true);
    expect(f.gate({ ...cut, target: "pos:9,64,2" }, true)).toBe(false);
    expect(f.gate(move, true)).toBe(false);
    expect(f.gate({ skill: "deliver", target: "entity:1" }, true)).toBe(false);
    f.tick(250, 0, { spoken: [{ text: "help" }] });
    expect(f.gate(same, true)).toBe(false);
    f.tick(400);
    expect(f.gate(same, true)).toBe(false);
  });

  it("keeps the same progressing source across a plan refresh after delivery", () => {
    const f = setup();
    f.start(cut);
    const leg: MaterialLeg = f.dig();
    leg.phase = "approach";
    f.tick(250, 1);
    f.ws.setGoal({ text: "finish the order", reason: "delivery kept", steps: [] });
    const same = { ...cut, target: subject };
    expect(f.gate(same, true)).toBe(false);
    f.advance(); // The body moved during the decision.
    expect(f.gate(same, true)).toBe(true);
    expect(f.gate({ ...cut, target: "pos:9,64,2" }, true)).toBe(false);
    expect(f.gate(move, true)).toBe(false);
    expect(f.gate({ skill: "deliver", target: "entity:1" }, true)).toBe(false);
    expect(f.work.requested(f.ws)).toBe(false);
    f.tick(300, 1, { mobs: [{ hostile: true }] });
    expect(f.gate(same)).toBe(false);
    f.tick(350, 4);
    expect(f.gate(same)).toBe(false);
  });

  it("retains a sampled break during inference without authorizing a skip or hiding a replacement", () => {
    let event: object | undefined = {};
    const f = setup(() => event);
    f.start(cut);
    f.work.progress(200, subject);
    const nearby = { sudden: [{ id: subject, what: "changed" }] };
    f.tick(350, 1, nearby);
    event = undefined;
    expect(f.work.expected(subject, 350)).toBe(false);
    expect(f.gate(move, true)).toBe(true);
    event = {};
    expect(f.gate(move, true)).toBe(false);
    event = undefined;
    f.tick(500, 1, nearby);
    expect(f.gate(move, true)).toBe(false);
  });

  it("rechecks a competing requested source even when the plan changed during a pickup", () => {
    const f = setup();
    f.start(cut);
    f.tick(250, 3);
    const next = { ...cut, target: "pos:1,2,3" };
    f.ws.setGoal({ text: "other work", reason: "", steps: [] });
    expect(f.gate(next)).toBe(false);
    f.invalidate();
    expect(f.gate(next, true)).toBe(true);
    expect(f.gate({ skill: "deliver", target: "entity:1" }, true)).toBe(false);
  });

  it("protects completed placements but cancels an invalid delivery", () => {
    const f = setup();
    f.start({ skill: "place", target: subject });
    f.work.progress(200);
    f.tick(300);
    expect(f.gate(move)).toBe(true);
    f.end(400);
    f.start({ skill: "deliver", target: subject }, 500);
    f.advance();
    f.tick(600);
    expect(f.gate(move)).toBe(true);
    f.invalidate();
    expect(f.work.stop(f.ws)).toBe(true);
    expect(f.gate(move, true)).toBe(false);
  });

  it("charges elapsed search across destinations and switches, while allowing a direct source and new evidence", () => {
    const f = setup();
    f.start(seek);
    f.tick(50); // An older observation must not charge time before launch.
    f.end(16_100);
    f.start(cut, 16_200);
    f.end(17_200);
    f.start({ ...seek, target: "nearest:oak_log" }, 17_500);
    f.tick(31_499);
    expect(f.work.stop(f.ws)).toBe(false);
    f.tick(31_501);
    expect(f.work.stop(f.ws)).toBe(true);
    expect(f.gate(seek)).toBe(true);
    expect(f.gate(cut)).toBe(false);
    f.end(31_502);
    f.tick(32_000, 1);
    expect(f.gate(seek)).toBe(false);
  });

  it("keeps the active objective attached after partial pickup and releases it when filled", () => {
    const f = setup();
    f.start(cut);
    f.work.progress(300, subject);
    f.invalidate(); // The original block was broken. Its successor has a different position.
    const next = { ...cut, target: "pos:8,65,2" };
    f.tick(400, 1);
    expect(f.gate(next)).toBe(true);
    f.tick(500, 4);
    expect(f.gate(next)).toBe(false);
  });

  it("bounds failures across methods, expires the pause, and isolates worlds", () => {
    for (const reset of ["expiry", "dimension"]) {
      const f = setup();
      for (const action of [cut, { ...cut, skill: "fetch" }, seek]) {
        f.start(action);
        f.end(200, "failed");
      }
      f.tick(500);
      expect(f.gate(seek)).toBe(true);
      if (reset === "expiry") f.tick(16_000);
      else f.tick(600, 0, {}, "nether");
      expect(f.gate(seek)).toBe(false);
    }
  });

  it("discounts a costly search when another feasible use of the same body is available", () => {
    const f = setup();
    f.start(seek);
    f.tick(15_100);
    const c: Candidate = { action: seek, layer: 1, region: "motor", urgency: 0.8, reason: "" };
    const other = { ...c, action: move, region: "obligation", urgency: 0.6 };
    const value = (alt: Candidate, clash: boolean) => f.work.alternativeValue(f.ws, c, [c, alt], () => clash);
    expect(value(other, false)).toBe(1);
    expect(value(other, true)).toBeCloseTo(0.5);
    expect(value({ ...other, action: cut }, true)).toBe(0);
  });
});

it("only protects a progressing shortage from rest and same-target glances", () => {
  const f = setup(), rest = { skill: "idle", target: "" };
  f.start(cut);
  f.advance();
  f.tick(500);
  expect(f.gate(rest)).toBe(true);
  expect(f.gate({ skill: "look_at", target: subject })).toBe(true);
  expect(f.gate({ skill: "look_at", target: "entity:2" })).toBe(false);
  f.tick(650, 0, { spoken: [{ text: "help" }] });
  expect(f.gate(rest)).toBe(false);
  f.tick(2400);
  expect(f.gate(rest)).toBe(false);
  f.advance();
  f.tick(2500, 4);
  expect(f.gate(rest)).toBe(false);
});

it("lets a partner's original gesture survive a break but releases on a new warning", () => {
  const f = setup();
  const target = subject;
  const request = { speaker: "Ada", text: "gather", pointingAt: target, at: 50 };
  const invite = () => f.ws.setSocial({ peers: [], trustedNear: 1, atHearth: false, sharedTarget: null, heard: [], line: "",
    jointGoal: { partner: "Ada", topic: "gather", target: "entity:4", since: 60 } });
  f.start({ skill: "harvest", target });
  f.invalidate();
  f.work.progress(300, subject);
  f.tick(450, 4, { spoken: [request] });
  invite();
  expect(f.gate({ skill: "idle", target: "" })).toBe(true);
  f.tick(500, 4, { spoken: [request, { ...request, text: "danger", at: 480 }] });
  invite();
  expect(f.gate({ skill: "idle", target: "" })).toBe(false);
});

it("keeps a verified material vote across setup, progress and receipt, then releases it", () => {
  const f = setup();
  const active = () => f.work.sustaining(f.ws);
  f.start({ skill: "harvest", target: "nearest:oak_log" });
  f.tick(300);
  expect(active()).toBe(true);
  f.tick(1750);
  expect(active()).toBe(false);
  f.advance();
  f.tick(1900);
  expect(active()).toBe(true);
  f.dig();
  f.tick(3600);
  expect(active()).toBe(true);
  f.invalidate();
  expect(active()).toBe(false);
  f.work.progress(3700, subject);
  f.tick(3800, 0, { sudden: [{ what: "changed", id: subject }] });
  expect(active()).toBe(true);
  f.tick(3900, 4);
  expect(active()).toBe(false);
  f.tick(5500);
  expect(active()).toBe(false);
});

it("releases the material vote for hazards, messages, surprises and changed plans", () => {
  const f = setup();
  const active = () => f.work.sustaining(f.ws);
  f.start({ skill: "fetch", target: "item:oak_log" });
  f.tick(200);
  expect(active()).toBe(true);
  f.tick(250, 0, { mobs: [{ hostile: true }] });
  expect(active()).toBe(false);
  f.tick(300, 0, { spoken: [{ text: "help" }] });
  expect(active()).toBe(false);
  f.tick(400, 0, { sudden: [{ what: "looming", id: "entity:3", dist: 1 }] });
  expect(active()).toBe(false);
  f.tick(500);
  f.ws.setGoal({ text: "retreat", reason: "", steps: [], protected: true });
  expect(active()).toBe(false);
});

it("checks a refreshed planner's demand before carrying a pending pickup forward", () => {
  const f = setup();
  f.start({ skill: "harvest", target: "nearest:oak_log" });
  f.work.progress(200, subject);
  f.invalidate();
  f.tick(300);
  const plan = (item: string) => f.ws.setGoal({ text: "travel", reason: "", steps: ["find storage"], wants: [{ item, count: 4 }] });
  const store = createWorkspace();
  const planner = store.viewFor("prefrontal");
  store.update(f.ws.state, f.ws.current);
  planner.setGoal({ text: "travel", reason: "", steps: ["find storage"], wants: [{ item: "oak_log", count: 4 }] });
  expect(f.work.sustaining(planner)).toBe(true);
  planner.setGoal({ text: "new order", reason: "", steps: ["get food"], wants: [{ item: "bread", count: 4 }] });
  expect(f.work.sustaining(planner)).toBe(false);
  plan("oak_log");
  expect(f.work.sustaining(f.ws)).toBe(false);
});

it("distinguishes a change preceding the work decision from a new change at the same coordinates", () => {
  let latest = { at: 40 };
  const f = setup(() => latest);
  const nearby = { sudden: [{ what: "changed", id: subject }] };
  f.tick(50, 0, nearby);
  f.start(cut, 100);
  f.tick(200, 0, nearby);
  expect(f.work.sustaining(f.ws)).toBe(true);
  latest = { at: 180 };
  f.tick(240, 0, nearby);
  expect(f.work.sustaining(f.ws)).toBe(false);
  f.tick(450);
  expect(f.work.sustaining(f.ws)).toBe(true);
  f.tick(1800);
  expect(f.work.sustaining(f.ws)).toBe(false);
});
