import type { Skill } from "@familiar/contracts";
import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";
import { sleepFor } from "../abort.js";
import { isRipeCrop, RIPE_AGE } from "../encode/scan-useful-blocks.js";
import { foodValue } from "../foods.js";
import type { Entity } from "../mc-types.js";
import { doTurn } from "../primitives/turn.js";
import { watched } from "../primitives/watch.js";
import { isAnimalSpoorItem } from "../senses.js";
import type { MinecraftCtx } from "../skill-context.js";
import { FOOD_ANIMALS, snapToGround } from "./attack.js";
import { collectDrops } from "./collect-drops.js";
import { carriedCount, hasEmptySlot, isPerceivedBlockPos, isPerceivedEntity, scanMatchingBlocks, visibleDropsNear } from "./survival-helpers.js";

const PREY_SIGHT_RADIUS = 24;
const CROP_SIGHT_RADIUS = 16;
const PURSUIT_STEP_BLOCKS = 5;
const MEADOW_SCAN_RADIUS = 28;
const MEADOW_MIN_DIST = 9;
const isNaturalSurface = (name: string): boolean =>
  name === "grass_block" ||
  name === "dirt" ||
  name === "coarse_dirt" ||
  name === "podzol" ||
  name === "sand" ||
  name === "red_sand" ||
  name === "gravel" ||
  name === "stone" ||
  name === "snow_block" ||
  name === "terracotta" ||
  name.endsWith("_terracotta");
const PATCH_KINDS = ["cow", "pig", "sheep", "chicken", "rabbit", "mooshroom", "sweet_berry_bush", "wheat", "carrots", "potatoes"] as const;

export type ForageCueKind = "delayed_site" | "pursuit_trail" | "spoor" | "acoustic_stalk" | "remembered_patch" | "meadow_scout";

interface ForagePlan {
  kind: ForageCueKind;
  destination: Vec3;
  range: number;
  detail: string;
  trackEntityId?: number;
  spoorKind?: "animal_drop" | "grazed_grass";
  siteId?: string;
}

function safeFoodCount(bot: Bot): number {
  return bot.inventory
    .items()
    .filter((i) => foodValue(bot, i.name) !== null)
    .reduce((s, i) => s + i.count, 0);
}

function needsFoodOrWool(ctx: MinecraftCtx): { needsFood: boolean; needsWool: boolean } {
  const { bot } = ctx;
  const needsFood = safeFoodCount(bot) < 8 || bot.food < 18;
  const needsWool =
    !ctx.base.bed &&
    carriedCount(bot, (n) => n.endsWith("_bed")) < 1 &&
    carriedCount(bot, (n) => n.endsWith("_wool")) < 3;
  return { needsFood, needsWool };
}

/** Returns the name of any directly visible food/wool animal or ripe wild/farm plant within 16m, or null if none is in sight. */
export function visibleFoodSourceNow(ctx: MinecraftCtx): string | null {
  const { bot } = ctx;
  const { needsFood, needsWool } = needsFoodOrWool(ctx);
  const me = bot.entity.position;
  for (const e of Object.values(bot.entities ?? {})) {
    if (!e || e.id === bot.entity.id || e.isValid === false || !e.name) continue;
    if (e.position.distanceTo(me) > PREY_SIGHT_RADIUS || !isPerceivedEntity(bot, e)) continue;
    if ((needsFood && FOOD_ANIMALS.has(e.name)) || (needsWool && e.name === "sheep")) {
      return e.name;
    }
  }
  if (needsFood) {
    const crops = scanMatchingBlocks(bot, (n) => isRipeCrop(n), CROP_SIGHT_RADIUS, 16);
    const seenCrop = crops.find((p) => {
      if (!isPerceivedBlockPos(bot, p)) return false;
      const b = bot.blockAt(p);
      if (!b) return false;
      const neededAge = RIPE_AGE[b.name];
      const age = Number(b.getProperties?.()?.age ?? -1);
      return neededAge !== undefined && age >= neededAge;
    });
    if (seenCrop) return bot.blockAt(seenCrop)?.name ?? "crop";
  }
  return null;
}

function wasRecentlyChecked(ctx: MinecraftCtx, spot: Vec3, now: number): boolean {
  return ctx.senses?.wasInvestigated?.(spot, now) ?? false;
}

function findSunlitMeadowSpot(ctx: MinecraftCtx, now: number): Vec3 | null {
  const { bot } = ctx;
  // Biome-general sunlit surface scout: prefer grass clearings (livestock habitat) but fall back to any walkable
  // open-sky natural ground (terracotta, red sand, stone, dirt, etc.) so a hungry bot in badlands or inside a walled
  // camp can always range outward to discover animals, trees, and exposed resources.
  const candidates = scanMatchingBlocks(bot, isNaturalSurface, MEADOW_SCAN_RADIUS, 64);
  const me = bot.entity.position;
  const viable: { pos: Vec3; dist: number; isGrass: boolean }[] = [];
  for (const pos of candidates) {
    const dist = pos.distanceTo(me);
    if (dist < MEADOW_MIN_DIST) continue;
    const block = bot.blockAt(pos);
    if (!block) continue;
    const above = bot.blockAt(pos.offset(0, 1, 0));
    const head = bot.blockAt(pos.offset(0, 2, 0));
    if (above && above.boundingBox === "block") continue;
    if (head && head.boundingBox === "block") continue;
    const sky = above?.skyLight ?? block.skyLight ?? 15;
    if (sky < 12) continue;
    const stand = pos.offset(0.5, 1, 0.5);
    if (wasRecentlyChecked(ctx, stand, now)) continue;
    viable.push({ pos: stand, dist, isGrass: block.name === "grass_block" });
  }
  viable.sort((a, b) => Number(b.isGrass) - Number(a.isGrass) || b.dist - a.dist);
  return viable[0]?.pos ?? null;
}

export function chooseForagePlan(ctx: MinecraftCtx, now = Date.now()): ForagePlan | null {
  if (!hasEmptySlot(ctx.bot)) return null;
  const { needsFood, needsWool } = needsFoodOrWool(ctx);
  if (!needsFood && !needsWool) return null;
  const { bot, senses } = ctx;

  // 0. Delayed-Return Constructed Sites (passive snares/weirs due for inspection or holding visible catch!):
  if (ctx.sites) {
    const allSites = ctx.sites.list().filter((s) => s.kind === "snare" || s.kind === "weir");
    const dueIds = new Set(ctx.sites.dueSites(now).map((s) => s.id));
    for (const site of allSites) {
      const siteVec = new Vec3(site.x + 0.5, site.y, site.z + 0.5);
      if (siteVec.distanceTo(bot.entity.position) > 48) continue;
      const hasVisibleLoot = visibleDropsNear(bot, siteVec, 3.5).length > 0;
      if (!hasVisibleLoot && !dueIds.has(site.id)) continue;
      return {
        kind: "delayed_site",
        destination: siteVec,
        range: 1.6,
        detail: `${site.kind} (${site.mechanism ?? "passive"}) at ${site.x},${site.z}`,
        siteId: site.id,
      };
    }
  }

  // When prey or ripe forage is ALREADY directly in sight, `attack` or `harvest` handles it immediately!
  if (visibleFoodSourceNow(ctx) !== null) return null;

  // 1. Object Permanence & Last-Heading Pursuit: an animal vanished behind trees or over a hill in the last 15s!
  const tracks = senses?.recentTracks?.(now) ?? [];
  for (const tr of tracks.sort((a, b) => b.lastSeenAt - a.lastSeenAt)) {
    const wanted = (needsFood && FOOD_ANIMALS.has(tr.name)) || (needsWool && tr.name === "sheep");
    if (!wanted) continue;
    const ent = bot.entities?.[tr.id] as Entity | undefined;
    if (ent && isPerceivedEntity(bot, ent)) continue;
    const step = Math.hypot(tr.heading.x, tr.heading.z) > 0.1 ? PURSUIT_STEP_BLOCKS : 0;
    const projected = snapToGround(bot, tr.lastSeenPos.offset(tr.heading.x * step, 0, tr.heading.z * step));
    if (wasRecentlyChecked(ctx, projected, now)) continue;
    return {
      kind: "pursuit_trail",
      destination: projected,
      range: 1.5,
      detail: `${tr.name} last seen heading (${tr.heading.x.toFixed(2)}, ${tr.heading.z.toFixed(2)})`,
      trackEntityId: tr.id,
    };
  }

  // 2. Opportunistic Vanilla Spoor: visible `egg`, `*_wool`, `feather`, raw meat drop, or freshly sheep-grazed grass!
  const traces = senses?.spoor?.(now) ?? [];
  if (traces.length > 0) {
    const me = bot.entity.position;
    const rank = (k: "animal_drop" | "grazed_grass") => (k === "animal_drop" ? 0 : 1);
    const nearest = [...traces].sort((a, b) => rank(a.kind) - rank(b.kind) || a.position.distanceTo(me) - b.position.distanceTo(me))[0]!;
    const dest = nearest.kind === "animal_drop" ? nearest.position.clone() : snapToGround(bot, nearest.position.offset(0.5, 1, 0.5));
    return {
      kind: "spoor",
      destination: dest,
      range: nearest.kind === "animal_drop" ? 1 : 1.5,
      detail: nearest.kind === "animal_drop" ? `animal drop (${nearest.item})` : "freshly grazed grass patch",
      spoorKind: nearest.kind,
    };
  }

  // 3. Directional Acoustic Tracking: follow the 15°-quantized bearing of an unseen creature call/footstep!
  const sounds = senses?.creatureSounds?.(now) ?? [];
  for (const cue of [...sounds].sort((a, b) => b.loudness - a.loudness || b.at - a.at)) {
    const probeRaw = cue.origin.offset(Math.sin(cue.azimuthRad) * cue.estDist, 0, Math.cos(cue.azimuthRad) * cue.estDist);
    const probe = snapToGround(bot, probeRaw);
    if (wasRecentlyChecked(ctx, probe, now)) continue;
    const deg = Math.round((cue.azimuthRad * 180) / Math.PI);
    return {
      kind: "acoustic_stalk",
      destination: probe,
      range: 2,
      detail: `${cue.distBand} creature sound (~${cue.estDist}m at ${deg} deg)`,
    };
  }

  // 4. Hippocampal Hunting Grounds: revisit an explored map cell where herds or berry bushes were seen!
  const wantedKinds = needsFood ? PATCH_KINDS : (["sheep"] as const);
  const patches = ctx.huntingGrounds?.(wantedKinds) ?? [];
  for (const patch of patches) {
    const dest = snapToGround(bot, new Vec3(patch.x + 0.5, patch.y, patch.z + 0.5));
    if (wasRecentlyChecked(ctx, dest, now)) continue;
    return {
      kind: "remembered_patch",
      destination: dest,
      range: 1.5,
      detail: `remembered hunting ground (${patch.kinds.join(", ")}) at ${patch.x},${patch.z}`,
    };
  }

  // 5. Ecological Meadow Scouting: check open sunlit `grass_block` clearings when exploring new ground!
  const meadow = findSunlitMeadowSpot(ctx, now);
  if (meadow) {
    return {
      kind: "meadow_scout",
      destination: meadow,
      range: 2,
      detail: `sunlit grass clearing at ${Math.round(meadow.x)},${Math.round(meadow.z)}`,
    };
  }

  return null;
}

function countCarriedSpoorItems(bot: Bot): number {
  return bot.inventory
    .items()
    .filter((i) => isAnimalSpoorItem(i.name))
    .reduce((s, i) => s + i.count, 0);
}

/**
 * Multi-cue Paleolithic foraging & animal tracking skill:
 *   1. Follows the last seen heading of prey that ducked behind trees or over a hill (`pursuit_trail`),
 *   2. Investigates & collects opportunistic vanilla animal spoor (`egg`, `*_wool`, `feather`, freshly grazed grass),
 *   3. Stalks along directional 15° bearings of unseen creature sounds through foliage (`acoustic_stalk`),
 *   4. Revisits remembered hippocampal hunting/berry grounds from `map.json` (`remembered_patch`),
 *   5. Scouts open sunlit `grass_block` clearings when in unfamiliar territory (`meadow_scout`).
 */
export const forage: Skill<MinecraftCtx> = {
  name: "forage",
  seeks: true,
  description:
    "Track unseen animals and wild food when none is in sight: follow vanished prey headings, animal spoor (eggs, wool, grazed grass), directional creature sounds through trees, or remembered hunting grounds.",
  parts: ["legs", "head"],
  demanding: true,

  canRun(ctx) {
    return chooseForagePlan(ctx) !== null;
  },

  async run(ctx, _target, signal) {
    const plan = chooseForagePlan(ctx);
    if (!plan) return { status: "failed", reason: "no foraging cue or food already in sight" };

    const { bot } = ctx;
    const spoorBefore = countCarriedSpoorItems(bot);
    const totalItemsBefore = bot.inventory.items().reduce((s, i) => s + i.count, 0);
    ctx.log(`forage: [${plan.kind}] stalking toward ${plan.detail}`);

    try {
      const stepAbort = AbortSignal.any([signal, AbortSignal.timeout(15_000)]);
      await ctx.locomotion
        .goTo(
          plan.destination,
          {
            range: plan.range,
            until: () =>
              plan.kind === "spoor" && plan.spoorKind === "animal_drop"
                ? countCarriedSpoorItems(bot) > spoorBefore
                : plan.kind !== "spoor" && plan.kind !== "delayed_site" && visibleFoodSourceNow(ctx) !== null,
          },
          stepAbort,
        )
        .catch(() => {});
      if (signal.aborted) return { status: "interrupted" };

      if (plan.kind === "spoor" && plan.spoorKind === "animal_drop") {
        await sleepFor(250, signal).catch(() => {});
      }

      // Sweep gaze left/right on arrival if prey is still tucked behind a nearby trunk or bush!
      let spotted = visibleFoodSourceNow(ctx);
      for (let sweep = 0; sweep < 2 && !spotted && !signal.aborted; sweep++) {
        await watched(bot, "turn", {}, () => doTurn(bot, "left", 110), signal).catch(() => {});
        await sleepFor(120, signal).catch(() => {});
        spotted = visibleFoodSourceNow(ctx);
      }

      if (plan.kind === "delayed_site" && plan.siteId) {
        await collectDrops.run(ctx, undefined, signal).catch(() => {});
        const harvestedYield = Math.max(0, bot.inventory.items().reduce((s, i) => s + i.count, 0) - totalItemsBefore);
        ctx.sites?.recordCheck(plan.siteId, harvestedYield, Date.now());
      }

      if (plan.trackEntityId !== undefined) ctx.senses?.markInvestigated?.(plan.trackEntityId);
      ctx.senses?.markInvestigated?.(plan.destination);

      const spoorCollected = Math.max(0, countCarriedSpoorItems(bot) - spoorBefore);
      if (spotted) {
        ctx.log(`forage: [${plan.kind}] spotted ${spotted}!`);
      }
      return {
        status: "done",
        changes: {
          cue: plan.kind,
          ...(spotted ? { spotted } : {}),
          ...(spoorCollected > 0 ? { spoorCollected } : {}),
        },
      };
    } catch (error) {
      ctx.locomotion.stop();
      if (signal.aborted) return { status: "interrupted" };
      return { status: "failed", reason: error instanceof Error ? error.message : String(error) };
    }
  },
};
