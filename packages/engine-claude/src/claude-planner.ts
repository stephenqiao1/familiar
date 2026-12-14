import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { Goal, ItemWant, NameRequest, Plan, Planner, PlannerUsage, PlanRequest, Review, ReviewRequest, ExplainRequest } from "@familiar/contracts";
import { asHoldBack, CORTEX_ROLE, DROP_NOTES, EXPECT, fullHoldBack, NOTES, fullSteps, fullStepsFor, PRIORITY, UNDER, vetoHoldBack, type PlannerExtras } from "./plan-extras.js";
import { z } from "zod";

export interface ClaudePlannerOptions {
  /** Default: a client that reads ANTHROPIC_API_KEY (or another configured credential). */
  client?: Anthropic;
  /** Default: FAMILIAR_PLANNER_MODEL env var, or "claude-sonnet-5-5". */
  model?: string;
  /** How hard the model thinks. Default: FAMILIAR_PLANNER_EFFORT env var, or "low". */
  effort?: "low" | "medium" | "high" | "xhigh" | "max";
  /** Who the agent is and how it should plan; put before every situation. */
  role?: string;
  /** What more a plan may say: steps in full, graded hold-backs, a priority. Default: none of them (steps are text, a hold-back is a name). */
  extras?: PlannerExtras;
}

function buildIfThenSchema(abilityNames?: readonly string[]) {
  const skillField =
    abilityNames && abilityNames.length > 0
      ? z.enum(abilityNames as [string, ...string[]])
      : z.string();
  return z
    .array(
      z.object({
        when: z.string().describe("A kind of thing by name, as in watchFor."),
        skill: skillField.describe("The name of one of the listed abilities to do the moment it appears."),
        onStartle: z
          .boolean()
          .optional()
          .describe("True to make this a prepared action: any sudden fright (a bang, a hit from nowhere) releases it at once, whatever caused the fright. At most one."),
      }),
    )
    .describe(
      "Up to 3 responses to load in advance. The agent's fastest layer fires one the moment its thing " +
        "appears, without waiting for you. Use it for things that will need a reaction faster than you can plan. Empty if none.",
    );
}

const PlanSchema = z.object({
  goal: z.string().describe("One sentence: what the agent should be working toward right now."),
  steps: z.array(z.string()).describe("A few short steps toward the goal, in order."),
  reason: z.string().describe("One sentence: why this goal, given the situation."),
  stepsDone: z
    .number()
    .describe("How many of the CURRENT goal's steps (as listed in the message, in order) are finished now, judging by the situation. 0 if there is no current goal."),
  watchFor: z
    .array(z.string())
    .describe(
      "Kinds of things to watch for while pursuing this goal, by the names the situation uses (a creature kind, an object kind, or another agent). " +
        "When one comes into view the agent heads to it at once. Empty if there is nothing to look for.",
    ),
  ifThen: buildIfThenSchema(),
  detail: z
    .array(z.string())
    .describe(
      "What you want to be told about in full from now on: up to 5 kinds of things by name or ids from the situation. " +
        "The situation you are shown is a selection: only what matters most is given in detail, and the rest is counted (\"Not shown\"). " +
        "Name here anything counted or brief that your plan needs. Empty if what you are shown is enough.",
    ),
  holdBack: z
    .array(z.string())
    .describe(
      "Reflexes to hold back while pursuing this goal, from the list the situation gives (for example flee, when the goal is to stand and fight). " +
        "Held-back reflexes fire much more weakly. Life-saving reflexes cannot be held back. Empty unless the goal needs it.",
    ),
  wants: z
    .array(
      z.object({
        item: z.string().describe("The item's name as shown in the situation."),
        count: z.number().describe("How many the agent should carry, a whole number above 0."),
      }),
    )
    .describe(
      "Every item the agent should carry for this goal, including what it needs to stay alive " +
        "(food, a weapon, tools). Taking from storage fetches these; storing keeps these and puts " +
        "everything else away. Empty means storage is not part of this goal.",
    ),
});

export const DEFAULT_ROLE =
  "You are the planning part of an agent's brain. Faster parts of the brain handle reflexes " +
  "and moment-to-moment choices; your job is to set the goal they work toward. Keep the goal " +
  "concrete and reachable with the listed abilities. Keep the current goal unless the " +
  "situation gives a reason to change it. You also decide what the agent carries: list it in " +
  "wants, using what the situation says is in storage. You can also tune the reflexes: load a " +
  "response in ifThen for something that will need a faster reaction than you can give, and name " +
  "in holdBack a reflex that would get in the way of the goal. The situation you are shown is a " +
  "selection: what matters most is given in detail and the rest is only counted (\"Not shown\"). " +
  "If your plan needs something that is counted or missing, name its kind in detail and you will be told of it in full.";

const EFFORTS = new Set<NonNullable<ClaudePlannerOptions["effort"]>>(["low", "medium", "high", "xhigh", "max"]);

function resolveDefaultEffort(): NonNullable<ClaudePlannerOptions["effort"]> {
  const env = process.env.FAMILIAR_PLANNER_EFFORT as NonNullable<ClaudePlannerOptions["effort"]> | undefined;
  return env && EFFORTS.has(env) ? env : "low";
}

/**
 * Pricing per 1M tokens (`[inputPerMTok, outputPerMTok]`) for Anthropic Claude models.
 * 5-minute ephemeral cache writes cost `1.25×` input; cache reads cost `0.10×` input.
 */
export function claudeRatesPerMTok(model: string): { inputPerMTok: number; outputPerMTok: number } {
  const envIn = Number(process.env.FAMILIAR_LLM_INPUT_PER_MTOK);
  const envOut = Number(process.env.FAMILIAR_LLM_OUTPUT_PER_MTOK);
  if (Number.isFinite(envIn) && envIn >= 0 && Number.isFinite(envOut) && envOut >= 0 && process.env.FAMILIAR_LLM_INPUT_PER_MTOK) {
    return { inputPerMTok: envIn, outputPerMTok: envOut };
  }
  const m = model.toLowerCase();
  if (m.includes("haiku")) {
    if (m.includes("3-5") || m.includes("3.5")) return { inputPerMTok: 0.8, outputPerMTok: 4.0 };
    return { inputPerMTok: 1.0, outputPerMTok: 5.0 };
  }
  if (m.includes("opus")) {
    if (m.includes("4-5") || m.includes("4.5") || m.includes("4-6") || m.includes("4.6") || m.includes("4-7") || m.includes("4.7") || m.includes("opus-5")) {
      return { inputPerMTok: 5.0, outputPerMTok: 25.0 };
    }
    return { inputPerMTok: 15.0, outputPerMTok: 75.0 };
  }
  // Default: Claude Sonnet ($3 / MTok input, $15 / MTok output)
  return { inputPerMTok: 3.0, outputPerMTok: 15.0 };
}

export function estimateClaudeCostUsd(
  model: string,
  tokens: { inputTokens: number; cacheWriteTokens: number; cacheReadTokens: number; outputTokens: number },
): number {
  const { inputPerMTok, outputPerMTok } = claudeRatesPerMTok(model);
  const cost =
    (tokens.inputTokens * inputPerMTok +
      tokens.cacheWriteTokens * (inputPerMTok * 1.25) +
      tokens.cacheReadTokens * (inputPerMTok * 0.1) +
      tokens.outputTokens * outputPerMTok) /
    1_000_000;
  return Math.round(cost * 1_000_000) / 1_000_000;
}

/** Plans with Claude: describes the situation, gets back a goal, steps and reason as JSON. */
export class ClaudePlanner implements Planner {
  readonly name = "claude";
  private readonly client: Anthropic;
  private readonly model: string;
  private readonly effort: NonNullable<ClaudePlannerOptions["effort"]>;
  private readonly role: string;
  private readonly extras: PlannerExtras;
  private readonly schema: typeof PlanSchema;
  private readonly outputFormat: ReturnType<typeof betaZodOutputFormat<typeof PlanSchema>>;
  private readonly formatCache = new Map<string, ReturnType<typeof betaZodOutputFormat<typeof PlanSchema>>>();
  private readonly reviewFormat = betaZodOutputFormat(ReviewSchema);
  private readonly nameFormat = betaZodOutputFormat(NameSchema);
  private pendingUsage: PlannerUsage | null = null;

  constructor(options: ClaudePlannerOptions = {}) {
    this.client = options.client ?? new Anthropic();
    this.model = options.model ?? (process.env.FAMILIAR_PLANNER_MODEL || "claude-sonnet-5-5");
    this.effort = options.effort ?? resolveDefaultEffort();
    const extras = options.extras ?? {};
    this.extras = extras;
    this.role = options.role ?? [DEFAULT_ROLE, ...(extras.steps ? [CORTEX_ROLE.steps] : []), ...(extras.holdBack ? [CORTEX_ROLE.holdBack] : []), ...(extras.priority ? [CORTEX_ROLE.priority] : []), ...(extras.expect ? [CORTEX_ROLE.expect] : []), ...(extras.notes ? [CORTEX_ROLE.notes] : []), ...(extras.worth ? [CORTEX_ROLE.worth] : []), ...(extras.stack ? [CORTEX_ROLE.stack] : []), ...(extras.veto ? [CORTEX_ROLE.veto] : [])].join(" ");
    this.schema = this.buildSchema();
    this.outputFormat = betaZodOutputFormat(this.schema);
  }

  private buildSchema(abilityNames?: readonly string[]): typeof PlanSchema {
    const extras = this.extras;
    return PlanSchema.extend({
      ...(abilityNames && abilityNames.length > 0 ? { ifThen: buildIfThenSchema(abilityNames) } : {}),
      ...(extras.steps ? { steps: abilityNames && abilityNames.length > 0 ? fullStepsFor(abilityNames) : fullSteps } : {}),
      ...(extras.holdBack ? { holdBack: extras.veto ? vetoHoldBack : fullHoldBack } : {}),
      ...(extras.priority ? { priority: PRIORITY } : {}),
      ...(extras.expect ? { expect: EXPECT } : {}),
      ...(extras.notes ? { notes: NOTES, dropNotes: DROP_NOTES } : {}),
      ...(extras.stack ? { under: UNDER } : {}),
    }) as unknown as typeof PlanSchema;
  }

  private formatForAbilities(abilityNames: readonly string[]): ReturnType<typeof betaZodOutputFormat<typeof PlanSchema>> {
    if (abilityNames.length === 0) return this.outputFormat;
    const key = abilityNames.join(",");
    let cached = this.formatCache.get(key);
    if (!cached) {
      cached = betaZodOutputFormat(this.buildSchema(abilityNames));
      this.formatCache.set(key, cached);
    }
    return cached;
  }

  private recordResponseUsage(response: {
    model?: string;
    usage?: {
      input_tokens?: number | null;
      cache_creation_input_tokens?: number | null;
      cache_read_input_tokens?: number | null;
      output_tokens?: number | null;
    } | null;
  }): void {
    const u = response.usage;
    const usedModel = response.model || this.model;
    const inputTokens = Math.max(0, Number(u?.input_tokens ?? 0));
    const cacheWriteTokens = Math.max(0, Number(u?.cache_creation_input_tokens ?? 0));
    const cacheReadTokens = Math.max(0, Number(u?.cache_read_input_tokens ?? 0));
    const outputTokens = Math.max(0, Number(u?.output_tokens ?? 0));
    const callCost = estimateClaudeCostUsd(usedModel, {
      inputTokens,
      cacheWriteTokens,
      cacheReadTokens,
      outputTokens,
    });
    if (!this.pendingUsage) {
      this.pendingUsage = {
        model: usedModel,
        calls: 1,
        inputTokens,
        cacheWriteTokens,
        cacheReadTokens,
        outputTokens,
        costUsd: callCost,
      };
    } else {
      this.pendingUsage.model = usedModel;
      this.pendingUsage.calls += 1;
      this.pendingUsage.inputTokens += inputTokens;
      this.pendingUsage.cacheWriteTokens += cacheWriteTokens;
      this.pendingUsage.cacheReadTokens += cacheReadTokens;
      this.pendingUsage.outputTokens += outputTokens;
      this.pendingUsage.costUsd = Math.round((this.pendingUsage.costUsd + callCost) * 1_000_000) / 1_000_000;
    }
  }

  takeUsage(): PlannerUsage | null {
    const out = this.pendingUsage;
    this.pendingUsage = null;
    return out;
  }

  async plan(request: PlanRequest, signal?: AbortSignal): Promise<Plan> {
    const { staticSystem, abilityNames } = splitStaticPlannerPrompt(request.situation);
    const systemText = [this.role, request.staticContext, staticSystem].filter(Boolean).join("\n\n");
    const response = await this.client.beta.messages.parse(
      {
        model: this.model,
        max_tokens: 4000,
        // Ephemeral cache breakpoint on static role + REFLEX_NOTE + conditionsNote + Abilities + JSON schema.
        system: [{ type: "text", text: systemText, cache_control: { type: "ephemeral" } }],
        // If the model declines, the API retries on a fallback model it picks.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: this.effort, format: this.formatForAbilities(abilityNames) },
        messages: [{ role: "user", content: planPrompt(request) }],
      },
      signal ? { signal } : undefined,
    );
    this.recordResponseUsage(response);
    if (response.stop_reason === "refusal") throw new Error("planner declined to plan");
    if (!response.parsed_output) throw new Error(`planner gave no plan (stop reason: ${response.stop_reason})`);
    const plan = response.parsed_output;
    return { ...plan, steps: (plan.steps as Plan["steps"]).map(cleanStep), wants: cleanWants(plan.wants), ifThen: plan.ifThen.filter((r) => r.when && r.skill).slice(0, 3).map(({ when, skill, onStartle }) => ({ when, skill, ...(onStartle ? { onStartle: true } : {}) })), holdBack: (plan.holdBack as Parameters<typeof asHoldBack>[0][]).filter((h) => (typeof h === "string" ? h : h.name)).map(asHoldBack) };
  }


  async review(request: ReviewRequest, signal?: AbortSignal): Promise<Review> {
    const response = await this.client.beta.messages.parse(
      { model: this.model, max_tokens: 2000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default", output_config: { effort: "low", format: this.reviewFormat }, messages: [{ role: "user", content: reviewPrompt(request) }] },
      signal ? { signal } : undefined,
    );
    this.recordResponseUsage(response);
    if (!response.parsed_output) throw new Error(`planner gave no review (stop reason: ${response.stop_reason})`);
    return response.parsed_output;
  }

  async nameRoutine(request: NameRequest, signal?: AbortSignal): Promise<{ name: string; description: string }> {
    const response = await this.client.beta.messages.parse(
      { model: this.model, max_tokens: 1000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default", output_config: { effort: "low", format: this.nameFormat }, messages: [{ role: "user", content: namePrompt(request) }] },
      signal ? { signal } : undefined,
    );
    this.recordResponseUsage(response);
    if (!response.parsed_output) throw new Error(`planner gave no name (stop reason: ${response.stop_reason})`);
    return response.parsed_output;
  }
}

const ReviewSchema = z.object({
  notes: z
    .array(z.object({ key: z.string().describe("A short name for the note."), text: z.string().describe("One line."), dropWhen: z.string().nullish().describe('When this note stops being true, as one condition in the vocabulary the situation gives (for example "within 2 of base chest" for a note that you cannot reach it). The note is dropped by itself the moment that is so. Give one for every note that says how the world or the agent is; leave it out for a note of what was tried or decided.') }))
    .describe("Every note to keep from now on: each one you were shown that is still worth keeping (as it is, or reworded), and any new one. At most 5. A note left out is on its way to being dropped."),
  dropNotes: z.array(z.string()).describe("Keys of notes to drop at once. Empty for none."),
});

/** The message asking for a review: the notes, what happened today, and the feeling. */
export function reviewPrompt({ notes, memories, feeling }: ReviewRequest): string {
  const noted = notes.length ? notes.map((n) => `\n- ${n.key}: ${n.text}${n.dropWhen ? ` (dropped when: ${n.dropWhen})` : ""}`).join("") : " none yet.";
  const remembered = memories.length ? memories.map((m) => `\n- ${m}`).join("") : " nothing of note.";
  return (
    `The agent is resting and nothing needs doing. This is a moment to look back, not to plan.\n\n` +
    `Your notes (${notes.length} of 5):${noted}\n\nWhat stands out from today:${remembered}\n\nHow it feels: ${feeling ?? "not known"}.\n\n` +
    `Change only your notes: keep what will still matter for later plans, reword what today has shown to be wrong or vague, ` +
    `add at most what today taught that a later plan would otherwise miss, and drop what no longer matters. If nothing needs changing, give the notes back as they are.`
  );
}

const NameSchema = z.object({
  name: z.string().describe("One word, in lowercase letters (underscores allowed), that names what the routine does. Not one of the names already in use."),
  description: z.string().describe("One short line saying what it does, as the other abilities are described."),
});

/** The message asking why a way that has worked gave nothing: its tries side by side. */
export function explainPrompt({ way, tries, abilities, ruledOut }: ExplainRequest): string {
  const told = tries.map((t, i) => `${i + 1}. ${t.gave ? "gave it" : "gave nothing"}: ${t.facts.join("; ") || "nothing noted"}`).join("\n");
  return (
    `The agent knows this way to get a thing: ${way}. It has worked, and it has also given nothing. Its latest tries, oldest first, with how things stood at each:\n${told}\n\n` +
    `Think about what differs between the tries that gave it and those that gave nothing, and what in the world would make that so. ` +
    `Give the one fact that best explains a try giving nothing (\`because\`): it must be copied word for word from a try that gave nothing, since every later try will test it. ` +
    `Then say what to do when that fact is so again (\`so\`): one of these abilities (its name alone) and what to aim it at, or null if nothing can be done:\n${abilities.map((a) => `- ${a}`).join("\n")}\n` +
    (ruledOut.length ? `Already thought and found wrong when acted on: ${ruledOut.join("; ")}. ` : "") +
    `Say your reasoning in one or two lines (\`why\`).`
  );
}

/** The message asking for a routine's name. */
export function namePrompt({ steps, doneWhen, taken }: NameRequest): string {
  const told = steps.map((s, i) => `${i + 1}. ${s.skill}${s.target ? ` (${s.target})` : ""}`).join("\n");
  return `The agent has done this routine several times, and each time it brought about: ${doneWhen}\n${told}\n\nIt will be kept as one ability of its own. Names already in use: ${taken.join(", ")}.\nName it in one word and describe it in one line.`;
}

const STATIC_SITUATION_ROLE = "You plan for a Minecraft player bot. It stays alive and keeps its things at base.";

/**
 * Separates invariant reference blocks (`Abilities:`, `conditionsNote`, `REFLEX_NOTE`, and the static role header)
 * out of `situation` so `ClaudePlanner` caches them in the ephemeral `system` prompt (~90% cache-read discount)
 * while keeping `planPrompt()`'s uncached `user` message down to ~550 dynamic tokens.
 */
export function splitStaticPlannerPrompt(situation: string): {
  staticSystem: string;
  dynamicSituation: string;
  abilityNames: string[];
} {
  const lines = situation.split("\n");
  const staticLines: string[] = [];
  const dynamicLines: string[] = [];
  const abilityNames: string[] = [];
  const seenAbilities = new Set<string>();
  let inAbilities = false;

  for (const line of lines) {
    if (inAbilities) {
      if (line.startsWith("- ")) {
        staticLines.push(line);
        const match = /^- ([A-Za-z0-9_-]+):/.exec(line);
        if (match && !seenAbilities.has(match[1]!)) {
          seenAbilities.add(match[1]!);
          abilityNames.push(match[1]!);
        }
        continue;
      }
      inAbilities = false;
    }

    if (line === STATIC_SITUATION_ROLE) {
      staticLines.push(line);
    } else if (line.startsWith("Reflexes you may hold back (holdBack):")) {
      staticLines.push(line);
    } else if (line.startsWith("Conditions (for a step's doneWhen and giveUpWhen")) {
      staticLines.push(line);
    } else if (line === "Abilities:") {
      inAbilities = true;
      staticLines.push(line);
    } else {
      dynamicLines.push(line);
    }
  }

  return {
    staticSystem: staticLines.join("\n").trim(),
    dynamicSituation: dynamicLines.join("\n").trim(),
    abilityNames,
  };
}

/** The user message: the current goal (if any), then the dynamic situation, then why it is asked now if that is out of turn. */
export function planPrompt({ situation, currentGoal, woken, notes, sentBack, setAside }: PlanRequest): string {
  const { dynamicSituation } = splitStaticPlannerPrompt(situation);
  const noted = notes === undefined ? "" : `\n\nYour notes (${notes.length} of 5):${notes.length ? notes.map((n) => `\n- ${n.key}: ${n.text}${n.dropWhen ? ` (dropped when: ${n.dropWhen})` : ""}`).join("") : " none yet."}`;
  const goal = currentGoal
    ? `Current goal: ${currentGoal.text}${formatStanding(currentGoal)}\nSteps (${currentGoal.stepsDone} of ${currentGoal.steps.length} done): ${formatSteps(currentGoal) || "none"}\nCarry: ${formatWants(currentGoal.wants)}${formatTuning(currentGoal)}`
    : "Current goal: none yet.";
  const under = setAside?.length ? setAside.map((line) => `\nSet aside: ${line}`).join("") : "";
  return `${goal}${under}${noted}\n\nSituation:\n${dynamicSituation}${woken ? `\n\n${woken}` : ""}${sentBack ? `\n\n${sentBack}` : ""}\n\nSet the goal.`;
}

/** A step as the model gave it, without the fields it left empty. */
function cleanStep(step: Plan["steps"][number]): Plan["steps"][number] {
  if (typeof step === "string") return step;
  const { text, skill, target, doneWhen, giveUpWhen } = step;
  return { text, ...(skill ? { skill } : {}), ...(skill && target ? { target } : {}), ...(doneWhen ? { doneWhen } : {}), ...(giveUpWhen ? { giveUpWhen } : {}) };
}

/** The steps as text; one given in full is followed by what it says in brackets. */
function formatSteps(goal: Pick<Goal, "steps" | "specs">): string {
  return goal.steps
    .map((text, i) => {
      const { skill, target, doneWhen, giveUpWhen } = goal.specs?.[i] ?? { text };
      const more = [skill ? `skill ${skill}${target ? ` at ${target}` : ""}` : "", doneWhen ? `done when ${doneWhen}` : "", giveUpWhen ? `give up when ${giveUpWhen}` : ""].filter(Boolean);
      return more.length ? `${text} [${more.join("; ")}]` : text;
    })
    .join("; ");
}

/** What the planner should know of how the goal stands: its priority when it is not the usual one, and that it cannot be replaced yet. */
function formatStanding(goal: Partial<Pick<Goal, "priority" | "protected" | "doneWhen">>): string {
  const priority = goal.priority !== undefined && goal.priority !== 0.5 ? ` (priority ${goal.priority})` : "";
  return goal.protected ? `${priority}\nThis goal is protected: it stands until "${goal.doneWhen}" is true, and your plan will wait until then.` : priority;
}

/** Whole counts above 0, one entry per item (the last one wins). */
export function cleanWants(wants: ItemWant[]): ItemWant[] {
  const byItem = new Map<string, number>();
  for (const { item, count } of wants) {
    const n = Math.round(count);
    if (item && n > 0) byItem.set(item, n);
  }
  return [...byItem].map(([item, count]) => ({ item, count }));
}

/** The current goal's loaded responses and held-back reflexes, if it has any. */
function formatTuning(goal: Pick<Goal, "ifThen" | "holdBack"> & Partial<Pick<Goal, "expect">>): string {
  const loaded = goal.ifThen.length ? `\nLoaded responses: ${goal.ifThen.map((r) => `if ${r.when} then ${r.skill}${r.onStartle ? " (also released by any fright)" : ""}`).join("; ")}` : "";
  const expected = goal.expect?.length ? `\nExpecting: ${goal.expect.map((e) => `${e.what}${e.when ? ` (when ${e.when})` : ""}`).join("; ")}` : "";
  const held = goal.holdBack.length ? `\nHolding back: ${goal.holdBack.map(formatHeld).join(", ")}` : "";
  return loaded + held + expected;
}

/** A hold-back in full with no end is its name (and target kind, if any) alone; any other says its strength and end. */
function formatHeld(held: Goal["holdBack"][number] | string): string {
  if (typeof held === "string") return held;
  const of = held.of ? ` of ${held.of}` : "";
  const end = held.until === "step" ? ", until its step is done" : typeof held.until === "number" ? `, for ${held.until} s` : "";
  return held.strength === 1 && !end ? `${held.name}${of}` : `${held.name}${of} (strength ${held.strength}${end})`;
}

function formatWants(wants: ItemWant[]): string {
  return wants.length ? wants.map((w) => `${w.count} ${w.item}`).join(", ") : "nothing in particular";
}
