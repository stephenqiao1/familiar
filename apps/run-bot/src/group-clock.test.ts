import type { ChildProcess } from "node:child_process";
import { EventEmitter } from "node:events";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createBrainLoop } from "@familiar/core";
import { createBondStore } from "@familiar/neuromodulators";
import type { MinecraftStateData } from "@familiar/minecraft";
import type { State } from "@familiar/contracts";
import { changedWhileSlow, GroupClock, groupPacing, localPace } from "./group-clock.js";

function bot(clock: GroupClock, name: string) {
  const send = vi.fn();
  const child = Object.assign(new EventEmitter(), { connected: true, send });
  clock.attach(child as unknown as ChildProcess, name);
  return {
    report: (pace: number, ...peers: string[]) => child.emit("message", { pace, peers }),
    last: () => send.mock.calls.at(-1)?.[0],
    leave: () => child.emit("disconnect"),
  };
}

function observation() {
  return {
    time: { isNight: false },
    self: { health: 20, air: 20, food: 20, inventory: { bread: 2 }, support: { edges: 0 }, velocity: { onGround: true }, locomotion: { moving: false } },
    current: null, nearby: { players: [], mobs: [], sudden: [], heard: [], hazards: [] },
  } as unknown as MinecraftStateData;
}

afterEach(() => vi.useRealTimers());

describe("group decision intervals", () => {
  it("propagates urgency across a connected group and lets a separate camp stay idle", () => {
    const clock = new GroupClock();
    const a = bot(clock, "a"), b = bot(clock, "b"), c = bot(clock, "c"), d = bot(clock, "d");
    a.report(3, "b"); b.report(3, "c"); c.report(2); d.report(3);
    expect(a.last()).toEqual({ groupRate: 2 });
    c.report(1);
    for (const member of [a, b, c]) expect(member.last()).toEqual({ groupRate: 1 });
    expect(d.last()).toEqual({ groupRate: 3 });
    b.report(3);
    expect(a.last()).toEqual({ groupRate: 3 });
    expect(c.last()).toEqual({ groupRate: 1 });
    a.report(2, "b");
    expect(b.last()).toEqual({ groupRate: 2 });
  });

  it("keeps normal speed for unknown, silent or disconnected neighbours", () => {
    vi.useFakeTimers();
    const clock = new GroupClock();
    const a = bot(clock, "a"), b = bot(clock, "b");
    a.report(3, "b");
    expect(a.last()).toEqual({ groupRate: 1 });
    b.report(3);
    expect(a.last()).toEqual({ groupRate: 3 });
    vi.advanceTimersByTime(3000);
    a.report(3, "b");
    expect(a.last()).toEqual({ groupRate: 1 });
    b.report(3);
    b.leave();
    expect(a.last()).toEqual({ groupRate: 1 });
    a.report(3);
    expect(a.last()).toEqual({ groupRate: 3 });
  });

  it("reduces real loop ticks but wakes on approach, completion and lost coordination", async () => {
    vi.useFakeTimers();
    const channel = Object.assign(new EventEmitter(), { connected: true, send: vi.fn() });
    vi.stubGlobal("process", channel);
    try {
      const pace = groupPacing(["a", "b"]);
      const ticks: number[] = [];
      const start = Date.now();
      let players = ["b"], data = observation();
      const loop = createBrainLoop({
        regions: [], arbiter: { name: "wait", pick: () => null }, onAction: () => {},
        getState: () => {
          pace.observe(localPace(data, false, Infinity, Date.now()), players);
          return { tick: 0, timestamp: Date.now(), schemaVersion: 1, data } as unknown as State;
        },
        intervalMs: () => pace.interval(500), isSignificantChange: pace.wake,
        logger: { log: tick => ticks.push(tick.timestamp - start) },
      });
      loop.start();
      await vi.advanceTimersByTimeAsync(500);
      channel.emit("message", { groupRate: 3 });
      await vi.advanceTimersByTimeAsync(2000);
      expect(ticks).toEqual([500, 1000, 2500]);
      players = ["b", "Visitor"];
      await vi.advanceTimersByTimeAsync(250);
      expect(ticks.at(-1)).toBe(2700);
      expect(channel.send.mock.calls.at(-1)?.[0]).toEqual({ pace: 1, peers: ["b"] });
      players = ["b"];
      data = { ...data, current: { skill: "harvest", target: "log", secondsRunning: 0 } };
      channel.emit("message", { groupRate: 2 });
      await vi.advanceTimersByTimeAsync(600);
      const before = ticks.length;
      data = observation();
      await vi.advanceTimersByTimeAsync(200);
      expect(ticks.length).toBe(before + 1);
      expect(pace.interval(500)).toBe(1000);
      // A stock change must reach the next decision even in an idle camp
      // with no player approach or change in the group's recommendation.
      channel.emit("message", { groupRate: 3 });
      await vi.advanceTimersByTimeAsync(1100);
      const idleTicks = ticks.length;
      const changes: Record<string, number>[] = [{}, { bread: 2 }];
      for (const inventory of changes) {
        data = { ...data, self: { ...data.self, inventory, foodItems: inventory.bread ?? 0 } };
        await vi.advanceTimersByTimeAsync(250);
      }
      expect(ticks.length).toBe(idleTicks + 2);
      expect(pace.interval(150)).toBe(150);
      await vi.advanceTimersByTimeAsync(3100);
      expect(pace.interval(500)).toBe(500);
      await loop.stop();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("keeps deadlines in world time across both kept and broken commitments", () => {
    const data = observation(), bonds = createBondStore();
    const pace = (now: number) => localPace(data, false, bonds.nextPromiseDueAt(), now);
    expect(pace(0)).toBe(3);
    bonds.recordPromise({ promisor: "A", promisee: "B", topic: "bread", createdAt: 0, dueAt: 3000 });
    bonds.recordPromise({ promisor: "B", promisee: "A", topic: "bread", createdAt: 0, dueAt: 6000 });
    expect(pace(1000)).toBe(2);
    expect(pace(1500)).toBe(1);
    expect(bonds.fulfillPromise("A", "bread", 2000, "B")?.status).toBe("kept");
    expect(pace(2000)).toBe(2);
    expect(pace(5000)).toBe(1);
    expect(bonds.expirePromises(6000)).toEqual([]);
    expect(bonds.expirePromises(6001)).toHaveLength(1);
    expect(bonds.expirePromises(7000)).toHaveLength(0);
    expect(pace(7000)).toBe(3);
  });

  it("recognizes work and wakes on stock, body, weather and action changes", () => {
    const original = observation();
    const changed = (data: MinecraftStateData) => changedWhileSlow(
      { data: original } as unknown as State, { data } as unknown as State);
    expect(changed(observation())).toBe(false);
    const working = observation();
    working.current = { skill: "harvest", target: "log", secondsRunning: 1 };
    expect(localPace(working, false, Infinity, 0)).toBe(2);
    expect(changed(working)).toBe(false);
    const before = { data: original, timestamp: 100 } as unknown as State;
    const crafting = observation();
    crafting.self.inventory.stick = 4;
    const after = { data: crafting, timestamp: 350 } as unknown as State;
    expect(changedWhileSlow(before, after, 500)).toBe(false);
    expect(changedWhileSlow(before, { ...after, timestamp: 600 }, 500)).toBe(true);
    for (const patch of [{ inventory: {} }, { food: 19 }, { health: 19 }, { air: 18 }, { asleep: true }]) {
      const data = observation();
      Object.assign(data.self, patch);
      expect(changed(data)).toBe(true);
    }
    const rain = observation();
    rain.time.isRaining = true;
    expect(changed(rain)).toBe(true);
  });

  it("does not keep a group awake when a bot walks past an old sound", () => {
    const data = observation();
    const sound = { type: "sound", dist: 2, msAgo: 100, loudness: 0.2, bearing: { side: "behind" as const, angle: 180 }, position: { x: 0, y: 63, z: 2 } };
    data.nearby.heard = [sound];
    expect(localPace(data, false, Infinity, 0)).toBe(1);
    sound.msAgo = 900;
    expect(localPace(data, false, Infinity, 0)).toBe(3);
    sound.type = "hurt";
    expect(localPace(data, false, Infinity, 0)).toBe(1);
  });

  it("protects critical needs and danger even when no observer is present", () => {
    for (const patch of [{ air: 19 }, { falling: true }, { inWater: true }, { onFire: true }, { food: 8 },
      { health: 6 }, { freezing: 0.1 }, { inLava: true }, { locomotion: { stuck: true } }]) {
      const data = observation();
      Object.assign(data.self, patch);
      expect(localPace(data, false, Infinity, 0)).toBe(1);
    }
    for (const patch of [{ mobs: [{ hostile: true }] }, { spoken: [{}] }, { heard: [{}] },
      { hazards: [{}] }, { sudden: [{ what: "looming" }] }]) {
      const data = observation();
      Object.assign(data.nearby, patch);
      expect(localPace(data, false, Infinity, 0)).toBe(1);
    }
    expect(localPace(observation(), true, Infinity, 0)).toBe(1);
  });
});
