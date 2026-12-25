import { describe, expect, it } from "vitest";
import { surveyApproach } from "./exploration.js";
import { entity, fakeBot, item } from "./primitives/fake-bot.test-helper.js";
import { collectDrops } from "./skills/collect-drops.js";
import { lookFor } from "./skills/look-for.js";

describe("resource search", () => {
  it("costs swimming and observed hazards without excluding water crossings", () => {
    const { bot } = fakeBot({ blocks: { "4,62,0": "water", "-4,62,0": "lava" } });
    const water = surveyApproach(bot, { x: 40, z: 0 }, "oak_log");
    const land = surveyApproach(bot, { x: 0, z: 40 }, "oak_log");
    expect(water.cost).toBeGreaterThan(land.cost);
    expect(water.yieldFactor).toBeGreaterThan(0);
    expect(water.yieldFactor).toBeLessThan(land.yieldFactor);
    expect(surveyApproach(bot, { x: -40, z: 0 }).cost).toBeGreaterThan(water.cost);
    expect(surveyApproach(bot, { x: 40, z: 0 }, "cod").yieldFactor).toBe(1);
  });

  it("records the actual species and position when a family search succeeds", async () => {
    const { ctx } = fakeBot({ blocks: { "3,63,0": "oak_log" } });
    const seen: string[] = [];
    ctx.discovered = (kind, p) => seen.push(kind + "@" + p.x);
    expect(lookFor.canRun(ctx, "nearest:log")).toBe(false);
    expect(seen).toEqual([]);
    await lookFor.run(ctx, "nearest:log", new AbortController().signal);
    expect(seen).toEqual(["oak_log@3"]);
  });

  it("only counts the requested pickup when it reaches inventory", async () => {
    const oak = { ...entity(2, "item", 1, 0), droppedItem: "oak_log" };
    const birch = { ...entity(3, "item", 2, 0), droppedItem: "birch_log" };
    const { ctx, bot } = fakeBot({ entities: [oak, birch] });
    expect(collectDrops.canRun(ctx, "item:spruce_log")).toBe(false);
    expect(collectDrops.canRun(ctx, "item:log")).toBe(true);
    let gained = false;
    ctx.locomotion.goTo = async (to) => {
      if (typeof to === "function" || !to.equals(birch.position)) return { status: "failed" };
      if (gained) bot.inventory.items = () => [item("birch_log", 1)] as never;
      return { status: "done" };
    };
    const pickup = () => collectDrops.run(ctx, "item:birch_log", new AbortController().signal);
    expect((await pickup()).status).toBe("failed");
    expect(collectDrops.canRun(ctx, "item:birch_log")).toBe(false);
    birch.position = birch.position.offset(1, 0, 0);
    expect(collectDrops.canRun(ctx, "item:birch_log")).toBe(true);
    gained = true;
    expect((await pickup()).changes).toEqual({ collected: 1 });
  });

  it("stops on a moving drop and corrects course before counting a pickup", async () => {
    const drop = { ...entity(2, "item", 2, 0), droppedItem: "oak_log" };
    const { ctx, bot } = fakeBot({ entities: [drop] });
    const walks: unknown[] = [];
    ctx.locomotion.goTo = async (to, options) => {
      if (walks.length === 0) drop.position = drop.position.offset(2, 0, 0);
      else bot.inventory.items = () => [item("oak_log")] as never;
      walks.push([to, options.until?.()]);
      return { status: "done" };
    };
    const start = drop.position;
    expect((await collectDrops.run(ctx, "item:log", new AbortController().signal)).status).toBe("done");
    expect(walks).toEqual([[start, true], [drop.position, true]]);
  });

  it("does not credit an item taken by someone else or pursue a vanished entity", async () => {
    const drop = { ...entity(2, "item", 2, 0), droppedItem: "oak_log" };
    const { ctx } = fakeBot({ entities: [drop] });
    let attempts = 0;
    ctx.locomotion.goTo = async () => {
      attempts++;
      drop.isValid = false;
      return { status: "done" };
    };
    expect((await collectDrops.run(ctx, undefined, new AbortController().signal)).status).toBe("failed");
    expect(attempts).toBe(1);
  });

  it("does not suppress a pickup after an urgent interruption", async () => {
    const drop = { ...entity(2, "item", 2, 0), droppedItem: "oak_log" };
    const { ctx } = fakeBot({ entities: [drop] });
    const stop = new AbortController();
    ctx.locomotion.goTo = async () => {
      stop.abort();
      return { status: "interrupted" };
    };
    expect((await collectDrops.run(ctx, "item:log", stop.signal)).status).toBe("interrupted");
    expect(collectDrops.canRun(ctx, "item:log")).toBe(true);
  });

  it("does not descend into a shaft with no walkable exit", async () => {
    const drop = { ...entity(2, "item", 1, 0), droppedItem: "oak_log" };
    drop.position.y -= 2;
    const { ctx } = fakeBot({ entities: [drop], blocks: { "1,62,0": "air", "1,61,0": "air" } });
    let walks = 0;
    ctx.locomotion.goTo = async () => { walks++; return { status: "done" }; };
    expect(collectDrops.canRun(ctx, "item:log")).toBe(false);
    expect((await collectDrops.run(ctx, "item:log", new AbortController().signal)).status).toBe("failed");
    expect(walks).toBe(0);
  });
});

it("finishes an empty search leg near its horizontal goal and tries another direction", async () => {
  const { ctx, bot } = fakeBot();
  const missed: number[] = [];
  ctx.whereToLook = () => ({ x: missed.length ? -24 : 24, y: 63, z: 0, remembered: false });
  ctx.missedSearch = at => missed.push(at.x);
  const arrivals: boolean[] = [];
  ctx.locomotion.goTo = async (destination, options) => {
    if (typeof destination === "function") throw Error("expected a fixed waypoint");
    bot.entity.position = destination.offset(1, -9, 0);
    arrivals.push(options.until!());
    return { status: "done" };
  };
  const result = await lookFor.run(ctx, "nearest:oak_log", new AbortController().signal);
  expect(arrivals).toEqual([true, true]);
  expect(missed).toEqual([24, -24]);
  expect(result.status).toBe("failed");
});
