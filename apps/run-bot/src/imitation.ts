import { isHearth, type MinecraftStateData, type RecipeBook, type ThermalBook } from "@familiar/minecraft";
import { knownRecipesFile, knownTransformsFile, loadKnownRecipes, loadKnownTransforms, saveKnownRecipes, saveKnownTransforms } from "./memory-store.js";

const RETRY_MS = 2_000;
const FURNACES = new Set(["furnace", "smoker", "blast_furnace"]);
type Scene = Pick<MinecraftStateData["nearby"], "players" | "blocks">;

/** Check a new demonstration immediately. A peer may save the discovery a little later. */
export function createImitation(self: string, recipes: RecipeBook, transforms: ThermalBook) {
  let watching = new Map<string, { item: string; table: boolean; heat: boolean; at: number }>();

  async function learnRecipe(peer: string, item: string, table: boolean) {
    const recipe = (await loadKnownRecipes(knownRecipesFile(peer))).get(item);
    if (!recipe || (recipe.size === 3 && !table)) return;
    if (recipes.record({ ...recipe, learnedBy: "observed", discoveredAt: Date.now() })) {
      console.log(`    imitation: learned ${recipe.size}x${recipe.size} recipe for ${item} by watching ${peer}`);
      await saveKnownRecipes(recipes, knownRecipesFile(self));
    }
  }

  async function learnTransforms(peer: string, item: string) {
    const book = await loadKnownTransforms(knownTransformsFile(peer));
    let added = false;
    for (const m of book.forOutput(item)) {
      if (transforms.record({ ...m, learnedBy: "observed", discoveredAt: Date.now() })) {
        added = true;
        console.log(`    imitation: learned ${m.station} transform ${m.input}->${m.output} by watching ${peer}`);
      }
    }
    if (added) await saveKnownTransforms(transforms, knownTransformsFile(self));
  }

  return ({ players, blocks }: Scene, now: number) => {
    if (!players.length) return watching.clear();
    const table = blocks.some((b) => b.dist <= 10 && b.type === "crafting_table");
    const heat = blocks.some((b) => b.dist <= 10 && (isHearth(b.type) || FURNACES.has(b.type)));
    // Keep only this observation's visible demonstrators, even in a long-lived settlement.
    const previous = watching;
    watching = new Map();
    for (const { name, heldItem: item, seen, dist } of players) {
      if (!seen || dist > 8 || !name || !item) continue;
      const last = previous.get(name);
      if (last?.item === item && last.table === table && last.heat === heat && now - last.at < RETRY_MS) {
        watching.set(name, last);
        continue;
      }
      watching.set(name, { item, table, heat, at: now });
      if (!recipes.has(item)) void learnRecipe(name, item, table).catch(() => {});
      if (heat && !transforms.forOutput(item).length) void learnTransforms(name, item).catch(() => {});
    }
  };
}
