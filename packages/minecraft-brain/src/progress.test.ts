import { describe, expect, it } from "vitest";
import type { State } from "@familiar/contracts";
import { SCHEMA_VERSION, type MinecraftStateData } from "@familiar/minecraft";
import { createGroundTrail, createPositionProgress, madeProgress, TRAIL } from "./progress.js";
import { fakeData } from "./state.test-helper.js";

const at = (x: number, y: number, timestamp: number): State => ({ schemaVersion: SCHEMA_VERSION, tick: 0, timestamp, data: { ...(fakeData({ self: { position: { x, y, z: 0 } } }) as MinecraftStateData) } });

describe("whether the bot got somewhere between two ticks", () => {
  it("counts a closer approach and actual pickups only once per harvest", () => {
    const progress = createPositionProgress();
    const run = { skill: "harvest", target: "pos:5,64,0", startedAt: 1 };
    const state = (x: number, logs = 0, stuck = false): State => ({
      schemaVersion: SCHEMA_VERSION, tick: x, timestamp: x * 100,
      data: { ...fakeData({ self: { position: { x, y: 64, z: 0 }, inventory: { oak_log: logs },
        locomotion: { gait: "walk", moving: true, pattern: "walk", stuck } },
        nearby: { blocks: [{ id: run.target, type: "oak_log", dist: 5 - x }] } }) },
    });
    expect(progress(state(0), state(2), run)).toBe(true);
    expect(progress(state(2), state(1), run)).toBe(false);
    expect(progress(state(1), state(2), run)).toBe(false);
    expect(progress(state(2), state(3, 0, true), run)).toBe(false);
    expect(progress(state(3), state(3, 1), run)).toBe(true);
    expect(progress(state(3), state(3, 1), run)).toBe(false);
    expect(progress(state(0), state(2), { ...run, startedAt: 500 })).toBe(true);
    expect(progress(state(0), state(2), { ...run, target: "nearest:oak_log" })).toBeNull();
  });

  it("ground covered is new ground: walking on is, bobbing over the same few spots is not", () => {
    const trail = createGroundTrail();
    // Walking east, a block a tick: every tick is progress.
    for (let i = 1; i <= 6; i++) expect(madeProgress(at(i - 1, 64, i * 300), at(i, 64, (i + 1) * 300), [], [], trail)).toBe(true);
    // Bobbing in water, two blocks up and down: once it has been at it a few seconds, none of it is new.
    const bob = (i: number) => at(20, 61 + (i % 2) * 2, 10_000 + i * 300);
    const bobbed = Array.from({ length: 40 }, (_, i) => madeProgress(bob(i), bob(i + 1), [], [], trail));
    expect(bobbed.slice(Math.ceil(TRAIL.lagMs / 300))).toEqual(Array(30).fill(false));
    // With no trail, any move counts, as before.
    expect(madeProgress(bob(4), bob(5), [], [])).toBe(true);
  });

  it("the trail is short: going back the way it came is soon ground covered again, and a need easing always counts", () => {
    const trail = createGroundTrail();
    madeProgress(at(0, 64, 0), at(1, 64, 300), [], [], trail);
    // Back at the same spot five seconds later: been there. Once the trail has run out: ground covered again.
    expect(madeProgress(at(2, 64, 5000), at(1, 64, 5300), [], [], trail)).toBe(false);
    const later = 5300 + TRAIL.keepMs;
    expect(madeProgress(at(2, 64, later), at(1, 64, later + 300), [], [], trail)).toBe(true);
    expect(madeProgress(at(1, 64, later + 600), at(1, 64, later + 900), [{ name: "hunger", level: 0.5 }], [{ name: "hunger", level: 0.4 }], trail)).toBe(true);
  });
});

it("uses new closest approaches for walking and harvesting, resetting at a new target", () => {
  const update = createPositionProgress();
  const run = { skill: "go_to", target: "pos:5,64,0", startedAt: 5 };
  expect(update(at(0,64,0), at(2,64,1), run)).toBe(true);
  expect(update(at(2,64,1), at(1,64,2), run)).toBe(false);
  expect(update(at(1,64,2), at(2,64,3), run)).toBe(false);
  expect(update(at(2,64,3), at(3,64,4), { ...run, target: "pos:12,64,0" })).toBe(true);
});
