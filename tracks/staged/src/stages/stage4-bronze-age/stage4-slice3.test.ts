import { describe, expect, it, vi } from "vitest";
import { Vec3 } from "vec3";
import type { Bot } from "mineflayer";
import { createChestMemory, type Block, type MinecraftCtx } from "@familiar/minecraft";
import {
  attachLedgerStore,
  authorizeGranaryDraw,
  chooseFabricationPlan,
  createCivicLedgerStore,
  describeSpecializationNote,
  fabricate,
  inferComparativeAdvantage,
  isBronzeAgeReady,
  settleLedgerOrder,
  stage4MarginalItemValue,
  useLedger,
} from "./index.js";

function mockIndustrialCtx(
  blocks: Map<string, string>,
  items: { name: string; type: number; count: number }[],
  username = "Alpha",
): MinecraftCtx {
  const key = (p: Vec3) => `${Math.floor(p.x)},${Math.floor(p.y)},${Math.floor(p.z)}`;
  const stateIdByName = new Map<string, number>([
    ["blast_furnace", 1],
    ["stonecutter", 2],
    ["anvil", 3],
    ["smithing_table", 4],
    ["lectern", 5],
  ]);

  const bot = {
    username,
    registry: {
      blocksArray: [...stateIdByName.entries()].map(([name, id]) => ({ name, minStateId: id, maxStateId: id })),
    },
    world: {
      getBlockStateId: (p: Vec3) => stateIdByName.get(blocks.get(key(p)) ?? "") ?? 0,
    },
    entity: { position: new Vec3(0, 64, 0), yaw: 0, pitch: 0, onGround: true },
    currentWindow: null,
    inventory: {
      items: () => items.filter((i) => i.count > 0),
      slots: [],
    },
    blockAt(p: Vec3): Block | null {
      const name = blocks.get(key(p)) ?? "air";
      return {
        name,
        position: p.floored(),
        boundingBox: name === "air" ? "empty" : "block",
        getProperties: () => (name === "lectern" ? { has_book: true } : {}),
      } as unknown as Block;
    },
    lookAt: vi.fn(async () => {}),
    closeWindow: vi.fn(async () => {
      bot.currentWindow = null;
    }),
    writeBook: vi.fn(async () => {}),
  } as unknown as Bot;

  return {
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
}

describe("Stage 4 Slice 3 — Industrial Fabrication & Comparative-Advantage Economy", () => {
  it("routes fabricate across stonecutter, blast_furnace, and anvil, prioritizing civic ledger demand", async () => {
    const world = new Map<string, string>([
      ["2,64,0", "stonecutter"],
      ["3,64,0", "blast_furnace"],
      ["4,64,0", "anvil"],
    ]);
    const ctx = mockIndustrialCtx(
      world,
      [
        { name: "stone", type: 1, count: 16 },
        { name: "raw_iron", type: 2, count: 8 },
        { name: "coal", type: 3, count: 4 },
        { name: "iron_pickaxe", type: 4, count: 1 },
        { name: "iron_ingot", type: 5, count: 2 },
      ],
      "MasonBot",
    );
    const store = createCivicLedgerStore();
    store.upsertTask({
      kind: "task",
      id: "wall_east",
      workKind: "wall",
      origin: { x: 0, y: 64, z: 0 },
      radius: 10,
      material: "stone_bricks",
      done: 0,
      total: 80,
      status: "open",
    });
    attachLedgerStore(ctx, store);

    // Auto-pick prioritizes `stone_bricks` because of the open wall task on the ledger!
    const autoPlan = chooseFabricationPlan(ctx);
    expect(autoPlan?.kind).toBe("stonecut");
    if (autoPlan?.kind === "stonecut") expect(autoPlan.output).toBe("stone_bricks");

    // Execute stonecutter fabrication
    const cutterWin = {
      id: 21,
      inventoryStart: 2,
      inventoryEnd: 38,
      slots: [null, { name: "stone_bricks", count: 16 }],
      deposit: vi.fn(async () => {}),
    };
    Object.assign(ctx.bot, {
      _client: { write: vi.fn() },
      clickWindow: vi.fn(async () => {}),
      openBlock: vi.fn(async () => {
        (ctx.bot as unknown as { currentWindow: unknown }).currentWindow = cutterWin;
        return cutterWin;
      }),
    });
    const cutRes = await fabricate.run(ctx, undefined, new AbortController().signal);
    expect(cutRes.status).toBe("done");
    expect(store.creditOf("MasonBot")).toBe(4); // 16 / 4 = 4 copper_ingot

    // Explicit blast_furnace smelting for iron_ingot
    const furnaceWin = {
      id: 22,
      outputItem: () => null,
      takeOutput: vi.fn(async () => {}),
      putFuel: vi.fn(async () => {}),
      putInput: vi.fn(async () => {}),
    };
    Object.assign(ctx.bot, {
      openFurnace: vi.fn(async () => {
        (ctx.bot as unknown as { currentWindow: unknown }).currentWindow = furnaceWin;
        return furnaceWin;
      }),
    });
    const blastRes = await fabricate.run(ctx, "item:iron_ingot", new AbortController().signal);
    expect(blastRes.status).toBe("done");
    expect(furnaceWin.putInput).toHaveBeenCalledWith(2, null, 8);

    // Explicit anvil repair for iron_pickaxe
    const anvilWin = { id: 23, combine: vi.fn(async () => {}), rename: vi.fn(async () => {}) };
    Object.assign(ctx.bot, {
      openAnvil: vi.fn(async () => {
        (ctx.bot as unknown as { currentWindow: unknown }).currentWindow = anvilWin;
        return anvilWin;
      }),
    });
    const repairRes = await fabricate.run(ctx, "repair:iron_pickaxe", new AbortController().signal);
    expect(repairRes.status).toBe("done");
    expect(anvilWin.combine).toHaveBeenCalledTimes(1);
  });

  it("self-organizes Farmers, Smiths, Masons, and Watchmen by comparative advantage and rebalances on granary scarcity", () => {
    const ledger = createCivicLedgerStore();
    ledger.upsertTask({
      kind: "task",
      id: "wall_1",
      workKind: "wall",
      origin: { x: 0, y: 64, z: 0 },
      radius: 10,
      material: "stone_bricks",
      done: 0,
      total: 64,
      status: "open",
    });
    ledger.upsertOrder({
      kind: "order",
      id: "o1",
      giveItem: "bread",
      giveCount: 12,
      wantItem: "iron_ingot",
      wantCount: 4,
      poster: "FarmerBot",
      status: "open",
    });

    const farmer = inferComparativeAdvantage({
      botName: "BotA",
      inventory: { iron_hoe: 1, wheat_seeds: 16, wheat: 10 },
      accessibleFood: 24,
      isNight: false,
      nearbyHostiles: 0,
      ledger,
    });
    expect(farmer.role).toBe("farmer");

    const smith = inferComparativeAdvantage({
      botName: "BotB",
      inventory: { iron_pickaxe: 1, raw_iron: 12, coal: 8 },
      accessibleFood: 24,
      isNight: false,
      nearbyHostiles: 0,
      ledger,
    });
    expect(smith.role).toBe("smith");

    const mason = inferComparativeAdvantage({
      botName: "BotC",
      inventory: { stone: 32, stone_bricks: 16 },
      accessibleFood: 24,
      isNight: false,
      nearbyHostiles: 0,
      ledger,
    });
    expect(mason.role).toBe("mason");

    const watchman = inferComparativeAdvantage({
      botName: "BotD",
      inventory: { iron_sword: 1, shield: 1, iron_chestplate: 1 },
      accessibleFood: 24,
      isNight: true,
      nearbyHostiles: 1,
      ledger,
    });
    expect(watchman.role).toBe("watchman");

    // Granary scarcity override: if food drops below 8, even a Smith pivots back to farming!
    const starvingPivot = inferComparativeAdvantage({
      botName: "BotB",
      inventory: { iron_pickaxe: 1, raw_iron: 6 },
      accessibleFood: 2,
      isNight: false,
      nearbyHostiles: 0,
      ledger,
    });
    expect(starvingPivot.role).toBe("farmer");
    expect(stage4MarginalItemValue("bread", 0.3, ledger, "smith", 2)).toBeGreaterThanOrEqual(0.92);
    expect(stage4MarginalItemValue("iron_ingot", 0.4, ledger, "smith", 24)).toBeGreaterThan(0.9);
    expect(describeSpecializationNote(smith, ledger, "BotB")).toContain("Occupational specialty: smith");
  });

  it("settles asynchronous ORDERs into CREDIT balances and enforces granary credit laws", async () => {
    const ledger = createCivicLedgerStore();
    ledger.upsertLaw("granary_chest", "requires_credit");
    ledger.upsertOrder({
      kind: "order",
      id: "o1",
      giveItem: "bread",
      giveCount: 12,
      wantItem: "iron_ingot",
      wantCount: 4,
      poster: "FarmerBot",
      status: "open",
    });

    // Before earning credit, SmithBot cannot draw 4 bread from the credit-gated granary (unless starving!)
    const denied = authorizeGranaryDraw(ledger, "SmithBot", 4, { currentFood: 14 });
    expect(denied.allowed).toBe(false);
    expect(denied.deficit).toBe(4);

    // Emergency starvation (food <= 4) is always exempted
    expect(authorizeGranaryDraw(ledger, "SmithBot", 4, { currentFood: 3 }).allowed).toBe(true);

    // SmithBot fills order `o1` (4 iron_ingot = 12 copper_ingot) via `use_ledger(fill:o1)`!
    const ctx = mockIndustrialCtx(new Map([["2,64,0", "lectern"]]), [{ name: "writable_book", type: 700, count: 1 }], "SmithBot");
    attachLedgerStore(ctx, ledger);
    const fillRes = await useLedger.run(ctx, "fill:o1", new AbortController().signal);
    expect(fillRes.status).toBe("done");
    expect(ledger.creditOf("SmithBot")).toBe(12);
    expect(ledger.creditOf("FarmerBot")).toBe(-12);
    expect(ledger.openOrders()).toHaveLength(0);

    // Duplicate settlement fails cleanly
    expect(settleLedgerOrder(ledger, "o1", "SmithBot").settled).toBe(false);

    // Now SmithBot's granary draw of 4 bread is authorized and deducts 4 copper_ingot!
    const ok = authorizeGranaryDraw(ledger, "SmithBot", 4, { currentFood: 14 });
    expect(ok.allowed).toBe(true);
    expect(ok.charged).toBe(4);
    expect(ok.balanceAfter).toBe(8);
  });

  it("gates Stage 4 institutional notes until stone/metallurgy readiness or active ledger entries exist", () => {
    const emptyLedger = createCivicLedgerStore();
    const makeEnv = (inventory: Record<string, number>, nearbyBlocks: Array<{ type: string }> = []) =>
      ({
        botName: "Alpha",
        stateData: () => ({
          self: { inventory, accessible: inventory },
          nearby: { blocks: nearbyBlocks },
        }),
      }) as unknown as Parameters<typeof isBronzeAgeReady>[0];

    // t=0 bare-handed or wooden-tool Paleolithic bot with empty ledger -> false (no premature Smith/Mason role framing)
    expect(isBronzeAgeReady(makeEnv({ oak_log: 4, wooden_pickaxe: 1, wooden_axe: 1 }), emptyLedger)).toBe(false);

    // Stone tool, iron ore/ingot, nearby workstation, or active ledger entry -> true
    expect(isBronzeAgeReady(makeEnv({ stone_pickaxe: 1 }), emptyLedger)).toBe(true);
    expect(isBronzeAgeReady(makeEnv({ raw_iron: 2 }), emptyLedger)).toBe(true);
    expect(isBronzeAgeReady(makeEnv({}, [{ type: "lectern" }]), emptyLedger)).toBe(true);

    const activeLedger = createCivicLedgerStore();
    activeLedger.upsertLaw("granary", "open");
    expect(isBronzeAgeReady(makeEnv({}), activeLedger)).toBe(true);
  });
});
