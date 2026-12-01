import type { ReflexRule, State } from "@familiar/contracts";
import { createWorkspace } from "@familiar/core";
import { describe, expect, it } from "vitest";
import { createMedullaRegion, type MedullaOptions, type Vitals } from "./medulla-region.js";

const signal = new AbortController().signal;
const well: Vitals = { health: 1, air: 0, hunger: 0, sick: 0 };
const body = (state: State) => ({ ...well, ...(state.data as Partial<Vitals>) });

function medulla(over: Partial<MedullaOptions> = {}) {
  const store = createWorkspace();
  const region = createMedullaRegion({ vitals: body, share: 1, ...over });
  let ms = 0;
  const tick = async (reading: Partial<Vitals> = {}, afterMs = 500) => {
    ms += afterMs;
    store.update({ schemaVersion: 1, tick: 0, timestamp: ms, data: { ...reading } }, null);
    return region.run(store.viewFor("medulla"), signal);
  };
  const value = (name: string) => store.signals()[name]?.value;
  return { store, tick, value };
}

describe("createMedullaRegion", () => {
  it("runs every tick on the fastest layer", () => {
    expect(createMedullaRegion({ vitals: body, share: 1 })).toMatchObject({ name: "medulla", layer: 0, everyMs: 0 });
  });

  it("shares only the four vanilla-accessible vital signs: air, hunger, hurt and sick", async () => {
    const { tick, value, store } = medulla();
    const out = await tick({ health: 0.6, air: 0.4, hunger: 0.7, sick: 0.5 });
    expect([value("air"), value("hunger"), value("hurt"), value("sick")]).toEqual([0.4, 0.7, expect.closeTo(0.4), 0.5]);
    expect(Object.keys(store.signals()).sort()).toEqual(["air", "hunger", "hurt", "sick"]);
    expect(out.trace?.vitals).toMatchObject({ hurt: expect.closeTo(0.4), sick: 0.5 });
    expect(out.proposals).toEqual([]);
  });

  it("hurt reflects standing missing health, and resets cleanly when a new body spawns whole", async () => {
    const { tick, value } = medulla();
    await tick({ deaths: 0 });
    await tick({ deaths: 0, health: 0.2, hunger: 0.9, sick: 1 });
    expect(value("hurt")).toBeCloseTo(0.8);
    await tick({ deaths: 1 });
    expect([value("hurt"), value("sick"), value("hunger")]).toEqual([0, 0, 0]);
  });

  it("shares nothing with sharing off, but still traces the readings", async () => {
    const { tick, store } = medulla({ share: 0 });
    const out = await tick({ hunger: 0.5 });
    expect(store.signals()).toEqual({});
    expect(out.trace?.vitals).toMatchObject({ hunger: 0.5 });
  });

  describe("urges", () => {
    const breathe: ReflexRule = { name: "need_air", kind: "soft", check: (ws) => ((ws.state.data as Partial<Vitals>).air ?? 0) > 0.4 ? { action: { skill: "surface" }, urgency: 0.6, reason: "short of breath" } : null };

    it("proposes what an urge asks for, scaled by its gain and capped below 1, and says why", async () => {
      const { tick } = medulla({ urges: [breathe], gainOf: () => 1.4 });
      expect((await tick()).proposals).toEqual([]);
      const out = await tick({ air: 0.5 });
      expect(out.proposals).toEqual([{ action: { skill: "surface" }, urgency: expect.closeTo(0.84), reason: "short of breath" }]);
      expect(out.trace?.urges).toEqual([{ rule: "need_air", kind: "soft", skill: "surface", base: 0.6, gain: 1.4, urgency: expect.closeTo(0.84), why: "short of breath" }]);
      const loud = medulla({ urges: [breathe], gainOf: () => 9 });
      expect((await loud.tick({ air: 0.5 })).proposals[0]?.urgency).toBe(0.95);
    });

    it("shares the strongest urge as `urge`, and 0 when none fires", async () => {
      const { tick, value } = medulla({ urges: [breathe] });
      await tick();
      expect(value("urge")).toBe(0);
      await tick({ air: 0.5 });
      expect(value("urge")).toBeCloseTo(0.6);
      await tick();
      expect(value("urge")).toBe(0);
    });

    it("keeps running while the body sleeps, and notes an urge that fires then", async () => {
      const { tick } = medulla({ urges: [breathe], asleep: () => true });
      expect((await tick()).trace?.urgeWhileAsleep).toBeUndefined();
      expect((await tick({ air: 0.5 })).trace?.urgeWhileAsleep).toEqual(["need_air"]);
    });
  });

  describe("analgesia", () => {
    it("scales only the shared hurt signal: the raw trace and the urges see the damage as it is", async () => {
      const analgesia = 0.7;
      const starving: ReflexRule = { name: "hurting", kind: "soft", check: (ws) => ((ws.state.data as Partial<Vitals>).health ?? 1) < 0.9 ? { action: { skill: "eat" }, urgency: 0.8, reason: "hurt" } : null };
      const { tick, value } = medulla({ analgesiaOf: () => analgesia, urges: [starving] });
      const out = await tick({ health: 0.4 });
      expect((out.trace?.vitals as { hurt: number }).hurt).toBeCloseTo(0.6);
      expect(value("hurt")).toBeCloseTo(0.6 * 0.3);
      expect(out.proposals[0]?.urgency).toBeCloseTo(0.8);
    });
  });
});
