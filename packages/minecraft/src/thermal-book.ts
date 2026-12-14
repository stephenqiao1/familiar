// Personal pyrotechnic / thermal notebook (`data/<bot>/known-transforms.json`).
// Starts completely blank so each bot discovers which materials cook on a campfire, smelt/fire in a furnace
// (charcoal, cooked meat, bricks, terracotta, glass, copper, iron, gold, smooth stone), and burn as fuel
// purely from physical experimentation or peer observation — zero hardcoded `FOOD_INPUTS` or `ORE_INPUTS`!

export type ThermalStation = "campfire" | "furnace";

export interface DiscoveredTransform {
  /** Raw input item placed on fire or into a furnace (e.g. "porkchop", "oak_log", "clay_ball", "sand", "raw_iron"). */
  input: string;
  /** Resulting transformed item (e.g. "cooked_porkchop", "charcoal", "brick", "glass", "iron_ingot"). */
  output: string;
  /** Thermal station class ("campfire" open hearth vs enclosed "furnace"/"smoker"/"blast_furnace"). */
  station: ThermalStation;
  learnedBy: "experiment" | "observed";
  discoveredAt: number;
}

export interface SavedThermalBook {
  transforms: Record<string, DiscoveredTransform>;
  fuels: string[];
  triedInputs: {
    campfire: string[];
    furnace: string[];
  };
  triedFuels: string[];
}

export interface ThermalBook {
  /** Whether `input` is known to transform on `station` (or any station when `station` is omitted). */
  hasInput(input: string, station?: ThermalStation): boolean;
  /** Returns the discovered transform for `(station, input)`, if known. */
  get(station: ThermalStation, input: string): DiscoveredTransform | undefined;
  /** All known transforms producing `output`. */
  forOutput(output: string): DiscoveredTransform[];
  /** All discovered transforms, oldest first. */
  list(): DiscoveredTransform[];
  /** Total count of discovered `(station, input)` transforms. */
  count(): number;
  /** Known combustible furnace fuels discovered so far. */
  fuels(): string[];
  hasFuel(item: string): boolean;
  recordFuel(item: string): boolean;
  hasTriedFuel(item: string): boolean;
  markTriedFuel(item: string): void;
  hasTriedInput(station: ThermalStation, input: string): boolean;
  markTriedInput(station: ThermalStation, input: string): void;
  /** Records a newly discovered transform; returns `true` if genuinely new. */
  record(entry: DiscoveredTransform): boolean;
  entries(): SavedThermalBook;
}

const keyOf = (station: ThermalStation, input: string) => `${station}:${input}`;

/**
 * Pure physical affordance filter: tools, weapons, armor, beds, chests, and workstations
 * are finished multi-part artifacts, not raw thermal feedstock to toss into fire.
 * Every raw meat, plant, crop, log, earth, sand, clay, stone, and ore lump IS eligible to test!
 */
export function isCandidateThermalInput(name: string): boolean {
  if (!name || name === "air") return false;
  if (
    /(_pickaxe|_sword|_axe|_shovel|_hoe|_helmet|_chestplate|_leggings|_boots|_bed|_door|_boat)$/.test(name) ||
    name === "shield" ||
    name === "bow" ||
    name === "crossbow" ||
    name === "flint_and_steel" ||
    name === "shears" ||
    name === "crafting_table" ||
    name === "furnace" ||
    name === "smoker" ||
    name === "blast_furnace" ||
    name === "chest" ||
    name === "barrel" ||
    name === "campfire" ||
    name === "soul_campfire" ||
    name === "torch" ||
    name === "lantern" ||
    name === "bucket" ||
    name.startsWith("cooked_") ||
    name === "baked_potato" ||
    name === "bread" ||
    name === "charcoal" ||
    name.endsWith("_ingot") ||
    name === "brick" ||
    name === "terracotta" ||
    name === "glass"
  ) {
    return false;
  }
  return true;
}

/** Pure physical affordance filter for testing whether a carried item is combustible furnace fuel. */
export function isCandidateThermalFuel(name: string, isEdible: boolean): boolean {
  if (!name || name === "air" || isEdible) return false;
  if (
    /(_pickaxe|_sword|_axe|_shovel|_hoe|_helmet|_chestplate|_leggings|_boots|_bed)$/.test(name) ||
    name === "shield" ||
    name === "flint_and_steel" ||
    name === "crafting_table" ||
    name === "furnace" ||
    name === "smoker" ||
    name === "blast_furnace" ||
    name === "chest" ||
    name === "campfire" ||
    name === "soul_campfire" ||
    name === "torch" ||
    name.endsWith("_ingot") ||
    name.startsWith("raw_") ||
    name.endsWith("_ore")
  ) {
    return false;
  }
  return true;
}

export function createThermalBook(saved?: Partial<SavedThermalBook> | null): ThermalBook {
  const map = new Map<string, DiscoveredTransform>();
  const fuelSet = new Set<string>(Array.isArray(saved?.fuels) ? saved.fuels.filter((x): x is string => typeof x === "string") : []);
  const triedCampfire = new Set<string>(
    Array.isArray(saved?.triedInputs?.campfire) ? saved.triedInputs.campfire.filter((x): x is string => typeof x === "string") : [],
  );
  const triedFurnace = new Set<string>(
    Array.isArray(saved?.triedInputs?.furnace) ? saved.triedInputs.furnace.filter((x): x is string => typeof x === "string") : [],
  );
  const triedFuelSet = new Set<string>(
    Array.isArray(saved?.triedFuels) ? saved.triedFuels.filter((x): x is string => typeof x === "string") : [],
  );

  if (saved?.transforms && typeof saved.transforms === "object") {
    for (const [, raw] of Object.entries(saved.transforms)) {
      if (
        raw &&
        typeof raw.input === "string" &&
        typeof raw.output === "string" &&
        (raw.station === "campfire" || raw.station === "furnace")
      ) {
        const k = keyOf(raw.station, raw.input);
        map.set(k, {
          input: raw.input,
          output: raw.output,
          station: raw.station,
          learnedBy: raw.learnedBy === "observed" ? "observed" : "experiment",
          discoveredAt: typeof raw.discoveredAt === "number" ? raw.discoveredAt : 0,
        });
        if (raw.station === "campfire") triedCampfire.add(raw.input);
        else triedFurnace.add(raw.input);
      }
    }
  }

  const triedSetFor = (station: ThermalStation) => (station === "campfire" ? triedCampfire : triedFurnace);

  return {
    hasInput(input, station) {
      if (station) return map.has(keyOf(station, input));
      return map.has(keyOf("campfire", input)) || map.has(keyOf("furnace", input));
    },
    get: (station, input) => map.get(keyOf(station, input)),
    forOutput: (output) => [...map.values()].filter((t) => t.output === output),
    list: () => [...map.values()].sort((a, b) => a.discoveredAt - b.discoveredAt),
    count: () => map.size,
    fuels: () => [...fuelSet],
    hasFuel: (item) => fuelSet.has(item),
    recordFuel(item) {
      triedFuelSet.add(item);
      if (fuelSet.has(item)) return false;
      fuelSet.add(item);
      return true;
    },
    hasTriedFuel: (item) => triedFuelSet.has(item) || fuelSet.has(item),
    markTriedFuel(item) {
      triedFuelSet.add(item);
    },
    hasTriedInput: (station, input) => triedSetFor(station).has(input) || map.has(keyOf(station, input)),
    markTriedInput(station, input) {
      triedSetFor(station).add(input);
    },
    record(entry) {
      const k = keyOf(entry.station, entry.input);
      triedSetFor(entry.station).add(entry.input);
      const isNew = !map.has(k);
      if (isNew) {
        map.set(k, { ...entry });
      }
      return isNew;
    },
    entries() {
      const transforms: Record<string, DiscoveredTransform> = {};
      for (const [k, v] of map.entries()) transforms[k] = { ...v };
      return {
        transforms,
        fuels: [...fuelSet],
        triedInputs: {
          campfire: [...triedCampfire],
          furnace: [...triedFurnace],
        },
        triedFuels: [...triedFuelSet],
      };
    },
  };
}
