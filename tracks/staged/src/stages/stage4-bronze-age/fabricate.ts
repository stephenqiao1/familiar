// Stage 4 Pillar 1: High-Heat Pyrotechnology & Industrial Fabrication (`fabricate` skill).
// Declarative station router mapping outputs and repairs onto nearby `blast_furnace`,
// `stonecutter`, `anvil`, and `smithing_table` blocks via Slice 1 doorway primitives.

import type { Skill } from "@familiar/contracts";
import {
  doAnvilCombine,
  doLoadThermalStation,
  doSmith,
  doStonecut,
  isAnvilBlock,
  parseItemNameTarget,
  scanBlocks,
  watched,
  type Block,
  type MinecraftCtx,
} from "@familiar/minecraft";
import type { Bot } from "mineflayer";
import { ledgerStoreOf } from "./ledger.js";

export type IndustrialStationKind = "blast_furnace" | "stonecutter" | "anvil" | "smithing_table";

export interface BlastRecipe {
  station: "blast_furnace";
  input: string;
  output: string;
}

export interface StonecutterRecipe {
  station: "stonecutter";
  input: string;
  output: string;
  /** Default recipe index in Minecraft's stonecutter menu for this input. */
  recipeIndex: number;
}

export type FabricationPlan =
  | { kind: "blast"; block: Block; input: string; output: string; fuel: string; count: number }
  | { kind: "stonecut"; block: Block; input: string; output: string; recipeIndex: number; count: number }
  | { kind: "repair"; block: Block; tool: string; material: string }
  | { kind: "smith"; block: Block; template: string; base: string; addition: string; output: string };

const STATION_SCAN_RADIUS = 20;

export const BLAST_FURNACE_RECIPES: readonly BlastRecipe[] = [
  { station: "blast_furnace", input: "raw_copper", output: "copper_ingot" },
  { station: "blast_furnace", input: "raw_iron", output: "iron_ingot" },
  { station: "blast_furnace", input: "raw_gold", output: "gold_ingot" },
  { station: "blast_furnace", input: "copper_ore", output: "copper_ingot" },
  { station: "blast_furnace", input: "deepslate_copper_ore", output: "copper_ingot" },
  { station: "blast_furnace", input: "iron_ore", output: "iron_ingot" },
  { station: "blast_furnace", input: "deepslate_iron_ore", output: "iron_ingot" },
  { station: "blast_furnace", input: "gold_ore", output: "gold_ingot" },
  { station: "blast_furnace", input: "deepslate_gold_ore", output: "gold_ingot" },
];

export const STONECUTTER_RECIPES: readonly StonecutterRecipe[] = [
  { station: "stonecutter", input: "stone", output: "stone_bricks", recipeIndex: 0 },
  { station: "stonecutter", input: "stone", output: "stone_brick_slab", recipeIndex: 1 },
  { station: "stonecutter", input: "stone", output: "stone_brick_stairs", recipeIndex: 2 },
  { station: "stonecutter", input: "stone", output: "chiseled_stone_bricks", recipeIndex: 3 },
  { station: "stonecutter", input: "stone", output: "stone_slab", recipeIndex: 4 },
  { station: "stonecutter", input: "cobblestone", output: "cobblestone_slab", recipeIndex: 0 },
  { station: "stonecutter", input: "cobblestone", output: "cobblestone_wall", recipeIndex: 1 },
  { station: "stonecutter", input: "cobblestone", output: "cobblestone_stairs", recipeIndex: 2 },
  { station: "stonecutter", input: "copper_block", output: "cut_copper", recipeIndex: 0 },
  { station: "stonecutter", input: "copper_block", output: "cut_copper_slab", recipeIndex: 1 },
  { station: "stonecutter", input: "copper_block", output: "cut_copper_stairs", recipeIndex: 2 },
  { station: "stonecutter", input: "copper_block", output: "chiseled_copper", recipeIndex: 3 },
  { station: "stonecutter", input: "bricks", output: "brick_slab", recipeIndex: 0 },
  { station: "stonecutter", input: "bricks", output: "brick_stairs", recipeIndex: 1 },
  { station: "stonecutter", input: "bricks", output: "brick_wall", recipeIndex: 2 },
  { station: "stonecutter", input: "mud_bricks", output: "mud_brick_slab", recipeIndex: 0 },
  { station: "stonecutter", input: "mud_bricks", output: "mud_brick_stairs", recipeIndex: 1 },
  { station: "stonecutter", input: "mud_bricks", output: "mud_brick_wall", recipeIndex: 2 },
  { station: "stonecutter", input: "cobbled_deepslate", output: "deepslate_bricks", recipeIndex: 0 },
  { station: "stonecutter", input: "cobbled_deepslate", output: "deepslate_tiles", recipeIndex: 1 },
];

const HIGH_HEAT_FUELS = ["coal_block", "coal", "charcoal", "lava_bucket"] as const;
const TRIM_ADDITIONS = ["copper_ingot", "iron_ingot", "gold_ingot", "emerald", "lapis_lazuli", "diamond"] as const;

function repairMaterialFor(gearName: string): string | null {
  if (gearName.startsWith("iron_")) return "iron_ingot";
  if (gearName.startsWith("golden_")) return "gold_ingot";
  if (gearName.startsWith("diamond_")) return "diamond";
  if (gearName.startsWith("netherite_")) return "netherite_ingot";
  if (gearName.startsWith("stone_")) return "cobblestone";
  return null;
}

function isRepairableGear(name: string): boolean {
  return (
    name.endsWith("_pickaxe") ||
    name.endsWith("_axe") ||
    name.endsWith("_sword") ||
    name.endsWith("_shovel") ||
    name.endsWith("_hoe") ||
    name.endsWith("_helmet") ||
    name.endsWith("_chestplate") ||
    name.endsWith("_leggings") ||
    name.endsWith("_boots")
  );
}

function isArmorItem(name: string): boolean {
  return (
    name.endsWith("_helmet") ||
    name.endsWith("_chestplate") ||
    name.endsWith("_leggings") ||
    name.endsWith("_boots")
  );
}

function countCarried(bot: Bot, name: string): number {
  return bot.inventory.items().reduce((s, i) => (i.name === name ? s + i.count : s), 0);
}

function findNearestStation(bot: Bot, match: (name: string) => boolean): Block | null {
  const hits = scanBlocks(bot, match, STATION_SCAN_RADIUS, 4);
  for (const pos of hits) {
    const b = bot.blockAt(pos);
    if (b && match(b.name)) return b;
  }
  return null;
}

function pickFuel(bot: Bot): string | null {
  for (const f of HIGH_HEAT_FUELS) {
    if (countCarried(bot, f) > 0) return f;
  }
  return null;
}

/**
 * Selects a concrete industrial fabrication plan (`blast_furnace`, `stonecutter`, `anvil`, or `smithing_table`)
 * matching `target` (`item:<name>`, `repair:<gear>`, `trim:<armor>`, or auto-pick prioritized by civic ledger tasks/orders).
 */
export function chooseFabricationPlan(ctx: MinecraftCtx, target?: string): FabricationPlan | null {
  const { bot } = ctx;
  const clean = target?.trim() ?? "";
  const lower = clean.toLowerCase();

  // 1. Explicit anvil repair (`repair:<gear>`)
  if (lower.startsWith("repair:")) {
    const gear = lower.slice("repair:".length).trim();
    const anvil = findNearestStation(bot, isAnvilBlock);
    if (!anvil || !gear || countCarried(bot, gear) < 1) return null;
    const mat = repairMaterialFor(gear);
    if (mat && countCarried(bot, mat) >= 1) return { kind: "repair", block: anvil, tool: gear, material: mat };
    if (countCarried(bot, gear) >= 2) return { kind: "repair", block: anvil, tool: gear, material: gear };
    return null;
  }

  // 2. Explicit smithing trim (`trim:<armor>`)
  if (lower.startsWith("trim:")) {
    const armor = lower.slice("trim:".length).trim();
    const table = findNearestStation(bot, (n) => n === "smithing_table");
    const template = bot.inventory.items().find((i) => i.name.endsWith("_armor_trim_smithing_template"))?.name ?? null;
    const addition = TRIM_ADDITIONS.find((a) => countCarried(bot, a) >= 1) ?? null;
    if (table && template && addition && armor && countCarried(bot, armor) >= 1) {
      return { kind: "smith", block: table, template, base: armor, addition, output: armor };
    }
    return null;
  }

  // Helper to plan a specific desired output item across blast_furnace and stonecutter
  const planForOutput = (outputName: string): FabricationPlan | null => {
    const blast = findNearestStation(bot, (n) => n === "blast_furnace");
    if (blast) {
      const fuel = pickFuel(bot);
      if (fuel) {
        const match = BLAST_FURNACE_RECIPES.find((r) => r.output === outputName && countCarried(bot, r.input) > 0);
        if (match) {
          return {
            kind: "blast",
            block: blast,
            input: match.input,
            output: match.output,
            fuel,
            count: Math.min(8, countCarried(bot, match.input)),
          };
        }
      }
    }

    const cutter = findNearestStation(bot, (n) => n === "stonecutter");
    if (cutter) {
      const match = STONECUTTER_RECIPES.find((r) => r.output === outputName && countCarried(bot, r.input) > 0);
      if (match) {
        return {
          kind: "stonecut",
          block: cutter,
          input: match.input,
          output: match.output,
          recipeIndex: match.recipeIndex,
          count: Math.min(16, countCarried(bot, match.input)),
        };
      }
    }
    return null;
  };

  // 3. Explicit item target (`item:<name>` or bare output name)
  if (clean && lower !== "auto") {
    const itemName = parseItemNameTarget(clean);
    if (itemName) return planForOutput(itemName);
    return null;
  }

  // 4. Auto-pick: prioritize materials demanded by open civic ledger TASKs and ORDERs first!
  const store = ledgerStoreOf(ctx);
  const civicWanted: string[] = [
    ...store.openTasks().map((t) => t.material),
    ...store.openOrders().map((o) => o.wantItem),
  ];
  for (const desired of civicWanted) {
    const plan = planForOutput(desired);
    if (plan) return plan;
  }

  // 5. Auto-pick high-heat smelting at nearby blast_furnace (iron -> copper -> gold)
  for (const out of ["iron_ingot", "copper_ingot", "gold_ingot"]) {
    const plan = planForOutput(out);
    if (plan) return plan;
  }

  // 6. Auto-pick masonry/copper cutting at nearby stonecutter
  for (const out of ["stone_bricks", "cut_copper", "brick_slab", "cobblestone_wall"]) {
    const plan = planForOutput(out);
    if (plan) return plan;
  }

  // 7. Auto-pick anvil repair if carrying duplicate repairable gear or matching ingot
  const anvil = findNearestStation(bot, isAnvilBlock);
  if (anvil) {
    for (const item of bot.inventory.items()) {
      if (!isRepairableGear(item.name)) continue;
      const mat = repairMaterialFor(item.name);
      if (mat && countCarried(bot, mat) >= 1) {
        return { kind: "repair", block: anvil, tool: item.name, material: mat };
      }
    }
  }

  // 8. Auto-pick smithing trim if carrying template + armor + ingot
  const smithTable = findNearestStation(bot, (n) => n === "smithing_table");
  if (smithTable) {
    const template = bot.inventory.items().find((i) => i.name.endsWith("_armor_trim_smithing_template"))?.name;
    const armor = bot.inventory.items().find((i) => isArmorItem(i.name))?.name;
    const addition = TRIM_ADDITIONS.find((a) => countCarried(bot, a) >= 1);
    if (template && armor && addition) {
      return { kind: "smith", block: smithTable, template, base: armor, addition, output: armor };
    }
  }

  return null;
}

/**
 * Stage 4 Industrial Fabrication Skill (`fabricate`):
 * Routes smelting, masonry/copper cutting, tool repair, and armor smithing to nearby
 * `blast_furnace`, `stonecutter`, `anvil`, and `smithing_table` stations.
 */
export const fabricate: Skill<MinecraftCtx> = {
  name: "fabricate",
  description:
    "Use a nearby industrial station (blast_furnace, stonecutter, anvil, smithing_table) to smelt ores, cut masonry/copper, repair gear, or smith armor (item:<name>, repair:<gear>, trim:<armor>, or auto).",
  parts: ["legs", "hands", "head"],
  demanding: true,

  canRun(ctx, target) {
    return chooseFabricationPlan(ctx, target) !== null;
  },

  async run(ctx, target, signal) {
    const { bot } = ctx;
    const plan = chooseFabricationPlan(ctx, target);
    if (!plan) {
      return { status: "failed", reason: target ? `no nearby station/materials for "${target}"` : "no industrial fabrication ready" };
    }

    const walk = await ctx.locomotion.goTo(plan.block.position, { range: 3, see: true }, signal);
    if (signal.aborted) return { status: "interrupted" };
    if (walk.status !== "done") return walk;

    const store = ledgerStoreOf(ctx);

    if (plan.kind === "blast") {
      const res = await watched(
        bot,
        "open",
        { block: plan.block.position },
        () =>
          doLoadThermalStation(
            bot,
            plan.block,
            { inputItem: plan.input, inputCount: plan.count, fuelItem: plan.fuel, fuelCount: Math.max(1, Math.ceil(plan.count / 4)) },
            signal,
          ),
        signal,
      );
      if (signal.aborted) return { status: "interrupted" };
      if (!res) return { status: "failed", reason: "could not load blast_furnace" };
      if (res.loadedInput > 0 || res.tookOutput) {
        store.adjustCredit(bot.username || "Bot", 1, "copper_ingot");
      }
      return {
        status: "done",
        changes: {
          station: "blast_furnace",
          output: res.tookOutput ?? plan.output,
          loadedInput: res.loadedInput,
          loadedFuel: res.loadedFuel,
        },
      };
    }

    if (plan.kind === "stonecut") {
      const res = await watched(
        bot,
        "craft",
        { block: plan.block.position },
        () => doStonecut(bot, plan.block, plan.input, plan.recipeIndex, plan.count, signal),
        signal,
      );
      if (signal.aborted) return { status: "interrupted" };
      if (!res) return { status: "failed", reason: `stonecutter failed for ${plan.output}` };
      store.adjustCredit(bot.username || "Bot", Math.max(1, Math.floor(res.inputConsumed / 4)), "copper_ingot");
      return {
        status: "done",
        changes: {
          station: "stonecutter",
          output: res.output ?? plan.output,
          count: res.inputConsumed,
        },
      };
    }

    if (plan.kind === "repair") {
      const res = await watched(
        bot,
        "craft",
        { block: plan.block.position },
        () => doAnvilCombine(bot, plan.block, plan.tool, plan.material, {}, signal),
        signal,
      );
      if (signal.aborted) return { status: "interrupted" };
      if (!res) return { status: "failed", reason: `anvil repair failed for ${plan.tool}` };
      return {
        status: "done",
        changes: { station: "anvil", repaired: plan.tool, material: plan.material },
      };
    }

    const res = await watched(
      bot,
      "craft",
      { block: plan.block.position },
      () => doSmith(bot, plan.block, plan.template, plan.base, plan.addition, signal),
      signal,
    );
    if (signal.aborted) return { status: "interrupted" };
    if (!res) return { status: "failed", reason: `smithing failed for ${plan.base}` };
    return {
      status: "done",
      changes: { station: "smithing_table", output: res.output ?? plan.output },
    };
  },
};
