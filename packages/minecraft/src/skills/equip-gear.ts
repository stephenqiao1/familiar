import type { Skill } from "@familiar/contracts";
import type { Bot } from "mineflayer";
import { freezingOf } from "../body.js";
import { isHostile } from "../mobs.js";
import { doEquipSlot, type EquipSlot } from "../primitives/equip.js";
import { watched } from "../primitives/watch.js";
import type { MinecraftCtx } from "../skill-context.js";
import { scanMatchingBlocks } from "./survival-helpers.js";
import { parseItemNameTarget } from "./survival-helpers.js";

type InventoryItem = ReturnType<Bot["inventory"]["items"]>[number];
type ArmorSlot = Exclude<EquipSlot, "hand" | "off-hand">;

const ARMOR_PROTECTION: Record<string, number> = {
  leather: 1,
  golden: 2,
  chainmail: 3,
  turtle: 3,
  iron: 4,
  diamond: 5,
  netherite: 6,
};

const SLOT_INDEX: Record<Exclude<EquipSlot, "hand">, number> = {
  head: 5,
  torso: 6,
  legs: 7,
  feet: 8,
  "off-hand": 45,
};

/** Multi-attribute physical profile of wearable or off-hand equipment. */
export interface GearAttributes {
  slot: Exclude<EquipSlot, "hand">;
  protection: number;
  /** Sub-zero thermal insulation (`1` for leather, which arrests freezing in vanilla `1.21.11`). */
  insulation: number;
  /** Prevents sinking into `powder_snow` (`1` for `leather_boots`). */
  powderWalk: number;
  /** Portable weatherproof/handheld light source (`lantern` > `torch`). */
  light: number;
  /** Melee/projectile blocking (`shield`). */
  block: number;
}

export interface GearContextWeights {
  protection: number;
  insulation: number;
  powderWalk: number;
  light: number;
  block: number;
  /** True when at least one equipped armor slot already provides leather thermal immunity. */
  hasEquippedInsulation: boolean;
}

export function classifyGearAttributes(name: string): GearAttributes | null {
  if (name === "shield") {
    return { slot: "off-hand", protection: 1, insulation: 0, powderWalk: 0, light: 0, block: 4 };
  }
  if (name === "lantern" || name === "soul_lantern") {
    return { slot: "off-hand", protection: 0, insulation: 0, powderWalk: 0, light: 1.5, block: 0 };
  }
  if (name === "torch" || name === "soul_torch") {
    return { slot: "off-hand", protection: 0, insulation: 0, powderWalk: 0, light: 1.0, block: 0 };
  }
  if (name === "turtle_helmet") {
    return { slot: "head", protection: ARMOR_PROTECTION.turtle!, insulation: 0, powderWalk: 0, light: 0, block: 0 };
  }

  const suffixes: [string, ArmorSlot][] = [
    ["_helmet", "head"],
    ["_chestplate", "torso"],
    ["_leggings", "legs"],
    ["_boots", "feet"],
  ];
  for (const [suffix, slot] of suffixes) {
    if (!name.endsWith(suffix)) continue;
    const mat = name.slice(0, -suffix.length);
    const protection = ARMOR_PROTECTION[mat];
    if (protection === undefined) return null;
    const isLeather = mat === "leather";
    return {
      slot,
      protection,
      insulation: isLeather ? 1 : 0,
      powderWalk: isLeather && slot === "feet" ? 1 : 0,
      light: 0,
      block: 0,
    };
  }
  return null;
}

function isColdBiomeName(biomeName: string | null): boolean {
  if (!biomeName) return false;
  return /snow|frozen|ice|grove|jagged_peaks|cold/i.test(biomeName);
}

/** Computes live context weights directly from observable body temperature, nearby powder snow, biome, light, and threats. */
export function gearWeightsOf(bot: Bot): GearContextWeights {
  const freezing = freezingOf(bot.entity ?? {});
  const feetPos = bot.entity?.position?.floored?.();
  const feetBlock = feetPos && typeof bot.blockAt === "function" ? bot.blockAt(feetPos) : null;
  const biomeName =
    (feetBlock?.biome && (bot.registry?.biomes?.[feetBlock.biome.id]?.name || feetBlock.biome.name)) || null;
  const powderNear =
    feetBlock?.name === "powder_snow" ||
    (typeof bot.blockAt === "function" && Boolean(feetPos) && scanMatchingBlocks(bot, (n) => n === "powder_snow", 4, 8).length > 0);

  const me = bot.entity?.position;
  const hostileClose =
    Boolean(me) &&
    Object.values(bot.entities ?? {}).some(
      (e) => e && e !== bot.entity && e.isValid !== false && isHostile(e) && e.position.distanceTo(me!) <= 10,
    );

  const armorSlots: ArmorSlot[] = ["head", "torso", "legs", "feet"];
  const hasEquippedInsulation = armorSlots.some((s) => {
    const cur = bot.inventory.slots?.[SLOT_INDEX[s]];
    return cur ? (classifyGearAttributes(cur.name)?.insulation ?? 0) > 0 : false;
  });

  const subZeroRisk = freezing > 0 || powderNear || (isColdBiomeName(biomeName) && !hostileClose);
  const powderWalk = powderNear ? 9 : subZeroRisk ? 6 : 0;
  const insulation = freezing > 0 || powderNear ? 7 : isColdBiomeName(biomeName) && !hostileClose ? 5 : 0;
  const darkAmbient = (feetBlock?.light ?? 15) < 8 && (!bot.time || !bot.time.isDay);

  return {
    protection: hostileClose ? 1.5 : 1.0,
    insulation,
    powderWalk,
    light: darkAmbient && !hostileClose ? 1.0 : 0,
    block: hostileClose ? 1.5 : 1.0,
    hasEquippedInsulation,
  };
}

export function scoreGear(
  attrs: GearAttributes,
  weights: GearContextWeights,
  alreadyInsulatedElsewhere: boolean,
): number {
  const effectiveInsulation = alreadyInsulatedElsewhere && attrs.powderWalk === 0 ? 0.15 : 1;
  return (
    attrs.protection * weights.protection +
    attrs.powderWalk * weights.powderWalk +
    attrs.insulation * weights.insulation * effectiveInsulation +
    attrs.block * weights.block +
    attrs.light * weights.light
  );
}

interface GearUpgrade {
  slot: Exclude<EquipSlot, "hand">;
  item: InventoryItem;
  score: number;
}

function findGearUpgrades(bot: Bot, filterName?: string): GearUpgrade[] {
  const weights = gearWeightsOf(bot);
  const carryHasLeatherBoots = bot.inventory.items().some((i) => i.name === "leather_boots") ||
    bot.inventory.slots?.[SLOT_INDEX.feet]?.name === "leather_boots";

  const bestBySlot = new Map<Exclude<EquipSlot, "hand">, GearUpgrade>();
  for (const item of bot.inventory.items()) {
    if (filterName && item.name !== filterName) continue;
    const spec = classifyGearAttributes(item.name);
    if (!spec) continue;
    // Off-hand lights only auto-equip when ambient darkness warrants light (or explicitly requested).
    if (spec.slot === "off-hand" && spec.light > 0 && !filterName && weights.light <= 0) continue;

    const insulatedElsewhere =
      (weights.hasEquippedInsulation && bot.inventory.slots?.[SLOT_INDEX[spec.slot]]?.name !== `leather_${spec.slot}`) ||
      (carryHasLeatherBoots && spec.slot !== "feet");

    const candScore = scoreGear(spec, weights, insulatedElsewhere);
    const currentItem = bot.inventory.slots?.[SLOT_INDEX[spec.slot]] ?? null;
    const currentSpec = currentItem ? classifyGearAttributes(currentItem.name) : null;
    const currentScore = currentSpec ? scoreGear(currentSpec, weights, insulatedElsewhere) : 0;

    if (candScore <= currentScore + 0.01) continue;
    const prev = bestBySlot.get(spec.slot);
    if (!prev || candScore > prev.score) {
      bestBySlot.set(spec.slot, { slot: spec.slot, item, score: candScore });
    }
  }
  return [...bestBySlot.values()];
}

/** Equips context-optimal wearable gear (balancing impact armor vs. sub-zero leather insulation / powder-snow boots) and off-hand shield/light. */
export const equipGear: Skill<MinecraftCtx> = {
  name: "equip_gear",
  description:
    "Put on optimal carried armor or climate gear and off-hand shield/lantern only (not hand tools — tools stay in inventory and are equipped automatically by skills; completes immediately with no doneWhen needed).",
  parts: ["hands"],
  effects: { inventory: "none", movesAgent: false, world: false },

  canRun(ctx, target) {
    if (target === undefined) return findGearUpgrades(ctx.bot).length > 0;
    const name = parseItemNameTarget(target);
    return name !== null && findGearUpgrades(ctx.bot, name).length > 0;
  },

  whyBlocked(ctx, target) {
    if (!ctx?.bot || this.canRun(ctx, target)) return null;
    return "no unequipped armor or off-hand shield/lantern upgrade in inventory (hand tools stay in inventory and are equipped automatically by skills)";
  },

  async run(ctx, target, signal) {
    const { bot } = ctx;
    const filterName = target === undefined ? undefined : (parseItemNameTarget(target) ?? "");
    if (filterName === "") return { status: "failed", reason: `invalid gear target "${target}"` };

    const upgrades = findGearUpgrades(bot, filterName);
    if (upgrades.length === 0) return { status: "failed", reason: "no carried gear improvement for current conditions" };

    const equipped: string[] = [];
    try {
      for (const up of upgrades) {
        if (signal.aborted) return { status: "interrupted" };
        await watched(bot, "equip", {}, () => doEquipSlot(bot, up.item, up.slot), signal);
        equipped.push(up.item.name);
      }
      return { status: "done", changes: { equipped } };
    } catch (error) {
      if (signal.aborted) return { status: "interrupted" };
      return { status: "failed", reason: error instanceof Error ? error.message : String(error) };
    }
  },
};
