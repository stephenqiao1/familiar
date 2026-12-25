import { describe, expect, it, vi } from "vitest";
import type Anthropic from "@anthropic-ai/sdk";
import { ClaudePlanner, cleanWants, estimateClaudeCostUsd, namePrompt, planPrompt, splitStaticPlannerPrompt } from "./claude-planner.js";

describe("planPrompt", () => {
  it("puts the current goal before the situation", () => {
    const prompt = planPrompt({
      situation: "health 20/20",
      currentGoal: { text: "build a shelter", steps: ["gather wood"], specs: [{ text: "gather wood" }], priority: 0.5, protected: false, doneWhen: null, reason: "", wants: [{ item: "torch", count: 8 }], watchFor: [], ifThen: [], holdBack: [], detail: [], expect: [], stepsDone: 0, stepDoneAt: null, setBy: "prefrontal", setAt: 0 },
    });
    expect(prompt).toBe("Current goal: build a shelter\nSteps (0 of 1 done): gather wood\nCarry: 8 torch\n\nSituation:\nhealth 20/20\n\nSet the goal.");
  });

  it("says when there is no goal yet", () => {
    expect(planPrompt({ situation: "x", currentGoal: null })).toMatch(/^Current goal: none yet\./);
  });
});

describe("cleanWants", () => {
  it("rounds counts, drops empty ones, and keeps one entry per item", () => {
    expect(cleanWants([{ item: "bread", count: 4.6 }, { item: "torch", count: 0 }, { item: "", count: 2 }, { item: "bread", count: 8 }])).toEqual([
      { item: "bread", count: 8 },
    ]);
  });

});

describe("what the planner is shown and asked, with the cortex on", () => {
  it("shows a step given in full, a graded hold-back, a protected goal and why it was woken", () => {
    const prompt = planPrompt({
      situation: "health 20/20",
      woken: "Step 1 is stuck: go_to failed 3 times. Plan another way.",
      currentGoal: {
        text: "fetch bread",
        steps: ["go to the chest", "eat"],
        specs: [{ text: "go to the chest", skill: "go_to", target: "pos:1,2,3", doneWhen: "within 3 of chest", giveUpWhen: "time is night" }, { text: "eat" }],
        priority: 0.8,
        protected: true,
        doneWhen: "need safety below 0.5",
        reason: "",
        wants: [],
        watchFor: [],
        ifThen: [],
        holdBack: [{ name: "flee", strength: 0.5, until: "step" }, { name: "eat", strength: 1 }, { name: "steady", strength: 1, until: 20 }],
        detail: [],
        expect: [{ what: "sees chest", when: "within 6 of base chest" }, { what: "not sees zombie" }],
        stepsDone: 1,
        stepDoneAt: null,
        setBy: "prefrontal",
        setAt: 0,
      },
    });
    expect(prompt).toBe(
      'Current goal: fetch bread (priority 0.8)\nThis goal is protected: it stands until "need safety below 0.5" is true, and your plan will wait until then.\n' +
        "Steps (1 of 2 done): go to the chest [skill go_to at pos:1,2,3; done when within 3 of chest; give up when time is night]; eat\nCarry: nothing in particular\n" +
        "Holding back: flee (strength 0.5, until its step is done), eat, steady (strength 1, for 20 s)\nExpecting: sees chest (when within 6 of base chest); not sees zombie\n\nSituation:\nhealth 20/20\n\nStep 1 is stuck: go_to failed 3 times. Plan another way.\n\nSet the goal.",
    );
  });

  it("shows a target-scoped hold-back with its `of` kind", () => {
    const prompt = planPrompt({
      situation: "s",
      currentGoal: {
        text: "spare friendlies",
        steps: [],
        specs: [],
        priority: 0.5,
        protected: false,
        doneWhen: null,
        reason: "",
        wants: [],
        watchFor: [],
        ifThen: [],
        holdBack: [{ name: "attack", of: "villager", strength: 1 }, { name: "attack", of: "wolf", strength: 0.5, until: 15 }],
        detail: [],
        expect: [],
        stepsDone: 0,
        stepDoneAt: null,
        setBy: "prefrontal",
        setAt: 0,
      },
    });
    expect(prompt).toContain("Holding back: attack of villager, attack of wolf (strength 0.5, for 15 s)");
  });

  it("lists the goals set aside under the current one, and says why a plan was sent back", () => {
    expect(planPrompt({ situation: "s", currentGoal: null, setAside: ["store the iron (step 2 of 4)", "explore"] })).toBe("Current goal: none yet.\nSet aside: store the iron (step 2 of 4)\nSet aside: explore\n\nSituation:\ns\n\nSet the goal.");
    expect(planPrompt({ situation: "s", currentGoal: null, sentBack: "One step looks poor." })).toBe("Current goal: none yet.\n\nSituation:\ns\n\nOne step looks poor.\n\nSet the goal.");
    expect(planPrompt({ situation: "s", currentGoal: null })).toBe("Current goal: none yet.\n\nSituation:\ns\n\nSet the goal.");
  });

  it("shows the planner its notes, and says so when it has none yet", () => {
    expect(planPrompt({ situation: "s", currentGoal: null, notes: [{ key: "ledge", text: "cannot be reached" }, { key: "chest", text: "empty" }] })).toBe(
      "Current goal: none yet.\n\nYour notes (2 of 5):\n- ledge: cannot be reached\n- chest: empty\n\nSituation:\ns\n\nSet the goal.",
    );
    expect(planPrompt({ situation: "s", currentGoal: null, notes: [] })).toContain("Your notes (0 of 5): none yet.");
    expect(planPrompt({ situation: "s", currentGoal: null })).not.toContain("notes");
  });

  it("asks for a routine's name with its steps, what it brings about and the names in use", () => {
    expect(namePrompt({ steps: [{ skill: "go_to", target: "nearest:chest" }, { skill: "take_items" }], doneWhen: "carrying 1 bread", taken: ["go_to", "eat"] })).toBe(
      "The agent has done this routine several times, and each time it brought about: carrying 1 bread\n1. go_to (nearest:chest)\n2. take_items\n\nIt will be kept as one ability of its own. Names already in use: go_to, eat.\nName it in one word and describe it in one line.",
    );
  });

  it("defaults to low effort and attaches an ephemeral prompt-cache breakpoint on the static system prompt", async () => {
    const calls: Record<string, unknown>[] = [];
    const fakeClient = {
      beta: {
        messages: {
          parse: async (params: Record<string, unknown>) => {
            calls.push(params);
            return {
              stop_reason: "end_turn",
              parsed_output: {
                goal: "Gather wood",
                steps: ["chop oak_log"],
                reason: "Need timber",
                stepsDone: 0,
                watchFor: [],
                ifThen: [],
                detail: [],
                holdBack: [],
                wants: [],
              },
            };
          },
        },
      },
    } as unknown as Anthropic;

    const planner = new ClaudePlanner({ client: fakeClient });
    await planner.plan({ situation: "health 20/20", currentGoal: null });
    await planner.plan({ situation: "health 19/20", currentGoal: null });

    expect(calls).toHaveLength(2);
    const first = calls[0]!;
    expect(first.max_tokens).toBe(4000);
    expect((first.output_config as { effort: string }).effort).toBe("low");
    expect(first.system).toEqual([
      {
        type: "text",
        text: expect.stringContaining("You are the planning part of an agent's brain."),
        cache_control: { type: "ephemeral" },
      },
    ]);
    // Pre-computed schema format object is reused identically across calls for deterministic prompt-cache hits.
    expect((first.output_config as { format: unknown }).format).toBe(
      (calls[1]!.output_config as { format: unknown }).format,
    );
  });

  it("moves Abilities, conditionsNote, and REFLEX_NOTE out of user planPrompt into the cached system prompt", async () => {
    const realisticSituation = [
      "You plan for a Minecraft player bot. It stays alive and keeps its things at base.",
      "Feels: focused.",
      "Health 18/20, food 16/20 (3 food items).",
      "Carrying: 4 oak_log, 3 cooked_beef.",
      "It is night, light level 9.",
      "Reflexes you may hold back (holdBack): flee, flinch, eat. Life-saving reflexes (surface, escape_hazard) cannot be held back.",
      'Conditions (for a step\'s doneWhen and giveUpWhen, and for what you expect), each written exactly in one of these forms: carrying <N> <item>; within <N> of <thing>; time is day|night.',
      "Recent: forage done.",
      "Abilities:",
      "- forage: Gather nearby natural resources such as logs, flint, or wild crops.",
      "- sleep: Go to an unoccupied bed and sleep through the night.",
      "What you have learned:",
      "- forage: worked 8 of 8 times.",
      "Keep the plan short.",
    ].join("\n");

    const split = splitStaticPlannerPrompt(realisticSituation);
    expect(split.staticSystem).toContain("Reflexes you may hold back (holdBack):");
    expect(split.staticSystem).toContain("Conditions (for a step's doneWhen and giveUpWhen");
    expect(split.staticSystem).toContain("Abilities:\n- forage:");
    expect(split.staticSystem).toContain("- sleep:");

    expect(split.dynamicSituation).not.toContain("Abilities:");
    expect(split.dynamicSituation).not.toContain("Reflexes you may hold back");
    expect(split.dynamicSituation).not.toContain("Conditions (for a step's doneWhen");
    expect(split.dynamicSituation).toContain("Health 18/20, food 16/20");
    expect(split.dynamicSituation).toContain("What you have learned:\n- forage: worked 8 of 8 times.");
    expect(split.dynamicSituation).toContain("Keep the plan short.");

    const calls: Record<string, unknown>[] = [];
    const fakeClient = {
      beta: {
        messages: {
          parse: async (params: Record<string, unknown>) => {
            calls.push(params);
            return {
              stop_reason: "end_turn",
              parsed_output: {
                goal: "Craft planks",
                steps: ["tinker planks"],
                reason: "Have logs",
                stepsDone: 0,
                watchFor: [],
                ifThen: [],
                detail: [],
                holdBack: [],
                wants: [],
              },
            };
          },
        },
      },
    } as unknown as Anthropic;

    const planner = new ClaudePlanner({ client: fakeClient });
    await planner.plan({ situation: realisticSituation, currentGoal: null });

    const sent = calls[0]!;
    const sysBlocks = sent.system as { type: string; text: string; cache_control: { type: string } }[];
    const userMessages = sent.messages as { role: string; content: string }[];

    expect(sysBlocks[0]!.cache_control).toEqual({ type: "ephemeral" });
    expect(sysBlocks[0]!.text).toContain("Abilities:\n- forage:");
    expect(sysBlocks[0]!.text).toContain("Reflexes you may hold back (holdBack):");
    expect(sysBlocks[0]!.text).toContain("Conditions (for a step's doneWhen and giveUpWhen");

    expect(userMessages[0]!.content).not.toContain("Abilities:");
    expect(userMessages[0]!.content).not.toContain("Reflexes you may hold back");
    expect(userMessages[0]!.content).not.toContain("Conditions (for a step's doneWhen");
    expect(userMessages[0]!.content).toContain("Health 18/20, food 16/20");
  });

  it("accumulates exact Anthropic token usage (including prompt cache write/read discounts) and drains via takeUsage()", async () => {
    let callIdx = 0;
    const fakeClient = {
      beta: {
        messages: {
          parse: async () => {
            callIdx++;
            return {
              model: "claude-sonnet-5-5",
              stop_reason: "end_turn",
              usage:
                callIdx === 1
                  ? {
                      input_tokens: 600,
                      cache_creation_input_tokens: 2000,
                      cache_read_input_tokens: 0,
                      output_tokens: 200,
                    }
                  : {
                      input_tokens: 550,
                      cache_creation_input_tokens: 0,
                      cache_read_input_tokens: 2000,
                      output_tokens: 180,
                    },
              parsed_output: {
                goal: "Gather wood",
                steps: ["forage"],
                reason: "Need logs",
                stepsDone: 0,
                watchFor: [],
                ifThen: [],
                detail: [],
                holdBack: [],
                wants: [],
              },
            };
          },
        },
      },
    } as unknown as Anthropic;

    const planner = new ClaudePlanner({ client: fakeClient });
    expect(planner.takeUsage()).toBeNull();

    await planner.plan({ situation: "Day 1", currentGoal: null });
    await planner.plan({ situation: "Day 1 retry", currentGoal: null });

    const drained = planner.takeUsage();
    expect(drained).not.toBeNull();
    expect(drained!.calls).toBe(2);
    expect(drained!.inputTokens).toBe(1150);
    expect(drained!.cacheWriteTokens).toBe(2000);
    expect(drained!.cacheReadTokens).toBe(2000);
    expect(drained!.outputTokens).toBe(380);
    const expectedUsd = estimateClaudeCostUsd("claude-sonnet-5-5", {
      inputTokens: 1150,
      cacheWriteTokens: 2000,
      cacheReadTokens: 2000,
      outputTokens: 380,
    });
    // Sonnet 5.5 per million: 1150 × 2 + 2000 × 2.50 + 2000 × 0.10 + 380 × 10.
    expect(expectedUsd).toBe(0.0113);
    expect(drained!.costUsd).toBe(0.0113);
    expect(planner.takeUsage()).toBeNull();
  });

  it("constrains steps[].skill and ifThen[].skill to active Abilities enum while adapting to newly learned skills", async () => {
    const formats: unknown[] = [];
    const requests: Record<string, unknown>[] = [];
    const fakeClient = {
      beta: {
        messages: {
          parse: async (params: Record<string, unknown>) => {
            requests.push(params);
            formats.push((params.output_config as { format: unknown }).format);
            return {
              stop_reason: "end_turn",
              parsed_output: {
                goal: "Chop logs",
                steps: [{ text: "Chop oak", skill: "harvest", doneWhen: "carrying 4 oak_log" }],
                reason: "Need wood",
                stepsDone: 0,
                watchFor: [],
                ifThen: [{ when: "zombie", skill: "flee" }],
                detail: [],
                holdBack: [],
                wants: [],
              },
            };
          },
        },
      },
    } as unknown as Anthropic;

    const planner = new ClaudePlanner({ client: fakeClient, extras: { steps: true } });
    const baseSit = "Health 20/20.\nAbilities:\n- harvest: Chop logs.\n- flee: Run from threats.";
    expect(splitStaticPlannerPrompt(baseSit).abilityNames).toEqual(["harvest", "flee"]);

    await planner.plan({ situation: baseSit, currentGoal: null });
    await planner.plan({ situation: "Health 19/20.\nAbilities:\n- harvest: Chop logs.\n- flee: Run from threats.", currentGoal: null });
    // Cached format reference is identical while the Abilities menu is unchanged
    expect(formats[0]).toBe(formats[1]);
    expect(JSON.stringify(formats[0])).toContain('"enum":["harvest","flee"]');

    // When a runtime-learned skill is added to Abilities, the enum updates automatically
    const learnedSit = `${baseSit}\n- chop_and_bank: Learned routine.`;
    await planner.plan({ situation: learnedSit, currentGoal: null });
    expect(formats[2]).not.toBe(formats[0]);
    expect(JSON.stringify(formats[2])).toContain('"enum":["harvest","flee","chop_and_bank"]');

    const base = { currentGoal: null, staticContext: "Abilities:\n- harvest: Chop logs.\n- flee: Run from threats." };
    await planner.plan({ ...base, abilityNames: ["harvest", "flee"], situation: "Ada's secret\nAbilities:\n- invented: private" });
    await planner.plan({ ...base, abilityNames: ["harvest", "flee", "chop_and_bank"], situation: "Bo's learned routine: chop_and_bank" });
    expect(formats[3]).toBe(formats[0]);
    expect(formats[4]).toBe(formats[2]);
    expect(requests[3]!.system).toEqual(requests[4]!.system);
    expect(JSON.stringify(requests[3]!.system)).not.toMatch(/secret|invented|chop_and_bank/);
    expect(JSON.stringify(requests[3]!.messages)).toContain("Ada's secret");
    expect(JSON.stringify(requests[4])).not.toMatch(/secret|invented/);
  });
});

describe("Claude planner compatibility", () => {
  it("selects Haiku's long rate per prompt and distinguishes 5-minute and hourly writes", () => {
    const tokens = { inputTokens: 1000, cacheWriteTokens: 1000, cacheReadTokens: 98000, outputTokens: 1000 };
    expect(estimateClaudeCostUsd("claude-haiku-5-5", tokens)).toBe(0.001705);
    expect(estimateClaudeCostUsd("claude-haiku-5-5", { ...tokens, inputTokens: 1001 })).toBe(0.0085255);
    expect(estimateClaudeCostUsd("claude-sonnet-5-6", { ...tokens, hourWrites: 1000 })).toBe(0.0258);
    expect(estimateClaudeCostUsd("claude-sonnet-4-6", tokens)).toBe(0.05115);
  });

  it.each([
    ["claude-sonnet-5-6", "xhigh", true], ["claude-sonnet-5-5", "xhigh", true],
    ["claude-haiku-5-5", "xhigh", false], ["claude-sonnet-4-6", "low", false],
    ["claude-haiku-4-5", undefined, false],
  ] as const)("uses supported effort and fallback options for %s", async (model, effort, fallback) => {
    const parse = vi.fn().mockResolvedValue({ parsed_output: { steps: [], wants: [], ifThen: [], holdBack: [] } });
    const client = { beta: { messages: { parse } } } as unknown as Anthropic;
    const planner = new ClaudePlanner({ model, effort: "xhigh", client });
    await planner.plan({ situation: "Day", currentGoal: null });
    await planner.review({ notes: [], memories: [], feeling: "" });
    await planner.nameRoutine({ steps: [], doneWhen: "done", taken: [] });
    expect(parse.mock.calls.map(([body]) => body.output_config.effort)).toEqual([effort, effort && "low", effort && "low"]);
    for (const [body] of parse.mock.calls) {
      expect(body.fallbacks).toBe(fallback ? "default" : undefined);
      expect(Boolean(body.betas)).toBe(fallback);
    }
  });

  it.each([["general_harms", 0.0051], ["reasoning_extraction", 0.0071]] as const)(
    "counts the server fallback once and checks the first refusal category %s", async (category, costUsd) => {
    const response = { model: "claude-sonnet-5-6", stop_reason: "refusal",
      content: [{ type: "fallback", trigger: { category } }], usage: {
      input_tokens: 600, output_tokens: 100, iterations: [
        { model: "claude-sonnet-5-6", type: "message", input_tokens: 1000, output_tokens: 0 },
        { model: "claude-opus-5-5", type: "fallback_message", input_tokens: 600, output_tokens: 100,
          cache_read_input_tokens: 1000, cache_creation_input_tokens: 100 },
      ],
    } };
    const client = { beta: { messages: { parse: async () => response } } } as unknown as Anthropic;
    const planner = new ClaudePlanner({ client });
    await expect(planner.plan({ situation: "Day", currentGoal: null })).rejects.toThrow("declined");
    expect(planner.takeUsage()).toEqual({ model: "mixed", calls: 2, inputTokens: 1600, cacheReadTokens: 1000,
      cacheWriteTokens: 100, outputTokens: 100, costUsd });
    expect(planner.takeUsage()).toBeNull();
  });
});
