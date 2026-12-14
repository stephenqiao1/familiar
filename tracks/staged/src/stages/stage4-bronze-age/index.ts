// Stage 4: Bronze Age — Pyrotechnology, Writing, Specialization & Early Cities.
// Complete 4-slice implementation: Civic `lectern` ledgers (`use_ledger`), voxel-diff public works
// (`build_public_work`), industrial fabrication (`fabricate`), comparative-advantage specialization
// (`economy`), and cross-biome outpost trade logistics (`haul_cargo`).

import type { StageDefinition } from "../types.js";
import { haulCargo } from "./cargo-routes.js";
import {
  describeSpecializationNote,
  inferComparativeAdvantage,
  stage4MarginalItemValue,
} from "./economy.js";
import { fabricate } from "./fabricate.js";
import {
  attachLedgerStore,
  loadCivicLedger,
  saveCivicLedger,
  stagedLedgerFile,
  useLedger,
  type CivicLedgerStore,
} from "./ledger.js";
import { buildPublicWork } from "./public-works.js";

export {
  authorizeGranaryDraw,
  describeSpecializationNote,
  inferComparativeAdvantage,
  settleLedgerOrder,
  stage4MarginalItemValue,
  STANDARD_COPPER_VALUES,
  standardCopperValueOf,
  type GranaryDrawAuthorization,
  type OccupationRole,
  type OrderSettlementResult,
  type SpecializationAssessment,
  type SpecializationInput,
} from "./economy.js";

export {
  BLAST_FURNACE_RECIPES,
  chooseFabricationPlan,
  fabricate,
  STONECUTTER_RECIPES,
  type BlastRecipe,
  type FabricationPlan,
  type IndustrialStationKind,
  type StonecutterRecipe,
} from "./fabricate.js";

export {
  cargoModeOfEntity,
  chooseCargoCarrier,
  haulCargo,
  resolveHaulPlan,
  type CargoCarrierChoice,
  type HaulPlan,
} from "./cargo-routes.js";

export {
  attachLedgerStore,
  createCivicLedgerStore,
  formatLedgerLine,
  ledgerStoreOf,
  loadCivicLedger,
  parseLedgerLine,
  parseLedgerPages,
  saveCivicLedger,
  serializeLedgerPages,
  stagedLedgerFile,
  useLedger,
  type CargoMode,
  type CivicLedgerStore,
  type LedgerCreditEntry,
  type LedgerEntry,
  type LedgerLawEntry,
  type LedgerOrderEntry,
  type LedgerPos,
  type LedgerRouteEntry,
  type LedgerTaskEntry,
  type PublicWorkKind,
  type SavedCivicLedger,
} from "./ledger.js";

export {
  blueprintFromLedgerTask,
  buildPublicWork,
  diffPublicWork,
  matchesPublicWorkRole,
  pickCarriedForPublicWorkRole,
  planCityWall,
  planHarborDock,
  planIrrigatedCanal,
  planPavedRoad,
  planRailLine,
  type PublicWorkBlueprint,
  type PublicWorkDiff,
  type PublicWorkRole,
  type PublicWorkTile,
} from "./public-works.js";

const ledgerByBotName = new Map<string, CivicLedgerStore>();

const BRONZE_AGE_STATIONS = new Set([
  "furnace",
  "blast_furnace",
  "stonecutter",
  "anvil",
  "chipped_anvil",
  "damaged_anvil",
  "smithing_table",
  "lectern",
]);

const BRONZE_AGE_ITEMS = new Set([
  "raw_iron",
  "iron_ingot",
  "raw_copper",
  "copper_ingot",
  "writable_book",
  "lectern",
  "blast_furnace",
  "stonecutter",
  "anvil",
  "smithing_table",
  "furnace",
]);

/**
 * Whether the settlement has reached the material/institutional threshold where Bronze Age
 * civic ledger & occupational specialization notes are meaningful (avoiding premature `t=0` role framing
 * while bots are still bare-handed or holding only Paleolithic wooden tools).
 */
export function isBronzeAgeReady(
  env: Parameters<NonNullable<StageDefinition["extendCtx"]>>[1],
  store: CivicLedgerStore,
): boolean {
  if (store.entries().length > 0) return true;
  const data = env.stateData();
  if (!data) return false;
  const inv = data.self.accessible ?? data.self.inventory ?? {};
  for (const [name, count] of Object.entries(inv)) {
    if (count <= 0) continue;
    if (BRONZE_AGE_ITEMS.has(name)) return true;
    if (/^(stone|iron|diamond|netherite)_(pickaxe|axe|sword|shovel|hoe)$/.test(name)) return true;
  }
  for (const b of data.nearby.blocks ?? []) {
    if (BRONZE_AGE_STATIONS.has(b.type)) return true;
  }
  return false;
}

function assessBotRole(store: CivicLedgerStore, env: Parameters<NonNullable<StageDefinition["extendCtx"]>>[1]) {
  const data = env.stateData();
  const inv = data?.self?.inventory ?? {};
  const accessibleFood = data?.self?.accessibleFoodItems ?? data?.self?.foodItems ?? 0;
  const isNight = Boolean(data?.time?.isNight);
  const nearbyHostiles = (data?.nearby?.mobs ?? []).filter((m) => m.hostile).length;
  return {
    accessibleFood,
    assessment: inferComparativeAdvantage({
      botName: env.botName,
      inventory: inv,
      accessibleFood,
      isNight,
      nearbyHostiles,
      ledger: store,
    }),
  };
}

export const STAGE4_BRONZE_AGE: StageDefinition = {
  stage: 4,
  slug: "stage4-bronze-age",
  era: "Stage 4: Bronze Age — Pyrotechnology, Writing, Specialization & Early Cities",
  summary:
    "Industrial pyrotechnology & masonry fabrication (blast_furnace, stonecutter, anvil, smithing_table), civic lectern ledgers (tasks, credits, async orders, trade routes, laws), voxel-diff public works, comparative-advantage specialization, and cross-biome chest_boat/chest_minecart/caravan freight.",
  status: "complete",
  stageSkills: [useLedger, buildPublicWork, fabricate, haulCargo],
  stagedLunarFusion: true,
  async extendCtx(ctx, env) {
    const store = await loadCivicLedger(stagedLedgerFile(env.botName));
    attachLedgerStore(ctx, store);
    ledgerByBotName.set(env.botName, store);

    const prevMarginal = ctx.marginalValueOf;
    ctx.marginalValueOf = (item: string) => {
      const base = prevMarginal ? prevMarginal(item) : 0.5;
      const { accessibleFood, assessment } = assessBotRole(store, env);
      return stage4MarginalItemValue(item, base, store, assessment.role, accessibleFood);
    };

    return () => saveCivicLedger(store, stagedLedgerFile(env.botName));
  },
  describeStageNotes(_ws, env) {
    const store = ledgerByBotName.get(env.botName);
    if (!store || !isBronzeAgeReady(env, store)) return [];
    const lines = store.describeForPlanner(env.botName);
    const { assessment } = assessBotRole(store, env);
    const specLine = describeSpecializationNote(assessment, store, env.botName);
    if (specLine) lines.push(specLine);
    return lines;
  },
};
