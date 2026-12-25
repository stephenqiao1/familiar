import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Action, Arbiter, Region, RegionOutput, State, TickLog, Workspace } from "@familiar/contracts";
import { highestUrgency } from "@familiar/arbiter";
import { createBrainLoop, type BrainLoopOptions } from "./brain-loop.js";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A per-tick region that always proposes `skill` at `urgency`, after `delayMs`. */
function proposer(name: string, layer: number, skill: string, urgency: number, delayMs = 0): Region {
  return {
    name,
    layer,
    everyMs: 0,
    async run(): Promise<RegionOutput> {
      if (delayMs) await wait(delayMs);
      return { proposals: [{ action: { skill }, urgency, reason: `${name} says ${skill}` }] };
    },
  };
}

function setup(regions: Region[], extra: Partial<BrainLoopOptions> = {}) {
  const logs: TickLog[] = [];
  const actions: { action: Action; at: number }[] = [];
  const errors: unknown[] = [];
  let calls = 0;
  const loop = createBrainLoop({
    regions,
    arbiter: highestUrgency,
    getState: (): State => ({ schemaVersion: 1, tick: calls++, timestamp: Date.now(), data: {} }),
    onAction: (action) => {
      actions.push({ action, at: Date.now() });
    },
    logger: { log: (e) => logs.push(e) },
    onError: (e) => errors.push(e),
    ...extra,
  });
  return { loop, logs, actions, errors };
}

describe("createBrainLoop", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
  });
  afterEach(() => vi.useRealTimers());

  it.each([true, false])("checks commitment after local votes and before inference (shadow %s)", async shadow => {
    let live = true;
    const read = vi.fn(async () => {
      await wait(100);
      live = false;
      return { proposals: [{ action: { skill: "eat" }, urgency: 0.8, reason: "hungry" }], trace: { engine: "test" } };
    });
    const votes: string[][] = [];
    const { loop, logs } = setup([
      { name: "instinct", layer: 1, everyMs: 0, run: read },
      proposer("motor", 1, "harvest", 0.4, 20),
    ], {
      deferDecision: () => ({
        region: "instinct", shadow: shadow ? "candidate" : undefined,
        skip(local) {
          votes.push(local.map(r => r.region));
          return live;
        },
      }),
    });
    loop.start();
    await vi.advanceTimersByTimeAsync(650);
    await loop.stop();
    expect(votes).toEqual([["motor"]]);
    expect(read).toHaveBeenCalledTimes(shadow ? 1 : 0);
    expect(logs[0]?.regions.find(r => r.region === "instinct")?.trace).toEqual(shadow
      ? { engine: "test", candidate: true } : { skipped: "committed action" });
    expect(logs[0]?.action).toEqual({ skill: shadow ? "eat" : "harvest" });
  });

  it("acts on the most urgent proposal and logs every region", async () => {
    const { loop, logs, actions } = setup([proposer("reflex", 0, "flee", 0.2), proposer("instinct", 1, "mine", 0.6)]);
    loop.start();
    await vi.advanceTimersByTimeAsync(1000);
    await loop.stop();

    expect(logs.map((l) => l.tick)).toEqual([0, 1]);
    expect(actions[0]!.action).toEqual({ skill: "mine" });
    expect(logs[0]!.winner).toMatchObject({ region: "instinct", urgency: 0.6 });
    expect(logs[0]!.regions.map((r) => r.region)).toEqual(["reflex", "instinct"]);
  });

  it("keeps going when no region proposes anything", async () => {
    const quiet: Region = { name: "quiet", layer: 0, everyMs: 0, run: () => ({ proposals: [] }) };
    const { loop, logs } = setup([quiet]);
    loop.start();
    await vi.advanceTimersByTimeAsync(500);
    await loop.stop();
    expect(logs[0]).toMatchObject({ winner: null, action: { keepGoing: true } });
  });

  describe("foreground inputs", () => {
    it("starts a newly urgent reflex at the first eligible poll while a slow decision is outstanding", async () => {
      let danger = false;
      const reflex: Region = {
        name: "reflex", layer: 0, everyMs: 0,
        run(ws) {
          return { proposals: ws.state.data.danger ? [{ action: { skill: "surface" }, urgency: 1, reason: "air" }] : [] };
        },
      };
      const idle: Region = { name: "social", layer: 0, everyMs: 0, inputs: () => [], run: () => ({ proposals: [] }) };
      const { loop, actions, logs } = setup([idle, reflex, proposer("reader", 1, "wait", 0.1, 100)], {
        getState: () => ({ schemaVersion: 1, timestamp: Date.now(), tick: 0, data: { danger } }),
        isSignificantChange: (a, b) => a.data.danger !== b.data.danger,
      });
      loop.start();
      await vi.advanceTimersByTimeAsync(650);
      danger = true;
      await vi.advanceTimersByTimeAsync(50);
      expect(actions.at(-1)).toEqual({ action: { skill: "surface" }, at: 700 });
      expect(logs).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(100);
      await loop.stop();
      expect(logs[1]!.regions.find(r => r.region === "social")?.trace?.skipped).toBe("unchanged inputs");
    });

    it("samples after synchronous writers, including a one-tick pulse, and clears on restart", async () => {
      const visits: number[] = [];
      const writer: Region = {
        name: "writer", layer: 0, everyMs: 0,
        run(ws) {
          ws.setSignal("pulse", Number(ws.state.tick === 2));
          return { proposals: [] };
        },
      };
      const reader: Region = {
        name: "reader", layer: 1, everyMs: 0,
        inputs: ws => [ws.signals.pulse?.value],
        run(ws) {
          visits.push(ws.state.tick);
          ws.setSignal("received", ws.signals.pulse!.value);
          return { proposals: [] };
        },
      };
      const { loop, logs } = setup([writer, reader]);
      loop.start();
      await vi.advanceTimersByTimeAsync(2500);
      await loop.stop();
      loop.start();
      await vi.advanceTimersByTimeAsync(500);
      await loop.stop();
      expect(visits).toEqual([0, 2, 3, 5]);
      expect(logs.map(t => t.signals.received!.value)).toEqual([0, 0, 1, 0, 0, 0]);
      expect(logs[1]!.regions[1]).toMatchObject({ proposals: [], trace: { skipped: "unchanged inputs" } });
    });

    it("never caches votes, errors, timeouts or a continuously active interval", async () => {
      const visits: number[] = [];
      const r: Region = {
        name: "reader", layer: 0, everyMs: 0, timeoutMs: 20,
        inputs(ws) {
          if (ws.state.tick === 2) throw new Error("bad input");
          return ws.state.tick === 6 ? null : [];
        },
        async run(ws) {
          const { tick } = ws.state;
          visits.push(tick);
          if (!tick) return { proposals: [{ action: { skill: "jump" }, urgency: 1, reason: "once" }] };
          if (tick === 1) throw new Error("bad run");
          if (tick === 3) await wait(40);
          return { proposals: [] };
        },
      };
      const { loop, logs } = setup([r]);
      loop.start();
      await vi.advanceTimersByTimeAsync(4500);
      await loop.stop();
      expect(visits).toEqual([0, 1, 2, 3, 4, 6, 7]);
      expect(logs.filter(t => t.winner)).toHaveLength(1);
      expect(logs.flatMap(t => t.regions[0]!.error ?? [])).toEqual(["bad run", "inputs: bad input", "timed out after 20 ms"]);
    });

    it("wakes by event identity even when timestamps tie and isolates loops sharing a region", async () => {
      const r: Region = {
        name: "events", layer: 0, everyMs: 0, inputs: ws => [ws.recentEvents.at(-1)],
        run: () => ({ proposals: [] }),
      };
      const a = setup([r]), b = setup([r]);
      const end = { skill: "dig", type: "done", timestamp: 10 } as const;
      a.loop.start();
      b.loop.start();
      for (let i = 0; i < 3; i++) {
        await vi.advanceTimersByTimeAsync(500);
        a.loop.workspace.addEvent({ ...end });
      }
      await Promise.all([a.loop.stop(), b.loop.stop()]);
      expect(a.logs.filter(t => t.regions[0]!.trace?.skipped)).toHaveLength(0);
      expect(b.logs.filter(t => t.regions[0]!.trace?.skipped)).toHaveLength(2);
    });
  });

  it("acts on a full-urgency reflex without waiting for slower regions", async () => {
    const { loop, logs, actions } = setup([proposer("reflex", 0, "flee", 1), proposer("instinct", 1, "mine", 0.9, 300)]);
    loop.start();
    await vi.advanceTimersByTimeAsync(500); // tick starts at 500
    expect(actions.map((a) => [a.action, a.at])).toEqual([[{ skill: "flee" }, 500]]);
    expect(logs).toHaveLength(0); // the tick still waits for instinct before logging
    await vi.advanceTimersByTimeAsync(300);
    expect(logs[0]).toMatchObject({ action: { skill: "flee" }, winner: { region: "reflex" } });
    expect(logs[0]!.regions.map((r) => r.region)).toEqual(["reflex", "instinct"]);
    await loop.stop();
  });

  it("logs a failing region and still acts on the others", async () => {
    const broken: Region = {
      name: "broken",
      layer: 0,
      everyMs: 0,
      run: () => {
        throw new Error("boom");
      },
    };
    const { loop, logs, errors } = setup([broken, proposer("instinct", 1, "mine", 0.5)]);
    loop.start();
    await vi.advanceTimersByTimeAsync(500);
    await loop.stop();
    expect(errors).toEqual([]);
    expect(logs[0]!.regions[0]).toMatchObject({ region: "broken", error: "boom", proposals: [] });
    expect(logs[0]!.action).toEqual({ skill: "mine" });
  });

  it("gives up on a region after its timeout", async () => {
    const slow = { ...proposer("slow", 1, "mine", 1, 5000), timeoutMs: 200 };
    const { loop, logs } = setup([slow]);
    loop.start();
    await vi.advanceTimersByTimeAsync(700);
    await loop.stop();
    expect(logs[0]!.regions[0]).toMatchObject({ region: "slow", error: "timed out after 200 ms" });
    expect(logs[0]!.action).toEqual({ keepGoing: true });
  });

  it("clamps urgency to 0..1", async () => {
    const { loop, logs } = setup([proposer("loud", 0, "flee", 7)]);
    loop.start();
    await vi.advanceTimersByTimeAsync(500);
    await loop.stop();
    expect(logs[0]!.winner?.urgency).toBe(1);
  });

  describe("different body parts at the same time", () => {
    const isLook = (c: { action: Action }) => "skill" in c.action && c.action.skill === "look_at";

    it("an arbiter with `choose` is given every candidate and says itself what runs alongside; `isSide` is not asked", async () => {
      const regions = [proposer("brainstem", 0, "look_at", 0.9), proposer("instinct", 1, "go_to", 0.5)];
      const side: Action[] = [];
      const seen: number[] = [];
      const arbiter: Arbiter = {
        name: "channels",
        pick: () => null,
        choose(candidates) {
          seen.push(candidates.length);
          return { winner: candidates.find((c) => c.region === "instinct") ?? null, alongside: candidates.filter((c) => c.region === "brainstem") };
        },
      };
      const { loop, logs, actions } = setup(regions, { arbiter, alongside: { onAction: (a) => void side.push(a) } });
      loop.start();
      await vi.advanceTimersByTimeAsync(500);
      await loop.stop();
      expect(seen).toEqual([2]);
      expect(actions.map((a) => a.action)).toEqual([{ skill: "go_to" }]);
      expect(side).toEqual([{ skill: "look_at" }]);
      expect(logs[0]).toMatchObject({ winner: { region: "instinct" }, alongside: { region: "brainstem" } });
    });

    it("an arbiter that asks for another choice soon gets the next tick by then", async () => {
      const arbiter: Arbiter = { name: "waits", pick: (candidates) => candidates[0] ?? null, againInMs: () => 200 };
      const { loop, logs } = setup([proposer("instinct", 1, "go_to", 0.5)], { arbiter });
      loop.start();
      await vi.advanceTimersByTimeAsync(500 + 200 + 200 + 10);
      await loop.stop();
      expect(logs.length).toBe(3);
    });

    it("a candidate marked to run alongside does not compete, and is acted on after the main action", async () => {
      const side: Action[] = [];
      // The look is at full urgency: without the option it would win outright.
      const regions = [proposer("brainstem", 0, "look_at", 1), proposer("instinct", 1, "eat", 0.6)];
      const { loop, logs, actions } = setup(regions, { alongside: { isSide: isLook, onAction: (a) => void side.push(a) } });
      loop.start();
      await vi.advanceTimersByTimeAsync(600);
      await loop.stop();
      expect(actions[0]!.action).toEqual({ skill: "eat" });
      expect(side[0]).toEqual({ skill: "look_at" });
      expect(logs[0]).toMatchObject({ winner: { region: "instinct" }, alongside: { region: "brainstem", action: { skill: "look_at" } } });
    });

    it("without the option the same look simply wins", async () => {
      const { loop, logs, actions } = setup([proposer("brainstem", 0, "look_at", 1), proposer("instinct", 1, "eat", 0.6)]);
      loop.start();
      await vi.advanceTimersByTimeAsync(600);
      await loop.stop();
      expect(actions[0]!.action).toEqual({ skill: "look_at" });
      expect(logs[0]).not.toHaveProperty("alongside");
    });
  });

  it("rejects two regions with the same name", () => {
    expect(() => setup([proposer("a", 0, "x", 1), proposer("a", 1, "y", 1)])).toThrow(/Two regions/);
  });

  describe("background regions", () => {
    /** Writes a goal every `everyMs`, taking `delayMs`; counts its runs. */
    function planner(everyMs: number, delayMs: number) {
      const runs: number[] = [];
      const region: Region = {
        name: "prefrontal",
        layer: 2,
        everyMs,
        async run(ws: Workspace) {
          runs.push(Date.now());
          await wait(delayMs);
          ws.setGoal({ text: `goal ${runs.length}`, steps: [], reason: "test" });
          return { proposals: [] };
        },
      };
      return { region, runs };
    }

    it("never makes a tick wait, and shares its goal through the workspace", async () => {
      const { region, runs } = planner(10_000, 1200);
      const seen: (string | undefined)[] = [];
      const reader: Region = {
        name: "instinct",
        layer: 1,
        everyMs: 0,
        run(ws) {
          seen.push(ws.goal?.text);
          return { proposals: [] };
        },
      };
      const { loop, logs } = setup([reader, region]);
      loop.start();
      await vi.advanceTimersByTimeAsync(2000); // ticks at 500, 1000, 1500, 2000; planner done at 1700
      await loop.stop();

      expect(runs).toEqual([500]);
      expect(logs.map((l) => l.tick)).toEqual([0, 1, 2, 3]);
      expect(seen).toEqual([undefined, undefined, undefined, "goal 1"]);
      expect(logs[3]!.goal).toMatchObject({ text: "goal 1", setBy: "prefrontal" });
      expect(logs[3]!.regions).toContainEqual(expect.objectContaining({ region: "prefrontal", background: true }));
    });

    it("runs again once everyMs has passed", async () => {
      const { region, runs } = planner(1000, 10);
      const { loop } = setup([region]);
      loop.start();
      await vi.advanceTimersByTimeAsync(2600);
      await loop.stop();
      expect(runs).toEqual([500, 1500, 2500]);
    });

    it("keeps its proposals in play until it runs again", async () => {
      const urger: Region = { ...proposer("urger", 2, "sleep", 0.7), everyMs: 60_000 };
      const { loop, logs } = setup([urger, proposer("instinct", 1, "mine", 0.5)]);
      loop.start();
      await vi.advanceTimersByTimeAsync(1500);
      await loop.stop();
      // Tick 0 starts the run; ticks 1 and 2 see its proposal.
      expect(logs.map((l) => l.action)).toEqual([{ skill: "mine" }, { skill: "sleep" }, { skill: "sleep" }]);
    });
  });

  describe("early trigger", () => {
    function earlySetup(regions: Region[]) {
      const world = { danger: 0 };
      const logs: TickLog[] = [];
      const loop = createBrainLoop({
        regions,
        arbiter: highestUrgency,
        getState: (): State => ({ schemaVersion: 1, tick: 0, timestamp: Date.now(), data: { danger: world.danger } }),
        onAction: () => {},
        logger: { log: (e) => logs.push(e) },
        isSignificantChange: (prev, next) => prev.data.danger !== next.data.danger,
      });
      return { loop, logs, world };
    }

    it("ticks at once on a significant change instead of waiting for the timer", async () => {
      const { loop, logs, world } = earlySetup([proposer("r", 0, "idle", 0.1)]);
      loop.start();
      await vi.advanceTimersByTimeAsync(550);
      expect(logs).toHaveLength(1);
      world.danger = 1;
      await vi.advanceTimersByTimeAsync(150);
      expect(logs.map((l) => l.state.data.danger)).toEqual([0, 1]);
      await loop.stop();
    });

    it("keeps at least 150 ms between ticks", async () => {
      const { loop, logs, world } = earlySetup([proposer("r", 0, "idle", 0.1)]);
      loop.start();
      await vi.advanceTimersByTimeAsync(500);
      world.danger = 1;
      await vi.advanceTimersByTimeAsync(100);
      expect(logs).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(100);
      expect(logs).toHaveLength(2);
      await loop.stop();
    });

    it("never starts a second tick while one is in flight", async () => {
      const { loop, logs, world } = earlySetup([proposer("r", 0, "idle", 0.1, 400)]);
      loop.start();
      await vi.advanceTimersByTimeAsync(500);
      world.danger = 1;
      await vi.advanceTimersByTimeAsync(300);
      expect(logs).toHaveLength(0);
      await vi.advanceTimersByTimeAsync(200);
      expect(logs).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(400);
      expect(logs.map((l) => l.state.data.danger)).toEqual([0, 1]);
      await loop.stop();
    });
  });
});
