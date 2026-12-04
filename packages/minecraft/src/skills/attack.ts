import type { Skill } from "@familiar/contracts";
import type { Bot } from "mineflayer";
import { sleepFor } from "../abort.js";
import { foodValue } from "../foods.js";
import type { Entity } from "../mc-types.js";
import { isStillThere, resolveMobTarget } from "../mobs.js";
import { doEquip } from "../primitives/equip.js";
import { doHit } from "../primitives/hit.js";
import { watched } from "../primitives/watch.js";
import type { MinecraftCtx } from "../skill-context.js";
import { bestWeapon } from "../weapons.js";
import { carriedCount, hasEmptySlot, isPerceivedEntity, visibleDropsNear } from "./survival-helpers.js";

const MAX_DISTANCE = 16;
const REACH = 3;
const LOW_HEALTH = 6;
const SWING_MS = 650; // just over a sword's attack cooldown
const DROP_SPAWN_MS = 150;
const LOOT_RADIUS = 4.5;
const LOOT_TIMEOUT_MS = 2_000;
const FOOD_ANIMALS = new Set(["cow", "pig", "sheep", "chicken", "rabbit", "mooshroom", "cod", "salmon"]);

function nearestHuntablePrey(ctx: MinecraftCtx): Entity | null {
  const { bot } = ctx;
  const items = bot.inventory.items();
  const foodItems = items.filter((i) => foodValue(bot, i.name) !== null).reduce((s, i) => s + i.count, 0);
  const needsFood = foodItems < 6;
  const needsWool = !ctx.base.bed && carriedCount(bot, (n) => n.endsWith("_bed")) < 1 && carriedCount(bot, (n) => n.endsWith("_wool")) < 3;
  if (!needsFood && !needsWool) return null;

  const me = bot.entity.position;
  const entities = bot.entities ? Object.values(bot.entities) : [];
  return (
    entities
      .filter((e): e is Entity => {
        if (!e || e.id === bot.entity.id || e.isValid === false || !e.name) return false;
        if (e.position.distanceTo(me) > MAX_DISTANCE || !isPerceivedEntity(bot, e)) return false;
        return (needsFood && FOOD_ANIMALS.has(e.name)) || (needsWool && e.name === "sheep");
      })
      .sort((a, b) => a.position.distanceTo(me) - b.position.distanceTo(me))[0] ?? null
  );
}

function chooseAttackTarget(ctx: MinecraftCtx, target: string | undefined): Entity | null {
  const explicitOrHostile = resolveMobTarget(ctx.bot, target, MAX_DISTANCE);
  if (explicitOrHostile) return explicitOrHostile;
  return target === undefined ? nearestHuntablePrey(ctx) : null;
}

/** Fights a mob until it dies, escapes past 16 blocks, or the bot's health gets low (cornered, it fights on: there is nowhere to go). */
export const attack: Skill<MinecraftCtx> = {
  name: "attack",
  risky: true,
  demanding: true,
  description: "Fight a hostile mob, or hunt a nearby food/wool animal when short on food or lacking a bed, with the best weapon available.",

  canRun(ctx, target) {
    return chooseAttackTarget(ctx, target) !== null;
  },

  async run(ctx, target, signal) {
    const { bot } = ctx;
    const mob = chooseAttackTarget(ctx, target);
    if (!mob) return { status: "failed", reason: "no target" };

    const weapon = bestWeapon(bot);
    if (weapon) await watched(bot, "equip", {}, () => doEquip(bot, weapon), signal);
    ctx.log(`attack: fighting ${mob.name ?? "entity"} ${mob.id} with ${weapon?.name ?? "bare hands"}`);

    // Chasing runs beside this loop: the controller keeps the bot within reach while it swings.
    let chasing = false;
    let lastMobPos = mob.position.clone();
    const chase = new AbortController();
    try {
      while (true) {
        if (!isStillThere(bot, mob)) {
          chase.abort(new Error("mob defeated"));
          ctx.locomotion.stop();
          if (!signal.aborted && bot.health >= LOW_HEALTH && hasEmptySlot(bot)) {
            await sleepFor(DROP_SPAWN_MS, signal).catch(() => {});
            if (!signal.aborted) {
              const drop = visibleDropsNear(bot, lastMobPos, LOOT_RADIUS)[0];
              const pickupPos = drop ? drop.position : lastMobPos;
              await ctx.locomotion
                .goTo(pickupPos, { range: 0 }, AbortSignal.any([signal, AbortSignal.timeout(LOOT_TIMEOUT_MS)]))
                .catch(() => {});
            }
          }
          return { status: "done" };
        }
        lastMobPos = mob.position.clone();
        if (bot.health < LOW_HEALTH && !(ctx.threats?.latest()?.choice.cornered ?? false)) return { status: "failed", reason: "low_health" };
        const distance = distanceTo(bot, mob);
        if (distance > MAX_DISTANCE) return { status: "failed", reason: "target out of range" };

        if (distance > REACH) {
          if (!chasing) void ctx.locomotion.follow(mob, { range: REACH - 1 }, chase.signal).finally(() => (chasing = false));
          chasing = true;
        } else {
          if (chasing) ctx.locomotion.stop();
          await watched(bot, "hit", { entity: mob }, () => doHit(bot, mob), signal);
        }
        await sleepFor(SWING_MS, signal);
      }
    } catch (error) {
      if (signal.aborted) return { status: "interrupted" };
      throw error;
    } finally {
      chase.abort(new Error("attack ended"));
      ctx.locomotion.stop();
    }
  },
};

function distanceTo(bot: Bot, mob: Entity): number {
  return mob.position.distanceTo(bot.entity.position);
}
