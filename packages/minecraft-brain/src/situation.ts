import type { Skill, Workspace } from "@familiar/contracts";
import type { ChestMemory } from "@familiar/minecraft";
import type { Nearby } from "@familiar/minecraft";
import { minecraftDataOf } from "./read-state.js";

const ROLE = "You plan for a Minecraft player bot. It stays alive and keeps its things at base.";
/** At most this many remembered chests are described. */
const MAX_CHESTS = 8;

/** What the bot remembers about storage, and which chest is the base one. */
export interface Storage {
  chests: ChestMemory;
  /** The base chest's target id, or null when none is set. */
  baseChest: string | null;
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
  if (data) {
    const { self, time, nearby, current } = data;
    const fuller = full > 0;
    // With the feeling line alone, the body's numbers are not in the view: the line says how it is.
    const feels = (self as { feels?: string }).feels;
    lines.push(
      ...(feels ? [`Feels: ${feels}.`] : []),
      self.health === undefined ? `Carrying ${self.foodItems} food items.` : `Health ${self.health}/20, food ${self.food}/20 (${self.foodItems} food items).`,
      `Holding ${self.heldItem ?? "nothing"}; best weapon ${self.bestWeapon ?? "none"}.`,
      `Tools carried: ${describeTools(self.inventory)}.`,
      `At ${self.position.x},${self.position.y},${self.position.z} in ${self.dimension}. Inventory ${self.inventoryFullPct}% full, ${self.distanceToBase} blocks from base.`,
      `Carrying: ${counts(self.inventory)}.`,
      `It is ${time.isNight ? "night" : "day"}, light level ${time.lightLevel}.`,
      `Hazards nearby: ${list(nearby.hazards, fuller)}.`,
      `Mobs nearby: ${list(nearby.mobs.map((m) => ({ ...m, type: m.hostile ? `hostile ${m.type}${m.reachable ? "" : " (cannot reach you)"}` : m.type })), fuller)}.`,
      ...(fuller && nearby.blocks.length ? [`Blocks nearby: ${list(nearby.blocks, true)}.`] : []),
      ...(fuller && nearby.players.length ? [`Players nearby: ${list(nearby.players, true)}.`] : []),
      ...(fuller && nearby.heard.length ? [`Heard nearby: ${nearby.heard.map((h) => `${h.type} (${h.bearing.side}, at ${h.dist})`).join(", ")}.`] : []),
      `Doing now: ${current ? `${current.skill}${current.target ? ` (${current.target})` : ""} for ${current.secondsRunning}s` : "nothing"}.`,
    );
    // What it is shown is a selection: what was left out is counted, and what is new is named.
    const held = Object.entries(data.told?.heldBack ?? {});
    if (held.length) lines.push(`Not shown (name a kind in "detail" to be told of it in full): ${held.map(([channel, n]) => `${n} more ${channel}`).join(", ")}.`);
    if (data.told?.new?.length) lines.push(`Just appeared: ${data.told.new.join(", ")}.`);
  }
  if (storage) lines.push(...describeStorage(storage));
  lines.push(...notes);
  const events = ws.recentEvents.slice(-5);
  if (events.length) {
    lines.push(`Recent: ${events.map((e) => `${e.skill} ${e.type}${e.reason ? ` (${e.reason})` : ""}`).join(", ")}.`);
  }
  lines.push("Abilities:", ...skills.map((s) => `- ${s.name}: ${s.description}`));
  return lines.join("\n");
}

/** One line per remembered chest, base chest first, most recently seen next. */
function describeStorage({ chests, baseChest }: Storage): string[] {
  const known = Object.entries(chests.entries())
    .sort(([a, x], [b, y]) => Number(b === baseChest) - Number(a === baseChest) || y.seenAt - x.seenAt)
    .slice(0, MAX_CHESTS);
  if (!known.length) return ["Storage: no chest opened yet, so their contents are unknown."];
  return ["Storage (as last seen):", ...known.map(([id, r]) => `- ${id === baseChest ? "base chest" : "chest"} ${id}: ${counts(r.contents)}`)];
}

function counts(items: Record<string, number>): string {
  const entries = Object.entries(items);
  return entries.length ? entries.map(([name, n]) => `${n} ${name}`).join(", ") : "nothing";
}

function list(items: Nearby[], full = false): string {
  if (!items.length) return "none";
  return full ? items.map((i) => `${i.type} (${i.id}) at ${i.dist}`).join(", ") : items.slice(0, 5).map((i) => `${i.type} at ${i.dist}`).join(", ");
}

const PROGRESSION_KINDS = ["pickaxe", "axe", "sword", "shovel"] as const;
const TIER_RANK: Record<string, number> = { wooden: 0, golden: 1, stone: 2, iron: 3, diamond: 4, netherite: 5 };

function describeTools(inv: Record<string, number>): string {
  const best: string[] = [];
  const missing: string[] = [];
  for (const kind of PROGRESSION_KINDS) {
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
    if (topName) best.push(topName);
    else missing.push(kind);
  }
  const have = best.length ? best.join(", ") : "none";
  return missing.length ? `${have} (missing: ${missing.join(", ")})` : have;
}
