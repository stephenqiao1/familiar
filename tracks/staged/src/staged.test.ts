import type { Workspace } from "@familiar/contracts";
import type { MinecraftCtx } from "@familiar/minecraft";
import type { LoopTrackEnv } from "@familiar/run-bot";
import { describe, expect, it } from "vitest";
import { stripStageFlag } from "./cli.js";
import { composeStageOverrides, createStagedLoopOverrides, getStageDefinition, skillsForStage, STAGES, type StageDefinition } from "./index.js";

describe("@familiar/track-staged cumulative stage progression", () => {
  it("gates Stage 2 skills out of Stage 1 and unlocks them cumulatively at Stage 2", () => {
    const s1Names = new Set(skillsForStage(1).map((s) => s.name));
    const s2Names = new Set(skillsForStage(2).map((s) => s.name));

    // Stage 1 skills present in Stage 1:
    expect(s1Names.has("tinker")).toBe(true);
    expect(s1Names.has("smelt")).toBe(true);
    expect(s1Names.has("build_shelter")).toBe(true);
    expect(s1Names.has("deposit_items")).toBe(true);
    expect(s1Names.has("share_food")).toBe(true);

    // Stage 2 skills NOT present in Stage 1:
    expect(s1Names.has("set_trap")).toBe(false);
    expect(s1Names.has("fish")).toBe(false);
    expect(s1Names.has("inscribe")).toBe(false);
    expect(s1Names.has("exchange")).toBe(false);

    // Stage 2 cumulatively includes Stage 1 + Stage 2 skills, but NOT Stage 3 skills:
    for (const n of ["tinker", "build_shelter", "set_trap", "fish", "inscribe", "exchange"]) {
      expect(s2Names.has(n)).toBe(true);
    }
    for (const n of ["grade_site", "construct_building", "cultivate", "tend_herd", "maintain_village"]) {
      expect(s1Names.has(n)).toBe(false);
      expect(s2Names.has(n)).toBe(false);
    }

    // Stage 3 cumulatively unlocks all Stage 1 + Stage 2 + Stage 3 skills:
    const s3Names = new Set(skillsForStage(3).map((s) => s.name));
    for (const n of [
      "tinker",
      "build_shelter",
      "set_trap",
      "fish",
      "inscribe",
      "exchange",
      "grade_site",
      "construct_building",
      "cultivate",
      "tend_herd",
      "maintain_village",
    ]) {
      expect(s3Names.has(n)).toBe(true);
    }
    expect(getStageDefinition(3).status).toBe("complete");

    // Stage 4 unlocks use_ledger, build_public_work, fabricate, and haul_cargo while keeping them gated out of Stages 1..3:
    expect(s3Names.has("use_ledger")).toBe(false);
    expect(s3Names.has("build_public_work")).toBe(false);
    expect(s3Names.has("fabricate")).toBe(false);
    expect(s3Names.has("haul_cargo")).toBe(false);
    const s4Names = new Set(skillsForStage(4).map((s) => s.name));
    expect(s4Names.has("use_ledger")).toBe(true);
    expect(s4Names.has("build_public_work")).toBe(true);
    expect(s4Names.has("fabricate")).toBe(true);
    expect(s4Names.has("haul_cargo")).toBe(true);
    expect(s4Names.has("maintain_village")).toBe(true);
    expect(getStageDefinition(4).status).toBe("complete");

    // Stage 5 unlocks forge_steel, engineer_monument, consult_academy, trade_agora, and convene_assembly while keeping them gated out of Stages 1..4:
    for (const n of ["forge_steel", "engineer_monument", "consult_academy", "trade_agora", "convene_assembly"]) {
      expect(s3Names.has(n)).toBe(false);
      expect(s4Names.has(n)).toBe(false);
    }
    const s5Names = new Set(skillsForStage(5).map((s) => s.name));
    for (const n of [
      "use_ledger",
      "build_public_work",
      "fabricate",
      "haul_cargo",
      "forge_steel",
      "engineer_monument",
      "consult_academy",
      "trade_agora",
      "convene_assembly",
    ]) {
      expect(s5Names.has(n)).toBe(true);
    }
    expect(getStageDefinition(5).status).toBe("complete");
  });

  it("enables staged lunar gathering conventions starting at Stage 2 while keeping Stage 1 local", () => {
    expect(getStageDefinition(1).stagedLunarFusion).toBe(false);
    expect(getStageDefinition(2).stagedLunarFusion).toBe(true);
    expect(createStagedLoopOverrides(1).stagedLunarFusion).toBe(false);
    expect(createStagedLoopOverrides(2).stagedLunarFusion).toBe(true);
    expect(STAGES.map((s) => s.stage)).toEqual([1, 2, 3, 4, 5]);
  });

  it("parses --stage flags cleanly while forwarding standard run-bot arguments", () => {
    expect(stripStageFlag(["--stage", "1", "skills"])).toEqual({
      stage: 1,
      rest: ["skills"],
      listStages: false,
    });
    expect(stripStageFlag(["--stage=2", "--engine", "jev", "--name", "Origin"])).toEqual({
      stage: 2,
      rest: ["--engine", "jev", "--name", "Origin"],
      listStages: false,
    });
    expect(stripStageFlag(["--stage", "5", "--name", "Alpha"])).toEqual({
      stage: 5,
      rest: ["--name", "Alpha"],
      listStages: false,
    });
  });

  it("composes stage extendCtx, save callbacks, and describeStageNotes in ascending stage order", async () => {
    const order: string[] = [];
    const saved: string[] = [];

    const mockStageA: StageDefinition = {
      stage: 1,
      slug: "mock-a",
      era: "A",
      summary: "A",
      status: "complete",
      stageSkills: [],
      stagedLunarFusion: false,
      extendCtx(ctx) {
        order.push("extend:A");
        ctx.marginalValueOf = () => 1.0;
        return async () => {
          saved.push("save:A");
        };
      },
      describeStageNotes: () => ["Note from A"],
    };

    const mockStageB: StageDefinition = {
      stage: 2,
      slug: "mock-b",
      era: "B",
      summary: "B",
      status: "complete",
      stageSkills: [],
      stagedLunarFusion: true,
      extendCtx(ctx) {
        order.push("extend:B");
        const prev = ctx.marginalValueOf;
        ctx.marginalValueOf = (item) => (prev ? prev(item) : 0) + 0.5;
        return async () => {
          saved.push("save:B");
        };
      },
      describeStageNotes: (_ws, env) => [`Note from B for ${env.botName}`],
    };

    const overrides = composeStageOverrides([mockStageA, mockStageB], []);
    expect(overrides.stagedLunarFusion).toBe(true);

    const ctx = {} as MinecraftCtx;
    const env = { botName: "Alpha" } as LoopTrackEnv;
    const saveAll = await overrides.extendCtx!(ctx, env);
    expect(order).toEqual(["extend:A", "extend:B"]);
    expect(ctx.marginalValueOf?.("iron_ingot")).toBe(1.5);

    expect(overrides.extraNotes?.({} as Workspace)).toEqual(["Note from A", "Note from B for Alpha"]);

    expect(saveAll).toBeTypeOf("function");
    await saveAll!();
    expect(saved).toEqual(["save:A", "save:B"]);
  });
});
