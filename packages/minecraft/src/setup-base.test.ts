import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Vec3 } from "vec3";
import { homeOf } from "./base.js";
import { baseFileFor, loadBase, saveBase } from "./base-store.js";
import { entity, fakeBot, item } from "./primitives/fake-bot.test-helper.js";
import { setupBase } from "./setup-base.js";
import { returnToBase } from "./skills/return-to-base.js";
import { sleep } from "./skills/sleep.js";
import { gatherAtHearth, shareFood } from "./skills/social.js";
import { chosenContainer } from "./skills/storage.js";

function installRaycast(bot: ReturnType<typeof fakeBot>["bot"], state: ReturnType<typeof fakeBot>["state"]) {
  (state.world as { raycast?: (from: Vec3, dir: Vec3, range: number) => unknown }).raycast = (from, dir, range) => {
    for (let d = 0.25; d <= range; d += 0.25) {
      if (bot.blockAt(from.plus(dir.scaled(d)))?.boundingBox === "block") return {};
    }
    return null;
  };
}

describe("Base, base-store, setupBase and wilderness skills", () => {
  let dir = "";

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "familiar-base-"));
  });

  afterEach(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  it("formats per-bot base paths and round-trips both legacy and wilderness base JSON", async () => {
    expect(baseFileFor("Ada")).toBe("data/Ada/base.json");
    expect(homeOf({ camp: new Vec3(3, 64, 4), chest: null, bed: new Vec3(9, 64, 9) })).toEqual(new Vec3(3, 64, 4));
    expect(homeOf({ chest: null, bed: null })).toEqual(new Vec3(0, 64, 0));

    const legacyFile = join(dir, "legacy.json");
    await writeFile(legacyFile, JSON.stringify({ chest: { x: 1, y: 63, z: 2 }, bed: { x: 1, y: 63, z: 3 } }));
    expect(await loadBase(legacyFile)).toEqual({ chest: new Vec3(1, 63, 2), bed: new Vec3(1, 63, 3) });

    const wildFile = join(dir, "Ada", "base.json");
    await saveBase({ camp: new Vec3(5, 64, -2), chest: null, bed: null }, wildFile);
    expect(await loadBase(wildFile)).toEqual({ camp: new Vec3(5, 64, -2), chest: null, bed: null });
  });

  it("spawns cleanly in a natural wilderness without chest or bed, anchoring camp to a visible lit campfire or feet", async () => {
    const file = join(dir, "wild.json");
    const { bot, state } = fakeBot({ blocks: { "4,63,0": "campfire" } });
    Object.assign(state, { waitForChunksToLoad: async () => {} });
    installRaycast(bot, state);

    const base = await setupBase(bot, file);
    expect(base).toEqual({ camp: new Vec3(4, 63, 0), chest: null, bed: null });
    expect(await loadBase(file)).toEqual(base);

    const bareFile = join(dir, "bare.json");
    const bare = fakeBot();
    Object.assign(bare.state, { waitForChunksToLoad: async () => {} });
    expect(await setupBase(bare.bot, bareFile)).toEqual({ camp: new Vec3(0, 63, 0), chest: null, bed: null });
  });

  it("ignores chests and beds sealed behind walls during setupBase while claiming visible ones", async () => {
    const file = join(dir, "walled.json");
    const { bot, state } = fakeBot({
      blocks: {
        "0,63,-2": "stone",
        "0,64,-2": "stone",
        "0,63,-6": "chest",
        "0,63,-7": "red_bed",
        "5,63,0": "chest",
      },
    });
    Object.assign(state, { waitForChunksToLoad: async () => {} });
    installRaycast(bot, state);

    const base = await setupBase(bot, file);
    expect(base).toEqual({ camp: new Vec3(5, 63, 0), chest: new Vec3(5, 63, 0), bed: null });
  });

  it("gracefully returns null when placing from inventory fails instead of throwing", async () => {
    const file = join(dir, "place-fail.json");
    const { bot, state } = fakeBot({ items: [item("chest", 1)] });
    Object.assign(state, {
      waitForChunksToLoad: async () => {},
      placeBlock: async () => {
        throw new Error("placement blocked");
      },
    });

    const base = await setupBase(bot, file);
    expect(base).toEqual({ camp: new Vec3(0, 63, 0), chest: null, bed: null });
  });

  it("handles wilderness base in returnToBase, chosenContainer, sleep, and social line-of-sight checks", async () => {
    const { bot, ctx, state } = fakeBot({
      blocks: {
        "0,63,-2": "stone",
        "0,64,-2": "stone",
        "0,63,-6": "campfire",
      },
      entities: [{ ...entity(2, "Ada", 0, -6, "player") }],
      items: [item("cooked_beef", 3)],
    });
    installRaycast(bot, state);

    const wildCtx = { ...ctx, base: { camp: new Vec3(10, 63, 0), chest: null, bed: null } };
    expect(chosenContainer(wildCtx, undefined)).toBeNull();
    expect(await sleep.run(wildCtx, undefined, new AbortController().signal)).toEqual({ status: "failed", reason: "no bed known" });
    expect(returnToBase.canRun(wildCtx)).toBe(true);

    // Unseen campfire and peer behind solid stone wall are not targeted by social skills.
    expect(gatherAtHearth.canRun(wildCtx)).toBe(false);
    expect(shareFood.canRun(wildCtx)).toBe(false);
  });

  it("normalizes 2-block bed halves and prevents a second bot from claiming the foot half of a campmate's bed", async () => {
    const propsByPos = new Map<string, Record<string, unknown>>([
      ["-8,68,14", { part: "head", facing: "north", occupied: false }],
      ["-8,68,15", { part: "foot", facing: "north", occupied: false }],
    ]);
    const makeCampBot = (extraBed = false) => {
      if (extraBed) {
        propsByPos.set("-6,68,14", { part: "head", facing: "north", occupied: false });
        propsByPos.set("-6,68,15", { part: "foot", facing: "north", occupied: false });
      }
      const blocks: Record<string, string> = {
        "-8,68,16": "chest",
        "-8,68,14": "red_bed",
        "-8,68,15": "red_bed",
        ...(extraBed ? { "-6,68,14": "red_bed", "-6,68,15": "red_bed" } : {}),
      };
      const fb = fakeBot({ blocks });
      fb.state.entity.position = new Vec3(-8, 68, 17);
      const origBlockAt = fb.state.blockAt;
      fb.state.blockAt = (pos: Vec3) => {
        const b = origBlockAt(pos);
        const p = propsByPos.get(`${b.position.x},${b.position.y},${b.position.z}`);
        return p ? ({ ...b, getProperties: () => p } as typeof b) : b;
      };
      Object.assign(fb.state, { waitForChunksToLoad: async () => {} });
      installRaycast(fb.bot, fb.state);
      return fb;
    };

    const alphaFile = join(dir, "Alpha", "base.json");
    const betaFile = join(dir, "Beta", "base.json");

    const alpha = makeCampBot(false);
    const alphaBase = await setupBase(alpha.bot, alphaFile);
    expect(alphaBase.bed).toEqual(new Vec3(-8, 68, 14));

    // Only 1 bed exists (2 blocks: z=14 head, z=15 foot): Beta must NOT claim Alpha's foot block!
    const betaSingle = makeCampBot(false);
    const betaBaseSingle = await setupBase(betaSingle.bot, betaFile);
    expect(betaBaseSingle.bed).toBeNull();

    // When a 2nd bed exists at x=-6, Beta skips Alpha's bed and claims the 2nd bed's head!
    const betaDual = makeCampBot(true);
    const betaBaseDual = await setupBase(betaDual.bot, betaFile);
    expect(betaBaseDual.bed).toEqual(new Vec3(-6, 68, 14));
  });
});
