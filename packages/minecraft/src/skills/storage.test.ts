import { describe, expect, it } from "vitest";
import { excessOver, toDeposit } from "./deposit-items.js";
import { accessibleInventoryOf, chestReachFactor, countByName } from "../encode/encode-self.js";
import { fakeBot } from "../primitives/fake-bot.test-helper.js";
import { containerAt, deriveStorageDraw, deriveWorkingKit, stillWanted } from "./storage.js";

const stack = (name: string, count: number, type = 1) => ({ type, name, count });

describe("stillWanted", () => {
  it("is what the goal wants minus what the bot carries", () => {
    const carried = countByName([stack("bread", 2), stack("bread", 1), stack("torch", 20)]);
    expect(stillWanted([{ item: "bread", count: 8 }, { item: "torch", count: 16 }, { item: "stone_sword", count: 1 }], carried)).toEqual([
      { item: "bread", count: 5 },
      { item: "stone_sword", count: 1 },
    ]);
  });

  it("is nothing when the goal wants nothing", () => {
    expect(stillWanted([], countByName([stack("bread", 2)]))).toEqual([]);
  });
});

describe("excessOver", () => {
  it("stores everything beyond what the goal keeps, by item type", () => {
    const items = [stack("bread", 10, 1), stack("cobblestone", 64, 2), stack("cobblestone", 30, 2), stack("stone_sword", 1, 3)];
    expect(excessOver(items, { bread: 8, stone_sword: 1 })).toEqual([stack("bread", 2, 1), stack("cobblestone", 94, 2)]);
  });
});

describe("containerAt", () => {
  it("resolves pos:x,y,z, nearest:<container> and shulker boxes, and rejects non-containers", () => {
    const { ctx } = fakeBot({ blocks: { "2,63,0": "chest", "0,63,3": "red_shulker_box", "1,63,0": "stone" } });
    expect(containerAt(ctx.bot, "pos:2,63,0")?.name).toBe("chest");
    expect(containerAt(ctx.bot, "nearest:chest")?.name).toBe("chest");
    expect(containerAt(ctx.bot, "pos:0,63,3")?.name).toBe("red_shulker_box");
    expect(containerAt(ctx.bot, "pos:1,63,0")).toBeNull();
  });
});

describe("universal accessible wealth & dynamic working kit", () => {
  it("conserves accessible wealth at camp (<= 8m) and discounts smoothly with travel distance and decayed trust", () => {
    expect(chestReachFactor(2)).toBe(1);
    expect(chestReachFactor(8)).toBe(1);
    expect(chestReachFactor(40)).toBeCloseTo(0.5);

    const beforeDeposit = accessibleInventoryOf({ bread: 12, cobblestone: 64 }, { x: 0, y: 63, z: 0 }, []);
    const afterDepositAtCamp = accessibleInventoryOf(
      { bread: 4 },
      { x: 2, y: 63, z: 0 },
      [{ position: { x: 0, y: 63, z: 0 }, trust: 1, contents: { bread: 8, cobblestone: 64 } }],
    );
    // Moving items into a nearby chest preserves exact accessible counts!
    expect(afterDepositAtCamp).toEqual(beforeDeposit);

    // 40m away from camp (`reach = 0.5`), the 8 stored loaves count as 4 accessible loaves (`4 + 4 = 8`).
    const farFromCamp = accessibleInventoryOf(
      { bread: 4 },
      { x: 40, y: 63, z: 0 },
      [{ position: { x: 0, y: 63, z: 0 }, trust: 1, contents: { bread: 8 } }],
    );
    expect(farFromCamp.bread).toBeCloseTo(8);
  });

  it("derives working kit from best capability tools and learned provisionTarget without per-item hardcoding", () => {
    const fb = fakeBot({
      blocks: { "2,63,0": "chest" },
      items: [
        { name: "bread", type: 1, count: 12 },
        { name: "torch", type: 2, count: 20 },
        { name: "stone_pickaxe", type: 3, count: 1 },
        { name: "wooden_pickaxe", type: 4, count: 1 },
        { name: "cobblestone", type: 5, count: 64 },
        { name: "wheat_seeds", type: 6, count: 32 },
      ],
    });
    (fb.state.registry as unknown as { foodsByName: Record<string, { foodPoints: number }> }).foodsByName = {
      bread: { foodPoints: 5 },
    };
    const kitBase = deriveWorkingKit(fb.ctx);
    // Keeps 1 best pickaxe (`stone_pickaxe`, NOT redundant `wooden_pickaxe`), 50% food target (4), 50% torch target (8), 0 bulk!
    expect(kitBase).toMatchObject({ stone_pickaxe: 1, bread: 4, torch: 8 });
    expect(kitBase.wooden_pickaxe).toBeUndefined();
    expect(kitBase.cobblestone).toBeUndefined();
    expect(kitBase.wheat_seeds).toBeUndefined();

    // When TargetMemory raises `food_stock` target to 16 after expedition shortages, working kit automatically scales to 8!
    const scaledKit = deriveWorkingKit({
      ...fb.ctx,
      provisionTarget: (n) => (n === "food_stock" ? 16 : 16),
    });
    expect(scaledKit.bread).toBe(8);

    const deposited = toDeposit(fb.ctx);
    expect(Object.fromEntries(deposited.map((d) => [d.name, d.count]))).toEqual({
      bread: 8,
      torch: 12,
      wooden_pickaxe: 1,
      cobblestone: 64,
      wheat_seeds: 32,
    });
  });

  it("draws only the fair travel ration from shared storage without emptying the camp chest", () => {
    const hungryMate = fakeBot({ blocks: { "2,63,0": "chest" }, items: [] });
    (hungryMate.state.registry as unknown as { foodsByName: Record<string, { foodPoints: number }> }).foodsByName = {
      bread: { foodPoints: 5 },
    };
    const draws = deriveStorageDraw(hungryMate.ctx, { bread: 10, torch: 14, wooden_pickaxe: 1 });
    expect(draws).toEqual([
      { item: "bread", count: 4 },
      { item: "torch", count: 8 },
      { item: "wooden_pickaxe", count: 1 },
    ]);
  });

  it("overlays plan.wants additively onto the baseline working kit so deposit_items never strips active tools", () => {
    const fb = fakeBot({
      blocks: { "2,63,0": "chest" },
      items: [
        { name: "wooden_pickaxe", type: 1, count: 2 },
        { name: "wooden_sword", type: 2, count: 1 },
        { name: "wooden_axe", type: 3, count: 1 },
        { name: "birch_planks", type: 4, count: 18 },
        { name: "dirt", type: 5, count: 10 },
      ],
    });
    const ctxWithWants = {
      ...fb.ctx,
      wants: () => [{ item: "birch_planks", count: 6 }],
    };

    const kit = deriveWorkingKit(ctxWithWants);
    // Retains 1 best of each capability tool PLUS the 6 requested birch_planks
    expect(kit).toMatchObject({
      wooden_pickaxe: 1,
      wooden_sword: 1,
      wooden_axe: 1,
      birch_planks: 6,
    });

    // Deposits the duplicate wooden_pickaxe, excess 12 birch_planks, and 10 dirt — never stripping the active tools!
    const deposited = toDeposit(ctxWithWants);
    expect(Object.fromEntries(deposited.map((d) => [d.name, d.count]))).toEqual({
      wooden_pickaxe: 1,
      birch_planks: 12,
      dirt: 10,
    });
  });
});
