import { Vec3 } from "vec3";
import type { EncodableBot } from "./encodable-bot.js";

interface BlockQuery {
  test(name: string): boolean;
  radius: number;
  limit: number;
}

interface Group extends BlockQuery {
  hits: { pos: Vec3; d: number }[];
  farthest: number;
}

function keepNearest(group: Group) {
  const { hits, limit } = group;
  hits.sort((a, b) => a.d - b.d);
  if (hits.length > limit) {
    hits.length = limit;
    group.farthest = hits[limit - 1]!.d;
  }
}

/** One walk of the world per observation. Each group keeps its own radius and nearest-first quota. */
export function scanBlockGroups<K extends string>(bot: EncodableBot, queries: Record<K, BlockQuery>): Record<K, Vec3[]> {
  const keys = Object.keys(queries) as K[];
  const groups: Group[] = keys.map((key) => ({ ...queries[key], hits: [], farthest: Infinity }));
  const byState = new Map<number, Group[]>();
  let radius = -1;
  for (const block of bot.registry.blocksArray) {
    // A campfire, for example, can be both a useful block and a light source.
    const matches = groups.filter((g) => g.limit > 0 && g.test(block.name));
    if (!matches.length) continue;
    for (const g of matches) radius = Math.max(radius, g.radius);
    for (let s = block.minStateId; s <= block.maxStateId; s++) byState.set(s, matches);
  }

  const me = bot.entity.position;
  const feet = me.floored();
  const cursor = new Vec3(0, 0, 0);
  for (let x = feet.x - radius; x <= feet.x + radius; x++) {
    for (let y = feet.y - radius; y <= feet.y + radius; y++) {
      const remaining = radius * radius - (x - me.x) ** 2 - (y - me.y) ** 2;
      if (remaining < 0) continue;
      const reach = Math.sqrt(remaining);
      const end = Math.floor(me.z + reach);
      for (let z = Math.ceil(me.z - reach); z <= end; z++) {
        cursor.set(x, y, z);
        const state = bot.world.getBlockStateId(cursor);
        const matches = state === undefined ? undefined : byState.get(state);
        if (!matches) continue;
        const d = cursor.distanceTo(me);
        for (const g of matches) {
          if (d > g.radius || d >= g.farthest) continue;
          g.hits.push({ pos: cursor.clone(), d });
          // Bound memory in stone or dense crops. Stable sorting keeps earlier ties.
          if (g.hits.length === 2 * g.limit) keepNearest(g);
        }
      }
    }
  }
  const result = {} as Record<K, Vec3[]>;
  groups.forEach((group, i) => {
    keepNearest(group);
    result[keys[i]!] = group.hits.map((hit) => hit.pos);
  });
  return result;
}

/** Positions matching the name predicate within radius of the bot, nearest first. */
export function scanBlocks(bot: EncodableBot, test: (name: string) => boolean, radius: number, limit: number): Vec3[] {
  return scanBlockGroups(bot, { blocks: { test, radius, limit } }).blocks;
}

export function posId(pos: Vec3): string {
  return `pos:${pos.x},${pos.y},${pos.z}`;
}
