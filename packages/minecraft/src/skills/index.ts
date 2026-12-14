import type { Skill } from "@familiar/contracts";
import type { MinecraftCtx } from "../skill-context.js";
import { posId } from "../encode/scan-blocks.js";
import { resolveTarget } from "../resolve-target.js";
import { parseTarget } from "../target.js";
import { attack } from "./attack.js";
import { primitives } from "../primitives/index.js";
import { doClose } from "../primitives/windows.js";
import { consume } from "./consume.js";
import { airSteer } from "./air-steer.js";
import { digOut } from "./dig-out.js";
import { flinch } from "./flinch.js";
import { freeze } from "./freeze.js";
import { holdStill } from "./hold-still.js";
import { takeCover } from "./take-cover.js";
import { recuperate } from "./recuperate.js";
import { depositItems } from "./deposit-items.js";
import { eat } from "./eat.js";
import { escapeHazard } from "./escape-hazard.js";
import { flee } from "./flee.js";
import { goTo } from "./go-to.js";
import { recoil, steady } from "./recoil.js";
import { withdraw } from "./withdraw.js";
import { idle } from "./idle.js";
import { returnToBase } from "./return-to-base.js";
import { sleep } from "./sleep.js";
import { gatherAtHearth, shareFood, speak } from "./social.js";
import { surface } from "./surface.js";
import { takeItems } from "./take-items.js";
import { collectDrops } from "./collect-drops.js";
import { harvest } from "./harvest.js";
import { craftItem } from "./craft-item.js";
import { placeFixture } from "./camp.js";
import { smelt } from "./smelt.js";
import { equipGear } from "./equip-gear.js";
import { tinker } from "./tinker.js";
import { forage } from "./forage.js";
import { lookFor } from "./look-for.js";

export {
  attack,
  collectDrops,
  harvest,
  craftItem,
  placeFixture,
  smelt,
  equipGear,
  tinker,
  forage,
  lookFor,
  depositItems,
  takeItems,
  gatherAtHearth,
  shareFood,
  speak,
  eat,
  consume,
  goTo,
  returnToBase,
  idle,
  flee,
  sleep,
};

/** Protective spinal/brainstem reflexes shared by all tracks. */
export const reflexBodySkills: Skill<MinecraftCtx>[] = [
  escapeHazard,
  surface,
  withdraw,
  digOut,
  recoil,
  steady,
  airSteer,
  flinch,
  freeze,
  holdStill,
  takeCover,
  recuperate,
];

/**
 * Pure frozen-hardware skill repertoire for `@familiar/track-emergent`:
 * ONLY doorway motor `primitives`, protective `reflexBodySkills`, and irreducible innate bodily acts
 * (`go_to`, `look_for`, `idle`, `eat`, `consume`, `flee`, `sleep`, `collect_drops`, `speak`) — ZERO authored crafting,
 * shelter, trapping, chest-banking, or barter macro-skills!
 */
export const emergentSubstrateSkills: Skill<MinecraftCtx>[] = [
  goTo,
  lookFor,
  idle,
  eat,
  consume,
  flee,
  sleep,
  collectDrops,
  speak,
  ...reflexBodySkills,
  ...primitives,
];

/**
 * Baseline embodied skills for `@familiar/run-bot` diagnostic checks (Stage-specific extensions such as
 * `build_shelter`, `set_trap`, `fish`, `inscribe`, and `exchange` live in `@familiar/track-staged`).
 */
export const minecraftSkills: Skill<MinecraftCtx>[] = [
  goTo,
  lookFor,
  returnToBase,
  idle,
  eat,
  consume,
  flee,
  attack,
  sleep,
  depositItems,
  takeItems,
  gatherAtHearth,
  shareFood,
  speak,
  collectDrops,
  harvest,
  craftItem,
  placeFixture,
  smelt,
  equipGear,
  tinker,
  forage,
  ...reflexBodySkills,
  ...primitives,
];

/**
 * A chain step's target as the thing it means right now: "nearest:<kind>" becomes that block's
 * spot or that creature's id, which every skill that takes a target accepts. Anything else, and
 * a kind with nothing of it about, is left as written (the step then fails or does not start by itself).
 */
export function aimNow(ctx: MinecraftCtx, target: string | undefined): string | undefined {
  if (!target?.startsWith("nearest:")) return target;
  const parsed = parseTarget(target);
  const found = parsed && resolveTarget(ctx.bot, parsed);
  if (found?.kind === "block") return posId(found.block.position);
  return found?.kind === "entity" ? `entity:${found.entity.id}` : target;
}

/** How a learned skill's chain is run by a player: targets aimed as each step comes up, and up to this long for the body to catch up between steps. */
export const CHAIN_RUN = { aim: aimNow, settleMs: 2000 };

/** Leaves the body tidy after a chain of primitives: closes any open container and lets go of every key. */
export async function tidyBody(ctx: MinecraftCtx): Promise<void> {
  await doClose(ctx.bot).catch(() => {});
  ctx.locomotion.stop();
}

/** The skills the deciding layers (instinct, planner) may choose: never reflex-only ones, and primitives only if asked. */
export function menuSkills<Ctx>(skills: Skill<Ctx>[], showPrimitives = false): Skill<Ctx>[] {
  return skills.filter((s) => !s.reflexOnly && (showPrimitives || !s.primitive));
}
