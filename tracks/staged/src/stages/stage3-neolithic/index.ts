// Stage 3: Neolithic — Permanent Architecture, Domestication, Ceramics/Textiles, Capital Rationing & Villages.
import { carriedCount } from "@familiar/minecraft";
import { buildEconomyContext } from "../stage2-upper-paleolithic/index.js";
import type { StageDefinition } from "../types.js";
import { constructBuilding, gradeSite } from "./architecture.js";
import { defaultCapitalReserve, stage3MarginalItemValue } from "./capital.js";
import { cultivate } from "./cultivate.js";
import { isProtectedBreedingAnimal, tendHerd } from "./husbandry.js";
import { chooseStage3PropertyInscription, maintainVillage, selectStage3ExchangeCandidate } from "./polity.js";

export {
  architecturalRolesOf,
  computeSiteGradePlan,
  constructBuilding,
  diffBuildingPlan,
  gradeSite,
  isPlacementSatisfied,
  pickCarriedForRole,
  planMultiRoomBuilding,
  type ArchitecturalRole,
  type BuildingRole,
  type MultiRoomBuildingPlan,
  type MultiRoomBuildingSpec,
  type PlannedPlacement,
  type SiteGradePlan,
} from "./architecture.js";

export {
  compactAndStoreGrainCapital,
  DEFAULT_SAPLING_RESERVE,
  DEFAULT_SEED_RESERVE,
  defaultCapitalReserve,
  stage3MarginalItemValue,
} from "./capital.js";

export {
  CROP_SPECS,
  cultivate,
  isHydratedSoilAt,
  isImmatureCropBlock,
  isMatureCropBlock,
  type CropSpec,
} from "./cultivate.js";

export {
  diffPastureEnclosure,
  DOMESTICABLE_SPECIES,
  fodderForSpecies,
  isInsidePasture,
  isProtectedBreedingAnimal,
  localSpeciesCount,
  MIN_BREEDING_HERD_FLOOR,
  planPastureEnclosure,
  tendHerd,
  type PasturePlan,
  type PastureTile,
} from "./husbandry.js";

export {
  chooseStage3PropertyInscription,
  classifyPropertyAt,
  diffVillagePalisade,
  evaluatePropertyNormAct,
  findDarkVillageSpots,
  findTrampledFarmlandSpots,
  hasCleanNormStanding,
  maintainVillage,
  planVillagePalisade,
  protestPropertyViolation,
  selectStage3ExchangeCandidate,
  type NormAuditResult,
  type ObservedPropertyEvent,
  type PalisadeTile,
  type PropertyRegime,
  type VillagePalisadePlan,
} from "./polity.js";

export const STAGE3_NEOLITHIC: StageDefinition = {
  stage: 3,
  slug: "stage3-neolithic",
  era: "Stage 3: Neolithic — Permanent Architecture, Domestication, Ceramics/Textiles, Capital Rationing & Villages",
  summary:
    "Cut-and-fill site grading, durable multi-room houses & communal granaries, irrigated crop cycles & composting, non-lethal livestock penning/breeding/shearing/milking, seed & breeding-stock capital protection, exogram property norms with restitution, and collective village defense.",
  status: "complete",
  stageSkills: [gradeSite, constructBuilding, cultivate, tendHerd, maintainVillage],
  stagedLunarFusion: true,
  extendCtx(ctx, env) {
    const prevInscription = ctx.inscriptionToLeave;
    const prevMarginal = ctx.marginalValueOf;
    const prevExchange = ctx.bestExchangeOffer;

    ctx.inscriptionToLeave = () => {
      const ec = buildEconomyContext(ctx, env);
      return (ec ? chooseStage3PropertyInscription(ec) : null) ?? prevInscription?.() ?? null;
    };
    ctx.marginalValueOf = (item: string) => {
      const base = prevMarginal ? prevMarginal(item) : 0.5;
      return stage3MarginalItemValue(item, base, carriedCount(ctx.bot, item));
    };
    ctx.bestExchangeOffer = () => {
      const base = prevExchange ? prevExchange() : null;
      return selectStage3ExchangeCandidate(base, env.bonds);
    };
    ctx.capitalReserve = (item: string) => defaultCapitalReserve(item);
    ctx.isProtectedLivestock = (entity) => isProtectedBreedingAnimal(ctx.bot, entity);
  },
};
