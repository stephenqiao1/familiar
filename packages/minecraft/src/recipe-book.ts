// Personal recipe notebook (`data/<bot>/known-recipes.json`): starts blank so each bot discovers
// crafting configurations on its own through physical grid tinkering or watching a demonstrator.

export interface DiscoveredRecipe {
  /** Output item name produced in slot 0 (e.g. "oak_planks", "wooden_pickaxe"). */
  output: string;
  /** Stack count produced per craft (e.g. 4 for planks/sticks/torches, 1 for tools). */
  makes: number;
  /** Crafting grid dimension: 2 for 2x2 hand grid, 3 for 3x3 crafting_table. */
  size: 2 | 3;
  /** Row-major grid of length `size * size` (4 or 9). */
  grid: (string | null)[];
  /** Total count of each input item required for 1 craft. */
  ingredients: Record<string, number>;
  /** Geometric template id (e.g. "single", "hafted_t3", "ring_8") used for material-swap analogies. */
  template: string;
  /** How this bot learned the recipe. */
  learnedBy: "tinker" | "observed";
  discoveredAt: number;
}

export interface SavedRecipeBook {
  recipes: Record<string, DiscoveredRecipe>;
  tried: string[];
}

export interface RecipeBook {
  /** Whether the bot has discovered at least one recipe that produces `output`. */
  has(output: string): boolean;
  /** Discovered recipe for `output`, if known. */
  get(output: string): DiscoveredRecipe | undefined;
  /** All discovered recipes, oldest first. */
  list(): DiscoveredRecipe[];
  /** Number of discovered output items. */
  count(): number;
  /** Whether this grid layout (up to horizontal mirror symmetry and top-left shift) has already been tested. */
  hasTried(size: 2 | 3, grid: readonly (string | null)[]): boolean;
  /** Marks a tested layout as tried so failed configurations are never repeated. */
  markTried(size: 2 | 3, grid: readonly (string | null)[]): void;
  /** Records a newly discovered recipe (returns true if `output` was genuinely new). */
  record(recipe: Omit<DiscoveredRecipe, "ingredients">): boolean;
  /** Serializable snapshot for `data/<bot>/known-recipes.json`. */
  entries(): SavedRecipeBook;
}

const MAX_TRIED_HISTORY = 600;

const WOOD_SPECIES = [
  "dark_oak",
  "pale_oak",
  "oak",
  "spruce",
  "birch",
  "jungle",
  "acacia",
  "mangrove",
  "cherry",
  "bamboo",
  "crimson",
  "warped",
] as const;

const COBBLE_EQUIV = new Set(["cobblestone", "cobbled_deepslate", "blackstone"]);
const COAL_EQUIV = new Set(["coal", "charcoal"]);

/** Extracts the wood species prefix of a wood-family item (e.g. `"birch_planks"` -> `"birch"`), or `null` if non-wood / wood-agnostic (`"wooden_pickaxe"` -> `null`). */
export function woodSpeciesOf(itemName: string): string | null {
  const clean = itemName.startsWith("stripped_") ? itemName.slice("stripped_".length) : itemName;
  for (const w of WOOD_SPECIES) {
    if (clean === w || clean.startsWith(`${w}_`)) return w;
  }
  return null;
}

function isWoodLogOrStem(name: string): boolean {
  const clean = name.startsWith("stripped_") ? name.slice("stripped_".length) : name;
  return (
    woodSpeciesOf(clean) !== null &&
    (clean.endsWith("_log") || clean.endsWith("_stem") || clean === "bamboo_block")
  );
}

/**
 * Physical material-class equivalence for zero-knowledge `RecipeBook` replay:
 * once a bot has discovered a wood-, stone-, or coal-agnostic recipe (e.g. `"stick"`, `"crafting_table"`,
 * `"wooden_pickaxe"`, `"chest"`, `"stone_pickaxe"`, `"furnace"`, `"torch"`, `"campfire"`), any carried member
 * of the same physical material class can fill that slot, whereas species-pinned outputs (e.g. `"spruce_door"`,
 * `"birch_planks"`, `"cobblestone_stairs"`, `"coal_block"`) keep their species pinned.
 */
export function isInterchangeableIngredient(mat: string, output: string, cand: string): boolean {
  if (cand === mat) return true;
  const outWood = woodSpeciesOf(output);

  if (mat.endsWith("_planks") && woodSpeciesOf(mat) !== null) {
    if (outWood !== null) return false;
    return cand.endsWith("_planks") && woodSpeciesOf(cand) !== null;
  }

  if (mat.endsWith("_slab") && woodSpeciesOf(mat) !== null) {
    if (outWood !== null) return false;
    return cand.endsWith("_slab") && woodSpeciesOf(cand) !== null;
  }

  if (isWoodLogOrStem(mat)) {
    if (outWood !== null) {
      return output.endsWith("_planks") && isWoodLogOrStem(cand) && woodSpeciesOf(cand) === outWood;
    }
    return isWoodLogOrStem(cand);
  }

  if (COBBLE_EQUIV.has(mat)) {
    if ([...COBBLE_EQUIV].some((c) => output.startsWith(c))) return false;
    return COBBLE_EQUIV.has(cand);
  }

  if (COAL_EQUIV.has(mat)) {
    if (output === "coal_block") return false;
    return COAL_EQUIV.has(cand);
  }

  return false;
}

/**
 * Instantiates a concrete crafting grid for `recipe` using available counts in `inv`, substituting
 * interchangeable material-family items when the original species is absent. Prefers a single abundant
 * species when possible so stacks stay uniform, and returns `null` if `inv` lacks sufficient inputs.
 */
export function instantiateRecipeGrid(
  recipe: Pick<DiscoveredRecipe, "output" | "grid">,
  inv: Record<string, number>,
): (string | null)[] | null {
  const pool: Record<string, number> = { ...inv };
  const cellsByMat = new Map<string, number[]>();
  for (let i = 0; i < recipe.grid.length; i++) {
    const mat = recipe.grid[i];
    if (!mat) continue;
    const list = cellsByMat.get(mat) ?? [];
    list.push(i);
    cellsByMat.set(mat, list);
  }

  const out: (string | null)[] = new Array(recipe.grid.length).fill(null);
  for (const [mat, indices] of cellsByMat) {
    const needed = indices.length;
    const candidates = Object.keys(pool).filter(
      (k) => (pool[k] ?? 0) > 0 && isInterchangeableIngredient(mat, recipe.output, k),
    );
    const totalAvail = candidates.reduce((s, k) => s + (pool[k] ?? 0), 0);
    if (totalAvail < needed) return null;

    // Prefer exact original material if abundant, else a single species that covers all `needed` cells, else largest stacks first.
    candidates.sort((a, b) => {
      const aExact = Number(a === mat && (pool[a] ?? 0) >= needed);
      const bExact = Number(b === mat && (pool[b] ?? 0) >= needed);
      if (aExact !== bExact) return bExact - aExact;
      const aSingle = Number((pool[a] ?? 0) >= needed);
      const bSingle = Number((pool[b] ?? 0) >= needed);
      if (aSingle !== bSingle) return bSingle - aSingle;
      return (pool[b] ?? 0) - (pool[a] ?? 0);
    });

    let cursor = 0;
    for (const cand of candidates) {
      while (cursor < needed && (pool[cand] ?? 0) > 0) {
        out[indices[cursor]!] = cand;
        pool[cand] = (pool[cand] ?? 0) - 1;
        cursor++;
      }
      if (cursor >= needed) break;
    }
    if (cursor < needed) return null;
  }

  return out;
}

/** Counts non-null items in a grid. */
export function ingredientsOfGrid(grid: readonly (string | null)[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const cell of grid) {
    if (!cell) continue;
    counts[cell] = (counts[cell] ?? 0) + 1;
  }
  return counts;
}

function trimBoundingBox(size: 2 | 3, grid: readonly (string | null)[]): string {
  let minR: number = size;
  let maxR = -1;
  let minC: number = size;
  let maxC = -1;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r * size + c] !== null) {
        if (r < minR) minR = r;
        if (r > maxR) maxR = r;
        if (c < minC) minC = c;
        if (c > maxC) maxC = c;
      }
    }
  }
  if (maxR < 0) return "empty";
  const rows: string[] = [];
  for (let r = minR; r <= maxR; r++) {
    const row: string[] = [];
    for (let c = minC; c <= maxC; c++) {
      row.push(grid[r * size + c] ?? ".");
    }
    rows.push(row.join(","));
  }
  return rows.join("/");
}

function mirrorHorizontally(size: 2 | 3, grid: readonly (string | null)[]): (string | null)[] {
  const out: (string | null)[] = new Array(size * size).fill(null);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      out[r * size + (size - 1 - c)] = grid[r * size + c] ?? null;
    }
  }
  return out;
}

/**
 * Translation- and mirror-invariant signature for a crafting layout: in Minecraft, shifting a shape
 * within the grid or flipping an axe/hoe left-to-right is the same recipe, so testing one tests both.
 */
export function canonicalGridKey(size: 2 | 3, grid: readonly (string | null)[]): string {
  const a = trimBoundingBox(size, grid);
  const b = trimBoundingBox(size, mirrorHorizontally(size, grid));
  return a <= b ? a : b;
}

export function createRecipeBook(saved?: Partial<SavedRecipeBook> | null): RecipeBook {
  const recipes = new Map<string, DiscoveredRecipe>();
  const tried = new Set<string>();

  if (saved?.recipes && typeof saved.recipes === "object") {
    for (const [key, r] of Object.entries(saved.recipes)) {
      if (
        r &&
        typeof r.output === "string" &&
        typeof r.makes === "number" &&
        (r.size === 2 || r.size === 3) &&
        Array.isArray(r.grid) &&
        r.grid.length === r.size * r.size
      ) {
        recipes.set(key, {
          ...r,
          grid: r.grid.map((c) => (typeof c === "string" ? c : null)),
          ingredients: ingredientsOfGrid(r.grid),
        });
        tried.add(canonicalGridKey(r.size, r.grid));
      }
    }
  }
  if (Array.isArray(saved?.tried)) {
    for (const sig of saved.tried) {
      if (typeof sig === "string") tried.add(sig);
    }
  }

  return {
    has: (output) => recipes.has(output),
    get: (output) => recipes.get(output),
    list: () => [...recipes.values()].sort((a, b) => a.discoveredAt - b.discoveredAt),
    count: () => recipes.size,
    hasTried: (size, grid) => tried.has(canonicalGridKey(size, grid)),
    markTried(size, grid) {
      const sig = canonicalGridKey(size, grid);
      tried.add(sig);
      if (tried.size > MAX_TRIED_HISTORY) {
        const oldest = tried.values().next().value;
        if (oldest !== undefined) tried.delete(oldest);
      }
    },
    record(entry) {
      const sig = canonicalGridKey(entry.size, entry.grid);
      tried.add(sig);
      const isNew = !recipes.has(entry.output);
      if (isNew) {
        recipes.set(entry.output, {
          ...entry,
          grid: [...entry.grid],
          ingredients: ingredientsOfGrid(entry.grid),
        });
      }
      return isNew;
    },
    entries() {
      return {
        recipes: Object.fromEntries(recipes.entries()),
        tried: [...tried],
      };
    },
  };
}
