import type { Skill, Workspace } from "@familiar/contracts";
import { INNATE_BAD_FOODS, type ChestMemory, type ChestRecord, type Nearby, type RecipeBook, type ThermalBook } from "@familiar/minecraft";
import { minecraftDataOf } from "./read-state.js";

const KNOWN_BAD_FOOD_SET = new Set<string>(INNATE_BAD_FOODS);

const ROLE = "You plan for a Minecraft player bot. It stays alive and keeps its things at base.";
/** At most this many remembered chests are described. */
const MAX_CHESTS = 8;

/** What the bot remembers about storage, its base chest, and its discovered recipe notebook. */
export interface Storage {
  chests: ChestMemory;
  /** The base chest's target id, or null when none is set. */
  baseChest: string | null;
  /** Personal notebook of recipes discovered so far (omitted in legacy tests). */
  recipes?: RecipeBook;
  /** Personal pyrotechnic notebook of thermal transformations discovered so far (omitted in legacy tests). */
  transforms?: ThermalBook;
}

/**
 * The situation in plain words for the prefrontal cortex's planner: the bot and what it carries,
 * its surroundings, what is in the chests it remembers, any extra notes (e.g. memories), recent
 * events and abilities. At `full = 0` (the default) it keeps the plain report (up to 5 hazards
 * and mobs, without target ids); above 0 (`cortex.situation` in `bots.json`) it includes target
 * ids, nearby blocks, players and sounds, and everything the thalamus's view passes.
 */
export function describeSituation<Ctx>(ws: Workspace, skills: Skill<Ctx>[], storage?: Storage, notes: string[] = [], reader = "prefrontal", full = 0): string {
  // The planner is told what the thalamus passes on to it, not the full state.
  const data = minecraftDataOf(ws.view(reader));
  const lines = [ROLE];
  const chestEntries = storage ? storage.chests.entries() : null;
  if (data) {
    const { self, time, nearby, current } = data;
    const storedInv: Record<string, number> = {};
    if (chestEntries) {
      for (const rec of Object.values(chestEntries)) {
        for (const [item, count] of Object.entries(rec.contents)) {
          if (count > 0) storedInv[item] = (storedInv[item] ?? 0) + count;
        }
      }
    }
    const fuller = full > 0;
    // With the feeling line alone, the body's numbers are not in the view: the line says how it is.
    const feels = (self as { feels?: string }).feels;
    lines.push(
      ...(feels ? [`Feels: ${feels}.`] : []),
      self.health === undefined ? `Carrying ${self.foodItems} food items.` : `Health ${self.health}/20, food ${self.food}/20 (${self.foodItems} food items).`,
      `Holding ${self.heldItem ?? "nothing"}; best weapon ${self.bestWeapon ?? "none"}.`,
      `Tools carried: ${describeTools(self.inventory, storedInv)}.`,
      `At ${self.position.x},${self.position.y},${self.position.z} in ${self.dimension}. Inventory ${self.inventoryFullPct}% full, ${self.distanceToBase} blocks from base.`,
      `Carrying: ${counts(self.inventory)}.`,
      `It is ${time.isNight ? "night" : "day"}, light level ${time.lightLevel}.`,
      `Hazards nearby: ${list(nearby.hazards, fuller)}.`,
      `Mobs nearby: ${list(nearby.mobs.map((m) => ({ ...m, type: m.hostile ? `hostile ${m.type}${m.reachable ? "" : " (cannot reach you)"}` : m.type })), fuller)}.`,
      ...(fuller && nearby.blocks.length ? [`Blocks nearby: ${list(nearby.blocks, true)}.`] : []),
      // Who is about is said at every level of detail, by who they are: never as a bare "player".
      ...(nearby.players.length ? [`People nearby: ${people(nearby.players, fuller)}.`] : []),
      ...(fuller && nearby.heard.length ? [`Heard nearby: ${nearby.heard.map((h) => `${h.type} (${h.bearing.side}, at ${h.dist})`).join(", ")}.`] : []),
      `Doing now: ${current ? `${current.skill}${current.target ? ` (${current.target})` : ""} for ${current.secondsRunning}s` : "nothing"}.`,
    );
    // What it is shown is a selection: what was left out is counted, and what is new is named.
    const held = Object.entries(data.told?.heldBack ?? {});
    if (held.length) lines.push(`Not shown (name a kind in "detail" to be told of it in full): ${held.map(([channel, n]) => `${n} more ${channel}`).join(", ")}.`);
    // (Said as what it is: a bare id says nothing, and one was taken for game to hunt when it was a campmate.)
    const whatIs = (id: string): string => {
      const person = nearby.players.find((p) => p.id === id);
      if (person) return `${person.type} ${person.name} (${id})`;
      const thing = [...nearby.mobs, ...nearby.blocks, ...nearby.hazards].find((t) => t.id === id);
      return thing ? `${thing.type} (${id})` : id;
    };
    if (data.told?.new?.length) lines.push(`Just appeared: ${data.told.new.map(whatIs).join(", ")}.`);
  }
  if (storage && chestEntries) {
    // Each remembered chest is said with what that rests on: when it was last opened, and whether it stands in view now.
    lines.push(...describeStorage(chestEntries, storage.baseChest, ws.state.timestamp, new Set((data?.nearby.blocks ?? []).map((b) => b.id))));
    const badFound = new Set<string>();
    if (data?.self?.inventory) {
      for (const [item, count] of Object.entries(data.self.inventory)) {
        if (count > 0 && KNOWN_BAD_FOOD_SET.has(item)) badFound.add(item);
      }
    }
    for (const rec of Object.values(chestEntries)) {
      for (const [item, count] of Object.entries(rec.contents)) {
        if (count > 0 && KNOWN_BAD_FOOD_SET.has(item)) badFound.add(item);
      }
    }
    if (badFound.size > 0 || (data?.self?.badFoodItems ?? 0) > 0) {
      const names = badFound.size > 0 ? [...badFound].join(", ") : "rotten_flesh, spider_eye";
      lines.push(
        `Inedible bad foods (${names}): toxic/harmful items refused by eat unless starving at 0 food — do NOT withdraw or plan to eat them for healing; run forage or hunt real food instead.`,
      );
    }
    if (storage.recipes) {
      const known = storage.recipes.list().map((r) => r.output);
      lines.push(
        known.length === 0
          ? "Recipes discovered: none yet (run tinker with carried materials to discover planks, sticks, crafting_table, tools, torches, and camp stations; craft_item only crafts discovered recipes)."
          : `Recipes discovered (${known.length}): ${known.join(", ")} (run tinker with new materials or at a crafting_table to discover more).`,
      );
    }
    if (storage.transforms) {
      const knownT = storage.transforms.list().map((t) => `${t.input}->${t.output} (${t.station})`);
      lines.push(
        knownT.length === 0
          ? "Thermal transforms discovered: none yet (run smelt near a campfire or furnace with raw meats, logs, ores, sand, or clay to discover cooking/smelting transforms and fuels)."
          : `Thermal transforms discovered (${knownT.length}): ${knownT.join(", ")}.`,
      );
    }
  }
  lines.push(...notes);
  const events = ws.recentEvents.slice(-5);
  if (events.length) {
    lines.push(`Recent: ${events.map((e) => `${e.skill} ${e.type}${e.reason ? ` (${e.reason})` : ""}`).join(", ")}.`);
  }
  lines.push("Abilities:", ...skills.map((s) => `- ${s.name}: ${s.description}`));
  return lines.join("\n");
}

/** One line per remembered chest, base chest first, most recently seen next. */
function describeStorage(entries: Record<string, ChestRecord>, baseChest: string | null, now: number, inView: ReadonlySet<string>): string[] {
  const known = Object.entries(entries)
    .sort(([a, x], [b, y]) => Number(b === baseChest) - Number(a === baseChest) || y.seenAt - x.seenAt)
    .slice(0, MAX_CHESTS);
  if (!known.length) return ["Storage: no chest opened yet, so their contents are unknown."];
  const evidence = (id: string, r: ChestRecord) => [`opened ${ago(now - r.seenAt)} ago`, ...(inView.has(id) ? ["in view now"] : [])].join(", ");
  return ["Storage (each chest stands where it is listed; as last seen):", ...known.map(([id, r]) => `- ${id === baseChest ? "base chest" : "chest"} ${id} (${evidence(id, r)}): ${counts(r.contents)}`)];
}

/** A length of time in round words. */
function ago(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 90 ? `${s} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${Math.round(s / 3600)} h`;
}

function counts(items: Record<string, number>): string {
  const entries = Object.entries(items);
  return entries.length ? entries.map(([name, n]) => `${n} ${name}`).join(", ") : "nothing";
}

function list(items: Nearby[], full = false): string {
  if (!items.length) return "none";
  return full ? items.map((i) => `${i.type} (${i.id}) at ${i.dist}`).join(", ") : items.slice(0, 5).map((i) => `${i.type} at ${i.dist}`).join(", ");
}

/** What each sort of person is, said once beside the first of them. Add a relation: add its line. */
const WHO: Record<string, string> = {
  campmate: "lives at this camp and shares its chest and beds; no threat, carry on with your work around them",
  stranger: "is not yet known to you; neither friend nor threat so far",
  rival: "has harmed you or yours before; keep your distance",
};

/** The people in view, each by who they are and their name, with what that sort of person is said once. */
function people(players: (Nearby & { name?: string })[], full: boolean): string {
  const said = new Set<string>();
  return players
    .map((p) => {
      const what = WHO[p.type] && !said.has(p.type) ? ` (a ${p.type} ${WHO[p.type]})` : "";
      said.add(p.type);
      return `${p.type}${p.name ? ` ${p.name}` : ""}${full ? ` (${p.id})` : ""} at ${p.dist}${what}`;
    })
    .join(", ");
}

const PROGRESSION_KINDS = ["pickaxe", "axe", "sword", "shovel"] as const;
const TIER_RANK: Record<string, number> = { wooden: 0, golden: 1, stone: 2, iron: 3, diamond: 4, netherite: 5 };

function bestToolIn(inv: Record<string, number>, kind: (typeof PROGRESSION_KINDS)[number]): string | null {
  let topName: string | null = null;
  let topRank = -1;
  for (const [name, count] of Object.entries(inv)) {
    if (count <= 0 || !name.endsWith(`_${kind}`)) continue;
    const rank = TIER_RANK[name.slice(0, -kind.length - 1)] ?? 0;
    if (rank > topRank) {
      topRank = rank;
      topName = name;
    }
  }
  return topName;
}

function describeTools(inv: Record<string, number>, storedInv: Record<string, number> = {}): string {
  const best: string[] = [];
  const inStorage: string[] = [];
  const missing: string[] = [];
  for (const kind of PROGRESSION_KINDS) {
    const carried = bestToolIn(inv, kind);
    if (carried) {
      best.push(carried);
    } else {
      const stored = bestToolIn(storedInv, kind);
      if (stored) inStorage.push(stored);
      else missing.push(kind);
    }
  }
  const have = best.length ? best.join(", ") : "none";
  const extras: string[] = [];
  if (inStorage.length) extras.push(`in storage: ${inStorage.join(", ")} — use take_items to equip`);
  if (missing.length) extras.push(`missing: ${missing.join(", ")}`);
  return extras.length ? `${have} (${extras.join("; ")})` : have;
}
