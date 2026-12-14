import type { Skill } from "@familiar/contracts";
import { sleepFor } from "../abort.js";
import { foodsByValue } from "../foods.js";
import type { MinecraftCtx } from "../skill-context.js";

/** Home is gone to if it is within this many blocks; further off, the bot rests where it is. */
const HOME_WITHIN = 48;
const HOME_RANGE = 2;
/** Mended at this health (of 20). */
const MENDED = 15;
/** Minimum hunger level at which the body naturally regenerates without needing to eat first. */
const REGEN_MIN_FOOD = 18;
const REST_MS = 1000;
/** Empirical futility guard: if passive rest yields zero health gain over this window, stop resting so other needs (e.g. foraging food) can act. */
const STALLED_HEAL_MS = 10_000;

function canMetabolicallyMend(ctx: MinecraftCtx): boolean {
  const { bot } = ctx;
  if ((bot.food ?? 20) >= REGEN_MIN_FOOD) return true;
  return foodsByValue(bot).length > 0;
}

/**
 * Recuperating: after a fight or a flight, with nothing coming, the body goes home if home is
 * near, then stays still until its health is back (eating is left to the medulla's own urge,
 * which takes over for the moment it needs). Stops early if passive rest cannot or ceases to
 * produce health recovery. Reflex-only.
 */
export const recuperate: Skill<MinecraftCtx> = {
  name: "recuperate",
  description: "Go home if it is near, then rest until health is back.",
  reflexOnly: true,
  parts: ["legs"],

  canRun: (ctx) => ctx.bot.health < MENDED && canMetabolicallyMend(ctx),

  async run(ctx, _target, signal) {
    const { bot, base, locomotion } = ctx;
    const started = Date.now();
    const from = bot.health;
    try {
      const home = base ? (base.chest ?? base.camp ?? base.bed) : null;
      const far = home ? bot.entity.position.distanceTo(home) : Infinity;
      let wentHome = false;
      if (home && far > HOME_RANGE + 1 && far <= HOME_WITHIN) {
        ctx.log(`recuperate: heading home to rest (${Math.round(far)} blocks)`);
        wentHome = (await locomotion.goTo(home, { range: HOME_RANGE }, signal)).status === "done";
      } else ctx.log("recuperate: resting here");
      let peakHealth = bot.health;
      let lastGainAt = Date.now();
      while (bot.health < MENDED) {
        if (!canMetabolicallyMend(ctx) || Date.now() - lastGainAt >= STALLED_HEAL_MS) {
          return {
            status: "done",
            changes: { restedMs: Date.now() - started, healthFrom: from, healthTo: bot.health, wentHome, stalled: true },
          };
        }
        await sleepFor(REST_MS, signal);
        if (bot.health > peakHealth) {
          peakHealth = bot.health;
          lastGainAt = Date.now();
        }
      }
      return { status: "done", changes: { restedMs: Date.now() - started, healthFrom: from, healthTo: bot.health, wentHome } };
    } catch (error) {
      if (signal.aborted) return { status: "interrupted", changes: { restedMs: Date.now() - started, healthFrom: from, healthTo: bot.health } };
      throw error;
    }
  },
};
