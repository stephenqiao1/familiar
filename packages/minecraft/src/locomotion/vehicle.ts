import type { Bot } from "mineflayer";
import { sleepFor } from "../abort.js";
import type { Entity } from "../mc-types.js";
import { holdKey } from "../primitives/keys.js";

const passengersByEntity = new WeakMap<object, Map<number, number[]>>();
const pendingMountedEntityId = new WeakMap<object, number>();
const hookedBots = new WeakSet<object>();

type PacketBot = Bot & {
  physicsEnabled?: boolean;
  vehicle?: Entity | null;
  _client?: {
    write?: (name: string, data: unknown) => void;
    on?: (event: string, listener: (packet: { entityId?: number; passengers?: number[] }) => void) => void;
  };
  on?: (event: string, listener: (...args: never[]) => void) => void;
};

export function getPassengersMap(bot: Bot): Map<number, number[]> {
  let map = passengersByEntity.get(bot);
  if (!map) {
    map = new Map();
    passengersByEntity.set(bot, map);
  }
  return map;
}

function reconcileSelfVehicle(bot: Bot): void {
  const pBot = bot as unknown as PacketBot;
  const selfId = bot.entity?.id;
  if (typeof selfId !== "number") return;

  const map = getPassengersMap(bot);
  for (const [entityId, passengers] of map.entries()) {
    if (passengers.includes(selfId)) {
      pendingMountedEntityId.set(bot, entityId);
      const ent = bot.entities?.[entityId];
      if (ent) pBot.vehicle = ent;
      return;
    }
  }

  const pendingId = pendingMountedEntityId.get(bot);
  if (typeof pendingId === "number") {
    const passengers = map.get(pendingId);
    if (passengers && !passengers.includes(selfId)) {
      pendingMountedEntityId.delete(bot);
      if (pBot.vehicle?.id === pendingId) pBot.vehicle = null;
      if (pBot.physicsEnabled === false) pBot.physicsEnabled = true;
    } else {
      const ent = bot.entities?.[pendingId];
      if (ent) pBot.vehicle = ent;
    }
  }
}

/**
 * Installs continuous vehicle/passenger proprioception on `bot` from connection birth so
 * `bot.vehicle` stays truthful across login-while-mounted, mount, dismount, and entity despawn
 * for any vehicle entity (boat, raft, minecart, horse, strider, etc.).
 */
export function installVehicleProprioception(bot: Bot): void {
  if (hookedBots.has(bot)) return;
  hookedBots.add(bot);
  const pBot = bot as unknown as PacketBot;

  if (typeof pBot._client?.on === "function") {
    pBot._client.on("set_passengers", ({ entityId, passengers }) => {
      if (typeof entityId !== "number" || !Array.isArray(passengers)) return;
      getPassengersMap(bot).set(entityId, passengers);
      const selfId = bot.entity?.id;
      if (typeof selfId === "number") {
        if (passengers.includes(selfId)) {
          pendingMountedEntityId.set(bot, entityId);
          const ent = bot.entities?.[entityId];
          if (ent) pBot.vehicle = ent;
        } else if (pBot.vehicle?.id === entityId || pendingMountedEntityId.get(bot) === entityId) {
          pendingMountedEntityId.delete(bot);
          if (pBot.vehicle?.id === entityId) pBot.vehicle = null;
          if (pBot.physicsEnabled === false) pBot.physicsEnabled = true;
        }
      }
    });
  }

  if (typeof pBot.on === "function") {
    pBot.on("spawn", () => {
      reconcileSelfVehicle(bot);
    });
    pBot.on("entitySpawn", () => {
      if (pendingMountedEntityId.has(bot) && !pBot.vehicle) {
        reconcileSelfVehicle(bot);
      }
    });
    pBot.on("entityGone", ((ent: Entity) => {
      if (!ent || typeof ent.id !== "number") return;
      getPassengersMap(bot).delete(ent.id);
      if (pendingMountedEntityId.get(bot) === ent.id) pendingMountedEntityId.delete(bot);
      if (pBot.vehicle?.id === ent.id) {
        pBot.vehicle = null;
        if (pBot.physicsEnabled === false) pBot.physicsEnabled = true;
      }
    }) as (...args: never[]) => void);
  }
}

export function isEntityOccupiedByOther(bot: Bot, entity: Entity): boolean {
  const selfId = bot.entity?.id;
  if (typeof entity.id === "number") {
    const tracked = getPassengersMap(bot).get(entity.id);
    if (tracked && tracked.some((pid) => pid !== selfId)) return true;
  }
  const rawPassengers = (entity as unknown as { passengers?: unknown[] }).passengers;
  if (Array.isArray(rawPassengers)) {
    for (const p of rawPassengers) {
      const pid = typeof p === "number" ? p : (p as { id?: number } | null)?.id;
      if (typeof pid === "number" && pid !== selfId) return true;
    }
  }
  return false;
}

/**
 * Releases any active or server-desynced vehicle mount / bodily tether so foot/swim physics can move freely.
 * No-op (`0 ms`) when neither mounted nor attached to a live protocol client.
 */
export async function untetherBody(bot: Bot, signal?: AbortSignal): Promise<boolean> {
  const pBot = bot as unknown as PacketBot;
  if (pBot.physicsEnabled === false) pBot.physicsEnabled = true;
  const wasMounted = Boolean(pBot.vehicle) || pendingMountedEntityId.has(bot);
  const canWrite = typeof pBot._client?.write === "function";
  if (!wasMounted && !canWrite) return false;

  try {
    holdKey(bot, "forward", false);
    if (canWrite) {
      pBot._client!.write!("steer_boat", { leftPaddle: false, rightPaddle: false });
      pBot._client!.write!("player_input", {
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
    }
    if (pBot.vehicle && typeof bot.dismount === "function") {
      void Promise.resolve(bot.dismount()).catch(() => {});
    }
    pBot.vehicle = null;
    pendingMountedEntityId.delete(bot);
    if (canWrite) {
      if (signal) {
        await sleepFor(80, signal).catch(() => {});
      }
      pBot._client!.write!("player_input", {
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
    }
    return true;
  } catch {
    return false;
  }
}
