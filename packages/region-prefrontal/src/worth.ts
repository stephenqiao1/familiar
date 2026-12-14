// What the bot has learned, in a few lines for the planner: what each ability has come to, what
// it has learned to fear or like, and which steps of the goal have gone badly before.
// Game-free: an ability and a target are names, and everything said comes from the sources.
// Only what a source trusts is said: a source answers null (or leaves a thing out) otherwise.

/** What a skill has come to, as the bot has learned it. */
export interface Learned {
  /** How many runs ended as done or failed, and how many as done. */
  runs: number;
  successes: number;
  /** How it usually turns out here: above 0 the bot is better off for it, below 0 worse off. */
  expected: number;
  /** Aimed at this thing: how many runs in a row have not finished. Left out with no target, or none. */
  inARow?: number;
  /** Aimed at this thing: what the thing itself adds to how it turns out (below 0: worse than elsewhere). Left out with no target. */
  there?: number;
  /** As a step of a plan, aimed at this kind of thing: how many such steps ended, how many of them finished, and how long a finished one takes. Left out: none has ended. */
  asStep?: { steps: number; finished: number; seconds?: number };
}

/** Where the lines come from. Each answers only with what it trusts. */
export interface WorthSources {
  /** What the skill has come to, aimed at the target if given. Null: nothing trusted is known. */
  value(skill: string, target?: string): Learned | null;
  /** How long the skill usually takes, in seconds. Null: not known. */
  time(skill: string): number | null;
  /** What the bot has learned to fear or like, among what is in view or named in the goal. */
  feared(): { name: string; harm: number; good: number }[];
  /** The learned harm of what a target is, 0 to 1. Null: nothing trusted is known. Default: nothing is. */
  harm?(target: string): number | null;
  /** Whether a condition (a step's "done when" or "give up when") is true right now. Null: it cannot be read (it is not in the vocabulary). Default: none is asked. */
  holds?(condition: string): boolean | null;
  /** Why a skill cannot start right now, in a few words. Null: it is not immediately blocked. Default: none. */
  blockedNow?(skill: string, target?: string): string | null;
  /** What the way to a target passes that the bot has learned led to harm, in words. Null: nothing, or no way is known. Default: nothing. */
  way?(target: string): string | null;
}

/** Every number here is a first guess. */
export const WORTH = {
  /** The block is at most this many lines and this many characters. */
  lines: 8,
  chars: 600,
  /** How it usually turns out counts as better or worse off beyond this. */
  better: 0.05,
  /** A thing predicting this much harm is feared; this much good, liked. */
  feared: 0.3,
  liked: 0.3,
  /** This many unfinished runs in a row at a thing is worth saying. */
  inARow: 2,
};

/**
 * The chance a skill works. The most particular thing known counts: as a step, how such steps
 * have ended (finished over ended, starting from an even 0.5); with no such record, the skill's
 * own (successes over runs, from the same even start: one step can be many runs, so this is the
 * rougher guide). Aimed at a thing, the runs in a row there that did not finish count too (1 in
 * n + 1, so three in a row is one in four), and the worse of the two is the chance.
 */
export function chanceOf(learned: Pick<Learned, "runs" | "successes" | "inARow" | "asStep">): number {
  return Math.min(learned.asStep ? stepChance(learned.asStep) : (learned.successes + 1) / (learned.runs + 2), 1 / ((learned.inARow ?? 0) + 1));
}
/** The chance from the record of steps alone (1 with none). */
export const stepChance = (asStep: Learned["asStep"]): number => (asStep ? (asStep.finished + 1) / (asStep.steps + 2) : 1);

export interface WorthAsk {
  /** The abilities on the menu, by name. */
  abilities: readonly string[];
  /** The things a skill could be aimed at that are worth a line of their own (in view, or remembered). Default: none. */
  things?: readonly string[];
  /** The standing goal's steps still to do, each with its place in the goal. Default: none. */
  steps?: readonly { index: number; skill?: string; target?: string }[];
}

const seconds = (s: number) => `about ${s < 10 ? Math.round(s * 10) / 10 : Math.round(s)}s`;
const at = (skill: string, target?: string) => (target ? `${skill} at ${target}` : skill);
/** What is known of a skill aimed at one thing, in words; null when nothing about it is worth saying. */
function thingWords(learned: Learned): string | null {
  const said = [
    ...((learned.inARow ?? 0) >= WORTH.inARow ? [`not finished the last ${learned.inARow} times`] : []),
    ...((learned.there ?? 0) <= -WORTH.better ? ["turns out worse than elsewhere"] : (learned.there ?? 0) >= WORTH.better ? ["turns out better than elsewhere"] : []),
  ];
  return said.length ? said.join(", ") : null;
}

/**
 * The lines, most telling first: the goal's steps that have gone badly, what is feared and liked,
 * particular things, then the abilities. Capped as a whole (a line that would go over is left
 * out, with those after it). Nothing learned: no lines at all.
 */
export function worthLines(ask: WorthAsk, sources: WorthSources, caps: { lines: number; chars: number } = WORTH): string[] {
  const lines: string[] = [];
  // Steps of the goal that have gone badly before. What is known of the thing a step is aimed at is said for that step;
  // a skill's own poor record is said once, for all the steps that use it.
  const stepped = new Set<string>();
  const bySkill = new Map<string, { steps: number[]; learned: Learned }>();
  for (const step of ask.steps ?? []) {
    if (!step.skill) continue;
    const learned = sources.value(step.skill, step.target);
    if (!learned) continue;
    if ((learned.inARow ?? 0) >= WORTH.inARow) {
      lines.push(`Step ${step.index + 1} (${at(step.skill, step.target)}) has gone badly before: not finished the last ${learned.inARow} times.`);
      stepped.add(at(step.skill, step.target));
    } else if (stepChance(learned.asStep) < 1 / 3) {
      lines.push(`Step ${step.index + 1} (${at(step.skill, step.target)}) has gone badly before: such a step finished ${learned.asStep!.finished} of ${learned.asStep!.steps} times.`);
    } else if (learned.runs > 0 && chanceOf({ runs: learned.runs, successes: learned.successes }) < 1 / 3) {
      bySkill.set(step.skill, { steps: [...(bySkill.get(step.skill)?.steps ?? []), step.index + 1], learned });
    }
  }
  for (const [skill, { steps, learned }] of bySkill) {
    const which = steps.length === 1 ? `Step ${steps[0]} (${skill}) has` : `Steps ${steps.slice(0, -1).join(", ")} and ${steps.at(-1)} (${skill}) have`;
    lines.push(`${which} gone badly before: ${skill} worked ${learned.successes} of ${learned.runs} times.`);
  }
  // What it has learned to fear or like.
  const felt = sources.feared();
  const names = (list: typeof felt, by: (f: (typeof felt)[number]) => number) => [...list].sort((a, b) => by(b) - by(a)).map((f) => f.name);
  const fears = names(felt.filter((f) => f.harm >= WORTH.feared), (f) => f.harm);
  const likes = names(felt.filter((f) => f.good >= WORTH.liked && f.harm < WORTH.feared), (f) => f.good);
  if (fears.length) lines.push(`You have learned to fear: ${fears.join(", ")}.`);
  if (likes.length) lines.push(`You have learned to like: ${likes.join(", ")}.`);
  // Particular things: what a skill aimed at this one has come to.
  for (const thing of ask.things ?? []) {
    for (const skill of ask.abilities) {
      if (stepped.has(at(skill, thing))) continue;
      const learned = sources.value(skill, thing);
      const words = learned && thingWords(learned);
      if (words) lines.push(`${at(skill, thing)}: ${words}.`);
    }
  }
  // Each ability: how often it worked, how long it takes, and whether it leaves the bot better off. The most telling first.
  const abilities = ask.abilities.flatMap((skill) => {
    const learned = sources.value(skill);
    const takes = sources.time(skill);
    const said = [
      // (A record already said for a step of the goal is not said again.)
      ...(learned && learned.runs > 0 && !bySkill.has(skill) ? [`worked ${learned.successes} of ${learned.runs} times`] : []),
      ...(takes === null ? [] : [seconds(takes)]),
      ...(learned && Math.abs(learned.expected) >= WORTH.better ? [`here it usually leaves you ${learned.expected > 0 ? "better" : "worse"} off`] : []),
    ];
    const telling = learned ? Math.abs(learned.expected) + Math.abs(chanceOf({ runs: learned.runs, successes: learned.successes }) - 0.5) : 0;
    return said.length ? [{ line: `${skill}: ${said.join(", ")}.`, telling }] : [];
  });
  lines.push(...abilities.sort((a, b) => b.telling - a.telling).map((a) => a.line));
  // The caps: whole lines only.
  const kept: string[] = [];
  let chars = 0;
  for (const line of lines) {
    if (kept.length >= caps.lines || chars + line.length + (kept.length ? 1 : 0) > caps.chars) break;
    chars += line.length + (kept.length ? 1 : 0);
    kept.push(line);
  }
  return kept;
}

/** The heading the lines are shown to the planner under. */
export const WORTH_HEADING = "What you have learned:";

/**
 * The lines the planner is shown at this strength, 0 to 1: the first of them, up to that share of
 * the caps (whole lines only). At 0 none; at 1 all of them. So the block, heading and all, is
 * never longer than `worthRoom(strength)` characters.
 */
export function shownWorth(lines: readonly string[], strength: number, caps: { lines: number; chars: number } = WORTH): string[] {
  const share = Math.max(0, Math.min(1, strength));
  const most = { lines: Math.ceil(share * caps.lines), chars: Math.round(share * caps.chars) };
  const kept: string[] = [];
  let chars = 0;
  for (const line of lines) {
    if (kept.length >= most.lines || chars + line.length + (kept.length ? 1 : 0) > most.chars) break;
    chars += line.length + (kept.length ? 1 : 0);
    kept.push(line);
  }
  return kept;
}

/** The lines as the planner reads them: under the heading, one to a line. Empty with no lines. */
export const worthBlock = (lines: readonly string[]): string => (lines.length ? [WORTH_HEADING, ...lines.map((line) => `- ${line}`)].join("\n") : "");

/** The most characters the block can add to the planner's text at this strength (the heading, the lines, a dash before each, and the line breaks). */
export const worthRoom = (strength: number, caps: { lines: number; chars: number } = WORTH): number => {
  const share = Math.max(0, Math.min(1, strength));
  return share === 0 ? 0 : WORTH_HEADING.length + 1 + Math.round(share * caps.chars) + 2 * Math.ceil(share * caps.lines);
};
