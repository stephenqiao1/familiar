import { describe, expect, it, vi } from "vitest";
import { Vec3 } from "vec3";
import type { Bot } from "mineflayer";
import { createChestMemory, type Block, type Entity, type MinecraftCtx } from "@familiar/minecraft";
import {
  attachLedgerStore,
  chooseCargoCarrier,
  createCivicLedgerStore,
  haulCargo,
  inferComparativeAdvantage,
  parseLedgerPages,
  resolveHaulPlan,
  serializeLedgerPages,
  type LedgerRouteEntry,
} from "./index.js";

describe("Stage 4 Slice 4 — Cross-Biome Outpost Trade Routes & haul_cargo", () => {
  it("round-trips ROUTE entries in civic lectern books and prioritizes preferred cargo carriers", () => {
    const routes: LedgerRouteEntry[] = [
      {
        kind: "route",
        id: "r1",
        originName: "RiverGranary",
        origin: { x: 26, y: 64, z: -66 },
        destName: "MountainQuarry",
        dest: { x: 180, y: 78, z: -66 },
        mode: "boat",
        cargoItem: "bread",
      },
      {
        kind: "route",
        id: "r2",
        originName: "MountainQuarry",
        origin: { x: 180, y: 78, z: -66 },
        destName: "RiverGranary",
        dest: { x: 26, y: 64, z: -66 },
        mode: "rail",
        cargoItem: "raw_iron",
      },
    ];

    const pages = serializeLedgerPages(routes);
    expect(parseLedgerPages(pages)).toEqual(routes);

    const store = createCivicLedgerStore();
    store.syncFromPages({ x: 26, y: 64, z: -66 }, pages, 5_000);
    const notes = store.describeForPlanner("MerchantBot");
    expect(notes[0]).toContain("trade routes: r1: RiverGranary->MountainQuarry (boat, bread)");

    const merchant = inferComparativeAdvantage({
      botName: "MerchantBot",
      inventory: { oak_chest_boat: 1, bread: 32 },
      accessibleFood: 32,
      isNight: false,
      nearbyHostiles: 0,
      ledger: store,
    });
    expect(merchant.role).toBe("merchant");
  });

  it("hauls bread from RiverGranary to MountainQuarry via chest_boat, unloads into outpost chest, and awards freight credit", async () => {
    const invItems = [
      { name: "bread", type: 20, count: 32 },
      { name: "iron_sword", type: 21, count: 1 },
    ];
    const boatCargo: { name: string; type: number; count: number }[] = [];
    const outpostChestContents: { name: string; type: number; count: number }[] = [];

    const boatEntity = { id: 101, name: "oak_chest_boat", position: new Vec3(2, 64, 0), height: 0.6 } as unknown as Entity;
    const cartEntity = { id: 102, name: "chest_minecart", position: new Vec3(4, 64, 0), height: 0.7 } as unknown as Entity;
    const donkeyEntity = { id: 103, name: "donkey", position: new Vec3(3, 64, 0), height: 1.4 } as unknown as Entity;

    const chestPos = new Vec3(181, 78, 0);
    const botPos = new Vec3(0, 64, 0);

    const boatWin = {
      id: 40,
      containerItems: () => boatCargo.filter((i) => i.count > 0),
      deposit: vi.fn(async (type: number, _meta: unknown, count: number) => {
        const src = invItems.find((i) => i.type === type);
        if (src) src.count -= count;
        boatCargo.push({ name: "bread", type, count });
      }),
      withdraw: vi.fn(async (type: number, _meta: unknown, count: number) => {
        const src = boatCargo.find((i) => i.type === type);
        if (src) src.count -= count;
        const dst = invItems.find((i) => i.type === type);
        if (dst) dst.count += count;
      }),
    };

    const chestWin = {
      id: 41,
      containerItems: () => outpostChestContents.filter((i) => i.count > 0),
      deposit: vi.fn(async (type: number, _meta: unknown, count: number) => {
        const src = invItems.find((i) => i.type === type);
        if (src) src.count -= count;
        outpostChestContents.push({ name: "bread", type, count });
      }),
    };

    const bot = {
      username: "SailorBot",
      registry: {
        blocksArray: [{ name: "chest", minStateId: 9, maxStateId: 9 }],
      },
      world: {
        getBlockStateId: (p: Vec3) => (p.equals(chestPos) ? 9 : 0),
      },
      entity: { position: botPos, yaw: 0, pitch: 0, onGround: true },
      entities: { 101: boatEntity, 102: cartEntity, 103: donkeyEntity },
      currentWindow: null,
      inventory: {
        items: () => invItems.filter((i) => i.count > 0),
        slots: [],
      },
      blockAt(p: Vec3): Block | null {
        if (p.equals(chestPos)) {
          return { name: "chest", position: chestPos, boundingBox: "block" } as unknown as Block;
        }
        return { name: "air", position: p.floored(), boundingBox: "empty" } as unknown as Block;
      },
      lookAt: vi.fn(async () => {}),
      setControlState: vi.fn(),
      openEntity: vi.fn(async () => {
        (bot as unknown as { currentWindow: unknown }).currentWindow = boatWin;
        return boatWin;
      }),
      openContainer: vi.fn(async () => {
        (bot as unknown as { currentWindow: unknown }).currentWindow = chestWin;
        return chestWin;
      }),
      closeWindow: vi.fn(async () => {
        (bot as unknown as { currentWindow: unknown }).currentWindow = null;
      }),
    } as unknown as Bot;

    const chests = createChestMemory();
    const ctx: MinecraftCtx = {
      bot,
      base: { camp: new Vec3(0, 64, 0), chest: null, bed: null },
      wants: () => [],
      locomotion: {
        goTo: vi.fn(async (dest: Vec3) => {
          botPos.set(dest.x, dest.y, dest.z);
          boatEntity.position.set(dest.x + 1, dest.y, dest.z);
          return { status: "done" as const };
        }),
        stop: vi.fn(),
        status: () => ({ moving: false, pattern: null, gait: "walk" as const, stuck: false }),
        pace: () => ({ walk: 4.3, sprint: 5.6, swim: 2.0 }),
      } as unknown as MinecraftCtx["locomotion"],
      gut: { entries: () => ({}), bad: () => false, note: () => {}, justLearned: () => [] } as unknown as MinecraftCtx["gut"],
      pain: { entries: () => ({}), sore: () => [], note: () => {}, justLearned: () => [] } as unknown as MinecraftCtx["pain"],
      lastHurt: () => null,
      chests,
      log: () => {},
    };

    const store = createCivicLedgerStore();
    store.upsertRoute({
      kind: "route",
      id: "r_river",
      originName: "RiverGranary",
      origin: { x: 0, y: 64, z: 0 },
      destName: "MountainQuarry",
      dest: { x: 180, y: 78, z: 0 },
      mode: "boat",
      cargoItem: "bread",
    });
    attachLedgerStore(ctx, store);

    // Without preference, rail (`chest_minecart`) beats boat; with route preference `boat`, `oak_chest_boat` wins!
    expect(chooseCargoCarrier(ctx)?.mode).toBe("rail");
    expect(chooseCargoCarrier(ctx, "boat")?.mode).toBe("boat");
    expect(resolveHaulPlan(ctx, "MountainQuarry")?.routeId).toBe("r_river");

    expect(haulCargo.canRun(ctx, "route:r_river")).toBe(true);
    const res = await haulCargo.run(ctx, "route:r_river", new AbortController().signal);
    expect(res.status).toBe("done");
    expect(res.changes).toMatchObject({
      route: "r_river",
      mode: "boat",
      delivered: { bread: 32 },
      freightCredit: 4, // 2 base + floor(32/16)
    });
    expect(chests.recall("pos:181,78,0")?.contents).toEqual({ bread: 32 });
    expect(store.creditOf("SailorBot")).toBe(4);
  });
});
