import {
  canonicalGridKey,
  classifyGearAttributes,
  createRecipeBook,
  gearWeightsOf,
  generateTinkerHypotheses,
  scoreGear,
} from "@familiar/minecraft";
import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";
import { describe, expect, it } from "vitest";
import { createDelayedSiteStore } from "./delayed-sites.js";

describe("Stage 2 zero-knowledge tinkering topologies", () => {
  it("generates bow, fishing_rod, arrow, boat, chest_boat, sign, trapdoor, lantern, book, and writable_book hypotheses without hardcoded output names", () => {
    const book = createRecipeBook();
    const inv: Record<string, number> = {
      oak_planks: 12,
      stick: 6,
      string: 4,
      flint: 4,
      feather: 4,
      iron_nugget: 9,
      torch: 2,
      oak_boat: 1,
      chest: 1,
      paper: 4,
      leather: 2,
      book: 1,
      ink_sac: 2,
    };

    const hyps = generateTinkerHypotheses(inv, book, true, 64);
    const keys = new Set(hyps.map((h) => canonicalGridKey(h.size, h.grid)));

    // Bow: [null, stick, string, stick, null, string, null, stick, string]
    expect(keys.has(canonicalGridKey(3, [null, "stick", "string", "stick", null, "string", null, "stick", "string"]))).toBe(true);
    // Fishing rod: [null, null, stick, null, stick, string, stick, null, string]
    expect(keys.has(canonicalGridKey(3, [null, null, "stick", null, "stick", "string", "stick", null, "string"]))).toBe(true);
    // Arrow: [null, flint, null, null, stick, null, null, feather, null]
    expect(keys.has(canonicalGridKey(3, [null, "flint", null, null, "stick", null, null, "feather", null]))).toBe(true);
    // Boat: [oak_planks, null, oak_planks, oak_planks, oak_planks, oak_planks, null, null, null]
    expect(keys.has(canonicalGridKey(3, ["oak_planks", null, "oak_planks", "oak_planks", "oak_planks", "oak_planks", null, null, null]))).toBe(true);
    // Chest boat: [oak_boat, chest, null, null]
    expect(keys.has(canonicalGridKey(2, ["oak_boat", "chest", null, null]))).toBe(true);
    // Sign: [oak_planks x6, null, stick, null]
    expect(keys.has(canonicalGridKey(3, ["oak_planks", "oak_planks", "oak_planks", "oak_planks", "oak_planks", "oak_planks", null, "stick", null]))).toBe(true);
    // Trapdoor: [null x3, oak_planks x6]
    expect(keys.has(canonicalGridKey(3, [null, null, null, "oak_planks", "oak_planks", "oak_planks", "oak_planks", "oak_planks", "oak_planks"]))).toBe(true);
    // Lantern: [iron_nugget x4, torch, iron_nugget x4]
    expect(
      keys.has(
        canonicalGridKey(3, [
          "iron_nugget",
          "iron_nugget",
          "iron_nugget",
          "iron_nugget",
          "torch",
          "iron_nugget",
          "iron_nugget",
          "iron_nugget",
          "iron_nugget",
        ]),
      ),
    ).toBe(true);
    // Book & writable_book:
    expect(keys.has(canonicalGridKey(2, ["paper", "paper", "paper", "leather"]))).toBe(true);
    expect(keys.has(canonicalGridKey(2, ["book", "ink_sac", "feather", null]))).toBe(true);
  });
});

describe("Stage 2 need-weighted multi-attribute climate gear", () => {
  it("prefers iron_boots in temperate combat, but swaps to leather_boots in powder_snow / freezing conditions", () => {
    const leatherBoots = classifyGearAttributes("leather_boots")!;
    const ironBoots = classifyGearAttributes("iron_boots")!;
    const ironChest = classifyGearAttributes("iron_chestplate")!;
    const leatherChest = classifyGearAttributes("leather_chestplate")!;

    const temperateBot = {
      entity: { position: new Vec3(0, 64, 0), metadata: [] },
      inventory: { items: () => [], slots: [] },
      entities: {},
      blockAt: () => ({ name: "grass_block", light: 15, biome: { id: 1, name: "plains" } }),
    } as unknown as Bot;

    const temperateWeights = gearWeightsOf(temperateBot);
    expect(scoreGear(ironBoots, temperateWeights, false)).toBeGreaterThan(scoreGear(leatherBoots, temperateWeights, false));

    // Sub-zero powder snow (`metadata[7] = 70` freezing ticks):
    const freezingBot = {
      entity: { position: new Vec3(0, 64, 0), metadata: [0, 300, 0, 0, 0, 0, 0, 70] },
      inventory: { items: () => [{ name: "leather_boots", count: 1 }], slots: [] },
      entities: {},
      blockAt: () => ({ name: "powder_snow", light: 15, biome: { id: 2, name: "frozen_peaks" } }),
    } as unknown as Bot;

    const subZeroWeights = gearWeightsOf(freezingBot);
    // `leather_boots` beats `iron_boots` on the feet slot to prevent sinking & freezing:
    expect(scoreGear(leatherBoots, subZeroWeights, false)).toBeGreaterThan(scoreGear(ironBoots, subZeroWeights, false));
    // While `leather_boots` provides thermal immunity (`alreadyInsulatedElsewhere = true`), `iron_chestplate` stays preferred on torso!
    expect(scoreGear(ironChest, subZeroWeights, true)).toBeGreaterThan(scoreGear(leatherChest, subZeroWeights, true));
  });
});

describe("Stage 2 delayed-return sites and watercraft pattern selection", () => {
  it("tracks passive trap yield rates and surfaces due sites after replenishment window", () => {
    const store = createDelayedSiteStore();
    const s1 = store.register({ x: 10, y: 64, z: 10, kind: "snare", mechanism: "sweet_berry_bush", builtAt: 1_000, lastCheckedAt: 1_000 });
    const s2 = store.register({ x: -20, y: 64, z: 5, kind: "snare", mechanism: "cactus", builtAt: 1_000, lastCheckedAt: 1_000 });

    expect(store.dueSites(20_000, 40_000)).toHaveLength(0);
    store.recordCheck(s1.id, 3, 45_000);
    store.recordCheck(s2.id, 0, 45_000);

    const due = store.dueSites(95_000, 40_000);
    expect(due.map((d) => d.id)).toEqual([s1.id, s2.id]);
  });
});
