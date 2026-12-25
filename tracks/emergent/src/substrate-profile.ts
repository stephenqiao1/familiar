import type { Skill } from "@familiar/contracts";
import { emergentSubstrateSkills, menuSkills, type MinecraftCtx } from "@familiar/minecraft";
import type { BrainArgs, TrackLoopOverrides } from "@familiar/run-bot";

/**
 * Hand-authored cultural/stage macro-skills that MUST NEVER appear in `@familiar/track-emergent`.
 * In the emergent track, shelter-building, trapping, toolmaking, storage routines, farming, herding,
 * and barter must emerge by composing doorway `primitives` and chunking into `learned-skills.json`.
 */
export const BANNED_AUTHORED_CULTURAL_SKILLS: ReadonlySet<string> = new Set([
  "tinker",
  "smelt",
  "craft_item",
  "place_fixture",
  "equip_gear",
  "deposit_items",
  "take_items",
  "build_shelter",
  "set_trap",
  "fish",
  "inscribe",
  "exchange",
  "forage",
  "harvest",
  "gather_at_hearth",
  "share_food",
  "return_to_base",
  "attack",
]);

/** Pure frozen-hardware skill list: doorway motor `primitives`, spinal `reflexOnly` defences, and innate bodily acts. */
export function emergentSkills(): Skill<MinecraftCtx>[] {
  return emergentSubstrateSkills.filter((s) => !BANNED_AUTHORED_CULTURAL_SKILLS.has(s.name));
}

/** Decision-menu view exposed to instinct and prefrontal cortex in emergent runs (`showPrimitives = true`). */
export function emergentDecisionMenu(): Skill<MinecraftCtx>[] {
  return menuSkills(emergentSkills(), true);
}

/** Forces `primitives: true` onto `BrainArgs` so cortical & subcortical layers compose raw doorway primitives directly. */
export function emergentBrainArgs(brain: BrainArgs): BrainArgs {
  return { ...brain, primitives: true };
}

/** Loop overrides for `@familiar/run-bot`: primitive-only repertoire, zero staged conventions (`stagedLunarFusion: false`). */
export function createEmergentLoopOverrides(): TrackLoopOverrides {
  return {
    skills: emergentSkills(),
    stagedLunarFusion: false,
    emergent: true,
  };
}
