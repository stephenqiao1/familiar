import { describe, expect, it } from "vitest";
import { fakeBot, item } from "./primitives/fake-bot.test-helper.js";
import { canSpend, reserveNote, setReserve, spendableInventory, spendableStacks } from "./reserve.js";
import { availableRecipe, doCraft } from "./primitives/craft.js";
import { doProbeCraftingGrid } from "./primitives/tinker-grid.js";
import { doDrop } from "./primitives/drop-item.js";
import { eat } from "./skills/eat.js";
import { toDeposit } from "./skills/deposit-items.js";
import { stillWanted } from "./skills/storage.js";
import { lookFor } from "./skills/look-for.js";

describe("a standing inventory objective", () => {
  it("shares one floor across species and stacks, without double counting temporary wants", () => {
    const { bot, ctx } = fakeBot({ items: [item("oak_log", 3), item("oak_log", 3), item("birch_log", 4)] });
    ctx.wants = () => [{ item: "log", count: 8 }];
    expect(canSpend(bot, { oak_log: 3 })).toBe(true);
    setReserve(bot, { item: "tree_log", count: 8 });
    expect(spendableInventory(bot)).toEqual({ birch_log: 2 });
    expect(spendableStacks(bot).map(i => [i.name, i.count])).toEqual([["birch_log", 2]]);
    expect(toDeposit(ctx, "item:birch_log").map(i => i.count)).toEqual([2]);
    expect(stillWanted(ctx.wants(), { oak_log: 3, birch_log: 4 })).toEqual([{ item: "log", count: 1 }]);
    ctx.wants = () => [];
    expect(canSpend(bot, { birch_log: 1, oak_log: 1 })).toBe(true);
    expect(canSpend(bot, { birch_log: 1, oak_log: 2 })).toBe(false);
    expect(bot.inventory.items().map(i => i.count)).toEqual([3, 3, 4]);
    setReserve(bot, { item: "oak_log", count: 6 });
    expect(canSpend(bot, { birch_log: 4 })).toBe(true);
    expect(canSpend(bot, { oak_log: 1 })).toBe(false);
    setReserve(bot, null);
    expect(canSpend(bot, { oak_log: 1 })).toBe(true);
    expect(() => setReserve(bot, { item: "iron_log", count: 8 })).toThrow();
  });

  it("rechecks the batch when a previously affordable recipe reaches execution", async () => {
    const { bot } = fakeBot({ items: [item("oak_log", 9)], recipes: { oak_planks: { uses: { oak_log: 1 }, makes: 4 } } });
    const recipe = bot.recipesFor(bot.registry.itemsByName.oak_planks!.id, null, 1, null)[0]!;
    setReserve(bot, { item: "log", count: 8 });
    expect(availableRecipe(bot, bot.registry.itemsByName.oak_planks!.id, null)).toBeDefined();
    await doCraft(bot, recipe, null);
    expect(availableRecipe(bot, bot.registry.itemsByName.oak_planks!.id, null)).toBeUndefined();
    await expect(doCraft(bot, recipe, null)).rejects.toThrow("reserved");
    await expect(doProbeCraftingGrid(bot, 2, ["oak_log", null, null, null], null)).rejects.toThrow("reserved");
    await expect(doDrop(bot, bot.inventory.items()[0]!, 1)).rejects.toThrow("reserved");
    expect(bot.inventory.items()[0]?.count).toBe(8);
  });

  it("keeps emergency eating available and reports the deficit until restored", () => {
    const { bot, ctx, state } = fakeBot({ items: [item("bread", 2)] });
    setReserve(bot, { item: "bread", count: 2 });
    state.food = 12;
    expect(eat.canRun(ctx)).toBe(false);
    state.food = 5;
    expect(eat.canRun(ctx)).toBe(true);
    bot.inventory.items()[0]!.count--;
    expect(reserveNote(bot)).toContain("Replenish 1");
    bot.inventory.items()[0]!.count++;
    expect(reserveNote(bot)).not.toContain("Replenish");
  });
});

describe("named search", () => {
  it("does not turn invalid or inventory-only names into exploration", async () => {
    const { ctx } = fakeBot();
    expect(lookFor.canRun(ctx)).toBe(true);
    for (const target of ["nearest:iron_log", "item:stick", "", "nearest:"]) {
      expect(lookFor.canRun(ctx, target)).toBe(false);
      expect(lookFor.whyBlocked?.(ctx, target)).toBeTruthy();
      expect((await lookFor.run(ctx, target, new AbortController().signal)).status).toBe("failed");
    }
  });
  it("recognizes the log family but does not substitute a different species", async () => {
    const { ctx } = fakeBot({ blocks: { "1,63,0": "oak_log" } });
    expect(lookFor.canRun(ctx, "nearest:tree_log")).toBe(false);
    expect(await lookFor.run(ctx, "nearest:tree_log", new AbortController().signal)).toMatchObject({ status: "done", changes: { found: "log" } });
    expect(lookFor.canRun(fakeBot().ctx, "nearest:tree_log")).toBe(true);
    for (const name of ["discovery:oak_log", "nearest oak log", "oak_log"]) {
      expect((await lookFor.run(ctx, name, new AbortController().signal)).changes?.found).toBe("oak_log");
    }
  });
});

it("steps clear before treating a needed block underfoot as ready to harvest", () => {
  const { ctx, bot } = fakeBot({ blocks: { "0,62,0": "oak_log" } });
  ctx.shortage = () => 1;
  expect(lookFor.canRun(ctx, "nearest:oak_log")).toBe(true);
  bot.entity.position.x += 1;
  expect(lookFor.canRun(ctx, "nearest:oak_log")).toBe(false);
});

it("rechecks hand-grid spending after the server reconciles the previous placement", async () => {
  const { bot } = fakeBot({ items: [item("oak_log", 9)] });
  setReserve(bot, { item: "log", count: 8 });
  const stack = bot.inventory.items()[0]!;
  Object.assign(bot.inventory, { slots: Object.assign(Array(46).fill(null), { 9: stack }) });
  let touched = false;
  Object.assign(bot, {
    _syncWindow: async () => { stack.count = 8; },
    clickWindow: async () => { touched = true; throw new Error("clicked before reserve check"); },
  });
  await expect(doProbeCraftingGrid(bot, 2, ["oak_log", null, null, null], null)).rejects.toThrow("reserved");
  expect(touched).toBe(false);
  expect(stack.count).toBe(8);
});
