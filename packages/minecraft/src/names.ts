import type { Bot } from "mineflayer";
import { droppedItemNameOf } from "./senses.js";
import { visibleDropsNear } from "./skills/survival-helpers.js";

// The game's own names, for telling a word that names a thing in the game from any other word,
// and the names of what stands close around the body (the ground it walks on is not in the
// state's list of things of interest, but the bot has plainly met it).

/** Whether a word is the game's name for an item, a block or a creature. */
export function gameNames(bot: Bot): (word: string) => boolean {
  const { itemsByName, blocksByName, entitiesByName } = bot.registry;
  return (word) => word in itemsByName || word in blocksByName || word in entitiesByName;
}

/** Every name of a thing in the game: items, blocks and creatures. */
export function allGameNames(bot: Bot): string[] {
  const { itemsByName, blocksByName, entitiesByName } = bot.registry;
  return [...new Set([...Object.keys(itemsByName), ...Object.keys(blocksByName), ...Object.keys(entitiesByName)])];
}

/** The names of the blocks within a few steps of the body (air left out). */
export function blockNamesAround(bot: Bot, across = 3, up = 3, down = 2): string[] {
  const at = bot.entity?.position?.floored();
  if (!at) return [];
  const names = new Set<string>();
  for (let x = -across; x <= across; x++) for (let y = -down; y <= up; y++) for (let z = -across; z <= across; z++) {
    const name = bot.blockAt(at.offset(x, y, z))?.name;
    if (name && name !== "air" && name !== "cave_air") names.add(name);
  }
  return [...names];
}

/**
 * How things stand at the body, as facts in plain words: what is held, whether it is in water,
 * and what lies dropped close by. Kept with each try of a way to get a thing, so that tries that
 * gave it can be told from tries that gave nothing.
 */
export function circumstances(bot: Bot, around = 8, most = 5): string[] {
  const me = bot.entity?.position;
  if (!me) return [];
  const lying = [...new Set(visibleDropsNear(bot, me, around).map(droppedItemNameOf).filter((n): n is string => n !== null))].slice(0, most);
  const water = (bot.entity as { isInWater?: boolean }).isInWater === true;
  return [bot.heldItem ? `holding ${bot.heldItem.name}` : "hands empty", water ? "in water" : "on dry ground", ...lying.map((name) => `${name} left lying close by`)];
}

/** A drop too rare to be a way to get a thing (a zombie's iron ingot). */
const RARE_DROP = 0.1;

/**
 * Where every thing in the game comes from, by the game's own tables: the block that gives it when
 * harvested, and the creature that gives it when hunted (a hostile one is no way to get a thing).
 * For a track whose agents start out knowing this.
 */
export function gameWays(bot: Bot): { skill: string; kind: string; item: string }[] {
  type Loot = Record<string, { drops?: { item?: string; dropChance?: number; silkTouch?: boolean }[] }>;
  const { blockLoot, entityLoot, entitiesByName } = bot.registry as unknown as { blockLoot?: Loot; entityLoot?: Loot; entitiesByName: Record<string, { type?: string; category?: string }> };
  const from = (loot: Loot | undefined, skill: string, counts: (kind: string) => boolean) =>
    Object.entries(loot ?? {}).flatMap(([kind, { drops = [] }]) =>
      counts(kind) ? [...new Set(drops.filter((d) => d.item && !d.silkTouch && (d.dropChance ?? 1) >= RARE_DROP).map((d) => d.item!))].map((item) => ({ skill, kind, item })) : [],
    );
  const hostile = (kind: string) => entitiesByName[kind]?.type === "hostile" || entitiesByName[kind]?.category === "Hostile mobs";
  return [...from(blockLoot, "harvest", () => true), ...from(entityLoot, "attack", (kind) => !hostile(kind))];
}
