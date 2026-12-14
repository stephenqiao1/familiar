import type { RunningSkill, State } from "@familiar/contracts";
import { homeOf, type Base } from "../base.js";
import type { EncodableBot } from "./encodable-bot.js";
import type { Heading } from "../body-events.js";
import type { Hurt } from "../pain.js";
import { balanceSense } from "./balance.js";
import { encodeSelf, type StoredContainerView } from "./encode-self.js";
import { gazeOf, heardThings, peerLookingAt, positionOf, sighted, suddenThings, unseenHostileHeard } from "./perceive.js";
import { blockLightAt, lightAt } from "./bearing.js";
import type { Senses } from "../senses.js";
import { dangerAlong, headInBlock, touchingOf } from "./touching.js";
import { scanHazards } from "./scan-hazards.js";
import { scanMobs, scanPlayers } from "./scan-mobs.js";
import { posId, scanBlocks } from "./scan-blocks.js";
import { scanUsefulBlocks } from "./scan-useful-blocks.js";
import type { Defence, MinecraftStateData } from "./state-data.js";
import type { Relation } from "./people.js";

export const SCHEMA_VERSION = 19;
/**
 * A safety cap on each kind of nearby thing (the nearest are kept), so that a crowd cannot blow
 * up the cost of a state. It is not the attention budget: the whole brain reads up to this many.
 */
export const NEARBY_CAP = 32;

export interface EncodeContext {
  base: Base;
  /** The skill executor's current() result. */
  current: RunningSkill | null;
  /** Times the bot has died since it joined. */
  deaths: number;
  /** How this place feels from memory, if anything is remembered close by. Default: nothing. */
  memory?: MinecraftStateData["memory"];
  /** The last time the bot was hurt. Default: never. */
  lastHurt?: Hurt | null;
  /** Movement the bot did not command, if it adds up to a push. Default: none. */
  pushed?: { blocks: number; toward: Heading } | null;
  /** Which way the body is moving. Default: still. */
  motion?: Heading | null;
  /** Game minutes since the bot last slept. Default: 0. */
  sinceSleepMinutes?: number;
  /** Health has gone up in the last few seconds. Default: false. */
  healing?: boolean;
  /** How far the bot has fallen so far in the fall under way. Default: 0. */
  fallen?: number;
  /** The bot's position has just jumped without it travelling there. Default: false. */
  displaced?: boolean;
  /** What the locomotion controller reports. Default: standing still. */
  locomotion?: MinecraftStateData["self"]["locomotion"];
  /** What the eyes and ears picked up between states (movement, changes, sounds). Default: nothing. */
  senses?: Senses;
  /** The threat sense: sizes up what is near and chooses a defence. Default: none (the cheap rules are used by whoever asks). */
  defence?: (data: MinecraftStateData, now: number) => Defence;
  /** The most of each kind of nearby thing to keep. Default: `NEARBY_CAP`. (What a deciding layer is told is cut further by the thalamus, not here.) */
  limit?: number;
  /** Who a player is to the bot, by name (see people.ts). Default: nobody is known, and each is a plain "player". */
  relationOf?: (name: string | undefined) => Relation | null;
  /** Remembered storage containers with their current trust `[0, 1]`, for computing universal `self.accessible` wealth. */
  storedContainers?: readonly StoredContainerView[];
}

/** Not travelling. */
const STANDING: MinecraftStateData["self"]["locomotion"] = { moving: false, pattern: null, gait: "walk", stuck: false };
const entrainedClocks = new WeakMap<object, { dayTick: number; atMs: number }>();

/** Turns the bot's view of the world into a compact, game-agnostic State. */
export function encodeState(bot: EncodableBot, tick: number, ctx: EncodeContext): State {
  const now = Date.now();
  const limit = ctx.limit ?? NEARBY_CAP;
  const { senses } = ctx;
  const mobs = scanMobs(bot, limit).map((m) => sighted(bot, m, senses));
  const blocks = scanUsefulBlocks(bot, limit).map((b) => sighted(bot, b, senses));
  // Who each player is goes into their kind here, once, so every reader of the state reads the same.
  const rawPlayers = scanPlayers(bot, limit).map((p) => ({ ...sighted(bot, p, senses), type: ctx.relationOf?.(p.name) ?? p.type }));
  const things = [...mobs, ...rawPlayers, ...blocks];
  const players: MinecraftStateData["nearby"]["players"] = rawPlayers.map((p) => {
    const lookingAt = peerLookingAt(bot, p.id, things);
    const numId = Number(p.id.slice(7));
    const trauma = senses?.peerTrauma?.(numId, now) ?? 0;
    return {
      ...p,
      ...(lookingAt === undefined ? {} : { lookingAt }),
      ...(trauma > 0 ? { trauma } : {}),
    };
  });
  const spokenRaw = senses?.spoken?.(now) ?? [];
  const spoken = spokenRaw.map((u) => {
    const speaker = players.find((p) => p.name === u.speaker);
    return { speaker: u.speaker, text: u.text, pointingAt: speaker?.lookingAt ?? null, at: u.at };
  });
  const signs = scanPerceivedSigns(bot, senses);
  const data: MinecraftStateData = {
    time: encodeTime(bot, now),
    self: {
      ...encodeSelf(bot, homeOf(ctx.base), ctx.deaths, ctx.lastHurt ?? null, now, ctx.storedContainers),
      locomotion: ctx.locomotion ?? STANDING,
      touching: touchingOf(bot),
      inBlock: headInBlock(bot),
      // Being moved somewhere else is not a push.
      pushed: ctx.pushed && !ctx.displaced ? { ...ctx.pushed, danger: dangerAlong(bot, ctx.pushed.toward) } : null,
      motion: ctx.motion ? { toward: ctx.motion, danger: dangerAlong(bot, ctx.motion) } : null,
      sinceSleepMinutes: ctx.sinceSleepMinutes ?? 0,
      healing: ctx.healing ?? false,
      ...balanceSense(bot, ctx.fallen ?? 0),
      displaced: ctx.displaced ?? false,
      gaze: gazeOf(bot, things),
    },
    nearby: {
      hazards: scanHazards(bot, limit),
      mobs,
      blocks,
      players,
      ...(spoken.length > 0 ? { spoken } : {}),
      ...(signs.length > 0 ? { signs } : {}),
      sudden: senses ? suddenThings(bot, things, senses, now) : [],
      heard: [...(senses ? heardThings(bot, senses, now) : []), ...unseenHostileHeard(mobs, (id) => positionOf(bot, id))],
    },
    memory: ctx.memory ?? null,
    current: ctx.current && {
      skill: ctx.current.skill,
      target: ctx.current.target ?? null,
      secondsRunning: Math.round((now - ctx.current.startedAt) / 1000),
    },
  };
  if (ctx.defence) data.defence = ctx.defence(data, now);
  return { schemaVersion: SCHEMA_VERSION, tick, timestamp: now, data: { ...data } };
}

/** Roughly when the night starts and ends, in the game's ticks of the day (it runs 0 to 24000). */
const NIGHT = { from: 12_500, to: 23_500 };

/** At night, how far through it is (0 at dusk, 1 at dawn). */
function nightProgressFrom(dayTick: number | undefined, isNight: boolean): { nightProgress?: number } {
  if (!isNight || dayTick === undefined) return {};
  return { nightProgress: Math.round(Math.min(1, Math.max(0, (dayTick - NIGHT.from) / (NIGHT.to - NIGHT.from))) * 100) / 100 };
}

function encodeTime(bot: EncodableBot, now: number): MinecraftStateData["time"] {
  const feetPos = bot.entity.position.floored();
  const feetBlock = bot.blockAt(feetPos);
  const blockLight = blockLightAt(bot, feetPos);
  const rainField = bot.isRaining === true ? { isRaining: true } : {};
  const dayCount =
    typeof bot.time.day === "number"
      ? bot.time.day
      : typeof bot.time.age === "number"
        ? Math.floor(bot.time.age / 24_000)
        : undefined;
  const moonPhase =
    typeof bot.time.moonPhase === "number"
      ? ((bot.time.moonPhase % 8) + 8) % 8
      : dayCount !== undefined
        ? ((dayCount % 8) + 8) % 8
        : undefined;
  const lunarFields = {
    ...(moonPhase !== undefined ? { moonPhase } : {}),
    ...(dayCount !== undefined ? { dayCount } : {}),
  };
  if (bot.time.timeOfDay === undefined) {
    return { isNight: !bot.time.isDay, lightLevel: lightLevel(bot), blockLight, ...rainField, ...lunarFields };
  }
  const skyLight = feetBlock?.skyLight ?? 15;
  const hasClock = bot.inventory.items().some((i) => i.name === "clock");
  let dayTick: number;
  let isNight: boolean;
  if (skyLight > 0 || hasClock || !entrainedClocks.has(bot)) {
    entrainedClocks.set(bot, { dayTick: bot.time.timeOfDay, atMs: now });
    dayTick = bot.time.timeOfDay;
    isNight = !bot.time.isDay;
  } else {
    const prev = entrainedClocks.get(bot)!;
    const estTick = (((prev.dayTick + Math.round(Math.max(0, now - prev.atMs) / 50)) % 24_000) + 24_000) % 24_000;
    dayTick = estTick;
    isNight = estTick >= 12_542 && estTick <= 23_458;
  }
  return { isNight, lightLevel: lightLevel(bot), ...nightProgressFrom(dayTick, isNight), dayTick, blockLight, ...rainField, ...lunarFields };
}

function scanPerceivedSigns(
  bot: EncodableBot,
  senses: Senses | undefined,
): NonNullable<MinecraftStateData["nearby"]["signs"]> {
  const hits = scanBlocks(bot, (name) => name.endsWith("_sign"), 14, 12);
  const out: NonNullable<MinecraftStateData["nearby"]["signs"]> = [];
  for (const pos of hits) {
    const blk = bot.blockAt(pos);
    if (!blk || typeof blk.getSignText !== "function") continue;
    const rawPair = blk.getSignText();
    const combined = [rawPair?.[0] ?? "", rawPair?.[1] ?? ""]
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    if (!combined) continue;
    const dist = Math.round(bot.entity.position.distanceTo(pos));
    const view = sighted(bot, { id: posId(pos), type: blk.name, dist }, senses);
    if (view.seen === false) continue;
    out.push({
      id: posId(pos),
      text: combined,
      position: { x: pos.x, y: pos.y, z: pos.z },
      dist,
    });
  }
  return out;
}

/** How much darker the sky is at night: the game dims sky light by this much. */

/**
 * The brighter of block light and sky light where the bot stands. A block's sky light is how open
 * it is to the sky, whatever the time, so at night it is dimmed the way the game dims it.
 */
function lightLevel(bot: EncodableBot): number {
  return lightAt(bot, bot.entity.position);
}
