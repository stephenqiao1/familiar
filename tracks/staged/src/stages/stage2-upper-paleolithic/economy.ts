// General Marginal-Utility Economy, Exogram Selection & Fission–Fusion Band Dynamics (`@familiar/minecraft-brain`).
// Notice: NO hardcoded per-pair trade ratios exist here — every item's value `V_self(item)` is derived
// dynamically from scarcity (`1 / (1 + accessible / scale)`), active bodily/climate/tool needs, planner
// `wants()`, open promise `obligations`, and discovered `RecipeBook` / `ThermalBook` dependencies.

import type { ItemWant } from "@familiar/contracts";
import type { MapStore } from "@familiar/memory";
import {
  isInterchangeableIngredient,
  type ExchangeCandidate,
  type InscriptionCandidate,
  type MinecraftStateData,
  type RecipeBook,
  type ThermalBook,
} from "@familiar/minecraft";
import { isPerceived } from "@familiar/minecraft-brain";
import { TRUSTED_THRESHOLD, type BondStore } from "@familiar/neuromodulators";
import { formatDisplacedOffset, normalizeKindToWord, tokenizeSpeech } from "@familiar/region-language";
import type { DelayedSiteStore } from "./delayed-sites.js";

export interface EconomyContext {
  data: MinecraftStateData;
  selfName: string;
  bonds?: BondStore;
  recipes?: RecipeBook;
  transforms?: ThermalBook;
  sites?: DelayedSiteStore;
  map?: Pick<MapStore, "cells" | "seenIn">;
  wants?: readonly ItemWant[];
  now?: number;
}

const FOOD_NAMES = new Set([
  "cooked_beef",
  "cooked_porkchop",
  "cooked_mutton",
  "cooked_chicken",
  "cooked_salmon",
  "cooked_cod",
  "bread",
  "baked_potato",
  "golden_carrot",
  "apple",
  "carrot",
  "sweet_berries",
  "beef",
  "porkchop",
  "mutton",
  "cod",
  "salmon",
]);

const HIGH_VALUE_MATERIALS: Readonly<Record<string, { baseUtility: number; workingScale: number }>> = {
  diamond: { baseUtility: 1.5, workingScale: 3 },
  obsidian: { baseUtility: 1.35, workingScale: 4 },
  iron_ingot: { baseUtility: 1.25, workingScale: 6 },
  raw_iron: { baseUtility: 1.1, workingScale: 6 },
  nautilus_shell: { baseUtility: 1.2, workingScale: 2 },
  prismarine_shard: { baseUtility: 1.15, workingScale: 4 },
  leather: { baseUtility: 1.1, workingScale: 5 },
  flint: { baseUtility: 1.0, workingScale: 6 },
  string: { baseUtility: 1.05, workingScale: 5 },
  feather: { baseUtility: 0.95, workingScale: 6 },
  coal: { baseUtility: 0.85, workingScale: 12 },
  charcoal: { baseUtility: 0.85, workingScale: 12 },
  ink_sac: { baseUtility: 0.9, workingScale: 3 },
  paper: { baseUtility: 0.85, workingScale: 6 },
  bow: { baseUtility: 1.3, workingScale: 1 },
  fishing_rod: { baseUtility: 1.15, workingScale: 1 },
  arrow: { baseUtility: 0.9, workingScale: 16 },
  lantern: { baseUtility: 1.05, workingScale: 2 },
  leather_boots: { baseUtility: 1.3, workingScale: 1 },
  iron_pickaxe: { baseUtility: 1.35, workingScale: 1 },
  stone_pickaxe: { baseUtility: 0.95, workingScale: 1 },
};

function isColdEnvironment(d: MinecraftStateData): boolean {
  if (d.self.freezing > 0) return true;
  if (!d.self.biome) return false;
  return /snow|frozen|ice|grove|jagged_peaks|cold/i.test(d.self.biome);
}

/**
 * Computes the general subjective marginal utility `V_self(item)` (`0..2.5`) of acquiring 1 unit of `item`
 * given current accessible inventory, bodily needs, climate, discovered recipes/transforms, and planner `wants`.
 */
export function marginalItemValue(item: string, ctx: EconomyContext): number {
  const { data: d, selfName, bonds, recipes, transforms, wants = [], now = Date.now() } = ctx;
  const clean = item.replace(/^minecraft:/, "");
  const accessible = d.self.accessible ?? d.self.inventory;
  const have = accessible[clean] ?? 0;

  let baseUtility = 0.45;
  let scale = 8;

  const spec = HIGH_VALUE_MATERIALS[clean];
  if (spec) {
    baseUtility = spec.baseUtility;
    scale = spec.workingScale;
  } else if (clean.endsWith("_boat") || clean.endsWith("_chest_boat")) {
    baseUtility = 1.15;
    scale = 1;
  } else if (clean.endsWith("_sword") || clean.endsWith("_pickaxe") || clean.endsWith("_axe")) {
    baseUtility = clean.startsWith("iron_") || clean.startsWith("diamond_") ? 1.3 : 0.85;
    scale = 1;
  } else if (clean.startsWith("leather_")) {
    baseUtility = isColdEnvironment(d) ? 1.45 : 0.8;
    scale = 1;
  } else if (FOOD_NAMES.has(clean)) {
    const foodDeficit = Math.max(1 - d.self.food / 20, Math.max(0, 1 - (d.self.accessibleFoodItems ?? d.self.foodItems) / 10));
    baseUtility = 0.6 + 0.9 * foodDeficit;
    scale = 8;
  } else if (clean.endsWith("_log")) {
    baseUtility = 0.65;
    scale = 12;
  } else if (clean.endsWith("_planks") || clean === "cobblestone") {
    baseUtility = 0.4;
    scale = 24;
  }

  // Climate amplification: leather & hide become critical in sub-zero snow!
  if ((clean === "leather" || clean === "leather_boots") && isColdEnvironment(d)) {
    baseUtility += 0.55;
  }

  // Compositional recipe/thermal boost: an ingredient needed by a discovered recipe we currently lack `0` of!
  if (recipes && have < 2) {
    const unlocksMissing = recipes
      .list()
      .some(
        (r) =>
          (accessible[r.output] ?? 0) === 0 &&
          Object.keys(r.ingredients).some((mat) => isInterchangeableIngredient(mat, r.output, clean)),
      );
    if (unlocksMissing) baseUtility += 0.25;
  }
  if (transforms && have < 2) {
    const smeltsUseful = transforms.list().some((t) => t.input === clean && (accessible[t.output] ?? 0) === 0);
    if (smeltsUseful) baseUtility += 0.2;
  }

  // Diminishing marginal utility with existing stock (`1 / (1 + (have / scale)^1.4)`):
  const scarcity = 1 / (1 + Math.pow(have / Math.max(1, scale), 1.4));
  let value = baseUtility * scarcity;

  // Explicit goal `wants` or active promise obligation bonus:
  const wantEntry = wants.find((w) => w.item === clean);
  if (wantEntry && have < wantEntry.count) {
    value += 0.9;
  }
  if (bonds) {
    const owesThis = bonds
      .pendingObligationsOf(selfName, now)
      .some((c) => c.topic === clean || normalizeKindToWord(clean) === c.topic);
    if (owesThis && have < 2) {
      value += 0.6;
    }
  }

  return Math.round(value * 1000) / 1000;
}

/**Minimum reserve kept in personal pockets so `exchange` never trades away the bot's own last tool, weapon, or meal. */
function reserveToKeep(itemName: string, pocket: Record<string, number>): number {
  if (itemName.endsWith("_pickaxe") || itemName.endsWith("_sword") || itemName.endsWith("_axe") || itemName === "bow" || itemName === "fishing_rod") {
    return 1;
  }
  if (itemName.startsWith("leather_") || itemName.endsWith("_boat") || itemName.endsWith("_chest_boat") || itemName === "shield" || itemName === "lantern") {
    return 1;
  }
  if (FOOD_NAMES.has(itemName)) return 4;
  if (itemName === "torch") return 6;
  if (itemName === "arrow") return 8;
  void pocket;
  return 2;
}

/**
 * Evaluates perceived nearby peers + recent spoken/inscribed requests & offers to find a Pareto-improving
 * two-way barter or high-trust alliance gift / promise fulfillment (`ExchangeCandidate`).
 */
export function findBestExchangeOffer(ctx: EconomyContext): ExchangeCandidate | null {
  const { data: d, selfName, bonds, now = Date.now() } = ctx;
  const peers = d.nearby.players.filter((p) => isPerceived(p) && p.dist <= 14);
  if (peers.length === 0) return null;

  const pocket = d.self.inventory;
  const spoken = d.nearby.spoken ?? [];
  const obligations = bonds ? bonds.pendingObligationsOf(selfName, now) : [];

  // Identify local surplus items we can afford to part with (`pocket[item] > reserve` and modest marginal cost).
  const tradableSurplus = Object.entries(pocket)
    .map(([name, count]) => {
      const reserve = reserveToKeep(name, pocket);
      const spare = count - reserve;
      const unitCost = marginalItemValue(name, ctx);
      return { name, count, spare, unitCost };
    })
    .filter((s) => s.spare >= 1 && s.unitCost <= 0.65)
    .sort((a, b) => a.unitCost - b.unitCost || b.spare - a.spare);

  if (tradableSurplus.length === 0) return null;

  let best: ExchangeCandidate | null = null;

  for (const peer of peers) {
    const partnerName = peer.name ?? peer.id;
    const trust = bonds ? bonds.trustOf(partnerName, now) : 0.35;
    // Refuse to deal with known betrayers / oath-breakers (`trust < 0.22`)!
    if (trust < 0.22) continue;

    // 1. Check if we owe `partnerName` an explicit pending promise obligation!
    const owed = obligations.find((c) => c.promisee.toLowerCase() === partnerName.toLowerCase());
    if (owed) {
      const matchingGive = tradableSurplus.find(
        (s) => s.name === owed.topic || normalizeKindToWord(s.name) === owed.topic || owed.topic === "share",
      );
      if (matchingGive) {
        return {
          partnerName,
          giveItem: matchingGive.name,
          giveCount: Math.min(2, matchingGive.spare),
          trustedCredit: true,
          netGain: 0.85,
        };
      }
    }

    // 2. Parse what `partnerName` recently offered or requested in speech, plus what they visibly hold!
    const peerUtterances = spoken.filter((u) => u.speaker === partnerName && now - u.at <= 30_000);
    let peerWantsWord: string | null = null;
    let peerOffersItem: string | null = peer.heldItem ?? null;

    for (const u of peerUtterances) {
      const toks = tokenizeSpeech(u.text);
      if (toks.includes("need") || toks.includes("want")) {
        peerWantsWord = toks.find((w) => w !== "need" && w !== "want" && w !== "share") ?? peerWantsWord;
      }
      if (toks.includes("offer") || toks.includes("share") || toks.includes("trade")) {
        const offeredWord = toks.find((w) => w !== "offer" && w !== "share" && w !== "trade" && w !== "later");
        if (offeredWord) peerOffersItem = offeredWord;
      }
    }

    const giveChoice =
      (peerWantsWord
        ? tradableSurplus.find((s) => s.name.includes(peerWantsWord!) || normalizeKindToWord(s.name) === peerWantsWord)
        : undefined) ?? tradableSurplus[0]!;

    const giveCount = Math.min(3, Math.max(1, Math.floor(giveChoice.spare / 2)));

    if (peerOffersItem && peerOffersItem !== giveChoice.name) {
      const canonicalOffer =
        peerOffersItem === "shell"
          ? "nautilus_shell"
          : peerOffersItem === "iron"
            ? "iron_ingot"
            : peerOffersItem;
      const getVal = marginalItemValue(canonicalOffer, ctx);
      const netGain = Math.round((getVal - giveChoice.unitCost) * 1000) / 1000;
      if (netGain >= 0.15 && (!best || netGain > best.netGain)) {
        best = {
          partnerName,
          giveItem: giveChoice.name,
          giveCount,
          wantItem: canonicalOffer,
          trustedCredit: trust >= TRUSTED_THRESHOLD,
          netGain,
        };
      }
    } else if (trust >= TRUSTED_THRESHOLD && peerWantsWord) {
      // Trusted gift-alliance reciprocity (`oxytocin` bond >= 0.6): share requested surplus on credit!
      const netGain = Math.round((0.55 * trust - giveChoice.unitCost * 0.5) * 1000) / 1000;
      if (netGain > 0.1 && (!best || netGain > best.netGain)) {
        best = {
          partnerName,
          giveItem: giveChoice.name,
          giveCount,
          trustedCredit: true,
          netGain,
        };
      }
    }
  }

  return best;
}

/**
 * General Exogram Information-Persistence Selector:
 * identifies a high-salience proposition worth carving onto a wooden sign (`inscribe`) when no
 * permanent speaker is stationed here (e.g. distant/local lethal hazard, armed passive snare, or full-moon calendar tally).
 */
export function chooseExogramInscription(ctx: EconomyContext): InscriptionCandidate | null {
  const { data: d, selfName, sites, map, now = Date.now() } = ctx;
  const selfPos = d.self.position;

  // 1. Nearby lethal environmental hazard (`lava`) -> carve directional warning sign!
  const lavaHazard = d.nearby.hazards.find((h) => h.type === "lava");
  if (lavaHazard) {
    return {
      text: `danger lava here`,
      reason: "warn passersby of nearby lava hazard",
    };
  }

  // 2. Armed passive snare within 6m -> mark snare ownership & location so campmates don't step in it!
  const nearSnare = sites
    ?.list()
    .find((s) => s.kind === "snare" && Math.hypot(s.x - selfPos.x, s.z - selfPos.z) <= 6);
  if (nearSnare) {
    return {
      text: `${selfName.toLowerCase()} snare`,
      reason: "mark active pitfall snare location",
    };
  }

  // 3. Explored distant hazard or scarce deposit (`> 25m` away) when at camp trailhead!
  if (map) {
    for (const c of map.cells()) {
      const dx = c.spot.x - selfPos.x;
      const dz = c.spot.z - selfPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 25 || dist > 240 || c.visits === 0) continue;
      const offsetWords = formatDisplacedOffset({ dx, dz });
      if (offsetWords.length === 0) continue;
      if ((c.led?.harm ?? 0) >= 0.5) {
        return {
          text: ["danger", "lava", ...offsetWords].slice(0, 4).join(" "),
          reason: `inscribe trailhead warning for hazard cell ${c.key}`,
        };
      }
      const seen = map.seenIn(c.key, now);
      const scarce = Object.keys(seen).find(
        (k) => (k === "obsidian" || k === "iron_ore" || k === "nautilus_shell") && (seen[k] ?? 0) > 0,
      );
      if (scarce) {
        return {
          text: ["find", scarce.replace(/_ore$/, ""), ...offsetWords].slice(0, 4).join(" "),
          reason: `inscribe trailhead bearing to ${scarce}`,
        };
      }
    }
  }

  // 4. Astronomical lunar calendar tally at camp (`day <N> moon <P>` / `gather fullmoon`).
  if (d.time.dayCount !== undefined && d.time.moonPhase !== undefined && d.self.distanceToBase <= 10) {
    const phaseWord = d.time.moonPhase === 0 ? "fullmoon" : d.time.moonPhase === 4 ? "newmoon" : `moon ${d.time.moonPhase}`;
    return {
      text: `day ${d.time.dayCount} ${phaseWord}`,
      reason: "record lunar calendar tally at camp",
    };
  }

  return null;
}

export interface FissionFusionState {
  /** Local carrying-capacity crowding pressure in `[0, 1]` (`> 0.4` favors subgroup fission to a satellite camp). */
  fissionCrowding: number;
  /** Regional full-moon / decaying-bond fusion pull in `[0, 1]` (`> 0.45` favors gathering at the regional bonfire). */
  fusionPull: number;
}

/**
 * Ecological Fission–Fusion Equation:
 *   - `fissionCrowding` rises when local peer density (`>= 3` within 20m) coincides with local food/material shortage.
 *   - `fusionPull` peaks on the shared astronomical full moon (`moonPhase === 0`) or when distant inter-band bonds decay.
 */
export function fissionFusionStateOf(
  d: MinecraftStateData,
  bonds?: Pick<BondStore, "entries" | "trustOf">,
  now = Date.now(),
): FissionFusionState {
  const localPeers = d.nearby.players.filter((p) => p.dist <= 20).length;
  const accessibleFood = d.self.accessibleFoodItems ?? d.self.foodItems;
  const foodPerCapita = accessibleFood / Math.max(1, 1 + localPeers * 0.6);
  const resourceShortage = Math.max(0, Math.min(1, 1 - foodPerCapita / 6));
  const crowdFactor = localPeers >= 2 ? Math.min(1, (localPeers - 1) / 3) : 0;
  const fissionCrowding = Math.round(crowdFactor * resourceShortage * 1000) / 1000;

  const isFullMoonWindow = d.time.moonPhase === 0;
  let distantAlliesCount = 0;
  if (bonds) {
    const nearbyNames = new Set(d.nearby.players.map((p) => (p.name ?? p.id).toLowerCase()));
    for (const [peerName] of Object.entries(bonds.entries())) {
      if (nearbyNames.has(peerName.toLowerCase())) continue;
      if (bonds.trustOf(peerName, now) >= 0.35) distantAlliesCount++;
    }
  }
  const bondPull = Math.min(0.5, distantAlliesCount * 0.2);
  const lunarBoost = isFullMoonWindow ? 0.5 : 0;
  const fusionPull = Math.round(Math.min(1, bondPull + lunarBoost) * 1000) / 1000;

  return { fissionCrowding, fusionPull };
}
