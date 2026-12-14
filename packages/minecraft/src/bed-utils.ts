import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";

const HEAD_OFFSET_FROM_FOOT: Record<string, [number, number, number]> = {
  north: [0, 0, -1],
  south: [0, 0, 1],
  east: [1, 0, 0],
  west: [-1, 0, 0],
};

const FOOT_OFFSET_FROM_HEAD: Record<string, [number, number, number]> = {
  north: [0, 0, 1],
  south: [0, 0, -1],
  east: [-1, 0, 0],
  west: [1, 0, 0],
};

export const isBedBlockName = (name: string): boolean => name.endsWith("_bed");

function readProps(block: { getProperties?: () => Record<string, unknown>; _properties?: Record<string, unknown> } | null): Record<string, unknown> | null {
  if (!block) return null;
  if (typeof block.getProperties === "function") return block.getProperties();
  return block._properties ?? null;
}

/**
 * Normalizes either half (`part=foot` or `part=head`) of a 2-block Minecraft bed to its canonical `head` block coordinate.
 * Preserves `pos` as-is when block properties are absent (e.g. single-block unit-test beds).
 */
export function bedHeadOf(bot: Pick<Bot, "blockAt">, pos: Vec3): Vec3 {
  const floored = pos.floored();
  const block = bot.blockAt(floored);
  if (!block || !isBedBlockName(block.name)) return floored;
  const props = readProps(block as never);
  if (!props || props.part !== "foot" || typeof props.facing !== "string") {
    return block.position.floored();
  }
  const delta = HEAD_OFFSET_FROM_FOOT[props.facing];
  if (!delta) return block.position.floored();
  const candidate = block.position.floored().offset(delta[0], delta[1], delta[2]);
  const headBlock = bot.blockAt(candidate);
  return headBlock && isBedBlockName(headBlock.name) ? candidate : block.position.floored();
}

/** Returns both `[head, foot]` coordinates of a bed when loaded, or `[floored]` for single-block test beds. */
export function bedHalvesOf(bot: Pick<Bot, "blockAt">, pos: Vec3): Vec3[] {
  const head = bedHeadOf(bot, pos);
  const headBlock = bot.blockAt(head);
  const props = readProps(headBlock as never);
  if (props && props.part === "head" && typeof props.facing === "string") {
    const delta = FOOT_OFFSET_FROM_HEAD[props.facing];
    if (delta) {
      const foot = head.offset(delta[0], delta[1], delta[2]);
      const footBlock = bot.blockAt(foot);
      if (footBlock && isBedBlockName(footBlock.name)) return [head, foot];
    }
  }
  return [head];
}

/** True when `a` and `b` refer to the same physical 2-block Minecraft bed. */
export function sameBed(bot: Pick<Bot, "blockAt">, a: Vec3, b: Vec3): boolean {
  return bedHeadOf(bot, a).equals(bedHeadOf(bot, b));
}

/** True when either half of the bed at `pos` has Minecraft's `occupied=true` block-state property. */
export function isBedOccupied(bot: Pick<Bot, "blockAt">, pos: Vec3): boolean {
  for (const halfPos of bedHalvesOf(bot, pos)) {
    const block = bot.blockAt(halfPos);
    if (!block || !isBedBlockName(block.name)) continue;
    const props = readProps(block as never);
    if (props?.occupied === true || props?.occupied === "true") return true;
  }
  return false;
}
