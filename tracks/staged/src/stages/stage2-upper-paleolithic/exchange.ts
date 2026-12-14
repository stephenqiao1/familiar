// Embodied Comparative-Advantage Barter & Alliance Gift Skill (`exchange`):
// delivers surplus local materials (`flint`, `leather`, `obsidian`, `nautilus_shell`, tools, food)
// to a trade partner or bonded ally, steps back so vanilla's 40-tick `pickupDelay` transfers cleanly,
// collects any reciprocal counter-offer dropped by the partner, and records commitment/reciprocity fulfillment.

import type { Skill } from "@familiar/contracts";
import {
  collectDrops,
  doDrop,
  doEquip,
  doLookAt,
  doStep,
  isPerceivedEntity,
  sleepFor,
  watched,
  type Entity,
  type ExchangeCandidate,
  type MinecraftCtx,
} from "@familiar/minecraft";
import type { Bot } from "mineflayer";

const EXCHANGE_RADIUS = 16;

function findPerceivedPlayer(bot: Bot, name?: string): Entity | null {
  const me = bot.entity.position;
  const wantLower = name?.toLowerCase() ?? null;
  const playerModes = (bot as unknown as { players?: Record<string, { gamemode?: number }> }).players;
  const candidates = Object.values(bot.entities ?? {})
    .filter((e): e is Entity => {
      if (!e || e.id === bot.entity.id || e.isValid === false || e.type !== "player") return false;
      if (e.username && playerModes?.[e.username]?.gamemode === 3) return false;
      if (e.position.distanceTo(me) > EXCHANGE_RADIUS || !isPerceivedEntity(bot, e)) return false;
      if (wantLower && (e.username ?? "").toLowerCase() !== wantLower) return false;
      return true;
    })
    .sort((a, b) => a.position.distanceTo(me) - b.position.distanceTo(me));
  return candidates[0] ?? null;
}

function parseExplicitExchangeTarget(
  ctx: MinecraftCtx,
  target: string | undefined,
): { partner: Entity; partnerName: string; giveItem: string; giveCount: number } | null {
  const { bot } = ctx;
  if (!target) {
    const offer: ExchangeCandidate | null = ctx.bestExchangeOffer?.() ?? null;
    if (!offer) return null;
    const partner = findPerceivedPlayer(bot, offer.partnerName);
    if (!partner) return null;
    const stack = bot.inventory.items().find((i) => i.name === offer.giveItem && i.count >= 1);
    if (!stack) return null;
    return {
      partner,
      partnerName: partner.username ?? offer.partnerName,
      giveItem: stack.name,
      giveCount: Math.max(1, Math.min(stack.count, offer.giveCount)),
    };
  }

  // Supports `"player:Nova:flint:2"`, `"player:Nova"`, or `"item:flint"`.
  if (target.startsWith("player:")) {
    const parts = target.slice(7).split(":");
    const pName = parts[0]!;
    const partner = findPerceivedPlayer(bot, pName);
    if (!partner) return null;
    const explicitItem = parts[1];
    const explicitCount = parts[2] ? Math.max(1, Number(parts[2])) : 1;
    if (explicitItem) {
      const stack = bot.inventory.items().find((i) => i.name === explicitItem && i.count >= 1);
      if (!stack) return null;
      return {
        partner,
        partnerName: partner.username ?? pName,
        giveItem: stack.name,
        giveCount: Math.min(stack.count, Number.isFinite(explicitCount) ? explicitCount : 1),
      };
    }
    const offer = ctx.bestExchangeOffer?.();
    if (offer && offer.partnerName.toLowerCase() === pName.toLowerCase()) {
      const stack = bot.inventory.items().find((i) => i.name === offer.giveItem && i.count >= 1);
      if (stack) {
        return {
          partner,
          partnerName: partner.username ?? pName,
          giveItem: stack.name,
          giveCount: Math.min(stack.count, offer.giveCount),
        };
      }
    }
    return null;
  }

  if (target.startsWith("item:")) {
    const itemName = target.slice(5);
    const partner = findPerceivedPlayer(bot);
    const stack = bot.inventory.items().find((i) => i.name === itemName && i.count >= 1);
    if (!partner || !stack) return null;
    return {
      partner,
      partnerName: partner.username ?? `entity:${partner.id}`,
      giveItem: stack.name,
      giveCount: Math.min(stack.count, Math.max(1, Math.floor(stack.count / 2))),
    };
  }

  return null;
}

export const exchange: Skill<MinecraftCtx> = {
  name: "exchange",
  description:
    "Barter surplus local materials or fulfill a promised gift alliance with a nearby peer (player:<name>[:<item>[:<count>]], item:<name>, or auto-evaluated gain from trade).",
  parts: ["legs", "hands", "head"],

  canRun(ctx, target) {
    return parseExplicitExchangeTarget(ctx, target) !== null;
  },

  async run(ctx, target, signal) {
    const { bot } = ctx;
    const plan = parseExplicitExchangeTarget(ctx, target);
    if (!plan) return { status: "failed", reason: "no mutually beneficial exchange partner or surplus item nearby" };

    const { partner, partnerName, giveItem, giveCount } = plan;
    if (bot.entity.position.distanceTo(partner.position) > 2.8) {
      const moved = await ctx.locomotion.follow(partner, { range: 2.2, once: true }, signal);
      if (moved.status !== "done" && bot.entity.position.distanceTo(partner.position) > 4.5) return moved;
    }
    if (signal.aborted) return { status: "interrupted" };

    const beforeInv: Record<string, number> = {};
    for (const it of bot.inventory.items()) {
      beforeInv[it.name] = (beforeInv[it.name] ?? 0) + it.count;
    }

    const stack = bot.inventory.items().find((i) => i.name === giveItem && i.count >= 1);
    if (!stack) return { status: "failed", reason: `no ${giveItem} left to exchange` };

    const countToDrop = Math.max(1, Math.min(stack.count, giveCount));
    await watched(bot, "look_at", { entity: partner }, () => doLookAt(bot, partner.position.offset(0, 1.5, 0)), signal);
    await watched(bot, "equip", {}, () => doEquip(bot, stack), signal);

    for (let k = 0; k < countToDrop && !signal.aborted; k++) {
      const cur = bot.inventory.items().find((i) => i.name === giveItem && i.count >= 1);
      if (!cur) break;
      if (bot.heldItem?.name !== cur.name) {
        await watched(bot, "equip", {}, () => doEquip(bot, cur), signal);
      }
      await watched(bot, "drop_item", { entity: partner }, () => doDrop(bot, cur, 1), signal);
    }

    // Step 1 block back so `partner` collects our dropped offer without us re-vacuuming it at 40 ticks!
    await watched(bot, "step", {}, () => doStep(bot, "back", signal), signal).catch(() => {});
    ctx.log(`exchange: offered ${countToDrop} ${giveItem} to ${partnerName}`);

    // Wait briefly for partner pickup & any reciprocal counter-drop, then sweep counter-offer!
    await sleepFor(2_300, signal).catch(() => {});
    if (!signal.aborted) {
      await collectDrops.run(ctx, undefined, signal).catch(() => {});
    }

    let receivedItem: string | null = null;
    for (const it of bot.inventory.items()) {
      if (it.name === giveItem) continue;
      const nowTotal = bot.inventory
        .items()
        .filter((x) => x.name === it.name)
        .reduce((s, x) => s + x.count, 0);
      if (nowTotal > (beforeInv[it.name] ?? 0)) {
        receivedItem = it.name;
        break;
      }
    }

    ctx.onExchangeCompleted?.(partnerName, giveItem, receivedItem);

    return {
      status: "done",
      aimedAt: `entity:${partner.id}`,
      changes: {
        exchangedWith: partnerName,
        gave: giveItem,
        gaveCount: countToDrop,
        ...(receivedItem ? { received: receivedItem } : {}),
      },
    };
  },
};
