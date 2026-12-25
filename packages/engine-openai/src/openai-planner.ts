import { z } from "zod";
import type {
  Explained,
  ExplainRequest,
  ItemWant,
  NameRequest,
  Plan,
  Planner,
  PlannerUsage,
  PlanRequest,
  Review,
  ReviewRequest,
} from "@familiar/contracts";
import {
  addPlannerUsage,
  asHoldBack,
  cleanWants,
  CORTEX_ROLE,
  DEFAULT_ROLE,
  explainPrompt,
  namePrompt,
  planPrompt,
  reviewPrompt,
  plannerContext,
  type PlannerExtras,
} from "@familiar/engine-claude";

export interface OpenAIPlannerOptions {
  /** Default: OPENAI_API_KEY env var. */
  apiKey?: string;
  /** Default: OPENAI_BASE_URL env var, or "https://api.openai.com/v1". */
  baseUrl?: string;
  /** Default: FAMILIAR_OPENAI_MODEL env var, non-Claude FAMILIAR_PLANNER_MODEL, or "gpt-6-luna". */
  model?: string;
  /** Luna defaults to none. Omit unsupported settings on other models. */
  reasoningEffort?: "none" | "low" | "medium" | "high" | "xhigh" | "max";
  /** Who the agent is and how it should plan; put before every situation. */
  role?: string;
  /** What more a plan may say: steps in full, graded hold-backs, a priority, notes, etc. */
  extras?: PlannerExtras;
  /** HTTP implementation; tests pass a mock. Default: global fetch. */
  fetch?: typeof globalThis.fetch;
}

export interface JsonSchemaObject {
  type: "object";
  additionalProperties: false;
  required: string[];
  properties: Record<string, unknown>;
}

const DEFAULT_OPENAI_MODEL = "gpt-6-luna";
const DEFAULT_BASE_URL = "https://api.openai.com/v1";

function resolveDefaultOpenAIModel(): string {
  if (process.env.FAMILIAR_OPENAI_MODEL?.trim()) {
    return process.env.FAMILIAR_OPENAI_MODEL.trim();
  }
  const shared = process.env.FAMILIAR_PLANNER_MODEL?.trim();
  if (shared && !shared.toLowerCase().startsWith("claude-")) {
    return shared;
  }
  return DEFAULT_OPENAI_MODEL;
}

const luna = /^gpt-6-luna(?:-|$)/i;

function effortFor(model: string, effort?: string): OpenAIPlannerOptions["reasoningEffort"] {
  if (luna.test(model)) {
    switch (effort) {
      // Chat Completions rejects max on Luna. Use the highest supported setting directly.
      case "max": return "xhigh";
      case "low": case "medium": case "high": case "xhigh": return effort;
      default: return "none";
    }
  }
  if (/^(o[134](-|$)|gpt-5)/i.test(model) && (effort === "low" || effort === "medium" || effort === "high")) {
    return effort;
  }
  return undefined;
}

/**
 * Pricing per 1M tokens (`inputPerMTok`, `cachedInputPerMTok`, `outputPerMTok`) for OpenAI models.
 * Supports overriding via `FAMILIAR_LLM_INPUT_PER_MTOK` and `FAMILIAR_LLM_OUTPUT_PER_MTOK`.
 */
export function openaiRatesPerMTok(model: string, promptTokens = 0): {
  inputPerMTok: number;
  cachedInputPerMTok: number;
  cacheWritePerMTok?: number;
  outputPerMTok: number;
} {
  const envIn = Number(process.env.FAMILIAR_LLM_INPUT_PER_MTOK);
  const envOut = Number(process.env.FAMILIAR_LLM_OUTPUT_PER_MTOK);
  if (
    Number.isFinite(envIn) &&
    envIn >= 0 &&
    Number.isFinite(envOut) &&
    envOut >= 0 &&
    process.env.FAMILIAR_LLM_INPUT_PER_MTOK
  ) {
    if (luna.test(model)) return { inputPerMTok: envIn, cachedInputPerMTok: envIn * 0.1, cacheWritePerMTok: envIn * 1.25, outputPerMTok: envOut };
    return { inputPerMTok: envIn, cachedInputPerMTok: envIn * 0.25, outputPerMTok: envOut };
  }
  if (luna.test(model)) {
    return promptTokens > 272_000
      ? { inputPerMTok: 0.2, cachedInputPerMTok: 0.02, cacheWritePerMTok: 0.25, outputPerMTok: 0.75 }
      : { inputPerMTok: 0.1, cachedInputPerMTok: 0.01, cacheWritePerMTok: 0.125, outputPerMTok: 0.5 };
  }
  const m = model.toLowerCase();
  if (m.includes("nano")) {
    return { inputPerMTok: 0.1, cachedInputPerMTok: 0.025, outputPerMTok: 0.4 };
  }
  if (m.includes("gpt-4o-mini")) {
    return { inputPerMTok: 0.15, cachedInputPerMTok: 0.075, outputPerMTok: 0.6 };
  }
  if (m.includes("mini")) {
    if (m.startsWith("o3") || m.startsWith("o4")) {
      return { inputPerMTok: 1.1, cachedInputPerMTok: 0.275, outputPerMTok: 4.4 };
    }
    // Default mini tier: gpt-4.1-mini ($0.40 / $0.10 cached / $1.60 output)
    return { inputPerMTok: 0.4, cachedInputPerMTok: 0.1, outputPerMTok: 1.6 };
  }
  // Flagship tier: gpt-4.1 / gpt-4o / o3 ($2.00 / $0.50 cached / $8.00 output)
  return { inputPerMTok: 2.0, cachedInputPerMTok: 0.5, outputPerMTok: 8.0 };
}

export function estimateOpenAICostUsd(
  model: string,
  tokens: { inputTokens: number; cacheWriteTokens?: number; cacheReadTokens: number; outputTokens: number },
): number {
  const writes = tokens.cacheWriteTokens ?? 0;
  const { inputPerMTok, cachedInputPerMTok, cacheWritePerMTok, outputPerMTok } =
    openaiRatesPerMTok(model, tokens.inputTokens + writes + tokens.cacheReadTokens);
  const cost =
    (tokens.inputTokens * inputPerMTok +
      writes * (cacheWritePerMTok ?? inputPerMTok) +
      tokens.cacheReadTokens * cachedInputPerMTok +
      tokens.outputTokens * outputPerMTok) /
    1_000_000;
  return Math.round(cost * 1e9) / 1e9;
}

/**
 * Builds an OpenAI Strict Structured Outputs (`strict: true`) JSON Schema matching `ClaudePlanner`'s
 * exact `PlanSchema` + `PlannerExtras`. Every object level enforces `additionalProperties: false`
 * and lists all properties in `required` (representing optional fields as nullable types).
 */
export function buildOpenAIPlanSchema(
  extras: PlannerExtras = {},
  abilityNames?: readonly string[],
): JsonSchemaObject {
  const hasAbilityEnum = Boolean(abilityNames && abilityNames.length > 0);
  const stepsProp = extras.steps
    ? {
        type: "array",
        description:
          "A few short steps toward the goal, in order. Give each a doneWhen wherever the vocabulary can say it: steps with one are carried out and finished without waiting for you.",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["text", "skill", "target", "doneWhen", "giveUpWhen"],
          properties: {
            text: { type: "string", description: "The step in a few words." },
            skill: {
              type: ["string", "null"],
              ...(hasAbilityEnum ? { enum: [...abilityNames!, null] } : {}),
              description:
                "The name of one of the listed abilities that does this step, or null if no single ability does it.",
            },
            target: {
              type: ["string", "null"],
              description: "What the ability is aimed at: an id from the situation, or null if it needs none.",
            },
            doneWhen: {
              type: ["string", "null"],
              description:
                "When the step is finished, written in the exact condition vocabulary the situation gives. Null when the vocabulary cannot say it: the step is then finished when its ability ends.",
            },
            giveUpWhen: {
              type: ["string", "null"],
              description:
                "Something that, if it comes true while the step is under way, means stop trying it and plan again, in the same vocabulary, or null if there is no such moment. It counts only when it comes true: if it is true already as the step begins, the step goes ahead.",
            },
          },
        },
      }
    : {
        type: "array",
        description: "A few short steps toward the goal, in order.",
        items: { type: "string" },
      };

  const holdBackProp = !extras.holdBack
    ? {
        type: "array",
        description:
          "Reflexes to hold back while pursuing this goal, from the list the situation gives. Life-saving reflexes cannot be held back. Empty unless the goal needs it.",
        items: { type: "string" },
      }
    : extras.veto
      ? {
          type: "array",
          description:
            "Reflexes to hold back while pursuing this goal, and at most 2 abilities the agent must not choose, each with how strongly and until when. Empty unless the goal needs it.",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["name", "of", "strength", "untilStepDone", "forSeconds"],
            properties: {
              name: {
                type: "string",
                description: "A reflex from the list the situation gives, or one of the listed abilities.",
              },
              of: {
                type: ["string", "null"],
                description:
                  "For an ability only: the kind of thing it must not be aimed at, or null to hold it back for all targets.",
              },
              strength: {
                type: "number",
                description: "How far to hold it back, from 0 (not at all) to 1 (as far as it can be).",
              },
              untilStepDone: {
                type: ["boolean", "null"],
                description: "True to hold it back only until the current step is finished, else null.",
              },
              forSeconds: {
                type: ["number", "null"],
                description: "Hold it back for this many seconds only, or null for as long as the goal.",
              },
            },
          },
        }
      : {
          type: "array",
          description:
            "Reflexes to hold back while pursuing this goal, each with how strongly and until when. Empty unless the goal needs it.",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["name", "strength", "untilStepDone", "forSeconds"],
            properties: {
              name: { type: "string", description: "A reflex from the list the situation gives." },
              strength: {
                type: "number",
                description: "How far to hold it back, from 0 (not at all) to 1 (as far as it can be).",
              },
              untilStepDone: {
                type: ["boolean", "null"],
                description: "True to hold it back only until the current step is finished, else null.",
              },
              forSeconds: {
                type: ["number", "null"],
                description: "Hold it back for this many seconds only, or null for as long as the goal.",
              },
            },
          },
        };

  const properties: Record<string, unknown> = {
    goal: {
      type: "string",
      description: "One sentence: what the agent should be working toward right now.",
    },
    steps: stepsProp,
    reason: {
      type: "string",
      description: "One sentence: why this goal, given the situation.",
    },
    stepsDone: {
      type: "integer",
      description:
        "How many of the CURRENT goal's steps (as listed in the message, in order) are finished now, judging by the situation. 0 if there is no current goal.",
    },
    watchFor: {
      type: "array",
      description:
        "Kinds of things to watch for while pursuing this goal, by the names the situation uses. Empty if there is nothing to look for.",
      items: { type: "string" },
    },
    ifThen: {
      type: "array",
      description:
        "Up to 3 responses to load in advance. The agent's fastest layer fires one the moment its thing appears. Empty if none.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["when", "skill", "onStartle"],
        properties: {
          when: { type: "string", description: "A kind of thing by name, as in watchFor." },
          skill: {
            type: "string",
            ...(hasAbilityEnum ? { enum: [...abilityNames!] } : {}),
            description: "The name of one of the listed abilities to do the moment it appears.",
          },
          onStartle: {
            type: ["boolean", "null"],
            description:
              "True to make this a prepared action released by any sudden fright; null or false otherwise. At most one.",
          },
        },
      },
    },
    detail: {
      type: "array",
      description:
        "Up to 5 kinds of things by name or ids from the situation to be told about in full from now on. Empty if what you are shown is enough.",
      items: { type: "string" },
    },
    holdBack: holdBackProp,
    wants: {
      type: "array",
      description:
        "Every item the agent should carry for this goal, including what it needs to stay alive. Empty means storage is not part of this goal.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["item", "count"],
        properties: {
          item: { type: "string", description: "The item's name as shown in the situation." },
          count: { type: "integer", description: "How many the agent should carry, a whole number above 0." },
        },
      },
    },
  };

  if (extras.priority) {
    properties.priority = {
      type: "number",
      description: "How much this goal matters, from 0 to 1. 0.5 is an ordinary goal.",
    };
  }

  if (extras.expect) {
    properties.expect = {
      type: "array",
      description:
        "Up to 3 things you expect to find in the world while pursuing this goal (for example \"sees chest\" when \"within 4 of base chest\"). Not where a step will take you or what it will get you: a step's doneWhen says that. If one turns out not to be so, you are told at once. Empty if none.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["what", "when"],
        properties: {
          what: {
            type: "string",
            description: "What should be so, as a condition in the vocabulary the situation gives.",
          },
          when: {
            type: ["string", "null"],
            description: "When it should be so, in the same vocabulary, or null if it should always be so.",
          },
        },
      },
    };
  }

  if (extras.notes) {
    properties.notes = {
      type: "array",
      description:
        "The notes you want to have next time, at most 5: repeat each note you were shown that you still need, and add any new one. Empty if none.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["key", "text", "dropWhen"],
        properties: {
          key: { type: "string", description: "A word or two to name the note by." },
          text: { type: "string", description: "One short line." },
          dropWhen: { type: ["string", "null"], description: "When this note stops being true, as one condition in the vocabulary the situation gives (for example \"within 2 of base chest\" for a note that you cannot reach it). The note is dropped by itself the moment that is so. Give one for every note that says how the world or the agent is; null for a note of what was tried or decided." },
        },
      },
    };
    properties.dropNotes = {
      type: "array",
      description: "Keys of notes you no longer need, to drop at once. Empty if none.",
      items: { type: "string" },
    };
  }

  if (extras.stack) {
    properties.under = {
      type: "boolean",
      description:
        "True only when this goal is a detour that must come first so the current goal is set aside and returns when done; false otherwise.",
    };
  }

  return {
    type: "object",
    additionalProperties: false,
    required: Object.keys(properties),
    properties,
  };
}

const REVIEW_JSON_SCHEMA: JsonSchemaObject = {
  type: "object",
  additionalProperties: false,
  required: ["notes", "dropNotes"],
  properties: {
    notes: {
      type: "array",
      description:
        "Every note to keep from now on: each one you were shown that is still worth keeping, and any new one. At most 5.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["key", "text", "dropWhen"],
        properties: {
          key: { type: "string", description: "A short name for the note." },
          text: { type: "string", description: "One line." },
          dropWhen: { type: ["string", "null"], description: "When this note stops being true, as one condition in the vocabulary the situation gives (for example \"within 2 of base chest\" for a note that you cannot reach it). The note is dropped by itself the moment that is so. Give one for every note that says how the world or the agent is; null for a note of what was tried or decided." },
        },
      },
    },
    dropNotes: {
      type: "array",
      description: "Keys of notes to drop at once. Empty for none.",
      items: { type: "string" },
    },
  },
};

const EXPLAIN_JSON_SCHEMA: JsonSchemaObject = {
  type: "object",
  additionalProperties: false,
  required: ["why", "because", "so"],
  properties: {
    why: { type: "string", description: "The reasoning, in one or two lines." },
    because: { type: "string", description: "One fact, word for word, from a try that gave nothing." },
    so: {
      anyOf: [
        { type: "null" },
        {
          type: "object",
          additionalProperties: false,
          required: ["skill", "target"],
          properties: {
            skill: { type: "string", description: "One of the listed abilities." },
            target: { anyOf: [{ type: "string" }, { type: "null" }], description: "What to aim it at, or null." },
          },
        },
      ],
    },
  },
};

const NAME_JSON_SCHEMA: JsonSchemaObject = {
  type: "object",
  additionalProperties: false,
  required: ["name", "description"],
  properties: {
    name: {
      type: "string",
      description:
        "One word, in lowercase letters (underscores allowed), that names what the routine does. Not one of the names already in use.",
    },
    description: {
      type: "string",
      description: "One short line saying what it does, as the other abilities are described.",
    },
  },
};

interface OpenAIChatCompletionResponse {
  model?: string;
  choices?: {
    finish_reason?: string;
    message?: {
      content?: string | null;
      refusal?: string | null;
    };
  }[];
  usage?: {
    prompt_tokens?: number | null;
    completion_tokens?: number | null;
    prompt_tokens_details?: {
      cached_tokens?: number | null;
      cache_write_tokens?: number | null;
    } | null;
  } | null;
  error?: {
    message?: string;
    code?: string;
  };
}

interface RawOpenAIStep {
  text: string;
  skill?: string | null;
  target?: string | null;
  doneWhen?: string | null;
  giveUpWhen?: string | null;
}

interface RawOpenAIHoldBack {
  name: string;
  strength: number;
  untilStepDone?: boolean | null;
  forSeconds?: number | null;
  of?: string | null;
}

function isPlaceholderTarget(raw: string | undefined): boolean {
  if (!raw) return true;
  const clean = raw.trim().toLowerCase();
  return (
    clean === "" ||
    clean === "none" ||
    clean === "auto" ||
    clean.startsWith("auto-pick") ||
    clean.startsWith("auto pick")
  );
}

function cleanOpenAIStep(step: string | RawOpenAIStep): Plan["steps"][number] {
  if (typeof step === "string") return step;
  const text = step.text;
  const skill = step.skill?.trim() || undefined;
  const rawTarget = step.target?.trim() || undefined;
  const target = skill && rawTarget && !isPlaceholderTarget(rawTarget) ? rawTarget : undefined;
  const doneWhen = step.doneWhen?.trim() || undefined;
  const giveUpWhen = step.giveUpWhen?.trim() || undefined;
  return {
    text,
    ...(skill ? { skill } : {}),
    ...(target ? { target } : {}),
    ...(doneWhen ? { doneWhen } : {}),
    ...(giveUpWhen ? { giveUpWhen } : {}),
  };
}

/** Plans with OpenAI Structured Outputs (`strict: true` JSON Schema) and automatic prefix prompt caching. */
/** A note as the model gave it: a null or empty `dropWhen` is none. */
const cleanNote = (n: { key: string; text: string; dropWhen?: string | null }) => ({ key: n.key, text: n.text, ...(n.dropWhen?.trim() ? { dropWhen: n.dropWhen.trim() } : {}) });

export class OpenAIPlanner implements Planner {
  readonly name = "openai";
  private readonly apiKey: string | undefined;
  private readonly baseUrl: string;
  readonly model: string;
  private readonly reasoningEffort: OpenAIPlannerOptions["reasoningEffort"];
  private readonly role: string;
  private readonly extras: PlannerExtras;
  private readonly planSchema: JsonSchemaObject;
  private readonly validators = new WeakMap<JsonSchemaObject, z.ZodType>();
  private readonly schemaCache = new Map<string, JsonSchemaObject>();
  private readonly fetchImpl: typeof globalThis.fetch;
  private pendingUsage: PlannerUsage | null = null;

  constructor(options: OpenAIPlannerOptions = {}) {
    this.apiKey = options.apiKey ?? process.env.OPENAI_API_KEY;
    this.baseUrl = (options.baseUrl ?? (process.env.OPENAI_BASE_URL || DEFAULT_BASE_URL)).replace(/\/+$/, "");
    this.model = options.model ?? resolveDefaultOpenAIModel();
    this.reasoningEffort = effortFor(this.model, options.reasoningEffort ?? process.env.FAMILIAR_OPENAI_EFFORT);
    this.fetchImpl = options.fetch ?? globalThis.fetch;
    const extras = options.extras ?? {};
    this.extras = extras;
    this.role =
      options.role ??
      [
        DEFAULT_ROLE,
        ...(extras.steps ? [CORTEX_ROLE.steps] : []),
        ...(extras.holdBack ? [CORTEX_ROLE.holdBack] : []),
        ...(extras.priority ? [CORTEX_ROLE.priority] : []),
        ...(extras.expect ? [CORTEX_ROLE.expect] : []),
        ...(extras.notes ? [CORTEX_ROLE.notes] : []),
        ...(extras.worth ? [CORTEX_ROLE.worth] : []),
        ...(extras.stack ? [CORTEX_ROLE.stack] : []),
        ...(extras.veto ? [CORTEX_ROLE.veto] : []),
      ].join(" ");
    this.planSchema = buildOpenAIPlanSchema(extras);
  }

  private schemaForAbilities(abilityNames: readonly string[]): JsonSchemaObject {
    if (abilityNames.length === 0) return this.planSchema;
    const key = abilityNames.join(",");
    let cached = this.schemaCache.get(key);
    if (!cached) {
      cached = buildOpenAIPlanSchema(this.extras, abilityNames);
      if (this.schemaCache.size >= 8) this.schemaCache.delete(this.schemaCache.keys().next().value!);
      this.schemaCache.set(key, cached);
    }
    return cached;
  }

  private recordResponseUsage(response: OpenAIChatCompletionResponse): void {
    const u = response.usage;
    if (!u) return;
    const model = response.model || this.model;
    const total = Math.max(0, u.prompt_tokens ?? 0);
    const read = Math.min(total, Math.max(0, u.prompt_tokens_details?.cached_tokens ?? 0));
    const written = Math.min(total - read, Math.max(0, u.prompt_tokens_details?.cache_write_tokens ?? 0));
    const tokens = {
      inputTokens: total - read - written,
      cacheReadTokens: read,
      cacheWriteTokens: written,
      // completion_tokens already includes reasoning.
      outputTokens: Math.max(0, u.completion_tokens ?? 0),
    };
    this.pendingUsage = addPlannerUsage(this.pendingUsage, {
      model, calls: 1, ...tokens, costUsd: estimateOpenAICostUsd(model, tokens),
    });
  }

  takeUsage(): PlannerUsage | null {
    const out = this.pendingUsage;
    this.pendingUsage = null;
    return out;
  }

  private async completeStructured<T>(
    params: {
      schemaName: string;
      schema: JsonSchemaObject;
      messages: { role: "system" | "user"; content: string }[];
      maxCompletionTokens: number;
    },
    signal?: AbortSignal,
  ): Promise<T> {
    const key = this.apiKey ?? process.env.OPENAI_API_KEY;
    if (!key) {
      throw new Error("OPENAI_API_KEY is not set (add OPENAI_API_KEY=sk-... to .env)");
    }

    const body: Record<string, unknown> = {
      model: this.model,
      messages: params.messages,
      max_completion_tokens: params.maxCompletionTokens,
      response_format: {
        type: "json_schema",
        json_schema: {
          name: params.schemaName,
          strict: true,
          schema: params.schema,
        },
      },
    };
    if (this.reasoningEffort) {
      body.reasoning_effort = this.reasoningEffort;
    }

    const res = await this.fetchImpl(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify(body),
      ...(signal ? { signal } : {}),
    });

    const rawText = await res.text();
    let payload: OpenAIChatCompletionResponse;
    try {
      payload = JSON.parse(rawText) as OpenAIChatCompletionResponse;
    } catch {
      throw Object.assign(new Error(`OpenAI planner returned non-JSON HTTP ${res.status}: ${rawText.slice(0, 200)}`), { status: res.status });
    }

    if (!res.ok) {
      throw Object.assign(new Error(
        `OpenAI planner HTTP ${res.status}: ${payload.error?.message || rawText.slice(0, 200)}`,
      ), { status: res.status, code: payload.error?.code });
    }

    this.recordResponseUsage(payload);

    const choice = payload.choices?.[0];
    if (choice?.message?.refusal) {
      throw new Error(`planner declined to plan: ${choice.message.refusal}`);
    }
    const content = choice?.message?.content;
    if (!content || (choice?.finish_reason && choice.finish_reason !== "stop")) {
      throw new Error(`planner gave no output (finish reason: ${choice?.finish_reason ?? "unknown"})`);
    }
    let validator = this.validators.get(params.schema);
    if (!validator) {
      validator = z.fromJSONSchema(params.schema as z.core.JSONSchema.JSONSchema);
      this.validators.set(params.schema, validator);
    }
    const result = validator.safeParse(JSON.parse(content));
    if (!result.success) throw new Error("Invalid " + params.schemaName + " response");
    return result.data as T;
  }

  async plan(request: PlanRequest, signal?: AbortSignal): Promise<Plan> {
    const { staticSystem, abilityNames, dynamicSituation } = plannerContext(request);
    const systemText = [this.role, request.staticContext, staticSystem].filter(Boolean).join("\n\n");

    const raw = await this.completeStructured<{
      goal: string;
      steps: (string | RawOpenAIStep)[];
      reason: string;
      stepsDone: number;
      watchFor: string[];
      ifThen: { when: string; skill: string; onStartle?: boolean | null }[];
      detail: string[];
      holdBack: (string | RawOpenAIHoldBack)[];
      wants: ItemWant[];
      priority?: number;
      expect?: { what: string; when?: string | null }[];
      notes?: { key: string; text: string; dropWhen?: string | null }[];
      dropNotes?: string[];
      under?: boolean;
    }>(
      {
        schemaName: "familiar_plan",
        schema: this.schemaForAbilities(abilityNames),
        maxCompletionTokens: 2500,
        messages: [
          { role: "system", content: systemText },
          { role: "user", content: planPrompt(request, dynamicSituation) },
        ],
      },
      signal,
    );

    return {
      goal: raw.goal,
      steps: raw.steps.map(cleanOpenAIStep),
      reason: raw.reason,
      stepsDone: raw.stepsDone,
      watchFor: raw.watchFor,
      ifThen: raw.ifThen
        .filter((r) => r.when && r.skill)
        .slice(0, 3)
        .map(({ when, skill, onStartle }) => ({
          when,
          skill,
          ...(onStartle ? { onStartle: true } : {}),
        })),
      detail: raw.detail,
      holdBack: raw.holdBack
        .filter((h) => (typeof h === "string" ? Boolean(h) : Boolean(h.name)))
        .map((h) =>
          typeof h === "string"
            ? asHoldBack(h)
            : asHoldBack({
                name: h.name,
                strength: h.strength,
                untilStepDone: h.untilStepDone ?? undefined,
                forSeconds: h.forSeconds ?? undefined,
                of: h.of ?? undefined,
              }),
        ),
      wants: cleanWants(raw.wants),
      ...(raw.priority === undefined ? {} : { priority: raw.priority }),
      ...(raw.expect === undefined
        ? {}
        : {
            expect: raw.expect.map((e) => ({
              what: e.what,
              ...(e.when?.trim() ? { when: e.when.trim() } : {}),
            })),
          }),
      ...(raw.notes === undefined ? {} : { notes: raw.notes.map(cleanNote) }),
      ...(raw.dropNotes === undefined ? {} : { dropNotes: raw.dropNotes }),
      ...(raw.under === undefined ? {} : { under: raw.under }),
    };
  }

  async review(request: ReviewRequest, signal?: AbortSignal): Promise<Review> {
    return this.completeStructured<Review>(
      {
        schemaName: "familiar_review",
        schema: REVIEW_JSON_SCHEMA,
        maxCompletionTokens: 1500,
        messages: [{ role: "user", content: reviewPrompt(request) }],
      },
      signal,
    );
  }

  async explain(request: ExplainRequest, signal?: AbortSignal): Promise<Explained> {
    return this.completeStructured<Explained>(
      {
        schemaName: "familiar_explain",
        // (`because` can only be one of the facts that may explain it: the answer is then one later tries can test.)
        schema: { ...EXPLAIN_JSON_SCHEMA, properties: { ...EXPLAIN_JSON_SCHEMA.properties, because: { type: "string", enum: request.mayBe } } },
        maxCompletionTokens: 600,
        messages: [{ role: "user", content: explainPrompt(request) }],
      },
      signal,
    );
  }

  async nameRoutine(
    request: NameRequest,
    signal?: AbortSignal,
  ): Promise<{ name: string; description: string }> {
    return this.completeStructured<{ name: string; description: string }>(
      {
        schemaName: "familiar_routine_name",
        schema: NAME_JSON_SCHEMA,
        maxCompletionTokens: 500,
        messages: [{ role: "user", content: namePrompt(request) }],
      },
      signal,
    );
  }
}
