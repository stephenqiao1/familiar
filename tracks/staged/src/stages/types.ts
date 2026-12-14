import type { Skill, Workspace } from "@familiar/contracts";
import type { MinecraftCtx } from "@familiar/minecraft";
import type { LoopTrackEnv } from "@familiar/run-bot";

export type StageNumber = 1 | 2 | 3 | 4 | 5;

export type StageSaveFn = () => Promise<void>;

export interface StageDefinition {
  stage: StageNumber;
  slug: string;
  era: string;
  summary: string;
  status: "complete" | "scaffold";
  /** Skills unlocked specifically at this stage (cumulative `skillsForStage(n)` unions stages `1..n`). */
  stageSkills: readonly Skill<MinecraftCtx>[];
  /** Whether staged lunar gathering conventions (`moonPhase === 0`) are active at this stage. */
  stagedLunarFusion: boolean;
  /**
   * Composable stage hook executed in ascending stage order (`1..maxStage`) during `runLoop` setup.
   * May attach stores or wrap prior-stage callbacks on `ctx`, returning an optional persistence callback.
   */
  extendCtx?(ctx: MinecraftCtx, env: LoopTrackEnv): Promise<StageSaveFn | void> | StageSaveFn | void;
  /**
   * Optional stage-specific notes appended to Prefrontal's situation view (e.g. civic ledger tasks or contracts),
   * composed in ascending stage order without touching brain regions.
   */
  describeStageNotes?(ws: Workspace, env: LoopTrackEnv): string[];
}
