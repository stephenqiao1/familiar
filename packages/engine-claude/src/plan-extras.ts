import { z } from "zod";

// What more a plan may say once the cortex can use it: steps in full (for the motor area), hold-backs
// with a strength and an end, and a priority. Each is switched on by the bot's `cortex` settings;
// with none on, the planner is asked exactly what it was asked before.

export interface PlannerExtras {
  /** Steps may name a skill, a target, a "done when" and a "give up when". */
  steps?: boolean;
  /** A hold-back has a strength and may have an end. */
  holdBack?: boolean;
  /** The goal has a priority. */
  priority?: boolean;
  /** The plan may say what to expect. */
  expect?: boolean;
  /** The planner keeps notes between plans. */
  notes?: boolean;
  /** The situation says what the agent has learned. */
  worth?: boolean;
  /** A goal can be set aside under another (a detour) and come back. */
  stack?: boolean;
  /** A hold-back may name an ability, to hold back the choice of it. */
  veto?: boolean;
}

export function fullStepsFor(abilityNames?: readonly string[]) {
  const skillField =
    abilityNames && abilityNames.length > 0
      ? z.enum(abilityNames as [string, ...string[]]).optional()
      : z.string().optional();
  return z
    .array(
      z.object({
        text: z.string().describe("The step in a few words."),
        skill: skillField.describe(
          "The name of one of the listed abilities that does this step. Leave out if no single ability does it: the agent's faster part then chooses how.",
        ),
        target: z.string().optional().describe("What the ability is aimed at: an id from the situation. Leave out if it needs none."),
        doneWhen: z.string().optional().describe("When the step is finished, written in the condition vocabulary the situation gives. It is checked many times a second, and the step ends the moment it is true."),
        giveUpWhen: z.string().optional().describe("Something that, if it comes true while the step is under way, means stop trying it and plan again, in the same vocabulary. It counts only when it comes true: if it is true already as the step begins, the step goes ahead. Leave out if there is no such moment."),
      }),
    )
    .describe("A few short steps toward the goal, in order. Give each a doneWhen wherever the vocabulary can say it: steps with one are carried out and finished without waiting for you.");
}

export const fullSteps = fullStepsFor();

export const fullHoldBack = z
  .array(
    z.object({
      name: z.string().describe("A reflex from the list the situation gives."),
      strength: z.number().describe("How far to hold it back, from 0 (not at all) to 1 (as far as it can be)."),
      untilStepDone: z.boolean().optional().describe("True to hold it back only until the step now under way is finished."),
      forSeconds: z.number().optional().describe("Hold it back for this many seconds only. Leave out (and untilStepDone too) to hold it back for as long as the goal."),
    }),
  )
  .describe("Reflexes to hold back while pursuing this goal, each with how strongly and until when. Life-saving reflexes cannot be held back. Empty unless the goal needs it.");

export const PRIORITY = z.number().describe("How much this goal matters, from 0 to 1. 0.5 is an ordinary goal. The agent's body and its faster parts still decide moment to moment: a higher priority makes the steps you give win more often.");

export const EXPECT = z
  .array(
    z.object({
      what: z.string().describe("What should be so, as a condition in the vocabulary the situation gives (for example: sees container)."),
      when: z.string().optional().describe("When it should be so, as a condition in the same vocabulary (for example: within 6 of home). Leave out if it should always be so."),
    }),
  )
  .describe("Up to 3 things you expect to find in the world while pursuing this goal (for example \"sees chest\" when \"within 4 of base chest\"). Not where a step will take you or what it will get you: a step's doneWhen says that. If one turns out not to be so, you are told at once. Empty if there is nothing in particular.");

export const NOTES = z
  .array(z.object({ key: z.string().describe("A word or two to name the note by. Use the same key to keep or change a note you were shown."), text: z.string().describe("One short line."), dropWhen: z.string().nullish().describe('When this note stops being true, as one condition in the vocabulary the situation gives (for example "within 2 of base chest" for a note that you cannot reach it). The note is dropped by itself the moment that is so. Give one for every note that says how the world or the agent is; leave it out for a note of what was tried or decided.') }))
  .describe("The notes you want to have next time, at most 5: repeat each note you were shown that you still need (same key; same text to keep it, new text to change it), and add any new one. A note you leave out three plans running is dropped. Empty if you need none.");

export const UNDER = z
  .boolean()
  .describe("True only when this goal is a detour that must come first (for example: get food before carrying on): the current goal is then set aside as it is, with its steps and how far it got, and comes back by itself when this goal's steps are finished. Keep saying true while you work on the detour. False or left out: this goal replaces the current one, and any goal set aside is given up.");

export const DROP_NOTES = z.array(z.string()).describe("Keys of notes you no longer need, to drop at once. Empty if none.");

/** The hold-backs when one may also name an ability (a veto on choosing it). */
export const vetoHoldBack = z
  .array(
    z.object({
      name: z.string().describe("A reflex from the list the situation gives, or one of the listed abilities: naming an ability holds back the agent's own choice of it (its faster part, its habits, and your steps)."),
      of: z.string().optional().describe("For an ability only: the kind of thing it must not be aimed at, by name from the situation. Leave out to hold the ability back whatever it is aimed at."),
      strength: z.number().describe("How far to hold it back, from 0 (not at all) to 1 (as far as it can be)."),
      untilStepDone: z.boolean().optional().describe("True to hold it back only until the step now under way is finished."),
      forSeconds: z.number().optional().describe("Hold it back for this many seconds only. Leave out (and untilStepDone too) to hold it back for as long as the goal."),
    }),
  )
  .describe("Reflexes to hold back while pursuing this goal, and at most 2 abilities the agent must not choose, each with how strongly and until when. Life-saving reflexes cannot be held back. Empty unless the goal needs it.");

/** A hold-back as the model wrote it (a name, or a name with a strength and an end), in the plan's own form. */
export function asHoldBack(held: string | { name: string; strength: number; untilStepDone?: boolean | undefined; forSeconds?: number | undefined; of?: string | undefined }) {
  if (typeof held === "string") return held;
  const { name, strength, untilStepDone, forSeconds, of } = held;
  return { name, strength, ...(of ? { of } : {}), ...(untilStepDone ? { until: "step" as const } : forSeconds && forSeconds > 0 ? { until: forSeconds } : {}) };
}

/** What the planner is told about each extra, added to its role. */
export const CORTEX_ROLE = {
  steps:
    "A step can name the ability that does it and a doneWhen condition: such a step is carried out for you and finished the moment its condition is true, " +
    "so do not count it in stepsDone. A step that names an ability and has no doneWhen is finished when the ability ends. A step with no ability is left to the agent's faster part and judged by you, as before. If you are told a step is stuck, plan another way.",
  holdBack: "A hold-back has a strength, and can end when the current step is done or after some seconds: hold a reflex back no more and no longer than the goal needs.",
  priority: "Give the goal a priority: it is what your steps are worth against everything else the agent could be doing.",
  notes:
    "You keep a few notes between plans (notes): you remember nothing else from one plan to the next. Use them for what you have tried and how it went, what you are waiting for, and what you decided and why. " +
    "They are few (5 at the most) and short, so keep only what will change a later plan, and drop a note once it no longer matters. Read your notes before you plan: do not repeat what a note says failed. " +
    "A note is your own guess, not something seen: where the situation shows otherwise (a chest listed where it stands, a thing in view), believe the situation and drop the note. Give a note about how things are a dropWhen, so it clears itself when it stops being true.",
  worth:
    "The situation may say what the agent itself has learned (\"What you have learned\"): how its abilities have turned out, what it has come to fear or like, and steps that have gone badly. " +
    "That is its own experience in this world: where it differs from what you know of the game in general, go by the experience.",
  stack:
    "A goal can be set aside and come back. When something must be dealt with first, give that as the goal with under true: the current goal waits, with its steps and how far it got, and returns when the detour's steps are finished. " +
    "Goals set aside are listed (\"Set aside\"). To drop a detour and go back at once, give the set-aside goal's text again as the goal, word for word, without under. " +
    "Any other goal given without under is a new main goal, and what was set aside is given up. A goal waits at most ten minutes.",
  veto:
    "You can also forbid a choice: name one of the listed abilities in holdBack (with of, the kind of thing, to forbid it only against that) and the agent will not choose it while this goal stands, however much its faster part wants to. " +
    "At most 2 at a time. It does not stop a reflex that saves its life or its body's own upkeep, and it gives way when a vital need presses hard (it will still eat when starving).",
  expect: "You can say what you expect to find in the world (expect); what a step is to bring about goes in its doneWhen, not here. You are told at once when an expectation does not hold, or when a place the agent knows well is not as it usually is.",
};
