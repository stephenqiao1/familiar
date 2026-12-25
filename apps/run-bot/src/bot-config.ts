import { readFile } from "node:fs/promises";
import {
  DEFAULT_FOCUS,
  DEFAULT_NORADRENALINE,
  DEFAULT_OXYTOCIN,
  DEFAULT_PATIENCE,
  DEFAULT_PERSONALITY,
  focusProblem,
  noradrenalineProblem,
  oxytocinProblem,
  patienceProblem,
  personalityProblem,
} from "@familiar/neuromodulators";
import { DEFAULT_POSTURE, postureProblem } from "@familiar/minecraft";
import {
  DEFAULT_DEFENCE,
  DEFAULT_LOCOMOTION,
  DEFAULT_MEDULLA,
  DEFAULT_REFLEXES,
  defenceProblem,
  locomotionProblem,
  medullaProblem,
  reflexesProblem,
} from "@familiar/minecraft-brain";
import { DEFAULT_SELECTION, selectionProblem } from "@familiar/basal-ganglia";
import { DEFAULT_DRIVES, DRIVES_OFF, drivesProblem } from "@familiar/region-hypothalamus";
import { DEFAULT_THALAMUS, thalamusProblem } from "@familiar/region-thalamus";
import { cingulateProblem, DEFAULT_CINGULATE } from "@familiar/region-cingulate";
import { DEFAULT_FRONTOPOLAR, frontopolarProblem } from "@familiar/region-frontopolar";
import { DEFAULT_TPJ, tpjProblem } from "@familiar/region-tpj";
import { DEFAULT_LANGUAGE, languageProblem } from "@familiar/region-language";
import { DEFAULT_INSULA, insulaProblem } from "@familiar/region-insula";
import { cortexProblem, DEFAULT_CORTEX } from "@familiar/neocortex";
import { cerebellumProblem, DEFAULT_CEREBELLUM } from "@familiar/region-cerebellum";
import { amygdalaProblem, DEFAULT_AMYGDALA } from "@familiar/region-amygdala";
import { arousalProblem, brainstemProblem, colliculusProblem, DEFAULT_AROUSAL, DEFAULT_BRAINSTEM, DEFAULT_COLLICULUS } from "@familiar/region-brainstem";

const DEFAULT_BOTS_FILE = process.env.FAMILIAR_BOTS_FILE || "bots.json";

export interface MemorySettings {
  /** How long a weak memory takes to lose half its strength, in in-game days (20 minutes each). */
  halfLifeDays: number;
  /** The hippocampus's map: how fast a place becomes familiar, 0 to 1. 0: no map is kept. */
  map: number;
  /** The order of events: memories link to the one before, good and bad are kept apart, "leads to" facts are built. 0: off. */
  order: number;
  /** Replay on the map: how strongly "led to good" and "led to harm" are marked, 0 to 1. 0: no replay. */
  replay: number;
  /** Locomotion is given known spots to pass on the way to somewhere out of sight. 0: off. */
  waypoints: number;
}

export const DEFAULT_MEMORY: MemorySettings = { halfLifeDays: 2, map: 1, order: 1, replay: 1, waypoints: 1 };
/** Every hippocampus addition off: memory as it was before the map. */
export const NO_MAP = { map: 0, order: 0, replay: 0, waypoints: 0 };

function memoryProblem(memory: MemorySettings): string | null {
  if (!(memory.halfLifeDays > 0)) return `memory.halfLifeDays must be above 0, got ${memory.halfLifeDays}`;
  for (const key of ["map", "order", "replay", "waypoints"] as const) {
    const n = memory[key];
    if (typeof n !== "number" || !(n >= 0 && n <= 1)) return `memory.${key} must be between 0 and 1, got ${n}`;
  }
  return null;
}

// Merge only the nested maps the old format merged. Lists are replacements,
// including an intentionally empty list of inborn fears or known hazards.
function section<T extends object>(defaults: T, validate: (value: T) => string | null, nested?: keyof T) {
  return (input: object, where: string): T => {
    const value = { ...defaults, ...input };
    if (nested) value[nested] = { ...defaults[nested], ...value[nested] };
    const error = validate(value);
    if (error) throw new Error(where + error);
    return value;
  };
}

const sections = {
  personality: section(DEFAULT_PERSONALITY, personalityProblem),
  patience: section(DEFAULT_PATIENCE, patienceProblem),
  noradrenaline: section(DEFAULT_NORADRENALINE, noradrenalineProblem),
  focus: section(DEFAULT_FOCUS, focusProblem),
  oxytocin: section(DEFAULT_OXYTOCIN, oxytocinProblem),
  brainstem: section(DEFAULT_BRAINSTEM, brainstemProblem),
  locomotion: section(DEFAULT_LOCOMOTION, locomotionProblem),
  reflexes: section(DEFAULT_REFLEXES, reflexesProblem),
  medulla: section(DEFAULT_MEDULLA, medullaProblem),
  posture: section(DEFAULT_POSTURE, postureProblem),
  colliculus: section(DEFAULT_COLLICULUS, colliculusProblem, "weights"),
  defence: section(DEFAULT_DEFENCE, defenceProblem),
  arousal: section(DEFAULT_AROUSAL, arousalProblem),
  drives: section(DEFAULT_DRIVES, drivesProblem, "weights"),
  thalamus: section(DEFAULT_THALAMUS, thalamusProblem, "limits"),
  selection: section(DEFAULT_SELECTION, selectionProblem, "habit"),
  memory: section(DEFAULT_MEMORY, memoryProblem),
  amygdala: section(DEFAULT_AMYGDALA, amygdalaProblem, "readers"),
  cerebellum: section(DEFAULT_CEREBELLUM, cerebellumProblem),
  cortex: section(DEFAULT_CORTEX, cortexProblem),
  insula: section(DEFAULT_INSULA, insulaProblem),
  cingulate: section(DEFAULT_CINGULATE, cingulateProblem, "readers"),
  frontopolar: section(DEFAULT_FRONTOPOLAR, frontopolarProblem, "readers"),
  tpj: section(DEFAULT_TPJ, tpjProblem, "readers"),
  language: section(DEFAULT_LANGUAGE, languageProblem, "readers"),
};

export type BotConfig = { [K in keyof typeof sections]: ReturnType<typeof sections[K]> };
type Overrides = { [K in keyof BotConfig]?: Partial<BotConfig[K]> };

// Traits are authoring shortcuts, never a second set of inputs to the brain.
function fromTraits(raw: unknown, where: string): Overrides {
  if (raw === undefined) return {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error(where + "traits must be an object");
  const patch: Overrides = {};
  for (const [name, value] of Object.entries(raw)) {
    const invalid = (why: string): never => { throw new Error(where + "traits." + name + " " + why); };
    function level(min = 0, max = 1): number {
      if (typeof value !== "number" || !(value >= min && value <= max)) return invalid(`must be a number from ${min} to ${max}`);
      return value;
    }
    function enabled(): boolean {
      return typeof value === "boolean" ? value : invalid("must be true or false");
    }
    switch (name) {
      case "bravery": patch.brainstem = { bravery: level() }; break;
      case "sleepDepth": patch.arousal = { wakeThreshold: level() }; break;
      case "patience": patch.patience = { resting: level(0.05, 0.95) }; break;
      case "focus": patch.focus = { resting: level(0.05, 0.95) }; break;
      case "curiosity": patch.personality = { noveltyBonus: level() }; break;
      case "adaptiveNeeds":
        patch.drives = enabled() ? DEFAULT_DRIVES : DRIVES_OFF;
        break;
      case "reflectivePlanning": {
        const strength = enabled() ? 1 : 0;
        patch.cortex = { worth: strength, check: strength, stack: strength, situation: strength };
        break;
      }
      case "hazardKnowledge":
        if (value === "basic") {
          patch.reflexes = { innateHurts: ["lava", "fire", "soul_fire"] };
          patch.medulla = { innateBadFoods: [] };
          patch.posture = { innateLoose: [] };
        } else if (value !== "standard") invalid("must be basic or standard");
        break;
      case "threatKnowledge":
        if (value === "none") patch.defence = { innateThreats: [], innateNeverFight: [] };
        else if (value !== "standard") invalid("must be none or standard");
        break;
      default: invalid("is unknown");
    }
  }
  return patch;
}

/** Resolve one bot without mutating the supplied settings. Explicit region fields win. */
export function resolveBotConfig(raw: unknown, where = ""): BotConfig {
  const entry = { ...raw as Record<string, unknown> };
  const traits = fromTraits(entry.traits, where);
  function move(from: string, key: string, to: string, field: string) {
    const { [key]: old, ...rest } = entry[from] as Record<string, unknown> ?? {};
    if (old === undefined) return;
    const current = entry[to] as Record<string, unknown> | undefined;
    console.warn(`${where}${from}.${key} is now ${to}.${field}; the old name still works${current?.[field] !== undefined ? ", but " + to + "." + field + " is set too and wins" : ""}.`);
    entry[from] = rest;
    entry[to] = { [field]: old, ...current };
  }
  move("brainstem", "arousalGate", "arousal", "gate");
  move("colliculus", "fieldOfView", "thalamus", "fieldOfView");
  // The movement model owns its bounds, even for old files that specify them.
  entry.cerebellum = { ...entry.cerebellum as object, bounds: DEFAULT_CEREBELLUM.bounds };
  const keys = Object.keys(sections) as (keyof BotConfig)[];
  return Object.fromEntries(keys.map(key => [
    key, sections[key]({ ...traits[key], ...entry[key] as object }, where),
  ])) as BotConfig;
}

export async function loadBotConfig(name: string, file = DEFAULT_BOTS_FILE): Promise<BotConfig> {
  const bots = await readBots(file);
  return resolveBotConfig(bots[name], `${file}: bot "${name}": `);
}

/** The file's bots by name; none if the file is missing. Throws if it exists but is not valid. */
async function readBots(file: string): Promise<Record<string, unknown>> {
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch {
    return {};
  }
  const bots: unknown = JSON.parse(text);
  if (bots === null || typeof bots !== "object" || Array.isArray(bots)) throw new Error(`${file} must map bot names to settings`);
  return bots as Record<string, unknown>;
}
