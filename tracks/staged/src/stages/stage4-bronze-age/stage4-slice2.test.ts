import { describe, expect, it, vi } from "vitest";
import { Vec3 } from "vec3";
import type { Bot } from "mineflayer";
import { createChestMemory, MAX_BOOK_PAGE_CHARS, type Block, type MinecraftCtx } from "@familiar/minecraft";
import {
  attachLedgerStore,
  blueprintFromLedgerTask,
  buildPublicWork,
  createCivicLedgerStore,
  diffPublicWork,
  parseLedgerPages,
  planCityWall,
  planIrrigatedCanal,
  planPavedRoad,
  serializeLedgerPages,
  useLedger,
  type LedgerEntry,
} from "./index.js";

function createMockWorldBot(
  blocks: Map<string, string>,
  items: { name: string; type: number; count: number; slot?: number }[],
  username = "Alpha",
): { ctx: MinecraftCtx; placedPositions: Vec3[] } {
  const placedPositions: Vec3[] = [];
  const key = (p: Vec3) => `${Math.floor(p.x)},${Math.floor(p.y)},${Math.floor(p.z)}`;

  let held: { name: string; type: number; count: number } | null = items[0] ?? null;

  const bot = {
    username,
    registry: {
      blocksArray: [{ name: "lectern", minStateId: 1, maxStateId: 1 }],
    },
    world: {
      getBlockStateId: (p: Vec3) => (blocks.get(key(p)) === "lectern" ? 1 : 0),
    },
    entity: { position: new Vec3(0, 64, 0), yaw: 0, pitch: 0, onGround: true },
    heldItem: held,
    currentWindow: null,
    inventory: {
      items: () => items.filter((i) => i.count > 0),
      slots: [],
    },
    blockAt(p: Vec3): Block | null {
      const name = blocks.get(key(p)) ?? (Math.floor(p.y) < 64 ? "dirt" : "air");
      return {
        name,
        position: p.floored(),
        boundingBox: name === "air" || name === "water" ? "empty" : "block",
        getProperties: () => (name === "lectern" ? { has_book: true } : {}),
      } as unknown as Block;
    },
    findBlocks: ({ matching }: { matching: (b: Block) => boolean } | { matching: number[] }) => {
      const out: Vec3[] = [];
      for (const [k, name] of blocks.entries()) {
        const [x, y, z] = k.split(",").map(Number);
        const pos = new Vec3(x!, y!, z!);
        if (typeof matching === "function") {
          if (matching({ name, position: pos } as unknown as Block)) out.push(pos);
        } else if (name === "lectern") {
          out.push(pos);
        }
      }
      return out;
    },
    lookAt: vi.fn(async () => {}),
    equip: vi.fn(async (item: { name: string; type: number; count: number }) => {
      held = item;
      (bot as unknown as { heldItem: unknown }).heldItem = item;
    }),
    placeBlock: vi.fn(async (ref: Block, face: Vec3) => {
      const targetPos = ref.position.plus(face).floored();
      if (held && held.count > 0) {
        blocks.set(key(targetPos), held.name);
        held.count--;
        placedPositions.push(targetPos);
      }
    }),
    activateBlock: vi.fn(async (block: Block) => {
      if (held?.name === "water_bucket") {
        const above = block.position.offset(0, 1, 0).floored();
        blocks.set(key(above), "water");
        placedPositions.push(above);
      }
    }),
    dig: vi.fn(async (block: Block) => {
      blocks.set(key(block.position), "air");
    }),
    closeWindow: vi.fn(async () => {
      bot.currentWindow = null;
    }),
    writeBook: vi.fn(async () => {}),
  } as unknown as Bot;

  const ctx: MinecraftCtx = {
    bot,
    base: { camp: new Vec3(0, 64, 0), chest: null, bed: null },
    wants: () => [],
    locomotion: {
      goTo: vi.fn(async () => ({ status: "done" as const })),
      stop: vi.fn(),
      status: () => ({ moving: false, pattern: null, gait: "walk" as const, stuck: false }),
      pace: () => ({ walk: 4.3, sprint: 5.6, swim: 2.0 }),
    } as unknown as MinecraftCtx["locomotion"],
    gut: { entries: () => ({}), bad: () => false, note: () => {}, justLearned: () => [] } as unknown as MinecraftCtx["gut"],
    pain: { entries: () => ({}), sore: () => [], note: () => {}, justLearned: () => [] } as unknown as MinecraftCtx["pain"],
    lastHurt: () => null,
    chests: createChestMemory(),
    log: () => {},
  };

  return { ctx, placedPositions };
}

describe("Stage 4 Slice 2 — Civic Lectern Ledgers & Multi-Hour Public Works", () => {
  it("round-trips TASK, CREDIT, ORDER, and LAW entries across paginated Minecraft writable_book pages", () => {
    const entries: LedgerEntry[] = [
      {
        kind: "task",
        id: "wall_north",
        workKind: "wall",
        origin: { x: 26, y: 64, z: -66 },
        radius: 10,
        material: "stone_bricks",
        done: 18,
        total: 120,
        status: "open",
        claimedBy: "Alpha",
      },
      {
        kind: "task",
        id: "canal_east",
        workKind: "canal",
        origin: { x: 26, y: 64, z: -66 },
        end: { x: 42, y: 64, z: -66 },
        material: "stone_bricks",
        done: 0,
        total: 48,
        status: "open",
      },
      { kind: "credit", actor: "Alpha", balance: 14, unit: "copper_ingot" },
      {
        kind: "order",
        id: "o1",
        giveItem: "brick",
        giveCount: 32,
        wantItem: "iron_ingot",
        wantCount: 4,
        poster: "Beta",
        status: "open",
      },
      { kind: "law", subject: "granary_chest", rule: "requires_credit" },
    ];

    const pages = serializeLedgerPages(entries);
    expect(pages.length).toBeGreaterThanOrEqual(1);
    for (const p of pages) expect(p.length).toBeLessThanOrEqual(MAX_BOOK_PAGE_CHARS);

    const parsed = parseLedgerPages(pages);
    expect(parsed).toEqual(entries);

    const store = createCivicLedgerStore();
    store.syncFromPages({ x: 26, y: 64, z: -66 }, pages, 1_000);
    const notes = store.describeForPlanner("Alpha");
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain("wall_north (wall 18/120 stone_bricks, @Alpha)");
    expect(notes[0]).toContain("your civic credit: +14 copper_ingot");
  });

  it("reads a civic lectern via use_ledger, posts a new task, and writes pages to a carried writable_book", async () => {
    const world = new Map<string, string>([["2,64,0", "lectern"]]);
    const { ctx } = createMockWorldBot(world, [{ name: "writable_book", type: 700, count: 1 }], "Alpha");
    const store = createCivicLedgerStore();
    attachLedgerStore(ctx, store);

    const mockWin = {
      id: 55,
      slots: [
        {
          name: "writable_book",
          components: [
            {
              type: "writable_book_content",
              data: {
                pages: [{ raw: "TASK road_main road 0,64,0->8,64,0 stone_brick_slab 0/27 open\nCREDIT Alpha +5 copper_ingot" }],
              },
            },
          ],
        },
      ],
    };
    Object.assign(ctx.bot, {
      openBlock: vi.fn(async () => {
        (ctx.bot as unknown as { currentWindow: unknown }).currentWindow = mockWin;
        return mockWin;
      }),
    });

    const readRes = await useLedger.run(ctx, "read", new AbortController().signal);
    expect(readRes.status).toBe("done");
    expect(store.openTasks()).toHaveLength(1);
    expect(store.openTasks()[0]!.id).toBe("road_main");
    expect(store.creditOf("Alpha")).toBe(5);

    const postRes = await useLedger.run(ctx, "post:canal", new AbortController().signal);
    expect(postRes.status).toBe("done");
    expect(store.openTasks().some((t) => t.workKind === "canal")).toBe(true);
    expect((ctx.bot as unknown as { writeBook: ReturnType<typeof vi.fn> }).writeBook).toHaveBeenCalledTimes(1);
  });

  it("collaboratively builds a paved road and city wall across two bots using live voxel diffing and detects breaches", async () => {
    const world = new Map<string, string>();
    const roadBp = planPavedRoad(new Vec3(0, 64, 0), new Vec3(6, 64, 0), 3, "road_town");
    expect(roadBp.tiles.length).toBe(21); // 7 long x 3 wide

    // Alpha builds the first shift (up to 12 tiles)
    const alpha = createMockWorldBot(world, [{ name: "stone_brick_slab", type: 100, count: 64 }], "Alpha");
    const alphaStore = createCivicLedgerStore();
    alphaStore.upsertTask({
      kind: "task",
      id: "road_town",
      workKind: "road",
      origin: { x: 0, y: 64, z: 0 },
      end: { x: 6, y: 64, z: 0 },
      material: "stone_brick_slab",
      done: 0,
      total: roadBp.tiles.length,
      status: "open",
    });
    attachLedgerStore(alpha.ctx, alphaStore);

    expect(buildPublicWork.canRun(alpha.ctx)).toBe(true);
    const shift1 = await buildPublicWork.run(alpha.ctx, undefined, new AbortController().signal);
    expect(shift1.status).toBe("done");
    expect(alpha.placedPositions).toHaveLength(12);
    expect(alphaStore.creditOf("Alpha")).toBe(3); // 12 / 4 = 3 copper_ingot

    // Beta arrives on the SAME live world and finishes the remaining 9 tiles with zero overlap!
    const beta = createMockWorldBot(world, [{ name: "stone_brick_slab", type: 100, count: 64 }], "Beta");
    const betaStore = createCivicLedgerStore();
    betaStore.upsertTask(alphaStore.openTasks()[0]!);
    attachLedgerStore(beta.ctx, betaStore);

    const midDiff = diffPublicWork(beta.ctx.bot, roadBp);
    expect(midDiff.satisfiedCount).toBe(12);
    expect(midDiff.remaining).toHaveLength(9);

    const shift2 = await buildPublicWork.run(beta.ctx, "task:road_town", new AbortController().signal);
    expect(shift2.status).toBe("done");
    expect(beta.placedPositions).toHaveLength(9);
    expect(diffPublicWork(beta.ctx.bot, roadBp).remaining).toHaveLength(0);
    expect(betaStore.openTasks()).toHaveLength(0); // automatically marked done!

    // Simulate a creeper breach removing 2 road slabs: diffPublicWork detects exact repair spots!
    world.set("3,64,0", "air");
    world.set("4,64,0", "air");
    expect(diffPublicWork(beta.ctx.bot, roadBp).remaining).toHaveLength(2);

    // Also verify city wall & irrigated canal blueprint generation
    const wall = planCityWall(new Vec3(0, 64, 0), 5, 3);
    expect(wall.tiles.some((t) => t.role === "masonry" && t.phase === 1)).toBe(true);
    expect(wall.tiles.some((t) => t.role === "gate" && t.phase === 3)).toBe(true);
    expect(wall.tiles.some((t) => t.role === "light" && t.phase === 3)).toBe(true);

    const canal = planIrrigatedCanal(new Vec3(0, 64, 0), new Vec3(4, 64, 0));
    expect(canal.tiles.some((t) => t.role === "canal_bed" && t.phase === 1)).toBe(true);
    expect(canal.tiles.some((t) => t.role === "masonry" && t.phase === 1)).toBe(true);
    expect(canal.tiles.some((t) => t.role === "water" && t.phase === 2)).toBe(true);

    // Ledger task -> blueprint helper matches
    const fromTask = blueprintFromLedgerTask({
      kind: "task",
      id: "c1",
      workKind: "canal",
      origin: { x: 0, y: 64, z: 0 },
      end: { x: 4, y: 64, z: 0 },
      material: "stone_bricks",
      done: 0,
      total: canal.tiles.length,
      status: "open",
    });
    expect(fromTask.tiles.length).toBe(canal.tiles.length);
  });
});
