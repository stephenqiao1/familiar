import { definePlannedSkill, type Skill } from "@familiar/contracts";
import type { Bot } from "mineflayer";
import type { Vec3 } from "vec3";
import { sleepFor } from "../abort.js";
import { countByName } from "../encode/encode-self.js";
import { isTreeLog } from "../encode/scan-useful-blocks.js";
import type { Block } from "../mc-types.js";
import { findPlacementSpot } from "../placement.js";
import { REACH } from "../primitives/aim.js";
import { doClose } from "../primitives/close.js";
import { doPlaceNearby } from "../primitives/place-block.js";
import {
  countWindowInventory,
  doCraftKnownGrid,
  doOpenCraftingTable,
  doProbeCraftingGrid,
  syncPlayerInventory,
} from "../primitives/tinker-grid.js";
import { watched } from "../primitives/watch.js";
import { ingredientsOfGrid, instantiateRecipeGrid, type RecipeBook } from "../recipe-book.js";
import type { MinecraftCtx } from "../skill-context.js";
import { generateTinkerHypotheses, type TinkerHypothesis } from "../tinker-templates.js";
import { rememberedCraftingTable, rememberCraftingTable } from "./craft-item.js";
import { carriedCount, isPerceivedBlockPos, scanMatchingBlocks } from "./survival-helpers.js";

const TABLE_RADIUS = 16;
const TABLE_WALK_RANGE = 3;
const MAX_PROBES_PER_RUN = 8;
const MAX_DISCOVERIES_PER_RUN = 3;

function nearestTablePos(bot: Bot): Vec3 | null {
  const hits = scanMatchingBlocks(bot, (n) => n === "crafting_table", TABLE_RADIUS, 32);
  const seen = hits.find((pos) => isPerceivedBlockPos(bot, pos)) ?? null;
  if (seen) {
    rememberCraftingTable(bot, seen);
    return seen;
  }
  return rememberedCraftingTable(bot);
}

function tableBlockInReach(bot: Bot): Block | null {
  const eyes = bot.entity.position.offset(0, bot.entity.height ?? 1.62, 0);
  const hits = scanMatchingBlocks(bot, (n) => n === "crafting_table", REACH + 1, 16);
  for (const pos of hits) {
    if (eyes.distanceTo(pos.offset(0.5, 0.5, 0.5)) <= REACH + 0.5) {
      const b = bot.blockAt(pos);
      if (b?.name === "crafting_table") return b;
    }
  }
  return null;
}

/**
 * Simulates preparing already-discovered basic intermediates (`*_planks`, `stick`, `crafting_table`)
 * so `canRun` knows whether tinkering is productive with raw logs in pockets.
 */
function previewTinkerState(bot: Bot, book: RecipeBook): {
  virtualInv: Record<string, number>;
  canHaveTable3x3: boolean;
  prepPlankGrids: (string | null)[][];
  prepStickGrid: (string | null)[] | null;
  prepTableGrid: (string | null)[] | null;
} {
  const inv = { ...countByName(bot.inventory.items()) };
  const nearTable = nearestTablePos(bot) !== null;
  const canPlace = findPlacementSpot(bot, false) !== null;
  const prepPlankGrids: (string | null)[][] = [];
  let prepStickGrid: (string | null)[] | null = null;
  let prepTableGrid: (string | null)[] | null = null;

  const applyGrid = (grid: readonly (string | null)[], output: string, makes: number) => {
    for (const [k, c] of Object.entries(ingredientsOfGrid(grid))) {
      inv[k] = (inv[k] ?? 0) - c;
    }
    inv[output] = (inv[output] ?? 0) + makes;
  };

  // If carrying raw logs and we ALREADY discovered a matching log -> planks recipe, split up to 2 logs if low on planks.
  const totalPlanks = () => Object.entries(inv).reduce((s, [n, c]) => (n.endsWith("_planks") ? s + c : s), 0);
  if (totalPlanks() < 6) {
    for (const r of book.list()) {
      if (!r.output.endsWith("_planks") || r.size !== 2) continue;
      let converted = false;
      for (let b = 0; b < 2; b++) {
        const g = instantiateRecipeGrid(r, inv);
        if (!g || !g.some((c) => c !== null && isTreeLog(c))) break;
        applyGrid(g, r.output, r.makes);
        prepPlankGrids.push(g);
        converted = true;
      }
      if (converted) break;
    }
  }

  // If we ALREADY discovered `stick` (in any wood species) and have < 2 sticks + >= 4 planks, make 1 batch of sticks.
  const stickRecipe = book.get("stick");
  if (stickRecipe && stickRecipe.size === 2 && (inv.stick ?? 0) < 2 && totalPlanks() >= 4) {
    const sGrid = instantiateRecipeGrid(stickRecipe, inv);
    if (sGrid) {
      applyGrid(sGrid, "stick", stickRecipe.makes);
      prepStickGrid = sGrid;
    }
  }

  // Can we access a 3x3 crafting_table (nearby, carried, or craftable via any carried `*_planks` using our discovered crafting_table recipe)?
  let canHaveTable3x3 = nearTable || ((inv.crafting_table ?? 0) >= 1 && canPlace);
  const tableRecipe = book.get("crafting_table");
  if (!canHaveTable3x3 && canPlace && tableRecipe && tableRecipe.size === 2) {
    const tGrid = instantiateRecipeGrid(tableRecipe, inv);
    if (tGrid) {
      applyGrid(tGrid, "crafting_table", tableRecipe.makes);
      inv.crafting_table = (inv.crafting_table ?? 0) - 1;
      canHaveTable3x3 = true;
      prepTableGrid = tGrid;
    }
  }

  return { virtualInv: inv, canHaveTable3x3, prepPlankGrids, prepStickGrid, prepTableGrid };
}

function nextHypothesesNow(bot: Bot, book: RecipeBook): TinkerHypothesis[] {
  const realInv = countByName(bot.inventory.items());
  const nearTable = nearestTablePos(bot) !== null || (carriedCount(bot, "crafting_table") >= 1 && findPlacementSpot(bot, false) !== null);
  const direct = generateTinkerHypotheses(realInv, book, nearTable, 4);
  if (direct.length > 0) return direct;

  const preview = previewTinkerState(bot, book);
  return generateTinkerHypotheses(preview.virtualInv, book, preview.canHaveTable3x3, 4);
}

interface TinkerWorkPlan {
  book: RecipeBook;
  initialHypotheses: TinkerHypothesis[];
}

function planTinker(ctx: MinecraftCtx): TinkerWorkPlan | null {
  if (!ctx.recipes) return null;
  const initialHypotheses = nextHypothesesNow(ctx.bot, ctx.recipes);
  if (initialHypotheses.length === 0) return null;
  return { book: ctx.recipes, initialHypotheses };
}

/**
 * Physically experiments with symmetric item arrangements on the 2x2 hand grid or a 3x3 crafting_table
 * to discover new recipes from scratch, recording every discovery (and failed attempt) in `ctx.recipes`.
 * Built with `definePlannedSkill` so `canRun` and `execute` share one planner (`planTinker`).
 */
export const tinker: Skill<MinecraftCtx> = definePlannedSkill<MinecraftCtx, TinkerWorkPlan>({
  name: "tinker",
  description: "Experiment with carried materials on your hands or a crafting_table to discover new tool, torch, and workstation recipes.",
  parts: ["legs", "hands", "head"],
  demanding: true,
  emptyReason: "no untried configurations for carried materials",

  plan: planTinker,

  async execute(ctx, work, _target, signal) {
    const { bot } = ctx;
    const book = work.book;

    const discovered: string[] = [];
    let tried = 0;
    let pathBlockedReason: string | null = null;

    try {
      for (let step = 0; step < MAX_PROBES_PER_RUN && discovered.length < MAX_DISCOVERIES_PER_RUN; step++) {
        if (signal.aborted) return { status: "interrupted", changes: { discovered, tried } };

        const realInv = countByName(bot.inventory.items());
        const nearPos = nearestTablePos(bot);
        const hasImmediateTable = nearPos !== null;
        let hyps = generateTinkerHypotheses(realInv, book, hasImmediateTable, 2);

        // If no immediate hypothesis with raw inventory, prepare known plank/stick/table intermediates!
        if (hyps.length === 0) {
          const preview = previewTinkerState(bot, book);
          const plannedHyps = generateTinkerHypotheses(preview.virtualInv, book, preview.canHaveTable3x3, 2);
          if (plannedHyps.length === 0) break;

          for (const pGrid of preview.prepPlankGrids) {
            await watched(bot, "craft", {}, () => doCraftKnownGrid(bot, 2, pGrid, null, signal), signal);
          }
          if (preview.prepStickGrid) {
            await watched(bot, "craft", {}, () => doCraftKnownGrid(bot, 2, preview.prepStickGrid!, null, signal), signal);
          }
          if (preview.prepTableGrid && carriedCount(bot, "crafting_table") < 1) {
            await watched(bot, "craft", {}, () => doCraftKnownGrid(bot, 2, preview.prepTableGrid!, null, signal), signal);
          }
          if (
            plannedHyps[0]?.size === 3 &&
            nearestTablePos(bot) === null &&
            carriedCount(bot, "crafting_table") >= 1 &&
            findPlacementSpot(bot, false) !== null
          ) {
            const tableItem = bot.inventory.items().find((i) => i.name === "crafting_table");
            if (tableItem) {
              const placed = await watched(bot, "place_block", {}, () => doPlaceNearby(bot, tableItem, false), signal);
              rememberCraftingTable(bot, placed);
              ctx.base.camp ??= placed;
              await sleepFor(150, signal).catch(() => {});
            }
          }

          const updatedInv = countByName(bot.inventory.items());
          hyps = generateTinkerHypotheses(updatedInv, book, nearestTablePos(bot) !== null, 2);
          if (hyps.length === 0) break;
        }

        const hyp = hyps[0]!;
        if (hyp.size === 2) {
          const probe = await doProbeCraftingGrid(bot, 2, hyp.grid, null, true);
          tried++;
          if (probe.output) {
            const isNew = book.record({
              output: probe.output,
              makes: probe.makes,
              size: 2,
              grid: hyp.grid,
              template: hyp.template,
              learnedBy: "tinker",
              discoveredAt: Date.now(),
            });
            if (isNew) {
              discovered.push(probe.output);
              ctx.log(`tinker: EUREKA! Discovered 2x2 recipe for ${probe.output} (x${probe.makes}) via ${hyp.reason}`);
            }
          } else {
            book.markTried(2, hyp.grid);
          }
        } else {
          // 3x3 hypothesis: walk to crafting_table (or place carried one) and probe!
          let tableBlock = tableBlockInReach(bot);
          if (!tableBlock) {
            const tPos = nearestTablePos(bot);
            if (tPos) {
              const walk = await ctx.locomotion.goTo(tPos, { range: TABLE_WALK_RANGE }, signal);
              if (signal.aborted) return { status: "interrupted", changes: { discovered, tried } };
              if (walk.status === "done") tableBlock = tableBlockInReach(bot) ?? bot.blockAt(tPos);
              else pathBlockedReason = walk.reason ?? "No path to the goal!";
            } else if (carriedCount(bot, "crafting_table") >= 1 && findPlacementSpot(bot, false) !== null) {
              const tableItem = bot.inventory.items().find((i) => i.name === "crafting_table")!;
              const placed = await watched(bot, "place_block", {}, () => doPlaceNearby(bot, tableItem, false), signal);
              rememberCraftingTable(bot, placed);
              ctx.base.camp ??= placed;
              await sleepFor(150, signal).catch(() => {});
              tableBlock = bot.blockAt(placed) ?? tableBlockInReach(bot);
            }
          }
          if (!tableBlock || tableBlock.name !== "crafting_table") break;

          const win = await watched(bot, "open", { block: tableBlock.position }, () => doOpenCraftingTable(bot, tableBlock, signal), signal);
          if (!win) return { status: "interrupted", changes: { discovered, tried } };
          try {
            // While the 3x3 window is open, run up to 3 consecutive 3x3 probes without reopening!
            for (let sub = 0; sub < 3 && step + sub < MAX_PROBES_PER_RUN && discovered.length < MAX_DISCOVERIES_PER_RUN; sub++) {
              if (signal.aborted) break;
              const liveInv = countWindowInventory(bot, win);
              const next3 = sub === 0 ? hyp : generateTinkerHypotheses(liveInv, book, true, 1).find((h) => h.size === 3);
              if (!next3) break;
              if (sub > 0) step++;

              const probe = await doProbeCraftingGrid(bot, 3, next3.grid, win, true);
              tried++;
              if (probe.output) {
                const isNew = book.record({
                  output: probe.output,
                  makes: probe.makes,
                  size: 3,
                  grid: next3.grid,
                  template: next3.template,
                  learnedBy: "tinker",
                  discoveredAt: Date.now(),
                });
                if (isNew) {
                  discovered.push(probe.output);
                  ctx.log(`tinker: EUREKA! Discovered 3x3 recipe for ${probe.output} (x${probe.makes}) via ${next3.reason}`);
                }
              } else {
                book.markTried(3, next3.grid);
              }
            }
          } finally {
            await watched(bot, "close", {}, () => doClose(bot)).catch(() => {});
            await syncPlayerInventory(bot).catch(() => {});
          }
        }
      }

      if (bot.currentWindow) await doClose(bot).catch(() => {});
      return tried > 0
        ? { status: "done", changes: { discovered, tried } }
        : { status: "failed", reason: pathBlockedReason ?? "no untried configurations for carried materials" };
    } catch (error) {
      if (bot.currentWindow) await doClose(bot).catch(() => {});
      if (signal.aborted) return { status: "interrupted", changes: { discovered, tried } };
      return { status: "failed", reason: error instanceof Error ? error.message : String(error) };
    }
  },
});
