import type { Skill } from "@familiar/contracts";
import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";
import { sleepFor } from "../abort.js";
import { foodValue } from "../foods.js";
import type { Entity } from "../mc-types.js";
import { isHostile, isStillThere, resolveMobTarget } from "../mobs.js";
import { doEquip } from "../primitives/equip.js";
import { doHit } from "../primitives/hit.js";
import { defaultBallisticAim, doReleaseProjectile } from "../primitives/shoot.js";
import { watched } from "../primitives/watch.js";
import type { MinecraftCtx } from "../skill-context.js";
import { bestWeapon } from "../weapons.js";
import { carriedCount, hasEmptySlot, isPerceivedEntity, visibleDropsNear } from "./survival-helpers.js";

type InventoryItem = ReturnType<Bot["inventory"]["items"]>[number];

const MAX_DISTANCE = 16;
const RANGED_MAX_DISTANCE = 24;
const RANGED_STANDOFF_MIN = 4.5;
const RANGED_STANDOFF_IDEAL = 13;
const PREY_PURSUIT_DISTANCE = 26;
const PURSUIT_PROJECTION_BLOCKS = 5;
const PURSUIT_STEP_TIMEOUT_MS = 6_000;
const REACH = 3;
const LOW_HEALTH = 6;
const SWING_MS = 650; // just over a sword's attack cooldown
const DROP_SPAWN_MS = 150;
const LOOT_RADIUS = 4.5;
const LOOT_TIMEOUT_MS = 2_000;
export const FOOD_ANIMALS = new Set(["cow", "pig", "sheep", "chicken", "rabbit", "mooshroom", "cod", "salmon"]);
const STANDOFF_PREFERRED_HOSTILES = new Set([
  "creeper",
  "skeleton",
  "stray",
  "bogged",
  "witch",
  "blaze",
  "ghast",
  "drowned",
  "pillager",
]);

function hasArrows(bot: Bot): boolean {
  return bot.inventory.items().some((i) => (i.name === "arrow" || i.name === "spectral_arrow" || i.name === "tipped_arrow") && i.count > 0);
}

/** Returns the best ready stored-energy / thrown ranged weapon carried (`crossbow`/`bow` + arrows, or `trident`), or null. */
export function bestRangedWeapon(bot: Bot): InventoryItem | null {
  const items = bot.inventory.items();
  if (hasArrows(bot)) {
    const bow = items.find((i) => i.name === "bow");
    if (bow) return bow;
    const crossbow = items.find((i) => i.name === "crossbow");
    if (crossbow) return crossbow;
  }
  const trident = items.find((i) => i.name === "trident");
  if (trident) return trident;
  return null;
}

export function snapToGround(bot: Bot, target: Vec3): Vec3 {
  const bx = Math.floor(target.x);
  const bz = Math.floor(target.z);
  const baseY = Math.floor(target.y);
  if (!bot.blockAt) return new Vec3(bx + 0.5, baseY, bz + 0.5);
  for (let dy = 4; dy >= -5; dy--) {
    const y = baseY + dy;
    const ground = bot.blockAt(new Vec3(bx, y - 1, bz));
    const feet = bot.blockAt(new Vec3(bx, y, bz));
    const head = bot.blockAt(new Vec3(bx, y + 1, bz));
    if (
      ground &&
      ground.boundingBox === "block" &&
      ground.name !== "lava" &&
      ground.name !== "cactus" &&
      ground.name !== "magma_block" &&
      (!feet || feet.boundingBox !== "block") &&
      (!head || head.boundingBox !== "block")
    ) {
      return new Vec3(bx + 0.5, y, bz + 0.5);
    }
  }
  return new Vec3(bx + 0.5, baseY, bz + 0.5);
}

function nearestHuntablePrey(ctx: MinecraftCtx, sightRadius: number): Entity | null {
  const { bot } = ctx;
  const items = bot.inventory.items();
  const foodItems = items.filter((i) => foodValue(bot, i.name) !== null).reduce((s, i) => s + i.count, 0);
  const needsFood = foodItems < 6;
  const needsWool = !ctx.base.bed && carriedCount(bot, (n) => n.endsWith("_bed")) < 1 && carriedCount(bot, (n) => n.endsWith("_wool")) < 3;
  const needsLeather = carriedCount(bot, (n) => n === "leather") < 4 && !items.some((i) => i.name === "leather_boots");
  if (!needsFood && !needsWool && !needsLeather) return null;

  const me = bot.entity.position;
  const entities = bot.entities ? Object.values(bot.entities) : [];
  return (
    entities
      .filter((e): e is Entity => {
        if (!e || e.id === bot.entity.id || e.isValid === false || !e.name) return false;
        if (ctx.isProtectedLivestock?.(e)) return false;
        if (e.position.distanceTo(me) > sightRadius || !isPerceivedEntity(bot, e)) return false;
        return (
          (needsFood && FOOD_ANIMALS.has(e.name)) ||
          (needsWool && e.name === "sheep") ||
          (needsLeather && (e.name === "cow" || e.name === "mooshroom" || e.name === "rabbit"))
        );
      })
      .sort((a, b) => a.position.distanceTo(me) - b.position.distanceTo(me))[0] ?? null
  );
}

function chooseAttackTarget(ctx: MinecraftCtx, target: string | undefined): Entity | null {
  const ranged = bestRangedWeapon(ctx.bot) !== null;
  const searchRadius = ranged ? RANGED_MAX_DISTANCE : MAX_DISTANCE;
  const explicitOrHostile = resolveMobTarget(ctx.bot, target, searchRadius);
  if (explicitOrHostile) {
    if (!isHostile(explicitOrHostile) && ctx.isProtectedLivestock?.(explicitOrHostile)) return null;
    return explicitOrHostile;
  }
  return target === undefined ? nearestHuntablePrey(ctx, searchRadius) : null;
}

/**
 * Fights a hostile mob or hunts game with standoff ballistic weapons (`bow`/`crossbow`/`trident`,
 * calibrated by the cerebellum) or melee weapons, pursuing fleeing prey along their last seen heading.
 */
export const attack: Skill<MinecraftCtx> = {
  name: "attack",
  seeks: true,
  risky: true,
  demanding: true,
  description:
    "Fight a hostile mob or hunt game with ranged ballistics (bow/crossbow/trident at safe standoff distance) or the best melee weapon.",

  canRun(ctx, target) {
    return chooseAttackTarget(ctx, target) !== null;
  },

  // (A reason of its own, said: with it unsaid the step was tried again and again beside an animal it would not touch.)
  whyBlocked(ctx, target) {
    const found = resolveMobTarget(ctx.bot, target, bestRangedWeapon(ctx.bot) !== null ? RANGED_MAX_DISTANCE : MAX_DISTANCE);
    return found && !isHostile(found) && ctx.isProtectedLivestock?.(found)
      ? `the ${found.name ?? "animal"} here is kept stock (the herd is at its least, or it is in someone's pasture): it is not to be killed — hunt elsewhere, or let the herd grow`
      : null;
  },

  async run(ctx, target, signal) {
    const { bot } = ctx;
    const mob = chooseAttackTarget(ctx, target);
    if (!mob) return { status: "failed", reason: "no target" };

    const hostileTarget = isHostile(mob);
    const initialRanged = bestRangedWeapon(bot);
    const meleeWeapon = bestWeapon(bot);
    let shotsFired = 0;
    let shotsHit = 0;
    let consecutiveRangedMisses = 0;

    const initialWeapon =
      initialRanged && (distanceTo(bot, mob) >= RANGED_STANDOFF_MIN || !hostileTarget || STANDOFF_PREFERRED_HOSTILES.has(mob.name ?? ""))
        ? initialRanged
        : meleeWeapon;
    if (initialWeapon) await watched(bot, "equip", {}, () => doEquip(bot, initialWeapon), signal);
    ctx.log(`attack: fighting ${mob.name ?? "entity"} ${mob.id} with ${initialWeapon?.name ?? "bare hands"}`);

    const maxRange = initialRanged ? Math.max(RANGED_MAX_DISTANCE, PREY_PURSUIT_DISTANCE) : hostileTarget ? MAX_DISTANCE : PREY_PURSUIT_DISTANCE;
    let chasing = false;
    let lastMobPos = mob.position.clone();
    let lastHeading = { x: 0, z: 0 };
    const chase = new AbortController();
    const stopActiveFollow = () => {
      if (chasing) {
        chase.abort(new Error("switching engagement mode"));
        followAbort.abort(new Error("switching engagement mode"));
        ctx.locomotion.stop();
        chasing = false;
      }
    };
    let followAbort = chase;
    try {
      while (true) {
        if (!isStillThere(bot, mob)) {
          followAbort.abort(new Error("mob defeated"));
          ctx.locomotion.stop();
          ctx.senses?.markInvestigated?.(mob.id);
          if (!signal.aborted && bot.health >= LOW_HEALTH && hasEmptySlot(bot)) {
            await sleepFor(DROP_SPAWN_MS, signal).catch(() => {});
            if (!signal.aborted) {
              const drop = visibleDropsNear(bot, lastMobPos, LOOT_RADIUS)[0];
              const pickupPos = drop ? drop.position : lastMobPos;
              await ctx.locomotion
                .goTo(pickupPos, { range: 0 }, AbortSignal.any([signal, AbortSignal.timeout(Math.max(LOOT_TIMEOUT_MS, shotsFired > 0 ? 5_000 : LOOT_TIMEOUT_MS))]))
                .catch(() => {});
            }
          }
          return {
            status: "done",
            ...(shotsFired > 0 ? { changes: { rangedShots: shotsFired, rangedHits: shotsHit } } : {}),
          };
        }

        if (bot.health < LOW_HEALTH && !(ctx.threats?.latest()?.choice.cornered ?? false)) return { status: "failed", reason: "low_health" };

        const seenNow = hostileTarget || isPerceivedEntity(bot, mob);
        if (!seenNow) {
          stopActiveFollow();
          followAbort = new AbortController();
          const mem = ctx.senses?.pursuitOf?.(mob.id, Date.now());
          const vanishPos = mem ? mem.lastSeenPos.clone() : lastMobPos.clone();
          const heading = mem && Math.hypot(mem.heading.x, mem.heading.z) > 0.1 ? mem.heading : lastHeading;
          const waypoints: Vec3[] = [snapToGround(bot, vanishPos)];
          if (Math.hypot(heading.x, heading.z) > 0.1) {
            waypoints.push(
              snapToGround(
                bot,
                vanishPos.offset(heading.x * PURSUIT_PROJECTION_BLOCKS, 0, heading.z * PURSUIT_PROJECTION_BLOCKS),
              ),
            );
          }
          ctx.log(`attack: lost sight of ${mob.name ?? "prey"} at ${Math.round(vanishPos.x)},${Math.round(vanishPos.z)} — pursuing last heading`);
          for (const wp of waypoints) {
            if (signal.aborted || !isStillThere(bot, mob) || isPerceivedEntity(bot, mob)) break;
            await ctx.locomotion
              .goTo(
                wp,
                { range: 1.5, until: () => !isStillThere(bot, mob) || isPerceivedEntity(bot, mob) },
                AbortSignal.any([signal, AbortSignal.timeout(PURSUIT_STEP_TIMEOUT_MS)]),
              )
              .catch(() => {});
          }
          if (!isStillThere(bot, mob)) continue;
          if (!isPerceivedEntity(bot, mob)) {
            ctx.senses?.markInvestigated?.(mob.id);
            return { status: "failed", reason: "prey escaped out of sight" };
          }
        }

        const dx = mob.position.x - lastMobPos.x;
        const dz = mob.position.z - lastMobPos.z;
        const hStep = Math.hypot(dx, dz);
        if (hStep >= 0.2) {
          lastHeading = { x: dx / hStep, z: dz / hStep };
        } else {
          const sTrack = ctx.senses?.pursuitOf?.(mob.id, Date.now());
          if (sTrack && Math.hypot(sTrack.heading.x, sTrack.heading.z) > 0.1) {
            lastHeading = sTrack.heading;
          }
        }
        lastMobPos = mob.position.clone();

        const distance = distanceTo(bot, mob);
        if (distance > maxRange) return { status: "failed", reason: "target out of range" };

        // Ranged standoff branch: fire from a safe distance when clear line-of-sight holds (falling back to melee if dense cover blocks 4+ shots)!
        const liveRanged = bestRangedWeapon(bot);
        const clearLineOfSight = isPerceivedEntity(bot, mob);
        const preferRangedNow =
          liveRanged !== null &&
          clearLineOfSight &&
          consecutiveRangedMisses < 4 &&
          distance <= RANGED_MAX_DISTANCE &&
          (distance >= RANGED_STANDOFF_MIN || (!hostileTarget && distance >= 3.2) || (mob.name === "creeper" && distance >= 3.5));

        if (preferRangedNow && liveRanged) {
          if (distance > RANGED_STANDOFF_IDEAL + 5) {
            if (!chasing) {
              followAbort = new AbortController();
              void ctx.locomotion.follow(mob, { range: RANGED_STANDOFF_IDEAL }, followAbort.signal).finally(() => (chasing = false));
              chasing = true;
            }
            await sleepFor(250, signal);
            continue;
          }
          stopActiveFollow();
          if (bot.heldItem?.name !== liveRanged.name) {
            await watched(bot, "equip", {}, () => doEquip(bot, liveRanged), signal);
          }
          const horizDist = Math.hypot(mob.position.x - bot.entity.position.x, mob.position.z - bot.entity.position.z);
          const deltaY = mob.position.y - bot.entity.position.y;
          const aim = ctx.ballistics
            ? ctx.ballistics.aimFor(liveRanged.name, horizDist, deltaY)
            : defaultBallisticAim(liveRanged.name, horizDist, deltaY);
          const obs = await watched(
            bot,
            "use_item",
            { entity: mob },
            () => doReleaseProjectile(bot, mob, liveRanged.name, aim, signal),
            signal,
          );
          shotsFired++;
          if (obs.hit) {
            shotsHit++;
            consecutiveRangedMisses = 0;
          } else {
            consecutiveRangedMisses++;
            if (consecutiveRangedMisses >= 2 && isStillThere(bot, mob) && !signal.aborted) {
              // Step closer / shift firing lane when foliage or camp fixtures block trajectory!
              await ctx.locomotion
                .follow(mob, { range: Math.max(4.5, horizDist - 3.5), once: true }, AbortSignal.any([signal, AbortSignal.timeout(1_400)]))
                .catch(() => {});
            }
          }
          ctx.ballistics?.recordShot(liveRanged.name, obs);
          await sleepFor(200, signal);
          continue;
        }

        // Melee branch (or fallback when target closes in / ammo exhausted):
        const fallbackMelee = bestWeapon(bot);
        if (fallbackMelee && bot.heldItem?.name !== fallbackMelee.name) {
          await watched(bot, "equip", {}, () => doEquip(bot, fallbackMelee), signal);
        }

        if (distance > REACH) {
          if (!chasing) {
            followAbort = new AbortController();
            void ctx.locomotion.follow(mob, { range: REACH - 1 }, followAbort.signal).finally(() => (chasing = false));
            chasing = true;
          }
        } else {
          if (chasing) {
            followAbort.abort(new Error("in reach"));
            ctx.locomotion.stop();
            chasing = false;
          }
          await watched(bot, "hit", { entity: mob }, () => doHit(bot, mob), signal);
        }
        await sleepFor(SWING_MS, signal);
      }
    } catch (error) {
      if (signal.aborted) return { status: "interrupted" };
      throw error;
    } finally {
      chase.abort(new Error("attack ended"));
      followAbort.abort(new Error("attack ended"));
      ctx.locomotion.stop();
    }
  },
};

function distanceTo(bot: Bot, mob: Entity): number {
  return mob.position.distanceTo(bot.entity.position);
}
