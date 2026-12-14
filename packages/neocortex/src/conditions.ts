import type { Workspace } from "@familiar/contracts";

// Conditions: what a step's "done when" and "give up when" are written in. The game side says
// which kinds there are (each a few words the planner can write, and how to read them from the
// state); this file reads a condition's text, and adds "not". A condition is only ever read from
// the workspace: it changes nothing.

/** One kind of condition. To add one, add an entry to the game side's list. */
export interface ConditionKind {
  /** How it is written, as the planner is shown it (e.g. "carrying <count> <item>"). */
  form: string;
  /** The check for this text if it is of this kind, else null. The text is in lower case, with single spaces. */
  read(text: string): ((ws: Workspace) => boolean) | null;
  /**
   * What it is a fact about: "self" (where the body is, what it carries, how it is: the agent's
   * own doing brings it about) or "world" (what is out there, whatever the agent does). Default: "world".
   */
  about?: About;
}

/** What a condition is a fact about. A condition made of several is about the self only if every part is. */
export type About = "self" | "world";

/** A condition that was understood. */
export interface Condition {
  text: string;
  holds(ws: Workspace): boolean;
  /** What it is a fact about (see ConditionKind.about). */
  about: About;
}

export interface Conditions {
  /** The condition this text says, or null if it is not in the vocabulary. */
  parse(text: string | null | undefined): Condition | null;
  /** How each kind is written, for the planner. */
  forms: string[];
}

const NOT = "not ";
/** How "not" is written, for the planner. */
export const NOT_FORM = "not <condition>";

/** The vocabulary made of these kinds, plus "not", "and", and "or". What a text says is worked out once and kept. */
export function createConditions(kinds: readonly ConditionKind[]): Conditions {
  const known = new Map<string, Condition | null>();
  type Read = { check: (ws: Workspace) => boolean; about: About } | null;
  const joined = (parts: string[], all: boolean): Read => {
    const read_ = parts.map(read);
    if (!read_.every((r): r is NonNullable<Read> => r !== null)) return null;
    return { check: (ws) => (all ? read_.every((r) => r.check(ws)) : read_.some((r) => r.check(ws))), about: read_.every((r) => r.about === "self") ? "self" : "world" };
  };
  const read = (text: string): Read => {
    // Lowest precedence: "a or b"; next: "a and b".
    for (const [word, all] of [[" or ", false], [" and ", true]] as const) {
      if (!text.includes(word)) continue;
      const parts = text.split(word).map((p) => p.trim()).filter(Boolean);
      const made = parts.length > 1 ? joined(parts, all) : null;
      if (made) return made;
    }
    if (text.startsWith(NOT)) {
      const inner = read(text.slice(NOT.length).trim());
      return inner && { check: (ws) => !inner.check(ws), about: inner.about };
    }
    for (const kind of kinds) {
      const check = kind.read(text);
      if (check) return { check, about: kind.about ?? "world" };
    }
    return null;
  };
  return {
    parse(text) {
      const tidy = (text ?? "").trim().toLowerCase().replace(/\s+/g, " ");
      if (!tidy) return null;
      if (!known.has(tidy)) {
        const made = read(tidy);
        known.set(tidy, made && { text: tidy, holds: made.check, about: made.about });
      }
      return known.get(tidy)!;
    },
    forms: [...kinds.map((k) => k.form), NOT_FORM],
  };
}

/** A vocabulary with nothing in it: no condition is understood. */
export const NO_CONDITIONS: Conditions = { parse: () => null, forms: [] };
