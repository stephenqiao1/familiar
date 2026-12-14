import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";
import { sleepFor } from "../abort.js";
import type { Entity } from "../mc-types.js";
import { noteMovement } from "../movements.js";

export interface BallisticAim {
  /** Upward elevation correction in radians (`> 0` aims higher to compensate gravity drop). */
  pitchOffsetRad: number;
  /** Time-of-flight estimate in seconds for moving-target velocity lead. */
  leadSeconds: number;
  /** Draw/charge duration in ms (`~1050` full bow/trident draw, `0` pre-loaded release). */
  chargeMs: number;
}

export interface BallisticObservation {
  hit: boolean;
  /** Signed vertical error at closest approach (`< 0` landed low/short, `> 0` flew high/over). */
  verticalErrorBlocks: number;
  horizDist: number;
  flightSeconds: number;
}

const PROJECTILE_NAMES = new Set(["arrow", "spectral_arrow", "trident", "snowball", "egg", "ender_pearl"]);

/** Baseline Newtonian ballistic prior before cerebellar adaptation (`v0` by projectile class, `g ~ 20 b/s^2`). */
export function defaultBallisticAim(
  weaponName: string,
  horizDist: number,
  deltaY: number,
): BallisticAim {
  const speed =
    weaponName === "crossbow"
      ? 31.5
      : weaponName === "bow"
        ? 29.5
        : weaponName === "trident"
          ? 25.0
          : 18.0;
  const gravity = 20.0;
  const dist = Math.max(1, horizDist);
  const flightSeconds = dist / speed;
  // Vertical drop = 0.5 * g * t^2; convert required vertical compensation at `dist` into radians:
  const dropBlocks = 0.5 * gravity * flightSeconds * flightSeconds;
  const pitchOffsetRad = Math.min(0.65, Math.max(-0.2, Math.atan2(dropBlocks + Math.max(0, deltaY * 0.08), dist)));
  const chargeMs = weaponName === "bow" || weaponName === "trident" ? 1_050 : weaponName === "crossbow" ? 1_250 : 80;
  return { pitchOffsetRad, leadSeconds: flightSeconds, chargeMs };
}

/**
 * Doorway primitive for stored-energy ranged release (`bow`, `crossbow`, `trident`, thrown projectiles):
 * aims with gravity + velocity lead, charges elastic energy for `aim.chargeMs`, looses, observes flight outcome,
 * and records a cerebellar movement sample.
 */
export async function doReleaseProjectile(
  bot: Bot,
  target: Entity,
  weaponName: string,
  aim: BallisticAim,
  signal: AbortSignal,
): Promise<BallisticObservation> {
  const eyePos = () => bot.entity.position.offset(0, bot.entity.height ?? 1.62, 0);
  const targetAimOf = () => {
    const vel = target.velocity ?? new Vec3(0, 0, 0);
    const leadX = (vel.x ?? 0) * aim.leadSeconds * 0.85;
    const leadZ = (vel.z ?? 0) * aim.leadSeconds * 0.85;
    const bodyHeight = Math.max(0.6, (target.height ?? 1.4) * 0.68);
    return target.position.offset(leadX, bodyHeight, leadZ);
  };

  const lookTowardTarget = async () => {
    const from = eyePos();
    const to = targetAimOf();
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const horiz = Math.max(0.01, Math.hypot(dx, dz));
    const yaw = Math.atan2(-dx, -dz);
    const basePitch = Math.atan2(dy, horiz);
    const pitch = Math.min(Math.PI / 2 - 0.02, Math.max(-Math.PI / 2 + 0.02, basePitch + aim.pitchOffsetRad));
    await bot.look(yaw, pitch, true);
  };

  const startDist = Math.hypot(
    target.position.x - bot.entity.position.x,
    target.position.z - bot.entity.position.z,
  );
  const existingProjectileIds = new Set(
    Object.values(bot.entities ?? {})
      .filter((e) => e && e.name && PROJECTILE_NAMES.has(e.name))
      .map((e) => e!.id),
  );

  let targetHurt = false;
  const onHurt = (hurtEntity: Entity) => {
    if (hurtEntity && hurtEntity.id === target.id) targetHurt = true;
  };
  bot.on("entityHurt", onHurt);

  const startedAt = Date.now();
  try {
    await lookTowardTarget();
    if (weaponName === "crossbow") {
      // Crossbow charges on hold, latches on release, and fires on quick click.
      bot.activateItem();
      try {
        const steps = Math.max(1, Math.ceil(aim.chargeMs / 100));
        for (let i = 0; i < steps; i++) {
          await sleepFor(Math.min(100, aim.chargeMs - i * 100), signal);
        }
      } finally {
        bot.deactivateItem();
      }
      await sleepFor(80, signal);
      await lookTowardTarget();
      bot.activateItem();
      bot.deactivateItem();
    } else {
      bot.activateItem();
      try {
        const stepMs = 120;
        let held = 0;
        while (held < aim.chargeMs) {
          await lookTowardTarget();
          const wait = Math.min(stepMs, aim.chargeMs - held);
          await sleepFor(wait, signal);
          held += wait;
        }
        await lookTowardTarget();
      } finally {
        bot.deactivateItem();
      }
    }

    const releaseAt = Date.now();
    let trackedProj: Entity | null = null;
    let closestHoriz = Infinity;
    let verticalErrorAtClosest = 0;

    // Observe projectile flight up to 1.6s or until target takes damage / dies!
    for (let t = 0; t < 20 && !signal.aborted; t++) {
      await sleepFor(80, signal).catch(() => {});
      if (targetHurt || target.isValid === false || !bot.entities?.[target.id]) {
        targetHurt = true;
        break;
      }
      if (!trackedProj) {
        trackedProj =
          (Object.values(bot.entities ?? {}).find(
            (e) =>
              e &&
              e.name &&
              PROJECTILE_NAMES.has(e.name) &&
              !existingProjectileIds.has(e.id) &&
              e.position.distanceTo(bot.entity.position) <= 28,
          ) as Entity | undefined) ?? null;
      }
      if (trackedProj && bot.entities?.[trackedProj.id]) {
        const liveProj = bot.entities[trackedProj.id]!;
        const hGap = Math.hypot(liveProj.position.x - target.position.x, liveProj.position.z - target.position.z);
        if (hGap < closestHoriz) {
          closestHoriz = hGap;
          const targetMidY = target.position.y + Math.max(0.5, (target.height ?? 1.4) * 0.55);
          verticalErrorAtClosest = liveProj.position.y - targetMidY;
        }
        const v = liveProj.velocity;
        if (v && Math.hypot(v.x, v.y, v.z) < 0.05 && Date.now() - releaseAt > 180) {
          break;
        }
      }
    }

    const flightSeconds = Math.max(0.08, (Date.now() - releaseAt) / 1000);
    // Only feed vertical error when the projectile reached within `3.5m` horizontally of the target (ignoring nearby branch/block clips).
    const verticalErrorBlocks =
      targetHurt || closestHoriz > 3.5 ? 0 : Math.round(verticalErrorAtClosest * 100) / 100;
    const distBand = `${Math.round(startDist / 4) * 4}m`;
    noteMovement(bot, {
      kind: "primitive",
      name: "release_projectile",
      status: targetHurt ? "done" : "failed",
      at: Date.now(),
      seconds: (Date.now() - startedAt) / 1000,
      facts: { hand: weaponName, aim: distBand },
      measures: {
        flightSeconds,
        pitchOffsetRad: Math.round(aim.pitchOffsetRad * 1000) / 1000,
        verticalErrorBlocks,
      },
    });

    return {
      hit: targetHurt,
      verticalErrorBlocks,
      horizDist: Math.round(startDist * 10) / 10,
      flightSeconds,
    };
  } finally {
    bot.removeListener("entityHurt", onHurt);
    try {
      bot.deactivateItem();
    } catch {}
  }
}

/**
 * Doorway primitive for active line fishing (`bot.fish()`): aims at open water, casts bobber,
 * waits for splash/bite up to `timeoutMs`, and reels back cleanly on abort.
 */
export async function doCastFishingLine(
  bot: Bot,
  waterPos: Vec3,
  timeoutMs: number,
  signal: AbortSignal,
): Promise<boolean> {
  await bot.lookAt(waterPos.offset(0.5, 0.9, 0.5), true);
  let finished = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const cancelReel = () => {
    if (finished) return;
    try {
      // If a bobber is out, activating the rod reels it back in so `bot.fish()` resolves/rejects promptly.
      const hasBobber = Object.values(bot.entities ?? {}).some((e) => e && e.name === "fishing_bobber");
      if (hasBobber) {
        bot.activateItem();
        bot.deactivateItem();
      }
    } catch {}
  };

  const onAbort = () => cancelReel();
  signal.addEventListener("abort", onAbort, { once: true });
  timer = setTimeout(cancelReel, timeoutMs);

  try {
    await bot.fish();
    finished = true;
    return !signal.aborted;
  } catch {
    return false;
  } finally {
    finished = true;
    if (timer) clearTimeout(timer);
    signal.removeEventListener("abort", onAbort);
  }
}
