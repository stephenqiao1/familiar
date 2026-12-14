import { createRecipeBook, createThermalBook, type Block, type MinecraftCtx } from "@familiar/minecraft";
import { Vec3 } from "vec3";
import { describe, expect, it } from "vitest";
import {
  attachAcademyLibrary,
  attachAgoraMarket,
  attachCivicPolis,
  carriedCoinWealthChalkoi,
  computeClassicalBillOfMaterials,
  consultAcademy,
  conveneAssembly,
  createAcademyLibraryStore,
  createAgoraMarketStore,
  createCivicPolisStore,
  deduceGeometricTreatise,
  diffClassicalWork,
  engineerMonument,
  forgeSteel,
  formatCoinAmount,
  FOUNDATIONAL_STATUTES,
  isIronAgeReady,
  parseTreatisePages,
  planArchedAqueduct,
  planClassicalDome,
  planClassicalMechanism,
  planForgeSteel,
  planPharosLighthouse,
  quoteAgoraPriceChalkoi,
  selectCoinPayment,
  selectStage5CoinExchange,
  serializeTreatisePages,
  stage5MarginalItemValue,
  tradeAgora,
} from "./index.js";

interface FakeItem {
  name: string;
  count: number;
  type: number;
  maxDurability?: number;
  durabilityUsed?: number;
}

function makeFakeVoxelCtx(opts: {
  pos?: Vec3;
  food?: number;
  items?: FakeItem[];
  blocks?: Record<string, { name: string; props?: Record<string, unknown> }>;
  containerStock?: FakeItem[];
  peers?: { username: string; pos: Vec3 }[];
}) {
  const position = (opts.pos ?? new Vec3(0, 64, 0)).clone();
  const inv: FakeItem[] = (opts.items ?? []).map((i) => ({ ...i }));
  const world = new Map<string, { name: string; props: Record<string, unknown> }>();
  for (const [k, v] of Object.entries(opts.blocks ?? {})) {
    world.set(k, { name: v.name, props: v.props ?? {} });
  }
  const containerItems: FakeItem[] = (opts.containerStock ?? []).map((i) => ({ ...i }));
  const spoken: string[] = [];
  const logs: string[] = [];

  const keyOf = (p: Vec3) => `${Math.floor(p.x)},${Math.floor(p.y)},${Math.floor(p.z)}`;

  const blockAt = (pos: Vec3): Block => {
    const f = pos.floored();
    const cell = world.get(keyOf(f));
    const name = cell?.name ?? (f.y < 64 ? "stone" : "air");
    const props = cell?.props ?? {};
    return {
      name,
      position: f,
      boundingBox: name === "air" || name === "water" ? "empty" : "block",
      getProperties: () => props,
    } as unknown as Block;
  };

  const findBlocks = ({
    matching,
    maxDistance,
    count,
  }: {
    matching: (b: Block) => boolean;
    maxDistance: number;
    count: number;
  }): Vec3[] => {
    const hits: Vec3[] = [];
    for (const [k] of world.entries()) {
      const [xs, ys, zs] = k.split(",").map(Number);
      const p = new Vec3(xs!, ys!, zs!);
      if (p.distanceTo(position) > maxDistance) continue;
      const b = blockAt(p);
      if (matching(b)) hits.push(p);
    }
    hits.sort((a, b) => a.distanceTo(position) - b.distanceTo(position));
    return hits.slice(0, count);
  };

  const entities: Record<number, unknown> = {};
  (opts.peers ?? []).forEach((peer, idx) => {
    entities[idx + 10] = {
      id: idx + 10,
      type: "player",
      username: peer.username,
      position: peer.pos,
      height: 1.8,
    };
  });

  const stateIdByName = new Map<string, number>([["air", 0], ["stone", 1]]);
  let nextStateId = 2;
  const stateIdFor = (name: string): number => {
    const existing = stateIdByName.get(name);
    if (existing !== undefined) return existing;
    const id = nextStateId++;
    stateIdByName.set(name, id);
    return id;
  };
  for (const v of Object.values(opts.blocks ?? {})) stateIdFor(v.name);

  const bot = {
    entity: { id: 1, position, velocity: new Vec3(0, 0, 0), onGround: true, height: 1.8, yaw: 0, pitch: 0 },
    entities,
    food: opts.food ?? 18,
    health: 20,
    heldItem: null as FakeItem | null,
    currentWindow: null as unknown,
    time: { age: 24_000 * 5 },
    getControlState: () => false,
    world: {
      getBlockStateId: (p: Vec3) => {
        const cell = world.get(keyOf(p.floored()));
        const name = cell?.name ?? (Math.floor(p.y) < 64 ? "stone" : "air");
        return stateIdFor(name);
      },
    },
    registry: {
      get blocksArray() {
        return [...stateIdByName.entries()].map(([name, id]) => ({ name, minStateId: id, maxStateId: id }));
      },
      itemsByName: {
        hopper: { id: 501, name: "hopper" },
        iron_hoe: { id: 502, name: "iron_hoe" },
        iron_pickaxe: { id: 503, name: "iron_pickaxe" },
        iron_nugget: { id: 504, name: "iron_nugget" },
        gold_nugget: { id: 505, name: "gold_nugget" },
      },
    },
    inventory: {
      items: () => inv.filter((i) => i.count > 0),
      slots: new Array(46).fill(null),
    },
    blockAt,
    findBlocks,
    isABed: (b: Block) => b.name.endsWith("_bed"),
    lookAt: async () => {},
    equip: async (item: FakeItem) => {
      bot.heldItem = item;
    },
    unequip: async () => {
      bot.heldItem = null;
    },
    recipesFor: (id: number) => [{ result: { id }, requiresTable: id !== 504 && id !== 505 }],
    craft: async (recipe: { result: { id: number } }) => {
      if (recipe.result.id === 501) {
        const ing = inv.find((i) => i.name === "iron_ingot");
        const ch = inv.find((i) => i.name === "chest");
        if (ing) ing.count -= 5;
        if (ch) ch.count -= 1;
        inv.push({ name: "hopper", count: 1, type: 501 });
      } else if (recipe.result.id === 505) {
        const g = inv.find((i) => i.name === "gold_ingot");
        if (g) g.count -= 1;
        inv.push({ name: "gold_nugget", count: 9, type: 505 });
      }
    },
    placeBlock: async (refBlock: Block, faceVec: Vec3) => {
      if (!bot.heldItem || bot.heldItem.count <= 0) throw new Error("nothing held");
      const target = refBlock.position.plus(faceVec);
      stateIdFor(bot.heldItem.name);
      world.set(keyOf(target), { name: bot.heldItem.name, props: {} });
      bot.heldItem.count -= 1;
    },
    dig: async (b: Block) => {
      world.set(keyOf(b.position), { name: "air", props: {} });
    },
    activateBlock: async (b: Block) => {
      // Simulate water_bucket hydrating concrete_powder into solid hydraulic concrete!
      if (bot.heldItem?.name === "water_bucket" && b.name.endsWith("_concrete_powder")) {
        const solid = b.name.replace("_powder", "");
        stateIdFor(solid);
        world.set(keyOf(b.position), { name: solid, props: {} });
        return;
      }
      // Simulate shelving a book in chiseled_bookshelf
      if (b.name === "chiseled_bookshelf") {
        const cell = world.get(keyOf(b.position))!;
        if (bot.heldItem && (bot.heldItem.name === "writable_book" || bot.heldItem.name === "written_book" || bot.heldItem.name === "book")) {
          cell.props.slot_0_occupied = true;
        } else if (cell.props.slot_0_occupied) {
          cell.props.slot_0_occupied = false;
        }
      }
    },
    editBook: async (_slot: number, pages: string[]) => {
      const wb = inv.find((i) => i.name === "writable_book");
      if (wb) {
        (wb as unknown as { components: Record<string, unknown> }).components = {
          writable_book_content: { pages },
        };
      }
    },
    openContainer: async () => ({
      slots: [],
      containerItems: () => containerItems.filter((i) => i.count > 0),
      deposit: async (itemType: number, _meta: number | null, count: number) => {
        const src = inv.find((i) => i.type === itemType && i.count >= count);
        if (!src) throw new Error("missing item to deposit");
        src.count -= count;
        const dst = containerItems.find((i) => i.type === itemType);
        if (dst) dst.count += count;
        else containerItems.push({ name: src.name, type: itemType, count });
      },
      withdraw: async (itemType: number, _meta: number | null, count: number) => {
        const src = containerItems.find((i) => i.type === itemType && i.count >= count);
        if (!src) throw new Error("missing item in container");
        src.count -= count;
        const dst = inv.find((i) => i.type === itemType);
        if (dst) dst.count += count;
        else inv.push({ name: src.name, type: itemType, count });
      },
    }),
    closeWindow: () => {},
    updateSign: () => {},
    chat: (msg: string) => spoken.push(msg),
    on: () => {},
    off: () => {},
    removeListener: () => {},
  };

  const ctx: MinecraftCtx = {
    bot: bot as unknown as MinecraftCtx["bot"],
    base: { camp: new Vec3(0, 64, 0), chest: new Vec3(1, 64, 0), bed: null },
    wants: () => [],
    locomotion: {
      goTo: async (dest: Vec3) => {
        position.set(dest.x, dest.y, dest.z);
        return { status: "done" };
      },
    } as unknown as MinecraftCtx["locomotion"],
    gut: {} as MinecraftCtx["gut"],
    pain: {} as MinecraftCtx["pain"],
    lastHurt: () => null,
    chests: {} as MinecraftCtx["chests"],
    recipes: createRecipeBook(),
    transforms: createThermalBook(),
    log: (m) => logs.push(m),
  };

  return { ctx, world, inv, containerItems, spoken, logs, keyOf };
}

describe("Stage 5: Iron Age & Classical Antiquity", () => {
  it("Pillar 1 (forge_steel): plans hopper-fed blast smelting, crafts iron hardware, and water-quenches gear once", async () => {
    const env = makeFakeVoxelCtx({
      items: [
        { name: "iron_ingot", count: 5, type: 10 },
        { name: "chest", count: 1, type: 11 },
        { name: "iron_pickaxe", count: 1, type: 503 },
        { name: "iron_axe", count: 1, type: 12 },
        { name: "iron_shovel", count: 1, type: 13 },
        { name: "iron_hoe", count: 1, type: 502 },
        { name: "iron_sword", count: 1, type: 14 },
        { name: "shield", count: 1, type: 15 },
        { name: "bucket", count: 1, type: 16 },
        { name: "iron_chestplate", count: 1, type: 17 },
        { name: "iron_leggings", count: 1, type: 18 },
        { name: "iron_helmet", count: 1, type: 19 },
        { name: "iron_boots", count: 1, type: 20 },
        { name: "cauldron", count: 1, type: 21 },
      ],
      blocks: {
        "2,64,0": { name: "crafting_table" },
        "3,64,0": { name: "water_cauldron" },
        "4,64,0": { name: "blast_furnace" },
        "4,65,0": { name: "hopper" },
      },
    });

    // Next missing auto-stock hardware in catalog is `hopper` (5 iron_ingot + 1 chest)
    const plan = planForgeSteel(env.ctx);
    expect(plan).toMatchObject({ kind: "craft_hardware", item: "hopper", category: "hardware" });

    const res = await forgeSteel.run(env.ctx, undefined, new AbortController().signal);
    expect(res.status).toBe("done");
    expect(env.inv.some((i) => i.name === "hopper" && i.count === 1)).toBe(true);

    // Next run quenches unquenched iron gear in the adjacent water_cauldron
    const quenchPlan = planForgeSteel(env.ctx);
    expect(quenchPlan).toMatchObject({ kind: "quench_gear" });

    // And when carrying raw_iron + coal_block, detects the hopper-fed blast_furnace cell!
    env.inv.push({ name: "raw_iron", count: 6, type: 30 }, { name: "coal_block", count: 1, type: 31 });
    const blastPlan = planForgeSteel(env.ctx, "item:iron_ingot");
    expect(blastPlan).toMatchObject({ kind: "blast_iron", hasHopperFeed: true, input: "raw_iron", fuel: "coal_block" });
  });

  it("Pillar 2 (engineer_monument): plans 3D arched aqueducts, Pantheon domes, Pharos lighthouses, BOMs, and hydrates Roman concrete", async () => {
    const aqueduct = planArchedAqueduct("aq-1", new Vec3(0, 64, 0), new Vec3(12, 64, 0), 6, 4);
    const aqBom = computeClassicalBillOfMaterials(aqueduct);
    expect(aqBom.concrete).toBe(3); // 3 piers at u=0, 6, 12
    expect(aqBom.arch_voussoir).toBeGreaterThan(0);
    expect(aqBom.water_source).toBe(1);

    const dome = planClassicalDome("dome-1", new Vec3(20, 64, 20), 4);
    // Open zenith oculus at (20, 68, 20) and 4 cardinal portals at dy=0
    expect(dome.tiles.some((t) => t.pos.x === 20 && t.pos.y === 68 && t.pos.z === 20)).toBe(false);
    expect(dome.tiles.some((t) => t.pos.x === 20 && t.pos.y === 64 && t.pos.z === 24)).toBe(false);

    const pharos = planPharosLighthouse("pharos-1", new Vec3(-10, 64, -10), 6);
    const phBom = computeClassicalBillOfMaterials(pharos);
    expect(phBom.concrete).toBe(9);
    expect(phBom.beacon_lamp).toBe(1);
    expect(phBom.daylight_sensor).toBe(1);

    const foundry = planClassicalMechanism("foundry-1", new Vec3(4, 64, -4), "auto_foundry");
    expect(foundry.tiles.map((t) => t.role)).toEqual(["storage_box", "hopper_mech", "blast_core", "hopper_mech"]);

    // Live hydraulic concrete hydration (`white_concrete_powder` + `water_bucket` -> `white_concrete`)
    const env = makeFakeVoxelCtx({
      items: [{ name: "water_bucket", count: 1, type: 60 }],
      blocks: { "2,64,2": { name: "white_concrete_powder" } },
    });
    expect(engineerMonument.canRun(env.ctx)).toBe(true);
    const hydrated = await engineerMonument.run(env.ctx, undefined, new AbortController().signal);
    expect(hydrated.status).toBe("done");
    expect(env.world.get("2,64,2")?.name).toBe("white_concrete");

    // Diff verifies satisfied tiles advance cleanly
    const diffEnv = makeFakeVoxelCtx({
      items: [{ name: "barrel", count: 1, type: 61 }],
      blocks: {},
    });
    const before = diffClassicalWork(diffEnv.ctx.bot, foundry);
    expect(before.satisfiedCount).toBe(0);
    const built = await engineerMonument.run(diffEnv.ctx, "auto_foundry", new AbortController().signal);
    expect(built.status).toBe("done");
    expect(diffClassicalWork(diffEnv.ctx.bot, foundry).satisfiedCount).toBe(1);
  });

  it("Pillar 3 & 5A (consult_academy): serializes phonetic treatises onto books in chiseled_bookshelf and transfers recipes/smelting to strangers", async () => {
    const library = createAcademyLibraryStore();
    const geomTreatise = deduceGeometricTreatise("Alpha", planClassicalDome("pantheon", new Vec3(0, 64, 0), 4));
    const pages = serializeTreatisePages([geomTreatise]);
    expect(parseTreatisePages(pages)).toHaveLength(1);
    expect(parseTreatisePages(pages)[0]).toMatchObject({ kind: "geometry", workKind: "dome" });

    // Alpha discovers iron_pickaxe & raw_iron smelting, writes codex, and shelves in chiseled_bookshelf
    const alpha = makeFakeVoxelCtx({
      items: [{ name: "writable_book", count: 1, type: 70 }],
      blocks: { "2,64,0": { name: "chiseled_bookshelf", props: {} } },
    });
    alpha.ctx.recipes!.record({
      output: "iron_pickaxe",
      makes: 1,
      size: 3,
      grid: ["iron_ingot", "iron_ingot", "iron_ingot", null, "stick", null, null, "stick", null],
      template: "hafted_t3",
      learnedBy: "tinker",
      discoveredAt: 1000,
    });
    alpha.ctx.transforms!.recordFuel("coal");
    alpha.ctx.transforms!.record({
      input: "raw_iron",
      output: "iron_ingot",
      station: "furnace",
      learnedBy: "experiment",
      discoveredAt: 1000,
    });
    attachAcademyLibrary(alpha.ctx, library, "Alpha");

    expect(consultAcademy.canRun(alpha.ctx)).toBe(true);
    const pubRes = await consultAcademy.run(alpha.ctx, undefined, new AbortController().signal);
    expect(pubRes.status).toBe("done");
    expect(library.treatises()).toHaveLength(2);
    expect(alpha.world.get("2,64,0")?.props.slot_0_occupied).toBe(true);

    // Beta (a newly arrived stranger knowing 0 recipes & 0 transforms) studies the shelf and learns both!
    const beta = makeFakeVoxelCtx({
      items: [],
      blocks: { "2,64,0": { name: "chiseled_bookshelf", props: { slot_0_occupied: true } } },
    });
    attachAcademyLibrary(beta.ctx, library, "Beta");
    expect(beta.ctx.recipes!.count()).toBe(0);
    expect(beta.ctx.transforms!.count()).toBe(0);
    expect(consultAcademy.canRun(beta.ctx)).toBe(true);

    const studyRes = await consultAcademy.run(beta.ctx, undefined, new AbortController().signal);
    expect(studyRes.status).toBe("done");
    expect(beta.ctx.recipes!.has("iron_pickaxe")).toBe(true);
    expect(beta.ctx.transforms!.hasInput("raw_iron", "furnace")).toBe(true);
    // Once ingested, Beta does not re-loop on consult_academy
    expect(consultAcademy.canRun(beta.ctx)).toBe(false);
  });

  it("Pillar 4 (trade_agora): values tri-metallic coins, settles impersonal barrel stall purchases, and enforces contract deadlines", async () => {
    expect(carriedCoinWealthChalkoi({ iron_nugget: 3, gold_nugget: 2, gold_ingot: 1 })).toBe(3 + 8 + 36);
    expect(formatCoinAmount(47)).toBe("1 stater, 2 obols, 3 chalkoi (47ch)");

    // Scarcity curve prices scarce goods higher than abundant stall goods
    expect(quoteAgoraPriceChalkoi("bread", 0)).toBeGreaterThan(quoteAgoraPriceChalkoi("bread", 20));

    // Exact coin selection + ingot subdivision detection
    const exact = selectCoinPayment({ gold_nugget: 2, iron_nugget: 3 }, 7);
    expect(exact).toMatchObject({ totalChalkoi: 7, overpaymentChalkoi: 0, needsSubdivideIngot: null });
    const needsMint = selectCoinPayment({ gold_ingot: 1 }, 8);
    expect(needsMint?.needsSubdivideIngot).toBe("gold_ingot");

    // Alpha stocks surplus bread into an Agora barrel stall; stranger Beta buys 1 bread using bearer coins!
    const agora = createAgoraMarketStore();
    const sharedBarrelStock: FakeItem[] = [];

    const alpha = makeFakeVoxelCtx({
      items: [{ name: "bread", count: 10, type: 80 }],
      blocks: { "2,64,0": { name: "barrel" } },
      containerStock: sharedBarrelStock,
    });
    attachAgoraMarket(alpha.ctx, agora, "Alpha");
    const stocked = await tradeAgora.run(alpha.ctx, undefined, new AbortController().signal);
    expect(stocked.status).toBe("done");
    expect(agora.listings()).toHaveLength(1);
    const price = agora.listings()[0]!.unitPriceChalkoi;

    const beta = makeFakeVoxelCtx({
      food: 10, // hungry buyer
      items: [
        { name: "gold_nugget", count: 2, type: 81 },
        { name: "iron_nugget", count: 4, type: 82 },
      ],
      blocks: { "2,64,0": { name: "barrel" } },
      containerStock: betaStockRef(),
    });
    function betaStockRef() {
      return alpha.containerItems;
    }
    attachAgoraMarket(beta.ctx, agora, "Beta");
    expect(tradeAgora.canRun(beta.ctx)).toBe(true);
    const bought = await tradeAgora.run(beta.ctx, undefined, new AbortController().signal);
    expect(bought.status).toBe("done");
    expect(beta.inv.some((i) => i.name === "bread" && i.count === 1)).toBe(true);
    expect(agora.escrowBalanceOf("Alpha")).toBeGreaterThanOrEqual(price);

    // Enforceable contract deadline audit forfeits collateral to promisee on default
    agora.postContract({
      id: "contract-iron-1",
      promisor: "Gamma",
      promisee: "Alpha",
      deliverItem: "hopper",
      deliverCount: 2,
      paymentChalkoi: 60,
      collateralChalkoi: 20,
      createdDay: 1,
      deadlineDay: 4,
    });
    const defaults = agora.auditDeadlines(5);
    expect(defaults).toHaveLength(1);
    expect(defaults[0]!.forfeitedCollateralChalkoi).toBe(20);
  });

  it("Pillar 5B (convene_assembly): ratifies statutes at the forum bell, unites strangers via treaty banners, and settles restitutive coin fines", async () => {
    const polis = createCivicPolisStore();
    const agora = createAgoraMarketStore();
    const academy = createAcademyLibraryStore();

    // Readiness gate stays quiet for bare-handed Paleolithic state
    expect(
      isIronAgeReady(
        {
          botName: "Alpha",
          stateData: () => ({ self: { inventory: { oak_log: 2 }, accessible: { oak_log: 2 } }, nearby: { blocks: [] } }) as never,
        } as never,
        { academy, agora, polis },
      ),
    ).toBe(false);

    const alpha = makeFakeVoxelCtx({
      items: [{ name: "blue_banner", count: 1, type: 90 }],
      blocks: { "2,64,0": { name: "bell" }, "3,64,0": { name: "chest" } },
    });
    attachCivicPolis(alpha.ctx, polis, "Alpha");

    // 1. Alpha rings the forum bell, ratifying all 4 foundational statutes and registering blue_banner!
    expect(conveneAssembly.canRun(alpha.ctx)).toBe(true);
    const ratRes = await conveneAssembly.run(alpha.ctx, undefined, new AbortController().signal);
    expect(ratRes.status).toBe("done");
    expect(polis.statutes()).toHaveLength(FOUNDATIONAL_STATUTES.length);
    expect(polis.isFederatedCitizen("Alpha")).toBe(true);
    expect(alpha.spoken[0]).toContain("lex pax");

    // 2. Stranger Delta (never met at hearth, not in citizens list) carries `blue_banner` -> recognized as federated citizen!
    expect(polis.isFederatedCitizen("Delta", [])).toBe(false);
    expect(polis.isFederatedCitizen("Delta", ["blue_banner"])).toBe(true);

    // Stranger coin exchange activates between hungry Delta (bearing blue_banner + coins) and citizen Alpha!
    const delta = makeFakeVoxelCtx({
      food: 10,
      items: [
        { name: "blue_banner", count: 1, type: 90 },
        { name: "gold_nugget", count: 2, type: 91 },
      ],
      peers: [{ username: "Alpha", pos: new Vec3(3, 64, 0) }],
    });
    const offer = selectStage5CoinExchange(delta.ctx, "Delta", polis, null);
    expect(offer).toMatchObject({
      partnerName: "Alpha",
      giveItem: "gold_nugget",
      wantItem: "bread",
      trustedCredit: true,
    });

    // 3. Filing a LEX_AGORA dispute lowers standing and elevates coin marginal utility until paid into aerarium
    const dispute = polis.fileDispute({
      kind: "contract_default",
      statute: "LEX_AGORA",
      respondent: "Alpha",
      claimant: "Beta",
      detail: "late delivery",
    });
    expect(polis.hasCleanLegalStanding("Alpha")).toBe(false);
    expect(stage5MarginalItemValue("gold_nugget", 0.2, {}, agora, polis, "Alpha")).toBeGreaterThanOrEqual(0.88);

    alpha.inv.push({ name: "gold_nugget", count: 4, type: 91 }); // 16 chalkoi >= 12ch fine
    const fineRes = await conveneAssembly.run(alpha.ctx, undefined, new AbortController().signal);
    expect(fineRes.status).toBe("done");
    expect(polis.hasCleanLegalStanding("Alpha")).toBe(true);
    expect(polis.treasuryChalkoi()).toBeGreaterThanOrEqual(dispute.fineChalkoi);
  });
});
