import type { ItemWant } from "@familiar/contracts";
import type { Bot } from "mineflayer";
import { countByName } from "./encode/encode-self.js";
import { carriedFamilyCount, matchesItemFamily, resourceName } from "./resources.js";

// A standing instruction belongs to the bot. A temporary plan's ingredients are never locked.
const reserves = new WeakMap<Bot, ItemWant>();

export function setReserve(bot: Bot, want: ItemWant | null): void {
  if (!want) {
    reserves.delete(bot);
    return;
  }
  const item = resourceName(want.item);
  if (!Number.isSafeInteger(want.count) || want.count < 1 ||
      (!Object.hasOwn(bot.registry.itemsByName, item) && !Object.keys(bot.registry.itemsByName).some(name => matchesItemFamily(name, item)))) {
    throw new Error("Expected a positive count and a known inventory item or family");
  }
  reserves.set(bot, { item, count: want.count });
}

export function standingReserve(bot: Bot): Readonly<ItemWant> | undefined {
  return reserves.get(bot);
}

/** Automatic gathering can restore the floor even after the original plan was replaced. */
export function gatheringWants(bot: Bot, temporary: readonly ItemWant[]): readonly ItemWant[] {
  const reserve = reserves.get(bot);
  return reserve ? [reserve, ...temporary] : temporary;
}

export function reserveNote(bot: Bot): string | null {
  const want = reserves.get(bot);
  if (!want) return null;
  const have = carriedFamilyCount(countByName(bot.inventory.items()), want.item);
  return "Keep " + want.count + " " + want.item + " in inventory. Have " + have +
    (have < want.count ? ". Replenish " + (want.count - have) + " when safe." : ". Only use the surplus.");
}

/** Allocate a single floor across species and stacks. Other minimums overlap it. */
export function retain(counts: Record<string, number>, want: ItemWant, keep: Record<string, number>): void {
  let left = want.count;
  for (const [name, amount] of Object.entries(counts)) {
    if (!matchesItemFamily(name, want.item)) continue;
    const n = Math.min(left, amount);
    keep[name] = Math.max(keep[name] ?? 0, n);
    left -= n;
    if (!left) break;
  }
}

export function retainReserve(bot: Bot, counts: Record<string, number>, keep: Record<string, number>): void {
  const want = reserves.get(bot);
  if (want) retain(counts, want, keep);
}

export function spendableInventory(bot: Bot, counts = countByName(bot.inventory.items())): Record<string, number> {
  if (!reserves.has(bot)) return counts;
  const keep: Record<string, number> = {};
  retainReserve(bot, counts, keep);
  const free = { ...counts };
  for (const [name, n] of Object.entries(keep)) {
    if (free[name] === n) delete free[name];
    else free[name] = free[name]! - n;
  }
  return free;
}

export function spendableStacks(bot: Bot): ReturnType<Bot["inventory"]["items"]> {
  const items = bot.inventory.items();
  if (!reserves.has(bot)) return items;
  const keep: Record<string, number> = {};
  retainReserve(bot, countByName(items), keep);
  return items.flatMap(item => {
    const n = Math.min(keep[item.name] ?? 0, item.count);
    if (!n) return [item];
    keep[item.name] = keep[item.name]! - n;
    if (n === item.count) return [];
    // Preserve the Mineflayer item prototype and slot for equip.
    return [Object.assign(Object.create(Object.getPrototypeOf(item)), item, { count: item.count - n }) as typeof item];
  });
}

/** Check the whole batch against live inventory. Any mix of matching species may satisfy the floor. */
export function canSpend(bot: Bot, costs: Record<string, number>, counts?: Record<string, number>): boolean {
  const want = reserves.get(bot);
  if (!want) return true;
  const cost = carriedFamilyCount(costs, want.item);
  return !cost || carriedFamilyCount(counts ?? countByName(bot.inventory.items()), want.item) - cost >= want.count;
}

export function checkSpend(bot: Bot, costs: Record<string, number>, counts?: Record<string, number>): void {
  if (!canSpend(bot, costs, counts)) throw new Error("Would use reserved items. " + reserveNote(bot));
}
