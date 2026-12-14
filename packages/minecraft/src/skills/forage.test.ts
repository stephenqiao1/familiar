import { EventEmitter } from "node:events";
import type { Bot } from "mineflayer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Vec3 } from "vec3";
import { createChestMemory } from "../chest-memory.js";
import type { EncodableBot } from "../encode/encodable-bot.js";
import { encodeState } from "../encode/encode-state.js";
import type { MinecraftStateData } from "../encode/state-data.js";
import { createGut } from "../gut.js";
import { createPain } from "../pain.js";
import { trackSenses } from "../senses.js";
import type { MinecraftCtx, RememberedHuntingGround } from "../skill-context.js";
import { chooseForagePlan, forage } from "./forage.js";

function testWorld(opts: { walls?: string[]; yaw?: number } = {}) {
  const events = new EventEmitter();
  const client = new EventEmitter();
  const walls = new Set(opts.walls ?? []);
  const dirtPatches = new Set<string>();
  const solid = (p: Vec3) => p.y <= 62 || walls.has(`${Math.floor(p.x)},${Math.floor(p.y)},${Math.floor(p.z)}`);
  const entities: Record<
    string,
    {
      id: number;
      name: string;
      type: string;
      position: Vec3;
      velocity: Vec3;
      height: number;
      isValid?: boolean;
      droppedItem?: string;
    }
  > = {};
  const me = { id: 1, position: new Vec3(0.5, 63, 0.5), yaw: opts.yaw ?? 0, pitch: 0, height: 1.62, onGround: true, velocity: new Vec3(0, 0, 0) };
  const blockAt = (p: Vec3) => {
    const fp = p.floored();
    const key = `${fp.x},${fp.y},${fp.z}`;
    const isSolid = solid(p);
    const name = fp.y === 62 ? (dirtPatches.has(key) ? "dirt" : "grass_block") : isSolid ? "stone" : "air";
    return {
      name,
      boundingBox: isSolid ? "block" : "empty",
      light: 15,
      skyLight: 15,
      position: fp,
      getProperties: () => ({}),
    };
  };
  let grounds: RememberedHuntingGround[] = [];
  const state = {
    health: 20,
    food: 14, // hungry!
    heldItem: null,
    entity: me,
    time: { isDay: true },
    game: { dimension: "overworld" },
    isSleeping: false,
    inventory: { items: () => [], slots: Array.from({ length: 46 }, () => null) },
    entities,
    registry: { blocksArray: [], foodsByName: {} },
    blockAt,
    look: async (yaw: number, pitch: number) => {
      me.yaw = yaw;
      me.pitch = pitch;
    },
    world: {
      getBlockStateId: () => 0,
      raycast(from: Vec3, direction: Vec3, range: number) {
        for (let d = 0; d <= range; d += 0.25) if (solid(from.plus(direction.scaled(d)))) return {};
        return null;
      },
    },
    on: (name: string, fn: (...args: unknown[]) => void) => events.on(name, fn),
    _client: client,
  };
  const bot = state as unknown as Bot & EncodableBot;
  const senses = trackSenses(bot);
  const visited: Vec3[] = [];
  const ctx: MinecraftCtx = {
    bot,
    base: { chest: null, bed: null },
    wants: () => [],
    locomotion: {
      goTo: async (dest: Vec3) => {
        visited.push(dest.clone());
        me.position = dest.clone();
        return { status: "done" as const };
      },
      follow: async () => ({ status: "done" as const }),
      awayFrom: async () => ({ status: "done" as const }),
      stop: () => {},
      pause: () => {},
      setDrive: () => {},
      avoid: () => {},
      avoidArea: () => {},
      forget: () => {},
      setHeadOverride: () => {},
      status: () => ({ moving: false, pattern: null, gait: "walk", stuck: false, progress: 0, recoveries: 0, behind: 0 }),
    } as unknown as MinecraftCtx["locomotion"],
    gut: createGut({ innate: [] }),
    pain: createPain({ innate: [] }),
    lastHurt: () => null,
    chests: createChestMemory(),
    senses,
    huntingGrounds: () => grounds,
    log: () => {},
  };

  async function advance(ms: number, moves: Record<number, [number, number]> = {}) {
    for (let t = 0; t < ms; t += 50) {
      for (const [id, [vx, vz]] of Object.entries(moves)) {
        entities[id]!.position = entities[id]!.position.offset(vx / 20, 0, vz / 20);
      }
      events.emit("physicsTick");
      await vi.advanceTimersByTimeAsync(50);
    }
  }

  return {
    bot,
    me,
    ctx,
    senses,
    visited,
    entities,
    setHuntingGrounds: (g: RememberedHuntingGround[]) => {
      grounds = g;
    },
    addMob: (id: number, name: string, x: number, z: number) =>
      (entities[id] = { id, name, type: "animal", position: new Vec3(x + 0.5, 63, z + 0.5), velocity: new Vec3(0, 0, 0), height: 1.4, isValid: true }),
    addDrop: (id: number, itemName: string, x: number, z: number) =>
      (entities[id] = { id, name: "item", type: "other", position: new Vec3(x + 0.5, 63, z + 0.5), velocity: new Vec3(0, 0, 0), height: 0.25, isValid: true, droppedItem: itemName }),
    packet: (name: string, payload: unknown) => client.emit(name, payload),
    emit: (name: string, ...args: unknown[]) => events.emit(name, ...args),
    advance,
    stateData: () => encodeState(bot, 0, { base: ctx.base, current: null, deaths: 0, senses }).data as unknown as MinecraftStateData,
  };
}

describe("Paleolithic animal tracking & foraging (forage + senses)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000);
  });
  afterEach(() => vi.useRealTimers());

  it("1. Acoustic tracking: quantizes unseen neutral creature sounds to 15° directional cones without leaking exact coords", async () => {
    // Opaque foliage/stone wall north of the bot (`z = -3`) hides a cow at `(4, 63, -10)`.
    const w = testWorld({ walls: ["1,63,-3", "1,64,-3", "2,63,-3", "2,64,-3", "3,63,-3", "3,64,-3", "4,63,-3", "4,64,-3"] });
    w.addMob(2, "cow", 4, -10);
    expect(forage.canRun(w.ctx)).toBe(false); // cow is completely hidden behind wall and silent so far!

    // Cow moos behind the wall (`soundCategory: "neutral"`).
    w.packet("sound_effect", { x: 8 * 4.3, y: 8 * 63, z: 8 * -10.2, volume: 1, soundCategory: "neutral" });
    expect(forage.canRun(w.ctx)).toBe(true);
    expect(w.stateData().nearby.heard[0]?.type).toBe("creature");

    const cues = w.senses.creatureSounds!(Date.now());
    expect(cues).toHaveLength(1);
    // Azimuth is quantized to multiples of PI/12 (15°), and distance is a coarse loudness band (6, 11, or 15) — not raw 10.67!
    const sectorStep = Math.PI / 12;
    expect(Math.abs(Math.round(cues[0]!.azimuthRad / sectorStep) * sectorStep - cues[0]!.azimuthRad)).toBeLessThan(1e-9);
    expect([6, 11, 15]).toContain(cues[0]!.estDist);

    const plan = chooseForagePlan(w.ctx, Date.now());
    expect(plan?.kind).toBe("acoustic_stalk");
  });

  it("2. Object permanence: freezes lastSeenPos and heading the instant fleeing prey ducks behind a wall (zero wallhack!)", async () => {
    // Wall spans `x = 4..10` at `z = -5`. Cow starts visible at `(1, -7)` running east (`+x`) behind the wall!
    const walls: string[] = [];
    for (let x = 2; x <= 14; x++) {
      walls.push(`${x},63,-5`, `${x},64,-5`);
    }
    const w = testWorld({ walls });
    w.addMob(5, "pig", -1, -7);

    // Visible phase: pig sprints east (`+4` blocks/s) across `x = -0.5 -> 2.1`
    await w.advance(650, { 5: [4, 0] });
    const visibleTrack = w.senses.pursuitOf!(5, Date.now());
    expect(visibleTrack).not.toBeNull();
    expect(visibleTrack!.heading.x).toBeGreaterThan(0.8);

    // Now pig crosses fully behind the wall (`x ~ 5.3`, `seen === false`) and secretly turns NORTH (`0, -4` blocks/s) behind `x = 2..14`!
    await w.advance(800, { 5: [4, 0] });
    const frozenAt = w.senses.pursuitOf!(5, Date.now())!.lastSeenPos.clone();
    await w.advance(1000, { 5: [2, -4] }); // moves while 100% occluded behind `x = 2..14, z = -5` — bot MUST NOT know!

    const afterHiddenMove = w.senses.pursuitOf!(5, Date.now())!;
    expect(afterHiddenMove.lastSeenPos.x).toBeCloseTo(frozenAt.x, 3);
    expect(afterHiddenMove.lastSeenPos.z).toBeCloseTo(frozenAt.z, 3);
    expect(afterHiddenMove.heading.x).toBeGreaterThan(0.8); // still east, NOT north!

    const plan = chooseForagePlan(w.ctx, Date.now());
    expect(plan?.kind).toBe("pursuit_trail");
    // Projected destination advances east (`+x`) beyond `frozenAt.x`!
    expect(plan!.destination.x).toBeGreaterThan(frozenAt.x + 2);
  });

  it("3. Vanilla spoor: detects dropped chicken eggs/wool and freshly sheep-grazed grass_block -> dirt", () => {
    const w = testWorld();
    // Sheep grazes `grass_block` -> `dirt` at `(6, 62, -6)` with open air above
    const grassBefore = { name: "grass_block", boundingBox: "block", position: new Vec3(6, 62, -6), getProperties: () => ({}) };
    const dirtAfter = { name: "dirt", boundingBox: "block", position: new Vec3(6, 62, -6), getProperties: () => ({}) };
    w.emit("blockUpdate", grassBefore, dirtAfter);

    expect(w.senses.spoor!(Date.now())).toMatchObject([{ kind: "grazed_grass", item: null }]);
    expect(chooseForagePlan(w.ctx, Date.now())?.kind).toBe("spoor");

    // Dropping an `egg` closer (`(3, 63, -4)`) prioritizes picking up the egg spoor!
    w.addDrop(9, "egg", 3, -4);
    const plan = chooseForagePlan(w.ctx, Date.now());
    expect(plan).toMatchObject({ kind: "spoor", spoorKind: "animal_drop", range: 1 });
  });

  it("4. Hippocampal hunting grounds: navigates back to a remembered herd patch when no local cues are present", () => {
    // Enclose surrounding sight slightly or supply remembered patch with no sounds/spoor/trails
    const w = testWorld();
    w.setHuntingGrounds([{ x: 24, y: 63, z: -18, kinds: ["cow", "sheep"], score: 1.4 }]);

    const plan = chooseForagePlan(w.ctx, Date.now());
    expect(plan?.kind).toBe("remembered_patch");
    expect(plan?.destination.x).toBeCloseTo(24.5, 1);
    expect(plan?.destination.z).toBeCloseTo(-17.5, 1);
  });
});
