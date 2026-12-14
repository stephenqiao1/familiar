import { describe, expect, it } from "vitest";
import type { State } from "@familiar/contracts";
import { SCHEMA_VERSION, type MinecraftStateData } from "@familiar/minecraft";
import { createGroundTrail, madeProgress, TRAIL } from "./progress.js";
import { fakeData } from "./state.test-helper.js";

const at = (x: number, y: number, timestamp: number): State => ({ schemaVersion: SCHEMA_VERSION, tick: 0, timestamp, data: { ...(fakeData({ self: { position: { x, y, z: 0 } } }) as MinecraftStateData) } });

describe("whether the bot got somewhere between two ticks", () => {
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
