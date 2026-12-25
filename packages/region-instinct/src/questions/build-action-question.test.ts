import { describe, expect, it } from "vitest";
import { createChainSkill } from "@familiar/core";
import type { Skill } from "@familiar/contracts";
import { buildActionQuestion } from "./build-action-question.js";

type Ctx = { hungry: boolean };
const skill = (name: string, canRun: (ctx: Ctx) => boolean): Skill<Ctx> => ({
  name,
  description: `${name} description`,
  canRun,
  run: async () => ({ status: "done" }),
});

describe("buildActionQuestion", () => {
  const skills = [
    skill("idle", () => true),
    skill("eat", (ctx) => ctx.hungry),
    skill("broken", () => {
      throw new Error("boom");
    }),
  ];

  it("offers only skills that can run, with their descriptions in the prompt", () => {
    const q = buildActionQuestion(skills, { hungry: false });
    expect(q).toMatchObject({ kind: "choice", id: "next_action", options: ["idle"] });
    expect(q.prompt).toContain("- idle: idle description");
    expect(q.prompt).not.toContain("eat");
    expect(q.prompt).not.toContain("broken");
  });

  it("always offers the running skill, marked as in progress, even if it could not be started now", () => {
    const q = buildActionQuestion(skills, { hungry: false }, undefined, "eat");
    expect(q.options).toEqual(["idle", "eat"]);
    expect(q.prompt).toContain("- eat: eat description (in progress: choose it to keep going)");
  });

  it("includes a skill once it can run", () => {
    const q = buildActionQuestion(skills, { hungry: true });
    expect(q.options).toEqual(["idle", "eat"]);
    expect(q.prompt).toContain("- eat: eat description");
  });

  it("puts the context before the question", () => {
    const q = buildActionQuestion(skills, { hungry: false }, "Safety first.");
    expect(q.prompt.startsWith("Safety first.\nWhich skill should the player do next?\n- idle")).toBe(true);
  });
});

it("shares a first-step check across routines only for the same target and decision", () => {
  const calls: (string | undefined)[] = [];
  const eat: Skill<Ctx> = {
    ...skill("eat", () => true),
    canRun(ctx, target) {
      calls.push(target);
      return ctx.hungry && target === "bread";
    },
  };
  const routines = ["bread", "apple", "bread", "apple"].map((target, i) =>
    createChainSkill({ name: String(i), description: target, steps: [{ primitive: "eat", target }] }, [eat]));
  const ctx = { hungry: true };
  expect(buildActionQuestion([eat, ...routines], ctx).options).toEqual(["0", "2"]);
  expect(calls).toEqual([undefined, "bread", "apple"]);
  ctx.hungry = false;
  expect(routines[0]!.canRun(ctx)).toBe(false);
  expect(buildActionQuestion(routines, ctx).options).toEqual([]);
  expect(calls).toEqual([undefined, "bread", "apple", "bread", "bread", "apple"]);
});
