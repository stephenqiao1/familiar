import type { Skill } from "@familiar/contracts";
import { homeOf } from "../base.js";
import type { MinecraftCtx } from "../skill-context.js";

const RANGE = 2;
const ALREADY_HOME = 6;

/** Walks back to within 2 blocks of home (base chest, camp, or bed). */
export const returnToBase: Skill<MinecraftCtx> = {
  name: "return_to_base",
  effects: { inventory: "none" },
  description: "Walk back to the base.",
  parts: ["legs", "hands"],

  canRun(ctx) {
    const anchor = ctx.base ? (ctx.base.chest ?? ctx.base.camp ?? ctx.base.bed) : null;
    // Already within camp radius: walking back would interrupt work right beside base.
    return anchor != null && ctx.bot.entity.position.distanceTo(anchor) > ALREADY_HOME;
  },

  async run(ctx, _target, signal) {
    const home = homeOf(ctx.base);
    ctx.log(`return_to_base: heading for base at ${home}`);
    return ctx.locomotion.goTo(home, { range: RANGE }, signal);
  },
};
