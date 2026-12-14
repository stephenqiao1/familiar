import type { BodyClock, NeedReading, State, Workspace } from "@familiar/contracts";
import { socialReliefOf, type BondStore } from "@familiar/neuromodulators";
import { SICK_SIGNAL } from "@familiar/region-brainstem";
import { readNeeds, type Adjustment, type DayTime, type DriveSettings, type Need, type NeedContext } from "@familiar/region-hypothalamus";
import { isHearth, type MinecraftStateData } from "@familiar/minecraft";
import { inferObservablePeerDistress } from "./tpj.js";
import { minecraftDataOf, nearestThreat } from "./read-state.js";

// The player's needs: each a level (0 = met, 1 = desperate) read from the state. The hypothalamus
// reads them once a tick and shares the reading; dopamine pays the signed change in each (a need
// that falls pays, one that rises costs the same), learns what relieves it and wants that as
// much as the need presses; patience, alarm and search follow them too. Every number here is a
// first guess to tune in play.
// Add a need: write its level here with `need(...)` and add it to playerNeeds. How much each
// class of need weighs is in the bot's settings (the "drives" block of bots.json).

const MAX_FOOD = 20;
const MAX_HEALTH = 20;
const MAX_LIGHT = 15;
/** Enough food items carried, to begin with; fewer counts as short. */
const FOOD_STOCK_TARGET = 8;
/** Enough torches carried, to begin with; fewer counts as short. */
const TORCH_TARGET = 16;
const TOOL_KINDS = ["sword", "pickaxe", "axe", "shovel"];
/** The night sky gives this much less light than the day's (as the state's light level counts it). */
const NIGHT_SKY_DIMMING = 11;

/**
 * A need read from a Minecraft state: `level` says how pressing it is (0 to 1), or null where it
 * does not apply; `say` names a change in it for the log. `rank` says how vital it is next to
 * the others: a higher one silences the lower. `weighs` says which of the settings' weights it
 * takes (how much it darkens the outlook when unmet, see outlookFrom).
 */
function need(name: string, kind: string, level: (d: MinecraftStateData, context: NeedContext) => number | null, say: (a: MinecraftStateData, b: MinecraftStateData) => string, more: Partial<Pick<Need, "rank" | "weighs" | "target" | "by" | "spare" | "serves">> & { coming?: (d: MinecraftStateData, context: NeedContext) => number | null } = {}): Need {
  return {
    name,
    kind,
    ...more,
    level(state, context) {
      const data = minecraftDataOf(state);
      return data && level(data, context);
    },
    coming(state, context) {
      const data = minecraftDataOf(state);
      return data && (more.coming?.(data, context) ?? null);
    },
    say(before, after) {
      const [a, b] = [minecraftDataOf(before), minecraftDataOf(after)];
      return a && b ? say(a, b) : name;
    },
  };
}

// Hunger

export const foodBar = need(
  "food_bar",
  "hunger",
  (d) => 1 - d.self.food / MAX_FOOD,
  (a, b) => `food ${a.self.food} → ${b.self.food}`,
);

// Safety

export const health = need(
  "health",
  "safety",
  (d) => 1 - d.self.health / MAX_HEALTH,
  (a, b) => `health ${a.self.health} → ${b.self.health}`,
);

/**
 * How close the nearest mob that could harm the bot is: 0 with none in range, 1 on top of the bot.
 * The range is wider for one that has noticed the bot (see nearestThreat).
 * It ranks above every other need: with a threat close, nothing else is worth setting off for.
 */
export const danger = need(
  "danger",
  "safety",
  (d) => {
    const threat = nearestThreat(d);
    return threat ? Math.max(0, 1 - threat.dist / threat.within) : 0;
  },
  (a, b) => {
    const [was, now] = [nearestThreat(a), nearestThreat(b)];
    if (!now) return `${was?.type ?? "threat"} gone`;
    return was ? `${now.type} at ${was.dist} → ${now.dist} blocks` : `${now.type} at ${now.dist} blocks`;
  },
  { rank: 1, weighs: "danger" },
);

/**
 * At night, how dark it is where the bot stands (the nearest thing to shelter the state shows).
 * By day it does not apply. With a body clock it comes on over dusk, heading for how dark this
 * spot will be with the sun gone (by its lamps, or the dimmed night sky), so night does not
 * arrive at a stroke (and its rise is something to look ahead from).
 */
export const nightLight = need(
  "night_light",
  "safety",
  (d, { clock }) => {
    if (d.time.isNight) return 1 - d.time.lightLevel / MAX_LIGHT;
    if (!clock || clock.dusk <= 0) return null;
    const afterSunset = Math.max(d.time.blockLight ?? 0, d.self.skyLight - NIGHT_SKY_DIMMING, 0);
    return clock.dusk * (1 - afterSunset / MAX_LIGHT);
  },
  (a, b) => `light ${a.time.lightLevel} → ${b.time.lightLevel}`,
);

// Having enough

/** Being provided for: lacking it does not make the next minutes bad, so it darkens the outlook only a little, waits under stress, and is a thing of the day. */
const PROVISION = { weighs: "provision", spare: true, by: "day" } as const;

/** How many kinds of tool (sword, pickaxe, axe, shovel) the bot has none of (across pocket + accessible storage). */
export const tools = need(
  "tools",
  "having_enough",
  (d) => TOOL_KINDS.filter((kind) => toolCount(d, kind) < 0.5).length / TOOL_KINDS.length,
  (a, b) => {
    const [had, has] = [TOOL_KINDS.filter((kind) => toolCount(a, kind) >= 0.5), TOOL_KINDS.filter((kind) => toolCount(b, kind) >= 0.5)];
    const gained = has.filter((kind) => !had.includes(kind));
    const lost = had.filter((kind) => !has.includes(kind));
    return [gained.length ? `now has a ${gained.join(", ")}` : "", lost.length ? `no ${lost.join(", ")} any more` : ""].filter(Boolean).join("; ");
  },
  PROVISION,
);

export const foodStock = need(
  "food_stock",
  "having_enough",
  (d, { target }) => shortOf(accessibleFoodOf(d), target),
  (a, b) => `food items ${accessibleFoodOf(a)} → ${accessibleFoodOf(b)}`,
  { ...PROVISION, target: FOOD_STOCK_TARGET, serves: "food_bar" },
);

function portableLightOf(d: MinecraftStateData): number {
  const inv = accessibleInvOf(d);
  return (inv.torch ?? 0) + (inv.soul_torch ?? 0) + 4 * ((inv.lantern ?? 0) + (inv.soul_lantern ?? 0));
}

export const torches = need(
  "carried_light",
  "having_enough",
  (d, { target }) => shortOf(portableLightOf(d), target),
  (a, b) => `torches ${portableLightOf(a)} → ${portableLightOf(b)}`,
  { ...PROVISION, target: TORCH_TARGET, serves: "night_light" },
);

const ENCUMBRANCE_FREE_SLOTS_PCT = 25;
const ENCUMBRANCE_LIGHT_BULK = 36;
const ENCUMBRANCE_BULK_SPAN = 160;

function totalPocketItems(d: MinecraftStateData): number {
  return Object.values(d.self.inventory).reduce((sum, n) => sum + n, 0);
}

/**
 * Universal item-agnostic body load & unbanked mortality exposure: rises as pocket slots fill past 25%
 * or carried bulk exceeds a light travel kit (`36` items), relieved by banking surplus into storage.
 */
export const encumbrance = need(
  "encumbrance",
  "having_enough",
  (d) => {
    const slotLoad = Math.max(0, (d.self.inventoryFullPct - ENCUMBRANCE_FREE_SLOTS_PCT) / (100 - ENCUMBRANCE_FREE_SLOTS_PCT));
    const bulkLoad = Math.max(0, Math.min(1, (totalPocketItems(d) - ENCUMBRANCE_LIGHT_BULK) / ENCUMBRANCE_BULK_SPAN));
    return Math.round(Math.max(slotLoad, 0.7 * bulkLoad) * 1000) / 1000;
  },
  (a, b) => `pocket load ${a.self.inventoryFullPct}% (${totalPocketItems(a)}) → ${b.self.inventoryFullPct}% (${totalPocketItems(b)})`,
  PROVISION,
);

function coverOf(d: MinecraftStateData): number {
  return d.self.shelterCover ?? (d.self.enclosed ? 1 : 0);
}

/**
 * Physical weather & nighttime shelter exposure (`exposure`):
 *   - Inactive (`null`) on clear, unfrozen daytime ticks so the bot ranges freely outdoors.
 *   - Rises with freezing (`0..1`), rain (`0.65`), dusk (`0.55 * dusk`), or night (`0.75`),
 *     multiplied by `(1 - shelterCover)` so every windbreak wall (`+0.2`) and overhead roof (`+0.4`)
 *     around camp immediately reduces `exposure` and pays incremental `needChangeReward` dopamine!
 */
export const exposure = need(
  "exposure",
  "shelter",
  (d, { clock }) => {
    const dusk = clock?.dusk ?? 0;
    const raining = d.time.isRaining === true;
    if (!d.time.isNight && !raining && d.self.freezing <= 0 && dusk <= 0) return null;
    const demand = Math.max(
      d.self.freezing,
      raining ? 0.65 : 0,
      d.time.isNight ? 0.75 : 0.55 * dusk,
    );
    return Math.round(demand * (1 - coverOf(d)) * 1000) / 1000;
  },
  (a, b) => `shelter cover ${Math.round(coverOf(a) * 100)}% → ${Math.round(coverOf(b) * 100)}%`,
  { weighs: "provision", spare: true },
);

function accessibleInvOf(d: MinecraftStateData): Record<string, number> {
  return d.self.accessible ?? d.self.inventory;
}

function accessibleFoodOf(d: MinecraftStateData): number {
  return d.self.accessibleFoodItems ?? d.self.foodItems;
}

function toolCount(d: MinecraftStateData, kind: string): number {
  return Object.entries(accessibleInvOf(d)).reduce((sum, [name, n]) => (name.endsWith(`_${kind}`) ? sum + n : sum), 0);
}

/** How short of `target` a count is: 0 = enough, 1 = none. */
function shortOf(count: number, target: number): number {
  return 1 - Math.min(count, target) / target;
}

/** Every need the player is born with, in the order they are read. */
export const playerNeeds: Need[] = [foodBar, health, danger, nightLight, tools, foodStock, torches, encumbrance, exposure];

/** A body reading moves in steps this big, so a slow climb is a few small changes, not one every tick. */
const BODY_STEP = 0.05;

// The body's own readings as needs. The medulla measures them and shares each as a signal; with
// the medulla left out there is nothing to read, and the need is not there.

/** A need read straight from one of the medulla's signals, scaled by how far the bot's settings count it. */
function fromBody(name: string, kind: string, signal: string, strength: number, more: Partial<Pick<Need, "by">> = {}): Need {
  return {
    name,
    kind,
    ...more,
    level(_state, context) {
      const reading = context.signal(signal);
      return reading === undefined ? null : Math.round((strength * reading) / BODY_STEP) * BODY_STEP;
    },
  };
}

/** Illness (from `sick`, harmful status effects). `strength` 0: none. */
export function bodyNeeds(strength: number): Need[] {
  return strength > 0 ? [fromBody("illness", "illness", SICK_SIGNAL, strength)] : [];
}

const CAPABILITY_TIER_RANK: Record<string, number> = {
  wooden: 0,
  golden: 0,
  stone: 1,
  iron: 2,
  diamond: 2,
  netherite: 2,
};

function bestAccessibleToolRank(d: MinecraftStateData, kind: string): number {
  let best = -1;
  for (const [name, count] of Object.entries(accessibleInvOf(d))) {
    if (count <= 0 || !name.endsWith(`_${kind}`)) continue;
    const prefix = name.slice(0, -kind.length - 1);
    const rank = CAPABILITY_TIER_RANK[prefix] ?? 0;
    if (rank > best) best = rank;
  }
  return best;
}

function craftsmanshipDeficitOf(d: MinecraftStateData): number {
  let deficit = 0;
  for (const kind of TOOL_KINDS) {
    const rank = Math.max(0, bestAccessibleToolRank(d, kind));
    deficit += 1 - rank / 2;
  }
  return deficit / TOOL_KINDS.length;
}

/**
 * Maslow-gated material capability drive (`craftsmanship`):
 *   - Inactive (`null`) whenever basic survival or Paleolithic subsistence is unmet (nighttime, threat nearby,
 *     low health/food, <4 accessible food, or missing any of the 4 basic tool kinds), so it never competes
 *     with vital upkeep or double-counts the first wooden tool.
 *   - Once basic subsistence IS secure (eliminating the wooden-tool Paleolithic plateau where all base drives hit 0),
 *     provides a smooth daytime homeostatic gradient from fragile wood (`1.0`) -> stone (`0.5`) -> iron+ (`0.0`).
 */
export function capabilityNeeds(strength = 1): Need[] {
  if (strength <= 0) return [];
  const craftsmanship = need(
    "craftsmanship",
    "capability",
    (d) => {
      if (d.time.isNight || d.self.food < 14 || d.self.health < 14 || nearestThreat(d) !== null) return null;
      if (accessibleFoodOf(d) < 4) return null;
      if (TOOL_KINDS.some((kind) => toolCount(d, kind) < 0.5)) return null;
      const raw = strength * craftsmanshipDeficitOf(d);
      return Math.round(raw / BODY_STEP) * BODY_STEP;
    },
    (a, b) =>
      `tool tier adequacy ${Math.round((1 - craftsmanshipDeficitOf(a)) * 100)}% → ${Math.round((1 - craftsmanshipDeficitOf(b)) * 100)}%`,
    PROVISION,
  );
  return [craftsmanship];
}

/**
 * Continuous developmental maturity in `[0, 1]` ("Childhood as Simulated Annealing", Gopnik 2020):
 * starts at `0` (`juvenile = 1`, high plasticity/curiosity/imitation) on a blank mind and approaches `1`
 * (`elder`, stable exploitation + alloparental care) as lived runs, discovered recipes, and motor chunks grow.
 */
export function developmentalMaturityOf(experienceRuns: number, recipesKnown = 0, skillsChunked = 0): number {
  const effectiveExp = Math.max(0, experienceRuns) + 4 * Math.max(0, recipesKnown) + 8 * Math.max(0, skillsChunked);
  return Math.round((1 - Math.exp(-effectiveExp / 40)) * 1000) / 1000;
}

/**
 * Affiliation & Parochial Care (`socialNeeds`):
 *   - `affiliation` (Wiessner 2014): rises gently by day when alone and strongly over dusk/night, relieved by trusted campmates at a hearth.
 *   - `care` (Vicarious Homeostasis): `max_j(trust_j * distress_j)` over perceived peers — rises when a bonded campmate or novice
 *     is visibly hurt, threatened, bare-handed, or asking for help, and pays genuine `needChangeReward` dopamine when ANY helpful act relieves it!
 */
export interface SocialNeedsOptions {
  /**
   * When `true` (used by `@familiar/track-staged` Stage 2+), full moon (`moonPhase === 0`) raises
   * regional `affiliation` pull for multi-band gatherings. Defaults to `false` in the shared substrate
   * and `@familiar/track-emergent` so conventions are never hardcoded!
   */
  stagedLunarFusion?: boolean;
}

const FOOD_PREY_MOBS = new Set(["cow", "sheep", "pig", "chicken", "rabbit", "cod", "salmon", "mooshroom"]);

function localCrowdingOf(d: MinecraftStateData): number {
  const peerCount = d.nearby.players.filter((p) => p.dist <= 20).length;
  if (peerCount < 2) return 0;
  const wildPrey = d.nearby.mobs.filter((m) => FOOD_PREY_MOBS.has(m.type)).length;
  const wildTrees = d.nearby.blocks.filter((b) => b.type.endsWith("_log")).length;
  const localCarryingCapacity = Math.min(1, (wildPrey * 2 + wildTrees * 0.4) / 8);
  return Math.max(0, Math.min(1, ((peerCount - 1) / 3) * (1 - localCarryingCapacity)));
}

export function socialNeeds(
  strength: number,
  bonds?: Partial<Pick<BondStore, "trustOf" | "pendingObligationsOf" | "entries">>,
  selfMaturity: () => number = () => 0.5,
  selfName?: string,
  options: SocialNeedsOptions = {},
): Need[] {
  if (strength <= 0) return [];
  const affiliation = need(
    "affiliation",
    "social",
    (d, { clock }) => {
      const atHearth = d.nearby.blocks.some((b) => isHearth(b.type) && b.dist <= 6) || (d.time.isNight && (d.time.blockLight ?? 0) >= 12);
      const peers = d.nearby.players.map((p) => ({
        dist: p.dist,
        trust: bonds?.trustOf ? bonds.trustOf(p.name ?? p.id) : 0.4,
      }));
      const relief = socialReliefOf(peers, atHearth);
      const lunarFusion = options.stagedLunarFusion && d.time.moonPhase === 0 ? 0.7 : 0;
      const evening = d.time.isNight ? 1 : Math.max(0.35, lunarFusion, clock?.dusk ?? 0.35);
      const raw = strength * evening * (1 - relief);
      return Math.round(raw / BODY_STEP) * BODY_STEP;
    },
    (a, b) => `campmates near ${a.nearby.players.length} → ${b.nearby.players.length}`,
    { ...PROVISION, by: "night" },
  );

  const careOf = (d: MinecraftStateData, context?: NeedContext): number => {
    const mat = selfMaturity();
    let maxCare = context?.signal("care_demand") ?? 0;
    for (const p of d.nearby.players) {
      const trust = bonds?.trustOf ? bonds.trustOf(p.name ?? p.id) : 0.4;
      const { distress, novice } = inferObservablePeerDistress(d, p, mat);
      if (distress <= 0) continue;
      const v = Math.min(1, trust * distress * (novice ? 1.2 : 1));
      if (v > maxCare) maxCare = v;
    }
    return Math.round((strength * maxCare) / BODY_STEP) * BODY_STEP;
  };

  const care = need(
    "care",
    "social",
    (d, context) => careOf(d, context),
    (a, b) => `peer care demand ${careOf(a).toFixed(2)} → ${careOf(b).toFixed(2)}`,
    PROVISION,
  );

  const obligation = need(
    "obligation",
    "social",
    () => {
      if (!selfName || !bonds?.pendingObligationsOf) return null;
      const pending = bonds.pendingObligationsOf(selfName, Date.now());
      if (pending.length === 0) return null;
      return Math.round(Math.min(1, strength * (0.4 + 0.2 * pending.length)) / BODY_STEP) * BODY_STEP;
    },
    () => "promise obligation eased",
    PROVISION,
  );

  const crowding = need(
    "crowding",
    "social",
    (d) => {
      const c = localCrowdingOf(d);
      if (c <= 0.05) return null;
      return Math.round((strength * c) / BODY_STEP) * BODY_STEP;
    },
    () => "local band crowding eased",
    PROVISION,
  );

  return [affiliation, care, obligation, crowding];
}

/**
 * What moves a target with the moment: `times` the base while `when` holds.
 * Add a row to make enough depend on something else.
 */
const ADJUST = { hurtBelow: 10, hurt: 1.5, deepBelowY: 50, deep: 1.5, night: 1.5 };
/** How far night has come: 0 by day, rising over dusk, 1 by night. */
const nightness = (clock: BodyClock | null) => (clock ? (clock.night ? 1 : clock.dusk) : 0);
const when = (holds: boolean | undefined, times: number) => (holds ? times : 1);
export const TARGET_ADJUSTMENTS: Adjustment<State, BodyClock>[] = [
  { need: "food_stock", why: "hurt: healing uses food up", times: (state) => when((minecraftDataOf(state)?.self.health ?? MAX_HEALTH) < ADJUST.hurtBelow, ADJUST.hurt) },
  { need: "food_stock", why: "night is coming: no foraging in the dark", times: (_state, clock) => 1 + (ADJUST.night - 1) * nightness(clock) },
  { need: "carried_light", why: "night is coming", times: (_state, clock) => 1 + (ADJUST.night - 1) * nightness(clock) },
  { need: "carried_light", why: "underground: there is no daylight to come", times: (state) => when((minecraftDataOf(state)?.self.position.y ?? ADJUST.deepBelowY) < ADJUST.deepBelowY, ADJUST.deep) },
];

/** The game's day: 24 000 ticks in 20 minutes; the sun is up from tick 23 000 round to 13 000. */
const DAY = { ticks: 24_000, sunrise: 23_000, sunset: 13_000, seconds: 1200 };

/** Where in the day it is, counted from sunrise, or null for a state made without a clock. */
export function playerDayTime(state: State): DayTime | null {
  const tick = minecraftDataOf(state)?.time.dayTick;
  if (tick === undefined) return null;
  const sinceSunrise = (ticks: number) => ((ticks - DAY.sunrise + DAY.ticks) % DAY.ticks) / DAY.ticks;
  return { phase: sinceSunrise(tick), nightFrom: sinceSunrise(DAY.sunset), daySeconds: DAY.seconds };
}

/** The bot's deaths: a number that changes when its body is a new one. */
export const livesOf = (state: State) => minecraftDataOf(state)?.self.deaths ?? null;

/**
 * The needs right now: the hypothalamus's reading, or with it left out the plain reading worked
 * out from the state (the seven needs the bot is born with, at their base targets).
 */
export function needsNow(ws: Pick<Workspace, "needs" | "state">, settings?: Pick<DriveSettings, "weights" | "weight">): NeedReading[] {
  return ws.needs?.readings ?? readNeeds(playerNeeds, ws.state, settings ? { settings } : {});
}

/** What a change in one need is called in the log, e.g. "food 5 → 10". */
export function sayNeed(name: string, before: State, after: State): string {
  return playerNeeds.find((n) => n.name === name)?.say?.(before, after) ?? name.replace(/_/g, " ");
}

/**
 * Grounded, state-aware phrasing for Hypothalamus `describeDrives(needs, words)` so provisioning
 * needs (`food_stock`, `torches`, `tools`) are unambiguously distinguished from immediate bodily
 * needs (`food_bar` / stomach hunger, `health`).
 */
export function needWordsFor(state: State): (name: string) => string {
  const d = minecraftDataOf(state);
  return (name: string): string => {
    switch (name) {
      case "food_bar":
        return "stomach food bar";
      case "food_stock": {
        const have = d ? Math.round(accessibleFoodOf(d)) : null;
        return have !== null
          ? `spare food stockpile (${have} of ${FOOD_STOCK_TARGET} food items stored for later, separate from stomach fullness)`
          : "spare food stockpile (food items stored for later, separate from stomach fullness)";
      }
      case "carried_light": {
        const have = d ? Math.round(portableLightOf(d)) : null;
        return have !== null
          ? `light to carry into dark places (${have} of ${TORCH_TARGET} torches/lanterns)`
          : "light to carry into dark places";
      }
      case "tools":
        return "basic tool kit (sword, pickaxe, axe, shovel)";
      case "craftsmanship":
        return "durable tool craftsmanship (upgrading fragile low-tier tools toward stone and iron)";
      case "night_light":
        return "nighttime light level";
      case "encumbrance":
        return "inventory fullness";
      default:
        return name.replace(/_/g, " ");
    }
  };
}
