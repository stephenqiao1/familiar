import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";
import { sightOf } from "./encode/bearing.js";

// What the eyes and ears pick up as events, between one state and the next: how each nearby
// thing is moving, things that appear or start to move, blocks that change, and sounds.
//
// Sounds. On 1.21.11 Mineflayer names sounds wrongly (a cow's hurt arrives as "coral_block.step"),
// so no sound is ever told apart by name. What does arrive reliably is used instead: where a
// sound came from, its category and its volume; an explosion's centre; a lightning bolt
// appearing; something being hurt; a door, gate or trapdoor changing; a projectile appearing.
// Left out: which creature made a sound, footsteps as such, chest lids, note blocks.

/** A sound, as it was heard. */
export interface HeardEvent {
  /** "explosion", "thunder", "hurt", "door", "shot", "creature", or "sound" for anything else. */
  type: string;
  position: Vec3;
  /** How loud at its source, 0 to 1 (before distance is allowed for). */
  loudness: number;
  at: number;
}

/**
 * Human-ear directional cue for an unseen creature call/footstep (`soundCategory === "neutral"`).
 * Intentionally omits exact `(x, y, z)` and entity IDs: azimuth is quantized to 15-degree sectors
 * and distance is estimated coarsely from loudness ("near" ~6m, "mid" ~11m, "far" ~15m).
 */
export interface CreatureSoundCue {
  /** Bot position when the sound was heard. */
  origin: Vec3;
  /** Horizontal world azimuth `atan2(dx, dz)` quantized to 15° (`PI / 12`) ear sectors. */
  azimuthRad: number;
  /** Coarse distance band inferred from loudness alone. */
  distBand: "near" | "mid" | "far";
  /** Representative probe distance in blocks (6, 11, or 15). */
  estDist: number;
  loudness: number;
  at: number;
}

/**
 * Object-permanence memory of an entity updated STRICTLY while the entity is genuinely in sight
 * (`seen === true`). Once the entity ducks behind trees or over a hill, `lastSeenPos` and `heading`
 * freeze at their last visible values for `15 s` — never peeking at occluded `bot.entities` positions.
 */
export interface SeenPursuitTrack {
  id: number;
  name: string;
  lastSeenPos: Vec3;
  /** Unit horizontal movement vector `{ x, z }` observed before losing sight (`0, 0` if only seen still). */
  heading: { x: number; z: number };
  speed: number;
  lastSeenAt: number;
}

/** Genuine vanilla Minecraft animal trace: a dropped animal item (`egg`, `*_wool`, `feather`, raw meat) or freshly sheep-grazed `grass_block -> dirt`. */
export interface SpoorTrace {
  kind: "animal_drop" | "grazed_grass";
  /** Item name for `animal_drop` (`"egg"`, `"white_wool"`, ...), or null for `grazed_grass`. */
  item: string | null;
  position: Vec3;
  at: number;
}

/** Vanilla-observable physical action performed by a seen nearby player (for Mirror-System imitation). */
export interface PeerObservedAction {
  actor: string;
  skill: string;
  targetKind?: string;
  doneWhen?: string;
  at: number;
}

/** Vanilla-observable harm suffered by a seen nearby player (`entityHurt` on a hazard block or mob). */
export interface PeerVicariousHarm {
  actor: string;
  cueKey: string;
  size: number;
  what: string;
  at: number;
}

/** What the state encoder and foraging/hunting skills ask of the senses. */
export interface Senses {
  /** How fast an entity is moving toward the bot by its own movement, in blocks per second (negative: away). */
  closing(entityId: number): number;
  /** How fast an entity is moving at all, in blocks per second. */
  speed(entityId: number): number;
  /** When an entity was first noticed, or null if not tracked. */
  appearedAt(entityId: number): number | null;
  /** When an entity last went from still to moving, or null. */
  startedMovingAt(entityId: number): number | null;
  /** Things that are not creatures, players, projectiles or dropped items that appeared in the last moment (a lit explosive, a falling block). */
  appearedOthers(now: number): { id: number; position: Vec3 }[];
  /** Projectiles that appeared lately heading the bot's way. */
  incoming(now: number): { id: number; position: Vec3 }[];
  /** Blocks close by that were placed, broken, opened or shut lately. */
  changed(now: number): { position: Vec3; at: number }[];
  /** Sounds heard lately, oldest first. */
  heard(now: number): HeardEvent[];
  /** Short utterances spoken by other players within earshot lately, oldest first. */
  spoken?(now: number): { speaker: string; text: string; at: number }[];
  /** Directional unseen creature sound cues from the last 8s (quantized bearing + loudness band, no exact coordinates). */
  creatureSounds?(now: number): CreatureSoundCue[];
  /** Seen-only object-permanence track for `entityId` (valid for 15s after last line-of-sight). */
  pursuitOf?(entityId: number, now: number): SeenPursuitTrack | null;
  /** All active seen-only object-permanence tracks from the last 15s. */
  recentTracks?(now: number): SeenPursuitTrack[];
  /** Visible vanilla animal spoor (`egg`, `*_wool`, `feather`, raw meat drops, or freshly sheep-grazed grass). */
  spoor?(now: number): SpoorTrace[];
  /** Marks a spoor spot or pursuit track as already investigated so `forage` moves on. */
  markInvestigated?(spotOrEntity: Vec3 | number, now?: number): void;
  /** Whether a spot or entity track was recently investigated. */
  wasInvestigated?(spotOrEntity: Vec3 | number, now?: number): boolean;
  /** Vanilla-observable physical trauma level (`0..1`, from `entityHurt` decays, relieved by `entityEat`) for a peer entity id. */
  peerTrauma?(entityId: number, now: number): number;
  /** Seen physical actions recently completed by nearby peers (for TPJ/Motor mirror chunking). */
  peerActions?(now: number): PeerObservedAction[];
  /** Seen environmental/mob harms recently suffered by nearby peers (for vicarious Amygdala conditioning). */
  peerHarms?(now: number): PeerVicariousHarm[];
}

const TRACK_WITHIN = 32;
/** Entities are sampled every this many game ticks (a quarter of a second). */
const SAMPLE_TICKS = 5;
const MOVING = { above: 1, stillFor: 1000 };
const KEEP_MS = {
  heard: 2000,
  changed: 1000,
  incoming: 1500,
  spoken: 12_000,
  creatureEar: 8_000,
  pursuit: 15_000,
  grazedSpoor: 45_000,
  investigated: 35_000,
  peerTraumaHalfLife: 25_000,
  peerActions: 8_000,
  peerHarms: 4_000,
};
const EARSHOT_BLOCKS = 24;
const CREATURE_EARSHOT_BLOCKS = 20;
const SPOOR_SCAN_BLOCKS = 18;
const EAR_SECTOR_RAD = Math.PI / 12; // 15° directional ear resolution (no laser GPS)
const CHANGED_WITHIN = 8;
/** A projectile is coming this way if its path passes this close. */
const PASSES_WITHIN = 2.5;
const OWN_SOUND_WITHIN = 1.5;
const JUST_APPEARED_MS = 700;
/** "Other" entities that are not things to turn to. */
const NOT_THINGS = new Set(["item", "experience_orb", "lightning_bolt", "area_effect_cloud", "marker", "item_display", "block_display", "text_display", "interaction"]);
const LOUD: Record<string, number> = { explosion: 1, thunder: 1, shot: 0.5, hurt: 0.45, door: 0.4, creature: 0.4 };
const SOUND_SCALE = 0.4;
const OPENS = /door|gate/;
const ANIMAL_SPOOR_ITEMS = new Set([
  "egg",
  "feather",
  "leather",
  "rabbit_hide",
  "rabbit_foot",
  "porkchop",
  "beef",
  "mutton",
  "chicken",
  "rabbit",
]);

export function isAnimalSpoorItem(itemName: string | null | undefined): boolean {
  if (!itemName) return false;
  return ANIMAL_SPOOR_ITEMS.has(itemName) || itemName.endsWith("_wool");
}

export function droppedItemNameOf(entity: unknown): string | null {
  if (!entity || typeof entity !== "object") return null;
  const e = entity as {
    name?: string;
    droppedItem?: string;
    getDroppedItem?: () => { name?: string } | null;
  };
  if (typeof e.droppedItem === "string") return e.droppedItem;
  if (e.name !== "item" && e.name !== "Item" && e.name !== "item_stack") return null;
  try {
    return e.getDroppedItem?.()?.name ?? null;
  } catch {
    return null;
  }
}

function isEntitySeenNow(bot: Bot, e: { position: Vec3; height?: number }): boolean {
  const me = bot.entity?.position;
  if (!me) return false;
  if (e.position.distanceTo(me) <= 2) return true;
  const target = e.position.offset(0, (e.height ?? 1) * 0.6, 0);
  return sightOf(bot as unknown as Parameters<typeof sightOf>[0], target).seen;
}

function quantizeAzimuth(dx: number, dz: number): number {
  const raw = Math.atan2(dx, dz);
  return Math.round(raw / EAR_SECTOR_RAD) * EAR_SECTOR_RAD;
}

function bandFromAttenuatedLoudness(attenuated: number): { distBand: "near" | "mid" | "far"; estDist: number } {
  if (attenuated >= 0.3) return { distBand: "near", estDist: 6 };
  if (attenuated >= 0.18) return { distBand: "mid", estDist: 11 };
  return { distBand: "far", estDist: 15 };
}

interface Track {
  at: Vec3;
  when: number;
  closing: number;
  speed: number;
  appeared: number;
  stillSince: number | null;
  started: number | null;
}

/** Starts listening and watching. One per bot. */
export function trackSenses(bot: Bot): Senses {
  const tracks = new Map<number, Track>();
  const seenTracks = new Map<number, SeenPursuitTrack>();
  let heard: HeardEvent[] = [];
  let creatureCues: CreatureSoundCue[] = [];
  let grazedTraces: SpoorTrace[] = [];
  const investigatedSpots: { pos: Vec3; at: number }[] = [];
  const investigatedEntities = new Map<number, number>();
  const peerTraumas = new Map<number, { level: number; at: number }>();
  const peerSwings = new Map<number, number>();
  const peerHeldPrev = new Map<number, string | null>();
  let peerActionsLog: PeerObservedAction[] = [];
  let peerHarmsLog: PeerVicariousHarm[] = [];
  let changed: { position: Vec3; at: number }[] = [];
  let incoming: { id: number; position: Vec3; at: number }[] = [];
  let spoken: { speaker: string; text: string; at: number }[] = [];
  let ticks = 0;
  const me = () => bot.entity.position;
  const hear = (type: string, position: Vec3, loudness = LOUD[type] ?? SOUND_SCALE) => {
    if (position.distanceTo(me()) > OWN_SOUND_WITHIN) heard.push({ type, position, loudness, at: Date.now() });
  };
  const hearCreatureDirection = (position: Vec3, rawVolume: number) => {
    const origin = me().clone();
    const dist = position.distanceTo(origin);
    if (dist <= OWN_SOUND_WITHIN || dist > CREATURE_EARSHOT_BLOCKS) return;
    // Skip if a creature right at that spot is already directly in line of sight!
    const alreadySeenThere = Object.values(bot.entities ?? {}).some(
      (e) => e && e !== bot.entity && e.name !== "item" && e.position.distanceTo(position) <= 2.5 && isEntitySeenNow(bot, e),
    );
    if (alreadySeenThere) return;
    const sourceLoudness = Math.min(1, rawVolume * SOUND_SCALE);
    const attenuated = Math.max(0.05, Math.round(sourceLoudness * (1 - (dist / CREATURE_EARSHOT_BLOCKS) * 0.75) * 100) / 100);
    const { distBand, estDist } = bandFromAttenuatedLoudness(attenuated);
    const azimuthRad = quantizeAzimuth(position.x - origin.x, position.z - origin.z);
    const now = Date.now();
    // Deduplicate rapid footstep bursts from the same 15° ear sector within 1.2s
    const recentSame = creatureCues.find(
      (c) => now - c.at < 1_200 && Math.abs(Math.atan2(Math.sin(c.azimuthRad - azimuthRad), Math.cos(c.azimuthRad - azimuthRad))) < EAR_SECTOR_RAD * 0.6,
    );
    if (recentSame) {
      recentSame.origin = origin;
      recentSame.estDist = estDist;
      recentSame.distBand = distBand;
      recentSame.loudness = Math.max(recentSame.loudness, attenuated);
      recentSame.at = now;
      return;
    }
    creatureCues.push({ origin, azimuthRad, distBand, estDist, loudness: attenuated, at: now });
  };

  bot.on("physicsTick", () => {
    if (++ticks % SAMPLE_TICKS !== 0) return;
    const now = Date.now();
    for (const e of Object.values(bot.entities)) {
      if (e === bot.entity || e.position.distanceTo(me()) > TRACK_WITHIN) continue;
      const was = tracks.get(e.id);
      const seenNow = e.name !== "item" && !NOT_THINGS.has(e.name ?? "") && isEntitySeenNow(bot, e);
      if (seenNow) {
        const prevSeen = seenTracks.get(e.id);
        let heading = prevSeen?.heading ?? { x: 0, z: 0 };
        let seenSpeed = prevSeen?.speed ?? 0;
        if (prevSeen) {
          const dt = Math.max(0.05, (now - prevSeen.lastSeenAt) / 1000);
          const dx = e.position.x - prevSeen.lastSeenPos.x;
          const dz = e.position.z - prevSeen.lastSeenPos.z;
          const hDist = Math.hypot(dx, dz);
          if (hDist >= 0.2 && dt <= 2.5) {
            const ux = dx / hDist;
            const uz = dz / hDist;
            const bx = prevSeen.heading.x * 0.35 + ux * 0.65;
            const bz = prevSeen.heading.z * 0.35 + uz * 0.65;
            const bNorm = Math.hypot(bx, bz) || 1;
            heading = { x: bx / bNorm, z: bz / bNorm };
            seenSpeed = Math.round((hDist / dt) * 10) / 10;
          }
        }
        seenTracks.set(e.id, {
          id: e.id,
          name: e.name ?? "",
          lastSeenPos: e.position.clone(),
          heading,
          speed: seenSpeed,
          lastSeenAt: now,
        });
      }
      if (!was) {
        tracks.set(e.id, { at: e.position.clone(), when: now, closing: 0, speed: 0, appeared: now, stillSince: now, started: null });
        continue;
      }
      const seconds = Math.max(0.05, (now - was.when) / 1000);
      const moved = e.position.minus(was.at);
      const toMe = me().minus(was.at);
      const far = Math.hypot(toMe.x, toMe.y, toMe.z) || 1;
      // Only the thing's own movement counts: walking up to a still cow does not make the cow close in.
      const closing = (moved.x * toMe.x + moved.y * toMe.y + moved.z * toMe.z) / far / seconds;
      const speed = Math.hypot(moved.x, moved.y, moved.z) / seconds;
      const moving = speed > MOVING.above;
      const started = moving && was.stillSince !== null && now - was.stillSince >= MOVING.stillFor ? now : was.started;
      tracks.set(e.id, { at: e.position.clone(), when: now, closing: (was.closing + closing) / 2, speed: (was.speed + speed) / 2, appeared: was.appeared, stillSince: moving ? null : (was.stillSince ?? now), started });
    }
    for (const id of tracks.keys()) if (!bot.entities[id]) tracks.delete(id);
    for (const [id, st] of seenTracks) if (now - st.lastSeenAt > KEEP_MS.pursuit) seenTracks.delete(id);
    heard = heard.filter((h) => now - h.at <= KEEP_MS.heard);
    creatureCues = creatureCues.filter((c) => now - c.at <= KEEP_MS.creatureEar);
    grazedTraces = grazedTraces.filter((g) => now - g.at <= KEEP_MS.grazedSpoor);
    while (investigatedSpots.length > 0 && now - investigatedSpots[0]!.at > KEEP_MS.investigated) investigatedSpots.shift();
    for (const [id, at] of investigatedEntities) if (now - at > KEEP_MS.investigated) investigatedEntities.delete(id);
    peerActionsLog = peerActionsLog.filter((a) => now - a.at <= KEEP_MS.peerActions);
    peerHarmsLog = peerHarmsLog.filter((h) => now - h.at <= KEEP_MS.peerHarms);

    // Observe seen peers' workstation/hearth transformations (`heldItem` emergence near crafting_table / furnace / campfire)
    for (const e of Object.values(bot.entities ?? {})) {
      if (!e || e === bot.entity || e.type !== "player" || !e.username) continue;
      const curHeld = e.heldItem?.name ?? null;
      const prevHeld = peerHeldPrev.get(e.id) ?? null;
      peerHeldPrev.set(e.id, curHeld);
      if (curHeld && curHeld !== prevHeld && e.position.distanceTo(me()) <= 14 && isEntitySeenNow(bot, e)) {
        let nearTable = false;
        let nearSmelter = false;
        if (bot.blockAt) {
          const pf = e.position.floored();
          for (let dx = -3; dx <= 3; dx++) {
            for (let dy = -1; dy <= 2; dy++) {
              for (let dz = -3; dz <= 3; dz++) {
                const bn = bot.blockAt(pf.offset(dx, dy, dz))?.name;
                if (bn === "crafting_table") nearTable = true;
                if (bn === "furnace" || bn === "smoker" || bn === "blast_furnace" || bn === "campfire" || bn === "soul_campfire") nearSmelter = true;
              }
            }
          }
        }
        const isSmelted = curHeld.startsWith("cooked_") || curHeld.endsWith("_ingot") || curHeld === "charcoal" || curHeld === "glass";
        if (nearSmelter && isSmelted) {
          peerActionsLog.push({ actor: e.username, skill: "smelt", targetKind: curHeld, doneWhen: `carrying 1 ${curHeld}`, at: now });
        } else if (nearTable && (curHeld.endsWith("_pickaxe") || curHeld.endsWith("_sword") || curHeld.endsWith("_axe") || curHeld.endsWith("_shovel") || curHeld.endsWith("_hoe") || curHeld === "chest" || curHeld === "furnace" || curHeld === "bread" || curHeld === "shield")) {
          peerActionsLog.push({ actor: e.username, skill: "craft_item", targetKind: curHeld, doneWhen: `carrying 1 ${curHeld}`, at: now });
        }
      }
    }
    changed = changed.filter((c) => now - c.at <= KEEP_MS.changed);
    incoming = incoming.filter((p) => now - p.at <= KEEP_MS.incoming && bot.entities[p.id]);
    spoken = spoken.filter((s) => now - s.at <= KEEP_MS.spoken);
  });

  bot.on("chat", (username, message) => {
    if (!username || username === bot.username) return;
    const speakerEntity = Object.values(bot.entities).find((e) => e.type === "player" && e.username === username);
    if (!speakerEntity || speakerEntity.position.distanceTo(me()) > EARSHOT_BLOCKS) return;
    spoken.push({ speaker: username, text: message.slice(0, 80), at: Date.now() });
  });

  bot._client.on("explosion", (packet: { center?: { x: number; y: number; z: number } }) => {
    if (packet.center) hear("explosion", new Vec3(packet.center.x, packet.center.y, packet.center.z));
  });
  const peerEatReliefAt = new Map<number, number>();
  const relievePeerEating = (peerId: number, now: number) => {
    if (now - (peerEatReliefAt.get(peerId) ?? 0) < 700) return;
    peerEatReliefAt.set(peerId, now);
    const prev = peerTraumas.get(peerId);
    if (prev) peerTraumas.set(peerId, { level: prev.level * 0.35, at: now });
  };
  bot._client.on("sound_effect", (packet: { x: number; y: number; z: number; volume?: number; soundCategory?: string | number }) => {
    // Positions arrive in eighths of a block. Category "neutral" (6) is vanilla's SoundSource.NEUTRAL (passive/neutral animals).
    const pos = new Vec3(packet.x / 8, packet.y / 8, packet.z / 8);
    const isNeutralCreature = packet.soundCategory === "neutral" || packet.soundCategory === 6;
    hear(isNeutralCreature ? "creature" : "sound", pos, Math.min(1, (packet.volume ?? 1) * SOUND_SCALE));
    if (isNeutralCreature) hearCreatureDirection(pos, packet.volume ?? 1);
    const isPlayerSound = packet.soundCategory === "players" || packet.soundCategory === 7 || packet.soundCategory === "player";
    if (isPlayerSound) {
      const now = Date.now();
      const eatingPeer = Object.values(bot.entities ?? {}).find((e) => {
        if (!e || e === bot.entity || e.type !== "player") return false;
        if (e.position.distanceTo(pos) > 2.0 || e.position.distanceTo(me()) > EARSHOT_BLOCKS) return false;
        const usingHand = (Number((e as unknown as { metadata?: unknown[] }).metadata?.[8] ?? 0) & 1) === 1;
        const held = e.heldItem?.name ?? "";
        return usingHand || (held.length > 0 && Boolean(bot.registry?.foodsByName?.[held]));
      });
      if (eatingPeer) relievePeerEating(eatingPeer.id, now);
    }
  });
  bot._client.on("entity_sound_effect", (packet: { entityId: number; volume?: number; soundCategory?: string | number }) => {
    const e = bot.entities?.[packet.entityId];
    if (!e || e === bot.entity) return;
    const isNeutralCreature = packet.soundCategory === "neutral" || packet.soundCategory === 6;
    if (isNeutralCreature) {
      hear("creature", e.position.clone(), Math.min(1, (packet.volume ?? 1) * SOUND_SCALE));
      hearCreatureDirection(e.position.clone(), packet.volume ?? 1);
      return;
    }
    if (e.type === "player" && e.position.distanceTo(me()) <= EARSHOT_BLOCKS) {
      const held = e.heldItem?.name ?? "";
      if (held.length > 0 && Boolean(bot.registry?.foodsByName?.[held])) {
        relievePeerEating(e.id, Date.now());
      }
    }
  });
  bot.on("entityUpdate", (e) => {
    if (!e || e === bot.entity || e.type !== "player" || e.position.distanceTo(me()) > 16) return;
    const held = e.heldItem?.name ?? "";
    const usingHand = (Number((e as unknown as { metadata?: unknown[] }).metadata?.[8] ?? 0) & 1) === 1;
    if (usingHand && held.length > 0 && Boolean(bot.registry?.foodsByName?.[held]) && isEntitySeenNow(bot, e)) {
      relievePeerEating(e.id, Date.now());
    }
  });
  bot.on("entitySpawn", (e) => {
    if (e.name === "lightning_bolt") hear("thunder", e.position.clone());
  });
  // A projectile appearing. Its speed is read from the server's own packet: on 1.21.11 Mineflayer
  // divides it by 8000 (the old packet's scale), so every arrow looked as if it were standing still.
  // (This runs after Mineflayer's own handler, so the entity is already known.)
  bot._client.on("spawn_entity", (packet: { entityId: number; velocity?: { x: number; y: number; z: number } }) => {
    const e = bot.entities[packet.entityId];
    if (!e || e.type !== "projectile") return;
    hear("shot", e.position.clone());
    const velocity = packet.velocity ?? e.velocity;
    if (headingFor(e.position, velocity, me().offset(0, 1, 0))) incoming.push({ id: e.id, position: e.position.clone(), at: Date.now() });
  });
  bot.on("entitySwingArm", (e) => {
    if (e && e !== bot.entity && e.type === "player") {
      peerSwings.set(e.id, Date.now());
    }
  });
  bot.on("entityEat", (e) => {
    if (e && e !== bot.entity && e.type === "player") {
      relievePeerEating(e.id, Date.now());
    }
  });
  bot.on("soundEffectHeard", (soundName: string, position: Vec3) => {
    if (!/(?:^|[._])(?:eat|burp)(?:$|[._])/.test(soundName)) return;
    const now = Date.now();
    const peer = Object.values(bot.entities ?? {}).find(
      (e) => e && e !== bot.entity && e.type === "player" && e.position.distanceTo(position) <= 2.2,
    );
    if (peer) relievePeerEating(peer.id, now);
  });
  bot.on("entityHurt", (e) => {
    if (e !== bot.entity) {
      hear("hurt", e.position.clone());
      if (e.type === "player" && e.position.distanceTo(me()) <= 16 && isEntitySeenNow(bot, e)) {
        const now = Date.now();
        const prev = peerTraumas.get(e.id);
        const decayed = prev ? prev.level * 0.5 ** ((now - prev.at) / KEEP_MS.peerTraumaHalfLife) : 0;
        peerTraumas.set(e.id, { level: Math.min(1, decayed + 0.45), at: now });

        // Vicarious hazard attribution: did our eyes see the peer standing on/touching a hazard block or struck by a mob?
        const actor = e.username ?? `entity:${e.id}`;
        let cueKey: string | null = null;
        if (bot.blockAt) {
          const pf = e.position.floored();
          const candidates = [
            pf,
            pf.offset(0, -1, 0),
            pf.offset(1, 0, 0),
            pf.offset(-1, 0, 0),
            pf.offset(0, 0, 1),
            pf.offset(0, 0, -1),
          ];
          const contactHazards = new Set(["cactus", "magma_block", "sweet_berry_bush", "fire", "soul_fire", "lava", "campfire", "wither_rose"]);
          for (const cp of candidates) {
            const bn = bot.blockAt(cp)?.name;
            if (bn && contactHazards.has(bn) && e.position.distanceTo(cp.offset(0.5, 0.5, 0.5)) <= 1.45) {
              cueKey = `block:${bn}`;
              break;
            }
          }
        }
        if (!cueKey) {
          const attacker = Object.values(bot.entities ?? {}).find(
            (m) => m && m !== bot.entity && m !== e && m.type !== "player" && m.name !== "item" && m.position.distanceTo(e.position) <= 3.5,
          );
          if (attacker?.name) cueKey = `kind:${attacker.name}`;
        }
        if (cueKey) {
          peerHarmsLog.push({
            actor,
            cueKey,
            size: 0.6,
            what: `saw ${actor} hurt by ${cueKey.slice(cueKey.indexOf(":") + 1)}`,
            at: now,
          });
        }
      }
    }
  });
  bot.on("blockUpdate", (before, after) => {
    if (!before || !after) return;
    const dist = after.position.distanceTo(me());
    // Mirror-System action inversion: attribute nearby visible block breaks/placements to a seen peer within reach!
    if (dist <= 14 && before.name !== after.name) {
      const now = Date.now();
      const actingPeer = Object.values(bot.entities ?? {}).find(
        (p) =>
          p &&
          p !== bot.entity &&
          p.type === "player" &&
          p.username &&
          p.position.distanceTo(after.position.offset(0.5, 0.5, 0.5)) <= 5.2 &&
          p.position.distanceTo(me()) > 1.2 &&
          isEntitySeenNow(bot, p) &&
          now - (peerSwings.get(p.id) ?? 0) <= 2_500,
      );
      if (actingPeer?.username) {
        const isAirAfter = after.name === "air" || after.name === "cave_air";
        const isAirBefore = before.name === "air" || before.name === "cave_air" || before.name === "short_grass";
        if (isAirAfter && !isAirBefore) {
          const dropGuess = before.name === "stone" ? "cobblestone" : before.name === "coal_ore" ? "coal" : before.name;
          peerActionsLog.push({
            actor: actingPeer.username,
            skill: "harvest",
            targetKind: before.name,
            doneWhen: `carrying 1 ${dropGuess}`,
            at: now,
          });
        } else if (isAirBefore && !isAirAfter) {
          const isFixture =
            after.name === "crafting_table" ||
            after.name === "furnace" ||
            after.name === "campfire" ||
            after.name === "soul_campfire" ||
            after.name === "chest" ||
            after.name === "torch" ||
            after.name.endsWith("_bed");
          peerActionsLog.push({
            actor: actingPeer.username,
            skill: isFixture ? "place_fixture" : "place_block",
            targetKind: after.name,
            doneWhen: `within 3 of ${after.name}`,
            at: now,
          });
        }
      }
    }
    // Opportunistic vanilla spoor: when a sheep eats `grass_block`, vanilla updates it to `dirt` with open air/grass above.
    if (before.name === "grass_block" && after.name === "dirt" && dist <= SPOOR_SCAN_BLOCKS) {
      const above = bot.blockAt?.(after.position.offset(0, 1, 0));
      const openAbove = !above || above.name === "air" || above.name === "short_grass" || above.name === "tall_grass" || above.name === "fern";
      const playerNear = Object.values(bot.entities ?? {}).some(
        (e) => e && e.type === "player" && e.position.distanceTo(after.position) <= 4.5,
      );
      if (openAbove && !playerNear) {
        grazedTraces.push({ kind: "grazed_grass", item: null, position: after.position.clone(), at: Date.now() });
      }
    }
    if (dist > CHANGED_WITHIN) return;
    const swung = OPENS.test(after.name) && before.name === after.name && before.getProperties().open !== after.getProperties().open;
    if (swung) hear("door", after.position.offset(0.5, 0.5, 0.5));
    if (swung || (before.boundingBox === "block") !== (after.boundingBox === "block")) changed.push({ position: after.position.clone(), at: Date.now() });
  });
  const forget = () => {
    tracks.clear();
    seenTracks.clear();
    heard = [];
    creatureCues = [];
    grazedTraces = [];
    investigatedSpots.length = 0;
    investigatedEntities.clear();
    changed = [];
    incoming = [];
  };
  bot.on("entityDead", (e) => {
    seenTracks.delete(e.id);
    if (e && e !== bot.entity && e.type !== "player" && e.name && e.position.distanceTo(me()) <= 14) {
      const now = Date.now();
      const hunterPeer = Object.values(bot.entities ?? {}).find(
        (p) => p && p !== bot.entity && p.type === "player" && p.username && p.position.distanceTo(e.position) <= 4.5 && isEntitySeenNow(bot, p),
      );
      if (hunterPeer?.username) {
        peerActionsLog.push({ actor: hunterPeer.username, skill: "attack", targetKind: e.name, doneWhen: `not sees ${e.name}`, at: now });
      }
    }
  });
  bot.on("death", forget);
  bot.on("forcedMove", () => {
    tracks.clear();
    seenTracks.clear();
    creatureCues = [];
    grazedTraces = [];
  });

  const wasSpotChecked = (pos: Vec3, now: number) =>
    investigatedSpots.some((s) => now - s.at <= KEEP_MS.investigated && s.pos.distanceTo(pos) <= 3.5);

  return {
    closing: (id) => Math.round((tracks.get(id)?.closing ?? 0) * 10) / 10 || 0,
    speed: (id) => Math.round((tracks.get(id)?.speed ?? 0) * 10) / 10,
    appearedAt: (id) => tracks.get(id)?.appeared ?? null,
    startedMovingAt: (id) => tracks.get(id)?.started ?? null,
    appearedOthers: (now) =>
      Object.values(bot.entities).flatMap((e) => {
        const appeared = tracks.get(e.id)?.appeared;
        return e.type === "other" && !NOT_THINGS.has(e.name ?? "") && appeared !== undefined && now - appeared <= JUST_APPEARED_MS ? [{ id: e.id, position: e.position.clone() }] : [];
      }),
    incoming: (now) => incoming.filter((p) => now - p.at <= KEEP_MS.incoming),
    changed: (now) => changed.filter((c) => now - c.at <= KEEP_MS.changed),
    heard: (now) => heard.filter((h) => now - h.at <= KEEP_MS.heard),
    spoken: (now) => spoken.filter((s) => now - s.at <= KEEP_MS.spoken),
    creatureSounds: (now) => creatureCues.filter((c) => now - c.at <= KEEP_MS.creatureEar),
    pursuitOf: (id, now) => {
      const st = seenTracks.get(id);
      return st && now - st.lastSeenAt <= KEEP_MS.pursuit ? st : null;
    },
    recentTracks: (now) =>
      [...seenTracks.values()].filter((st) => now - st.lastSeenAt <= KEEP_MS.pursuit && (investigatedEntities.get(st.id) ?? -Infinity) < st.lastSeenAt),
    spoor: (now) => {
      const drops: SpoorTrace[] = [];
      for (const e of Object.values(bot.entities ?? {})) {
        if (!e || e === bot.entity || e.isValid === false) continue;
        if (e.position.distanceTo(me()) > SPOOR_SCAN_BLOCKS) continue;
        const item = droppedItemNameOf(e);
        if (!isAnimalSpoorItem(item)) continue;
        if (!isEntitySeenNow(bot, e) || wasSpotChecked(e.position, now)) continue;
        drops.push({ kind: "animal_drop", item, position: e.position.clone(), at: now });
      }
      const grazed = grazedTraces.filter((g) => {
        if (now - g.at > KEEP_MS.grazedSpoor || g.position.distanceTo(me()) > SPOOR_SCAN_BLOCKS || wasSpotChecked(g.position, now)) {
          return false;
        }
        const curAbove = bot.blockAt?.(g.position.offset(0, 1, 0));
        return !curAbove || curAbove.name === "air" || curAbove.name === "short_grass" || curAbove.name === "tall_grass" || curAbove.name === "fern";
      });
      return [...drops, ...grazed];
    },
    markInvestigated(spotOrEntity, now = Date.now()) {
      if (typeof spotOrEntity === "number") {
        investigatedEntities.set(spotOrEntity, now);
      } else {
        investigatedSpots.push({ pos: spotOrEntity.clone(), at: now });
      }
    },
    wasInvestigated(spotOrEntity, now = Date.now()) {
      if (typeof spotOrEntity === "number") {
        const at = investigatedEntities.get(spotOrEntity);
        return at !== undefined && now - at <= KEEP_MS.investigated;
      }
      return wasSpotChecked(spotOrEntity, now);
    },
    peerTrauma(entityId, now) {
      const rec = peerTraumas.get(entityId);
      if (!rec) return 0;
      const val = rec.level * 0.5 ** (Math.max(0, now - rec.at) / KEEP_MS.peerTraumaHalfLife);
      return val < 0.03 ? 0 : Math.round(val * 1000) / 1000;
    },
    peerActions: (now) => peerActionsLog.filter((a) => now - a.at <= KEEP_MS.peerActions),
    peerHarms: (now) => peerHarmsLog.filter((h) => now - h.at <= KEEP_MS.peerHarms),
  };
}

/** Whether something at `from` moving with `velocity` is heading for `target`: moving toward it, on a path that passes close. */
export function headingFor(from: Vec3, velocity: { x: number; y: number; z: number }, target: Vec3): boolean {
  const speed = Math.hypot(velocity.x, velocity.y, velocity.z);
  if (speed < 0.05) return false;
  const to = target.minus(from);
  const along = (to.x * velocity.x + to.y * velocity.y + to.z * velocity.z) / speed;
  if (along <= 0) return false;
  const miss = Math.sqrt(Math.max(0, to.x * to.x + to.y * to.y + to.z * to.z - along * along));
  return miss <= PASSES_WITHIN;
}
