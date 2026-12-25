import type { ItemWant, Skill, State, Workspace } from "@familiar/contracts";
import { createConditions, type ConditionKind, type Conditions } from "@familiar/neocortex";
import { carriedFamilyCount, minecraftSkills, resourceName, matchesBlockFamily, parseTarget, RELATIONS, type MinecraftStateData } from "@familiar/minecraft";
import { needsNow } from "./needs.js";
import { isPerceived, minecraftDataOf } from "./read-state.js";

// The player's conditions: what a step's "done when" and "give up when" can say. Each kind is a
// few words the planner writes and a check read from the state (and the needs). A check only
// reads: it changes nothing. Before the first state arrives, every condition is false.
// Add a condition: write a kind here and add it to the list in playerConditions.

/** A place the bot knows by name (the base chest, the bed, a chest it has opened). */
export interface NamedPlace {
  name: string;
  place: { x: number; y: number; z: number; dimension?: string };
}

/** A kind whose check reads the Minecraft state. */
const kind = (form: string, pattern: RegExp, check: (match: RegExpExecArray) => ((data: MinecraftStateData, ws: Workspace) => boolean) | null): ConditionKind => ({
  form,
  read(text) {
    const match = pattern.exec(text);
    const made = match && check(match);
    if (!made) return null;
    return (ws) => {
      const data = minecraftDataOf(ws.state);
      return data !== null && made(data, ws);
    };
  },
});

/**
 * A kind that is a fact about the bot itself (where it is, what it carries, how it is): its own
 * doing brings it about, so one that does not hold yet says nothing of the world.
 */
const self = (made: ConditionKind): ConditionKind => ({ ...made, about: "self" });

const NUMBER = "(\\d+(?:\\.\\d+)?)";
/** A kind of thing or an item, by its game name (spaces read as underscores). */
const named = (words: string) => words.trim().replace(/ /g, "_");

const carryingPattern = /^carrying (?:at least )?(?:(\d+) (?:of )?(.+)|([a-z0-9_]+))$/;
/** Use the same shorthand and quantities for planning, execution and completion. */
function expandList(text: string) {
  return /^\s*carrying\s+(?:at least\s+)?\d+\s/i.test(text)
    ? text.replace(/\b(and|or)\s+(?=\d+\s)/gi, "$1 carrying ")
        // Keep trailing modifiers out of item names and alternatives.
        .replace(/(\bcarrying\s+(?:at least\s+)?\d+\s+(?:of\s+)?[a-z0-9_]+)\s+(?:already|or more)(?=\s+(?:and|or)\s+|\s*$)/gi, "$1")
    : text;
}

function quantity(match: RegExpExecArray): ItemWant {
  return { item: resourceName(named((match[2] ?? match[3])!)), count: Number(match[1] ?? 1) };
}

/** Alternatives of required quantities. Leave mixed or negative predicates to the general evaluator. */
export function inventoryTargets(text?: string | null): ItemWant[][] | null {
  if (!text || !/^ *carrying /i.test(text)) return null;
  const groups: ItemWant[][] = [];
  for (const alternative of expandList(text.toLowerCase().trim().replace(/\s+/g, " ")).split(" or ")) {
    const group: ItemWant[] = [];
    for (const atom of alternative.split(" and ")) {
      const match = carryingPattern.exec(atom);
      if (!match || /\bnot\b/.test(atom)) return null;
      group.push(quantity(match));
    }
    groups.push(group);
  }
  return groups;
}

export { compatibleItem } from "@familiar/minecraft";

// Detached step lists (e.g. replay) have no runtime bindings.
const builtinEffects = new Map(minecraftSkills.map(skill => [skill.name, skill.effects]));

/** Only rule out known mismatches. A harvest of stone, ore or a crop can drop a different item. */
export function routineProblem(routine: Skill<unknown>["routine"], doneWhen?: string, inventory?: Record<string, number>): string | null {
  if (!routine?.steps?.length) return null;
  const { steps } = routine;
  const alternatives = inventoryTargets(doneWhen);
  if (!alternatives) return null;
  const canSupply = (want: ItemWant) => {
    if (inventory && carriedFamilyCount(inventory, want.item) >= want.count) return true;
    return steps.some(({ primitive, target }, index) => {
      const effects = routine.effectsAt?.(index) ?? builtinEffects.get(primitive);
      if (effects?.inventory === "none" || effects?.inventory === "remove") return false;
      return effects?.canSupply?.(want.item, target) !== false;
    });
  };
  const missing = alternatives.map(group => group.find(w => !canSupply(w)));
  if (missing.some(w => !w)) return null;
  return "routine mismatch, no step supplies " + missing.map(w => w!.item).join(" or ");
}

/** Carrying at least so many of an item (or item family like "log", "planks", "pickaxe", "bed"; bare item id like "carrying birch_log" defaults to 1). */
const carrying = self(kind(
  "carrying <count> <item>",
  carryingPattern,
  (match) => {
    const { item, count } = quantity(match);
    return (data) => carriedFamilyCount(data.self.inventory, item) >= count;
  },
));

/** How far the bot is from a position, in blocks. */
const away = (data: MinecraftStateData, at: { x: number; y: number; z: number }) => Math.hypot(at.x - data.self.position.x, at.y - data.self.position.y, at.z - data.self.position.z);

/**
 * Within a distance of a spot, of a place known by name, or of the nearest thing of a kind in view.
 * The place is read as a skill reads its target (`parseTarget`), so a step's "done when" and its
 * skill mean the same spot by the same words: "pos:x,y,z", "<any label> at x,y,z" (as the planner
 * is shown its known places), "nearest:<kind>", "player:<name>", "entity:<id>".
 */
function within(places: () => NamedPlace[]): ConditionKind {
  return self(kind("within <blocks> of <a kind of thing, a known place, or pos:x,y,z>", new RegExp(`^within ${NUMBER}(?: blocks?)? of (?:an? |the )?(.+)$`), ([, blocks, what]) => {
    const reach = Number(blocks);
    const aimed = parseTarget(what!);
    if (aimed?.kind === "pos") return (data) => away(data, aimed) <= reach;
    if (what === "base") return (data) => data.self.distanceToBase <= reach;
    const wanted = aimed?.kind === "nearest" ? aimed.name : named(what!);
    // One thing named by its id, as a skill's target names it ("player:<name>", "entity:<id>"): that thing, wherever it is in view.
    if (aimed?.kind === "player" || aimed?.kind === "entity") {
      return (data) => [...data.nearby.players, ...data.nearby.mobs].some((t) => t.id.toLowerCase() === what && t.dist <= reach);
    }
    return (data, ws) => {
      const place = places().find((p) => p.name.toLowerCase() === what && (p.place.dimension ?? data.self.dimension) === data.self.dimension);
      if (place) return away(data, place.place) <= reach;
      return thingsOfKind(ws, wanted).some((t) => t.dist <= reach);
    };
  }));
}

/** The things of a kind in the state (which is what "in view" means: what the body senses now), each with how far off it is. */
function thingsOfKind(ws: Workspace, wanted: string): { dist: number }[] {
  const data = minecraftDataOf(ws.state);
  if (!data) return [];
  const { hazards, mobs, blocks, players } = data.nearby;
  if (wanted === "hostile") return mobs.filter((m) => m.hostile);
  // Anyone at all; one sort of person ("campmate", "stranger", "rival") is matched by its kind, like any other thing.
  if (wanted === "player" || wanted === "person") return players;
  const all = [...hazards, ...mobs, ...blocks, ...players];
  return all.filter((t) => matchesBlockFamily(t.type, wanted));
}

/** A need (by its name, or by what it is about: every need of that sort) below a level from 0 to 1. */
const needBelow: ConditionKind = {
  about: "self",
  form: "need <name> below <level from 0 to 1>",
  read(text) {
    const match = new RegExp(`^need (.+) below ${NUMBER}$`).exec(text);
    if (!match) return null;
    const [name, level] = [named(match[1]!), Number(match[2])];
    return (ws) => {
      const about = needsNow(ws).filter((n) => n.name === name || n.kind === name);
      return about.length > 0 && about.every((n) => n.level < level);
    };
  },
};

/** A need (by its name, or by what it is about: any need of that sort) above a level from 0 to 1. */
const needAbove: ConditionKind = {
  about: "self",
  form: "need <name> above <level from 0 to 1>",
  read(text) {
    const match = new RegExp(`^need (.+) above ${NUMBER}$`).exec(text);
    if (!match) return null;
    const [name, level] = [named(match[1]!), Number(match[2])];
    return (ws) => {
      const about = needsNow(ws).filter((n) => n.name === name || n.kind === name);
      return about.length > 0 && about.some((n) => n.level > level);
    };
  },
};

/** The time of day. */
const timeIs = kind("time is day | time is night", /^(?:the )?time is (day|night)$/, ([, when]) => (data) => data.time.isNight === (when === "night"));

/** Something of a kind being in view, or a place known by name ("base chest"): the thing that stands at that spot is in view. */
function sees(places: () => NamedPlace[]): ConditionKind {
  return {
    form: "sees <a kind of thing or a known place>",
    read(text) {
      const match = /^(?:sees|in view:?) (?:an? |the )?(.+)$/.exec(text);
      if (!match) return null;
      const [words, wanted] = [match[1]!, named(match[1]!)];
      return (ws) => {
        const data = minecraftDataOf(ws.state);
        const place = data && places().find((p) => p.name.toLowerCase() === words && (p.place.dimension ?? data.self.dimension) === data.self.dimension);
        // (A spot is read as a skill reads its target, so "sees bed at x,y,z" is the thing at that spot being in view.)
        const aimed = place ? null : parseTarget(words);
        const at = place?.place ?? (aimed?.kind === "pos" ? aimed : null);
        if (data && at) {
          const id = `pos:${at.x},${at.y},${at.z}`;
          return [...data.nearby.blocks, ...data.nearby.hazards].some((t) => t.id === id && isPerceived(t));
        }
        return thingsOfKind(ws, wanted).length > 0;
      };
    },
  };
}

/** The player's vocabulary of conditions. `places`: the places the bot knows by name right now. */
export function playerConditions(places: () => NamedPlace[] = () => []): Conditions {
  const conditions = createConditions([carrying, within(places), needBelow, needAbove, timeIs, sees(places)]);
  return {
    ...conditions,
    parse(text) {
      return conditions.parse(text ? expandList(text) : text);
    },
  };
}

/** For the planner: how a condition is written, with one example of each kind. */
export function conditionsNote(conditions: Conditions, needs: readonly string[]): string {
  return (
    `Conditions (for a step's doneWhen and giveUpWhen, and for what you expect), each written exactly in one of these forms: ${conditions.forms.join("; ")}. ` +
    `People: ${RELATIONS.join(", ")} or person. ` +
    (needs.length ? `Needs: ${needs.join(", ")}. ` : "") +
    'Needs measure deficit (0 met, 1 critical). Use "need hunger below 0.2" when fed. For immediate threats use "sees hostile" or "need danger above 0.4". Safety also includes wounds and darkness.'
  );
}

/**
 * A skill's target written as a kind of thing, so that a chain of skills can be run again
 * somewhere else: a block or creature in the state becomes "nearest:<its kind>". A target that
 * is already name-free (nearest:, item:, dir:, level:) stays as it is, and so does no target.
 * Null: it cannot be written so (a bare spot, a player, a thing no longer in the state).
 */
export function targetAsKind(target: string | undefined, state: State): string | null | undefined {
  if (target === undefined) return undefined;
  if (!/^(pos|entity|player):/.test(target)) return target;
  const data = minecraftDataOf(state);
  if (!data || target.startsWith("player:")) return null;
  const thing = [...data.nearby.mobs, ...data.nearby.blocks].find((t) => t.id === target);
  return thing ? `nearest:${thing.type}` : null;
}

/** The forced retreat, as a goal nothing ordinary replaces until the bot is safe: no need about safety is pressing any more. */
export const RETREAT_GOAL = { priority: 1, protected: true, doneWhen: "need safety below 0.5" };
