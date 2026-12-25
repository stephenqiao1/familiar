import type { LanguageReading, MeaningFrame, State, Workspace } from "@familiar/contracts";
import type { MapStore } from "@familiar/memory";
import { INNATE_BAD_FOODS, type MinecraftStateData, type Nearby, type Sighted } from "@familiar/minecraft";
import type { BondStore } from "@familiar/neuromodulators";
import {
  formatDisplacedOffset,
  spokenName,
  type BrocaPeer,
  type DisplacedSpeechPlan,
  type HeardUtteranceInput,
  type LanguageInput,
  type LanguageRegionOptions,
  type PerceivedReferent,
} from "@familiar/region-language";
import { asleep } from "./focus.js";
import { cellKey } from "./place.js";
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

export interface PlayerLanguageExtras {
  map?: Pick<MapStore, "cells" | "seenIn">;
  /** Timestamp of the most recent body `speak` event (including `alongside` head-channel speech). */
  lastSpokeAt?: () => number;
  /** The things this bot lacks with no way known to get them: said to campmates ("need <thing>"). How one is got is never said. */
  toAskFor?: () => string[];
}

/** A need is said to campmates trusted this far. */
const NEED_TRUST = 0.35;

function approxPeerWorldOrigin(
  d: MinecraftStateData,
  peer: MinecraftStateData["nearby"]["players"][number] | undefined,
): { x: number; z: number } {
  const selfPos = d.self.position;
  if (!peer) return { x: selfPos.x, z: selfPos.z };
  if (peer.seen === false && peer.lastSeen?.at) {
    return { x: peer.lastSeen.at.x, z: peer.lastSeen.at.z };
  }
  const s = sightedOf(peer);
  const headingDeg = (((d.self.gaze?.yaw ?? 0) + s.bearing.angle) % 360 + 360) % 360;
  const rad = (headingDeg * Math.PI) / 180;
  // yaw 0 = north (-z), 90 = west (-x), 180 = south (+z), 270 = east (+x)
  return {
    x: Math.round(selfPos.x - Math.sin(rad) * peer.dist),
    z: Math.round(selfPos.z - Math.cos(rad) * peer.dist),
  };
}

/** Every displaced report worth making now, the first to be said first (Broca says the first it has not yet said). */
function chooseDisplacedReports(
  d: MinecraftStateData,
  bonds: BondStore | undefined,
  extras: PlayerLanguageExtras,
  hearers: readonly BrocaPeer[],
  now: number,
): DisplacedSpeechPlan[] {
  // A thing lacked with no way known to get it is said, once to each gathering of trusted campmates within earshot.
  const to = hearers.filter((p) => p.trust >= NEED_TRUST).map((p) => p.name).sort().join(",");
  const needs: DisplacedSpeechPlan[] = to
    ? (extras.toAskFor?.() ?? []).map((item) => ({
        key: `ask:${item}>${to}`,
        words: ["need", spokenName(item)],
        speechAct: "request" as const,
        reason: `tell ${to} that ${item} is needed`,
      }))
    : [];
  return [...needs, ...[chooseDisplacedReport(d, bonds, extras.map, now)].flatMap((r) => r ?? [])];
}

function chooseDisplacedReport(
  d: MinecraftStateData,
  bonds: BondStore | undefined,
  map: PlayerLanguageExtras["map"],
  now: number,
): DisplacedSpeechPlan | null {
  // 1. Third-party reputation gossip at the hearth (indirect reciprocity: "<peer> broke/kept word").
  if (bonds) {
    const recent = bonds.recentVerdicts(now - 180_000);
    if (recent.length > 0) {
      const latest = recent[recent.length - 1]!;
      const isRule = latest.verdict === "broke_rule" || latest.verdict === "restored_rule";
      const verb = latest.verdict === "kept_word" || latest.verdict === "restored_rule" ? "kept" : "broke";
      const domain = isRule ? "rule" : "word";
      return {
        key: `verdict:${latest.subject.toLowerCase()}:${latest.verdict}`,
        words: [latest.subject.toLowerCase(), verb, domain],
        speechAct: "verdict",
        reason: `share reputation verdict (${latest.subject} ${verb} ${domain})`,
      };
    }
  }

  // 2. Displaced spatial warning or resource report from explored distant map cells (> 25m away).
  if (map) {
    const selfPos = d.self.position;
    for (const c of map.cells()) {
      const dx = c.spot.x - selfPos.x;
      const dz = c.spot.z - selfPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 25 || dist > 300) continue;
      const offsetWords = formatDisplacedOffset({ dx, dz });
      if (offsetWords.length === 0) continue;

      if ((c.led?.harm ?? 0) >= 0.5 && c.visits > 0) {
        const seen = map.seenIn(c.key, now);
        const hazardKind = Object.keys(seen).find((k) => k === "lava" || COMMON_HOSTILES.has(k)) ?? "lava";
        return {
          key: `warn:${c.key}:${hazardKind}`,
          words: ["danger", hazardKind.replace(/_ore$/, ""), ...offsetWords],
          speechAct: "warn",
          reason: `warn peers of distant ${hazardKind} at ${c.key}`,
        };
      }

      const seen = map.seenIn(c.key, now);
      const scarce = Object.keys(seen).find(
        (k) =>
          (k === "obsidian" || k === "iron_ore" || k === "diamond_ore" || k === "flint" || k === "nautilus_shell") &&
          (seen[k] ?? 0) > 0,
      );
      if (scarce && c.visits > 0) {
        return {
          key: `inform:${c.key}:${scarce}`,
          words: ["find", scarce.replace(/_ore$/, ""), ...offsetWords],
          speechAct: "inform",
          reason: `inform peers of distant ${scarce} at ${c.key}`,
        };
      }
    }
  }

  return null;
}

/**
 * Integrates comprehended displaced `MeaningFrame`s (from speech OR carved signs) into:
 *   - `MapStore.noteReport` (trust-weighted spatial hazard & resource priors),
 *   - `BondStore.recordPromise` (future commitments `"later share ..."`), and
 *   - `BondStore.applyGossip` (third-party indirect reciprocity `"<peer> kept/broke word"`).
 */
export function integrateComprehendedClaims(
  frames: readonly MeaningFrame[],
  context: {
    dimension: string;
    selfY: number;
    selfName: string;
    bonds?: BondStore;
    map?: Pick<MapStore, "noteReport">;
    promiseWindowMs?: number;
  },
  processedKeys?: Set<string>,
): void {
  const { dimension, selfY, selfName, bonds, map, promiseWindowMs = 120_000 } = context;
  for (const f of frames) {
    const dedup = `${f.speaker}@${f.at}:${f.words.join("_")}`;
    if (processedKeys?.has(dedup)) continue;
    processedKeys?.add(dedup);

    const speakerTrust =
      f.medium === "inscribed"
        ? bonds
          ? Math.max(0.45, bonds.trustOf(f.speaker, f.at))
          : 0.55
        : bonds
          ? bonds.trustOf(f.speaker, f.at)
          : 0.5;

    if (f.speechAct === "verdict" && f.subjectPeer && f.reputationVerdict && bonds) {
      bonds.applyGossip(f.speaker, f.subjectPeer, f.reputationVerdict, f.at);
      continue;
    }

    if (f.speechAct === "promise" && bonds) {
      bonds.recordPromise({
        promisor: f.speaker,
        promisee: selfName,
        topic: f.referent ?? "share",
        ...(f.worldPos ? { where: f.worldPos } : {}),
        createdAt: f.at,
        dueAt: f.at + promiseWindowMs,
      });
    }

    if (f.worldPos && f.referent && map?.noteReport) {
      const sign: "harm" | "good" | null =
        f.speechAct === "warn" ? "harm" : f.speechAct === "inform" || f.speechAct === "direct" ? "good" : null;
      if (sign) {
        const spot = { x: f.worldPos.x, y: selfY, z: f.worldPos.z };
        const key = cellKey(dimension, spot);
        map.noteReport(
          key,
          spot,
          {
            kind: f.referent,
            sign,
            informant: f.speaker,
            trust: speakerTrust,
            at: f.at,
          },
        );
      }
    }
  }
}

/**
 * Translates Minecraft world state + `BondStore` into `@familiar/region-language` inputs each tick,
 * strictly enforcing embodied visual (`isPerceived`) and auditory (`<= 24` block earshot) boundaries,
 * and unifying spoken utterances with visually perceived carved signs (`d.nearby.signs`).
 */
export function playerLanguage(
  bonds?: BondStore,
  selfName?: string,
  extras: PlayerLanguageExtras = {},
): Pick<LanguageRegionOptions, "read" | "quiet"> {
  // No referents, reputation reports or warnings need assembling without
  // speech, writing or listeners. Still settle the last outgoing utterance.
  const alone: LanguageInput = {
    utterances: [],
    ...(extras.lastSpokeAt ? { didSpeak(sinceMs: number) {
      const t = extras.lastSpokeAt!();
      return t >= sinceMs ? t : false;
    } } : {}),
  };
  return {
    quiet(ws) {
      const nearby = minecraftDataOf(ws.state)?.nearby;
      return nearby && !nearby.players.length && !nearby.spoken?.length && !nearby.signs?.length ? alone : null;
    },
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
        return perceivedPlayers.find((p) => p.id === targetId)?.type ?? null;
      };

      const spokenUtterances: HeardUtteranceInput[] = spoken.map((u) => {
        const pointingAtKind = resolvePointedKind(u.pointingAt);
        const speakerEnt = d.nearby.players.find((p) => peerNameOf(p) === u.speaker);
        return {
          speaker: u.speaker,
          text: u.text,
          pointingAt: pointingAtKind ? u.pointingAt : null,
          pointingAtKind,
          speakerTrust: bonds ? bonds.get(u.speaker, now).trust : 0.5,
          at: u.at,
          originPos: approxPeerWorldOrigin(d, speakerEnt),
          medium: "spoken",
        };
      });

      const signUtterances: HeardUtteranceInput[] = (d.nearby.signs ?? []).map((s) => {
        const firstWord = s.text.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
        const knownPeer = bonds
          ? Object.keys(bonds.entries()).find((k) => k.toLowerCase() === firstWord)
          : undefined;
        const author = knownPeer ?? `sign:${s.id}`;
        return {
          speaker: author,
          text: s.text,
          pointingAt: null,
          pointingAtKind: null,
          speakerTrust: knownPeer && bonds ? bonds.trustOf(knownPeer, now) : 0.55,
          at: now,
          originPos: { x: s.position.x, z: s.position.z },
          medium: "inscribed",
        };
      });

      const utterances: HeardUtteranceInput[] = [...spokenUtterances, ...signUtterances];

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

      const displacedReport = chooseDisplacedReports(d, bonds, extras, peers, now);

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
        ...(displacedReport.length ? { displacedReport } : {}),
        ...(alone.didSpeak ? { didSpeak: alone.didSpeak } : {}),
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
