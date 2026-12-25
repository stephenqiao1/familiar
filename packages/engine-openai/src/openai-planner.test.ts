import { describe, expect, it, vi } from "vitest";
import {
  buildOpenAIPlanSchema,
  estimateOpenAICostUsd,
  OpenAIPlanner,
  openaiRatesPerMTok,
} from "./openai-planner.js";

function assertStrictOpenAISchema(node: unknown, path = "$"): void {
  if (!node || typeof node !== "object") return;
  const obj = node as Record<string, unknown>;
  if (obj.type === "object") {
    expect(obj.additionalProperties, `${path}.additionalProperties`).toBe(false);
    const props = Object.keys((obj.properties as Record<string, unknown>) ?? {});
    expect(obj.required, `${path}.required`).toEqual(props);
    for (const [k, v] of Object.entries((obj.properties as Record<string, unknown>) ?? {})) {
      assertStrictOpenAISchema(v, `${path}.${k}`);
    }
  }
  if (obj.type === "array" && obj.items) {
    assertStrictOpenAISchema(obj.items, `${path}[]`);
  }
}

describe("OpenAIPlanner", () => {
  it("generates OpenAI strict-mode compliant JSON schemas across all PlannerExtras flags", () => {
    assertStrictOpenAISchema(buildOpenAIPlanSchema({}));
    assertStrictOpenAISchema(
      buildOpenAIPlanSchema({
        steps: true,
        holdBack: true,
        veto: true,
        priority: true,
        expect: true,
        notes: true,
        stack: true,
      }),
    );
  });

  it("sends strict json_schema requests, normalizes nullable step/holdBack/expect fields, and tracks cached token cost", async () => {
    let capturedUrl = "";
    let capturedBody: Record<string, unknown> = {};

    const mockFetch: typeof globalThis.fetch = async (input, init) => {
      capturedUrl = String(input);
      capturedBody = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          model: "gpt-4.1-mini-2025-04-14",
          choices: [
            {
              finish_reason: "stop",
              message: {
                content: JSON.stringify({
                  goal: "Harvest logs and craft a wooden pickaxe.",
                  steps: [
                    {
                      text: "Chop nearest tree",
                      skill: "harvest",
                      target: "nearest:log",
                      doneWhen: "carrying 4 log",
                      giveUpWhen: "sees hostile",
                    },
                    {
                      text: "Craft wooden pickaxe",
                      skill: "craft_item",
                      target: "auto-pick the best craftable Survival upgrade",
                      doneWhen: "carrying 1 pickaxe",
                      giveUpWhen: null,
                    },
                  ],
                  reason: "Need tools before mining stone.",
                  stepsDone: 0,
                  watchFor: ["cow"],
                  ifThen: [{ when: "creeper", skill: "flee", onStartle: null }],
                  detail: [],
                  holdBack: [
                    { name: "flee", of: null, strength: 0.4, untilStepDone: true, forSeconds: null },
                  ],
                  wants: [{ item: "birch_log", count: 4 }],
                  priority: 0.65,
                  expect: [{ what: "sees tree", when: null }],
                  notes: [{ key: "trees", text: "Birch forest surrounds camp.", dropWhen: null }],
                  dropNotes: [],
                  under: false,
                }),
              },
            },
          ],
          usage: {
            prompt_tokens: 6000,
            completion_tokens: 400,
            prompt_tokens_details: { cached_tokens: 5000 },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    const planner = new OpenAIPlanner({
      apiKey: "sk-test-key",
      model: "gpt-4.1-mini",
      extras: {
        steps: true,
        holdBack: true,
        veto: true,
        priority: true,
        expect: true,
        notes: true,
        stack: true,
      },
      fetch: mockFetch,
    });

    const plan = await planner.plan({
      situation:
        "You plan for a Minecraft player bot. It stays alive and keeps its things at base.\nHealth 20/20, food 20/20 (0 food items).\nAbilities:\n- harvest: Chop logs.\n- craft_item: Craft tools.\n- flee: Run away.",
      currentGoal: null,
    });

    expect(capturedUrl).toBe("https://api.openai.com/v1/chat/completions");
    expect(capturedBody.model).toBe("gpt-4.1-mini");
    expect((capturedBody.response_format as { type: string }).type).toBe("json_schema");

    // Nullable optional properties and placeholder auto-pick targets are normalized back to clean omitted fields
    expect(plan.steps[1]).toEqual({
      text: "Craft wooden pickaxe",
      skill: "craft_item",
      doneWhen: "carrying 1 pickaxe",
    });
    expect(plan.ifThen).toEqual([{ when: "creeper", skill: "flee" }]);
    expect(plan.holdBack).toEqual([{ name: "flee", strength: 0.4, until: "step" }]);
    expect(plan.expect).toEqual([{ what: "sees tree" }]);

    // 1,000 uncached input ($0.40/M = $0.0004) + 5,000 cached ($0.10/M = $0.0005) + 400 output ($1.60/M = $0.00064) = $0.00154
    const usage = planner.takeUsage();
    expect(usage).toEqual({
      model: "gpt-4.1-mini-2025-04-14",
      calls: 1,
      inputTokens: 1000,
      cacheWriteTokens: 0,
      cacheReadTokens: 5000,
      outputTokens: 400,
      costUsd: 0.00154,
    });
    expect(planner.takeUsage()).toBeNull();
  });

  it("calculates mini, nano, and flagship rates accurately", () => {
    expect(openaiRatesPerMTok("gpt-4.1-mini")).toEqual({
      inputPerMTok: 0.4,
      cachedInputPerMTok: 0.1,
      outputPerMTok: 1.6,
    });
    expect(
      estimateOpenAICostUsd("gpt-4.1-mini", {
        inputTokens: 1_000_000,
        cacheReadTokens: 1_000_000,
        outputTokens: 1_000_000,
      }),
    ).toBe(2.1);
  });

  it("constrains steps[].skill and ifThen[].skill to Abilities enum in strict mode and updates on learned skills", async () => {
    const schemaWithEnum = buildOpenAIPlanSchema({ steps: true }, ["harvest", "craft_item"]);
    assertStrictOpenAISchema(schemaWithEnum);
    const stepSkill = (
      (schemaWithEnum.properties.steps as { items: { properties: Record<string, unknown> } }).items.properties
        .skill as { enum?: unknown[] }
    ).enum;
    const ifThenSkill = (
      (schemaWithEnum.properties.ifThen as { items: { properties: Record<string, unknown> } }).items.properties
        .skill as { enum?: unknown[] }
    ).enum;
    expect(stepSkill).toEqual(["harvest", "craft_item", null]);
    expect(ifThenSkill).toEqual(["harvest", "craft_item"]);
  });
});

describe("OpenAI planner compatibility", () => {
  const request = { situation: "Day", currentGoal: null };
  const model = "gpt-6-luna";
  it("prices cached, written and ordinary tokens on both sides of the full prompt threshold", () => {
    const tokens = { inputTokens: 1000, cacheWriteTokens: 1000, cacheReadTokens: 270000, outputTokens: 1000 };
    expect(estimateOpenAICostUsd(model, tokens)).toBe(0.003425);
    expect(estimateOpenAICostUsd(model + "-2026-12-01", { ...tokens, inputTokens: 1001 })).toBe(0.0066002);
    expect(estimateOpenAICostUsd(model, { inputTokens: 0, cacheReadTokens: 1, outputTokens: 0 })).toBe(1e-8);
  });

  it.each([
    { message: { refusal: "declined" } },
    { message: { content: "{}" }, finish_reason: "length" },
    { message: { content: "{" } },
    { message: { content: "{}" } },
    { message: { content: null } },
  ])("rejects unusable outputs and drains reported usage once", async choice => {
    const planner = new OpenAIPlanner({ apiKey: "test", model,
      fetch: async () => Response.json({ choices: [choice], usage: { prompt_tokens: 4, completion_tokens: 1 } }) });
    await expect(planner.plan(request)).rejects.toThrow();
    expect(planner.takeUsage()).toMatchObject({ calls: 1, costUsd: 0.0000009 });
    expect(planner.takeUsage()).toBeNull();
  });

  it("defaults to Luna, respects provider overrides and omits effort on pinned mini", async () => {
    const calls: { model: string; reasoning_effort?: string }[] = [];
    const fetch: typeof globalThis.fetch = async (_, init) => {
      calls.push(JSON.parse(String(init?.body)));
      return Response.json({ choices: [{ message: { content: '{"notes":[],"dropNotes":[]}' } }] });
    };
    const ask = async () => new OpenAIPlanner({ apiKey: "test", fetch }).review({ notes: [], memories: [], feeling: "" });
    try {
      vi.stubEnv("FAMILIAR_OPENAI_MODEL", "");
      vi.stubEnv("FAMILIAR_PLANNER_MODEL", "claude-sonnet-5-5");
      vi.stubEnv("FAMILIAR_OPENAI_EFFORT", "max");
      await ask();
      vi.stubEnv("FAMILIAR_PLANNER_MODEL", model);
      await ask();
      vi.stubEnv("FAMILIAR_OPENAI_MODEL", "gpt-4.1-mini");
      await ask();
      vi.stubEnv("FAMILIAR_OPENAI_MODEL", model);
      vi.stubEnv("FAMILIAR_OPENAI_EFFORT", "unsupported");
      await ask();
      expect(calls.map(c => [c.model, c.reasoning_effort])).toEqual([
        [model, "xhigh"], [model, "xhigh"], ["gpt-4.1-mini", undefined], [model, "none"],
      ]);
    } finally { vi.unstubAllEnvs(); }
  });
});
