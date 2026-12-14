import type { State, Workspace } from "@familiar/contracts";
import { createConditions, type ConditionKind, type Conditions } from "@familiar/neocortex";
import { isBedBlock, isContainer, isHearth, isOre, isTreeLog, parseTarget, RELATIONS, type MinecraftStateData } from "@familiar/minecraft";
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

const COOKED_FOOD_ITEMS = new Set([
  "cooked_beef",
  "cooked_porkchop",
  "cooked_mutton",
  "cooked_chicken",
  "cooked_cod",
  "cooked_salmon",
  "baked_potato",
  "bread",
]);
const RAW_FOOD_ITEMS = new Set(["beef", "porkchop", "mutton", "chicken", "cod", "salmon", "potato"]);
const TOOL_FAMILIES = new Set(["pickaxe", "axe", "sword", "shovel", "hoe"]);

function matchesItemFamily(itemName: string, wanted: string): boolean {
  if (itemName === wanted) return true;
  if (wanted === "log" || wanted === "logs" || wanted === "wood") return isTreeLog(itemName);
  if (wanted === "planks" || wanted === "plank") return itemName.endsWith("_planks");
  if (TOOL_FAMILIES.has(wanted)) return itemName.endsWith(`_${wanted}`);
  if (wanted === "bed") return isBedBlock(itemName);
  if (wanted === "coal") return itemName === "coal" || itemName === "charcoal";
  if (wanted === "cooked_food" || wanted === "cooked_meat") return COOKED_FOOD_ITEMS.has(itemName);
  if (wanted === "raw_food" || wanted === "raw_meat") return RAW_FOOD_ITEMS.has(itemName);
  if (wanted === "armor") {
    return (
      itemName === "shield" ||
      itemName.endsWith("_helmet") ||
      itemName.endsWith("_chestplate") ||
      itemName.endsWith("_leggings") ||
      itemName.endsWith("_boots")
    );
  }
  return false;
}

function carriedFamilyCount(inv: Record<string, number>, wanted: string): number {
  let total = 0;
  for (const [name, count] of Object.entries(inv)) {
    if (matchesItemFamily(name, wanted)) total += count;
  }
  return total;
}

/** Carrying at least so many of an item (or item family like "log", "planks", "pickaxe", "bed"; bare item id like "carrying birch_log" defaults to 1). */
const carrying = self(kind(
  "carrying <count> <item>",
  new RegExp(`^carrying (?:at least )?(?:(\\d+) (?:of )?(.+)|([a-z0-9_]+))$`),
  ([, count, item, bareItem]) => {
    const clean = named((item ?? bareItem)!);
    if (!clean) return null;
    const needed = count ? Number(count) : 1;
    return (data) => carriedFamilyCount(data.self.inventory, clean) >= needed;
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
  if (wanted === "log" || wanted === "tree") return all.filter((t) => isTreeLog(t.type));
  if (wanted === "ore") return all.filter((t) => isOre(t.type));
  if (wanted === "bed") return all.filter((t) => isBedBlock(t.type));
  if (wanted === "furnace") return all.filter((t) => t.type === "furnace" || t.type === "smoker" || t.type === "blast_furnace");
  if (wanted === "hearth" || wanted === "fire") return all.filter((t) => isHearth(t.type));
  if (wanted === "container" || wanted === "chest") return all.filter((t) => isContainer(t.type));
  return all.filter((t) => t.type === wanted);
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
  return createConditions([carrying, within(places), needBelow, needAbove, timeIs, sees(places)]);
}

/** For the planner: how a condition is written, with one example of each kind. */
export function conditionsNote(conditions: Conditions, needs: readonly string[]): string {
  return (
    `Conditions (for a step's doneWhen and giveUpWhen, and for what you expect), each written exactly in one of these forms: ${conditions.forms.join("; ")}. ` +
    `For example: "carrying 3 bread", "carrying 4 log", "carrying 1 pickaxe", "within 3 of chest", "within 2 of base chest", "need hunger below 0.3", "time is night", "sees tree", "sees zombie", "not sees zombie", "sees stranger". ` +
    `People are named by who they are to you: ${RELATIONS.join(", ")} (or "person" for anyone). ` +
    `Needs: ${needs.join(", ")}. ` +
    // Planners wrote these backwards ("give up when: need health below 0.3" to mean badly hurt, or "doneWhen: not need health below 0.5" to mean healed).
    `A need measures deficit from 0 (met/healthy/fed) to 1 (desperate/critical), so it is LOW when satisfied: for doneWhen use "need hunger below 0.2" (fed) or "need health below 0.2" (healed); for giveUpWhen on threats use "not need danger below 0.4" or "sees hostile" (do NOT use "not need safety below 0.5" in giveUpWhen because "safety" also stays high while wounded or in the dark with no monsters); never use "not need ... below ..." in doneWhen.`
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
