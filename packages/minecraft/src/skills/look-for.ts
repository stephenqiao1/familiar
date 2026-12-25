import type { Skill } from "@familiar/contracts";
import { Vec3 } from "vec3";
import { surveyApproach } from "../exploration.js";
import { isBlockFamilyQuery, resolveTarget } from "../resolve-target.js";
import type { MinecraftCtx } from "../skill-context.js";
import { resourceName } from "../resources.js";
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
/** Only an omitted target asks for exploration. Unknown names must reach recovery. */
function searchKind(ctx: MinecraftCtx, target?: string): string | null | undefined {
  if (target === undefined) return null;
  const raw = target.trim().toLowerCase();
  const parsed = parseTarget(raw);
  const kind = resourceName(parsed?.kind === "nearest" || parsed?.kind === "item" ? parsed.name : raw);
  const { blocksByName, entitiesByName } = ctx.bot.registry;
  return kind && (Object.hasOwn(blocksByName, kind) || Object.hasOwn(entitiesByName ?? {}, kind) || isBlockFamilyQuery(kind)) ? kind : undefined;
}

const inSight = (ctx: MinecraftCtx, kind: string | null, record = false): boolean => {
  if (!kind) return false;
  const parsed = parseTarget(`nearest:${kind}`);
  // (A thing in the world: a name that is only something carried is not a sight of it.)
  const found = parsed && resolveTarget(ctx.bot, parsed);
  // A needed block supporting our feet cannot be harvested yet. Let
  // locomotion move us clear before handing it back to the harvest skill.
  if (found?.kind === "block" && found.block.position.equals(ctx.bot.entity.position.floored().offset(0, -1, 0)) &&
      ctx.shortage?.(kind)) return false;
  if (record && found?.kind === "block") ctx.discovered?.(found.block.name, found.block.position);
  return !!found && found.kind !== "item";
};

const NOWHERE_NEW = "there is nowhere new left to look within reach of home (the reach is longer by day)";
/** True when a map is kept and it has nowhere left to send the looker. */
const nowhereNew = (ctx: MinecraftCtx, kind: string | null): boolean => ctx.whereToLook !== undefined && ctx.whereToLook(kind ?? undefined, true) === null;

export const lookFor: Skill<MinecraftCtx> = {
  name: "look_for",
  // Looking takes a while and leads away from home: it is for a step that needs it, not a passing choice.
  deliberate: true,
  description:
    "Go and look for a kind of thing that is not in sight (nearest:<name>): to where you remember seeing it, else over ground you have not been on. With no target: look over new ground for whatever is there. Ends when the thing comes into view.",
  parts: ["legs", "hands"],
  effects: { inventory: "none", movesAgent: true, world: false },

  work(ctx, target) {
    const item = searchKind(ctx, target);
    if (item === null) return { subject: "explore", effect: "search", distance: () => Infinity, valid: () => true };
    return item ? { subject: "nearest:" + item, effect: "search", item,
      distance: () => Infinity, valid: () => !inSight(ctx, item) } : null;
  },

  canRun(ctx, target) {
    const kind = searchKind(ctx, target);
    return Boolean(ctx.bot.entity) && kind !== undefined && !inSight(ctx, kind) && !nowhereNew(ctx, kind);
  },

  whyBlocked(ctx, target) {
    if (target && ONE_THING.test(target.trim())) return `look_for takes a kind of thing to find (nearest:<name>) or no target, not one place or being: to go to ${target} use go_to`;
    const kind = searchKind(ctx, target);
    if (kind === undefined) return "unknown or unsearchable target " + target;
    if (inSight(ctx, kind)) return `${kind} is in sight already: act on it`;
    return nowhereNew(ctx, kind) ? `${NOWHERE_NEW}${kind ? `, and no ${kind} was seen: it is not to be had round here` : ""}` : null;
  },

  async run(ctx, target, signal) {
    const kind = searchKind(ctx, target);
    if (kind === undefined) return { status: "failed", reason: "unknown or unsearchable target" };
    if (kind && inSight(ctx, kind, true)) return { status: "done", changes: { found: kind, walked: 0 } };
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
      // "until" replaces locomotion's normal arrival check. Unknown ground has no known elevation.
      let surveyed = before;
      let turn = false;
      const finished = () => {
        const here = ctx.bot.entity.position;
        if (turn || inSight(ctx, kind)) return true;
        if (told?.remembered) return here.distanceTo(to) <= 2;
        if (Math.hypot(here.x - to.x, here.z - to.z) <= LEG.near) return true;
        // Reconsider once if a previously hidden stretch has become expensive.
        if (told && leg === 0 && here.distanceTo(surveyed) >= 8) {
          surveyed = here.clone();
          const { cost, yieldFactor } = surveyApproach(ctx.bot, to, kind ?? undefined);
          turn = cost / yieldFactor >= 3;
        }
        return turn;
      };
      const finish = kind ? ctx.searchLeg?.(to, finished) : undefined;
      try {
        await ctx.locomotion.goTo(to, { range: LEG.near, until: finished }, AbortSignal.any([signal, AbortSignal.timeout(LEG.ms)])).catch(() => {});
      } finally {
        finish?.();
      }
      walked += ctx.bot.entity.position.distanceTo(before);
      if (signal.aborted) return { status: "interrupted" };
      if (inSight(ctx, kind, true)) return { status: "done", changes: { found: kind!, walked: Math.round(walked) } };
      if (told) ctx.missedSearch?.(to, kind ?? undefined);
      // With nothing named, one leg over new ground is the whole of it: what came into view is for whoever asked to judge.
      if (!kind && ctx.bot.entity.position.distanceTo(from) >= LEG.far / 2) return { status: "done", changes: { walked: Math.round(walked) } };
    }
    return { status: "failed", reason: kind ? `looked over ${Math.round(walked)} blocks and saw no ${kind}` : `could not get onto new ground (${Math.round(walked)} blocks walked)` };
  },
};
