import type { ItemWant } from "@familiar/contracts";
import type { Bot } from "mineflayer";
import type { Base } from "./base.js";
import type { ChestMemory } from "./chest-memory.js";
import type { Defence } from "./encode/state-data.js";
import type { Gut } from "./gut.js";
import type { Locomotion } from "./locomotion/index.js";
import type { Entity } from "./mc-types.js";
import type { Hurt, Pain } from "./pain.js";
import type { BallisticAim, BallisticObservation } from "./primitives/shoot.js";
import type { RecipeBook } from "./recipe-book.js";
import type { Senses } from "./senses.js";
import type { ThermalBook } from "./thermal-book.js";

export type DelayedSiteKind = "snare" | "weir" | "fish_spot" | "cache" | "crop_field" | "pasture" | "woodlot";

export interface DelayedSiteEntry {
  id: string;
  x: number;
  y: number;
  z: number;
  kind: DelayedSiteKind;
  mechanism?: string;
  builtAt: number;
  lastCheckedAt: number;
  checks: number;
  totalYield: number;
}

/** Substrate port for optional delayed-return constructed sites (implemented by `@familiar/track-staged`). */
export interface DelayedSitePort {
  register(site: Omit<DelayedSiteEntry, "id" | "checks" | "totalYield"> & { id?: string }): DelayedSiteEntry;
  recordCheck(id: string, harvestedYield: number, now?: number): void;
  dueSites(now?: number, minIntervalMs?: number): DelayedSiteEntry[];
  remove(id: string): void;
  list(): DelayedSiteEntry[];
}

export interface RememberedHuntingGround {
  x: number;
  y: number;
  z: number;
  kinds: string[];
  score: number;
}

export interface BallisticAdvisor {
  aimFor(weaponName: string, horizDist: number, deltaY: number): BallisticAim;
  recordShot(weaponName: string, obs: BallisticObservation): void;
}

export interface InscriptionCandidate {
  /** Compact root-grammar proposition to carve/write (e.g. `"danger lava north forty"`, `"origin snare"`). */
  text: string;
  reason: string;
}

export interface ExchangeCandidate {
  partnerName: string;
  giveItem: string;
  giveCount: number;
  wantItem?: string;
  /** True when `partnerName` is a trusted bonded ally eligible for credit/gift reciprocity. */
  trustedCredit: boolean;
  netGain: number;
}

/** What every Minecraft skill gets to act with. */
export interface MinecraftCtx {
  bot: Bot;
  base: Base;
  /** What the current goal wants the bot to carry (decided by the planner). */
  wants(): readonly ItemWant[];
  /** The locomotion controller: everything that travels goes through it. */
  locomotion: Locomotion;
  /** What the bot has learned about food: which foods make it ill. */
  gut: Gut;
  /** What the bot knows hurts, and how sore it is. */
  pain: Pain;
  /** The last time the bot was hurt, as its body felt it (null if never). */
  lastHurt(): Hurt | null;
  /** What the bot remembers about the chests it has opened. */
  chests: ChestMemory;
  /** Personal notebook of recipes this bot has discovered (`tinker` / observation). When present, `craft_item` only crafts discovered recipes! */
  recipes?: RecipeBook;
  /** Personal pyrotechnic notebook (`data/<bot>/known-transforms.json`). When present, `smelt` discovers cookable/smeltable inputs and fuels from zero knowledge! */
  transforms?: ThermalBook;
  /** Delayed-return constructed site ledger (`data/<bot>/sites.json`, wired by `@familiar/track-staged`). */
  sites?: DelayedSitePort;
  /** Cerebellar ballistic forward model calibrating gravity elevation & flight time from observed projectile trajectories. */
  ballistics?: BallisticAdvisor;
  /** Live perceptual event tracker (directional creature earshot, seen-only pursuit memory, and vanilla spoor). */
  senses?: Senses;
  /** Hippocampal patch-foraging lookup: returns remembered map cells where target animal/plant kinds were seen. */
  huntingGrounds?(kinds: readonly string[]): RememberedHuntingGround[];
  /**
   * Where to go and look: for a kind of thing, a place it is remembered at; failing that (or with
   * no kind), ground the bot has not been on, within its reach of home. Null: there is nowhere
   * new left to look within reach. Left out (no map kept): the looker picks a direction.
   */
  whereToLook?(kind?: string): { x: number; y: number; z: number; remembered: boolean } | null;
  /** Live hypothalamic provision target (`base * adjustments * TargetMemory`) for a need such as `"food_stock"` or `"torches"`. */
  provisionTarget?(needName: string): number | undefined;
  /** High-salience displaced proposition worth offloading onto a physical sign or writable book here, if any. */
  inscriptionToLeave?(): InscriptionCandidate | null;
  /** Subjective marginal utility of 1 additional unit of `item` given current needs, tools, recipes, and accessible wealth. */
  marginalValueOf?(item: string): number;
  /** Best mutually beneficial barter or alliance gift opportunity with a nearby peer, if any. */
  bestExchangeOffer?(): ExchangeCandidate | null;
  /** Notifies social bond / commitment memory when an explicit `exchange` completes with `partnerName`. */
  onExchangeCompleted?(partnerName: string, gaveItem: string, receivedItem: string | null): void;
  /** Minimum productive capital reserve (`wheat_seeds`, `carrot`, `potato`, `*_sapling`) protected from immediate eating/disposal unless starving. */
  capitalReserve?(itemName: string): number;
  /** Returns `true` when `entity` is protected breeding livestock (`herd <= minStock`) or inside a peer's private pasture. */
  isProtectedLivestock?(entity: Entity): boolean;
  /** The threat sense: the last sizing-up of what is near, and how far is safe from a creature. Default: none. */
  threats?: { latest(): Defence | null; safeDistance(entity: Entity): number };
  /** A level the brain is sharing right now (a signal such as "startle"), 0 to 1. Default: not known (0). */
  level?(signal: string): number;
  log: (msg: string) => void;
}
