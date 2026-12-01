import { describe, expect, it } from "vitest";
import { createWorkspace } from "@familiar/core";
import { createBondStore } from "./bonds.js";
import { OXYTOCIN_SIGNAL, peerVigilanceFactor, socialReliefOf, SYNCHRONY_SIGNAL } from "./effects.js";
import { createOxytocinRegion } from "./oxytocin-region.js";
import { DEFAULT_OXYTOCIN, oxytocinProblem } from "./settings.js";

describe("oxytocin & parochial bonding", () => {
  it("starts strangers at strangerTrust and builds trust faster around a lit hearth", () => {
    const cold = createBondStore();
    const hearth = createBondStore();
    expect(cold.trustOf("Ada")).toBe(DEFAULT_OXYTOCIN.strangerTrust);

    cold.observeCoPresence("Ada", 120, { atHearth: false, now: 10_000 });
    hearth.observeCoPresence("Ada", 120, { atHearth: true, synchrony: true, now: 10_000 });

    expect(hearth.trustOf("Ada", 10_000)).toBeGreaterThan(cold.trustOf("Ada", 10_000));
    expect(hearth.get("Ada", 10_000).familiarity).toBeGreaterThan(cold.get("Ada", 10_000).familiarity);
  });

  it("rewards sharing and helping, and drops trust sharply on betrayal", () => {
    const bonds = createBondStore();
    const afterShare = bonds.recordAct("Bram", "received", 1_000);
    expect(afterShare.trust).toBeCloseTo(DEFAULT_OXYTOCIN.strangerTrust + DEFAULT_OXYTOCIN.shareBoost, 3);
    expect(afterShare.reciprocity).toBe(1);

    const afterBetray = bonds.recordAct("Bram", "betrayed", 2_000);
    expect(afterBetray.trust).toBeLessThan(DEFAULT_OXYTOCIN.strangerTrust);
    expect(afterBetray.reciprocity).toBe(-1);
  });

  it("applies parochial vigilance: damps vigilance for trusted allies, sharpens for distrusted rivals", () => {
    expect(peerVigilanceFactor(0.85, 0.8)).toBeLessThan(0.6);
    expect(peerVigilanceFactor(0.05, 0.8)).toBeGreaterThan(1.1);
    expect(socialReliefOf([{ trust: 0.8, dist: 3 }], true)).toBeGreaterThan(socialReliefOf([{ trust: 0.25, dist: 10 }], false));
  });

  it("runs as a layer-0 region and publishes oxytocin and synchrony signals", () => {
    const store = createWorkspace();
    const bonds = createBondStore({ Ada: { trust: 0.75, familiarity: 0.6, reciprocity: 1, lastSeen: 1_000 } });
    const region = createOxytocinRegion({
      bonds,
      moment: () => ({ peers: [{ name: "Ada", dist: 3, synchrony: true }], atHearth: true }),
    });

    store.update({ schemaVersion: 1, tick: 1, timestamp: 2_000, data: {} }, null);
    region.run(store.viewFor("oxytocin"), new AbortController().signal);
    store.update({ schemaVersion: 1, tick: 2, timestamp: 5_000, data: {} }, null);
    region.run(store.viewFor("oxytocin"), new AbortController().signal);

    expect(store.signals()[OXYTOCIN_SIGNAL]?.value).toBeGreaterThan(DEFAULT_OXYTOCIN.resting);
    expect(store.signals()[SYNCHRONY_SIGNAL]?.value).toBeGreaterThan(0);
    expect(oxytocinProblem(DEFAULT_OXYTOCIN)).toBeNull();
  });
});
