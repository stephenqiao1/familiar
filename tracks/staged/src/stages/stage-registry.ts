import type { Skill, Workspace } from "@familiar/contracts";
import { reserveNote, setReserve, emergentSubstrateSkills, type MinecraftCtx } from "@familiar/minecraft";
import type { LoopTrackEnv, TrackLoopOverrides } from "@familiar/run-bot";
import { STAGE1_LOWER_PALEOLITHIC } from "./stage1-lower-paleolithic/index.js";
import { STAGE2_UPPER_PALEOLITHIC, stagedSitesFile } from "./stage2-upper-paleolithic/index.js";
import { STAGE3_NEOLITHIC } from "./stage3-neolithic/index.js";
import { STAGE4_BRONZE_AGE } from "./stage4-bronze-age/index.js";
import { STAGE5_IRON_AGE } from "./stage5-iron-age/index.js";
import type { StageDefinition, StageNumber, StageSaveFn } from "./types.js";

export { stagedSitesFile };

export const STAGES: readonly StageDefinition[] = [
  STAGE1_LOWER_PALEOLITHIC,
  STAGE2_UPPER_PALEOLITHIC,
  STAGE3_NEOLITHIC,
  STAGE4_BRONZE_AGE,
  STAGE5_IRON_AGE,
];

export function getStageDefinition(stage: StageNumber): StageDefinition {
  const found = STAGES.find((s) => s.stage === stage);
  if (!found) {
    throw new Error(`Unknown stage "${stage}". Available stages: ${STAGES.map((s) => s.stage).join(", ")}`);
  }
  return found;
}

/**
 * Returns the cumulative skill repertoire unlocked up through `maxStage` (`1..maxStage`),
 * combining the shared `emergentSubstrateSkills` (primitives + reflexes + innate bodily acts)
 * with each unlocked stage's authored skills in deterministic order.
 */
export function skillsForStage(maxStage: StageNumber): Skill<MinecraftCtx>[] {
  getStageDefinition(maxStage);
  const byName = new Map<string, Skill<MinecraftCtx>>();

  // Put stage-unlocked macro-skills first, followed by innate bodily acts, reflexes, and doorway primitives.
  for (const s of STAGES) {
    if (s.stage > maxStage) continue;
    for (const skill of s.stageSkills) {
      byName.set(skill.name, skill);
    }
  }
  for (const baseSkill of emergentSubstrateSkills) {
    if (!byName.has(baseSkill.name)) {
      byName.set(baseSkill.name, baseSkill);
    }
  }
  return [...byName.values()];
}

/**
 * Composes an arbitrary ordered slice of `StageDefinition` plugins into `TrackLoopOverrides`.
 * Runs each stage's `extendCtx` and `describeStageNotes` in ascending stage order with zero stage-number branching.
 */
export function composeStageOverrides(
  unlockedStages: readonly StageDefinition[],
  skills: Skill<MinecraftCtx>[],
): TrackLoopOverrides {
  const stagedLunarFusion = unlockedStages.some((s) => s.stagedLunarFusion);
  let activeEnv: LoopTrackEnv | null = null;
  let activeBot: MinecraftCtx["bot"] | undefined;

  return {
    skills,
    stagedLunarFusion,
    // The staged track is about what a stage can do, not about finding out where things come from: its agents know that from the start.
    knowsWays: true,
    async extendCtx(ctx: MinecraftCtx, env: LoopTrackEnv) {
      activeEnv = env;
      activeBot = ctx.bot;
      const instruction = process.env.FAMILIAR_KEEP?.trim();
      if (instruction) {
        const match = /^(\d+):([a-z0-9_]+)$/.exec(instruction);
        if (!match) throw new Error("FAMILIAR_KEEP expects count:item, such as 8:log");
        setReserve(ctx.bot, { count: Number(match[1]), item: match[2]! });
      }
      const order = process.env.FAMILIAR_ORDER?.trim();
      if (order) {
        const match = /^(\d+):([a-z0-9_]+)$/.exec(order);
        if (!match || !ctx.order) throw new Error("FAMILIAR_ORDER expects count:item, such as 12:log");
        ctx.order({ count: Number(match[1]), item: match[2]! });
      }
      const savers: StageSaveFn[] = [];
      for (const s of unlockedStages) {
        const save = await s.extendCtx?.(ctx, env);
        if (save) savers.push(save);
      }
      if (savers.length === 0) return;
      return async () => {
        await Promise.all(savers.map((fn) => fn()));
      };
    },
    extraNotes(ws: Workspace): string[] {
      if (!activeEnv) return [];
      const lines: string[] = [];
      const reserve = activeBot && reserveNote(activeBot);
      if (reserve) lines.push(reserve);
      for (const s of unlockedStages) {
        if (s.describeStageNotes) {
          lines.push(...s.describeStageNotes(ws, activeEnv));
        }
      }
      return lines;
    },
  };
}

/**
 * Builds the `TrackLoopOverrides` for launching `@familiar/run-bot` at a hard-determined historical `stage`.
 */
export function createStagedLoopOverrides(stage: StageNumber = 2): TrackLoopOverrides {
  getStageDefinition(stage);
  const unlocked = STAGES.filter((s) => s.stage <= stage);
  return composeStageOverrides(unlocked, skillsForStage(stage));
}
