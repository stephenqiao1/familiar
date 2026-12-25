import { compatibleItem } from "../resources.js";
import { parseTarget } from "../target.js";
import { canSpend, checkSpend } from "../reserve.js";
import type { Bot } from "mineflayer";
import { findBlockNear } from "../find-nearby.js";
import type { Block } from "../mc-types.js";
import { reasonOf, REACH, resolve } from "./aim.js";
import { primitive } from "./primitive.js";

type Recipe = ReturnType<Bot["recipesFor"]>[number];

async function syncPlayerInventory(bot: Bot): Promise<void> {
  if (bot.currentWindow) return;
  await (bot as unknown as { _syncWindow?: (w: unknown) => Promise<void> })._syncWindow?.(bot.inventory);
}

function recipeCosts(bot: Bot, recipe: Recipe): Record<string, number> {
  const costs: Record<string, number> = {};
  for (const part of recipe.delta ?? []) {
    if (part.count >= 0) continue;
    const name = bot.registry.items?.[part.id]?.name ?? bot.inventory.items().find(item => item.type === part.id)?.name;
    if (name) costs[name] = (costs[name] ?? 0) - part.count;
  }
  return costs;
}

/** Use the same batch check when choosing a recipe and immediately before crafting. */
export function availableRecipe(bot: Bot, id: number, table: Block | boolean | null): Recipe | undefined {
  return bot.recipesFor(id, null, 1, table).find(recipe => canSpend(bot, recipeCosts(bot, recipe)));
}

/** Makes one batch of a recipe, at a crafting table if it needs one (syncing 1.21.9+ player inventory stateId before and after). */
export async function doCraft(bot: Bot, recipe: Recipe, table: Block | null): Promise<void> {
  await syncPlayerInventory(bot);
  checkSpend(bot, recipeCosts(bot, recipe));
  await bot.craft(recipe, 1, table ?? undefined);
  await syncPlayerInventory(bot);
}

/** The crafting table within reach, or null. */
function tableInReach(bot: Bot): Block | null {
  const pos = findBlockNear(bot, (name) => name === "crafting_table", REACH);
  return pos && bot.blockAt(pos);
}

/**
 * A recipe for the named item that the bot has the ingredients for right now, from the game's
 * own recipe data, and the table to use if it needs one. Null if there is none.
 */
function recipeFor(bot: Bot, target: string | undefined): { recipe: Recipe; table: Block | null } | null {
  const resolved = resolve(bot, target);
  const item = resolved?.kind === "item" ? bot.registry.itemsByName[resolved.name] : undefined;
  if (!item) return null;
  const table = tableInReach(bot);
  const recipe = availableRecipe(bot, item.id, table);
  return recipe ? { recipe, table: recipe.requiresTable ? table : null } : null;
}

/** Makes one batch of an item the bot has the ingredients for. */
export const craft = primitive({
  name: "craft",
  effects: {
    inventory: "both",
    canSupply(item, target) {
      const result = target && parseTarget(target);
      return result && result.kind === "item" ? compatibleItem(result.name, item) : undefined;
    },
  },
  description: "Make an item the bot has the ingredients for: item:<name>. Uses a crafting table within reach if the recipe needs one.",
  parts: ["hands"],
  standing: true,
  expects: ["gained", "lost"],

  canRun(ctx, target) {
    return recipeFor(ctx.bot, target) !== null;
  },

  async run(ctx, target, signal) {
    const found = recipeFor(ctx.bot, target);
    if (!found) return { status: "failed", reason: `no recipe for "${target}" with what is carried (and the table in reach)` };
    if (signal.aborted) return { status: "interrupted" };
    try {
      await doCraft(ctx.bot, found.recipe, found.table);
      return { status: "done" };
    } catch (error) {
      return { status: "failed", reason: reasonOf(error) };
    }
  },
});
