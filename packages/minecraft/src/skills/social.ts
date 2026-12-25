import type { Entity } from "../mc-types.js";
import { droppedItemNameOf } from "../senses.js";
import { Vec3 } from "vec3";
import type { Skill } from "@familiar/contracts";
import { matchesItemFamily } from "../resources.js";
import { canSpend } from "../reserve.js";
import { foodValue } from "../foods.js";
import { clearLine } from "../encode/bearing.js";
import { posId, scanBlocks } from "../encode/scan-blocks.js";
import { isHearth } from "../encode/scan-useful-blocks.js";
import { withinFollowRange, withinPlaceRange } from "../locomotion/journeys.js";
import { doDrop } from "../primitives/drop-item.js";
import { doLookAt } from "../primitives/look-at.js";
import { canBotSpeak, doSpeak } from "../primitives/speak.js";
import { doStep } from "../primitives/step.js";
import { watched } from "../primitives/watch.js";
import { matchesBlockFamily, resolveTarget } from "../resolve-target.js";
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
  effects: { inventory: "none" },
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

function visibleHearth(ctx: MinecraftCtx, pos: Vec3) {
  const dist = pos.distanceTo(ctx.bot.entity.position);
  if (dist > HEARTH_SCAN_RADIUS) return false;
  const block = ctx.bot.blockAt(pos);
  if (!block || !isHearth(block.name) || block.getProperties?.()?.lit === false) return false;
  return dist <= TOUCH_RANGE || clearLine(ctx.bot, pos.offset(0.5, 0.5, 0.5));
}

function nearestPeer(ctx: MinecraftCtx, maxDist = 20, id?: number) {
  const me = ctx.bot.entity.position;
  const playerModes = (ctx.bot as unknown as { players?: Record<string, { gamemode?: number }> }).players;
  return (
    Object.values(ctx.bot.entities)
      .filter((e) => {
        if ((id !== undefined && e.id !== id) || e.isValid === false || e.id === ctx.bot.entity.id || e.type !== "player") return false;
        if (e.username && playerModes?.[e.username]?.gamemode === 3) return false;
        const dist = e.position.distanceTo(me);
        return dist <= maxDist && (dist <= TOUCH_RANGE || clearLine(ctx.bot, e.position.offset(0, (e.height ?? 1.62) / 2, 0)));
      })
      .sort((a, b) => a.position.distanceTo(me) - b.position.distanceTo(me))[0] ?? null
  );
}

/** Only an untargeted invitation can fall back from a fire to a nearby peer. */
function meetingPlace(ctx: MinecraftCtx, target?: string) {
  const aim = target === undefined ? undefined : parseTarget(target);
  if (aim === null) return null;
  if (aim?.kind === "entity" || aim?.kind === "player" || (aim?.kind === "nearest" && aim.name === "player")) {
    const id = aim.kind === "entity" ? aim.id : aim.kind === "player" ? ctx.bot.players?.[aim.username]?.entity?.id : undefined;
    if (aim.kind === "player" && id === undefined) return null;
    const peer = nearestPeer(ctx, 20, id);
    return peer && { peer };
  }
  if (aim?.kind === "pos") {
    const hearth = new Vec3(aim.x, aim.y, aim.z).floored();
    return visibleHearth(ctx, hearth) ? { hearth } : null;
  }
  if (aim && aim.kind !== "nearest") return null;
  const matches = (name: string) => isHearth(name) && (!aim || matchesBlockFamily(name, aim.name));
  const hearth = scanBlocks(ctx.bot, matches, HEARTH_SCAN_RADIUS, 16).find(pos => visibleHearth(ctx, pos));
  if (hearth) return { hearth };
  if (aim) return null;
  const peer = nearestPeer(ctx);
  return peer && { peer };
}

function atHearth(ctx: MinecraftCtx, hearth: Vec3): boolean {
  return ctx.bot.entity.position.distanceTo(hearth) <= HEARTH_RANGE || withinPlaceRange(ctx.bot, hearth, HEARTH_RANGE);
}

/** Walks to gather beside a lit campfire (or nearest campmate when no fire is lit nearby). */
export const gatherAtHearth: Skill<MinecraftCtx> = {
  name: "gather_at_hearth",
  strictTarget: true,
  effects: { inventory: "none" },
  description: "Gather beside the nearest lit campfire (or campmate) to share warmth, light and company.",
  parts: ["legs", "hands"],

  canRun(ctx, target) {
    const place = meetingPlace(ctx, target);
    if (!place) return false;
    if (place.peer) return !withinFollowRange(ctx.bot.entity.position, place.peer.position, HEARTH_RANGE);
    if (atHearth(ctx, place.hearth)) return false;
    if (target !== undefined || nearestPeer(ctx)) return true;
    const t = ctx.bot.time;
    return t ? !t.isDay || (typeof t.timeOfDay === "number" && t.timeOfDay >= 11_800 && t.timeOfDay <= 23_600) : false;
  },

  async run(ctx, target, signal) {
    const place = meetingPlace(ctx, target);
    if (!place) return { status: "failed", reason: "no matching lit hearth or campmate nearby" };
    const { hearth, peer } = place;
    if (hearth) {
      if (atHearth(ctx, hearth)) {
        await doLookAt(ctx.bot, hearth.offset(0.5, 0.5, 0.5));
        return { status: "done", aimedAt: posId(hearth) };
      }
      // Finish on the same observation that removes this approach from the menu.
      const res = await ctx.locomotion.goTo(hearth, { range: HEARTH_RANGE, until: () => atHearth(ctx, hearth) }, signal);
      if (res.status === "done") await doLookAt(ctx.bot, hearth.offset(0.5, 0.5, 0.5));
      return { ...res, aimedAt: posId(hearth) };
    }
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

// An offer and a receipt are separate events. The sender can resume work
// while the item is in flight, even if the recipient leaves its field of view.
function watchGift(ctx: MinecraftCtx, peer: Entity, item: string, debt?: { id: string; topic: string }) {
  const key = debt?.id ?? Symbol();
  const { bot } = ctx;
  const origin = bot.entity.position.offset(0, bot.entity.height * 0.8, 0);
  const nearby = new Set<Entity>();
  const pending = ctx.giftsInTransit ??= new Map();
  const gift: { peer: Entity; drop?: Entity } = { peer };
  const spawned = (e: Entity) => {
    if (e.position.distanceTo(origin) < 1.5) nearby.add(e);
  };
  const identified = (e: Entity) => {
    if (!nearby.has(e) || droppedItemNameOf(e) !== item) return;
    gift.drop = e;
    stopLooking();
  };
  const collected = (who: Entity, what: Entity) => {
    if (what !== gift.drop) return;
    close();
    if (who === peer && peer.username) ctx.onGiftCollected?.(peer.username, debt?.id ?? null, debt?.topic ?? item);
  };
  function stopLooking() {
    bot.off("entitySpawn", spawned);
    bot.off("itemDrop", identified);
    nearby.clear();
    clearTimeout(identify);
  }
  function close() {
    stopLooking();
    bot.off("playerCollect", collected);
    clearTimeout(expire);
    pending.delete(key);
  }
  // Bind only newly spawned drops from this toss. Allow for the vanilla
  // pickup delay and a short approach, then release an unconfirmed offer.
  const identify = setTimeout(stopLooking, 1_000);
  const expire = setTimeout(close, 8_000);
  pending.set(key, gift);
  bot.on("entitySpawn", spawned);
  bot.on("itemDrop", identified);
  bot.on("playerCollect", collected);
  return close;
}

/** A named recipient must still be present. Never fall back to a different bystander. */
function offer(ctx: MinecraftCtx, target?: string) {
  const parsed = target && parseTarget(target);
  const found = parsed && resolveTarget(ctx.bot, parsed);
  const peer = !target ? nearestPeer(ctx, 16) : found && found.kind === "entity" ? found.entity : null;
  if (!peer || peer.type !== "player" || peer.id === ctx.bot.entity.id || peer.isValid === false ||
      peer.position.distanceTo(ctx.bot.entity.position) > 16 || (peer.username && ctx.bot.players?.[peer.username]?.gamemode === 3)) return null;
  if (ctx.giftsInTransit) for (const gift of ctx.giftsInTransit.values()) if (gift.peer === peer) return null;
  const foods = ctx.bot.inventory.items().filter(i => foodValue(ctx.bot, i.name) !== null);
  const enough = foods.reduce((n, i) => n + i.count, 0) >= 2;
  const debt = peer.username ? ctx.promisedGift?.(peer.username) : undefined;
  const topic = debt?.topic;
  const suitable = (name: string) => (!topic || topic === "share" || name === topic) && canSpend(ctx.bot, { [name]: 1 });
  const food = enough && foods.find(i => topic === "food" ? canSpend(ctx.bot, { [i.name]: 1 }) : suitable(i.name));
  const spare = !isVisibleToolOrWeapon(peer.heldItem?.name) && findSpareToolGift(ctx);
  const tool = spare && suitable(spare.name) && spare;
  const material = topic && topic !== "share" && topic !== "food" && ctx.bot.inventory.items().find(i =>
    !isVisibleToolOrWeapon(i.name) && foodValue(ctx.bot, i.name) === null &&
    matchesItemFamily(i.name, topic) && canSpend(ctx.bot, { [i.name]: 1 }));
  const gift = material || ((ctx.senses?.peerTrauma?.(peer.id, Date.now()) ?? 0) > 0.35 ? food || tool : tool || food);
  return gift ? { peer, gift, topic, debt } : null;
}

export const shareFood: Skill<MinecraftCtx> = {
  name: "share_food",
  strictTarget: true,
  effects: { inventory: "remove" },
  description:
    "Offer promised material, spare food or a spare tool to its nearby recipient.",
  parts: ["legs", "hands", "head"],

  work(ctx, target) {
    const chosen = offer(ctx, target);
    if (!chosen) return null;
    const { peer, gift, topic } = chosen;
    const subject = "entity:" + peer.id;
    return { subject, commitment: !!chosen.debt, cancelIfInvalid: true, effect: "give:" + (topic ?? "") + ":" + gift.name,
      distance: () => ctx.bot.entity.position.distanceTo(peer.position),
      valid: () => {
        const now = offer(ctx, subject);
        return now?.peer === peer && now.debt?.id === chosen.debt?.id && now.topic === topic && now.gift.name === gift.name;
      } };
  },

  canRun(ctx, target) {
    return offer(ctx, target) !== null;
  },

  async run(ctx, target, signal) {
    const selected = offer(ctx, target);
    if (!selected) return { status: "failed", reason: "no suitable recipient or surplus gift" };
    const { peer, gift } = selected;
    if (ctx.bot.entity.position.distanceTo(peer.position) > SHARE_RANGE) {
      const moved = await ctx.locomotion.follow(peer, { range: SHARE_RANGE, once: true }, signal);
      if (moved.status !== "done") return moved;
    }
    if (signal.aborted) return { status: "interrupted" };

    // Aim low so a close-range toss lands near the recipient instead of
    // sailing over them. Keep the original live checks after turning.
    await doLookAt(ctx.bot, peer.position.offset(0, 0.5, 0));
    // Mineflayer sends a snapped turn on the next physics tick. A toss
    // sent earlier can fly in the previous direction.
    await ctx.bot.waitForTicks(1);
    const still = offer(ctx, "entity:" + peer.id);
    if (signal.aborted || still?.peer !== peer || still.gift.name !== gift.name || still.topic !== selected.topic || still.debt?.id !== selected.debt?.id ||
        peer.position.distanceTo(ctx.bot.entity.position) > SHARE_RANGE + 0.5) return { status: "interrupted" };
    const cancel = ctx.onGiftCollected && watchGift(ctx, peer, gift.name, selected.debt);
    try {
      await doDrop(ctx.bot, gift, 1);
    } catch (error) {
      cancel?.();
      throw error;
    }
    const isFoodGift = foodValue(ctx.bot, gift.name) !== null;
    doSpeak(ctx.bot, isFoodGift ? "share food" : `share ${gift.name}`);
    // Step 1 block back so the donor's own pickup radius doesn't re-vacuum the gift after vanilla's 40-tick pickupDelay!
    await watched(ctx.bot, "step", {}, () => doStep(ctx.bot, "back", signal), signal).catch(() => {});
    return { status: "done", aimedAt: `entity:${peer.id}`, changes: { shared: gift.name, foodGift: isFoodGift, ...(cancel && { awaitingReceipt: true }) } };
  },
};
