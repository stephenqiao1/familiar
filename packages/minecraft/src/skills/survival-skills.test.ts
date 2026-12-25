import { EventEmitter } from "node:events";
import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";
import { describe, expect, it, vi } from "vitest";
import type { EncodableBot } from "../encode/encodable-bot.js";
import { createChestMemory } from "../chest-memory.js";
import {
  isBedBlock,
  isMineableStone,
  isTreeLog,
  isUsefulBlock,
  isWorkstation,
  scanUsefulBlocks,
} from "../encode/scan-useful-blocks.js";
import { INNATE_BAD_FOODS } from "../foods.js";
import { createGut } from "../gut.js";
import type { Block } from "../mc-types.js";
import { createPain } from "../pain.js";
import { INNATE_HURTS } from "../safety.js";
import type { MinecraftCtx } from "../skill-context.js";
import { bestCarriedToolTier, bestToolForBlock, canHarvestBlock } from "../tools.js";
import { attack } from "./attack.js";
import { placeFixture } from "./camp.js";
import { collectDrops } from "./collect-drops.js";
import { craftItem } from "./craft-item.js";
import { equipGear } from "./equip-gear.js";
import { createRecipeBook } from "../recipe-book.js";
import { setReserve } from "../reserve.js";
import { acquisition, harvest } from "./harvest.js";
import { smelt } from "./smelt.js";

const ALL_ITEMS = [
  "air",
  "dirt",
  "grass_block",
  "farmland",
  "stone",
  "cobblestone",
  "gravel",
  "coal_ore",
  "iron_ore",
  "diamond_ore",
  "oak_log",
  "stripped_oak_log",
  "oak_leaves",
  "oak_planks",
  "stick",
  "crafting_table",
  "furnace",
  "smoker",
  "blast_furnace",
  "chest",
  "campfire",
  "soul_campfire",
  "torch",
  "lantern",
  "white_wool",
  "white_bed",
  "red_bed",
  "coal",
  "charcoal",
  "raw_iron",
  "iron_ingot",
  "beef",
  "cooked_beef",
  "wheat",
  "wheat_seeds",
  "bread",
  "sweet_berry_bush",
  "sweet_berries",
  "wooden_pickaxe",
  "stone_pickaxe",
  "golden_pickaxe",
  "iron_pickaxe",
  "diamond_pickaxe",
  "netherite_pickaxe",
  "wooden_axe",
  "stone_axe",
  "stone_sword",
  "iron_sword",
  "shield",
  "leather_chestplate",
  "iron_chestplate",
  "diamond_chestplate",
  "iron_helmet",
  "iron_leggings",
  "iron_boots",
  "bedrock",
] as const;

const EMPTY_BOX = new Set(["air", "cave_air", "wheat", "sweet_berry_bush", "torch", "short_grass", "tall_grass"]);

interface TestItem {
  name: string;
  type: number;
  count: number;
}

const mkItem = (name: string, count = 1): TestItem => ({
  name,
  type: Math.max(1, ALL_ITEMS.indexOf(name as (typeof ALL_ITEMS)[number])),
  count,
});

const STANDARD_RECIPES: Record<string, { uses: Record<string, number>; makes: number; table?: boolean }> = {
  oak_planks: { uses: { oak_log: 1 }, makes: 4 },
  stick: { uses: { oak_planks: 2 }, makes: 4 },
  crafting_table: { uses: { oak_planks: 4 }, makes: 1 },
  torch: { uses: { coal: 1, stick: 1 }, makes: 4 },
  wooden_pickaxe: { uses: { oak_planks: 3, stick: 2 }, makes: 1, table: true },
  stone_pickaxe: { uses: { cobblestone: 3, stick: 2 }, makes: 1, table: true },
  stone_sword: { uses: { cobblestone: 2, stick: 1 }, makes: 1, table: true },
  stone_axe: { uses: { cobblestone: 3, stick: 2 }, makes: 1, table: true },
  iron_pickaxe: { uses: { iron_ingot: 3, stick: 2 }, makes: 1, table: true },
  iron_sword: { uses: { iron_ingot: 2, stick: 1 }, makes: 1, table: true },
  shield: { uses: { oak_planks: 6, iron_ingot: 1 }, makes: 1, table: true },
  iron_chestplate: { uses: { iron_ingot: 8 }, makes: 1, table: true },
  bread: { uses: { wheat: 3 }, makes: 1, table: true },
  campfire: { uses: { oak_log: 3, stick: 3, coal: 1 }, makes: 1, table: true },
  furnace: { uses: { cobblestone: 8 }, makes: 1, table: true },
  white_bed: { uses: { white_wool: 3, oak_planks: 3 }, makes: 1, table: true },
  chest: { uses: { oak_planks: 8 }, makes: 1, table: true },
};

interface SurvivalFakeOpts {
  blocks?: Record<string, string>;
  props?: Record<string, Record<string, string | number | boolean>>;
  items?: TestItem[];
  slots?: Record<number, TestItem | null>;
  isDay?: boolean;
  skyLight?: number;
  blockLight?: number;
  floorBlock?: string;
  entities?: Record<number, { id: number; name: string; type: string; position: Vec3; height: number; isValid: boolean }>;
  smeltOutput?: string;
}

function createSurvivalEnv(opts: SurvivalFakeOpts = {}) {
  const events = new EventEmitter();
  const blocks = new Map(Object.entries(opts.blocks ?? {}));
  const propsMap = new Map(Object.entries(opts.props ?? {}));
  let items: TestItem[] = [...(opts.items ?? [])];
  const slots: (TestItem | null)[] = Array.from({ length: 46 }, (_, idx) => opts.slots?.[idx] ?? null);
  const entities = { ...(opts.entities ?? {}) };
  const visited: Vec3[] = [];
  const floorName = opts.floorBlock ?? "grass_block";
  const key = (p: Vec3) => `${Math.floor(p.x)},${Math.floor(p.y)},${Math.floor(p.z)}`;
  const nameAt = (p: Vec3) => blocks.get(key(p)) ?? (Math.floor(p.y) <= 62 ? floorName : "air");

  const addItem = (name: string, count: number) => {
    const existing = items.find((i) => i.name === name);
    if (existing) existing.count += count;
    else items.push(mkItem(name, count));
  };

  const removeItem = (name: string, count: number) => {
    const existing = items.find((i) => i.name === name);
    if (!existing || existing.count < count) throw new Error(`missing ${count} ${name}`);
    existing.count -= count;
    if (existing.count === 0) items.splice(items.indexOf(existing), 1);
  };

  const blockNames = [...new Set([...ALL_ITEMS, floorName])];
  const blockAt = (pos: Vec3) => {
    const p = pos.floored();
    const name = nameAt(p);
    return {
      name,
      position: p,
      boundingBox: EMPTY_BOX.has(name) ? ("empty" as const) : ("block" as const),
      light: opts.blockLight ?? 0,
      skyLight: p.y >= 63 ? (opts.skyLight ?? 15) : 0,
      diggable: name !== "bedrock" && name !== "air",
      hardness: name === "bedrock" ? -1 : 1.5,
      getProperties: () => propsMap.get(key(p)) ?? (name === "wheat" || name === "sweet_berry_bush" ? { age: name === "wheat" ? 7 : 3 } : {}),
    };
  };

  const state = {
    entity: {
      id: 1,
      position: new Vec3(0.5, 63, 0.5),
      velocity: new Vec3(0, 0, 0),
      onGround: true,
      yaw: 0,
      pitch: 0,
      height: 1.62,
      isValid: true,
    },
    health: 20,
    food: 20,
    time: { isDay: opts.isDay ?? true, timeOfDay: (opts.isDay ?? true) ? 6_000 : 18_000 },
    game: { dimension: "overworld" },
    isSleeping: false,
    heldItem: null as TestItem | null,
    currentWindow: null as { id: number; type: string } | null,
    targetDigBlock: null as unknown,
    entities,
    players: {},
    registry: {
      itemsByName: Object.fromEntries(blockNames.map((name, id) => [name, { id: Math.max(1, ALL_ITEMS.indexOf(name as (typeof ALL_ITEMS)[number]) >= 0 ? ALL_ITEMS.indexOf(name as (typeof ALL_ITEMS)[number]) : id + 100), name }])),
      blocksByName: Object.fromEntries(blockNames.filter((n) => n !== "air").map((name) => [name, { name }])),
      blocksArray: blockNames.map((name, id) => ({
        name,
        minStateId: id,
        maxStateId: id,
        boundingBox: EMPTY_BOX.has(name) ? "empty" : "block",
      })),
      foodsByName: {
        bread: { foodPoints: 5, saturation: 6 },
        cooked_beef: { foodPoints: 8, saturation: 12.8 },
        sweet_berries: { foodPoints: 2, saturation: 0.4 },
      },
    },
    world: {
      getBlockStateId: (pos: Vec3) => {
        const idx = blockNames.indexOf(nameAt(pos));
        return idx >= 0 ? idx : undefined;
      },
      raycast(from: Vec3, dir: Vec3, range: number, matcher?: (b: { boundingBox: string; transparent?: boolean }) => boolean) {
        for (let d = 0.25; d <= range; d += 0.25) {
          const b = blockAt(from.plus(dir.scaled(d)));
          if (matcher ? matcher(b) : b.boundingBox === "block") return b;
        }
        return null;
      },
    },
    inventory: {
      items: () => items,
      slots,
      emptySlotCount: () => Math.max(0, 36 - items.length),
    },
    blockAt,
    on: (name: string, fn: (...args: unknown[]) => void) => events.on(name, fn),
    off: (name: string, fn: (...args: unknown[]) => void) => events.off(name, fn),
    getControlState: () => false,
    setControlState: () => {},
    clearControlStates: () => {},
    async look(yaw: number, pitch: number) {
      state.entity.yaw = yaw;
      state.entity.pitch = pitch;
    },
    async lookAt(point: Vec3) {
      const d = point.minus(state.entity.position.offset(0, 1.62, 0));
      state.entity.yaw = Math.atan2(-d.x, -d.z);
      state.entity.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
    },
    async equip(stack: TestItem, destination = "hand") {
      if (destination === "hand") {
        state.heldItem = stack;
        return;
      }
      const slotMap: Record<string, number> = { head: 5, torso: 6, legs: 7, feet: 8, "off-hand": 45 };
      const idx = slotMap[destination];
      if (idx !== undefined) {
        removeItem(stack.name, 1);
        const prev = slots[idx];
        if (prev) addItem(prev.name, prev.count);
        slots[idx] = mkItem(stack.name, 1);
      }
    },
    digTime: () => 5,
    canDigBlock: () => true,
    async dig(block: { position: Vec3; name: string }) {
      blocks.set(key(block.position), "air");
    },
    stopDigging: () => {},
    async placeBlock(against: { position: Vec3 }, face: Vec3) {
      if (!state.heldItem) throw new Error("nothing held");
      const placedName = state.heldItem.name === "wheat_seeds" ? "wheat" : state.heldItem.name;
      removeItem(state.heldItem.name, 1);
      const dest = against.position.plus(face);
      blocks.set(key(dest), placedName);
      if (placedName === "wheat") propsMap.set(key(dest), { age: 0 });
      if (!items.some((i) => i.name === state.heldItem?.name)) state.heldItem = null;
    },
    isABed: (b: { name: string }) => b.name.endsWith("_bed"),
    usedBlocks: [] as string[],
    async activateBlock(block: { name: string; position: Vec3 }) {
      state.usedBlocks.push(block.name);
      if (block.name === "sweet_berry_bush") {
        propsMap.set(key(block.position), { age: 1 });
        addItem("sweet_berries", 2);
      } else if (block.name === "campfire" && state.heldItem) {
        removeItem(state.heldItem.name, 1);
      }
    },
    attack(target: { id: number }) {
      delete entities[target.id];
    },
    recipesFor(id: number, _meta: null, _min: number, table: unknown) {
      const name = ALL_ITEMS[id];
      const r = name ? STANDARD_RECIPES[name] : undefined;
      if (!r || (r.table && !table)) return [];
      const ok = Object.entries(r.uses).every(([reqName, cnt]) => (items.find((i) => i.name === reqName)?.count ?? 0) >= cnt);
      return ok ? [{ result: { id, count: r.makes }, requiresTable: Boolean(r.table), uses: r.uses, makes: r.makes, name }] : [];
    },
    async craft(recipe: { name: string; uses: Record<string, number>; makes: number }) {
      for (const [reqName, cnt] of Object.entries(recipe.uses)) removeItem(reqName, cnt);
      addItem(recipe.name, recipe.makes);
    },
    async openFurnace() {
      let inputSlot: TestItem | null = null;
      let fuelSlot: TestItem | null = null;
      let outputSlot: TestItem | null = null;
      const win = {
        id: 11,
        type: "minecraft:furnace",
        fuel: 0,
        progress: 0,
        inputItem: () => inputSlot,
        fuelItem: () => fuelSlot,
        outputItem: () => outputSlot,
        async putInput(type: number, _meta: null, count: number) {
          const name = ALL_ITEMS[type]!;
          removeItem(name, count);
          inputSlot = mkItem(name, count);
          setTimeout(() => {
            inputSlot = null;
            outputSlot = mkItem(opts.smeltOutput ?? "iron_ingot", count);
          }, 30);
        },
        async putFuel(type: number, _meta: null, count: number) {
          const name = ALL_ITEMS[type]!;
          removeItem(name, count);
          fuelSlot = mkItem(name, count);
          win.fuel = 1;
        },
        async takeOutput() {
          const out = outputSlot!;
          outputSlot = null;
          addItem(out.name, out.count);
          return out;
        },
      };
      state.currentWindow = win;
      return win;
    },
    async closeWindow() {
      state.currentWindow = null;
    },
    findBlocks: ({ matching }: { matching: (b: { name: string }) => boolean }) =>
      [...blocks].filter(([, name]) => matching({ name })).map(([k]) => new Vec3(...(k.split(",").map(Number) as [number, number, number]))),
  };

  const bot = state as unknown as Bot & EncodableBot;
  const locomotion = {
    stop: () => {},
    status: () => ({ moving: false, pattern: null, gait: "walk", stuck: false, progress: 0, recoveries: 0, behind: 0 }),
    setHeadOverride: () => {},
    setDrive: () => {},
    pause: () => false,
    goTo: async (dest: Vec3) => {
      visited.push(dest.clone());
      // Move bot close to destination and pick up any item entities at dest.
      const dx = dest.x + 0.5 - state.entity.position.x;
      const dz = dest.z + 0.5 - state.entity.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 2) {
        state.entity.position = new Vec3(dest.x + 0.5 - (dx / dist) * 1.5, 63, dest.z + 0.5 - (dz / dist) * 1.5);
      } else {
        state.entity.position = new Vec3(dest.x + 0.5, 63, dest.z + 0.5);
      }
      for (const e of Object.values(entities)) {
        if (e.name === "item" && e.position.distanceTo(dest) <= 1.2) {
          e.isValid = false;
          delete entities[e.id];
          addItem("beef", 1);
        }
      }
      return { status: "done" as const };
    },
    follow: async () => ({ status: "done" as const }),
    awayFrom: async () => ({ status: "done" as const }),
  } as unknown as MinecraftCtx["locomotion"];

  const ctx: MinecraftCtx = {
    bot,
    base: { chest: null, bed: null },
    wants: () => [],
    locomotion,
    pain: createPain({ innate: INNATE_HURTS }),
    gut: createGut({ innate: INNATE_BAD_FOODS }),
    lastHurt: () => null,
    chests: createChestMemory(),
    log: () => {},
  };

  return {
    bot,
    events,
    ctx,
    state,
    visited,
    carried: () => Object.fromEntries(items.map((i) => [i.name, i.count])),
    blockAtName: (x: number, y: number, z: number) => nameAt(new Vec3(x, y, z)),
    setItems: (next: TestItem[]) => {
      items = next;
    },
  };
}

describe("scanUsefulBlocks & block predicates", () => {
  it("classifies logs, mineable stone, workstations, and beds accurately", () => {
    expect(isTreeLog("oak_log")).toBe(true);
    expect(isTreeLog("crimson_stem")).toBe(true);
    expect(isTreeLog("stripped_oak_log")).toBe(false);
    expect(isMineableStone("stone")).toBe(true);
    expect(isMineableStone("cobblestone")).toBe(true);
    expect(isMineableStone("gravel")).toBe(true);
    expect(isWorkstation("crafting_table")).toBe(true);
    expect(isWorkstation("furnace")).toBe(true);
    expect(isBedBlock("white_bed")).toBe(true);
    expect(isUsefulBlock("crafting_table")).toBe(true);
    expect(isUsefulBlock("oak_log")).toBe(true);
  });

  it("caps logs at 3 (skipping leaf-wrapped crowns) and stone at 2, never crowding out chests, campfires, tables, or ores", () => {
    const blocks: Record<string, string> = {
      // 5 accessible oak_logs nearby
      "2,63,0": "oak_log",
      "2,64,0": "oak_log",
      "-2,63,0": "oak_log",
      "0,63,2": "oak_log",
      "0,63,-2": "oak_log",
      // Leaf-wrapped crown log at (1,66,0) surrounded horizontally by leaves — must NOT be chosen even though closer horizontally!
      "1,66,0": "oak_log",
      "2,66,0": "oak_leaves",
      "0,66,0": "oak_leaves",
      "1,66,1": "oak_leaves",
      "1,66,-1": "oak_leaves",
      // 5 exposed stones nearby
      "3,63,0": "stone",
      "-3,63,0": "stone",
      "0,63,3": "cobblestone",
      "0,63,-3": "gravel",
      "3,63,1": "stone",
      // Buried iron_ore surrounded on all 6 faces by stone -> excluded
      "4,60,0": "iron_ore",
      "4,61,0": "stone",
      "4,59,0": "stone",
      "5,60,0": "stone",
      "3,60,0": "stone",
      "4,60,1": "stone",
      "4,60,-1": "stone",
      // Distant high-priority camp & ore blocks -> must NEVER be crowded out!
      "8,63,0": "chest",
      "9,63,0": "campfire",
      "10,63,0": "crafting_table",
      "11,63,0": "furnace",
      "12,63,0": "iron_ore",
      // Two-block bed (foot + head) -> deduplicated to 1 bed entry
      "6,63,0": "white_bed",
      "7,63,0": "white_bed",
    };
    const props: Record<string, Record<string, string | boolean>> = {
      "6,63,0": { part: "foot" },
      "7,63,0": { part: "head" },
      "9,63,0": { lit: true },
    };

    const bareHandEnv = createSurvivalEnv({ blocks, props, floorBlock: "dirt" });
    // Bare-handed: stone/cobblestone cannot be harvested without a pickaxe -> only gravel is scanned
    expect(scanUsefulBlocks(bareHandEnv.bot, 15).filter((b) => isMineableStone(b.type)).map((b) => b.type)).toEqual(["gravel"]);

    const env = createSurvivalEnv({ blocks, props, floorBlock: "dirt", items: [mkItem("wooden_pickaxe")] });
    const scanned = scanUsefulBlocks(env.bot, 15);

    const byType = (pred: (t: string) => boolean) => scanned.filter((b) => pred(b.type));
    expect(byType(isTreeLog)).toHaveLength(3);
    expect(scanned.find((b) => b.id === "pos:1,66,0")).toBeUndefined();
    expect(byType(isMineableStone)).toHaveLength(2);
    expect(scanned.find((b) => b.id === "pos:4,60,0")).toBeUndefined();
    expect(byType(isBedBlock)).toHaveLength(1);
    expect(scanned.map((b) => b.type)).toEqual(
      expect.arrayContaining(["chest", "campfire", "crafting_table", "furnace", "iron_ore"]),
    );
  });
});

describe("tools: canHarvestBlock, bestToolForBlock & bestCarriedToolTier", () => {
  it("gates stone and iron_ore on pickaxe tiers while allowing oak_log bare-handed and protecting campfires", () => {
    const env = createSurvivalEnv({
      blocks: {
        "1,63,0": "oak_log",
        "2,63,0": "stone",
        "3,63,0": "iron_ore",
        "4,63,0": "campfire",
        "5,63,0": "bedrock",
      },
    });
    const logBlock = env.bot.blockAt(new Vec3(1, 63, 0))!;
    const stoneBlock = env.bot.blockAt(new Vec3(2, 63, 0))!;
    const ironBlock = env.bot.blockAt(new Vec3(3, 63, 0))!;
    const campfireBlock = env.bot.blockAt(new Vec3(4, 63, 0))!;
    const bedrockBlock = env.bot.blockAt(new Vec3(5, 63, 0))!;

    // Bare hands
    expect(bestCarriedToolTier(env.bot.inventory.items(), "pickaxe")).toBe(-1);
    expect(canHarvestBlock(env.bot, logBlock)).toBe(true);
    expect(canHarvestBlock(env.bot, stoneBlock)).toBe(false);
    expect(canHarvestBlock(env.bot, ironBlock)).toBe(false);
    expect(canHarvestBlock(env.bot, campfireBlock)).toBe(false);
    expect(canHarvestBlock(env.bot, bedrockBlock)).toBe(false);

    // Carrying wooden_pickaxe: allows stone, still refuses iron_ore
    env.setItems([mkItem("wooden_pickaxe")]);
    expect(bestCarriedToolTier(env.bot.inventory.items(), "pickaxe")).toBe(0);
    expect(canHarvestBlock(env.bot, stoneBlock)).toBe(true);
    expect(canHarvestBlock(env.bot, ironBlock)).toBe(false);
    expect(bestToolForBlock(env.bot, stoneBlock)?.name).toBe("wooden_pickaxe");

    // Carrying stone_pickaxe: allows iron_ore
    env.setItems([mkItem("wooden_pickaxe"), mkItem("stone_pickaxe")]);
    expect(bestCarriedToolTier(env.bot.inventory.items(), "pickaxe")).toBe(1);
    expect(canHarvestBlock(env.bot, ironBlock)).toBe(true);
    expect(bestToolForBlock(env.bot, ironBlock)?.name).toBe("stone_pickaxe");

    // Also respects real prismarine-block harvestTools + canHarvest method when present
    const stonePickType = mkItem("stone_pickaxe").type;
    const realIronBlock = {
      ...ironBlock,
      harvestTools: { [String(stonePickType)]: true },
      canHarvest: (itemType: number | null) => Boolean(itemType && itemType === stonePickType),
    } as unknown as Block;
    env.setItems([mkItem("golden_pickaxe")]);
    expect(canHarvestBlock(env.bot, realIronBlock)).toBe(false);
    env.setItems([mkItem("golden_pickaxe"), mkItem("stone_pickaxe")]);
    expect(bestToolForBlock(env.bot, realIronBlock)?.name).toBe("stone_pickaxe");
    expect(canHarvestBlock(env.bot, realIronBlock)).toBe(true);
  });
});

describe("craft_item", () => {
  it("identifies a named batch while the ingredients are in use, and releases it on receipt", () => {
    const { ctx } = createSurvivalEnv({ items: [] });
    let left = 1;
    ctx.shortage = (item, live) => item === "chest" && live ? left : undefined;
    const work = craftItem.work!(ctx, "item:chest")!;
    expect(work).toMatchObject({ effect: "produce", item: "chest" });
    expect(work.valid()).toBe(true);
    left = 0;
    expect(work.valid()).toBe(false);
    expect(craftItem.work!(ctx, undefined)).toBeNull();
    expect(craftItem.work!(ctx, "pos:0,63,2")).toBeNull();
  });

  it("counts both plank batches for a chest while protecting the standing reserve", () => {
    const { ctx } = createSurvivalEnv({ blocks: { "1,63,0": "crafting_table" }, items: [mkItem("oak_log", 9)] });
    setReserve(ctx.bot, { item: "log", count: 8 });
    const book = createRecipeBook();
    ctx.recipes = book;
    book.record({ output: "oak_planks", size: 2, makes: 4, grid: ["oak_log", null, null, null], template: "single", learnedBy: "tinker", discoveredAt: 1 });
    book.record({ output: "chest", size: 3, makes: 1, grid: Array.from({ length: 9 }, (_, i) => i === 4 ? null : "oak_planks"), template: "ring", learnedBy: "tinker", discoveredAt: 2 });
    expect(craftItem.lacks?.(ctx, "item:chest")).toEqual([{ item: "oak_log", count: 2, have: 1 }]);
  });

  it("refuses wooden_pickaxe when carrying only 2 oak_log and no table nearby, then crafts log -> planks -> stick -> table -> wooden_pickaxe from 3 oak_log", async () => {
    const shortEnv = createSurvivalEnv({ items: [mkItem("oak_log", 2)] });
    expect(craftItem.canRun(shortEnv.ctx, undefined)).toBe(false);
    expect(craftItem.canRun(shortEnv.ctx, "item:wooden_pickaxe")).toBe(false);

    const env = createSurvivalEnv({ items: [mkItem("oak_log", 3)] });
    expect(craftItem.canRun(env.ctx, undefined)).toBe(true);
    expect(craftItem.canRun(env.ctx, "auto-pick the best craftable Survival upgrade")).toBe(true);
    expect(craftItem.canRun(env.ctx, "pos:0,63,2")).toBe(false); // rejects world position targets cleanly

    const res = await craftItem.run(env.ctx, undefined, new AbortController().signal);
    expect(res).toMatchObject({ status: "done", changes: { crafted: "wooden_pickaxe" } });
    expect(env.carried()).toMatchObject({ wooden_pickaxe: 1, oak_planks: 3, stick: 2 });
  });

  it("auto-picks stone_pickaxe, then iron_pickaxe, then shield when materials are carried beside an existing table", async () => {
    const env = createSurvivalEnv({
      blocks: { "2,63,0": "crafting_table" },
      items: [
        mkItem("wooden_pickaxe", 1),
        mkItem("cobblestone", 3),
        mkItem("iron_ingot", 4),
        mkItem("oak_log", 3),
      ],
    });

    expect(await craftItem.run(env.ctx, undefined, new AbortController().signal)).toMatchObject({ status: "done", changes: { crafted: "stone_pickaxe" },
    });
    expect(await craftItem.run(env.ctx, undefined, new AbortController().signal)).toMatchObject({ status: "done", changes: { crafted: "iron_pickaxe" },
    });
    expect(await craftItem.run(env.ctx, undefined, new AbortController().signal)).toMatchObject({ status: "done", changes: { crafted: "shield" },
    });
    expect(env.carried()).toMatchObject({ stone_pickaxe: 1, iron_pickaxe: 1, shield: 1 });
  });
});

describe("place_fixture", () => {
  it("places campfire, bed, and chest and adopts them into ctx.base, and places torches only when dark", async () => {
    const env = createSurvivalEnv({
      items: [mkItem("campfire", 1), mkItem("white_bed", 1), mkItem("chest", 2), mkItem("torch", 2)],
      isDay: true,
    });

    // 1. Auto-places campfire -> adopts ctx.base.camp
    expect(placeFixture.canRun(env.ctx, undefined)).toBe(true);
    const r1 = await placeFixture.run(env.ctx, undefined, new AbortController().signal);
    expect(r1.status).toBe("done");
    expect(r1.changes).toEqual({ placed: "campfire" });
    expect(env.ctx.base.camp).toBeInstanceOf(Vec3);

    // 2. Auto-places white_bed -> adopts ctx.base.bed
    const r2 = await placeFixture.run(env.ctx, undefined, new AbortController().signal);
    expect(r2.changes).toEqual({ placed: "white_bed" });
    expect(env.ctx.base.bed).toBeInstanceOf(Vec3);

    // 3. Auto-places chest -> adopts ctx.base.chest
    const r3 = await placeFixture.run(env.ctx, undefined, new AbortController().signal);
    expect(r3.changes).toEqual({ placed: "chest" });
    expect(env.ctx.base.chest).toBeInstanceOf(Vec3);

    // 4. Daytime on surface: torch is NOT auto-placed, though explicit "item:torch" works
    expect(placeFixture.canRun(env.ctx, undefined)).toBe(false);
    expect(placeFixture.canRun(env.ctx, "item:torch")).toBe(true);

    // Nighttime beside the lit campfire (light 13 >= 9): does NOT waste a torch!
    env.state.time.isDay = false;
    expect(placeFixture.canRun(env.ctx, undefined)).toBe(false);

    // Nighttime away from the campfire in the dark: torch IS auto-placed!
    env.state.entity.position.set(12.5, 63, 0.5);
    expect(placeFixture.canRun(env.ctx, undefined)).toBe(true);
    const r4 = await placeFixture.run(env.ctx, undefined, new AbortController().signal);
    expect(r4.changes).toEqual({ placed: "torch" });

    // 5. Placing an auxiliary chest 50m away records it in chest memory WITHOUT overwriting the home base chest!
    const homeChest = env.ctx.base.chest!.clone();
    const homeCamp = env.ctx.base.camp!.clone();
    env.state.entity.position.set(55.5, 63, 0.5);
    const r5 = await placeFixture.run(env.ctx, "item:chest", new AbortController().signal);
    expect(r5.status).toBe("done");
    expect(env.ctx.base.chest).toEqual(homeChest);
    expect(env.ctx.base.camp).toEqual(homeCamp);
    expect(r5.aimedAt && env.ctx.chests.recall(r5.aimedAt)).toBeDefined();
  });
});

describe("equip_gear", () => {
  it("equips strictly better armor upgrades and off-hand shield, then stops when fully geared", async () => {
    const env = createSurvivalEnv({
      items: [mkItem("iron_chestplate"), mkItem("diamond_chestplate"), mkItem("shield")],
      slots: { 6: mkItem("leather_chestplate") },
    });

    expect(equipGear.canRun(env.ctx, undefined)).toBe(true);
    expect(equipGear.canRun(env.ctx, "pos:1,63,0")).toBe(false);

    const res = await equipGear.run(env.ctx, undefined, new AbortController().signal);
    expect(res).toEqual({
      status: "done",
      changes: { equipped: ["diamond_chestplate", "shield"] },
    });
    expect(env.state.inventory.slots[6]?.name).toBe("diamond_chestplate");
    expect(env.state.inventory.slots[45]?.name).toBe("shield");
    // Leftover iron_chestplate and swapped-out leather_chestplate are weaker than diamond_chestplate -> canRun is now false
    expect(equipGear.canRun(env.ctx, undefined)).toBe(false);
  });
});

describe("recovering or replacing missing materials", () => {
  const stack = (x: number, name: string, count = 1) => ({
    id: 5, name: "item", type: "other", position: new Vec3(x + 0.5, 63, 0.5), height: 0.25, isValid: true,
    getDroppedItem: () => ({ name, count }),
  });
  const cut = { skill: "harvest", target: "nearest:oak_log" };
  const pick = { skill: "collect_drops", target: "item:oak_log" };

  it("only searches for a missing direct source the bot can actually harvest", () => {
    const { ctx, setItems } = createSurvivalEnv({});
    ctx.whereToLook = () => ({ x: 24, y: 63, z: 0, remembered: false });
    expect(acquisition(ctx, "spruce_log", 1)).toEqual({ skill: "look_for", target: "nearest:spruce_log" });
    expect(acquisition(ctx, "spruce_log", 0)).toBeNull();
    expect(acquisition(ctx, "furnace", 1)).toBeNull();
    expect(acquisition(ctx, "cobblestone", 1)).toBeNull();
    setItems([mkItem("wooden_pickaxe")]);
    expect(acquisition(ctx, "cobblestone", 1)).toEqual({ skill: "look_for", target: "nearest:stone" });
  });

  it("backs off repeated misses on one landing and leaves gifts to their recipients", async () => {
    const drop = stack(2, "oak_log");
    const { ctx } = createSurvivalEnv({ entities: { 5: drop } });
    ctx.locomotion.goTo = async () => ({ status: "failed" });
    ctx.giftsInTransit = new Map([["gift", { peer: ctx.bot.entity, drop: ctx.bot.entities[5]! }]]);
    expect(collectDrops.canRun(ctx, pick.target)).toBe(false);
    ctx.giftsInTransit.clear();
    vi.useFakeTimers();
    try {
      for (let i = 0; i < 2; i++) {
        expect(collectDrops.canRun(ctx, pick.target)).toBe(true);
        const trial = collectDrops.run(ctx, pick.target, new AbortController().signal);
        await vi.advanceTimersByTimeAsync(600);
        expect(await trial).toMatchObject({ status: "failed", aimedAt: "entity:5" });
        vi.advanceTimersByTime(5_000);
      }
      expect(collectDrops.canRun(ctx, pick.target)).toBe(false);
      drop.position.x++;
      expect(collectDrops.canRun(ctx, pick.target)).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("compares travel per useful unit and preserves a close tie", () => {
    const drop = stack(9, "oak_log", 4);
    const { ctx } = createSurvivalEnv({ blocks: { "0,63,-3": "oak_log" }, items: [mkItem("stone_axe")], entities: { 5: drop } });
    expect(acquisition(ctx, "oak_log", 4)).toEqual(pick);
    expect(acquisition(ctx, "oak_log", 1)).toEqual(cut);
    drop.position.x = 4.5;
    expect(acquisition(ctx, "oak_log", 1)).toEqual(pick);
    ctx.shortage = () => 0;
    expect(acquisition(ctx, "oak_log", 1)).toBeNull();
  });

  it("accounts for the carried tool, species and effort of crossing water", () => {
    const drop = stack(9, "oak_log");
    const { ctx } = createSurvivalEnv({ blocks: { "0,63,-3": "oak_log" }, entities: { 5: drop } });
    expect(acquisition(ctx, "oak_log", 1)).toEqual(pick);
    expect(acquisition(ctx, "spruce_log", 1)).toBeNull();
    const wet = createSurvivalEnv({ blocks: { "0,63,-3": "oak_log", "3,62,0": "water", "4,62,0": "water" },
      entities: { 5: drop } });
    expect(acquisition(wet.ctx, "oak_log", 1)).toEqual(cut);
  });

  it("only replaces a mineral when a usable source and the required tool are present", () => {
    const drop = stack(10, "cobblestone");
    const { ctx, setItems } = createSurvivalEnv({ blocks: { "0,63,-2": "stone" }, entities: { 5: drop } });
    expect(acquisition(ctx, "cobblestone", 1)?.skill).toBe("collect_drops");
    setItems([mkItem("wooden_pickaxe")]);
    expect(acquisition(ctx, "cobblestone", 1)).toEqual({ skill: "harvest", target: "nearest:stone" });
    expect(acquisition(ctx, "furnace", 1)).toBeNull();
  });

  it("moves on from an unsafe or failed approach without suppressing the material", async () => {
    const drop = stack(2, "oak_log");
    const { ctx } = createSurvivalEnv({ blocks: { "0,63,-3": "oak_log" }, entities: { 5: drop } });
    ctx.locomotion.goTo = async () => ({ status: "failed" });
    expect(acquisition(ctx, "oak_log", 1)).toEqual(pick);
    await collectDrops.run(ctx, pick.target, new AbortController().signal);
    expect(acquisition(ctx, "oak_log", 1)).toEqual(cut);
    drop.position.x -= 1;
    expect(acquisition(ctx, "oak_log", 1)).toEqual(pick);
  });
});

describe("harvest, smelt, collect_drops & attack loot pickup", () => {
  it("agrees on the remaining overhead block and checks actual reach before selecting it", () => {
    const { ctx } = createSurvivalEnv({ blocks: { "0,66,0": "oak_log" }, items: [mkItem("stone_axe")] });
    ctx.wants = () => [{ item: "oak_log", count: 4 }];
    const pos = "pos:0,66,0";
    const aims = [undefined, "nearest:log", "oak_log", pos];
    for (const target of aims) expect(harvest.work!(ctx, target)?.subject).toBe(pos);
    expect(acquisition(ctx, "oak_log", 1)?.skill).toBe("harvest");
    ctx.bot.canDigBlock = () => false;
    for (const target of aims) expect(harvest.canRun(ctx, target)).toBe(false);
    ctx.bot.canDigBlock = () => true;
    ctx.bot.entity.position.x += 7;
    for (const target of aims) expect(harvest.canRun(ctx, target)).toBe(false);
  });

  it("replenishes a log reserve after the plan changes even when there are plenty of planks", () => {
    const { ctx } = createSurvivalEnv({ blocks: { "0,63,-2": "oak_log" },
      items: [mkItem("stone_axe"), mkItem("oak_log", 7), mkItem("oak_planks", 8)] });
    expect(harvest.canRun(ctx)).toBe(false);
    setReserve(ctx.bot, { item: "log", count: 8 });
    expect(harvest.canRun(ctx)).toBe(true);
    setReserve(ctx.bot, null);
    ctx.wants = () => [{ item: "birch_log", count: 8 }];
    expect(harvest.canRun(ctx)).toBe(false);
    ctx.wants = () => [{ item: "tree_log", count: 8 }];
    expect(harvest.canRun(ctx)).toBe(true);
  });

  it("checks reach after the walker reports arrival and remembers a failed approach", async () => {
    const { ctx } = createSurvivalEnv({ blocks: { "0,63,-7": "oak_log" } });
    ctx.locomotion.goTo = async () => ({ status: "done" });
    expect(await harvest.run(ctx, "nearest:oak_log", new AbortController().signal)).toMatchObject({
      status: "failed", reason: "no safe reach from this approach",
    });
    expect(harvest.canRun(ctx, "pos:0,63,-7")).toBe(false);
    ctx.bot.entity.position.z -= 5;
    expect(harvest.canRun(ctx, "nearest:oak_log")).toBe(true);
  });

  it("stops the approach when a peer replaces the target and releases its listener", async () => {
    const env = createSurvivalEnv({ blocks: { "0,63,-6": "oak_log" } });
    const before = env.events.listenerCount("blockUpdate");
    env.ctx.locomotion.goTo = async (_at, _options, signal) => {
      env.events.emit("blockUpdate", null, { position: new Vec3(0, 63, -5), name: "air" });
      expect(signal.aborted).toBe(false);
      env.events.emit("blockUpdate", null, { position: new Vec3(0, 63, -6), name: "birch_log" });
      expect(signal.aborted).toBe(true);
      return { status: "interrupted" };
    };
    const result = await harvest.run(env.ctx, "pos:0,63,-6", new AbortController().signal);
    expect(result).toMatchObject({ status: "failed", reason: "target changed at pos:0,63,-6" });
    expect(env.events.listenerCount("blockUpdate")).toBe(before);
  });

  it("limits a harvest to the shortfall and picks up from beside a surviving trunk", async () => {
    const drop = { id: 51, name: "item", type: "other", droppedItem: "oak_log", position: new Vec3(0.5, 63, -1.5), height: 0.25, isValid: true };
    const { ctx, setItems } = createSurvivalEnv({ blocks: { "0,63,-2": "oak_log", "0,64,-2": "oak_log" },
      items: [mkItem("stone_axe")], entities: { 51: drop } });
    const walks: unknown[] = [];
    ctx.locomotion.goTo = async (to, options) => {
      walks.push([to, options.walkOnly]);
      setTimeout(() => setItems([mkItem("oak_log")]), 80);
      return { status: "done" };
    };
    const retired: string[] = [];
    ctx.depleted = (name, at) => retired.push(name + "@" + at.y);
    ctx.shortage = () => 1;
    const result = await harvest.run(ctx, "nearest:log", new AbortController().signal);
    expect(result).toMatchObject({ status: "done", changes: { count: 1 } });
    expect(walks).toEqual([[new Vec3(0.5, 63, -0.5), true]]);
    expect(retired).toEqual(["oak_log@63"]);
    expect(ctx.bot.inventory.items().some(i => i.name === "oak_log")).toBe(true);
    ctx.shortage = () => 0;
    expect(harvest.canRun(ctx, "nearest:oak_log")).toBe(false);
  });

  it.each([0, 1, 2])("checks actual receipt of %i logs when pickup is cancelled", async received => {
    const drop = { id: 51, name: "item", type: "other", droppedItem: "oak_log", position: new Vec3(0.5, 63, -1.5), height: 0.25, isValid: true };
    const { ctx, setItems } = createSurvivalEnv({ blocks: { "0,63,-2": "oak_log", "0,64,-2": "oak_log" },
      items: [mkItem("stone_axe"), mkItem("oak_log", 6)], entities: { 51: drop } });
    const controller = new AbortController();
    ctx.shortage = () => 2;
    ctx.locomotion.goTo = async () => {
      setItems([mkItem("oak_log", 6 + received)]);
      controller.abort();
      return { status: "interrupted" };
    };
    const result = await harvest.run(ctx, "nearest:log", controller.signal);
    expect(controller.signal.aborted).toBe(true);
    if (received === 2) expect(result).toMatchObject({ status: "done", changes: { count: 2, collected: 2 } });
    else expect(result.status).toBe("interrupted");
  });

  it("gets beside a cliffside trunk before breaking it and stops when the logs arrive", async () => {
    const { ctx, bot, setItems, blockAtName } = createSurvivalEnv({ blocks: {
      "0,63,-3": "oak_log", "1,62,-3": "air", "1,61,-3": "air", "1,60,-3": "air",
    } });
    const walks: unknown[] = [];
    ctx.shortage = () => 1;
    ctx.locomotion.goTo = async (to, options) => {
      if (typeof to === "function") throw new Error("expected a fixed destination");
      walks.push([to, options.walkOnly, blockAtName(0, 63, -3)]);
      bot.entity.position = to;
      return { status: "done" };
    };
    ctx.depleted = () => setItems([mkItem("oak_log")]);
    const result = await harvest.run(ctx, "nearest:log", new AbortController().signal);
    expect(walks).toEqual([[new Vec3(0.5, 63, -1.5), true, "oak_log"]]);
    expect(result).toMatchObject({ status: "done", changes: { count: 1, collected: 1 } });
  });

  it("distinguishes blocks broken from the logs actually received", async () => {
    const { ctx, visited } = createSurvivalEnv({ blocks: { "0,63,-2": "oak_log", "0,64,-2": "oak_log" } });
    ctx.shortage = () => 2;
    const result = await harvest.run(ctx, "nearest:log", new AbortController().signal);
    expect(result).toMatchObject({ status: "interrupted", changes: { count: 2, collected: 0 } });
    expect(visited).toEqual([]);
  });

  it("rechecks a cancelled request after approaching a block", async () => {
    const { ctx } = createSurvivalEnv({ blocks: { "0,63,-6": "oak_log" }, items: [mkItem("stone_axe")] });
    ctx.shortage = (_, live) => live ? 0 : 1;
    const result = await harvest.run(ctx, "pos:0,63,-6", new AbortController().signal);
    expect(result.status).toBe("interrupted");
    expect(ctx.bot.blockAt(new Vec3(0,63,-6))?.name).toBe("oak_log");
  });

  it("harvest breaks stacked tree logs within reach, replants crops on farmland, and refuses X-ray targets behind stone walls", async () => {
    const env = createSurvivalEnv({
      blocks: {
        "0,63,-2": "oak_log",
        "0,64,-2": "oak_log",
        "0,65,-2": "oak_log",
        // Walled coal_ore at (0, 63, 6) sealed behind a solid 3x3 stone wall at z=4
        "-1,63,4": "stone",
        "0,63,4": "stone",
        "1,63,4": "stone",
        "-1,64,4": "stone",
        "0,64,4": "stone",
        "1,64,4": "stone",
        "0,63,6": "coal_ore",
      },
      items: [mkItem("stone_axe"), mkItem("wooden_pickaxe")],
    });

    // Walled block at pos:0,63,6 has no clearLine -> refused!
    expect(harvest.canRun(env.ctx, "pos:0,63,6")).toBe(false);

    // Accessible tree trunk at pos:0,63,-2 breaks all 3 stacked logs with stone_axe equipped
    expect(harvest.canRun(env.ctx, "oak_log")).toBe(true);
    let digs = 0;
    env.ctx.progress = () => { digs++; };
    const res = await harvest.run(env.ctx, "oak_log", new AbortController().signal);
    expect(digs).toBe(3);
    expect(res).toMatchObject({ status: "done", aimedAt: "pos:0,63,-2", changes: { harvested: "oak_log", count: 3 } });
    expect(env.blockAtName(0, 63, -2)).toBe("air");
    expect(env.blockAtName(0, 64, -2)).toBe("air");
    expect(env.blockAtName(0, 65, -2)).toBe("air");

    // Ripe wheat on farmland is harvested and replanted with carried wheat_seeds
    const farmEnv = createSurvivalEnv({
      blocks: { "0,62,-2": "farmland", "0,63,-2": "wheat" },
      props: { "0,63,-2": { age: 7 } },
      items: [mkItem("wheat_seeds", 2)],
    });
    expect(harvest.canRun(farmEnv.ctx, undefined)).toBe(true);
    const cropRes = await harvest.run(farmEnv.ctx, undefined, new AbortController().signal);
    expect(cropRes.status).toBe("done");
    expect(farmEnv.blockAtName(0, 63, -2)).toBe("wheat");
    expect(farmEnv.carried().wheat_seeds).toBe(1);
  });

  it("smelt smelts raw_iron in a furnace and closes the window, or cooks raw beef on a lit campfire", async () => {
    const furnaceEnv = createSurvivalEnv({
      blocks: { "0,63,-2": "furnace" },
      items: [mkItem("raw_iron", 2), mkItem("coal", 1)],
      smeltOutput: "iron_ingot",
    });
    expect(smelt.canRun(furnaceEnv.ctx, undefined)).toBe(true);
    const r1 = await smelt.run(furnaceEnv.ctx, undefined, new AbortController().signal);
    expect(r1).toMatchObject({ status: "done", changes: { smelted: "iron_ingot" } });
    expect(furnaceEnv.carried().iron_ingot).toBe(2);
    expect(furnaceEnv.state.currentWindow).toBeNull();

    const campEnv = createSurvivalEnv({
      blocks: { "0,63,-2": "campfire" },
      props: { "0,63,-2": { lit: true } },
      items: [mkItem("beef", 3)],
    });
    expect(smelt.canRun(campEnv.ctx, undefined)).toBe(true);
    const r2 = await smelt.run(campEnv.ctx, undefined, new AbortController().signal);
    expect(r2).toMatchObject({ status: "done", changes: { cooking: "beef", count: 2 } });
    expect(campEnv.carried().beef).toBe(1);
  });

  it("collect_drops gathers visible dropped items, and attack walks onto defeated animal's drop spot", async () => {
    const dropEnv = createSurvivalEnv({
      entities: {
        50: { id: 50, name: "item", type: "other", position: new Vec3(2.5, 63, 0.5), height: 0.25, isValid: true },
        51: { id: 51, name: "item", type: "other", position: new Vec3(4.5, 63, 0.5), height: 0.25, isValid: true },
      },
    });
    expect(collectDrops.canRun(dropEnv.ctx, undefined)).toBe(true);
    const cRes = await collectDrops.run(dropEnv.ctx, undefined, new AbortController().signal);
    expect(cRes).toMatchObject({ status: "done", changes: { collected: 2 } });

    const huntEnv = createSurvivalEnv({
      items: [mkItem("stone_sword")],
      entities: {
        77: { id: 77, name: "cow", type: "animal", position: new Vec3(2.5, 63, 0.5), height: 1.4, isValid: true },
      },
    });
    // Auto-target (`target = undefined`) enables hunting passive prey when short on food, and disables once stocked & bedded!
    expect(attack.canRun(huntEnv.ctx, undefined)).toBe(true);
    const aRes = await attack.run(huntEnv.ctx, undefined, new AbortController().signal);
    expect(aRes.status).toBe("done");
    expect(huntEnv.visited.some((p) => p.distanceTo(new Vec3(2.5, 63, 0.5)) < 0.1)).toBe(true);

    const stockedEnv = createSurvivalEnv({
      items: [mkItem("cooked_beef", 8)],
      entities: {
        78: { id: 78, name: "pig", type: "animal", position: new Vec3(2.5, 63, 0.5), height: 0.9, isValid: true },
      },
    });
    stockedEnv.ctx.base.bed = new Vec3(0, 63, 1);
    expect(attack.canRun(stockedEnv.ctx, undefined)).toBe(false);
  });
});
