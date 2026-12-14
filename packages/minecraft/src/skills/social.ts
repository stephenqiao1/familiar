import type { Skill } from "@familiar/contracts";
import { foodValue } from "../foods.js";
import { clearLine } from "../encode/bearing.js";
import { posId, scanBlocks } from "../encode/scan-blocks.js";
import { isHearth } from "../encode/scan-useful-blocks.js";
import { doDrop } from "../primitives/drop-item.js";
import { doLookAt } from "../primitives/look-at.js";
import { canBotSpeak, doSpeak } from "../primitives/speak.js";
import { doStep } from "../primitives/step.js";
import { watched } from "../primitives/watch.js";
import { resolveTarget } from "../resolve-target.js";
import type { MinecraftCtx } from "../skill-context.js";
import { parseTarget } from "../target.js";

const HEARTH_SCAN_RADIUS = 16;
const SHARE_RANGE = 2.5;
const HEARTH_RANGE = 3;

function compactRootWords(raw: string | undefined): string {
  if (!raw) return "";
  return raw
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && w.length <= 14)
    .slice(0, 6)
    .join(" ");
}

/** Utters 1 to 4 simple English root words (e.g. target "fire wood" or "danger zombie north") to nearby peers. */
export const speak: Skill<MinecraftCtx> = {
  name: "speak",
  description: "Utter 1 to 4 simple root words to nearby campmates (e.g. target 'fire wood', 'share food', 'danger zombie north').",
  parts: ["head"],

  canRun(ctx, target) {
    const words = compactRootWords(target);
    return words.length > 0 && canBotSpeak(ctx.bot, words);
  },

  async run(ctx, target) {
    const words = compactRootWords(target);
    if (!words) return { status: "failed", reason: "no root words given" };
    if (!doSpeak(ctx.bot, words)) return { status: "done", changes: { throttled: true } };
    return { status: "done", changes: { spoke: words } };
  },
};

const TOUCH_RANGE = 2.5;

function nearestLitHearth(ctx: MinecraftCtx) {
  const me = ctx.bot.entity.position;
  const spots = scanBlocks(ctx.bot, isHearth, HEARTH_SCAN_RADIUS, 16);
  for (const pos of spots) {
    const block = ctx.bot.blockAt(pos);
    if (!block || block.getProperties?.()?.lit === false) continue;
    if (pos.distanceTo(me) <= TOUCH_RANGE || clearLine(ctx.bot, pos.offset(0.5, 0.5, 0.5))) return pos;
  }
  return null;
}

function nearestPeer(ctx: MinecraftCtx, maxDist = 20) {
  const me = ctx.bot.entity.position;
  const playerModes = (ctx.bot as unknown as { players?: Record<string, { gamemode?: number }> }).players;
  return (
    Object.values(ctx.bot.entities)
      .filter((e) => {
        if (e.id === ctx.bot.entity.id || e.type !== "player") return false;
        if (e.username && playerModes?.[e.username]?.gamemode === 3) return false;
        const dist = e.position.distanceTo(me);
        return dist <= maxDist && (dist <= TOUCH_RANGE || clearLine(ctx.bot, e.position.offset(0, (e.height ?? 1.62) / 2, 0)));
      })
      .sort((a, b) => a.position.distanceTo(me) - b.position.distanceTo(me))[0] ?? null
  );
}

/** Walks to gather beside a lit campfire (or nearest campmate when no fire is lit nearby). */
export const gatherAtHearth: Skill<MinecraftCtx> = {
  name: "gather_at_hearth",
  description: "Gather beside the nearest lit campfire (or campmate) to share warmth, light and company.",
  parts: ["legs", "hands"],

  canRun(ctx, target) {
    const me = ctx.bot.entity.position;
    const hearth = nearestLitHearth(ctx);
    const peer = nearestPeer(ctx);
    if (target !== undefined) return hearth !== null || peer !== null;
    if (peer !== null) {
      // Avoid 0-second spin loops when already standing right beside the campmate/hearth
      if (hearth !== null) return me.distanceTo(hearth) > HEARTH_RANGE;
      return peer.position.distanceTo(me) > HEARTH_RANGE;
    }
    if (hearth === null || me.distanceTo(hearth) <= HEARTH_RANGE) return false;
    const t = ctx.bot.time;
    return t ? !t.isDay || (typeof t.timeOfDay === "number" && t.timeOfDay >= 11_800 && t.timeOfDay <= 23_600) : false;
  },

  async run(ctx, _target, signal) {
    const hearth = nearestLitHearth(ctx);
    if (hearth) {
      if (ctx.bot.entity.position.distanceTo(hearth) <= HEARTH_RANGE) {
        await doLookAt(ctx.bot, hearth.offset(0.5, 0.5, 0.5));
        return { status: "done", aimedAt: posId(hearth) };
      }
      const res = await ctx.locomotion.goTo(hearth, { range: HEARTH_RANGE }, signal);
      if (res.status === "done") await doLookAt(ctx.bot, hearth.offset(0.5, 0.5, 0.5));
      return { ...res, aimedAt: posId(hearth) };
    }
    const peer = nearestPeer(ctx);
    if (!peer) return { status: "failed", reason: "no lit hearth or campmate nearby" };
    return ctx.locomotion.follow(peer, { range: HEARTH_RANGE, once: true }, signal);
  },
};

/**
 * Walks up to a nearby campmate, faces them, and offers either 1 safe food item (`>= 2` carried)
 * or 1 spare tool/weapon when the campmate is visibly bare-handed (`!peer.heldItem`) and we carry a duplicate.
 */
const TOOL_RANK = (name: string) =>
  name.startsWith("netherite_") ? 5 : name.startsWith("diamond_") ? 4 : name.startsWith("iron_") ? 3 : name.startsWith("stone_") ? 2 : 1;

function findSpareToolGift(ctx: MinecraftCtx) {
  const items = ctx.bot.inventory.items();
  for (const suffix of ["_pickaxe", "_sword", "_axe", "_shovel"] as const) {
    const matching = items.filter((i) => i.name.endsWith(suffix)).sort((a, b) => TOOL_RANK(a.name) - TOOL_RANK(b.name));
    const total = matching.reduce((s, i) => s + i.count, 0);
    if (total >= 2) {
      // Offer the lower-tier / spare tool while keeping our best primary!
      return matching[0]!;
    }
  }
  return null;
}

const isVisibleToolOrWeapon = (name: string | null | undefined) =>
  Boolean(name && (/(_pickaxe|_sword|_axe|_shovel|_hoe)$/.test(name) || name === "bow" || name === "crossbow" || name === "trident"));

export const shareFood: Skill<MinecraftCtx> = {
  name: "share_food",
  description:
    "Offer one safe food item (when carrying >= 2) or a spare tool/weapon (to an unequipped campmate) to a nearby peer.",
  parts: ["legs", "hands", "head"],

  canRun(ctx, target) {
    const foods = ctx.bot.inventory.items().filter((i) => foodValue(ctx.bot, i.name) !== null);
    const totalFood = foods.reduce((s, i) => s + i.count, 0);
    const resolved = target ? (() => { const p = parseTarget(target); return p && resolveTarget(ctx.bot, p); })() : null;
    const peer = resolved?.kind === "entity" ? resolved.entity : nearestPeer(ctx, 16);
    if (!peer) return false;
    if (totalFood >= 2) return true;
    return !isVisibleToolOrWeapon(peer.heldItem?.name) && findSpareToolGift(ctx) !== null;
  },

  async run(ctx, target, signal) {
    const resolved = target ? (() => { const p = parseTarget(target); return p && resolveTarget(ctx.bot, p); })() : null;
    const peer = resolved?.kind === "entity" ? resolved.entity : nearestPeer(ctx, 16);
    if (!peer) return { status: "failed", reason: "no campmate nearby to share with" };

    const foods = ctx.bot.inventory.items().filter((i) => foodValue(ctx.bot, i.name) !== null);
    const totalFood = foods.reduce((s, i) => s + i.count, 0);
    const spareTool = !isVisibleToolOrWeapon(peer.heldItem?.name) ? findSpareToolGift(ctx) : null;
    const peerHurt = (ctx.senses?.peerTrauma?.(peer.id, Date.now()) ?? 0) > 0.35;
    const gift = peerHurt && totalFood >= 2 ? foods[0] : (spareTool ?? (totalFood >= 2 ? foods[0] : null));
    if (!gift) return { status: "failed", reason: "no surplus food or spare tool to share" };

    if (ctx.bot.entity.position.distanceTo(peer.position) > SHARE_RANGE) {
      const moved = await ctx.locomotion.follow(peer, { range: SHARE_RANGE, once: true }, signal);
      if (moved.status !== "done") return moved;
    }
    if (signal.aborted) return { status: "interrupted" };

    await doLookAt(ctx.bot, peer.position.offset(0, peer.height ?? 1.6, 0));
    await doDrop(ctx.bot, gift, 1);
    const isFoodGift = foodValue(ctx.bot, gift.name) !== null;
    doSpeak(ctx.bot, isFoodGift ? "share food" : `share ${gift.name}`);
    // Step 1 block back so the donor's own pickup radius doesn't re-vacuum the gift after vanilla's 40-tick pickupDelay!
    await watched(ctx.bot, "step", {}, () => doStep(ctx.bot, "back", signal), signal).catch(() => {});
    return { status: "done", aimedAt: `entity:${peer.id}`, changes: { shared: gift.name } };
  },
};
