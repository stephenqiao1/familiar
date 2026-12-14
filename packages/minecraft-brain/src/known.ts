import type { State, Step, WayTry } from "@familiar/contracts";
import { minecraftDataOf } from "./read-state.js";

// What the bot knows of, and how it has come by things. Both are learned and nothing is written
// in: a thing is known once it has been seen, held, found in a chest or made (its name is then
// the game's own), and a way to get a thing is known once doing something has given it. A plan
// may name only what is known, and what a step lacks is got by a known way or said to have none.

/** The names of things the bot has come to know of. */
export interface Known {
  has(name: string): boolean;
  /** Adds names; returns those that were new. */
  add(names: Iterable<string>): string[];
  entries(): string[];
}

export function createKnown(saved?: unknown): Known {
  const names = new Set<string>(Array.isArray(saved) ? saved.filter((n): n is string => typeof n === "string") : []);
  return {
    has: (name) => names.has(name),
    add(more) {
      const fresh: string[] = [];
      for (const name of more) {
        if (!name || names.has(name)) continue;
        names.add(name);
        fresh.push(name);
      }
      return fresh;
    },
    entries: () => [...names],
  };
}

/** Every thing a state shows by name: what is carried or within reach, and what is around. */
export function namesIn(state: State): string[] {
  const d = minecraftDataOf(state);
  if (!d) return [];
  const around = [...d.nearby.blocks, ...d.nearby.mobs, ...d.nearby.hazards].map((t) => t.type);
  return [...Object.keys(d.self.inventory), ...Object.keys(d.self.accessible ?? {}), ...(d.self.heldItem ? [d.self.heldItem] : []), ...around];
}

/** A way a thing was got: doing this skill, aimed at this kind of thing (left out: aimed at nothing in particular). */
export interface Source {
  skill: string;
  kind?: string;
  /** How often it has given the thing. */
  times: number;
  /** How often it was done (at that kind) at all, whatever it gave. */
  runs: number;
  /** Its latest tries, oldest first: whether each gave the thing, and how things stood. */
  tries?: WayTry[];
  /** Why it sometimes gives nothing, as the planner thought it out, and how that thought has held since. */
  explained?: Explanation;
  /** How many tries that gave nothing the explanation accounts for: they do not count against the way. */
  excused?: number;
  /** Thoughts that did not hold up, each a fact and what was done about it: not to be thought again. */
  ruledOut?: RuledOut[];
}

/** A thought on why a way gives nothing at times: the fact that goes with it, what to do then, and how often later tries bore it out. */
export interface Explanation {
  because: string;
  so?: { skill: string; target?: string };
  why: string;
  right: number;
  wrong: number;
}

/** A thought that was acted on and found wrong: the fact, and the ability that was to mend it (none: there was nothing to do). */
export interface RuledOut {
  because: string;
  so?: string;
}

/** A way that has given a thing and now gave nothing, with nothing yet to explain it: something to think about. */
export interface LetDown {
  item: string;
  skill: string;
  kind: string | undefined;
  tries: WayTry[];
  /** Thoughts already had about it and found wrong. */
  ruledOut: RuledOut[];
  /** Set when its explanation foretold this try (its fact was so): what it says to do is due, and whether that gets the thing is its test. */
  foretoldBy?: Explanation;
}

/** The tries of a way that are kept. */
const TRIES_KEPT = 8;

/** The ways the bot has got each thing, learned from what its own actions gave it. */
export interface Sources {
  /**
   * Told that doing `skill` (at `kind`) once gave these things (none: it was done and gave nothing),
   * and how things stood (`facts`). Each way it has given a thing by keeps the try, and an explanation
   * it has is tested by it. Returned: the ways that let the bot down with nothing to explain it.
   */
  gave(skill: string, kind: string | undefined, items: Iterable<string>, facts?: string[]): LetDown[];
  /**
   * The planner's thought on why a way gave nothing. Kept only when `because` is a fact of a try
   * that gave nothing (so later tries can test it); false otherwise. The tries it accounts for no
   * longer count against the way.
   */
  explain(item: string, skill: string, kind: string | undefined, thought: Pick<Explanation, "because" | "so" | "why">): boolean;
  /**
   * How a foretold try turned out once what the explanation says to do was done: the thing was got
   * after all (the thought is borne out, and the try does not count against the way), or not (it
   * counts against the thought). A thought that has been wrong more often than right is given up
   * and its fact ruled out.
   */
  bornOut(item: string, skill: string, kind: string | undefined, recovered: boolean): void;
  /**
   * The ways a thing has been got, the surest first: only those that gave it more often than not.
   * (A thing picked up by chance while doing something else is not a way to get it.)
   */
  of(item: string): Source[];
  entries(): Record<string, Source[]>;
}

/**
 * `gives` says whether a skill can give things at all (one that only walks or looks cannot: what
 * is picked up on the way is no doing of its). A way by a skill that cannot is never kept: not
 * when saved, not when a run seems to give something.
 *
 * `innate` are ways the bot starts out knowing (a track may give it the game's own): they are
 * gone by whatever its own tries say, listed after the ways it found sure itself, and never
 * saved.
 */
export function createSources(saved?: unknown, gives: (skill: string) => boolean = () => true, innate: readonly { skill: string; kind: string; item: string }[] = []): Sources {
  const born = new Map<string, Source[]>();
  for (const way of innate) if (gives(way.skill)) born.set(way.item, [...(born.get(way.item) ?? []), { skill: way.skill, kind: way.kind, times: 0, runs: 0 }]);
  const ways = new Map<string, Source[]>();
  /** How often each skill was done at each kind. */
  const runs = new Map<string, number>();
  const keyOf = (skill: string, kind: string | undefined) => `${skill} ${kind ?? ""}`;
  if (saved && typeof saved === "object") {
    for (const [item, list] of Object.entries(saved as Record<string, unknown>)) {
      if (!Array.isArray(list)) continue;
      const good = list.filter((s): s is Source => typeof s?.skill === "string" && Number.isFinite(s?.times) && gives(s.skill));
      for (const s of good) {
        const kind = typeof s.kind === "string" ? s.kind : undefined;
        runs.set(keyOf(s.skill, kind), Math.max(runs.get(keyOf(s.skill, kind)) ?? 0, Number.isFinite(s.runs) ? s.runs : s.times));
      }
      if (good.length) ways.set(item, good.map((s) => ({ skill: s.skill, ...(typeof s.kind === "string" ? { kind: s.kind } : {}), times: s.times, runs: 0, ...(Array.isArray(s.tries) ? { tries: s.tries } : {}), ...(s.explained ? { explained: s.explained } : {}), ...(s.excused ? { excused: s.excused } : {}), ...(Array.isArray(s.ruledOut) ? { ruledOut: s.ruledOut } : {}) })));
    }
  }
  const withRuns = (s: Source): Source => ({ ...s, runs: Math.max(runs.get(keyOf(s.skill, s.kind)) ?? 0, s.times) });
  /** A way is gone by when it gave the thing more often than not. */
  const sure = (s: Source): boolean => s.times * 2 > s.runs - (s.excused ?? 0);
  const rate = (s: Source): number => (s.runs ? s.times / s.runs : 0);
  /** Counts a test of a way's explanation; one wrong more often than right is given up, and its fact ruled out. */
  const judge = (way: Source, right: boolean): void => {
    const said = way.explained!;
    if (right) said.right++;
    else said.wrong++;
    if (said.wrong > said.right) {
      way.ruledOut = [...(way.ruledOut ?? []), { because: said.because, ...(said.so ? { so: said.so.skill } : {}) }];
      delete way.explained;
      delete way.excused;
    }
  };
  return {
    gave(skill, kind, items, facts = []) {
      if (!gives(skill)) return [];
      // Only a way the bot goes by can let it down: one that gave its thing more often than not before this try (a thing got once by chance is no such way).
      const goneBy = new Set([...ways].filter(([, list]) => list.some((s) => s.skill === skill && s.kind === kind && s.times > 0 && sure(withRuns(s)))).map(([item]) => item));
      runs.set(keyOf(skill, kind), (runs.get(keyOf(skill, kind)) ?? 0) + 1);
      const got = new Set(items);
      const letDown: LetDown[] = [];
      // Every way by this doing that has given its thing before keeps the try, and its explanation is tested by it.
      for (const [item, list] of ways) {
        const way = goneBy.has(item) ? list.find((s) => s.skill === skill && s.kind === kind) : undefined;
        if (!way) continue;
        const gaveIt = got.has(item);
        way.tries = [...(way.tries ?? []), { gave: gaveIt, facts }].slice(-TRIES_KEPT);
        const said = way.explained;
        const foretold = said ? facts.includes(said.because) : false;
        // A try the explanation foretold is judged by what comes of acting on it (`bornOut`); with nothing to do about it, by the foretelling alone.
        if (said && foretold && !gaveIt && !said.so) (said.right++, (way.excused = (way.excused ?? 0) + 1));
        else if (said && foretold === gaveIt) judge(way, false);
        else if (said && !foretold && gaveIt) said.right++;
        if (!gaveIt) letDown.push({ item, skill, kind, tries: way.tries, ruledOut: way.ruledOut ?? [], ...(way.explained && foretold ? { foretoldBy: way.explained } : {}) });
      }
      for (const item of got) {
        const list = ways.get(item) ?? [];
        const had = list.find((s) => s.skill === skill && s.kind === kind);
        if (had) had.times++;
        else list.push({ skill, ...(kind === undefined ? {} : { kind }), times: 1, runs: 0 });
        ways.set(item, list);
      }
      return letDown;
    },
    explain(item, skill, kind, thought) {
      const way = (ways.get(item) ?? []).find((s) => s.skill === skill && s.kind === kind);
      const failed = (way?.tries ?? []).filter((t) => !t.gave && t.facts.includes(thought.because));
      if (!way || !failed.length || way.ruledOut?.some((r) => r.because === thought.because && r.so === thought.so?.skill)) return false;
      way.explained = { because: thought.because, ...(thought.so ? { so: thought.so } : {}), why: thought.why, right: 0, wrong: 0 };
      // (The tries it would account for count for it only once acting on it has got the thing: `bornOut`.)
      delete way.excused;
      return true;
    },
    bornOut(item, skill, kind, recovered) {
      const way = (ways.get(item) ?? []).find((s) => s.skill === skill && s.kind === kind);
      if (way?.explained) judge(way, recovered);
      if (way && recovered) way.excused = (way.excused ?? 0) + 1;
    },
    of: (item) =>
      ((own) => [...own, ...(born.get(item) ?? []).filter((b) => !own.some((s) => s.skill === b.skill && s.kind === b.kind))])(
        (ways.get(item) ?? [])
          .map(withRuns)
          .filter(sure)
          .sort((a, b) => rate(b) - rate(a) || b.times - a.times),
      ),
    entries: () => Object.fromEntries([...ways].map(([item, list]) => [item, list.map(withRuns)])),
  };
}

/** What was gained between two inventories: the names of things there are now more of. */
export function gained(before: Record<string, number>, after: Record<string, number>): string[] {
  return Object.entries(after).filter(([item, count]) => count > (before[item] ?? 0)).map(([item]) => item);
}

/** The words of a step that may name a thing: its target and its two conditions, without the target's prefix. */
const wordsOf = (step: Step): string[] =>
  [step.target, step.doneWhen, step.giveUpWhen].flatMap((text) => (text ?? "").toLowerCase().replace(/\b(?:item|nearest|player|entity|pos):/g, " ").match(/[a-z][a-z0-9_]*/g) ?? []);

/**
 * The things a step names that the bot does not know of: words that are a name in the game
 * (`isGameName`) and not among what it knows. A word that is no game name (a family such as
 * "log", a place, a need) is not judged.
 */
export function unknownIn(step: Step, isGameName: (word: string) => boolean, knows: (name: string) => boolean): string[] {
  return [...new Set(wordsOf(step).filter((word) => isUnknownName(word, isGameName, knows)))];
}

/**
 * Words that are plain English as well as a name in the game ("light" is also a block): they are
 * left alone in text and in steps, since they nearly always mean the plain thing.
 */
export const PLAIN_WORDS: ReadonlySet<string> = new Set(["item", "light", "player", "target", "fire", "water", "marker", "air"]);

/** Whether a word names a thing in the game the bot does not know of (a plural of one counts). */
export function isUnknownName(word: string, isGameName: (word: string) => boolean, knows: (name: string) => boolean): boolean {
  if (PLAIN_WORDS.has(word)) return false;
  if (isGameName(word)) return !knows(word);
  const single = [word.replace(/s$/, ""), word.replace(/es$/, "")].find((w) => w !== word && isGameName(w) && !PLAIN_WORDS.has(w));
  return single !== undefined && !knows(single);
}

const GONE = "\u0000";

/**
 * A text with every thing the bot does not know of taken out: what the planner is told must not
 * teach it of things the bot has never met. The words around a name taken out of a list are
 * tidied, so "a tool, torch, or bread" with neither known reads "a tool"; one that stood alone leaves
 * "…" (not a word, so the planner has nothing to copy into a step).
 */
export function withoutUnknown(text: string, isGameName: (word: string) => boolean, knows: (name: string) => boolean): string {
  const marked = text.replace(/(?:\bitem:)?\b[a-z][a-z0-9_]*\b/g, (word) => (isUnknownName(word.replace(/^item:/, ""), isGameName, knows) ? GONE : word));
  if (!marked.includes(GONE)) return text;
  const gone = `${GONE}(?:[/-]${GONE})*`;
  return marked
    .replace(new RegExp(`\\((?:e\\.g\\. |such as )?${gone}(?:,? (?:or |and )?${gone})*\\)`, "g"), "")
    .replace(new RegExp(`,? (?:or|and) ${gone}`, "g"), "")
    .replace(new RegExp(`, ${gone}`, "g"), "")
    .replace(new RegExp(`${gone},? (?:or|and) `, "g"), "")
    .replace(new RegExp(`(^|[(:] ?)${gone}, `, "gm"), "$1")
    .replace(new RegExp(`[/-]${gone}|${gone}[/-]`, "g"), "")
    .replace(new RegExp(`(?:\\b(?:a|an|the) )?${gone}`, "g"), "…")
    .replace(/ {2,}/g, " ")
    .replace(/ ([,.;:)])/g, "$1")
    .replace(/\( /g, "(");
}
