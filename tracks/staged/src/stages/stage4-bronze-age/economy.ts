// Stage 4 Pillar 4: Comparative-Advantage Economy, Standardized Unit-of-Account (`copper_ingot`),
// Asynchronous `CREDIT`/`ORDER` Ledger Settlement, Granary Ration Accounting, and Emergent Specialization.

import type { CivicLedgerStore, LedgerOrderEntry } from "./ledger.js";

export type OccupationRole = "farmer" | "smith" | "mason" | "watchman" | "merchant" | "generalist";

export interface SpecializationInput {
  botName: string;
  inventory: Record<string, number>;
  accessibleFood: number;
  isNight: boolean;
  nearbyHostiles: number;
  ledger: CivicLedgerStore;
  /** Optional learned proficiency score `[0..1]` per role from Striatum/Cerebellum experience. */
  proficiency?: Partial<Record<Exclude<OccupationRole, "generalist">, number>>;
}

export interface SpecializationAssessment {
  role: OccupationRole;
  scores: Record<Exclude<OccupationRole, "generalist">, number>;
  reason: string;
}

export interface OrderSettlementResult {
  settled: boolean;
  orderId: string;
  fulfiller: string;
  poster?: string;
  creditValue: number;
  fulfillerBalance?: number;
  reason?: string;
}

export interface GranaryDrawAuthorization {
  allowed: boolean;
  charged: number;
  balanceAfter: number;
  deficit: number;
  reason: string;
}

/** Standardized Bronze-Age unit-of-account prices in `copper_ingot` equivalents. */
export const STANDARD_COPPER_VALUES: Record<string, number> = {
  copper_ingot: 1,
  bread: 1,
  wheat: 0.5,
  hay_block: 4,
  coal: 1,
  charcoal: 1,
  stone_bricks: 0.25,
  stone_brick_slab: 0.25,
  bricks: 0.5,
  brick: 0.25,
  cut_copper: 1,
  decorated_pot: 2,
  iron_ingot: 3,
  gold_ingot: 4,
  iron_pickaxe: 10,
  iron_axe: 10,
  iron_sword: 7,
  iron_hoe: 7,
  shield: 5,
  crossbow: 8,
  iron_helmet: 15,
  iron_chestplate: 24,
  iron_leggings: 21,
  iron_boots: 12,
};

const MIN_SPECIALIZATION_SCORE = 0.45;
const GRANARY_SCARCITY_FLOOR = 8;

const FARM_ITEMS = new Set(["wheat", "wheat_seeds", "bread", "hay_block", "carrot", "potato", "beetroot", "bone_meal", "composter"]);
const SMITH_ITEMS = new Set(["raw_iron", "raw_copper", "raw_gold", "iron_ingot", "copper_ingot", "gold_ingot", "coal", "coal_block", "charcoal", "blast_furnace"]);
const MASON_ITEMS = new Set(["stone", "cobblestone", "stone_bricks", "stone_brick_slab", "bricks", "brick", "clay_ball", "mud_bricks", "cut_copper", "decorated_pot", "stonecutter"]);
const WATCHMAN_ITEMS = new Set(["shield", "crossbow", "bow", "arrow", "iron_sword", "iron_helmet", "iron_chestplate", "iron_leggings", "iron_boots"]);
const MERCHANT_ITEMS = new Set(["chest_minecart", "rail", "powered_rail", "lead", "saddle", "oak_chest_boat", "birch_chest_boat", "spruce_chest_boat", "jungle_chest_boat", "acacia_chest_boat", "dark_oak_chest_boat", "mangrove_chest_boat", "cherry_chest_boat", "bamboo_chest_raft"]);

function sumMatching(inv: Record<string, number>, pred: (name: string) => boolean): number {
  let total = 0;
  for (const [k, c] of Object.entries(inv)) {
    if (c > 0 && pred(k)) total += c;
  }
  return total;
}

/** Standardized unit-of-account value (in `copper_ingot`s) for `count` of `item`. */
export function standardCopperValueOf(item: string, count = 1): number {
  const unit = STANDARD_COPPER_VALUES[item] ?? 0.5;
  return Math.max(1, Math.round(unit * count * 100) / 100);
}

/**
 * Infers a bot's emergent full-time occupational specialty (`farmer`, `smith`, `mason`, `watchman`,
 * or `generalist`) purely from carried tools/inputs, learned proficiency, civic ledger demand,
 * and granary food scarcity — with zero hardcoded bot names.
 */
export function inferComparativeAdvantage(input: SpecializationInput): SpecializationAssessment {
  const { botName, inventory, accessibleFood, isNight, nearbyHostiles, ledger, proficiency } = input;

  const scores: Record<Exclude<OccupationRole, "generalist">, number> = {
    farmer: 0,
    smith: 0,
    mason: 0,
    watchman: 0,
    merchant: 0,
  };
  const reasons: Record<Exclude<OccupationRole, "generalist">, string[]> = {
    farmer: [],
    smith: [],
    mason: [],
    watchman: [],
    merchant: [],
  };

  // 1. Equipment & carried inputs
  if (sumMatching(inventory, (n) => n.endsWith("_hoe")) > 0) {
    scores.farmer += 0.45;
    reasons.farmer.push("hoe equipped");
  }
  if (sumMatching(inventory, (n) => FARM_ITEMS.has(n)) >= 4) {
    scores.farmer += 0.35;
    reasons.farmer.push("grain/seed stock");
  }

  if (sumMatching(inventory, (n) => n === "iron_pickaxe" || n === "diamond_pickaxe") > 0) {
    scores.smith += 0.5;
    reasons.smith.push("metal pickaxe");
  } else if (sumMatching(inventory, (n) => n === "stone_pickaxe") > 0) {
    scores.smith += 0.25;
  }
  if (sumMatching(inventory, (n) => SMITH_ITEMS.has(n)) >= 3) {
    scores.smith += 0.4;
    reasons.smith.push("ores/ingots/fuel");
  }

  if (sumMatching(inventory, (n) => MASON_ITEMS.has(n)) >= 8) {
    scores.mason += 0.45;
    reasons.mason.push("masonry stock");
  }

  const hasArmor = sumMatching(inventory, (n) => n.endsWith("_helmet") || n.endsWith("_chestplate") || n.endsWith("_leggings") || n.endsWith("_boots")) > 0;
  const hasWeapon = sumMatching(inventory, (n) => n === "iron_sword" || n === "diamond_sword" || n === "shield" || n === "crossbow") > 0;
  if (hasArmor) {
    scores.watchman += 0.45;
    reasons.watchman.push("armor");
  }
  if (hasWeapon) {
    scores.watchman += 0.4;
    reasons.watchman.push("combat kit");
  }

  if (sumMatching(inventory, (n) => MERCHANT_ITEMS.has(n) || n.endsWith("_chest_boat")) > 0) {
    scores.merchant += 0.55;
    reasons.merchant.push("freight carrier kit");
  }
  if (ledger.routes().length > 0) {
    scores.merchant += 0.35;
    reasons.merchant.push("active trade routes");
  }

  // 2. Learned Striatum/Cerebellum proficiency
  if (proficiency) {
    for (const r of ["farmer", "smith", "mason", "watchman", "merchant"] as const) {
      const p = proficiency[r] ?? 0;
      if (p > 0) {
        scores[r] += Math.min(0.6, p * 0.6);
        if (p >= 0.4) reasons[r].push("practiced skill");
      }
    }
  }

  // 3. Civic ledger demand signals (open TASKs and ORDERs)
  const openTasks = ledger.openTasks();
  for (const t of openTasks) {
    const claimedHere = t.claimedBy?.toLowerCase() === botName.toLowerCase();
    if (t.workKind === "wall" || t.workKind === "road" || t.workKind === "canal" || t.workKind === "dock") {
      scores.mason += claimedHere ? 0.5 : 0.25;
      reasons.mason.push(`open ${t.workKind} task`);
    }
    if (t.workKind === "rail") {
      scores.smith += claimedHere ? 0.4 : 0.2;
      reasons.smith.push("rail metallurgy demand");
    }
  }

  for (const o of ledger.openOrders()) {
    if (FARM_ITEMS.has(o.wantItem)) {
      scores.farmer += 0.3;
      reasons.farmer.push(`order for ${o.wantItem}`);
    }
    if (SMITH_ITEMS.has(o.wantItem) || o.wantItem.startsWith("iron_")) {
      scores.smith += 0.35;
      reasons.smith.push(`order for ${o.wantItem}`);
    }
    if (MASON_ITEMS.has(o.wantItem)) {
      scores.mason += 0.3;
      reasons.mason.push(`order for ${o.wantItem}`);
    }
  }

  // 4. Granary scarcity self-correction: if food reserves drop low, pull specialists back to farming!
  if (accessibleFood < GRANARY_SCARCITY_FLOOR) {
    const scarcityUrgency = 1.1 + 0.9 * (1 - Math.max(0, accessibleFood) / GRANARY_SCARCITY_FLOOR);
    scores.farmer += scarcityUrgency;
    reasons.farmer.push(`granary food scarcity (${Math.round(accessibleFood)} < ${GRANARY_SCARCITY_FLOOR})`);
  }

  // 5. Nighttime / threat watchman boost (only when carrying combat gear)
  if ((isNight || nearbyHostiles > 0) && (hasWeapon || hasArmor)) {
    scores.watchman += nearbyHostiles > 0 ? 0.7 : 0.35;
    reasons.watchman.push(nearbyHostiles > 0 ? "hostiles near town" : "night watch");
  }

  const ranked = (["farmer", "smith", "mason", "watchman", "merchant"] as const)
    .map((r) => ({ role: r, score: Math.round(scores[r] * 100) / 100 }))
    .sort((a, b) => b.score - a.score);

  const top = ranked[0]!;
  if (top.score < MIN_SPECIALIZATION_SCORE) {
    return {
      role: "generalist",
      scores,
      reason: "no dominant specialty yet; gather basics or consult civic ledger",
    };
  }

  return {
    role: top.role,
    scores,
    reason: [...new Set(reasons[top.role])].slice(0, 3).join(" + ") || top.role,
  };
}

/**
 * Wraps Stage 3's marginal item valuation with Bronze-Age ledger scarcity, standardized unit-of-account
 * (`copper_ingot`), occupational comparative advantage, and granary food scarcity self-correction.
 */
export function stage4MarginalItemValue(
  item: string,
  baseValue: number,
  ledger: CivicLedgerStore,
  role: OccupationRole,
  accessibleFood: number,
): number {
  let val = baseValue;

  // Standardized unit of account retains steady exchange liquidity
  if (item === "copper_ingot") {
    val = Math.max(val, 0.75);
  }

  // Granary food scarcity override ensures survival before specialization
  if (accessibleFood < GRANARY_SCARCITY_FLOOR && FARM_ITEMS.has(item)) {
    val = Math.max(val, 0.92);
  }

  // Civic ledger ORDER and TASK demand signals
  if (ledger.openOrders().some((o) => o.wantItem === item)) {
    val += 0.35;
  }
  if (ledger.openTasks().some((t) => t.material === item)) {
    val += 0.25;
  }

  // Occupational comparative advantage bias
  if (role === "farmer" && FARM_ITEMS.has(item)) val += 0.15;
  if (role === "smith" && SMITH_ITEMS.has(item)) val += 0.2;
  if (role === "mason" && MASON_ITEMS.has(item)) val += 0.2;
  if (role === "watchman" && WATCHMAN_ITEMS.has(item)) val += 0.2;
  if (role === "merchant" && (MERCHANT_ITEMS.has(item) || item.endsWith("_chest_boat") || ledger.routes().some((r) => r.cargoItem === item))) val += 0.2;

  return Math.min(1.5, Math.round(val * 1000) / 1000);
}

/**
 * Settles an open asynchronous `ORDER` on the civic ledger: marks the order `filled`,
 * credits `fulfillerName` in `copper_ingot` equivalents, and debits `order.poster`.
 */
export function settleLedgerOrder(
  ledger: CivicLedgerStore,
  orderId: string,
  fulfillerName: string,
): OrderSettlementResult {
  const order: LedgerOrderEntry | undefined = ledger.openOrders().find((o) => o.id === orderId);
  if (!order) {
    return {
      settled: false,
      orderId,
      fulfiller: fulfillerName,
      creditValue: 0,
      reason: `no open order "${orderId}" on civic ledger`,
    };
  }

  const creditValue = standardCopperValueOf(order.wantItem, order.wantCount);
  ledger.fillOrder(orderId);
  const fulfillerBalance = ledger.adjustCredit(fulfillerName, creditValue, "copper_ingot");
  if (order.poster.toLowerCase() !== fulfillerName.toLowerCase()) {
    ledger.adjustCredit(order.poster, -creditValue, "copper_ingot");
  }

  return {
    settled: true,
    orderId,
    fulfiller: fulfillerName,
    poster: order.poster,
    creditValue,
    fulfillerBalance,
  };
}

/**
 * Checks civic `LAW` entries before a bot draws rations from a sealed communal granary.
 * Enforces credit accounting when `LAW granary_chest requires_credit` is active (while preserving
 * emergency starvation survival at `food <= 4`).
 */
export function authorizeGranaryDraw(
  ledger: CivicLedgerStore,
  actor: string,
  itemCount: number,
  options: { unitCost?: number; currentFood?: number } = {},
): GranaryDrawAuthorization {
  const unitCost = options.unitCost ?? 1;
  const totalCost = Math.max(0, itemCount * unitCost);
  const balance = ledger.creditOf(actor);
  const requiresCredit = ledger
    .laws()
    .some((l) => l.subject.toLowerCase().includes("granary") && l.rule.toLowerCase().includes("credit"));

  if (!requiresCredit) {
    return {
      allowed: true,
      charged: 0,
      balanceAfter: balance,
      deficit: 0,
      reason: "no granary credit law in force",
    };
  }

  if (options.currentFood !== undefined && options.currentFood <= 4) {
    return {
      allowed: true,
      charged: 0,
      balanceAfter: balance,
      deficit: 0,
      reason: "emergency starvation relief exempt from granary credit",
    };
  }

  if (balance < totalCost) {
    return {
      allowed: false,
      charged: 0,
      balanceAfter: balance,
      deficit: Math.round((totalCost - balance) * 100) / 100,
      reason: `insufficient civic credit (${balance} < ${totalCost} copper_ingot) — fulfill a ledger task/order or deposit surplus first`,
    };
  }

  const balanceAfter = ledger.adjustCredit(actor, -totalCost, "copper_ingot");
  return {
    allowed: true,
    charged: totalCost,
    balanceAfter,
    deficit: 0,
    reason: `authorized granary draw (-${totalCost} copper_ingot, remaining ${balanceAfter})`,
  };
}

/** Formats a concise 1-line Prefrontal briefing of the bot's emergent occupational role. */
export function describeSpecializationNote(
  assessment: SpecializationAssessment,
  ledger: CivicLedgerStore,
  botName: string,
): string | null {
  if (assessment.role === "generalist") return null;
  const credit = ledger.creditOf(botName);
  const guidance: Record<Exclude<OccupationRole, "generalist">, string> = {
    farmer: "prioritize cultivate/harvesting crops and banking bread/hay_block into the granary",
    smith: "prioritize mining ores and using fabricate at blast_furnace/anvil; draw bread from the granary with civic credit",
    mason: "prioritize cutting masonry via fabricate at stonecutter and advancing build_public_work shifts",
    watchman: "prioritize patrolling town walls/gates and defending citizens while holding back flee",
    merchant: "prioritize running haul_cargo freight between linked settlements via chest_boat, chest_minecart, or pack caravan",
  };
  return `Occupational specialty: ${assessment.role} (${assessment.reason}; credit ${credit >= 0 ? "+" : ""}${credit} copper_ingot) — ${guidance[assessment.role]}.`;
}
