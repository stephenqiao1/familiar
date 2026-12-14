import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";
import { sleepFor } from "../abort.js";
import type { Entity } from "../mc-types.js";
import { doEquip } from "../primitives/equip.js";
import { holdKey } from "../primitives/keys.js";
import { doLookAt } from "../primitives/look-at.js";
import { afloat, farFrom, inLiquid } from "./swim.js";
import { installVehicleProprioception, isEntityOccupiedByOther } from "./vehicle.js";

const failedEmbarkAt = new WeakMap<object, number>();
const boatEntityCooldowns = new WeakMap<object, Map<number, number>>();
const boatProgress = new WeakMap<object, { pos: Vec3; at: number }>();

export const EMBARK_RETRY_COOLDOWN_MS = 10_000;
export const BOAT_ENTITY_COOLDOWN_MS = 15_000;
export const BOAT_STALL_MS = 1_500;
export const BOAT_MIN_PROGRESS_BLOCKS = 0.75;
const MOUNT_VERIFY_WAIT_MS = 220;

export function isBoatItemName(name: string): boolean {
  return (
    name.endsWith("_boat") ||
    name.endsWith("_chest_boat") ||
    name.endsWith("_raft") ||
    name.endsWith("_chest_raft")
  );
}

export function isBoatEntity(e: Entity | null | undefined): e is Entity {
  return Boolean(
    e &&
      e.isValid !== false &&
      typeof e.name === "string" &&
      (e.name.includes("boat") || e.name.includes("raft")),
  );
}

export function ridingBoat(bot: Bot): boolean {
  const vehicle = (bot as unknown as { vehicle?: Entity | null }).vehicle ?? null;
  return isBoatEntity(vehicle);
}

function getEntityCooldownMap(bot: Bot): Map<number, number> {
  let map = boatEntityCooldowns.get(bot);
  if (!map) {
    map = new Map();
    boatEntityCooldowns.set(bot, map);
  }
  return map;
}

function markEmbarkFailed(bot: Bot, boatEntityId?: number, now = Date.now()): void {
  failedEmbarkAt.set(bot, now);
  boatProgress.delete(bot);
  if (typeof boatEntityId === "number") {
    getEntityCooldownMap(bot).set(boatEntityId, now + BOAT_ENTITY_COOLDOWN_MS);
  }
  const pBot = bot as unknown as PacketBot;
  if (!ridingBoat(bot) && pBot.physicsEnabled === false) {
    pBot.physicsEnabled = true;
  }
}

function isBoatAvailable(bot: Bot, boatEnt: Entity, now = Date.now()): boolean {
  if (!isBoatEntity(boatEnt)) return false;
  if (isEntityOccupiedByOther(bot, boatEnt)) return false;
  if (typeof boatEnt.id === "number") {
    const until = getEntityCooldownMap(bot).get(boatEnt.id) ?? -Infinity;
    if (now < until) return false;
  }
  return true;
}

function findNearbyBoatEntity(bot: Bot, maxDist = 4.2): Entity | null {
  const me = bot.entity?.position;
  if (!me) return null;
  const now = Date.now();
  return (
    (Object.values(bot.entities ?? {})
      .filter((e): e is Entity => isBoatAvailable(bot, e, now) && e.position.distanceTo(me) <= maxDist)
      .sort((a, b) => a.position.distanceTo(me) - b.position.distanceTo(me))[0] as Entity | undefined) ?? null
  );
}

/** Finds a surface water block (`water` with `air` directly above it) within `1..3.5m` aligned toward `aim`. */
function findSurfaceWaterLaunchSpot(bot: Bot, aim: Vec3 | null, minDot = -1): Vec3 | null {
  if (typeof bot.blockAt !== "function") return null;
  const me = bot.entity.position;
  const base = me.floored();
  const dirX = aim ? aim.x - me.x : 0;
  const dirZ = aim ? aim.z - me.z : 1;
  const hasAim = aim !== null && Math.hypot(dirX, dirZ) > 0.5;
  const candidates: { pos: Vec3; score: number }[] = [];

  for (let dx = -3; dx <= 3; dx++) {
    for (let dz = -3; dz <= 3; dz++) {
      const dist = Math.hypot(dx, dz);
      if (dist < 0.9 || dist > 3.5) continue;
      for (const dy of [0, -1, -2, 1]) {
        const wPos = base.offset(dx, dy, dz);
        const blk = bot.blockAt(wPos);
        const above = bot.blockAt(wPos.offset(0, 1, 0));
        if (blk?.name === "water" && above?.name === "air") {
          const dot = hasAim ? (dx * dirX + dz * dirZ) / Math.max(1, Math.hypot(dirX, dirZ) * dist) : 1;
          if (hasAim && dot < minDot) continue;
          candidates.push({ pos: wPos, score: dot * 2 - Math.abs(dist - 1.9) * 0.3 });
        }
      }
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.pos ?? null;
}

function isSolidDryBlock(blk: { boundingBox?: string; name?: string } | null | undefined): boolean {
  return Boolean(blk && blk.boundingBox === "block" && blk.name !== "water");
}

function dryShoreDirectlyAhead(bot: Bot, aim: Vec3 | null): boolean {
  if (!aim || typeof bot.blockAt !== "function") return false;
  const me = bot.entity.position;
  const dx = aim.x - me.x;
  const dz = aim.z - me.z;
  const len = Math.hypot(dx, dz);
  if (len < 1) return false;
  const base = me.floored();
  for (const d of [1.4, 2.2]) {
    const probe = base.offset(Math.round((dx / len) * d), 0, Math.round((dz / len) * d));
    const atLevel = bot.blockAt(probe);
    const above = bot.blockAt(probe.offset(0, 1, 0));
    if (isSolidDryBlock(atLevel) && (!above || above.boundingBox !== "block")) {
      return true;
    }
  }
  return false;
}

export function canEmbarkBoat(bot: Bot, aim: Vec3 | null = null): boolean {
  ensurePassengerSyncHook(bot);
  if (ridingBoat(bot)) return true;
  if (typeof bot.blockAt !== "function" || typeof bot.mount !== "function") return false;
  const lastFail = failedEmbarkAt.get(bot) ?? -Infinity;
  if (Date.now() - lastFail < EMBARK_RETRY_COOLDOWN_MS) return false;

  // Eyes must be in air (vanilla `ItemBoat.use` refuses to spawn a boat when the player's eyes are submerged underwater!).
  const eyeBlock = bot.blockAt(bot.entity.position.offset(0, 1.5, 0));
  if (eyeBlock && eyeBlock.name !== "air" && eyeBlock.name !== "cave_air") return false;

  // Never embark a boat when dry land toward `aim` is already directly ahead within 1-2 blocks (just step/swim onto the bank).
  if (dryShoreDirectlyAhead(bot, aim)) return false;

  // Either already wading in shallow water / floating at the surface, or at a shoreline facing >= 3 water tiles toward `aim`.
  const feet = bot.entity.position.floored();
  let waterTiles = 0;
  for (let dx = -3; dx <= 3; dx += 2) {
    for (let dz = -3; dz <= 3; dz += 2) {
      if (
        bot.blockAt(feet.offset(dx, 0, dz))?.name === "water" ||
        bot.blockAt(feet.offset(dx, -1, dz))?.name === "water" ||
        bot.blockAt(feet.offset(dx, -2, dz))?.name === "water"
      ) {
        waterTiles++;
      }
    }
  }
  if (waterTiles < 3) return false;
  if (!afloat(bot) && !inLiquid(bot)) {
    // On shoreline bank: only embark if `aim` actually leads across the water!
    if (!aim || findSurfaceWaterLaunchSpot(bot, aim, 0.2) === null) return false;
    const mid = new Vec3((bot.entity.position.x + aim.x) / 2, feet.y - 1, (bot.entity.position.z + aim.z) / 2).floored();
    const midHasWater =
      bot.blockAt(mid)?.name === "water" ||
      bot.blockAt(mid.offset(0, 1, 0))?.name === "water" ||
      bot.blockAt(mid.offset(0, -1, 0))?.name === "water";
    if (!midHasWater) return false;
  }

  return (
    findNearbyBoatEntity(bot) !== null ||
    (findSurfaceWaterLaunchSpot(bot, aim, 0.2) !== null &&
      bot.inventory.items().some((i) => isBoatItemName(i.name) && i.count > 0))
  );
}

export function boatReachedDryShore(bot: Bot, aim: Vec3 | null): boolean {
  if (!ridingBoat(bot) || typeof bot.blockAt !== "function") return false;
  const vehicle = (bot as unknown as { vehicle?: Entity | null }).vehicle;
  const pos = (vehicle?.position ?? bot.entity.position).floored();
  const under = bot.blockAt(pos)?.name ?? "";
  const below = bot.blockAt(pos.offset(0, -1, 0))?.name ?? "";
  if (under === "water" || below === "water") {
    if (aim) {
      const dx = aim.x - bot.entity.position.x;
      const dz = aim.z - bot.entity.position.z;
      const len = Math.hypot(dx, dz);
      if (len > 1.2) {
        for (const d of [1.4, 2.0]) {
          const ahead = pos.offset(Math.round((dx / len) * d), 0, Math.round((dz / len) * d));
          if (isSolidDryBlock(bot.blockAt(ahead)) || isSolidDryBlock(bot.blockAt(ahead.offset(0, 1, 0)))) {
            return true;
          }
        }
      }
    }
    return false;
  }
  return true;
}

type PacketBot = Bot & {
  physicsEnabled?: boolean;
  vehicle?: Entity | null;
  _client?: {
    write: (name: string, data: unknown) => void;
    on?: (event: string, listener: (packet: { entityId?: number; passengers?: number[] }) => void) => void;
  };
};

function ensurePassengerSyncHook(bot: Bot): void {
  installVehicleProprioception(bot);
}

export function disembarkBoat(bot: Bot, log: (msg: string) => void): void {
  const pBot = bot as unknown as PacketBot;
  boatProgress.delete(bot);
  if (pBot.physicsEnabled === false) pBot.physicsEnabled = true;
  if (!ridingBoat(bot)) return;
  try {
    holdKey(bot, "forward", false);
    if (typeof pBot._client?.write === "function") {
      pBot._client.write("steer_boat", { leftPaddle: false, rightPaddle: false });
      pBot._client.write("player_input", {
        inputs: {
          forward: false,
          backward: false,
          left: false,
          right: false,
          jump: false,
          shift: true,
          sprint: false,
        },
      });
      setTimeout(() => {
        try {
          pBot._client?.write("player_input", {
            inputs: {
              forward: false,
              backward: false,
              left: false,
              right: false,
              jump: false,
              shift: false,
              sprint: false,
            },
          });
        } catch {}
      }, 140);
    }
    if (typeof bot.dismount === "function") {
      void Promise.resolve(bot.dismount()).catch(() => {});
    }
    pBot.vehicle = null;
    log("locomotion: disembarked watercraft at shore");
  } catch {}
}

/**
 * Embarks a carried or floating watercraft (`*_boat` / `*_chest_boat`) with post-condition
 * verification, rows toward `aim`, and automatically disembarks + falls back to swim/walk if stalled.
 */
export async function steerBoat(
  bot: Bot,
  aim: Vec3 | null,
  log: (msg: string) => void,
  signal: AbortSignal,
): Promise<void> {
  ensurePassengerSyncHook(bot);
  const pBot = bot as unknown as PacketBot;
  if (!ridingBoat(bot)) {
    let boatEnt = findNearbyBoatEntity(bot, 4.4);
    if (!boatEnt) {
      const boatItem = bot.inventory.items().find((i) => isBoatItemName(i.name) && i.count > 0);
      const launchWater = findSurfaceWaterLaunchSpot(bot, aim, 0.2);
      if (boatItem && launchWater) {
        await doEquip(bot, boatItem);
        for (const yHit of [0.92, 0.72]) {
          await doLookAt(bot, launchWater.offset(0.5, yHit, 0.5));
          await sleepFor(75, signal).catch(() => {});
          bot.activateItem();
          bot.deactivateItem();
          await sleepFor(240, signal).catch(() => {});
          boatEnt = findNearbyBoatEntity(bot, 4.6);
          if (boatEnt) break;
        }
      }
    }
    if (boatEnt && typeof bot.mount === "function") {
      try {
        await doLookAt(bot, boatEnt.position.offset(0, 0.3, 0));
        await Promise.resolve(bot.mount(boatEnt));
        await sleepFor(MOUNT_VERIFY_WAIT_MS, signal).catch(() => {});
      } catch {
        markEmbarkFailed(bot, boatEnt.id);
        return;
      }
      if (!ridingBoat(bot)) {
        markEmbarkFailed(bot, boatEnt.id);
        return;
      }
      boatProgress.set(bot, { pos: (pBot.vehicle?.position ?? bot.entity.position).clone(), at: Date.now() });
      log(`locomotion: embarked ${boatEnt.name ?? "boat"}`);
    } else {
      markEmbarkFailed(bot);
      return;
    }
  }

  const far = farFrom(bot, aim);
  if (ridingBoat(bot) && pBot.vehicle) {
    // Pause player foot-physics while mounted so `prismarine-physics` does not drag `bot.entity.position` out of the boat!
    pBot.physicsEnabled = false;
    const veh = pBot.vehicle;
    const now = Date.now();
    if (far && aim) {
      // Closed-loop progress check: if the boat fails to make horizontal headway over `BOAT_STALL_MS`
      // (e.g. wedged against a 1-block riverbank, shoal, or server rubber-band), disembark and fall back to swim/walk.
      const anchor = boatProgress.get(bot);
      if (!anchor) {
        boatProgress.set(bot, { pos: veh.position.clone(), at: now });
      } else if (now - anchor.at >= BOAT_STALL_MS) {
        const moved = Math.hypot(veh.position.x - anchor.pos.x, veh.position.z - anchor.pos.z);
        if (moved < BOAT_MIN_PROGRESS_BLOCKS) {
          const stalledId = veh.id;
          disembarkBoat(bot, log);
          markEmbarkFailed(bot, stalledId, now);
          return;
        }
        boatProgress.set(bot, { pos: veh.position.clone(), at: now });
      }

      const dx = aim.x - veh.position.x;
      const dz = aim.z - veh.position.z;
      const horiz = Math.hypot(dx, dz);
      if (horiz > 0.05) {
        const step = Math.min(horiz, 0.65);
        const nextX = veh.position.x + (dx / horiz) * step;
        const nextZ = veh.position.z + (dz / horiz) * step;
        const nextY = veh.position.y;
        const aheadLow =
          typeof bot.blockAt === "function"
            ? bot.blockAt(new Vec3(Math.floor(nextX), Math.floor(nextY), Math.floor(nextZ)))
            : null;
        const aheadHigh =
          typeof bot.blockAt === "function"
            ? bot.blockAt(new Vec3(Math.floor(nextX), Math.floor(nextY + 0.5), Math.floor(nextZ)))
            : null;
        if (!isSolidDryBlock(aheadLow) && !isSolidDryBlock(aheadHigh)) {
          veh.position.set(nextX, nextY, nextZ);
          bot.entity.position.set(nextX, nextY, nextZ);
        }
        const notchYaw = Math.fround((Math.atan2(-dx, dz) * 180) / Math.PI);
        if (typeof pBot._client?.write === "function") {
          pBot._client.write("player_input", {
            inputs: {
              forward: true,
              backward: false,
              left: false,
              right: false,
              jump: false,
              shift: false,
              sprint: false,
            },
          });
          pBot._client.write("steer_boat", { leftPaddle: true, rightPaddle: true });
          pBot._client.write("vehicle_move", {
            x: veh.position.x,
            y: veh.position.y,
            z: veh.position.z,
            yaw: notchYaw,
            pitch: 0,
            onGround: false,
          });
        }
      }
    }
  } else if (pBot.physicsEnabled === false) {
    pBot.physicsEnabled = true;
  }

  if (far && aim) {
    await doLookAt(bot, new Vec3(aim.x, bot.entity.position.y + (bot.entity.height ?? 1.62) * 0.8, aim.z));
  }
  holdKey(bot, "jump", false);
  holdKey(bot, "sprint", false);
  holdKey(bot, "forward", far);
}
