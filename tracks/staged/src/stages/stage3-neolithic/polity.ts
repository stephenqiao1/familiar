// Stage 3 Pillar 5: Permanent Villages, Exogram Property Norms, Restitution & Collective Infrastructure.
//   - Property Norms: Reads nearby `*_sign` exograms and `*_banner` markers within `6m` of containers and pens
//     to classify `"private"` (`"<owner> chest|house|pen"`) vs. `"communal"` (`"village granary|shared|common"`).
//   - Dispute Resolution: Taking from another peer's private chest or killing their penned livestock records a
//     rule violation in `Bonds` (`recordRuleViolation`), emits spoken protest (`"<peer> broke rule"`, `"return <item>"`),
//     blocks ordinary trade with unrepentant violators, and restores trust (`"restored_rule"`) upon restitution!
//   - Collective Works (`maintain_village` skill): Coordinates shared perimeter palisade construction/repair,
//     interior night-spawn lighting (`blockLight >= 8`), trampled-farmland re-tilling, and grain capital storage.

import { definePlannedSkill, type Skill } from "@familiar/contracts";
import {
  carriedCount,
  doEquip,
  doPlace,
  doSpeak,
  doUseOnBlock,
  parseTarget,
  posId,
  scanBlocks,
  sleepFor,
  watched,
  type Block,
  type ExchangeCandidate,
  type InscriptionCandidate,
  type MinecraftCtx,
} from "@familiar/minecraft";
import type { BondStore } from "@familiar/neuromodulators";
import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";
import type { EconomyContext } from "../stage2-upper-paleolithic/economy.js";
import { compactAndStoreGrainCapital } from "./capital.js";
import { isHydratedSoilAt } from "./cultivate.js";

type InventoryItem = ReturnType<Bot["inventory"]["items"]>[number];

export type PropertyRegime =
  | { kind: "communal"; label: string }
  | { kind: "private"; owner: string; label: string }
  | { kind: "unmarked" };

export interface ObservedPropertyEvent {
  actor: string;
  action: "take_container" | "harm_livestock";
  pos: Vec3;
  item?: string;
}

export interface NormAuditResult {
  violated: boolean;
  owner?: string;
  protestUtterances: string[];
}

export interface PalisadeTile {
  pos: Vec3;
  kind: "wall" | "gate";
}

export interface VillagePalisadePlan {
  center: Vec3;
  radius: number;
  tiles: PalisadeTile[];
}

const COMMUNAL_KEYWORDS = ["village", "shared", "common", "communal", "granary", "plaza", "public"];
const PRIVATE_KEYWORDS = ["house", "home", "chest", "pen", "pasture", "private", "store", "cellar"];

function readSignLinesNear(bot: Bot, targetPos: Vec3, radius = 6): string[] {
  const texts: string[] = [];
  const bx = Math.floor(targetPos.x);
  const by = Math.floor(targetPos.y);
  const bz = Math.floor(targetPos.z);
  for (let dx = -radius; dx <= radius; dx++) {
    for (let dy = -2; dy <= 3; dy++) {
      for (let dz = -radius; dz <= radius; dz++) {
        const b = bot.blockAt(new Vec3(bx + dx, by + dy, bz + dz));
        if (!b || !b.name.endsWith("_sign")) continue;
        if (typeof b.getSignText === "function") {
          const pair = b.getSignText();
          const joined = [pair?.[0] ?? "", pair?.[1] ?? ""].join(" ").replace(/\s+/g, " ").trim().toLowerCase();
          if (joined) texts.push(joined);
        }
      }
    }
  }
  return texts;
}

/**
 * Inspects symbolic `*_sign` exograms within `6` blocks of `pos` to determine whether a chest, barrel,
 * decorated pot, or fenced pasture belongs to a named household (`private`) or the village (`communal`).
 */
export function classifyPropertyAt(bot: Bot, pos: Vec3): PropertyRegime {
  const signTexts = readSignLinesNear(bot, pos, 6);
  for (const text of signTexts) {
    if (COMMUNAL_KEYWORDS.some((kw) => text.includes(kw))) {
      return { kind: "communal", label: text };
    }
    const tokens = text.split(/[^a-z0-9_]+/).filter(Boolean);
    const kwIdx = tokens.findIndex((t) => PRIVATE_KEYWORDS.includes(t));
    if (kwIdx > 0) {
      const candidateOwner = tokens[kwIdx - 1]!;
      if (!COMMUNAL_KEYWORDS.includes(candidateOwner) && candidateOwner !== "keep" && candidateOwner !== "seed") {
        return { kind: "private", owner: candidateOwner, label: text };
      }
    }
  }
  return { kind: "unmarked" };
}

/**
 * Evaluates an observed peer interaction against exogram property markers (`classifyPropertyAt`),
 * recording a norm violation in `bonds` and producing spoken displaced-language protest phrases
 * (`"<actor> broke rule"`, `"return <item>"`) when a peer trespasses on private household property!
 */
export function evaluatePropertyNormAct(
  bot: Bot,
  bonds: BondStore,
  event: ObservedPropertyEvent,
  now = Date.now(),
): NormAuditResult {
  const regime = classifyPropertyAt(bot, event.pos);
  if (regime.kind !== "private") {
    return { violated: false, protestUtterances: [] };
  }
  const actorLower = event.actor.trim().toLowerCase();
  const ownerLower = regime.owner.trim().toLowerCase();
  if (!actorLower || actorLower === ownerLower) {
    return { violated: false, owner: regime.owner, protestUtterances: [] };
  }

  const topic = event.item ?? (event.action === "harm_livestock" ? "sheep" : "wheat");
  bonds.recordRuleViolation(event.actor, topic, regime.owner, now);

  return {
    violated: true,
    owner: regime.owner,
    protestUtterances: [`${actorLower} broke rule`, `return ${topic}`],
  };
}

/**
 * Returns `false` if `peer` has unresolved restitution obligations (`id.startsWith("restitution:") && status === "pending"`),
 * causing villagers to refuse ordinary cooperation/barter until restitution is paid!
 */
export function hasCleanNormStanding(bonds: BondStore, peer: string): boolean {
  const b = bonds.get(peer);
  return !(b.commitments ?? []).some((c) => c.id.startsWith("restitution:") && c.status === "pending");
}

/**
 * Stage 3 exchange & restitution selector:
 *   - Refuses ordinary mutualistic trade with peers who have unresolved `restitution:` obligations!
 */
export function selectStage3ExchangeCandidate(
  baseOffer: ExchangeCandidate | null,
  bonds: BondStore,
): ExchangeCandidate | null {
  if (!baseOffer) return null;
  if (!hasCleanNormStanding(bonds, baseOffer.partnerName)) {
    return null;
  }
  return baseOffer;
}

/** Stage 3 exogram inscription fallback: labels unmarked village storage or pasture pens when near camp! */
export function chooseStage3PropertyInscription(ec: EconomyContext): InscriptionCandidate | null {
  const storageNear = ec.data.nearby.blocks.find(
    (b) => (b.type === "barrel" || b.type === "chest" || b.type === "decorated_pot") && b.dist <= 6,
  );
  const alreadyLabeled = (ec.data.nearby.signs ?? []).some(
    (s) => s.dist <= 6 && (s.text.includes("chest") || s.text.includes("granary") || s.text.includes("house")),
  );
  if (storageNear && !alreadyLabeled) {
    const owner = ec.selfName.toLowerCase();
    return {
      text: `${owner} house ${owner} chest private store`,
      reason: `property marker for ${ec.selfName}`,
    };
  }
  return null;
}

/**
 * Generates a square perimeter palisade around `center` (`radius >= 7`) with 4 cardinal `*_fence_gate`s
 * so multi-agent villagers can patrol in and out while keeping ground hostiles outside!
 */
export function planVillagePalisade(center: Vec3, radius = 9): VillagePalisadePlan {
  const c = center.floored();
  const r = Math.max(6, Math.floor(radius));
  const tiles: PalisadeTile[] = [];

  for (let d = -r; d <= r; d++) {
    const ringCoords: [number, number][] = [
      [d, -r],
      [d, r],
      [-r, d],
      [r, d],
    ];
    for (const [dx, dz] of ringCoords) {
      // Avoid duplicate corners
      if ((dx === -r || dx === r) && (dz === -r || dz === r) && d !== dx) continue;
      const isCardinalGate = dx === 0 || dz === 0;
      tiles.push({
        pos: c.offset(dx, 1, dz),
        kind: isCardinalGate ? "gate" : "wall",
      });
    }
  }
  // Deduplicate corners cleanly
  const seen = new Set<string>();
  const uniqueTiles = tiles.filter((t) => {
    const k = `${t.pos.x},${t.pos.y},${t.pos.z}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  return { center: c, radius: r, tiles: uniqueTiles };
}

export function diffVillagePalisade(bot: Bot, plan: VillagePalisadePlan): PalisadeTile[] {
  return plan.tiles.filter((t) => {
    const b = bot.blockAt(t.pos);
    if (!b) return false;
    // Skip tiles intersecting an existing house wall/door/water!
    if (b.name === "water" || b.name.endsWith("_door")) return false;
    if (t.kind === "gate") return !b.name.endsWith("_fence_gate") && b.boundingBox !== "block";
    return !b.name.endsWith("_fence") && !b.name.endsWith("_wall") && b.boundingBox !== "block";
  });
}

/** Finds standable village interior tiles where `blockLight < minLight` (preventing night mob spawns inside the palisade). */
export function findDarkVillageSpots(bot: Bot, center: Vec3, radius = 8, minLight = 8): Vec3[] {
  const c = center.floored();
  const dark: Vec3[] = [];
  for (let dx = -radius; dx <= radius; dx += 4) {
    for (let dz = -radius; dz <= radius; dz += 4) {
      for (const dy of [1, 0, 2, -1]) {
        const pos = c.offset(dx, dy, dz);
        const floor = bot.blockAt(pos.offset(0, -1, 0));
        const air = bot.blockAt(pos);
        if (!floor || floor.boundingBox !== "block" || floor.name === "farmland" || floor.name === "water") continue;
        if (!air || air.name !== "air") continue;
        const blockLight = Number((air as Block & { light?: number }).light ?? 15);
        if (blockLight < minLight) {
          dark.push(pos);
        }
        break;
      }
    }
  }
  return dark;
}

/** Finds trampled dirt tiles sitting inside an active hydrated farmland plot (`>= 2` adjacent farmland neighbors). */
export function findTrampledFarmlandSpots(bot: Bot, center: Vec3, radius = 14): Vec3[] {
  const hits: Vec3[] = [];
  const dirts = scanBlocks(bot, (n) => n === "dirt" || n === "grass_block", radius, 48);
  const cardinals = [new Vec3(1, 0, 0), new Vec3(-1, 0, 0), new Vec3(0, 0, 1), new Vec3(0, 0, -1)];
  for (const pos of dirts) {
    if (bot.blockAt(pos.offset(0, 1, 0))?.name !== "air") continue;
    if (!isHydratedSoilAt(bot, pos)) continue;
    const adjFarmland = cardinals.filter((d) => bot.blockAt(pos.plus(d))?.name === "farmland").length;
    if (adjFarmland >= 2) {
      hits.push(pos);
    }
  }
  return hits.filter((p) => p.distanceTo(center) <= radius);
}

function carriedPalisadeWall(bot: Bot): InventoryItem | null {
  return (
    bot.inventory
      .items()
      .find((i) => i.count > 0 && (i.name.endsWith("_wall") || i.name.endsWith("_fence"))) ?? null
  );
}

function carriedGate(bot: Bot): InventoryItem | null {
  return bot.inventory.items().find((i) => i.count > 0 && i.name.endsWith("_fence_gate")) ?? null;
}

function carriedLight(bot: Bot): InventoryItem | null {
  return (
    bot.inventory
      .items()
      .find((i) => i.count > 0 && (i.name === "lantern" || i.name === "torch")) ?? null
  );
}

function carriedHoe(bot: Bot): InventoryItem | null {
  return bot.inventory.items().find((i) => i.count > 0 && i.name.endsWith("_hoe")) ?? null;
}

async function moveNearClear(ctx: MinecraftCtx, pos: Vec3, signal: AbortSignal): Promise<boolean> {
  const { bot } = ctx;
  const navSig = AbortSignal.any([signal, AbortSignal.timeout(3_000)]);
  if (bot.entity.position.floored().equals(pos)) {
    await ctx.locomotion.goTo(pos.offset(2, 0, 0), { range: 1 }, navSig).catch(() => {});
  }
  if (bot.entity.position.offset(0, 1.62, 0).distanceTo(pos.offset(0.5, 0.5, 0.5)) > 4.0) {
    await ctx.locomotion.goTo(pos, { range: 2 }, navSig).catch(() => {});
  }
  return (
    !bot.entity.position.floored().equals(pos) &&
    bot.entity.position.offset(0, 1.62, 0).distanceTo(pos.offset(0.5, 0.5, 0.5)) <= 4.5
  );
}

interface MaintainVillageWorkPlan {
  center: Vec3;
  trampledSpots: Vec3[];
  darkSpots: Vec3[];
  palisadeSpots: Array<{ kind: "wall" | "gate"; placePos: Vec3 }>;
  canCompactHay: boolean;
  canStoreInPot: boolean;
}

function findPlaceablePalisadePos(bot: Bot, tilePos: Vec3): Vec3 | null {
  for (const dy of [0, -1, 1]) {
    const cand = tilePos.offset(0, dy, 0);
    const below = bot.blockAt(cand.offset(0, -1, 0));
    const at = bot.blockAt(cand);
    if (below && below.boundingBox === "block" && at && at.name === "air") {
      return cand;
    }
  }
  return null;
}

function planMaintainVillage(ctx: MinecraftCtx, target: string | undefined): MaintainVillageWorkPlan | null {
  const { bot } = ctx;
  const parsed = target ? parseTarget(target) : null;
  const center =
    parsed?.kind === "pos"
      ? new Vec3(parsed.x, parsed.y, parsed.z).floored()
      : (ctx.base.camp ?? bot.entity.position).floored();

  const trampledSpots = carriedHoe(bot) !== null ? findTrampledFarmlandSpots(bot, center, 16) : [];
  const darkSpots = carriedLight(bot) !== null ? findDarkVillageSpots(bot, center, 8, 8) : [];

  const palisade = planVillagePalisade(center.offset(0, -1, 0), 9);
  const palisadeSpots: Array<{ kind: "wall" | "gate"; placePos: Vec3 }> = [];
  for (const tile of diffVillagePalisade(bot, palisade)) {
    const hasItem = tile.kind === "gate" ? carriedGate(bot) !== null : carriedPalisadeWall(bot) !== null;
    if (!hasItem) continue;
    const placePos = findPlaceablePalisadePos(bot, tile.pos);
    if (placePos) palisadeSpots.push({ kind: tile.kind, placePos });
  }

  const canCompactHay = carriedCount(bot, "wheat") >= 18 && Boolean(ctx.recipes?.has("hay_block"));
  const canStoreInPot = scanBlocks(bot, (n) => n === "decorated_pot", 14, 2).length > 0 && carriedCount(bot, "wheat") > 8;

  if (
    trampledSpots.length === 0 &&
    darkSpots.length === 0 &&
    palisadeSpots.length === 0 &&
    !canCompactHay &&
    !canStoreInPot
  ) {
    return null;
  }

  return { center, trampledSpots, darkSpots, palisadeSpots, canCompactHay, canStoreInPot };
}

/**
 * `maintain_village`: Collective Neolithic village defense, lighting, trampled-field repair & capital compaction skill.
 * Built with `definePlannedSkill` so `canRun` and `execute` share one planner (`planMaintainVillage`).
 */
export const maintainVillage: Skill<MinecraftCtx> = definePlannedSkill<MinecraftCtx, MaintainVillageWorkPlan>({
  name: "maintain_village",
  description:
    "Build or repair the shared village perimeter palisade, light dark interior spots to prevent night mob spawns, re-till trampled farmland, and compact/store surplus grain into hay bales and ceramic pots.",
  parts: ["legs", "hands", "head"],
  demanding: true,
  emptyReason: "no village palisade, lighting, farmland repair, or grain compaction needed/possible",

  plan: planMaintainVillage,

  async execute(ctx, work, _target, signal) {
    const { bot } = ctx;
    const center = work.center;

    let palisadePlaced = 0;
    let lightsPlaced = 0;
    let farmlandRepaired = 0;

    // 1. Repair trampled farmland rows first to protect growing crops!
    if (work.trampledSpots.length > 0 && carriedHoe(bot)) {
      for (const pos of work.trampledSpots.slice(0, 6)) {
        if (signal.aborted) return { status: "interrupted" };
        const soil = bot.blockAt(pos);
        const curHoe = carriedHoe(bot);
        if (!soil || !curHoe) break;
        if (!(await moveNearClear(ctx, pos, signal))) continue;
        if (bot.heldItem?.name !== curHoe.name) {
          await watched(bot, "equip", {}, () => doEquip(bot, curHoe), signal).catch(() => {});
        }
        await watched(bot, "use_on", { block: pos }, () => doUseOnBlock(bot, soil), signal).catch(() => {});
        await sleepFor(80, signal).catch(() => {});
        if (bot.blockAt(pos)?.name === "farmland") {
          farmlandRepaired++;
        }
      }
    }

    // 2. Light dark interior village spots (`blockLight < 8`) so night hostiles cannot spawn inside the perimeter!
    for (const lightPos of work.darkSpots.slice(0, 6)) {
      if (signal.aborted) return { status: "interrupted" };
      const lightItem = carriedLight(bot);
      if (!lightItem) break;
      const floor = bot.blockAt(lightPos.offset(0, -1, 0));
      if (!floor || floor.boundingBox !== "block") continue;
      if (!(await moveNearClear(ctx, lightPos, signal))) continue;
      try {
        if (bot.heldItem?.name !== lightItem.name) {
          await watched(bot, "equip", {}, () => doEquip(bot, lightItem), signal);
        }
        await watched(bot, "place_block", { block: lightPos }, () => doPlace(bot, floor, new Vec3(0, 1, 0)), signal);
        await sleepFor(70, signal).catch(() => {});
        lightsPlaced++;
      } catch {
        // Continue remaining dark spots
      }
    }

    // 3. Build or repair shared perimeter palisade segments (`*_wall` / `*_fence` + `*_fence_gate`)!
    for (const spot of work.palisadeSpots.slice(0, 16)) {
      if (signal.aborted) return { status: "interrupted" };
      const item = spot.kind === "gate" ? carriedGate(bot) : carriedPalisadeWall(bot);
      if (!item) continue;
      const support = bot.blockAt(spot.placePos.offset(0, -1, 0));
      const at = bot.blockAt(spot.placePos);
      if (!support || support.boundingBox !== "block" || !at || at.name !== "air") continue;
      if (!(await moveNearClear(ctx, spot.placePos, signal))) continue;
      try {
        if (bot.heldItem?.name !== item.name) {
          await watched(bot, "equip", {}, () => doEquip(bot, item), signal);
        }
        await watched(bot, "place_block", { block: spot.placePos }, () => doPlace(bot, support, new Vec3(0, 1, 0)), signal);
        await sleepFor(70, signal).catch(() => {});
        palisadePlaced++;
      } catch {
        // Continue perimeter
      }
    }

    // 4. Compact surplus wheat into `hay_block` bales and store grain into `decorated_pot` vessels!
    const { balesCrafted, potInserted } = await compactAndStoreGrainCapital(ctx, signal);

    if (palisadePlaced + lightsPlaced + farmlandRepaired + balesCrafted + potInserted === 0) {
      return { status: "failed", reason: "no village palisade, lighting, farmland repair, or grain compaction needed/possible" };
    }

    return {
      status: "done",
      aimedAt: posId(center),
      changes: {
        palisadePlaced,
        lightsPlaced,
        farmlandRepaired,
        balesCrafted,
        potInserted,
      },
    };
  },
});

/** Helper for speaking norm protest utterances via the single `doSpeak` doorway primitive. */
export async function protestPropertyViolation(
  bot: Bot,
  bonds: BondStore,
  event: ObservedPropertyEvent,
  now = Date.now(),
): Promise<NormAuditResult> {
  const audit = evaluatePropertyNormAct(bot, bonds, event, now);
  if (audit.violated) {
    for (const line of audit.protestUtterances) {
      doSpeak(bot, line);
    }
  }
  return audit;
}
