import type { Skill } from "@familiar/contracts";
import { Vec3 } from "vec3";
import { isBlockFamilyQuery, resolveTarget } from "../resolve-target.js";
import type { MinecraftCtx } from "../skill-context.js";
import { parseTarget } from "../target.js";

// Looking for what is not in sight: the one thing to do when a step has nothing to work on and
// nothing the bot knows says where to get it. It goes where the map says the thing was seen, and
// failing that to ground it has not been on, and stops the moment the thing comes into view. It is
// kept on a leash (whoever answers `whereToLook` keeps to within reach of home), and when nothing
// new is left within reach it says so: that the thing is not to be had round here is worth knowing.

/** How far one leg goes when nothing says where (blocks), and how near its end counts as there. */
const LEG = { far: 40, near: 6, ms: 40_000 };
/** How many legs one run takes before it says it found nothing. */
const LEGS = 2;

/** A target that names one place or one being, not a kind of thing: nothing to look for. */
const ONE_THING = /^(?:pos|entity|player):|\d+\s*,\s*-?\d+/;
/** The kind of thing a target names ("nearest:pig", "item:coal", "pig"), or null for none. */
const kindOf = (target: string | undefined): string | null => (target && !ONE_THING.test(target.trim()) ? target.trim().replace(/^(?:nearest|item):/, "").trim().toLowerCase() || null : null);
/**
 * The kind, if it is something that stands or walks in the world (a block, a creature, a family
 * of blocks): what can come into view. A thing only ever carried (a stick) cannot be looked for
 * by name: for it, new ground is looked over for whatever is there.
 */
const seeable = (ctx: MinecraftCtx, kind: string | null): string | null =>
  kind && (kind in ctx.bot.registry.blocksByName || kind in ctx.bot.registry.entitiesByName || isBlockFamilyQuery(kind)) ? kind : null;

const inSight = (ctx: MinecraftCtx, kind: string | null): boolean => {
  if (!kind) return false;
  const parsed = parseTarget(`nearest:${kind}`);
  // (A thing in the world: a name that is only something carried is not a sight of it.)
  return parsed !== null && ((found) => found !== null && found.kind !== "item")(resolveTarget(ctx.bot, parsed));
};

const NOWHERE_NEW = "there is nowhere new left to look within reach of home (the reach is longer by day)";
/** True when a map is kept and it has nowhere left to send the looker. */
const nowhereNew = (ctx: MinecraftCtx, kind: string | null): boolean => ctx.whereToLook !== undefined && ctx.whereToLook(kind ?? undefined) === null;

export const lookFor: Skill<MinecraftCtx> = {
  name: "look_for",
  // Looking takes a while and leads away from home: it is for a step that needs it, not a passing choice.
  deliberate: true,
  description:
    "Go and look for a kind of thing that is not in sight (nearest:<name>): to where you remember seeing it, else over ground you have not been on. With no target: look over new ground for whatever is there. Ends when the thing comes into view.",
  parts: ["legs", "hands"],
  effects: { inventory: "none", movesAgent: true, world: false },

  canRun(ctx, target) {
    const kind = seeable(ctx, kindOf(target));
    return Boolean(ctx.bot.entity) && !(target && ONE_THING.test(target.trim())) && !inSight(ctx, kind) && !nowhereNew(ctx, kind);
  },

  whyBlocked(ctx, target) {
    if (target && ONE_THING.test(target.trim())) return `look_for takes a kind of thing to find (nearest:<name>) or no target, not one place or being: to go to ${target} use go_to`;
    const kind = seeable(ctx, kindOf(target));
    if (inSight(ctx, kind)) return `${kind} is in sight already: act on it`;
    return nowhereNew(ctx, kind) ? `${NOWHERE_NEW}${kind ? `, and no ${kind} was seen: it is not to be had round here` : ""}` : null;
  },

  async run(ctx, target, signal) {
    const kind = seeable(ctx, kindOf(target));
    const from = ctx.bot.entity.position.clone();
    let walked = 0;
    for (let leg = 0; leg < LEGS && !signal.aborted; leg++) {
      const me = ctx.bot.entity.position;
      const told = ctx.whereToLook ? ctx.whereToLook(kind ?? undefined) : undefined;
      // Nowhere new left within reach of home: that is the answer (it is not to be had round here).
      if (told === null) return { status: "failed", reason: `${NOWHERE_NEW}${kind ? `, and no ${kind} was seen` : ""} (${Math.round(walked)} blocks walked this time)` };
      // (With no map to ask: any direction is as new as another.)
      const bearing = Math.random() * 2 * Math.PI;
      const to = told ? new Vec3(told.x, told.y, told.z) : new Vec3(me.x + Math.cos(bearing) * LEG.far, me.y, me.z + Math.sin(bearing) * LEG.far);
      ctx.log(`look_for: ${kind ?? "anything new"} — heading ${told?.remembered ? "to where it was seen" : "over new ground"} at ${Math.round(to.x)},${Math.round(to.z)}`);
      const before = ctx.bot.entity.position.clone();
      await ctx.locomotion.goTo(to, { range: LEG.near, until: () => inSight(ctx, kind) }, AbortSignal.any([signal, AbortSignal.timeout(LEG.ms)])).catch(() => {});
      walked += ctx.bot.entity.position.distanceTo(before);
      if (signal.aborted) return { status: "interrupted" };
      if (inSight(ctx, kind)) return { status: "done", changes: { found: kind!, walked: Math.round(walked) } };
      // With nothing named, one leg over new ground is the whole of it: what came into view is for whoever asked to judge.
      if (!kind && ctx.bot.entity.position.distanceTo(from) >= LEG.far / 2) return { status: "done", changes: { walked: Math.round(walked) } };
    }
    return { status: "failed", reason: kind ? `looked over ${Math.round(walked)} blocks and saw no ${kind}` : `could not get onto new ground (${Math.round(walked)} blocks walked)` };
  },
};
