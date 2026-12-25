import { describe, expect, it } from "vitest";
import { Vec3 } from "vec3";
import { neighbour, stepOf } from "./facing.js";
import { entity, fakeBot, item } from "./primitives/fake-bot.test-helper.js";
import { isOutOfReach, markOutOfReach, normalizeBasePlaceTarget, resolveTarget } from "./resolve-target.js";
import { parseTarget } from "./target.js";

const resolve = (bot: ReturnType<typeof fakeBot>["bot"], target: string) => resolveTarget(bot, parseTarget(target)!);

describe("targets that need no names", () => {
  it("ahead: the block or entity the bot is looking at, within reach", () => {
    const { bot, lookingAt } = fakeBot();
    expect(resolve(bot, "ahead")).toBeNull(); // looking at nothing in reach
    lookingAt({ block: [0, 63, -2] });
    expect(resolve(bot, "ahead")).toMatchObject({ kind: "block", block: { position: new Vec3(0, 63, -2) } });
    const zombie = entity(9, "zombie", 0, -1);
    lookingAt({ block: [0, 63, -3], entity: zombie });
    expect(resolve(bot, "ahead")).toEqual({ kind: "entity", entity: zombie }); // the nearer thing
  });

  it("dir:<direction>: the neighbouring block, relative to where the bot faces", () => {
    const { bot, state } = fakeBot({ blocks: { "0,63,-1": "dirt", "1,63,0": "oak_log" } });
    // Facing north (-z): forward is -z, right is +x.
    expect(resolve(bot, "dir:forward")).toMatchObject({ kind: "block", block: { name: "dirt" } });
    expect(resolve(bot, "dir:right")).toMatchObject({ kind: "block", block: { name: "oak_log" } });
    expect(resolve(bot, "dir:left")).toEqual({ kind: "position", position: new Vec3(-1, 63, 0) }); // empty space is a position
    expect(resolve(bot, "dir:down")).toMatchObject({ kind: "block", block: { position: new Vec3(0, 62, 0) } });
    expect(resolve(bot, "dir:up")).toEqual({ kind: "position", position: new Vec3(0, 65, 0) });
    // Turn to face east (+x): forward is now the log.
    state.entity.yaw = -Math.PI / 2;
    expect(resolve(bot, "dir:forward")).toMatchObject({ kind: "block", block: { name: "oak_log" } });
  });

  it("held: the item in hand, or nothing with an empty hand", () => {
    expect(resolve(fakeBot().bot, "held")).toBeNull();
    expect(resolve(fakeBot({ items: [item("bread", 3)], held: "bread" }).bot, "held")).toEqual({ kind: "item", name: "bread" });
  });

  it("item:<name>: a real item by name, carried or not", () => {
    const { bot } = fakeBot();
    expect(resolve(bot, "item:oak_planks")).toEqual({ kind: "item", name: "oak_planks" });
    expect(resolveTarget(bot, { kind: "item", name: "unobtainium" })).toBeNull();
  });
});

describe("facing", () => {
  it("steps along the compass direction the bot faces most nearly", () => {
    expect(stepOf(0, "forward")).toEqual(new Vec3(0, 0, -1));
    expect(stepOf(0.3, "forward")).toEqual(new Vec3(0, 0, -1)); // still mostly north
    expect(stepOf(Math.PI / 2, "forward")).toEqual(new Vec3(-1, 0, 0)); // west
    expect(stepOf(0, "back")).toEqual(new Vec3(0, 0, 1));
    expect(stepOf(0, "left")).toEqual(new Vec3(-1, 0, 0));
    expect(stepOf(0, "right")).toEqual(new Vec3(1, 0, 0));
    expect(neighbour({ position: new Vec3(0.5, 63, 0.5), yaw: 0 }, "up")).toEqual(new Vec3(0, 65, 0));
  });
});

describe("nearest targets respect sight and touch boundaries", () => {
  it("nearest:<block> scans within 16 blocks and skips occluded blocks beyond touch while allowing touch range", () => {
    // Wall at z = -2 blocks sight to chest at (0, 63, -5), while chest at (6, 63, 0) is in clear view; chest at (0, 63, 20) is > 16m.
    const { bot, state } = fakeBot({
      blocks: {
        "0,63,-2": "stone",
        "0,64,-2": "stone",
        "0,63,-5": "chest",
        "6,63,0": "chest",
        "0,63,20": "crafting_table",
      },
    });
    (state.world as { raycast?: (from: Vec3, dir: Vec3, range: number) => unknown }).raycast = (from, dir, range) => {
      for (let d = 0.25; d <= range; d += 0.25) {
        if (bot.blockAt(from.plus(dir.scaled(d)))?.boundingBox === "block") return {};
      }
      return null;
    };

    expect(resolve(bot, "nearest:crafting_table")).toBeNull();
    expect(resolve(bot, "nearest:chest")).toMatchObject({ kind: "block", block: { position: new Vec3(6, 63, 0) } });

    // A block within touch range (<= 2.5m) resolves even if raycast were occluded.
    const close = fakeBot({ blocks: { "0,63,-1": "chest" } });
    (close.state.world as { raycast?: () => unknown }).raycast = () => ({});
    expect(resolve(close.bot, "nearest:chest")).toMatchObject({ kind: "block", block: { position: new Vec3(0, 63, -1) } });
  });

  it("nearest:<mob> searches within 24 blocks and skips mobs behind walls unless within touch", () => {
    const walled = entity(2, "zombie", 0, -5);
    const visible = entity(3, "zombie", 8, 0);
    const distant = entity(4, "skeleton", 0, -30);
    const { bot, state } = fakeBot({
      blocks: { "0,63,-2": "stone", "0,64,-2": "stone" },
      entities: [walled, visible, distant],
    });
    (state.world as { raycast?: (from: Vec3, dir: Vec3, range: number) => unknown }).raycast = (from, dir, range) => {
      for (let d = 0.25; d <= range; d += 0.25) {
        if (bot.blockAt(from.plus(dir.scaled(d)))?.boundingBox === "block") return {};
      }
      return null;
    };

    expect(resolve(bot, "nearest:skeleton")).toBeNull();
    expect(resolve(bot, "nearest:zombie")).toEqual({ kind: "entity", entity: visible });
  });

  it("resolves semantic block families (nearest:log, nearest:ore, nearest:bed) and named base places ('base chest', 'bed', 'base')", () => {
    const { bot } = fakeBot({
      blocks: {
        "3,63,0": "oak_log",
        "0,63,4": "coal_ore",
        "-2,63,1": "white_bed",
      },
    });
    expect(resolve(bot, "nearest:log")).toMatchObject({ kind: "block", block: { name: "oak_log", position: new Vec3(3, 63, 0) } });
    expect(resolve(bot, "nearest:tree")).toMatchObject({ kind: "block", block: { name: "oak_log" } });
    expect(resolve(bot, "nearest:ore")).toMatchObject({ kind: "block", block: { name: "coal_ore", position: new Vec3(0, 63, 4) } });
    expect(resolve(bot, "nearest:bed")).toMatchObject({ kind: "block", block: { name: "white_bed", position: new Vec3(-2, 63, 1) } });

    const base = {
      camp: new Vec3(-8, 68, 16),
      chest: new Vec3(-8, 68, 16),
      bed: new Vec3(-6, 68, 14),
    };
    expect(normalizeBasePlaceTarget(base, "base chest", "container")).toBe("pos:-8,68,16");
    expect(normalizeBasePlaceTarget(base, "base", "container")).toBe("pos:-8,68,16");
    expect(normalizeBasePlaceTarget(base, "bed")).toBe("pos:-6,68,14");
    expect(normalizeBasePlaceTarget(base, "camp")).toBe("pos:-8,68,16");
  });
});

describe("places that could not be got to", () => {
  it("reconsiders a failed route from a different approach or after the obstacle changes", () => {
    const { bot, state } = fakeBot({ blocks: { "1,64,0": "oak_log" } });
    const pos = new Vec3(1, 64, 0);
    markOutOfReach(bot, pos);
    expect(isOutOfReach(bot, pos)).toBe(true);
    bot.entity.position.x += 5;
    expect(isOutOfReach(bot, pos)).toBe(false);
    bot.entity.position.x -= 5;
    const original = state.blockAt;
    state.blockAt = p => ({ ...original(p), name: "air" });
    expect(isOutOfReach(bot, pos)).toBe(false);
  });

  it("the nearest of a kind is the nearest not known to be out of reach, for a while", () => {
    const { bot } = fakeBot({ blocks: { "1,64,0": "oak_log", "8,64,0": "oak_log" } });
    expect(resolve(bot, "nearest:oak_log")).toMatchObject({ kind: "block", block: { position: new Vec3(1, 64, 0) } });
    markOutOfReach(bot, new Vec3(1, 64, 0), 1000);
    expect(isOutOfReach(bot, new Vec3(1, 66, 0), 2000)).toBe(true); // close by it is the same spot
    expect(isOutOfReach(bot, new Vec3(8, 64, 0), 2000)).toBe(false);
    expect(isOutOfReach(bot, new Vec3(1, 64, 0), 1000 + 181_000)).toBe(false); // forgotten after a while
    expect(resolve(bot, "nearest:oak_log")).toMatchObject({ kind: "block", block: { position: new Vec3(1, 64, 0) } }); // (marked long ago by the clock)
    markOutOfReach(bot, new Vec3(1, 64, 0));
    expect(resolve(bot, "nearest:oak_log")).toMatchObject({ kind: "block", block: { position: new Vec3(8, 64, 0) } });
  });
});
