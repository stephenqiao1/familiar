import { Vec3 } from "vec3";
import { describe, expect, it } from "vitest";
import { entity, fakeBot } from "../primitives/fake-bot.test-helper.js";
import { normalizeBasePlaceTarget } from "../resolve-target.js";
import type { MinecraftCtx } from "../skill-context.js";
import { goTo, isAlreadyAtGoToTarget } from "./go-to.js";
import { idle } from "./idle.js";
import { surface } from "./surface.js";

function makeCtx(pos: Vec3, opts: Parameters<typeof fakeBot>[0] = {}): MinecraftCtx {
  const { bot, state } = fakeBot(opts);
  state.entity.position = pos;
  return {
    bot,
    base: {
      camp: new Vec3(0, 63, 1),
      chest: new Vec3(0, 63, 2),
      bed: new Vec3(-1, 63, -1),
    },
    wants: () => [],
    locomotion: {
      goTo: async () => ({ status: "done" }),
      follow: async () => ({ status: "done" }),
    } as unknown as MinecraftCtx["locomotion"],
    pain: {} as MinecraftCtx["pain"],
    gut: {} as MinecraftCtx["gut"],
    lastHurt: () => null,
    chests: {} as MinecraftCtx["chests"],
    log: () => {},
  };
}

describe("goTo arrival precondition & isAlreadyAtGoToTarget", () => {
  it("allows go_to when beyond 2 blocks and refuses once within GoalNear arrival range (<= 2 blocks)", () => {
    const ctx = makeCtx(new Vec3(0.5, 63, 0.5));

    // Distant waypoint (10 blocks east): runnable
    expect(goTo.canRun(ctx, "pos:10,63,0")).toBe(true);
    expect(isAlreadyAtGoToTarget(ctx, "pos:10,63,0")).toBe(false);

    // Already within 2 blocks (`pos:1,63,1`, d^2 = 2 <= 4): not runnable & flagged as arrived
    expect(goTo.canRun(ctx, "pos:1,63,1")).toBe(false);
    expect(isAlreadyAtGoToTarget(ctx, "pos:1,63,1")).toBe(true);

    // Named base references when already standing at camp `(0, 63, 0)`:
    expect(goTo.canRun(ctx, "camp")).toBe(false);
    expect(isAlreadyAtGoToTarget(ctx, "camp")).toBe(true);
    expect(goTo.canRun(ctx, "bed")).toBe(false);
    expect(isAlreadyAtGoToTarget(ctx, "bed")).toBe(true);
  });

  it("checks entity distance against 2-block threshold as well", () => {
    const nearCow = entity(10, "cow", 1, 1, "animal");
    const farCow = entity(11, "cow", 8, 0, "animal");
    const ctx = makeCtx(new Vec3(0.5, 63, 0.5), { entities: [nearCow, farCow] });

    expect(goTo.canRun(ctx, "entity:10")).toBe(false);
    expect(isAlreadyAtGoToTarget(ctx, "entity:10")).toBe(true);
    expect(goTo.canRun(ctx, "entity:11")).toBe(true);
    expect(isAlreadyAtGoToTarget(ctx, "entity:11")).toBe(false);
  });

  it("leaves an already reached follow goal off the menu even across a fractional block", () => {
    const cow = entity(10, "cow", 2, 0, "animal");
    const ctx = makeCtx(new Vec3(0.1, 63, 0.5), { entities: [cow] });
    expect(goTo.canRun(ctx, "entity:10")).toBe(false);
    expect(isAlreadyAtGoToTarget(ctx, "entity:10")).toBe(true);
  });

  it("recognizes the swimming controller's arrival tolerance only while afloat", () => {
    const at = new Vec3(-169.7, 61.8, -2.6);
    const water = makeCtx(at, { blocks: { "-170,61,-3": "water", "-170,62,-3": "water" } });
    const target = "pos:-169,63,-2";
    expect(goTo.canRun(water, target)).toBe(false);
    expect(isAlreadyAtGoToTarget(water, target)).toBe(true);
    expect(goTo.canRun(makeCtx(at), target)).toBe(true);
    expect(goTo.canRun(water, "pos:-169,64,-2")).toBe(true);
  });

  it("normalizes natural '<place> at x,y,z', 'discovery:<kind>', and 'nearest lit campfire' targets", () => {
    const base = { camp: new Vec3(0, 63, 1), chest: new Vec3(0, 63, 2), bed: new Vec3(-1, 63, -1) };
    expect(normalizeBasePlaceTarget(base, "base chest at 93,64,-178")).toBe("pos:93,64,-178");
    expect(normalizeBasePlaceTarget(base, "player at pos:89,69,-182")).toBe("pos:89,69,-182");
    expect(normalizeBasePlaceTarget(base, "discovery:birch_log")).toBe("nearest:birch_log");
    expect(normalizeBasePlaceTarget(base, "nearest lit campfire")).toBe("nearest:campfire");
  });

  it("aligns surface.canRun with medulla air urge and treads water during idle when wet", async () => {
    const ctx = makeCtx(new Vec3(0.5, 63, 0.5), { blocks: { "0,63,0": "water" } });
    // Air = 12 triggers medulla `need_air` and must be runnable by `surface` (ENOUGH_AIR = 14)
    (ctx.bot.entity as unknown as { metadata: Record<number, number>; isInWater: boolean }).metadata = { 1: 180 };
    (ctx.bot.entity as unknown as { isInWater: boolean }).isInWater = true;
    expect(surface.canRun(ctx)).toBe(true);

    const jumpStates: boolean[] = [];
    const orig = ctx.bot.setControlState.bind(ctx.bot);
    ctx.bot.setControlState = ((c: Parameters<typeof orig>[0], s: boolean) => {
      if (c === "jump") jumpStates.push(s);
      orig(c, s);
    }) as typeof orig;

    const ac = new AbortController();
    setTimeout(() => ac.abort(), 40);
    const res = await idle.run(ctx, undefined, ac.signal);
    expect(res.status).toBe("interrupted");
    expect(jumpStates).toEqual([true, false]);
  });
});
