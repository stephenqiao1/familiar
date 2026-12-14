import { EventEmitter } from "node:events";
import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";
import { describe, expect, it, vi } from "vitest";
import {
  BOAT_STALL_MS,
  canEmbarkBoat,
  ridingBoat,
  steerBoat,
} from "./boat.js";
import { choosePattern } from "./patterns.js";
import { recover } from "./recover.js";
import { installVehicleProprioception } from "./vehicle.js";

function makeRiverBot(options: {
  mountSucceeds?: boolean;
  mountViaPacketOnly?: boolean;
  shoreWallAtZ?: number;
} = {}) {
  const client = new EventEmitter() as EventEmitter & { write: ReturnType<typeof vi.fn> };
  client.write = vi.fn();

  const boatEntity = {
    id: 77,
    name: "spruce_boat",
    isValid: true,
    position: new Vec3(-2, 62, -46),
  };

  const botPos = new Vec3(-2, 62, -46);
  const bot: Record<string, unknown> = {
    entity: {
      id: 1,
      position: botPos,
      velocity: new Vec3(0, 0, 0),
      height: 1.62,
      yaw: 0,
      pitch: 0,
      isInWater: true,
    },
    entities: {
      77: boatEntity,
    },
    vehicle: null,
    physicsEnabled: true,
    _client: client,
    inventory: {
      items: () => [],
    },
    controlState: { forward: false, back: false, left: false, right: false, jump: false, sprint: false, sneak: false },
    setControlState(key: string, val: boolean) {
      (this.controlState as Record<string, boolean>)[key] = val;
    },
    clearControlStates() {
      for (const k of Object.keys(this.controlState as Record<string, boolean>)) {
        (this.controlState as Record<string, boolean>)[k] = false;
      }
    },
    look: vi.fn(async () => {}),
    lookAt: vi.fn(async () => {}),
    dismount: vi.fn(async () => {
      bot.vehicle = null;
    }),
    mount: vi.fn((ent: typeof boatEntity) => {
      if (options.mountViaPacketOnly) {
        client.emit("set_passengers", { entityId: ent.id, passengers: [1] });
      } else if (options.mountSucceeds) {
        bot.vehicle = ent;
      }
      // Otherwise simulate server ignoring/rejecting mount (`bot.vehicle` remains `null`).
    }),
    blockAt(pos: Vec3) {
      const p = pos.floored();
      if (options.shoreWallAtZ !== undefined && p.z >= options.shoreWallAtZ && p.y <= 62) {
        return { name: "grass_block", boundingBox: "block", position: p };
      }
      if (p.y <= 62) {
        return { name: "water", boundingBox: "empty", position: p };
      }
      return { name: "air", boundingBox: "empty", position: p };
    },
  };

  return { bot: bot as unknown as Bot, boatEntity, client };
}

describe("watercraft locomotion closed-loop verification & fallback", () => {
  it("falls back to swim/walk on cooldown instead of looping 'embarked' when server rejects bot.mount", async () => {
    const { bot } = makeRiverBot({ mountSucceeds: false });
    const aim = new Vec3(-2, 62, -20);
    const logs: string[] = [];

    expect(canEmbarkBoat(bot, aim)).toBe(true);
    expect(choosePattern(bot, false, "swim", aim)).toBe("boat");

    await steerBoat(bot, aim, (m) => logs.push(m), new AbortController().signal);

    // Mount failed verification -> zero false "embarked" log spam, and watercraft enters cooldown!
    expect(ridingBoat(bot)).toBe(false);
    expect(logs).toEqual([]);
    expect(canEmbarkBoat(bot, aim)).toBe(false);
    expect(choosePattern(bot, false, "swim", aim)).toBe("swim");
  });

  it("syncs bot.vehicle from set_passengers on mount and ignores boats occupied by another entity", async () => {
    const { bot, client } = makeRiverBot({ mountViaPacketOnly: true });
    const aim = new Vec3(-2, 62, -20);
    const logs: string[] = [];

    // Another mob (entity 999, e.g. drowned) occupies boat 77 -> bot ignores it!
    expect(canEmbarkBoat(bot, aim)).toBe(true);
    client.emit("set_passengers", { entityId: 77, passengers: [999] });
    expect(canEmbarkBoat(bot, aim)).toBe(false);

    // Boat becomes empty -> bot mounts and syncs `bot.vehicle` via `set_passengers`!
    client.emit("set_passengers", { entityId: 77, passengers: [] });
    expect(canEmbarkBoat(bot, aim)).toBe(true);

    await steerBoat(bot, aim, (m) => logs.push(m), new AbortController().signal);
    expect(ridingBoat(bot)).toBe(true);
    expect(logs).toEqual(["locomotion: embarked spruce_boat"]);
  });

  it("automatically disembarks and falls back to swim/walk if a mounted boat stalls against a riverbank", async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(10_000);
      // Solid 1-block riverbank at z = -45 blocks forward progress toward z = -20
      const { bot, boatEntity } = makeRiverBot({ mountSucceeds: true, shoreWallAtZ: -45 });
      (bot as unknown as { vehicle: typeof boatEntity }).vehicle = boatEntity;
      const aim = new Vec3(-2, 62, -20);
      const logs: string[] = [];
      const signal = new AbortController().signal;

      // Initial steer establishes progress anchor at (-2, 62, -46)
      await steerBoat(bot, aim, (m) => logs.push(m), signal);
      expect(ridingBoat(bot)).toBe(true);

      // Advance past BOAT_STALL_MS with zero horizontal progress (blocked by riverbank at z=-45)
      vi.setSystemTime(10_000 + BOAT_STALL_MS + 100);
      await steerBoat(bot, aim, (m) => logs.push(m), signal);

      expect(ridingBoat(bot)).toBe(false);
      expect(logs).toContain("locomotion: disembarked watercraft at shore");
      expect(canEmbarkBoat(bot, aim)).toBe(false);
      expect((bot as unknown as { physicsEnabled: boolean }).physicsEnabled).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("reconciles login-while-mounted passengers on spawn and untethers + laterally escapes when stuck in liquid", async () => {
    const { bot, boatEntity, client } = makeRiverBot();
    const botEmitter = new EventEmitter();
    (bot as unknown as { on: typeof botEmitter.on }).on = botEmitter.on.bind(botEmitter);

    // 1. Simulate login packet order: proprioception installed at connect(), `set_passengers` arrives BEFORE `entities[77]` exists.
    delete (bot.entities as Record<number, unknown>)[77];
    installVehicleProprioception(bot);
    client.emit("set_passengers", { entityId: 77, passengers: [1] });
    expect(ridingBoat(bot)).toBe(false);

    // Entity spawns during login -> `bot.vehicle` reconciles truthfully on tick 0!
    (bot.entities as Record<number, unknown>)[77] = boatEntity;
    botEmitter.emit("entitySpawn", boatEntity);
    expect(ridingBoat(bot)).toBe(true);

    // 2. Even if server state is desynced (`bot.vehicle === null`) while stuck in water, `recover("replan")`
    // pulses dismount (`player_input { shift: true } -> { shift: false }`) and performs a lateral+jump swim surge, leaving no keys held!
    (bot as unknown as { vehicle: null }).vehicle = null;
    const seenControlDuringRecover: string[] = [];
    const origSetControl = bot.setControlState.bind(bot);
    bot.setControlState = ((key: string, val: boolean) => {
      if (val) seenControlDuringRecover.push(key);
      origSetControl(key as never, val);
    }) as typeof bot.setControlState;

    await recover("replan", bot, () => {}, new AbortController().signal);

    const playerInputs = client.write.mock.calls
      .filter(([name]) => name === "player_input")
      .map(([, payload]) => (payload as { inputs: { shift: boolean } }).inputs.shift);
    expect(playerInputs).toEqual([true, false]);
    expect(seenControlDuringRecover).toContain("jump");
    expect(seenControlDuringRecover.some((k) => k === "left" || k === "right")).toBe(true);
    expect(Object.entries(bot.controlState).filter(([, down]) => down)).toEqual([]);
  });
});
