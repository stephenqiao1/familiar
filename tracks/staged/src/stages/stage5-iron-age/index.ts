// Stage 5: Iron Age & Classical Antiquity — Abundant Metal, Engineering & Civic Law.
// Complete 5-pillar implementation:
//   1. Iron & steel smithing (`forge_steel`): abundant `blast_furnace` iron, `water_cauldron` quenching,
//      `anvil` tempering, everyday iron hardware (plows, hoppers, buckets, shears, pistons, rails), & panoply.
//   2. Classical mechanics & 3D construction (`engineer_monument`): hydraulic `*_concrete` hydration,
//      arched aqueducts, hemispherical Pantheon domes, Pharos lighthouses, and `hopper`/`piston` machines.
//   3. Alphabetic literacy & Academy libraries (`consult_academy`): compositional treatises shelved in
//      `chiseled_bookshelf` blocks transferring `RecipeBook`, `ThermalBook`, and deductive geometric BOMs.
//   4. Liquid coined markets (`trade_agora`): tri-metallic bearer coinage (`chalkous`/`obol`/`stater`/`tetradrachm`),
//      `barrel` Agora market stalls, and collateralized commercial contracts.
//   5. Scalable civic institutions (`convene_assembly`): `bell`-summoned assemblies, formal statutes
//      (`LEX_AGORA`, `LEX_AQUEDUCT`, `LEX_PAX`, `LEX_AERARIUM`), restitutive coin fines, and federated `*_banner` citizenship.

import type { ExchangeCandidate, MinecraftCtx } from "@familiar/minecraft";
import type { StageDefinition } from "../types.js";
import {
  academyLibraryOf,
  attachAcademyLibrary,
  consultAcademy,
  createAcademyLibraryStore,
  deduceGeometricTreatise,
  formatTreatiseLine,
  loadAcademyLibrary,
  parseTreatiseLine,
  parseTreatisePages,
  planConsultAcademy,
  saveAcademyLibrary,
  serializeTreatisePages,
  stagedAcademyFile,
  type AcademyActionPlan,
  type AcademyLibraryStore,
  type AcademyTreatise,
  type SavedAcademyLibrary,
} from "./academy.js";
import {
  AGORA_BASE_PRICES_CHALKOI,
  agoraMarketOf,
  attachAgoraMarket,
  carriedCoinWealthChalkoi,
  COIN_DENOMINATIONS_CHALKOI,
  coinValueChalkoi,
  createAgoraMarketStore,
  formatCoinAmount,
  isCoinItem,
  loadAgoraMarket,
  planTradeAgora,
  quoteAgoraPriceChalkoi,
  saveAgoraMarket,
  selectCoinPayment,
  stagedAgoraFile,
  tradeAgora,
  type AgoraContract,
  type AgoraListing,
  type AgoraMarketStore,
  type AgoraPos,
  type AgoraTradePlan,
  type CoinPaymentSelection,
  type ContractAuditDefault,
  type SavedAgoraMarket,
} from "./agora-market.js";
import {
  attachCivicPolis,
  civicPolisOf,
  conveneAssembly,
  createCivicPolisStore,
  FOUNDATIONAL_STATUTES,
  isBannerItemName,
  loadCivicPolis,
  planConveneAssembly,
  saveCivicPolis,
  stagedPolisFile,
  type AssemblyActionPlan,
  type CivicPolisStore,
  type CivicStatute,
  type LegalDispute,
  type SavedCivicPolis,
  type StatuteCode,
  type ViolationKind,
} from "./civic-law.js";
import {
  attachClassicalRegistry,
  computeClassicalBillOfMaterials,
  diffClassicalWork,
  engineerMonument,
  isConcretePowderBlock,
  isHydraulicConcreteBlock,
  matchesClassicalRole,
  pickItemForClassicalRole,
  planArchedAqueduct,
  planClassicalDome,
  planClassicalMechanism,
  planEngineerMonument,
  planPharosLighthouse,
  type ClassicalBlueprint,
  type ClassicalRegistryPort,
  type ClassicalTile,
  type ClassicalTileRole,
  type ClassicalWorkDiff,
  type ClassicalWorkKind,
  type EngineeringActionPlan,
} from "./engineering.js";
import {
  forgeSteel,
  IRON_HARDWARE_CATALOG,
  IRON_SMELT_INPUTS,
  planForgeSteel,
  resetQuenchedGear,
  STEEL_FOUNDRY_FUELS,
  type IronHardwareSpec,
  type SteelSmithingPlan,
} from "./steel-smithing.js";

export {
  academyLibraryOf,
  AGORA_BASE_PRICES_CHALKOI,
  agoraMarketOf,
  attachAcademyLibrary,
  attachAgoraMarket,
  attachCivicPolis,
  attachClassicalRegistry,
  carriedCoinWealthChalkoi,
  civicPolisOf,
  COIN_DENOMINATIONS_CHALKOI,
  coinValueChalkoi,
  computeClassicalBillOfMaterials,
  consultAcademy,
  conveneAssembly,
  createAcademyLibraryStore,
  createAgoraMarketStore,
  createCivicPolisStore,
  deduceGeometricTreatise,
  diffClassicalWork,
  engineerMonument,
  forgeSteel,
  formatCoinAmount,
  formatTreatiseLine,
  FOUNDATIONAL_STATUTES,
  IRON_HARDWARE_CATALOG,
  IRON_SMELT_INPUTS,
  isBannerItemName,
  isCoinItem,
  isConcretePowderBlock,
  isHydraulicConcreteBlock,
  loadAcademyLibrary,
  loadAgoraMarket,
  loadCivicPolis,
  matchesClassicalRole,
  parseTreatiseLine,
  parseTreatisePages,
  pickItemForClassicalRole,
  planArchedAqueduct,
  planClassicalDome,
  planClassicalMechanism,
  planConsultAcademy,
  planConveneAssembly,
  planEngineerMonument,
  planForgeSteel,
  planPharosLighthouse,
  planTradeAgora,
  quoteAgoraPriceChalkoi,
  resetQuenchedGear,
  saveAcademyLibrary,
  saveAgoraMarket,
  saveCivicPolis,
  selectCoinPayment,
  serializeTreatisePages,
  stagedAcademyFile,
  stagedAgoraFile,
  stagedPolisFile,
  STEEL_FOUNDRY_FUELS,
  tradeAgora,
  type AcademyActionPlan,
  type AcademyLibraryStore,
  type AcademyTreatise,
  type AgoraContract,
  type AgoraListing,
  type AgoraMarketStore,
  type AgoraPos,
  type AgoraTradePlan,
  type AssemblyActionPlan,
  type CivicPolisStore,
  type CivicStatute,
  type ClassicalBlueprint,
  type ClassicalRegistryPort,
  type ClassicalTile,
  type ClassicalTileRole,
  type ClassicalWorkDiff,
  type ClassicalWorkKind,
  type CoinPaymentSelection,
  type ContractAuditDefault,
  type EngineeringActionPlan,
  type IronHardwareSpec,
  type LegalDispute,
  type SavedAcademyLibrary,
  type SavedAgoraMarket,
  type SavedCivicPolis,
  type StatuteCode,
  type SteelSmithingPlan,
  type ViolationKind,
};

interface Stage5Stores {
  academy: AcademyLibraryStore;
  agora: AgoraMarketStore;
  polis: CivicPolisStore;
  ctx: MinecraftCtx;
}

const stage5ByBotName = new Map<string, Stage5Stores>();

const IRON_AGE_STATIONS = new Set([
  "blast_furnace",
  "anvil",
  "chipped_anvil",
  "damaged_anvil",
  "water_cauldron",
  "cauldron",
  "grindstone",
  "chiseled_bookshelf",
  "bell",
  "hopper",
  "piston",
  "sticky_piston",
]);

const IRON_AGE_ITEMS = new Set([
  "raw_iron",
  "iron_ingot",
  "iron_nugget",
  "gold_nugget",
  "gold_ingot",
  "emerald",
  "hopper",
  "cauldron",
  "bucket",
  "water_bucket",
  "shears",
  "piston",
  "sticky_piston",
  "chiseled_bookshelf",
  "writable_book",
  "written_book",
  "bell",
  "daylight_detector",
  "redstone_lamp",
]);

/**
 * Material & institutional readiness gate for Stage 5 notes: stays quiet while bots are still
 * in early stone-tool survival, activating once iron metallurgy, coinage, concrete, Academy shelves,
 * forum bells, or Stage 5 civic records exist.
 */
export function isIronAgeReady(
  env: Parameters<NonNullable<StageDefinition["extendCtx"]>>[1],
  stores: Pick<Stage5Stores, "academy" | "agora" | "polis">,
): boolean {
  if (
    stores.academy.treatises().length > 0 ||
    stores.agora.listings().length > 0 ||
    stores.agora.contracts().length > 0 ||
    stores.polis.statutes().length > 0
  ) {
    return true;
  }
  const data = env.stateData();
  if (!data) return false;
  const inv = data.self.accessible ?? data.self.inventory ?? {};
  for (const [name, count] of Object.entries(inv)) {
    if (count <= 0) continue;
    if (IRON_AGE_ITEMS.has(name)) return true;
    if (name.startsWith("iron_") || isHydraulicConcreteBlock(name) || isConcretePowderBlock(name)) return true;
  }
  for (const b of data.nearby.blocks ?? []) {
    if (IRON_AGE_STATIONS.has(b.type) || isHydraulicConcreteBlock(b.type)) return true;
  }
  return false;
}

/**
 * Stage 5 marginal utility pricing:
 * - Bearer coins (`iron_nugget`, `gold_nugget`, `gold_ingot`, `emerald`) carry liquid purchasing-power floors.
 * - Active commercial contract deliverables (`promisor === botName`) jump to top priority before deadline.
 * - Iron hardware, hydraulic concrete, and literacy volumes (`writable_book`, `chiseled_bookshelf`) gain infrastructural value.
 */
export function stage5MarginalItemValue(
  item: string,
  baseValue: number,
  inventory: Record<string, number>,
  agora: AgoraMarketStore,
  polis: CivicPolisStore,
  botName: string,
): number {
  let val = baseValue;

  // 1. Liquid coined money utility (diminishing slightly only once purse exceeds 2 staters = 72 chalkoi)
  if (isCoinItem(item)) {
    const purse = carriedCoinWealthChalkoi(inventory);
    const liquidityScale = purse < 36 ? 0.65 : purse < 108 ? 0.5 : 0.35;
    val = Math.max(val, Math.min(0.9, liquidityScale + Math.min(0.25, coinValueChalkoi(item) / 144)));
  }

  // 2. Enforceable contract obligation boost
  for (const c of agora.contracts()) {
    if (c.status === "open" && c.promisor === botName && c.deliverItem === item) {
      if ((inventory[item] ?? 0) < c.deliverCount) {
        val = Math.max(val, 0.92);
      }
    }
  }

  // 3. Restitutive fine need: coins become critical if respondent owes an open legal fine
  if (isCoinItem(item) && !polis.hasCleanLegalStanding(botName)) {
    val = Math.max(val, 0.88);
  }

  // 4. Iron hardware, hydraulic concrete & Academy literacy capital
  if (item === "iron_ingot" || item === "raw_iron") {
    val = Math.max(val, (inventory.iron_ingot ?? 0) < 16 ? 0.78 : 0.55);
  } else if (item === "hopper" || item === "cauldron" || item === "piston" || item === "chiseled_bookshelf") {
    val = Math.max(val, (inventory[item] ?? 0) < 2 ? 0.72 : 0.45);
  } else if (item === "writable_book" || item === "written_book" || item === "book") {
    val = Math.max(val, (inventory[item] ?? 0) < 3 ? 0.68 : 0.4);
  } else if (isHydraulicConcreteBlock(item) || isConcretePowderBlock(item)) {
    val = Math.max(val, 0.58);
  }

  return Math.min(1, Math.max(0, val));
}

/**
 * Impersonal coin-settled peer exchange: enables spot trades with strangers who share
 * federated Polis citizenship (or when paying in bearer coins) even without prior oxytocin bonding.
 */
export function selectStage5CoinExchange(
  ctx: MinecraftCtx,
  botName: string,
  polis: CivicPolisStore,
  priorOffer: ExchangeCandidate | null,
): ExchangeCandidate | null {
  if (priorOffer) return priorOffer;
  const inv: Record<string, number> = {};
  for (const i of ctx.bot.inventory.items()) inv[i.name] = (inv[i.name] ?? 0) + i.count;
  const carriedNames = Object.keys(inv);
  if (!polis.isFederatedCitizen(botName, carriedNames)) return null;

  // If hungry and carrying liquid coins near another federated citizen, offer coin payment for rations!
  if (ctx.bot.food < 15 && carriedCoinWealthChalkoi(inv) >= 3) {
    const peers = Object.values(ctx.bot.entities ?? {}).filter(
      (e) =>
        e &&
        e.type === "player" &&
        e.username &&
        e.username !== botName &&
        e.position.distanceTo(ctx.bot.entity.position) <= 16 &&
        polis.isFederatedCitizen(e.username),
    );
    const partner = peers[0];
    if (partner?.username) {
      const payment = selectCoinPayment(inv, 4);
      const coinName = payment ? Object.keys(payment.coins)[0] : undefined;
      if (coinName && payment) {
        return {
          partnerName: partner.username,
          giveItem: coinName,
          giveCount: payment.coins[coinName]!,
          wantItem: "bread",
          trustedCredit: true, // Backed by bearer coin + LEX_AGORA law rather than personal hearth kinship!
          netGain: 0.45,
        };
      }
    }
  }
  return null;
}

export const STAGE5_IRON_AGE: StageDefinition = {
  stage: 5,
  slug: "stage5-iron-age",
  era: "Stage 5: Iron Age & Classical Antiquity — Abundant Metal, Engineering & Civic Law",
  summary:
    "Abundant iron & steel smithing (blast_furnace + hopper foundries, water_cauldron quenching, anvil tempering, plows, hardware, panoply), classical 3D engineering (hydraulic concrete, arched aqueducts, domes, Pharos lighthouses, piston/hopper machines), chiseled_bookshelf Academy libraries, tri-metallic coined Agora markets & contracts, and bell-convened civic law & federated banner citizenship.",
  status: "complete",
  stageSkills: [forgeSteel, engineerMonument, consultAcademy, tradeAgora, conveneAssembly],
  stagedLunarFusion: true,

  async extendCtx(ctx, env) {
    const [academy, agora, polis] = await Promise.all([
      loadAcademyLibrary(),
      loadAgoraMarket(),
      loadCivicPolis(),
    ]);
    attachAcademyLibrary(ctx, academy, env.botName);
    attachAgoraMarket(ctx, agora, env.botName);
    attachCivicPolis(ctx, polis, env.botName);
    stage5ByBotName.set(env.botName, { academy, agora, polis, ctx });

    const prevMarginal = ctx.marginalValueOf;
    ctx.marginalValueOf = (item: string) => {
      const base = prevMarginal ? prevMarginal(item) : 0.5;
      const inv = env.stateData()?.self?.inventory ?? {};
      return stage5MarginalItemValue(item, base, inv, agora, polis, env.botName);
    };

    const prevExchange = ctx.bestExchangeOffer;
    ctx.bestExchangeOffer = () => {
      const prior = prevExchange ? prevExchange() : null;
      return selectStage5CoinExchange(ctx, env.botName, polis, prior);
    };

    return async () => {
      await Promise.all([
        saveAcademyLibrary(academy),
        saveAgoraMarket(agora),
        saveCivicPolis(polis),
      ]);
    };
  },

  describeStageNotes(_ws, env) {
    const stores = stage5ByBotName.get(env.botName);
    if (!stores || !isIronAgeReady(env, stores)) return [];

    // Automatically refer any newly defaulted contracts to formal LEX_AGORA legal adjudication
    const dayCount = env.stateData()?.time?.dayCount ?? 0;
    for (const def of stores.agora.auditDeadlines(dayCount)) {
      stores.polis.fileDispute({
        kind: "contract_default",
        statute: "LEX_AGORA",
        respondent: def.contract.promisor,
        claimant: def.contract.promisee,
        detail: `defaulted on contract ${def.contract.id} (${def.contract.deliverCount}x ${def.contract.deliverItem})`,
      });
    }

    const inv = env.stateData()?.self?.inventory ?? {};
    const purse = carriedCoinWealthChalkoi(inv);
    const lines: string[] = [];

    const academyLine = stores.academy.describeForPlanner(stores.ctx);
    if (academyLine) lines.push(academyLine);
    lines.push(...stores.agora.describeForPlanner(env.botName, purse));
    lines.push(...stores.polis.describeForPlanner(env.botName, Object.keys(inv)));
    return lines;
  },
};
