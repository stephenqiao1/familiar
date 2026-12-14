// Stage 5 Pillar 1: Iron & Steel Smithing (`forge_steel` skill).
// Abundant iron smelting (~1,200–1,500 °C in `blast_furnace` + `hopper` foundries),
// `water_cauldron` quenching, `anvil` tempering/repair, and mass fabrication of everyday
// iron hardware (plows, hoppers, pistons, buckets, shears, rails, chains, bars) and armor panoply.

import { definePlannedSkill, type Skill } from "@familiar/contracts";
import {
  carriedCount,
  doAnvilCombine,
  doCraft,
  doLoadThermalStation,
  doQuenchAtCauldron,
  isAnvilBlock,
  isQuenchCauldronBlock,
  parseItemNameTarget,
  scanBlocks,
  watched,
  type Block,
  type MinecraftCtx,
} from "@familiar/minecraft";
import type { Bot } from "mineflayer";

const SMITHING_SCAN_RADIUS = 20;

export const IRON_SMELT_INPUTS = [
  "raw_iron",
  "iron_ore",
  "deepslate_iron_ore",
] as const;

export const STEEL_FOUNDRY_FUELS = [
  "coal_block",
  "lava_bucket",
  "coal",
  "charcoal",
] as const;

export interface IronHardwareSpec {
  item: string;
  category: "tool" | "plow" | "panoply" | "hardware" | "coin_blank";
  ironIngots: number;
  extraIngredients?: Record<string, number>;
  /** Target stock level for auto-fabrication once basic tools exist (0 = explicit target only). */
  autoStockTarget: number;
}

/**
 * Everyday Iron Age tools, agricultural plows, armor panoply, and infrastructural hardware.
 */
export const IRON_HARDWARE_CATALOG: readonly IronHardwareSpec[] = [
  { item: "iron_pickaxe", category: "tool", ironIngots: 3, extraIngredients: { stick: 2 }, autoStockTarget: 1 },
  { item: "iron_axe", category: "tool", ironIngots: 3, extraIngredients: { stick: 2 }, autoStockTarget: 1 },
  { item: "iron_shovel", category: "tool", ironIngots: 1, extraIngredients: { stick: 2 }, autoStockTarget: 1 },
  { item: "iron_hoe", category: "plow", ironIngots: 2, extraIngredients: { stick: 2 }, autoStockTarget: 1 },
  { item: "iron_sword", category: "panoply", ironIngots: 2, extraIngredients: { stick: 1 }, autoStockTarget: 1 },
  { item: "shield", category: "panoply", ironIngots: 1, extraIngredients: { planks: 6 }, autoStockTarget: 1 },
  { item: "bucket", category: "hardware", ironIngots: 3, autoStockTarget: 1 },
  { item: "iron_chestplate", category: "panoply", ironIngots: 8, autoStockTarget: 1 },
  { item: "iron_leggings", category: "panoply", ironIngots: 7, autoStockTarget: 1 },
  { item: "iron_helmet", category: "panoply", ironIngots: 5, autoStockTarget: 1 },
  { item: "iron_boots", category: "panoply", ironIngots: 4, autoStockTarget: 1 },
  { item: "cauldron", category: "hardware", ironIngots: 7, autoStockTarget: 1 },
  { item: "hopper", category: "hardware", ironIngots: 5, extraIngredients: { chest: 1 }, autoStockTarget: 1 },
  { item: "shears", category: "hardware", ironIngots: 2, autoStockTarget: 1 },
  { item: "piston", category: "hardware", ironIngots: 1, extraIngredients: { planks: 3, cobblestone: 4, redstone: 1 }, autoStockTarget: 0 },
  { item: "rail", category: "hardware", ironIngots: 6, extraIngredients: { stick: 1 }, autoStockTarget: 0 },
  { item: "minecart", category: "hardware", ironIngots: 5, autoStockTarget: 0 },
  { item: "iron_bars", category: "hardware", ironIngots: 6, autoStockTarget: 0 },
  { item: "chain", category: "hardware", ironIngots: 1, extraIngredients: { iron_nugget: 2 }, autoStockTarget: 0 },
  { item: "tripwire_hook", category: "hardware", ironIngots: 1, extraIngredients: { stick: 1, planks: 1 }, autoStockTarget: 0 },
  { item: "iron_door", category: "hardware", ironIngots: 6, autoStockTarget: 0 },
  { item: "iron_nugget", category: "coin_blank", ironIngots: 1, autoStockTarget: 0 },
];

export type SteelSmithingPlan =
  | {
      kind: "anvil_temper";
      anvil: Block;
      cauldron: Block | null;
      gearName: string;
    }
  | {
      kind: "blast_iron";
      blastFurnace: Block;
      cauldron: Block | null;
      hasHopperFeed: boolean;
      input: string;
      fuel: string;
      count: number;
    }
  | {
      kind: "quench_gear";
      cauldron: Block;
      gearName: string;
    }
  | {
      kind: "craft_hardware";
      table: Block;
      cauldron: Block | null;
      item: string;
      category: IronHardwareSpec["category"];
    };

/** Tracks which iron gear items a bot has already quenched in its current session to prevent zero-progress loops. */
const quenchedGearByBot = new WeakMap<object, Set<string>>();

function quenchedSetFor(bot: Bot): Set<string> {
  let set = quenchedGearByBot.get(bot);
  if (!set) {
    set = new Set<string>();
    quenchedGearByBot.set(bot, set);
  }
  return set;
}

export function resetQuenchedGear(bot: Bot): void {
  quenchedGearByBot.delete(bot);
}

function nearestBlock(bot: Bot, match: (name: string) => boolean): Block | null {
  const positions = scanBlocks(bot, match, SMITHING_SCAN_RADIUS, 24);
  let best: { block: Block; dist: number } | null = null;
  for (const pos of positions) {
    const b = bot.blockAt(pos);
    if (!b || !match(b.name)) continue;
    const dist = pos.distanceTo(bot.entity.position);
    if (!best || dist < best.dist) best = { block: b, dist };
  }
  return best?.block ?? null;
}

function hasExtraIngredients(bot: Bot, extra?: Record<string, number>): boolean {
  if (!extra) return true;
  for (const [key, needed] of Object.entries(extra)) {
    if (key === "planks") {
      if (carriedCount(bot, (n) => n.endsWith("_planks")) < needed) return false;
    } else if (carriedCount(bot, (n) => n === key) < needed) {
      return false;
    }
  }
  return true;
}

function canCraftHardwareAtTable(bot: Bot, spec: IronHardwareSpec, table: Block): boolean {
  const ingots = carriedCount(bot, (n) => n === "iron_ingot");
  if (ingots < spec.ironIngots) return false;
  if (!hasExtraIngredients(bot, spec.extraIngredients)) return false;
  const regItem = bot.registry?.itemsByName?.[spec.item];
  if (!regItem || typeof bot.recipesFor !== "function") return true;
  const recipes = bot.recipesFor(regItem.id, null, 1, table);
  return recipes.length > 0;
}

function findDamagedIronGear(bot: Bot): string | null {
  for (const item of bot.inventory.items()) {
    if (!item.name.startsWith("iron_") && item.name !== "shield" && item.name !== "shears") continue;
    const maxDur = item.maxDurability ?? 0;
    const used = item.durabilityUsed ?? 0;
    if (maxDur > 0 && used >= Math.max(15, Math.floor(maxDur * 0.15))) {
      return item.name;
    }
  }
  return null;
}

function findUnquenchedIronGear(bot: Bot): string | null {
  const quenched = quenchedSetFor(bot);
  for (const item of bot.inventory.items()) {
    if (
      /^iron_(pickaxe|axe|shovel|hoe|sword|helmet|chestplate|leggings|boots)$/.test(item.name) &&
      !quenched.has(item.name)
    ) {
      return item.name;
    }
  }
  return null;
}

export function planForgeSteel(ctx: MinecraftCtx, target?: string): SteelSmithingPlan | null {
  const { bot } = ctx;
  const explicitItem = parseItemNameTarget(target);
  const anvil = nearestBlock(bot, isAnvilBlock);
  const blastFurnace = nearestBlock(bot, (n) => n === "blast_furnace");
  const table = nearestBlock(bot, (n) => n === "crafting_table");
  const cauldron = nearestBlock(bot, (n) => n === "water_cauldron" || (n === "cauldron" && carriedCount(bot, (x) => x === "water_bucket") > 0));

  const ingots = carriedCount(bot, (n) => n === "iron_ingot");

  // 0. Explicit hardware/ingot target (`item:<name>`):
  if (explicitItem) {
    if (explicitItem === "iron_ingot" && blastFurnace) {
      const input = IRON_SMELT_INPUTS.find((i) => carriedCount(bot, (n) => n === i) > 0);
      const fuel = STEEL_FOUNDRY_FUELS.find((f) => carriedCount(bot, (n) => n === f) > 0);
      if (input && fuel) {
        const above = bot.blockAt(blastFurnace.position.offset(0, 1, 0));
        return {
          kind: "blast_iron",
          blastFurnace,
          cauldron,
          hasHopperFeed: above?.name === "hopper",
          input,
          fuel,
          count: Math.min(16, carriedCount(bot, (n) => n === input)),
        };
      }
    }
    const spec = IRON_HARDWARE_CATALOG.find((s) => s.item === explicitItem);
    if (spec && table && canCraftHardwareAtTable(bot, spec, table)) {
      return { kind: "craft_hardware", table, cauldron, item: spec.item, category: spec.category };
    }
    return null;
  }

  // 1. Anvil tempering & maintenance of damaged iron tools/panoply before breakage:
  const damaged = findDamagedIronGear(bot);
  if (anvil && damaged && ingots >= 1) {
    return { kind: "anvil_temper", anvil, cauldron, gearName: damaged };
  }

  // 2. High-heat blast smelting of raw iron / iron ore (~1,200–1,500 °C):
  if (blastFurnace) {
    const input = IRON_SMELT_INPUTS.find((i) => carriedCount(bot, (n) => n === i) > 0);
    const fuel = STEEL_FOUNDRY_FUELS.find((f) => carriedCount(bot, (n) => n === f) > 0);
    if (input && fuel) {
      const above = bot.blockAt(blastFurnace.position.offset(0, 1, 0));
      return {
        kind: "blast_iron",
        blastFurnace,
        cauldron,
        hasHopperFeed: above?.name === "hopper",
        input,
        fuel,
        count: Math.min(16, carriedCount(bot, (n) => n === input)),
      };
    }
  }

  // 3. Mass iron hardware, agricultural plow (`iron_hoe`), and armor panoply fabrication:
  if (table && ingots > 0) {
    for (const spec of IRON_HARDWARE_CATALOG) {
      if (spec.autoStockTarget <= 0) continue;
      if (carriedCount(bot, (n) => n === spec.item) >= spec.autoStockTarget) continue;
      if (canCraftHardwareAtTable(bot, spec, table)) {
        return { kind: "craft_hardware", table, cauldron, item: spec.item, category: spec.category };
      }
    }
  }

  // 4. Water-cauldron quenching of freshly forged iron/steel implements:
  const unquenched = findUnquenchedIronGear(bot);
  if (cauldron && unquenched) {
    return { kind: "quench_gear", cauldron, gearName: unquenched };
  }

  return null;
}

async function approachStation(ctx: MinecraftCtx, block: Block, signal: AbortSignal): Promise<boolean> {
  if (ctx.bot.entity.position.distanceTo(block.position.offset(0.5, 0.5, 0.5)) <= 3.6) return true;
  const nav = await ctx.locomotion.goTo(block.position.offset(0.5, 0, 0.5), { range: 2.5 }, signal);
  return nav.status === "done";
}

async function optionalQuenchPass(ctx: MinecraftCtx, cauldron: Block | null, gearName: string, signal: AbortSignal): Promise<boolean> {
  if (!cauldron || signal.aborted) return false;
  const live = ctx.bot.blockAt(cauldron.position);
  if (!live || !isQuenchCauldronBlock(live.name)) return false;
  if (!(await approachStation(ctx, live, signal))) return false;
  const ok = await doQuenchAtCauldron(ctx.bot, live);
  if (ok) quenchedSetFor(ctx.bot).add(gearName);
  return ok;
}

export const forgeSteel: Skill<MinecraftCtx> = definePlannedSkill<MinecraftCtx, SteelSmithingPlan>({
  name: "forge_steel",
  description:
    "Smelt abundant iron in a blast_furnace, temper/repair iron gear on an anvil, quench implements in a water_cauldron, and forge iron tools, plows, hoppers, buckets, shears, rails, and armor panoply (optional item:<name>).",
  parts: ["legs", "hands", "head"],
  long: true,
  demanding: true,
  effects: { inventory: "both", movesAgent: true, world: true, terminates: true },
  emptyReason: "no blast_furnace iron batch, anvil repair, cauldron quench, or craftable iron hardware available nearby",

  whyBlocked(ctx, target) {
    if (planForgeSteel(ctx, target) !== null) return null;
    const ingots = carriedCount(ctx.bot, (n) => n === "iron_ingot");
    const raw = IRON_SMELT_INPUTS.reduce((s, k) => s + carriedCount(ctx.bot, (n) => n === k), 0);
    if (ingots === 0 && raw === 0) {
      return "carrying 0 iron_ingot and 0 raw_iron/iron_ore — mine iron_ore or draw iron from storage first";
    }
    return "missing nearby blast_furnace, crafting_table, anvil, or water_cauldron (or supporting sticks/planks/fuel)";
  },

  plan: planForgeSteel,

  execute: (ctx, plan, _target, signal) =>
    watched(
      ctx.bot,
      "forge_steel",
      {},
      async () => {
      if (signal.aborted) return { status: "interrupted" };

      switch (plan.kind) {
        case "anvil_temper": {
          if (!(await approachStation(ctx, plan.anvil, signal))) {
            return { status: "failed", reason: `could not reach anvil at ${plan.anvil.position}` };
          }
          if (signal.aborted) return { status: "interrupted" };
          const liveAnvil = ctx.bot.blockAt(plan.anvil.position) ?? plan.anvil;
          await doAnvilCombine(ctx.bot, liveAnvil, plan.gearName, "iron_ingot");
          const quenched = await optionalQuenchPass(ctx, plan.cauldron, plan.gearName, signal);
          ctx.log(`forge_steel: tempered ${plan.gearName} on anvil${quenched ? " and quenched in water_cauldron" : ""}`);
          return {
            status: "done",
            changes: { forgeKind: "anvil_temper", item: plan.gearName, quenched },
          };
        }

        case "blast_iron": {
          if (!(await approachStation(ctx, plan.blastFurnace, signal))) {
            return { status: "failed", reason: `could not reach blast_furnace at ${plan.blastFurnace.position}` };
          }
          if (signal.aborted) return { status: "interrupted" };
          const liveBlast = ctx.bot.blockAt(plan.blastFurnace.position) ?? plan.blastFurnace;
          const res = await doLoadThermalStation(
            ctx.bot,
            liveBlast,
            { inputItem: plan.input, inputCount: plan.count, fuelItem: plan.fuel, fuelCount: 2, takeOutput: true },
            signal,
          );
          if (!res) return { status: "failed", reason: "blast_furnace window interrupted or unavailable" };
          ctx.log(
            `forge_steel: blast-smelted ${res.loadedInput}x ${plan.input}${plan.hasHopperFeed ? " (hopper-fed foundry)" : ""} -> took ${res.tookOutput ?? "iron_ingot"}`,
          );
          return {
            status: "done",
            changes: {
              forgeKind: "blast_iron",
              hopperFed: plan.hasHopperFeed,
              loadedInput: res.loadedInput,
              output: res.tookOutput ?? "iron_ingot",
            },
          };
        }

        case "craft_hardware": {
          if (!(await approachStation(ctx, plan.table, signal))) {
            return { status: "failed", reason: `could not reach crafting_table at ${plan.table.position}` };
          }
          if (signal.aborted) return { status: "interrupted" };
          const liveTable = ctx.bot.blockAt(plan.table.position) ?? plan.table;
          const regItem = ctx.bot.registry?.itemsByName?.[plan.item];
          const recipe = regItem ? ctx.bot.recipesFor(regItem.id, null, 1, liveTable)[0] : undefined;
          if (!recipe) {
            return { status: "failed", reason: `no valid crafting recipe for ${plan.item} with carried materials` };
          }
          await doCraft(ctx.bot, recipe, recipe.requiresTable ? liveTable : null);
          const quenched =
            /^iron_(pickaxe|axe|shovel|hoe|sword|helmet|chestplate|leggings|boots)$/.test(plan.item)
              ? await optionalQuenchPass(ctx, plan.cauldron, plan.item, signal)
              : false;
          ctx.log(`forge_steel: forged ${plan.category} ${plan.item}${quenched ? " (water-quenched)" : ""}`);
          return {
            status: "done",
            changes: { forgeKind: "craft_hardware", item: plan.item, category: plan.category, quenched },
          };
        }

        case "quench_gear": {
          if (!(await approachStation(ctx, plan.cauldron, signal))) {
            return { status: "failed", reason: `could not reach cauldron at ${plan.cauldron.position}` };
          }
          if (signal.aborted) return { status: "interrupted" };
          const liveCauldron = ctx.bot.blockAt(plan.cauldron.position) ?? plan.cauldron;
          const ok = await doQuenchAtCauldron(ctx.bot, liveCauldron);
          if (!ok) return { status: "failed", reason: "could not quench at cauldron" };
          quenchedSetFor(ctx.bot).add(plan.gearName);
          ctx.log(`forge_steel: quenched ${plan.gearName} in ${liveCauldron.name}`);
          return {
            status: "done",
            changes: { forgeKind: "quench_gear", item: plan.gearName, quenched: true },
          };
        }
      }
    },
      signal,
    ),
});
