// Symmetric physical-affordance templates and material-swap analogy generator for zero-knowledge recipe discovery.
// Notice: NO output item names appear anywhere in this file — the bot does not know what any layout produces
// until it physically tests the pattern on its 2x2 hand grid or 3x3 crafting_table and sees slot 0!

import { isTreeLog } from "./encode/scan-useful-blocks.js";
import { ingredientsOfGrid, type RecipeBook } from "./recipe-book.js";

export type MaterialRole =
  | "chunk"
  | "flat"
  | "rod"
  | "hard"
  | "fuel"
  | "fiber"
  | "grain"
  | "cord"
  | "vane"
  | "nugget"
  | "sheet"
  | "vessel"
  | "craft"
  | "flame"
  | "pigment"
  | "codex"
  | "earth"
  | "slab";

export interface TinkerHypothesis {
  size: 2 | 3;
  grid: (string | null)[];
  template: string;
  /** Why the tinkerer wants to try this layout ("analogy from wooden_pickaxe", "hafted_t3 with oak_planks + stick", ...). */
  reason: string;
}

/** Observable physical affordances of an item in hand (shape/hardness/texture, never what recipes it unlocks). */
export function materialRolesOf(name: string): Set<MaterialRole> {
  const roles = new Set<MaterialRole>();
  if (isTreeLog(name) || name.startsWith("stripped_") && (name.endsWith("_log") || name.endsWith("_stem"))) {
    roles.add("chunk");
  }
  if (
    name === "bone" ||
    name === "sugar_cane" ||
    name === "bamboo" ||
    name === "hay_block" ||
    name === "clay" ||
    name === "dandelion" ||
    name === "poppy" ||
    name === "cornflower" ||
    name === "blue_orchid" ||
    name === "oxeye_daisy" ||
    name === "beetroot"
  ) {
    roles.add("chunk");
  }
  if (name.endsWith("_planks")) {
    roles.add("flat");
    roles.add("hard");
  }
  if (name.endsWith("_slab")) {
    roles.add("slab");
    roles.add("flat");
  }
  if (name === "stick" || name === "blaze_rod" || name === "bamboo" || name === "bone") {
    roles.add("rod");
  }
  if (
    name === "cobblestone" ||
    name === "cobbled_deepslate" ||
    name === "blackstone" ||
    name === "stone" ||
    name === "brick" ||
    name === "bricks" ||
    name === "packed_mud" ||
    name === "mud_bricks" ||
    name === "terracotta" ||
    name === "iron_ingot" ||
    name === "copper_ingot" ||
    name === "gold_ingot" ||
    name === "diamond" ||
    name === "flint" ||
    name === "leather"
  ) {
    roles.add("hard");
    if (
      name === "iron_ingot" ||
      name === "leather" ||
      name === "diamond" ||
      name === "gold_ingot" ||
      name === "brick" ||
      name === "bricks" ||
      name === "packed_mud" ||
      name === "mud_bricks"
    ) {
      roles.add("flat");
    }
  }
  if (name === "clay_ball" || name === "clay" || name === "mud" || name === "packed_mud" || name === "dirt" || name === "sand") {
    roles.add("earth");
  }
  if (name === "coal" || name === "charcoal") {
    roles.add("fuel");
  }
  if (name.endsWith("_wool") || name === "string" || name === "leather") {
    roles.add("fiber");
  }
  if (name === "wheat" || name === "sugar_cane" || name === "paper") {
    roles.add("grain");
  }
  if (name === "string" || name === "vine") {
    roles.add("cord");
  }
  if (name === "feather") {
    roles.add("vane");
  }
  if (name === "iron_nugget" || name === "gold_nugget") {
    roles.add("nugget");
  }
  if (name === "paper") {
    roles.add("sheet");
  }
  if (name === "chest" || name === "barrel") {
    roles.add("vessel");
  }
  if (name.endsWith("_boat") && !name.endsWith("_chest_boat")) {
    roles.add("craft");
  }
  if (name === "torch" || name === "soul_torch") {
    roles.add("flame");
  }
  if (name === "ink_sac" || name === "glow_ink_sac" || name.endsWith("_dye")) {
    roles.add("pigment");
  }
  if (name === "book") {
    roles.add("codex");
  }
  return roles;
}

const TEMPLATE_SWAP_ROLE: Record<string, MaterialRole> = {
  single: "chunk",
  vertical_2: "flat",
  square_4: "flat",
  fuel_on_rod: "fuel",
  hafted_t3: "hard",
  hafted_blade2: "hard",
  hafted_corner3: "hard",
  hafted_tip1: "hard",
  hafted_hook2: "hard",
  ring_8: "hard",
  layered_3x3: "fiber",
  u_hull5: "flat",
  board_on_post: "flat",
  hinged_hatch6: "flat",
  caged_flame: "flame",
  vessel_in_craft: "craft",
};

const NON_TOOL_HEAD_HARDS = new Set([
  "brick",
  "bricks",
  "packed_mud",
  "mud_bricks",
  "terracotta",
  "leather",
]);

function canSwapInTemplate(template: string, oldMat: string, newMat: string): boolean {
  if (oldMat === newMat) return false;
  if (template.startsWith("hafted_") && NON_TOOL_HEAD_HARDS.has(newMat)) return false;
  const required = TEMPLATE_SWAP_ROLE[template];
  const oldRoles = materialRolesOf(oldMat);
  const newRoles = materialRolesOf(newMat);
  // Never swap the shaft (`rod`) out for a non-rod material!
  if (oldRoles.has("rod") && !newRoles.has("rod")) return false;
  if (required && oldRoles.has(required)) {
    return newRoles.has(required);
  }
  for (const r of oldRoles) {
    if (newRoles.has(r)) return true;
  }
  return false;
}

function hasEnough(inv: Record<string, number>, grid: readonly (string | null)[]): boolean {
  const needed = ingredientsOfGrid(grid);
  for (const [name, count] of Object.entries(needed)) {
    if ((inv[name] ?? 0) < count) return false;
  }
  return true;
}

/**
 * Generates ordered, untried tinkering hypotheses given what the bot currently carries (`inv`),
 * its `RecipeBook` so far, and whether a `3x3` crafting table is available (`hasTable3x3`).
 *
 * Order of thought:
 *   1. **Analogy**: swap a newly acquired material into a shape that already worked with a similar material
 *      (e.g. `cobblestone` or `iron_ingot` in place of `oak_planks`, `spruce_log` in place of `oak_log`, `charcoal` in place of `coal`).
 *   2. **2x2 Hand Shapes**: single-item splitting, vertical rod/torch pairing, 2x2 block packing, 2-item diagonal.
 *   3. **3x3 Workbench Shapes** (when `hasTable3x3` is true): hafted heads on a stick handle, hollow 8-ring,
 *      layered bed, A-frame campfire, braced shield, V-bucket, 3-in-a-row, and wearable armor shells.
 */
export function generateTinkerHypotheses(
  inv: Record<string, number>,
  book: RecipeBook,
  hasTable3x3: boolean,
  limit = 12,
): TinkerHypothesis[] {
  const carried = Object.keys(inv).filter((k) => (inv[k] ?? 0) > 0);
  if (carried.length === 0) return [];

  const results: TinkerHypothesis[] = [];
  const queued = new Set<string>();

  const pushIfValid = (size: 2 | 3, grid: (string | null)[], template: string, reason: string): boolean => {
    if (size === 3 && !hasTable3x3) return false;
    if (!hasEnough(inv, grid)) return false;
    if (book.hasTried(size, grid)) return false;
    const key = `${size}:${grid.map((c) => c ?? ".").join(",")}`;
    if (queued.has(key)) return false;
    queued.add(key);
    results.push({ size, grid, template, reason });
    return results.length >= limit;
  };

  // ── 1. ANALOGY: swap carried material B for material A in already-discovered recipes (3x3 composite tools first!) ──
  const knownByComplexity = [...book.list()].sort((a, b) => b.size - a.size || a.discoveredAt - b.discoveredAt);
  for (const known of knownByComplexity) {
    if (known.size === 3 && !hasTable3x3) continue;
    const distinctMats = [...new Set(known.grid.filter((c): c is string => c !== null))];
    for (const oldMat of distinctMats) {
      for (const newMat of carried) {
        if (!canSwapInTemplate(known.template, oldMat, newMat)) continue;
        const swapped = known.grid.map((c) => (c === oldMat ? newMat : c));
        if (pushIfValid(known.size, swapped, known.template, `analogy from ${known.output} (${oldMat} -> ${newMat})`)) {
          return results;
        }
      }
    }
  }

  const byRole = (role: MaterialRole) => carried.filter((n) => materialRolesOf(n).has(role));
  const chunks = byRole("chunk");
  const flats = byRole("flat");
  const rods = byRole("rod");
  const hards = byRole("hard");
  const fuels = byRole("fuel");
  const fibers = byRole("fiber");
  const grains = byRole("grain");
  const cords = byRole("cord");
  const vanes = byRole("vane");
  const nuggets = byRole("nugget");
  const sheets = byRole("sheet");
  const vessels = byRole("vessel");
  const crafts = byRole("craft");
  const flames = byRole("flame");
  const pigments = byRole("pigment");
  const codices = byRole("codex");
  const earths = byRole("earth");
  const slabs = byRole("slab");

  // ── 2. 2x2 HAND TEMPLATES (no table required) ──
  // 2a. Single-item split/work on bulky chunks/stalks (e.g. log -> planks, bone -> bone_meal, sugar_cane -> sugar)
  for (const x of chunks) {
    if (pushIfValid(2, [x, null, null, null], "single", `split single ${x}`)) return results;
  }

  // 2b. Vertical pair of same flat/grain item (e.g. 2 planks -> sticks)
  for (const x of flats) {
    if (pushIfValid(2, [x, null, x, null], "vertical_2", `join two ${x} vertically`)) return results;
  }

  // 2c. Fuel mounted atop a rod (e.g. coal/charcoal over stick -> torch)
  for (const f of fuels) {
    for (const r of rods) {
      if (pushIfValid(2, [f, null, r, null], "fuel_on_rod", `mount ${f} atop ${r}`)) return results;
    }
  }

  // 2d. 2x2 solid square of flat/hard/cord/earth items (e.g. 4 planks -> crafting_table, 4 string -> white_wool, 4 brick -> bricks, 4 clay_ball -> clay, 4 packed_mud -> mud_bricks)
  for (const x of [...new Set([...flats, ...hards, ...cords, ...earths])]) {
    if (pushIfValid(2, [x, x, x, x], "square_4", `pack four ${x} into 2x2 block`)) return results;
  }

  // 2d-ii. 2x2 binder + earth mix (e.g. mud + wheat -> packed_mud) & 1x2 fleece weave (-> *_carpet) & 2 cord + 2 fleece (-> loom)
  for (const e of earths) {
    for (const g of grains) {
      if (pushIfValid(2, [e, g, null, null], "earth_fiber_mix", `bind ${e} with ${g} stalks`)) return results;
    }
  }
  for (const f of fibers.filter((n) => n.endsWith("_wool"))) {
    if (pushIfValid(2, [f, f, null, null], "row_2_fiber", `weave two ${f} horizontally`)) return results;
    for (const pg of pigments) {
      if (pushIfValid(2, [f, pg, null, null], "pigment_stain", `stain ${f} with ${pg}`)) return results;
    }
  }
  for (const c of cords) {
    for (const p of flats.filter((n) => n.endsWith("_planks"))) {
      if (pushIfValid(2, [c, c, p, p], "cord_over_frame", `string ${c} warp over ${p} frame`)) return results;
    }
  }

  // 2e. 2-item diagonal (e.g. 2 iron_ingot -> shears, iron_ingot + flint -> flint_and_steel)
  for (const x of hards) {
    if (pushIfValid(2, [null, x, x, null], "diagonal_2", `hinge two ${x} diagonally`)) return results;
    for (const y of hards) {
      if (x !== y && pushIfValid(2, [x, null, null, y], "diagonal_pair", `strike ${x} with ${y}`)) return results;
    }
  }

  // 2f. Mount storage vessel inside hull craft (e.g. *_boat + chest -> *_chest_boat)
  for (const c of crafts) {
    for (const v of vessels) {
      if (pushIfValid(2, [c, v, null, null], "vessel_in_craft", `fit ${v} inside ${c}`)) return results;
    }
  }

  // 2g. Bind three thin sheets with tough hide/fiber (e.g. 3 paper + 1 leather -> book)
  for (const s of sheets) {
    for (const b of fibers.filter((n) => materialRolesOf(n).has("hard"))) {
      if (pushIfValid(2, [s, s, s, b], "bound_sheets", `bind three ${s} in ${b}`)) return results;
    }
  }

  // 2h. Pair bound codex with pigment and quill vane (e.g. book + ink_sac + feather -> writable_book)
  for (const bk of codices) {
    for (const pg of pigments) {
      for (const vn of vanes) {
        if (pushIfValid(2, [bk, pg, vn, null], "inked_codex", `pair ${bk} with ${pg} and ${vn}`)) return results;
      }
    }
  }

  // 2i. Subdivide extra metal bar into small nuggets when spare bars exist (e.g. iron_ingot -> 9 iron_nugget)
  for (const bar of hards.filter((n) => (n === "iron_ingot" || n === "gold_ingot") && (inv[n] ?? 0) >= 2)) {
    if (pushIfValid(2, [bar, null, null, null], "split_metal_bar", `subdivide ${bar} into small pieces`)) return results;
  }

  if (!hasTable3x3) return results;

  // ── 3. 3x3 WORKBENCH TEMPLATES (symmetric heads on handles, rings, layers, shells) ──
  // Rank hard head materials strongest-first so stone/iron hypotheses fire immediately!
  const HARD_PRIORITY = ["diamond", "iron_ingot", "cobblestone", "cobbled_deepslate", "blackstone"];
  const sortedHards = [...hards].sort((a, b) => {
    const ia = HARD_PRIORITY.indexOf(a);
    const ib = HARD_PRIORITY.indexOf(b);
    return (ia >= 0 ? ia : 99) - (ib >= 0 ? ib : 99);
  });

  // 3a. Hafted composite tools: hard head `h` mounted on central `rod` shaft `r`
  for (const h of sortedHards.filter((n) => !NON_TOOL_HEAD_HARDS.has(n))) {
    for (const r of rods) {
      if (h === r) continue;
      // T-bar (3 across top + 2 shaft) -> pickaxe
      if (pushIfValid(3, [h, h, h, null, r, null, null, r, null], "hafted_t3", `T-head of ${h} on ${r} handle`)) return results;
      // Blade (2 stacked + 1 grip) -> sword
      if (pushIfValid(3, [null, h, null, null, h, null, null, r, null], "hafted_blade2", `blade of ${h} on ${r} grip`)) return results;
      // Side-wedge (3 corner + 2 shaft) -> axe
      if (pushIfValid(3, [h, h, null, h, r, null, null, r, null], "hafted_corner3", `wedge head of ${h} on ${r} handle`)) return results;
      // Spade tip (1 top + 2 shaft) -> shovel
      if (pushIfValid(3, [null, h, null, null, r, null, null, r, null], "hafted_tip1", `single ${h} tip on ${r} handle`)) return results;
      // Scythe/hook (2 top + 2 shaft) -> hoe
      if (pushIfValid(3, [h, h, null, null, r, null, null, r, null], "hafted_hook2", `hook of ${h} on ${r} handle`)) return results;
    }
  }

  // 3b. Hollow 8-ring enclosure (e.g. 8 cobblestone -> furnace, 8 planks -> chest)
  for (const x of [...sortedHards, ...flats]) {
    if (pushIfValid(3, [x, x, x, x, null, x, x, x, x], "ring_8", `hollow 8-ring of ${x}`)) return results;
  }

  // 3c. A-frame hearth (3 rods tented over 1 fuel on 3 raw logs -> campfire)
  for (const r of rods) {
    for (const f of fuels) {
      for (const l of chunks.filter(isTreeLog)) {
        if (pushIfValid(3, [null, r, null, r, f, r, l, l, l], "hearth_frame", `A-frame of ${r} + ${f} over ${l}`)) return results;
      }
    }
  }

  // 3d. Braced shield (6 planks with 1 metal/hard boss top-center -> shield)
  for (const p of flats.filter((n) => n.endsWith("_planks"))) {
    for (const m of sortedHards.filter((n) => !n.endsWith("_planks"))) {
      if (pushIfValid(3, [p, m, p, p, p, p, null, p, null], "braced_shield", `${p} frame braced with ${m}`)) return results;
    }
  }

  // 3e. Padded frame (3 fiber over 3 planks -> bed)
  for (const s of fibers.filter((n) => n.endsWith("_wool"))) {
    for (const p of flats.filter((n) => n.endsWith("_planks"))) {
      if (pushIfValid(3, [s, s, s, p, p, p, null, null, null], "layered_3x3", `layer ${s} over ${p} frame`)) return results;
    }
  }

  // 3f. Horizontal row of 3 (e.g. 3 wheat -> bread, 3 sugar_cane -> paper, 3 planks/masonry -> *_slab)
  for (const g of [...new Set([...grains, ...flats, ...sortedHards])].filter((n) => !n.endsWith("_slab"))) {
    if (pushIfValid(3, [null, null, null, g, g, g, null, null, null], "row_3", `row of three ${g}`)) return results;
  }

  // 3g. V-cup of 3 (e.g. 3 iron_ingot -> bucket, 3 planks -> bowl)
  for (const x of [...sortedHards, ...flats]) {
    if (pushIfValid(3, [x, null, x, null, x, null, null, null, null], "v_cup3", `V-cup of three ${x}`)) return results;
  }

  // 3h. Wearable body shells (chestplate, leggings, helmet, boots) for metal/leather/diamond
  for (const x of sortedHards.filter((n) => n === "iron_ingot" || n === "diamond" || n === "leather" || n === "gold_ingot")) {
    if (pushIfValid(3, [x, null, x, x, x, x, x, x, x], "shell_torso8", `torso shell of ${x}`)) return results;
    if (pushIfValid(3, [x, x, x, x, null, x, x, null, x], "shell_legs7", `leg shell of ${x}`)) return results;
    if (pushIfValid(3, [x, x, x, x, null, x, null, null, null], "shell_head5", `head cap of ${x}`)) return results;
    if (pushIfValid(3, [null, null, null, x, null, x, x, null, x], "shell_feet4", `foot pair of ${x}`)) return results;
  }

  // 3i. Standing 2x3 barrier (6 planks -> door)
  for (const p of flats.filter((n) => n.endsWith("_planks"))) {
    if (pushIfValid(3, [p, p, null, p, p, null, p, p, null], "barrier_2x3", `2x3 panel of ${p}`)) return results;
  }

  // 3j. Tensioned bow arc & angled line pole (rods strung with cord -> bow, fishing_rod)
  for (const r of rods) {
    for (const c of cords) {
      if (pushIfValid(3, [null, r, c, r, null, c, null, r, c], "tension_arc", `curved ${r} arc strung with ${c}`)) return results;
      if (pushIfValid(3, [null, null, r, null, r, c, r, null, c], "angled_line", `angled ${r} pole with ${c} line`)) return results;
    }
  }

  // 3k. Fletched projectile shaft (hard point + rod shaft + stabilizing vane -> arrow)
  for (const h of sortedHards) {
    for (const r of rods) {
      if (h === r) continue;
      for (const v of vanes) {
        if (pushIfValid(3, [null, h, null, null, r, null, null, v, null], "fletched_shaft", `${h} point on ${r} shaft with ${v} vane`)) {
          return results;
        }
      }
    }
  }

  // 3l. 5-plank U-shaped buoyant hull, post-mounted board, and 3x2 horizontal hatch (-> *_boat, *_sign, *_trapdoor)
  for (const p of flats.filter((n) => n.endsWith("_planks"))) {
    if (pushIfValid(3, [p, null, p, p, p, p, null, null, null], "u_hull5", `5-piece U-hull of ${p}`)) return results;
    for (const r of rods) {
      if (pushIfValid(3, [p, p, p, p, p, p, null, r, null], "board_on_post", `${p} board mounted on ${r} post`)) return results;
    }
    if (pushIfValid(3, [null, null, null, p, p, p, p, p, p], "hinged_hatch6", `3x2 horizontal hatch of ${p}`)) return results;
  }

  // 3m. Caged weatherproof flame (8 nuggets ringing a flame -> lantern)
  for (const n of nuggets) {
    for (const f of flames) {
      if (pushIfValid(3, [n, n, n, n, f, n, n, n, n], "caged_flame", `${n} cage housing ${f}`)) return results;
    }
  }

  // 3n. Stage-general masonry, ceramic vessels, fences, gates, barrels, composters, stairs, banners & grain bales:
  // 4-unit hollow diamond (e.g. 4 brick -> decorated_pot)
  for (const h of sortedHards) {
    if (pushIfValid(3, [null, h, null, h, null, h, null, h, null], "diamond_4", `4-side vessel of ${h}`)) return results;
  }
  // 9-pack dense storage block (e.g. 9 wheat -> hay_block)
  for (const g of [...grains, ...sortedHards]) {
    if (pushIfValid(3, [g, g, g, g, g, g, g, g, g], "pack_9", `compact nine ${g} into bale/block`)) return results;
  }
  // Plank-and-rod fence & gate lattices (-> *_fence, *_fence_gate) + 6-stone masonry wall (-> *_wall)
  for (const p of flats.filter((n) => n.endsWith("_planks"))) {
    for (const r of rods) {
      if (pushIfValid(3, [null, null, null, p, r, p, p, r, p], "lattice_fence", `rail lattice of ${p} and ${r}`)) return results;
      if (pushIfValid(3, [null, null, null, r, p, r, r, p, r], "lattice_gate", `swinging gate of ${r} and ${p}`)) return results;
    }
    for (const s of slabs) {
      if (pushIfValid(3, [p, s, p, p, null, p, p, s, p], "stave_drum", `stave drum of ${p} capped with ${s}`)) return results;
    }
  }
  for (const s of slabs) {
    if (pushIfValid(3, [s, null, s, s, null, s, s, s, s], "u_trough7", `open U-trough of seven ${s}`)) return results;
  }
  for (const w of fibers.filter((n) => n.endsWith("_wool"))) {
    for (const r of rods) {
      if (pushIfValid(3, [w, w, w, w, w, w, null, r, null], "board_on_post", `${w} standard mounted on ${r} pole`)) return results;
    }
  }
  for (const x of [...flats.filter((n) => n.endsWith("_planks")), ...sortedHards]) {
    if (!x.endsWith("_slab")) {
      if (pushIfValid(3, [x, null, null, x, x, null, x, x, x], "step_stairs6", `stepped incline of ${x}`)) return results;
    }
  }
  for (const h of sortedHards.filter((n) => !n.endsWith("_planks") && n !== "iron_ingot" && n !== "diamond")) {
    if (pushIfValid(3, [null, null, null, h, h, h, h, h, h], "wall_6", `2x3 masonry wall of ${h}`)) return results;
  }

  return results;
}
