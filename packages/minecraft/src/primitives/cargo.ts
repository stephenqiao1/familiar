import type { Bot } from "mineflayer";
import type { Entity } from "../mc-types.js";
import { doEquip } from "./equip.js";
import { doLookAt } from "./look-at.js";
import { doMoveItem } from "./move-item.js";
import { doUseOnEntity } from "./use-on.js";
import { doClose, rememberOpen, type OpenContainer } from "./windows.js";

const PACK_ANIMALS = new Set(["donkey", "mule", "llama", "trader_llama"]);

/** Whether `entity` is a cargo-carrying vehicle or pack animal (`chest_boat`, `chest_minecart`, `donkey`, `mule`, `llama`). */
export function isCargoVehicleEntity(entity: Entity): boolean {
  const name = entity.name ?? "";
  return name === "chest_minecart" || name === "chest_boat" || name.endsWith("_chest_boat") || PACK_ANIMALS.has(name);
}

/** Whether `entity` is a rideable pack animal that requires sneaking to open its chest instead of mounting. */
export function isPackAnimalEntity(entity: Entity): boolean {
  return PACK_ANIMALS.has(entity.name ?? "");
}

async function raceAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T | null> {
  if (signal?.aborted) return null;
  let stop = () => {};
  const stopped = new Promise<null>((resolve) => {
    stop = () => resolve(null);
    signal?.addEventListener("abort", stop, { once: true });
  });
  try {
    return await Promise.race([promise, stopped]);
  } finally {
    signal?.removeEventListener("abort", stop);
  }
}

/**
 * Opens the storage inventory of a cargo entity (`chest_boat`, `chest_minecart`, or chested `donkey`/`mule`/`llama`).
 * For rideable pack animals, holds `sneak` while opening so Minecraft opens the saddle/chest UI instead of mounting.
 */
export async function doOpenCargoEntity(
  bot: Bot,
  entity: Entity,
  signal?: AbortSignal,
): Promise<OpenContainer | null> {
  if (signal?.aborted || !isCargoVehicleEntity(entity)) return null;
  await doLookAt(bot, entity.position.offset(0, (entity.height ?? 0.8) / 2, 0));
  if (signal?.aborted) return null;

  const needsSneak = isPackAnimalEntity(entity);
  if (needsSneak) bot.setControlState("sneak", true);

  try {
    const botAny = bot as unknown as {
      openEntity?: (e: Entity) => Promise<OpenContainer>;
      openContainer?: (e: Entity) => Promise<OpenContainer>;
    };
    const opening =
      typeof botAny.openEntity === "function"
        ? botAny.openEntity(entity)
        : typeof botAny.openContainer === "function"
          ? botAny.openContainer(entity)
          : null;
    if (!opening) return null;

    const container = await raceAbort(opening, signal);
    if (container) {
      rememberOpen(bot, container);
      return container;
    }
    opening.then((late) => bot.closeWindow(late), () => {});
    return null;
  } finally {
    if (needsSneak) bot.setControlState("sneak", false);
  }
}

/**
 * Doorway primitive for loading carried items into a `chest_boat`, `chest_minecart`, or chested pack animal.
 * Opens the cargo entity, deposits up to the requested counts, closes cleanly, and returns deposited counts.
 */
export async function doLoadCargo(
  bot: Bot,
  entity: Entity,
  items: readonly { name: string; count: number }[],
  signal?: AbortSignal,
): Promise<Record<string, number> | null> {
  if (signal?.aborted || items.length === 0) return null;
  const container = await doOpenCargoEntity(bot, entity, signal);
  if (!container) return null;

  const loaded: Record<string, number> = {};
  try {
    for (const want of items) {
      if (signal?.aborted) break;
      const carried = bot.inventory.items().filter((i) => i.name === want.name);
      const qty = Math.min(want.count, carried.reduce((sum, i) => sum + i.count, 0));
      if (!carried[0] || qty <= 0) continue;
      await doMoveItem(container, carried[0].type, qty, "in");
      loaded[want.name] = (loaded[want.name] ?? 0) + qty;
    }
    return loaded;
  } finally {
    await doClose(bot);
  }
}

/**
 * Doorway primitive for unloading items from a `chest_boat`, `chest_minecart`, or chested pack animal.
 * When `items` is omitted, withdraws all available stacks from the cargo container.
 */
export async function doUnloadCargo(
  bot: Bot,
  entity: Entity,
  items?: readonly { name: string; count: number }[],
  signal?: AbortSignal,
): Promise<Record<string, number> | null> {
  if (signal?.aborted) return null;
  const container = await doOpenCargoEntity(bot, entity, signal);
  if (!container) return null;

  const unloaded: Record<string, number> = {};
  try {
    const cargoItems = container.containerItems();
    const targets =
      items && items.length > 0
        ? items
        : Object.entries(
            cargoItems.reduce<Record<string, number>>((acc, it) => {
              acc[it.name] = (acc[it.name] ?? 0) + it.count;
              return acc;
            }, {}),
          ).map(([name, count]) => ({ name, count }));

    for (const want of targets) {
      if (signal?.aborted) break;
      const stacks = container.containerItems().filter((i) => i.name === want.name);
      const qty = Math.min(want.count, stacks.reduce((sum, i) => sum + i.count, 0));
      if (!stacks[0] || qty <= 0) continue;
      await doMoveItem(container, stacks[0].type, qty, "out");
      unloaded[want.name] = (unloaded[want.name] ?? 0) + qty;
    }
    return unloaded;
  } finally {
    await doClose(bot);
  }
}

/** Doorway primitive for attaching a carried `chest` onto a tamed `donkey`, `mule`, or `llama`. */
export async function doEquipChestOnMount(bot: Bot, entity: Entity): Promise<boolean> {
  if (!isPackAnimalEntity(entity)) return false;
  const chest = bot.inventory.items().find((i) => i.name === "chest");
  if (!chest) return false;
  await doEquip(bot, chest);
  await doUseOnEntity(bot, entity);
  return true;
}

/** Doorway primitive for attaching a carried `lead` onto a nearby animal/pack mount. */
export async function doLeadEntity(bot: Bot, entity: Entity): Promise<boolean> {
  const lead = bot.inventory.items().find((i) => i.name === "lead");
  if (!lead) return false;
  await doEquip(bot, lead);
  await doUseOnEntity(bot, entity);
  return true;
}
