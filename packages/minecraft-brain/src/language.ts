import type { LanguageReading, State, Workspace } from "@familiar/contracts";
import { INNATE_BAD_FOODS, type MinecraftStateData, type Nearby, type Sighted } from "@familiar/minecraft";
import type { BondStore } from "@familiar/neuromodulators";
import type {
  BrocaPeer,
  HeardUtteranceInput,
  LanguageInput,
  LanguageRegionOptions,
  PerceivedReferent,
} from "@familiar/region-language";
import { asleep } from "./focus.js";
import { isPerceived, minecraftDataOf, sightedOf } from "./read-state.js";

const EARSHOT_BLOCKS = 24;
const THREAT_WARN_DIST = 18;
const SURPLUS_FOOD_MIN = 3;

const COMMON_HOSTILES = new Set([
  "zombie",
  "zombie_villager",
  "husk",
  "drowned",
  "skeleton",
  "stray",
  "bogged",
  "wither_skeleton",
  "creeper",
  "spider",
  "cave_spider",
  "enderman",
  "witch",
  "pillager",
  "vindicator",
  "evoker",
  "ravager",
  "vex",
  "phantom",
  "slime",
  "magma_cube",
  "blaze",
  "ghast",
  "piglin_brute",
  "hoglin",
  "zoglin",
  "breeze",
  "warden",
  "silverfish",
  "endermite",
  "guardian",
  "elder_guardian",
  "shulker",
]);

const BAD_FOOD_SET = new Set<string>([...INNATE_BAD_FOODS, "chicken"]);

const SAFE_FOODS = new Set<string>([
  "bread",
  "cooked_beef",
  "cooked_porkchop",
  "cooked_mutton",
  "cooked_chicken",
  "cooked_rabbit",
  "cooked_cod",
  "cooked_salmon",
  "apple",
  "golden_apple",
  "enchanted_golden_apple",
  "baked_potato",
  "carrot",
  "golden_carrot",
  "melon_slice",
  "sweet_berries",
  "glow_berries",
  "pumpkin_pie",
  "mushroom_stew",
  "rabbit_stew",
  "beetroot_soup",
  "beetroot",
  "dried_kelp",
  "cookie",
  "honey_bottle",
  "beef",
  "porkchop",
  "mutton",
  "rabbit",
  "cod",
  "salmon",
  "tropical_fish",
  "potato",
]);

type CardinalDirection = "north" | "south" | "east" | "west";

function peerNameOf(p: MinecraftStateData["nearby"]["players"][number]): string {
  return p.name ?? p.id;
}

function isHostileMob(m: MinecraftStateData["nearby"]["mobs"][number]): boolean {
  if (typeof m.hostile === "boolean") return m.hostile;
  return COMMON_HOSTILES.has(m.type);
}

function parsePosCoords(id: string): { x: number; y: number; z: number } | null {
  if (!id.startsWith("pos:")) return null;
  const parts = id.slice(4).split(",").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  return { x: parts[0]!, y: parts[1]!, z: parts[2]! };
}

function directionFromDelta(dx: number, dz: number): CardinalDirection | null {
  if (dx === 0 && dz === 0) return null;
  // In Minecraft coordinates: -z is north, +z is south, +x is east, -x is west.
  if (Math.abs(dz) >= Math.abs(dx)) {
    return dz < 0 ? "north" : "south";
  }
  return dx > 0 ? "east" : "west";
}

function cardinalDirectionOf(
  d: MinecraftStateData,
  thing: Nearby & Partial<Sighted> & { position?: { x: number; y?: number; z: number } },
): CardinalDirection {
  const selfPos = d.self.position;
  const explicitPos = thing.position ?? parsePosCoords(thing.id) ?? (thing.seen === false ? thing.lastSeen?.at : undefined);
  if (explicitPos) {
    const dir = directionFromDelta(explicitPos.x - selfPos.x, explicitPos.z - selfPos.z);
    if (dir) return dir;
  }

  // `gaze.yaw` is compass heading in degrees (0 north, 90 west, 180 south, 270 east)
  // and `bearing.angle` is degrees left (+) / right (-) of the bot's gaze.
  const s = sightedOf(thing);
  const heading = (((d.self.gaze?.yaw ?? 0) + s.bearing.angle) % 360 + 360) % 360;
  if (heading < 45 || heading >= 315) return "north";
  if (heading < 135) return "west";
  if (heading < 225) return "south";
  return "east";
}

function surplusFoodOf(self: MinecraftStateData["self"]): { kind: string; count: number } | null {
  if (self.foodItems === 0 && self.badFoodItems > 0) return null;
  let best: { kind: string; count: number } | null = null;
  for (const [rawName, count] of Object.entries(self.inventory)) {
    const kind = rawName.replace(/^minecraft:/, "");
    if (count < SURPLUS_FOOD_MIN) continue;
    if (BAD_FOOD_SET.has(kind) || !SAFE_FOODS.has(kind)) continue;
    if (!best || count > best.count) {
      best = { kind, count };
    }
  }
  return best;
}

/**
 * Translates Minecraft world state + `BondStore` into `@familiar/region-language` inputs each tick,
 * strictly enforcing embodied visual (`isPerceived`) and auditory (`<= 24` block earshot) boundaries.
 */
export function playerLanguage(bonds?: BondStore, selfName?: string): Pick<LanguageRegionOptions, "read"> {
  return {
    read(ws: Workspace): LanguageInput | null {
      const d = minecraftDataOf(ws.state);
      if (!d) return null;

      const now = ws.state.timestamp;
      const spoken = d.nearby.spoken ?? [];

      const perceivedBlocks = d.nearby.blocks.filter(isPerceived);
      const perceivedMobs = d.nearby.mobs.filter(isPerceived);
      const perceivedPlayers = d.nearby.players.filter(isPerceived);
      const earshotPlayers = d.nearby.players.filter(
        (p) => p.dist <= EARSHOT_BLOCKS && (isPerceived(p) || spoken.some((u) => u.speaker === peerNameOf(p))),
      );

      const resolvePointedKind = (targetId: string | null): string | null => {
        if (!targetId || targetId === "self") return null;
        const block = perceivedBlocks.find((b) => b.id === targetId);
        if (block) return block.type;
        const mob = perceivedMobs.find((m) => m.id === targetId);
        if (mob) return mob.type;
        if (perceivedPlayers.some((p) => p.id === targetId)) return "player";
        return null;
      };

      const utterances: HeardUtteranceInput[] = spoken.map((u) => {
        const pointingAtKind = resolvePointedKind(u.pointingAt);
        return {
          speaker: u.speaker,
          text: u.text,
          pointingAt: pointingAtKind ? u.pointingAt : null,
          pointingAtKind,
          speakerTrust: bonds ? bonds.get(u.speaker, now).trust : 0.5,
          at: u.at,
        };
      });

      const perceived: PerceivedReferent[] = [
        ...perceivedBlocks.map((b) => ({ id: b.id, kind: b.type, dist: b.dist })),
        ...perceivedMobs.map((m) => ({ id: m.id, kind: m.type, dist: m.dist })),
      ].sort((a, b) => a.dist - b.dist);

      const peers: BrocaPeer[] = earshotPlayers.map((p) => {
        const name = peerNameOf(p);
        return {
          name,
          dist: p.dist,
          trust: bonds ? bonds.get(name, now).trust : 0.5,
        };
      });
      const peersInEarshot = peers.length;

      const myFocus = d.self.gaze.id ?? ws.attended?.id ?? null;
      let sharedTarget: string | null = null;
      let sharedKind: string | null = null;
      if (myFocus && perceivedPlayers.some((p) => p.lookingAt === myFocus)) {
        const focusKind =
          perceivedBlocks.find((b) => b.id === myFocus)?.type ??
          perceivedMobs.find((m) => m.id === myFocus)?.type ??
          null;
        if (focusKind) {
          sharedTarget = myFocus;
          sharedKind = focusKind;
        }
      }

      const closestThreat = [...perceivedMobs]
        .filter((m) => isHostileMob(m) && m.dist <= THREAT_WARN_DIST)
        .sort((a, b) => a.dist - b.dist)[0];
      const threat = closestThreat
        ? {
            id: closestThreat.id,
            kind: closestThreat.type,
            direction: cardinalDirectionOf(d, closestThreat),
          }
        : null;

      const surplusFood = surplusFoodOf(d.self);

      const watchKinds = new Set([...(ws.goal?.watchFor ?? []), ...(ws.frontopolar?.watchFor ?? [])]);
      const spottedCandidate =
        watchKinds.size > 0
          ? [...perceivedBlocks, ...perceivedMobs]
              .filter((t) => watchKinds.has(t.type))
              .sort((a, b) => a.dist - b.dist)[0]
          : undefined;
      const spottedWatch = spottedCandidate
        ? {
            id: spottedCandidate.id,
            kind: spottedCandidate.type,
            direction: cardinalDirectionOf(d, spottedCandidate),
          }
        : null;

      return {
        ...(selfName ? { selfName } : {}),
        peersInEarshot,
        peers,
        utterances,
        perceived,
        sharedTarget,
        sharedKind,
        asleep: asleep(ws),
        fleeing: ws.current?.skill === "flee" || ws.goal?.protected === true,
        threat,
        surplusFood,
        spottedWatch,
      };
    },
  };
}

/** Attaches compact language comprehension & inner-speech context onto a deciding layer's thalamic view. */
export function withLanguage(view: State, language: LanguageReading | null, strength: number): State {
  const data = minecraftDataOf(view);
  if (!data || !language || strength <= 0) return view;
  if (language.comprehended.length === 0 && !language.innerSpeech && !language.utterance) return view;

  const summary: Record<string, unknown> = {
    line: language.line,
    ...(language.innerSpeech ? { innerSpeech: language.innerSpeech } : {}),
    ...(language.comprehended.length
      ? {
          heard: language.comprehended.map((f) => {
            const ref = f.referent ? ` ${f.referent}` : "";
            const dir = f.direction ? ` (${f.direction})` : "";
            return `${f.speaker} [${f.speechAct}${ref}${dir}]: ${f.words.join(" ")}`;
          }),
        }
      : {}),
    ...(language.utterance ? { utterance: language.utterance.text } : {}),
  };
  return { ...view, data: { ...view.data, language: summary } };
}
