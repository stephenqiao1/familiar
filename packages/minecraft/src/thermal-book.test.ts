import { describe, expect, it } from "vitest";
import { createThermalBook, isCandidateThermalFuel, isCandidateThermalInput } from "./thermal-book.js";

describe("ThermalBook (zero-knowledge pyrotechnic notebook)", () => {
  it("starts empty, records fuels/transforms, tracks per-station tried inputs, and round-trips JSON", () => {
    const book = createThermalBook();
    expect(book.count()).toBe(0);
    expect(book.fuels()).toEqual([]);

    // Trying cobblestone on a campfire does NOT rule out testing cobblestone in a furnace (`cobblestone -> stone`)!
    book.markTriedInput("campfire", "cobblestone");
    expect(book.hasTriedInput("campfire", "cobblestone")).toBe(true);
    expect(book.hasTriedInput("furnace", "cobblestone")).toBe(false);

    expect(book.recordFuel("oak_planks")).toBe(true);
    expect(book.recordFuel("oak_planks")).toBe(false);
    expect(book.hasFuel("oak_planks")).toBe(true);

    expect(
      book.record({
        input: "oak_log",
        output: "charcoal",
        station: "furnace",
        learnedBy: "experiment",
        discoveredAt: 1_000,
      }),
    ).toBe(true);
    expect(
      book.record({
        input: "porkchop",
        output: "cooked_porkchop",
        station: "campfire",
        learnedBy: "experiment",
        discoveredAt: 2_000,
      }),
    ).toBe(true);

    const reloaded = createThermalBook(book.entries());
    expect(reloaded.count()).toBe(2);
    expect(reloaded.get("furnace", "oak_log")?.output).toBe("charcoal");
    expect(reloaded.forOutput("cooked_porkchop")).toHaveLength(1);
    expect(reloaded.hasTriedInput("campfire", "cobblestone")).toBe(true);
    expect(reloaded.hasFuel("oak_planks")).toBe(true);
  });

  it("filters finished multi-part gear/stations from raw thermal candidates", () => {
    expect(isCandidateThermalInput("oak_log")).toBe(true);
    expect(isCandidateThermalInput("porkchop")).toBe(true);
    expect(isCandidateThermalInput("sand")).toBe(true);
    expect(isCandidateThermalInput("clay_ball")).toBe(true);
    expect(isCandidateThermalInput("raw_iron")).toBe(true);

    expect(isCandidateThermalInput("stone_pickaxe")).toBe(false);
    expect(isCandidateThermalInput("crafting_table")).toBe(false);
    expect(isCandidateThermalInput("cooked_porkchop")).toBe(false);
    expect(isCandidateThermalInput("iron_ingot")).toBe(false);

    expect(isCandidateThermalFuel("oak_planks", false)).toBe(true);
    expect(isCandidateThermalFuel("coal", false)).toBe(true);
    expect(isCandidateThermalFuel("porkchop", true)).toBe(false);
    expect(isCandidateThermalFuel("wooden_pickaxe", false)).toBe(false);
  });
});
