import { EventEmitter } from "node:events";
import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";
import { describe, expect, it } from "vitest";
import { createChestMemory } from "../chest-memory.js";
import { INNATE_BAD_FOODS } from "../foods.js";
import { createGut } from "../gut.js";
import { createPain } from "../pain.js";
import type { GridProbeOutcome } from "../primitives/tinker-grid.js";
import { canonicalGridKey, createRecipeBook } from "../recipe-book.js";
import { INNATE_HURTS } from "../safety.js";
import type { MinecraftCtx } from "../skill-context.js";
import { generateTinkerHypotheses } from "../tinker-templates.js";
import { craftItem } from "./craft-item.js";
import { tinker } from "./tinker.js";

/** Ground-truth server physics table (simulates what the Minecraft server puts in slot 0 when a 2x2 or 3x3 grid is arranged). */
const SERVER_WORKBENCH_LAWS: { canonical: string; output: string; makes: number; minSize: 2 | 3 }[] = [
  { canonical: canonicalGridKey(2, ["oak_log", null, null, null]), output: "oak_planks", makes: 4, minSize: 2 },
  { canonical: canonicalGridKey(2, ["spruce_log", null, null, null]), output: "spruce_planks", makes: 4, minSize: 2 },
  { canonical: canonicalGridKey(2, ["birch_log", null, null, null]), output: "birch_planks", makes: 4, minSize: 2 },
  { canonical: canonicalGridKey(2, ["oak_planks", null, "oak_planks", null]), output: "stick", makes: 4, minSize: 2 },
  { canonical: canonicalGridKey(2, ["birch_planks", null, "birch_planks", null]), output: "stick", makes: 4, minSize: 2 },
  { canonical: canonicalGridKey(2, ["oak_planks", "oak_planks", "oak_planks", "oak_planks"]), output: "crafting_table", makes: 1, minSize: 2 },
  { canonical: canonicalGridKey(2, ["birch_planks", "birch_planks", "birch_planks", "birch_planks"]), output: "crafting_table", makes: 1, minSize: 2 },
  { canonical: canonicalGridKey(2, ["coal", null, "stick", null]), output: "torch", makes: 4, minSize: 2 },
  { canonical: canonicalGridKey(2, ["charcoal", null, "stick", null]), output: "torch", makes: 4, minSize: 2 },
  { canonical: canonicalGridKey(3, ["oak_planks", "oak_planks", "oak_planks", null, "stick", null, null, "stick", null]), output: "wooden_pickaxe", makes: 1, minSize: 3 },
  { canonical: canonicalGridKey(3, ["birch_planks", "birch_planks", "birch_planks", null, "stick", null, null, "stick", null]), output: "wooden_pickaxe", makes: 1, minSize: 3 },
  { canonical: canonicalGridKey(3, [null, "oak_planks", null, null, "oak_planks", null, null, "stick", null]), output: "wooden_sword", makes: 1, minSize: 3 },
  { canonical: canonicalGridKey(3, [null, "birch_planks", null, null, "birch_planks", null, null, "stick", null]), output: "wooden_sword", makes: 1, minSize: 3 },
  { canonical: canonicalGridKey(3, ["oak_planks", "oak_planks", null, "oak_planks", "stick", null, null, "stick", null]), output: "wooden_axe", makes: 1, minSize: 3 },
  { canonical: canonicalGridKey(3, ["birch_planks", "birch_planks", null, "birch_planks", "stick", null, null, "stick", null]), output: "wooden_axe", makes: 1, minSize: 3 },
  { canonical: canonicalGridKey(3, ["spruce_planks", "spruce_planks", null, "spruce_planks", "spruce_planks", null, "spruce_planks", "spruce_planks", null]), output: "spruce_door", makes: 3, minSize: 3 },
  { canonical: canonicalGridKey(3, ["cobblestone", "cobblestone", "cobblestone", null, "stick", null, null, "stick", null]), output: "stone_pickaxe", makes: 1, minSize: 3 },
  { canonical: canonicalGridKey(3, ["cobbled_deepslate", "cobbled_deepslate", "cobbled_deepslate", null, "stick", null, null, "stick", null]), output: "stone_pickaxe", makes: 1, minSize: 3 },
  { canonical: canonicalGridKey(3, ["iron_ingot", "iron_ingot", "iron_ingot", null, "stick", null, null, "stick", null]), output: "iron_pickaxe", makes: 1, minSize: 3 },
  { canonical: canonicalGridKey(3, ["cobblestone", "cobblestone", "cobblestone", "cobblestone", null, "cobblestone", "cobblestone", "cobblestone", "cobblestone"]), output: "furnace", makes: 1, minSize: 3 },
];

interface FakeItem {
  type: number;
  name: string;
  count: number;
  slot: number;
}

function createZeroKnowledgeEnv(initialItems: Record<string, number>) {
  const events = new EventEmitter();
  const blocks = new Map<string, string>();
  const key = (p: Vec3) => `${p.x},${p.y},${p.z}`;
  const nameAt = (p: Vec3) => blocks.get(key(p.floored())) ?? (p.floored().y <= 62 ? "dirt" : "air");

  const items: FakeItem[] = [];
  let nextType = 1;
  const typeIds = new Map<string, number>();
  const idOf = (name: string) => {
    let id = typeIds.get(name);
    if (!id) {
      id = nextType++;
      typeIds.set(name, id);
    }
    return id;
  };

  const addItem = (name: string, count: number) => {
    const existing = items.find((i) => i.name === name);
    if (existing) existing.count += count;
    else items.push({ type: idOf(name), name, count, slot: 9 + items.length });
  };
  const removeItem = (name: string, count: number) => {
    const existing = items.find((i) => i.name === name);
    if (!existing || existing.count < count) throw new Error(`missing ${count} ${name}`);
    existing.count -= count;
    if (existing.count === 0) items.splice(items.indexOf(existing), 1);
  };
  for (const [n, c] of Object.entries(initialItems)) addItem(n, c);

  const blockAt = (pos: Vec3) => {
    const p = pos.floored();
    const name = nameAt(p);
    return {
      name,
      position: p,
      boundingBox: name === "air" ? ("empty" as const) : ("block" as const),
      light: 0,
      skyLight: 15,
      getProperties: () => ({}),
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
    time: { isDay: true, timeOfDay: 2_000 },
    game: { dimension: "overworld" },
    heldItem: null as FakeItem | null,
    currentWindow: null as unknown,
    entities: {},
    inventory: {
      items: () => items,
      slots: [] as (FakeItem | null)[],
      emptySlotCount: () => 36 - items.length,
    },
    registry: {
      itemsByName: new Proxy({}, { get: (_t, prop: string) => ({ id: idOf(prop), name: prop }) }),
      blocksByName: { crafting_table: { name: "crafting_table" } },
      blocksArray: [],
      foodsByName: {},
    },
    world: { raycast: () => null },
    blockAt,
    findBlocks: ({ matching }: { matching: (b: { name: string }) => boolean }) =>
      [...blocks].filter(([, n]) => matching({ name: n })).map(([k]) => new Vec3(...(k.split(",").map(Number) as [number, number, number]))),
    on: (n: string, fn: (...a: unknown[]) => void) => events.on(n, fn),
    off: (n: string, fn: (...a: unknown[]) => void) => events.off(n, fn),
    getControlState: () => false,
    async lookAt() {},
    async equip(stack: FakeItem) {
      state.heldItem = stack;
    },
    async placeBlock(against: { position: Vec3 }, face: Vec3) {
      if (!state.heldItem) throw new Error("nothing held");
      const name = state.heldItem.name;
      removeItem(name, 1);
      blocks.set(key(against.position.plus(face)), name);
    },
    async openBlock() {
      const win = { id: 2, type: "minecraft:crafting", slots: [] };
      state.currentWindow = win;
      return win;
    },
    async closeWindow() {
      state.currentWindow = null;
    },
    // Deliberately return EMPTY from `bot.recipesFor` & `bot.recipesAll` to prove 0% reliance on Mineflayer's recipe cheat sheet!
    recipesFor: () => [],
    recipesAll: () => [],
    async _simulateGridProbe(size: 2 | 3, grid: readonly (string | null)[], claim: boolean): Promise<GridProbeOutcome> {
      const needed: Record<string, number> = {};
      for (const cell of grid) {
        if (cell) needed[cell] = (needed[cell] ?? 0) + 1;
      }
      for (const [n, c] of Object.entries(needed)) {
        if ((items.find((i) => i.name === n)?.count ?? 0) < c) return { output: null, makes: 0, claimed: false };
      }
      const sig = canonicalGridKey(size, grid);
      const law = SERVER_WORKBENCH_LAWS.find((l) => l.canonical === sig && size >= l.minSize);
      if (!law) return { output: null, makes: 0, claimed: false };
      if (claim) {
        for (const [n, c] of Object.entries(needed)) removeItem(n, c);
        addItem(law.output, law.makes);
      }
      return { output: law.output, makes: law.makes, claimed: claim };
    },
  };

  const bot = state as unknown as Bot;
  const recipes = createRecipeBook();
  const locomotion = {
    stop: () => {},
    status: () => ({ moving: false, pattern: null, gait: "walk", stuck: false, progress: 0, recoveries: 0, behind: 0 }),
    setHeadOverride: () => {},
    async goTo(dest: Vec3) {
      state.entity.position = new Vec3(dest.x + 0.5, 63, dest.z + 0.5);
      return { status: "done" as const };
    },
  } as unknown as MinecraftCtx["locomotion"];

  const ctx: MinecraftCtx = {
    bot,
    base: { chest: null, bed: null },
    wants: () => [],
    locomotion,
    gut: createGut({ innate: INNATE_BAD_FOODS }),
    pain: createPain({ innate: INNATE_HURTS }),
    lastHurt: () => null,
    chests: createChestMemory(),
    recipes,
    log: () => {},
  };

  return {
    ctx,
    recipes,
    addItem,
    carried: () => Object.fromEntries(items.map((i) => [i.name, i.count])),
  };
}

describe("zero-knowledge recipe discovery (RecipeBook + tinker + craft_item amnesia gate)", () => {
  it("canonicalGridKey treats shifted and horizontally mirrored shapes as identical", () => {
    const leftAxe = ["oak_planks", "oak_planks", null, "oak_planks", "stick", null, null, "stick", null];
    const rightAxe = [null, "oak_planks", "oak_planks", null, "stick", "oak_planks", null, "stick", null];
    expect(canonicalGridKey(3, leftAxe)).toBe(canonicalGridKey(3, rightAxe));

    const stickLeft = ["oak_planks", null, "oak_planks", null];
    const stickRight = [null, "oak_planks", null, "oak_planks"];
    expect(canonicalGridKey(2, stickLeft)).toBe(canonicalGridKey(2, stickRight));
  });

  it("starts knowing 0 recipes (craft_item forbidden), discovers planks -> stick -> crafting_table -> wooden_pickaxe via tinker, and transfers by analogy to stone & iron on try #1", async () => {
    const env = createZeroKnowledgeEnv({ oak_log: 5 });
    const sig = new AbortController().signal;

    // 1. Blank notebook: craft_item is strictly forbidden even with 5 oak_log!
    expect(env.recipes.count()).toBe(0);
    expect(craftItem.canRun(env.ctx, undefined)).toBe(false);
    expect(craftItem.canRun(env.ctx, "item:wooden_pickaxe")).toBe(false);
    expect(tinker.canRun(env.ctx, undefined)).toBe(true);

    // 2. First tinker session discovers oak_planks, stick, and crafting_table in 2x2 hands!
    const t1 = await tinker.run(env.ctx, undefined, sig);
    expect(t1.status).toBe("done");
    expect(env.recipes.has("oak_planks")).toBe(true);
    expect(env.recipes.has("stick")).toBe(true);
    expect(env.recipes.has("crafting_table")).toBe(true);

    // 3. Second tinker session places crafting_table and discovers 3x3 wooden tools (wooden_pickaxe, wooden_sword, wooden_axe)!
    const t2 = await tinker.run(env.ctx, undefined, sig);
    expect(t2.status).toBe("done");
    expect(env.recipes.has("wooden_pickaxe")).toBe(true);
    expect(env.carried().wooden_pickaxe).toBe(1);

    // 4. Material-swap analogy: when cobblestone arrives, stone_pickaxe is Hypothesis #1!
    env.addItem("cobblestone", 3);
    env.addItem("stick", 2);
    const stoneHyps = generateTinkerHypotheses(env.carried(), env.recipes, true, 3);
    expect(stoneHyps[0]?.reason).toContain("analogy from wooden_pickaxe");
    await tinker.run(env.ctx, undefined, sig);
    expect(env.recipes.has("stone_pickaxe")).toBe(true);
    expect(env.carried().stone_pickaxe).toBe(1);

    // 5. Material-swap analogy to Iron Age: when iron_ingot arrives, iron_pickaxe is discovered immediately!
    env.addItem("iron_ingot", 3);
    env.addItem("stick", 2);
    const ironHyps = generateTinkerHypotheses(env.carried(), env.recipes, true, 3);
    expect(ironHyps[0]?.reason).toContain("analogy");
    await tinker.run(env.ctx, undefined, sig);
    expect(env.recipes.has("iron_pickaxe")).toBe(true);
    expect(env.carried().iron_pickaxe).toBe(1);

    // 6. Pure RecipeBook replay: craft_item now crafts a second stone_pickaxe straight from raw oak_log + cobblestone
    // even though `bot.recipesFor` returns `[]`!
    env.addItem("cobblestone", 3);
    env.addItem("oak_log", 2);
    expect(craftItem.canRun(env.ctx, "item:stone_pickaxe")).toBe(true);
    const cRes = await craftItem.run(env.ctx, "item:stone_pickaxe", sig);
    expect(cRes).toMatchObject({ status: "done", changes: { crafted: "stone_pickaxe" } });
    expect(env.carried().stone_pickaxe).toBe(2);
  });

  it("generalizes oak/spruce/cobblestone/coal recipes across birch_log, birch_planks, cobbled_deepslate, and charcoal while keeping species-pinned outputs strict", async () => {
    const env = createZeroKnowledgeEnv({ birch_log: 5, cobbled_deepslate: 3, charcoal: 1 });
    const sig = new AbortController().signal;

    // Seed RecipeBook as if discovered earlier in an oak/spruce biome, plus birch_planks
    env.recipes.record({
      output: "oak_planks",
      makes: 4,
      size: 2,
      grid: ["oak_log", null, null, null],
      template: "single",
      learnedBy: "tinker",
      discoveredAt: 1,
    });
    env.recipes.record({
      output: "birch_planks",
      makes: 4,
      size: 2,
      grid: ["birch_log", null, null, null],
      template: "single",
      learnedBy: "tinker",
      discoveredAt: 2,
    });
    env.recipes.record({
      output: "stick",
      makes: 4,
      size: 2,
      grid: ["oak_planks", null, "oak_planks", null],
      template: "vertical_2",
      learnedBy: "tinker",
      discoveredAt: 3,
    });
    env.recipes.record({
      output: "crafting_table",
      makes: 1,
      size: 2,
      grid: ["spruce_planks", "spruce_planks", "spruce_planks", "spruce_planks"],
      template: "square_4",
      learnedBy: "tinker",
      discoveredAt: 4,
    });
    env.recipes.record({
      output: "wooden_pickaxe",
      makes: 1,
      size: 3,
      grid: ["spruce_planks", "spruce_planks", "spruce_planks", null, "stick", null, null, "stick", null],
      template: "hafted_t3",
      learnedBy: "tinker",
      discoveredAt: 5,
    });
    env.recipes.record({
      output: "stone_pickaxe",
      makes: 1,
      size: 3,
      grid: ["cobblestone", "cobblestone", "cobblestone", null, "stick", null, null, "stick", null],
      template: "hafted_t3",
      learnedBy: "tinker",
      discoveredAt: 6,
    });
    env.recipes.record({
      output: "torch",
      makes: 4,
      size: 2,
      grid: ["coal", null, "stick", null],
      template: "fuel_on_rod",
      learnedBy: "tinker",
      discoveredAt: 7,
    });
    env.recipes.record({
      output: "spruce_door",
      makes: 3,
      size: 3,
      grid: ["spruce_planks", "spruce_planks", null, "spruce_planks", "spruce_planks", null, "spruce_planks", "spruce_planks", null],
      template: "hinged_hatch6",
      learnedBy: "tinker",
      discoveredAt: 8,
    });

    // 1. Species-pinned `spruce_door` MUST NOT be craftable from `birch_log` / `birch_planks`!
    expect(craftItem.canRun(env.ctx, "item:spruce_door")).toBe(false);

    // 2. Wood-agnostic `wooden_pickaxe` crafts end-to-end from raw `birch_log` (converting birch_log -> birch_planks -> crafting_table + stick -> wooden_pickaxe)!
    expect(craftItem.canRun(env.ctx, "item:wooden_pickaxe")).toBe(true);
    expect(await craftItem.run(env.ctx, "item:wooden_pickaxe", sig)).toMatchObject({ status: "done", changes: { crafted: "wooden_pickaxe" },
    });

    // 3. Stone-agnostic `stone_pickaxe` crafts from `cobbled_deepslate` + `birch_log`-derived sticks, and `torch` crafts from `charcoal`!
    expect(await craftItem.run(env.ctx, "item:stone_pickaxe", sig)).toMatchObject({ status: "done", changes: { crafted: "stone_pickaxe" },
    });
    expect(await craftItem.run(env.ctx, "item:torch", sig)).toMatchObject({ status: "done", changes: { crafted: "torch" },
    });
    expect(env.carried().torch).toBe(4);

    // 4. `tinker` also prepares sticks from `birch_planks` even when `stick` was originally recorded with `oak_planks`!
    env.addItem("birch_planks", 6);
    expect(tinker.canRun(env.ctx, undefined)).toBe(true);
  });
});
