import type { Skill } from "@familiar/contracts";
import { foodValue } from "../foods.js";
import { clearLine } from "../encode/bearing.js";
import { posId, scanBlocks } from "../encode/scan-blocks.js";
import { isHearth } from "../encode/scan-useful-blocks.js";
import { doDrop } from "../primitives/drop-item.js";
import { doLookAt } from "../primitives/look-at.js";
import { doSpeak } from "../primitives/speak.js";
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
    .filter((w) => w.length >= 2 && w.length <= 12)
    .slice(0, 4)
    .join(" ");
}

/** Utters 1 to 4 simple English root words (e.g. target "fire wood" or "danger zombie north") to nearby peers. */
export const speak: Skill<MinecraftCtx> = {
  name: "speak",
  description: "Utter 1 to 4 simple root words to nearby campmates (e.g. target 'fire wood', 'share food', 'danger zombie north').",
  parts: ["head"],

  canRun(_ctx, target) {
    return compactRootWords(target).length > 0;
  },

  async run(ctx, target) {
    const words = compactRootWords(target);
    if (!words) return { status: "failed", reason: "no root words given" };
    doSpeak(ctx.bot, words);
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
  return (
    Object.values(ctx.bot.entities)
      .filter((e) => {
        if (e.id === ctx.bot.entity.id || e.type !== "player") return false;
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
    if (nearestPeer(ctx) !== null) return true;
    if (nearestLitHearth(ctx) === null) return false;
    if (target !== undefined) return true;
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

/** Walks up to a nearby campmate, faces them, offers 1 safe food item, and utters "share food". */
export const shareFood: Skill<MinecraftCtx> = {
  name: "share_food",
  description: "Offer one safe food item to a nearby campmate (player:<name>, entity:<id>, or nearest player) when carrying at least 2.",
  parts: ["legs", "hands", "head"],

  canRun(ctx, target) {
    const foods = ctx.bot.inventory.items().filter((i) => foodValue(ctx.bot, i.name) !== null);
    const total = foods.reduce((s, i) => s + i.count, 0);
    if (total < 2) return false;
    if (target) {
      const parsed = parseTarget(target);
      const resolved = parsed && resolveTarget(ctx.bot, parsed);
      return resolved?.kind === "entity";
    }
    return nearestPeer(ctx, 16) !== null;
  },

  async run(ctx, target, signal) {
    const foods = ctx.bot.inventory.items().filter((i) => foodValue(ctx.bot, i.name) !== null);
    const gift = foods[0];
    if (!gift) return { status: "failed", reason: "no safe food to share" };

    const resolved = target ? (() => { const p = parseTarget(target); return p && resolveTarget(ctx.bot, p); })() : null;
    const peer = resolved?.kind === "entity" ? resolved.entity : nearestPeer(ctx, 16);
    if (!peer) return { status: "failed", reason: "no campmate nearby to share food with" };

    if (ctx.bot.entity.position.distanceTo(peer.position) > SHARE_RANGE) {
      const moved = await ctx.locomotion.follow(peer, { range: SHARE_RANGE, once: true }, signal);
      if (moved.status !== "done") return moved;
    }
    if (signal.aborted) return { status: "interrupted" };

    await doLookAt(ctx.bot, peer.position.offset(0, peer.height ?? 1.6, 0));
    await doDrop(ctx.bot, gift, 1);
    doSpeak(ctx.bot, "share food");
    return { status: "done", aimedAt: `entity:${peer.id}`, changes: { shared: gift.name } };
  },
};
