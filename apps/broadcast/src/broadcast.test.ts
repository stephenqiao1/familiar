import { EventEmitter } from "node:events";
import type { IncomingMessage, ServerResponse } from "node:http";
import { Readable } from "node:stream";
import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { Vec3 } from "vec3";
import {
  aggregateKnownChests,
  aggregateSessionCost,
  createAssetStoreFromZipBuffer,
  createBroadcastApp,
  emptyLlmCost,
  extractExposedScene,
  formatVisualBlockState,
  parseContainerItemsSnbt,
  parseTickIntoTelemetry,
  scoreActorSalience,
  type BrainTelemetry,
  type BroadcastActor,
} from "./index.js";
// @ts-expect-error — Pure browser ES module tested directly in Node
import { buildWorldMeshes, classifyBlock, parseBlockState } from "../public/mc-mesher.js";

function buildMiniZipBuffer(files: { name: string; content: Buffer; deflate?: boolean }[]): Buffer {
  const localChunks: Buffer[] = [];
  const cdChunks: Buffer[] = [];
  let offset = 0;

  for (const f of files) {
    const nameBuf = Buffer.from(f.name, "utf8");
    const method = f.deflate ? 8 : 0;
    const compData = f.deflate ? deflateRawSync(f.content) : f.content;

    const loc = Buffer.alloc(30 + nameBuf.length);
    loc.writeUInt32LE(0x04034b50, 0);
    loc.writeUInt16LE(20, 4);
    loc.writeUInt16LE(0, 6);
    loc.writeUInt16LE(method, 8);
    loc.writeUInt32LE(compData.length, 18);
    loc.writeUInt32LE(f.content.length, 22);
    loc.writeUInt16LE(nameBuf.length, 26);
    loc.writeUInt16LE(0, 28);
    nameBuf.copy(loc, 30);

    const cd = Buffer.alloc(46 + nameBuf.length);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0, 8);
    cd.writeUInt16LE(method, 10);
    cd.writeUInt32LE(compData.length, 20);
    cd.writeUInt32LE(f.content.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt32LE(offset, 42);
    nameBuf.copy(cd, 46);

    localChunks.push(loc, compData);
    cdChunks.push(cd);
    offset += loc.length + compData.length;
  }

  const cdBuf = Buffer.concat(cdChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localChunks, cdBuf, eocd]);
}

describe("@familiar/broadcast — 3D voxel extraction, telemetry & live SSE server", () => {
  it("culls completely occluded underground blocks while keeping exposed terrain and sign exograms", () => {
    const blocks = new Map<string, { name: string; sign?: string }>();
    const key = (x: number, y: number, z: number) => `${x},${y},${z}`;

    // Solid 3x3x3 cube of stone around (0, 60, 0): center (0, 60, 0) is completely surrounded on all 6 faces!
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          blocks.set(key(dx, 60 + dy, dz), { name: dy === 1 ? "grass_block" : "stone" });
        }
      }
    }
    blocks.set(key(0, 62, 0), { name: "oak_sign", sign: "origin house\norigin chest" });

    const fakeBot = {
      blockAt(p: Vec3) {
        const hit = blocks.get(key(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)));
        if (!hit) return { name: "air", position: p.floored(), boundingBox: "empty" as const } as never;
        return {
          name: hit.name,
          position: p.floored(),
          boundingBox: "block" as const,
          ...(hit.sign ? { getSignText: () => [hit.sign!, ""] as [string, string] } : {}),
        } as never;
      },
    };

    const snap = extractExposedScene(fakeBot, { x: 0, y: 60, z: 0 }, 2, 3);
    // Buried center voxel (0, 60, 0) must be culled!
    expect(snap.voxels.some(([x, y, z]) => x === 0 && y === 60 && z === 0)).toBe(false);
    // Top grass_block (0, 61, 0) and oak_sign (0, 62, 0) with sign text must be kept!
    expect(snap.voxels.some(([x, y, z]) => x === 0 && y === 61 && z === 0)).toBe(true);
    const signTuple = snap.voxels.find(([x, y, z]) => x === 0 && y === 62 && z === 0);
    expect(signTuple?.[4]).toBe("origin house origin chest");
  });

  it("parses TickLog entries into BrainTelemetry and ranks active/speaking actors higher for Auto-Director", () => {
    const prev: BrainTelemetry = {
      botName: "Origin",
      updatedAt: 0,
      goal: null,
      reason: null,
      steps: [],
      stepsDone: 0,
      wants: [],
      notes: [],
      feeling: null,
      activeSkill: null,
      winningRegion: null,
      urgency: null,
      health: null,
      food: null,
      inventory: [],
      signals: { dopamine: 0.5, patience: 0.5, alarm: 0, focus: 0.2, arousal: 0.5, trouble: 0, control: 0 },
      bonds: {},
      recipes: [],
      transforms: [],
      sites: [],
    };

    const { next, events } = parseTickIntoTelemetry(
      {
        timestamp: 5000,
        signals: { dopamine: { value: 0.72 }, alarm: { value: 0.65 }, focus: { value: 0.58 } },
        state: { data: { self: { health: 18, food: 16, inventory: { bricks: 32, stone_hoe: 1 } } } },
        goal: {
          text: "Build multi-room masonry house",
          reason: "Shelter for night",
          steps: ["grade pad", "lay brick walls"],
          stepsDone: 1,
          wants: [{ item: "bricks", count: 32 }],
        },
        action: { skill: "construct_building", target: "household" },
        winner: { region: "motor", urgency: 0.8 },
        regions: [
          { region: "insula", trace: { line: "focused" } },
          { region: "cingulate", trace: { trouble: { level: 0.2 }, control: 0.44 } },
        ],
        skillEvents: [{ skill: "tinker", type: "done", changes: { discovered: "decorated_pot" } }],
      },
      prev,
    );

    expect(next.goal).toBe("Build multi-room masonry house");
    expect(next.feeling).toBe("focused");
    expect(next.signals.dopamine).toBe(0.72);
    expect(next.signals.control).toBe(0.44);
    expect(next.activeSkill).toBe("construct_building (household)");
    expect(events.map((e) => e.kind)).toEqual(["goal", "eureka"]);

    const now = 6000;
    const idleActor: BroadcastActor = {
      id: 1,
      name: "Kin",
      kind: "player",
      category: "ai",
      x: 0,
      y: 64,
      z: 0,
      yaw: 0,
      pitch: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      heldItem: null,
      armor: [null, null, null, null],
      lastSwingAt: 0,
    };
    const activeActor: BroadcastActor = {
      ...idleActor,
      id: 2,
      name: "Origin",
      speech: { text: "mason broke rule", at: 5800 },
      telemetry: next,
    };
    expect(scoreActorSalience(activeActor, now).score).toBeGreaterThan(scoreActorSalience(idleActor, now).score + 5);
  });

  it("serves the broadcast HTML UI, /api/state, and /api/focus cleanly", async () => {
    const app = createBroadcastApp({ connectObserver: false });
    const callApp = async (method: string, url: string, bodyObj?: unknown) => {
      const payload = bodyObj !== undefined ? Buffer.from(JSON.stringify(bodyObj)) : Buffer.alloc(0);
      const req = Object.assign(Readable.from(payload.length ? [payload] : []), {
        method,
        url,
        headers: { host: "localhost:4321" },
      }) as unknown as IncomingMessage;

      let status = 200;
      const chunks: Buffer[] = [];
      const emitter = new EventEmitter();
      const res = Object.assign(emitter, {
        writeHead(code: number) {
          status = code;
          return res;
        },
        write(chunk: Buffer | string) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          return true;
        },
        end(chunk?: Buffer | string) {
          if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        },
      }) as unknown as ServerResponse;

      await app.handleRequest(req, res);
      return { status, text: Buffer.concat(chunks).toString("utf8") };
    };

    try {
      const htmlRes = await callApp("GET", "/");
      expect(htmlRes.status).toBe(200);
      expect(htmlRes.text).toContain("Familiar TV");

      const stateRes = await callApp("GET", "/api/state");
      expect(stateRes.status).toBe(200);
      const stateJson = JSON.parse(stateRes.text) as { env: { connected: boolean } };
      expect(stateJson.env.connected).toBe(false);

      const focusRes = await callApp("POST", "/api/focus", { actor: "Origin" });
      expect(JSON.parse(focusRes.text)).toEqual({ ok: true, pinnedActor: "Origin" });
    } finally {
      await app.close();
    }
  });

  it("extracts deflated Mojang PNG textures from a .jar ZIP buffer and serves /api/mc-tex/* safely", async () => {
    const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
    const zipBuf = buildMiniZipBuffer([
      { name: "assets/minecraft/textures/block/grass_block_top.png", content: fakePng, deflate: true },
      { name: "assets/minecraft/textures/entity/player/wide/ari.png", content: fakePng, deflate: false },
      { name: "net/minecraft/client/Main.class", content: Buffer.from("secret-bytecode"), deflate: true },
    ]);

    const store = createAssetStoreFromZipBuffer(zipBuf, "1.21.11-test");
    expect(store.available).toBe(true);
    expect(store.readTexture("block/grass_block_top.png")).toEqual(fakePng);
    expect(store.readTexture("entity/player/wide/ari.png")).toEqual(fakePng);
    // Rejects non-texture class files and traversal paths
    expect(store.readTexture("../../net/minecraft/client/Main.class")).toBeNull();

    const app = createBroadcastApp({ connectObserver: false, assetStore: store });
    const callRaw = async (url: string) => {
      const req = Object.assign(Readable.from([]), {
        method: "GET",
        url,
        headers: { host: "localhost:4321" },
      }) as unknown as IncomingMessage;
      let status = 200;
      const chunks: Buffer[] = [];
      const res = Object.assign(new EventEmitter(), {
        writeHead(code: number) {
          status = code;
          return res;
        },
        write(c: Buffer | string) {
          chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
          return true;
        },
        end(c?: Buffer | string) {
          if (c) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
        },
      }) as unknown as ServerResponse;
      await app.handleRequest(req, res);
      return { status, body: Buffer.concat(chunks) };
    };

    try {
      const statusRes = await callRaw("/api/mc-assets/status");
      expect(JSON.parse(statusRes.body.toString("utf8"))).toEqual({
        available: true,
        version: "1.21.11-test",
      });

      const texRes = await callRaw("/api/mc-tex/block/grass_block_top.png");
      expect(texRes.status).toBe(200);
      expect(texRes.body).toEqual(fakePng);

      const missRes = await callRaw("/api/mc-tex/block/nonexistent.png");
      expect(missRes.status).toBe(404);
    } finally {
      await app.close();
      store.close();
    }
  });

  it("formats visual block states and meshes hidden-face culled cubes, crops, fences, and AO corners", () => {
    expect(
      formatVisualBlockState({
        name: "wheat",
        getProperties: () => ({ age: 7 }),
      }),
    ).toBe("wheat[age=7]");
    expect(
      formatVisualBlockState({
        name: "grass_block",
        getProperties: () => ({ snowy: false }),
      }),
    ).toBe("grass_block");
    expect(
      formatVisualBlockState({
        name: "oak_door",
        getProperties: () => ({ facing: "south", half: "lower", open: true }),
      }),
    ).toBe("oak_door[facing=south,half=lower,open=true]");

    const parsedCrop = parseBlockState("wheat[age=7]");
    expect(classifyBlock(parsedCrop).kind).toBe("crop");

    // Two adjacent stone blocks share a hidden face: 2 * 6 = 12 faces -> 10 visible faces = 60 vertices!
    const worldMap = new Map();
    worldMap.set("0,64,0", { x: 0, y: 64, z: 0, block: "stone" });
    worldMap.set("1,64,0", { x: 1, y: 64, z: 0, block: "stone" });
    worldMap.set("0,65,0", { x: 0, y: 65, z: 0, block: "campfire[lit=true]" });
    const built = buildWorldMeshes(worldMap);
    expect(built.opaqueVerts).toBe(60);
    expect(built.cutoutVerts).toBeGreaterThan(0);
    expect(built.rawLights.length).toBe(1);
  });

  it("tracks exact Claude token usage, prompt cache hit %, Jev call counts, and online vs idle session burn rate", () => {
    const baseTel: BrainTelemetry = {
      botName: "Alpha",
      updatedAt: 0,
      goal: null,
      reason: null,
      steps: [],
      stepsDone: 0,
      wants: [],
      notes: [],
      feeling: null,
      activeSkill: null,
      winningRegion: null,
      urgency: null,
      health: 20,
      food: 20,
      inventory: [],
      signals: { dopamine: 0.5, patience: 0.5, alarm: 0, focus: 0.3, arousal: 0.5, trouble: 0, control: 0 },
      bonds: {},
      recipes: [],
      transforms: [],
      sites: [],
      llmCost: emptyLlmCost(),
    };

    const t1 = parseTickIntoTelemetry(
      {
        timestamp: 1_000_000,
        regions: [
          { region: "instinct", trace: { engine: "jev", engineMs: 42 } },
          {
            region: "prefrontal",
            trace: {
              planner: "claude",
              usage: {
                model: "claude-sonnet-5-5",
                calls: 1,
                inputTokens: 550,
                cacheWriteTokens: 1500,
                cacheReadTokens: 0,
                outputTokens: 200,
                costUsd: 0.010275,
              },
              plan: { goal: "Chop logs", steps: ["forage"] },
            },
          },
        ],
      },
      baseTel,
    ).next;

    const t2 = parseTickIntoTelemetry(
      {
        timestamp: 1_600_000, // +10 minutes (600,000 ms = 1/6 hr)
        regions: [
          { region: "instinct", trace: { engine: "jev", engineMs: 39 } },
          {
            region: "prefrontal",
            trace: {
              planner: "claude",
              usage: {
                model: "claude-sonnet-5-5",
                calls: 1,
                inputTokens: 500,
                cacheWriteTokens: 0,
                cacheReadTokens: 1500,
                outputTokens: 180,
                costUsd: 0.00465,
              },
              plan: { goal: "Craft bed", steps: ["craft_item"] },
            },
          },
        ],
      },
      t1,
    ).next;

    expect(t2.llmCost?.plannerCalls).toBe(2);
    expect(t2.llmCost?.instinctCalls).toBe(2);
    expect(t2.llmCost?.costUsd).toBe(0.014925);
    // Cache hit: 1500 / (1050 + 1500 + 1500) = 1500 / 4050 = 37%
    expect(t2.llmCost?.cacheHitPct).toBe(37);
    // 0.014925 over 1/6 hr = $0.0896/hr
    expect(t2.llmCost?.burnPerHourUsd).toBeCloseTo(0.08955, 4);

    const map = new Map<string, BrainTelemetry>([["Alpha", t2]]);
    const onlineAgg = aggregateSessionCost(map, ["Alpha"]);
    expect(onlineAgg.costUsd).toBe(0.014925);
    expect(onlineAgg.burnPerHourUsd).toBeGreaterThan(0.08);
    expect(onlineAgg.byBot).toEqual({ Alpha: 0.014925 });

    // When Alpha disconnects (`onlineBotNames = []`), cumulative cost stays visible while active burn drops to $0.00/hr!
    const idleAgg = aggregateSessionCost(map, []);
    expect(idleAgg.costUsd).toBe(0.014925);
    expect(idleAgg.burnPerHourUsd).toBe(0);
    expect(idleAgg.projectedDayUsd).toBe(0);
  });

  it("parses Minecraft 1.21 and legacy chest Items SNBT while ignoring nested components and aggregates bot chest memories", () => {
    expect(parseContainerItemsSnbt("That position is not loaded")).toBeNull();
    expect(parseContainerItemsSnbt("26, 64, -66 has the following block data: []")).toEqual({});

    const snbt121 =
      '26, 64, -66 has the following block data: [' +
      '{Slot: 0b, components: {"minecraft:damage": 7, "minecraft:custom_data": {id: "minecraft:diamond", count: 64}}, count: 1, id: "minecraft:wooden_pickaxe"}, ' +
      '{Slot: 1b, count: 17, id: "minecraft:birch_planks"}, ' +
      '{Slot: 4b, count: 13, id: "minecraft:birch_planks"}, ' +
      '{Slot: 8b, Count: 14b, id: "minecraft:stick"}]';
    expect(parseContainerItemsSnbt(snbt121)).toEqual({
      wooden_pickaxe: 1,
      birch_planks: 30,
      stick: 14,
    });

    const makeBotTel = (
      botName: string,
      baseChest: { x: number; y: number; z: number } | null,
      chests: BrainTelemetry["chests"],
    ): BrainTelemetry => ({
      botName,
      updatedAt: 2_000_000,
      goal: null,
      reason: null,
      steps: [],
      stepsDone: 0,
      wants: [],
      notes: [],
      feeling: null,
      activeSkill: null,
      winningRegion: null,
      urgency: null,
      health: 20,
      food: 20,
      inventory: [],
      baseChest,
      chests,
      signals: { dopamine: 0.5, patience: 0.5, alarm: 0, focus: 0.3, arousal: 0.5, trouble: 0, control: 0 },
      bonds: {},
      recipes: [],
      transforms: [],
      sites: [],
      llmCost: emptyLlmCost(),
    });

    const alphaTel = makeBotTel(
      "Alpha",
      { x: 26, y: 64, z: -66 },
      [
        {
          id: "pos:26,64,-66",
          x: 26,
          y: 64,
          z: -66,
          seenAt: 1_900_000,
          items: [{ item: "birch_planks", count: 12 }],
        },
      ],
    );
    const betaTel = makeBotTel("Beta", null, [
      {
        id: "pos:26,64,-66",
        x: 26,
        y: 64,
        z: -66,
        seenAt: 1_950_000,
        items: [
          { item: "birch_planks", count: 30 },
          { item: "stick", count: 14 },
        ],
      },
    ]);
    const staleOldWorldTel = makeBotTel("Origin", { x: -500, y: 70, z: 900 }, [
      {
        id: "pos:-500,70,900",
        x: -500,
        y: 70,
        z: 900,
        seenAt: 100_000,
        items: [{ item: "cobblestone", count: 64 }],
      },
    ]);

    const byBot = new Map<string, BrainTelemetry>([
      ["Alpha", alphaTel],
      ["Beta", betaTel],
      ["Origin", staleOldWorldTel],
    ]);

    const merged = aggregateKnownChests(byBot, ["Alpha", "Beta"]);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({
      id: "pos:26,64,-66",
      label: "Base Chest",
      isBase: true,
      knownBy: ["Alpha", "Beta"],
      updatedAt: 1_950_000,
      items: [
        { item: "birch_planks", count: 30 },
        { item: "stick", count: 14 },
      ],
    });
  });
});
