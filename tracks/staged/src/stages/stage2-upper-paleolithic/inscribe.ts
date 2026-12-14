// External Symbolic Offloading Skill (`inscribe`):
// places a carried wooden sign (`*_sign`) on nearby solid ground and carves a compact root-grammar
// proposition (`"danger lava north forty"`, `"origin snare"`, `"gather fullmoon"`, `"day 12 moon 0"`)
// into the physical world so passing agents read it into `Wernicke` even when the author is absent.

import type { Skill } from "@familiar/contracts";
import {
  doPlaceNearby,
  doWriteSign,
  findPlacementSpot,
  posId,
  scanBlocks,
  sleepFor,
  watched,
  type MinecraftCtx,
} from "@familiar/minecraft";
import type { Bot } from "mineflayer";

type InventoryItem = ReturnType<Bot["inventory"]["items"]>[number];

function findCarriedStandingSign(bot: Bot): InventoryItem | null {
  return (
    bot.inventory
      .items()
      .find((i) => i.count > 0 && i.name.endsWith("_sign") && !i.name.includes("hanging_sign")) ?? null
  );
}

function alreadyInscribedNear(bot: Bot, text: string): boolean {
  const norm = text.trim().toLowerCase().replace(/\s+/g, " ");
  if (!norm) return true;
  for (const pos of scanBlocks(bot, (n) => n.endsWith("_sign"), 12, 12)) {
    const blk = bot.blockAt(pos) as { getSignText?: () => [string, (string | undefined)?] } | null;
    if (!blk || typeof blk.getSignText !== "function") continue;
    const raw = [blk.getSignText()?.[0] ?? "", blk.getSignText()?.[1] ?? ""]
      .join(" ")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
    if (raw && (raw.includes(norm) || norm.includes(raw))) return true;
  }
  return false;
}

function resolveProposition(ctx: MinecraftCtx, target: string | undefined): { text: string; reason: string } | null {
  if (target && target.trim().length > 0) {
    const clean = target.replace(/^text:/i, "").trim();
    if (!clean) return null;
    return { text: clean, reason: "explicit proposition" };
  }
  const suggested = ctx.inscriptionToLeave?.() ?? null;
  if (!suggested || !suggested.text.trim()) return null;
  if (alreadyInscribedNear(ctx.bot, suggested.text)) return null;
  return suggested;
}

export const inscribe: Skill<MinecraftCtx> = {
  name: "inscribe",
  description:
    "Place a carried wooden sign and carve a symbolic proposition (hazard warning, resource bearing, snare marker, or lunar calendar tally) for absent peers.",
  parts: ["legs", "hands", "head"],

  canRun(ctx, target) {
    const signItem = findCarriedStandingSign(ctx.bot);
    if (!signItem || findPlacementSpot(ctx.bot, false) === null) return false;
    return resolveProposition(ctx, target) !== null;
  },

  async run(ctx, target, signal) {
    const { bot } = ctx;
    const signItem = findCarriedStandingSign(bot);
    if (!signItem) return { status: "failed", reason: "carrying no wooden sign" };
    const prop = resolveProposition(ctx, target);
    if (!prop) return { status: "failed", reason: "no un-inscribed proposition to record here" };
    if (findPlacementSpot(bot, false) === null) return { status: "failed", reason: "no clear ground nearby for a sign" };

    try {
      const placedPos = await watched(bot, "place_block", {}, () => doPlaceNearby(bot, signItem, false), signal);
      await sleepFor(140, signal).catch(() => {});
      const signBlock = bot.blockAt(placedPos);
      if (!signBlock || !signBlock.name.endsWith("_sign")) {
        return { status: "failed", reason: "placed sign block did not appear" };
      }
      await watched(bot, "use_on", { block: placedPos }, () => doWriteSign(bot, signBlock, prop.text), signal);
      await sleepFor(160, signal).catch(() => {});
      ctx.log(`inscribe: carved "${prop.text}" on ${signBlock.name} at (${placedPos.x}, ${placedPos.y}, ${placedPos.z}) (${prop.reason})`);
      return {
        status: "done",
        aimedAt: posId(placedPos),
        changes: { inscribed: prop.text, sign: signBlock.name },
      };
    } catch (error) {
      if (signal.aborted) return { status: "interrupted" };
      return { status: "failed", reason: error instanceof Error ? error.message : String(error) };
    }
  },
};
