import { describe, expect, it, vi } from "vitest";
import { goToJourney } from "../locomotion/journeys.js";
import { setReserve } from "../reserve.js";
import { entity, fakeBot, item } from "../primitives/fake-bot.test-helper.js";
import { goTo } from "./go-to.js";
import { gatherAtHearth, shareFood } from "./social.js";

describe("gather_at_hearth arrival", () => {
  it("rejects an explicit log even with a reachable fire and peer, including at execution", async () => {
    const { ctx } = fakeBot({ blocks: { "5,63,0": "campfire", "1,63,-4": "oak_log" },
      entities: [entity(2, "Ada", 6, 0, "player")] });
    const target = "pos:1,63,-4";
    expect(gatherAtHearth.canRun(ctx)).toBe(true);
    expect(gatherAtHearth.canRun(ctx, target)).toBe(false);
    expect(gatherAtHearth.canRun(ctx, "nearest:log")).toBe(false);
    ctx.locomotion.goTo = ctx.locomotion.follow = async () => { throw new Error("redirected"); };
    expect(await gatherAtHearth.run(ctx, target, new AbortController().signal)).toMatchObject({ status: "failed" });
  });

  it("honours an explicit peer or lit fire and fails when the peer disappears", async () => {
    const { ctx, bot } = fakeBot({ blocks: { "5,63,0": "campfire", "8,63,0": "soul_campfire" },
      entities: [entity(2, "Ada", 6, 0, "player"), entity(3, "Cy", 4, 0, "player")] });
    const signal = new AbortController().signal;
    const visited: number[] = [];
    ctx.locomotion.follow = async peer => { visited.push(peer.id); return { status: "done" }; };
    ctx.locomotion.goTo = async pos => { visited.push(typeof pos === "function" ? pos()!.x : pos.x); return { status: "done" }; };
    expect(gatherAtHearth.canRun(ctx, "entity:2")).toBe(true);
    await gatherAtHearth.run(ctx, "entity:2", signal);
    await gatherAtHearth.run(ctx, "pos:8,63,0", signal);
    delete bot.entities[2];
    expect(await gatherAtHearth.run(ctx, "entity:2", signal)).toMatchObject({ status: "failed" });
    expect(visited).toEqual([2, 8]);
  });

  it("stops offering a peer once the walking goal is met and reopens when they move", () => {
    const peer = entity(2, "Ada", 4, 0, "player");
    const { ctx } = fakeBot({ entities: [peer] });
    expect(gatherAtHearth.canRun(ctx)).toBe(true);
    peer.position.x = 3.9;
    expect(peer.position.distanceTo(ctx.bot.entity.position)).toBeGreaterThan(3);
    expect(gatherAtHearth.canRun(ctx)).toBe(false);
    expect(gatherAtHearth.canRun(ctx, "entity:2")).toBe(false);
    peer.position.x = 4.1;
    expect(gatherAtHearth.canRun(ctx, "entity:2")).toBe(true);
  });

  it("respects exact arrival when the pair straddles diagonal block boundaries", () => {
    const peer = entity(2, "Ada", 3, 1, "player");
    peer.position.set(3.01, 63, 1.01);
    const { ctx } = fakeBot({ entities: [peer] });
    expect(gatherAtHearth.canRun(ctx, "player:Ada")).toBe(false);
  });

  it("ends the live walk when the same hearth no longer needs an approach", async () => {
    const { ctx } = fakeBot({ blocks: { "2,63,5": "campfire" } });
    const target = "pos:2,63,5";
    ctx.locomotion.goTo = async (place, options) => {
      const journey = goToJourney(ctx.bot, place, options);
      const me = ctx.bot.entity.position;
      // Crossing the physical radius can precede the block-based
      // pathfinder event, especially on a diagonal.
      for (const [x, z, reached] of [[1.5, 1.9, false], [1.5, 2.2, true], [2, 2, true]] as const) {
        me.set(x, 63, z);
        expect(gatherAtHearth.canRun(ctx, target)).toBe(!reached);
        expect(journey.arrived(false, false)).toBe(reached);
      }
      return { status: "done" };
    };
    expect(await gatherAtHearth.run(ctx, target, new AbortController().signal))
      .toMatchObject({ status: "done", aimedAt: target });
  });

  it("uses the lit hearth before a peer, including negative coordinates and explicit targets", () => {
    const { ctx } = fakeBot({ blocks: { "-3,63,0": "campfire" }, entities: [entity(2, "Ada", 7, 0, "player")] });
    expect(gatherAtHearth.canRun(ctx)).toBe(false);
    expect(gatherAtHearth.canRun(ctx, "pos:-3,63,0")).toBe(false);
    ctx.bot.entity.position.x = 1.5;
    expect(gatherAtHearth.canRun(ctx)).toBe(true);
  });

  it("still accepts an explicit daytime trip to a distant fire without a peer", () => {
    const { ctx } = fakeBot({ blocks: { "6,63,0": "campfire" } });
    Object.assign(ctx.bot, { time: { isDay: true, timeOfDay: 3000 } });
    expect(gatherAtHearth.canRun(ctx)).toBe(false);
    expect(gatherAtHearth.canRun(ctx, "pos:6,63,0")).toBe(true);
  });
});

describe("targeted deliveries", () => {
  it("tracks the same moving recipient and releases a cancelled promise before the toss", async () => {
    const peer = Object.assign(entity(2, "Ada", 6, 0, "player"), { username: "Ada" });
    const { ctx, bot } = fakeBot({ entities: [peer], items: [item("bread", 2)] });
    Object.assign(bot.players, { Ada: { entity: peer } });
    ctx.promisedGift = () => ({ id: "one", topic: "bread" });
    const delivery = shareFood.work!(ctx, "player:Ada")!;
    expect(delivery.subject).toBe(goTo.work!(ctx, "entity:2")!.subject);
    const distance = delivery.distance();
    ctx.locomotion.follow = async () => {
      peer.position.x -= 4;
      expect(delivery.distance()).toBeLessThan(distance);
      expect(delivery.valid()).toBe(true);
      ctx.promisedGift = () => undefined;
      expect(delivery.valid()).toBe(false);
      return { status: "done" };
    };
    expect((await shareFood.run(ctx, "player:Ada", new AbortController().signal)).status).toBe("interrupted");
    expect(bot.inventory.items()[0]?.count).toBe(2);
  });

  it("checks recipient, topic and spendable stock before sharing", () => {
    const ada = Object.assign(entity(2, "Ada", 2, 0, "player"), { username: "Ada" });
    const { ctx, bot } = fakeBot({ entities: [ada, entity(3, "Cy", 1, 0, "player")], items: [item("bread", 2)] });
    ctx.promisedGift = name => name === "Ada" ? { id: "three", topic: "cooked_beef" } : undefined;
    expect(shareFood.canRun(ctx, "entity:2")).toBe(false);
    ctx.promisedGift = () => ({ id: "one", topic: "bread" });
    expect(shareFood.canRun(ctx, "entity:2")).toBe(true);
    expect(shareFood.canRun(ctx, "entity:4")).toBe(false);
    setReserve(bot, { item: "bread", count: 2 });
    expect(shareFood.canRun(ctx, "entity:2")).toBe(false);
  });
  it("can deliver a requested log from surplus without spending the last reserved one", () => {
    const ada = Object.assign(entity(2, "Ada", 2, 0, "player"), { username: "Ada" });
    const { ctx, bot } = fakeBot({ entities: [ada], items: [item("oak_log", 9)] });
    ctx.promisedGift = () => ({ id: "two", topic: "log" });
    setReserve(bot, { item: "log", count: 8 });
    expect(shareFood.canRun(ctx, "entity:2")).toBe(true);
    setReserve(bot, { item: "log", count: 9 });
    expect(shareFood.canRun(ctx, "entity:2")).toBe(false);
  });
  it("checks the original peer again after walking", async () => {
    const ada = entity(2, "Ada", 5, 0, "player");
    const { ctx, bot } = fakeBot({ entities: [ada], items: [item("bread", 2)] });
    ctx.locomotion.follow = async () => {
      delete bot.entities[2];
      return { status: "done" };
    };
    const result = await shareFood.run(ctx, "entity:2", new AbortController().signal);
    expect(result.status).toBe("interrupted");
    expect(bot.inventory.items()[0]?.count).toBe(2);
  });
});

describe("promised drops", () => {
  function setup() {
    const ada = Object.assign(entity(2, "Ada", 2, 0, "player"), { username: "Ada" });
    const { ctx, bot, emit } = fakeBot({ entities: [ada], items: [item("bread", 4)] });
    const received: (string | null)[][] = [];
    ctx.promisedGift = () => ({ id: "first", topic: "food" });
    ctx.onGiftCollected = (...receipt) => received.push(receipt);
    const controller = new AbortController();
    Object.assign(bot, { chat: () => controller.abort() }); // Leave before the pickup.
    const run = () => shareFood.run(ctx, "entity:2", controller.signal);
    const drop = (id: number) => {
      const e = Object.assign(entity(id, "item", 0, 0, "other"), { droppedItem: "bread" });
      e.position.y += 1;
      emit("entitySpawn", e);
      emit("itemDrop", e);
      return e;
    };
    return { ada, bot, ctx, emit, run, drop, received };
  }

  it("waits for the aimed turn before tossing and rechecks a changed promise", async () => {
    const f = setup();
    const toss = vi.spyOn(f.bot, "toss");
    const turn = vi.spyOn(f.bot, "waitForTicks").mockImplementation(async () => {
      expect(f.bot.entity.pitch).toBeLessThan(0);
      expect(toss).not.toHaveBeenCalled();
      f.ctx.promisedGift = () => ({ id: "replacement", topic: "food" });
    });
    expect((await f.run()).status).toBe("interrupted");
    expect(turn).toHaveBeenCalledWith(1);
    expect(toss).not.toHaveBeenCalled();
    expect(f.ctx.giftsInTransit?.size ?? 0).toBe(0);
  });

  it("requires the intended pickup for voluntary gifts without settling later promises", async () => {
    const f = setup();
    f.ctx.promisedGift = () => undefined;
    expect((await f.run()).changes).toMatchObject({ awaitingReceipt: true });
    const gift = f.drop(9);
    expect(f.received).toEqual([]);
    expect(shareFood.canRun(f.ctx, "entity:2")).toBe(false);
    f.ctx.promisedGift = () => ({ id: "later", topic: "food" });
    f.emit("playerCollect", f.ada, gift);
    f.emit("playerCollect", f.ada, gift);
    expect(f.received).toEqual([["Ada", null, "bread"]]);
    expect(f.ctx.giftsInTransit?.size).toBe(0);
  });

  it("tracks one new drop through interruption and ignores other pickups", async () => {
    const f = setup();
    const old = f.drop(8);
    expect((await f.run()).changes).toMatchObject({ awaitingReceipt: true });
    expect(f.bot.entity.pitch).toBeLessThan(0);
    expect(shareFood.canRun(f.ctx, "entity:2")).toBe(false);
    f.emit("itemDrop", old);
    const gift = f.drop(9);
    expect(f.ctx.giftsInTransit?.get("first")?.drop).toBe(gift);
    f.emit("playerCollect", f.ada, old);
    f.emit("playerCollect", f.ada, f.drop(10));
    expect(f.received).toEqual([]);
    f.emit("playerCollect", f.ada, gift);
    f.emit("playerCollect", f.ada, gift);
    expect(f.received).toEqual([["Ada", "first", "food"]]);
    expect(f.ctx.giftsInTransit?.size).toBe(0);
  });

  it("releases a stolen gift without crediting the intended recipient", async () => {
    const f = setup();
    await f.run();
    f.emit("playerCollect", entity(3, "Cy", 1, 0, "player"), f.drop(9));
    expect(f.received).toEqual([]);
    expect(shareFood.canRun(f.ctx, "entity:2")).toBe(true);
  });

  it("releases an unclaimed gift without credit and ignores a late pickup", async () => {
    vi.useFakeTimers();
    try {
      const f = setup();
      await f.run();
      const drop = f.drop(9);
      vi.advanceTimersByTime(8_001);
      expect(shareFood.canRun(f.ctx, "entity:2")).toBe(true);
      f.emit("playerCollect", f.ada, drop);
      expect(f.received).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("releases a failed toss immediately", async () => {
    const f = setup();
    f.bot.toss = async () => { throw new Error("slot lost"); };
    await expect(f.run()).rejects.toThrow("slot lost");
    expect(shareFood.canRun(f.ctx, "entity:2")).toBe(true);
    f.emit("playerCollect", f.ada, f.drop(9));
    expect(f.received).toEqual([]);
  });

  it("does not transfer a walk to a new promise with the same topic", async () => {
    const f = setup();
    f.ada.position.x += 4;
    f.ctx.locomotion.follow = async () => {
      f.ada.position.x -= 4;
      f.ctx.promisedGift = () => ({ id: "second", topic: "food" });
      return { status: "done" };
    };
    expect((await f.run()).status).toBe("interrupted");
    expect(f.bot.inventory.items()[0]?.count).toBe(4);
  });
});
