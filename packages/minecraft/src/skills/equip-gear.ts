import type { Skill } from "@familiar/contracts";
import type { Bot } from "mineflayer";
import { doEquipSlot, type EquipSlot } from "../primitives/equip.js";
import { watched } from "../primitives/watch.js";
import type { MinecraftCtx } from "../skill-context.js";
import { parseItemNameTarget } from "./survival-helpers.js";

type InventoryItem = ReturnType<Bot["inventory"]["items"]>[number];

const ARMOR_TIER: Record<string, number> = {
  leather: 0,
  golden: 1,
  chainmail: 2,
  turtle: 2,
  iron: 3,
  diamond: 4,
  netherite: 5,
};

const SLOT_INDEX: Record<Exclude<EquipSlot, "hand">, number> = {
  head: 5,
  torso: 6,
  legs: 7,
  feet: 8,
  "off-hand": 45,
};

interface GearSpec {
  slot: Exclude<EquipSlot, "hand">;
  tier: number;
}

function classifyGear(name: string): GearSpec | null {
  if (name === "shield") return { slot: "off-hand", tier: 1 };
  if (name === "turtle_helmet") return { slot: "head", tier: ARMOR_TIER.turtle! };

  const suffixes: [string, Exclude<EquipSlot, "hand" | "off-hand">][] = [
    ["_helmet", "head"],
    ["_chestplate", "torso"],
    ["_leggings", "legs"],
    ["_boots", "feet"],
  ];
  for (const [suffix, slot] of suffixes) {
    if (!name.endsWith(suffix)) continue;
    const mat = name.slice(0, -suffix.length);
    const tier = ARMOR_TIER[mat];
    if (tier !== undefined) return { slot, tier };
  }
  return null;
}

function equippedTierAt(bot: Bot, slot: Exclude<EquipSlot, "hand">): number {
  const current = bot.inventory.slots?.[SLOT_INDEX[slot]] ?? null;
  if (!current) return -1;
  if (slot === "off-hand") return current.name === "shield" ? 1 : -1;
  return classifyGear(current.name)?.tier ?? -1;
}

interface GearUpgrade {
  slot: Exclude<EquipSlot, "hand">;
  item: InventoryItem;
  tier: number;
}

function findGearUpgrades(bot: Bot, filterName?: string): GearUpgrade[] {
  const bestBySlot = new Map<Exclude<EquipSlot, "hand">, GearUpgrade>();
  for (const item of bot.inventory.items()) {
    if (filterName && item.name !== filterName) continue;
    const spec = classifyGear(item.name);
    if (!spec) continue;
    const currentTier = equippedTierAt(bot, spec.slot);
    if (spec.tier <= currentTier) continue;
    const prev = bestBySlot.get(spec.slot);
    if (!prev || spec.tier > prev.tier) {
      bestBySlot.set(spec.slot, { slot: spec.slot, item, tier: spec.tier });
    }
  }
  return [...bestBySlot.values()];
}

/** Equips any strictly better carried armor (head/torso/legs/feet) and off-hand shield. */
export const equipGear: Skill<MinecraftCtx> = {
  name: "equip_gear",
  description: "Put on any carried armor upgrade (helmet, chestplate, leggings, boots) or off-hand shield.",
  parts: ["hands"],

  canRun(ctx, target) {
    if (target === undefined) return findGearUpgrades(ctx.bot).length > 0;
    const name = parseItemNameTarget(target);
    return name !== null && findGearUpgrades(ctx.bot, name).length > 0;
  },

  async run(ctx, target, signal) {
    const { bot } = ctx;
    const filterName = target === undefined ? undefined : (parseItemNameTarget(target) ?? "");
    if (filterName === "") return { status: "failed", reason: `invalid gear target "${target}"` };

    const upgrades = findGearUpgrades(bot, filterName);
    if (upgrades.length === 0) return { status: "failed", reason: "no carried armor or shield upgrade" };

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
