import type { ItemWant } from "@familiar/contracts";
import type { Bot } from "mineflayer";
import type { Base } from "./base.js";
import type { ChestMemory } from "./chest-memory.js";
import type { Defence } from "./encode/state-data.js";
import type { Locomotion } from "./locomotion/index.js";
import type { Gut } from "./gut.js";
import type { Entity } from "./mc-types.js";
import type { Hurt, Pain } from "./pain.js";

/** What every Minecraft skill gets to act with. */
export interface MinecraftCtx {
  bot: Bot;
  base: Base;
  /** What the current goal wants the bot to carry (decided by the planner). */
  wants(): readonly ItemWant[];
  /** The locomotion controller: everything that travels goes through it. */
  locomotion: Locomotion;
  /** What the bot has learned about food: which foods make it ill. */
  gut: Gut;
  /** What the bot knows hurts, and how sore it is. */
  pain: Pain;
  /** The last time the bot was hurt, as its body felt it (null if never). */
  lastHurt(): Hurt | null;
  /** What the bot remembers about the chests it has opened. */
  chests: ChestMemory;
  /** The threat sense: the last sizing-up of what is near, and how far is safe from a creature. Default: none. */
  threats?: { latest(): Defence | null; safeDistance(entity: Entity): number };
  /** A level the brain is sharing right now (a signal such as "startle"), 0 to 1. Default: not known (0). */
  level?(signal: string): number;
  log: (msg: string) => void;
}
