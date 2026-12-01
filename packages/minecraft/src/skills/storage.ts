import type { ItemWant, SkillResult } from "@familiar/contracts";
import type { Bot } from "mineflayer";
import { posId } from "../encode/scan-blocks.js";
import { isContainer } from "../encode/scan-useful-blocks.js";
import type { Block } from "../mc-types.js";
import { blockOf } from "../primitives/aim.js";
import type { MinecraftCtx } from "../skill-context.js";

// Helpers shared by the storage skills (take_items, deposit_items).

/** What the goal wants that the bot doesn't carry yet. */
export function stillWanted(wants: readonly ItemWant[], carried: Record<string, number>): ItemWant[] {
  return wants.map((w) => ({ item: w.item, count: w.count - (carried[w.item] ?? 0) })).filter((w) => w.count > 0);
}

/** The container block a target points at (pos:x,y,z, nearest:chest, ahead, ...), or null if the target is not one. */
export function containerAt(bot: Bot, target: string): Block | null {
  const block = blockOf(bot, target);
  return block && isContainer(block.name) ? block : null;
}

/** The target's container, or with no target the base chest. */
export function chosenContainer(ctx: MinecraftCtx, target: string | undefined): Block | null {
  if (!target && !ctx.base?.chest) return null;
  return containerAt(ctx.bot, target ?? posId(ctx.base.chest!));
}

/** Does a storage skill's work at the container it chose, and reports that container as what the run was aimed at. */
export async function atContainer(chest: Block, work: () => Promise<SkillResult>): Promise<SkillResult> {
  return { ...(await work()), aimedAt: posId(chest.position) };
}
