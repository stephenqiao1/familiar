/** What a schemaVersion 19 Minecraft State carries in `data`. Distances are whole blocks. */
export interface MinecraftStateData {
  /** `nightProgress`: at night, how far through it is, 0 (dusk) to 1 (dawn); left out by day and by a state made without a clock. `dayTick`: the game's tick of the day, 0 to 23999 (left out without a clock). `blockLight`: the light here that is not from the sky (lamps, torches), 0 to 15. */
  time: {
    isNight: boolean;
    lightLevel: number;
    nightProgress?: number;
    dayTick?: number;
    blockLight?: number;
    isRaining?: boolean;
    /** Vanilla 8-day lunar phase (`0` = full moon, `4` = new moon). */
    moonPhase?: number;
    /** World day count since world creation, when known. */
    dayCount?: number;
  };
  self: {
    /** Whole-block position. */
    position: { x: number; y: number; z: number };
    dimension: string;
    health: number;
    food: number;
    heldItem: string | null;
    /** Best weapon carried (sword > axe > pickaxe), or null for bare hands. */
    bestWeapon: string | null;
    inventoryFullPct: number;
    /** Food carried that is not known to be bad. */
    foodItems: number;
    /** Food carried that the bot knows to be bad for it. */
    badFoodItems: number;
    /** The hidden reserve behind the food bar, 0 to 20: the food bar only falls once this is used up. */
    saturation: number;
    /** The status effects on the body, by the game's names in lower case ("poison", "hunger", "regeneration"). */
    effects: string[];
    /** How frozen, 0 to 1 (it climbs while standing in powder snow). */
    freezing: number;
    /** Game minutes since the bot last slept. */
    sinceSleepMinutes: number;
    /** Health has gone up in the last few seconds. */
    healing: boolean;
    /** Item name → total count carried. */
    inventory: Record<string, number>;
    reserve?: Readonly<import("@familiar/contracts").ItemWant>;
    /** Validated stock targets for this observation, including orders and material commitments. */
    demand?: readonly import("@familiar/contracts").ItemWant[];
    /**
     * Universal accessible wealth (`Pocket(X) + Σ Trust(C) * Reach(C) * Chest_C(X)` across remembered containers),
     * present whenever at least one trusted container holds items.
     */
    accessible?: Record<string, number>;
    /** Universal accessible count of non-bad edible items (`Pocket + Σ Trust(C) * Reach(C) * Chest_C`), when `accessible` is present. */
    accessibleFoodItems?: number;
    distanceToBase: number;
    /** The biome the bot stands in, or null if unknown. */
    biome: string | null;
    /** Sky light where the bot stands (0 = no view of the sky, e.g. underground). */
    skyLight: number;
    /** Sheltered: a roof overhead and a wall on at least three sides, each within 6 blocks. */
    enclosed: boolean;
    /** Continuous physical shelter cover `[0..1]` (`0.4` overhead roof + `0.2` per cardinal wall up to `3` walls; omitted when `0`). */
    shelterCover?: number;
    /** In bed, asleep. */
    asleep: boolean;
    /** Times the bot has died since it joined. */
    deaths: number;
    /** Breath left, 0 to 20 (20 = full). */
    air: number;
    /** Burning (it keeps burning for a while after leaving the fire). */
    onFire: boolean;
    /** Feet or head in lava. */
    inLava: boolean;
    /** Feet or head in water. */
    inWater: boolean;
    /** Off the ground with a drop of 3 or more blocks below. */
    falling: boolean;
    /**
     * What holds the bot up: the block (`on`), how it behaves (`kind`: solid; loose, a block that
     * falls when unsupported; slippery; slow; liquid; climbing; riding; none, in the air), how many
     * of the four sides open onto a drop of 3 or more (`edges`). (The open space above the head
     * used to be here as `headroom`; nothing read it, and it was taken out.)
     */
    support: { on: string; kind: "solid" | "loose" | "slippery" | "slow" | "liquid" | "climbing" | "riding" | "none"; edges: number };
    /** How the body is moving, in blocks per second, and whether it is on the ground. */
    velocity: { x: number; y: number; z: number; onGround: boolean };
    /**
     * Only while in the air: how far down the fall ends, onto what (a block name or "void"),
     * whether it would cost health, and a better place to land within 2 blocks sideways if there
     * is one (`steer`, a target).
     */
    landing: { blocks: number; onto: string; hurts: boolean; steer: string | null } | null;
    /** True for one tick when the bot's position jumped more than 8 blocks without it travelling there (teleport, respawn, portal). */
    displaced: boolean;
    /** How steady the body is, 0 to 1: 1 on flat solid ground with room around, 0 in the air over a landing that would hurt. */
    balance: number;
    /** What the head is pointed at: the nearest seen thing close to straight ahead (or null), and the compass heading in degrees (0 north, growing to the left). */
    /** `pitch`: how far up (positive) or down the head points, in degrees (left out by a state made without it). */
    gaze: { id: string | null; yaw: number; pitch?: number };
    /** What the locomotion controller is doing: travelling or not, the pattern and gait, and whether it is stuck. */
    locomotion: { moving: boolean; pattern: "walk" | "swim" | "dash" | "boat" | null; gait: "walk" | "jog" | "sprint"; stuck: boolean };
    /**
     * The last time the bot was hurt (within the last minute): by whom if there was an attacker,
     * the game's own name for the kind of damage ("cactus", "hot_floor", "fall", "mob_attack"), and
     * the whole-block position where it happened.
     */
    lastHurt: { msAgo: number; by: string | null; kind: string | null; at: { x: number; y: number; z: number } } | null;
    /** The blocks the body is touching: at the feet, at the head, under the feet and on the four sides. */
    touching: { feet: string; head: string; below: string; sides: string[] };
    /** The head is inside a solid block: being buried. */
    inBlock: boolean;
    /**
     * Moved without meaning to (more than about half a block in the last moment, with no journey
     * under way and no movement key held): how far, which way, and the first danger within 2
     * blocks that way (a "drop", or a block known to hurt). Null if not pushed.
     */
    pushed: { blocks: number; toward: { x: number; z: number }; danger: Danger | null } | null;
    /** Which way the body is moving across the ground, and the first danger within 2 blocks that way. Null if still. */
    motion: { toward: { x: number; z: number }; danger: Danger | null } | null;
  };
  nearby: {
    /** Lava, fire and drops of 3 or more within 8 blocks, and other blocks the bot knows hurt within 3. */
    hazards: Nearby[];
    /** `reachable`: in line of sight and within 3 blocks of the bot's height (a cheap stand-in for "can get to me"). */
    mobs: (Nearby & Partial<Sighted> & { hostile: boolean; reachable: boolean })[];
    /** Chests, lit campfires, ripe crops and bells within 16 blocks. */
    blocks: (Nearby & Partial<Sighted>)[];
    /** Other players within 24 blocks (`type` is who they are to the bot: "campmate", "stranger", "rival", or "player" when nobody has said; see people.ts), with optional name, held item, armor count, observable trauma (`0..1`), and gaze target. */
    players: (Nearby &
      Partial<Sighted> & {
        name?: string;
        heldItem?: string | null;
        armorPieces?: number;
        trauma?: number;
        lookingAt?: string | null;
      })[];
    /** Recent spoken utterances heard from nearby players, when any occurred in the last few seconds. */
    spoken?: { speaker: string; text: string; pointingAt: string | null; at: number }[];
    /** Visually perceived carved wooden signs (`*_sign`) with non-empty text within 14 blocks. */
    signs?: { id: string; text: string; position: { x: number; y: number; z: number }; dist: number }[];
    /**
     * Things that just changed in view: one that appeared, started moving, a block that changed
     * (placed, broken, a door) or something looming (closing faster than about 4 blocks a second,
     * or a projectile heading this way).
     */
    sudden: { id: string; what: "appeared" | "started_moving" | "changed" | "looming"; bearing: Bearing; dist: number; elevation?: number }[];
    /**
     * Sounds heard in the last 2 seconds: "explosion", "thunder", "hurt", "door", "shot", "sound"
     * (anything else), or "presence" (an unseen hostile close by, a stand-in for footsteps).
     * `loudness` is how loud it is here, 0 to 1; `msAgo` how long ago it was heard.
     */
    heard: { type: string; bearing: Bearing; dist: number; position: { x: number; y: number; z: number }; loudness: number; msAgo?: number }[];
  };
  /**
   * The defence circuit's reading of this moment: each thing that might be a threat, sized up
   * (has it noticed, can it reach, is there a way out, how dangerous the kind has been), and the
   * defence chosen. Left out of a state made without the threat sense (it is then worked out
   * from the mobs by the cheap rules).
   */
  defence?: Defence;
  /** How this place feels from memory (the strongest good or bad memory close by), or null. */
  memory: { nearby: "good" | "bad"; kind: string } | null;
  current: { skill: string; target: string | null; secondsRunning: number } | null;
  /**
   * Only in a view the thalamus made for a deciding layer, never in the full state: what the
   * view left out. `heldBack` counts, by channel, the things that were not passed on; `new` names
   * things passed this once because they just appeared in a channel that was turned down.
   */
  told?: { heldBack?: Record<string, number>; new?: string[] };
}

/** How close a threat's danger is in time. */
export type DefenceStage = "possible" | "seen" | "coming" | "on_it";
/** The kind of defence chosen for this moment. */
export type DefenceMode = "none" | "wary" | "avoid" | "freeze" | "flee" | "fight";

/** One sized-up threat as carried in `MinecraftStateData`. */
export interface ThreatView {
  id: string;
  kind: string;
  dist: number;
  stage: DefenceStage;
  noticed: boolean;
  canReach: boolean;
  escapable: boolean;
  danger: number;
  beatable: boolean;
  flightDistance: number;
  settling?: boolean;
  seen: boolean;
  shoots: boolean;
  harm?: number;
  pursuit?: number;
  noticedBy: "approach" | "facing" | "hurt" | "struck" | "lately" | null;
}

/** The defence chosen for this moment, as carried in `MinecraftStateData`. */
export interface DefenceChoice {
  mode: DefenceMode;
  base: number;
  why: string;
  target: string | null;
  threat: number;
  flightDistance: number | null;
  cornered: boolean;
  coming: number;
}

/** What the threat sense adds to the state. */
export interface Defence {
  threats: ThreatView[];
  /** Why danger is possible with nothing seen (dark, a bad memory, something heard), or null. */
  possible: string | null;
  choice: DefenceChoice;
  /** What sizing up cost this tick, and the worst tick so far, in ms. */
  costMs?: number;
  worstMs?: number;
  /** What was learned about a kind since the last state. */
  learned?: string[];
}

/** Something dangerous along a direction: a "drop", or the name of a block known to hurt, and how many blocks away (1 or 2). */
export interface Danger {
  what: string;
  blocks: number;
}

/** Which way something lies from where the head faces: a side, and the angle in degrees (positive to the left, 0 straight ahead). */
export interface Bearing {
  side: "ahead" | "left" | "right" | "behind";
  angle: number;
}

/**
 * What the eyes add to a nearby thing. The encoder always fills these in; a state made without
 * eyes (an old log, a test) may leave them out, and such a thing counts as seen, straight ahead
 * and still (`sightedOf` in brain/read-state.ts).
 */
export interface Sighted {
  bearing: Bearing;
  /** Within the field of view (110 degrees either side) with a clear line of sight. */
  seen: boolean;
  /** How fast it is coming nearer by its own movement, in blocks per second (negative: moving away). */
  closing: number;
  /** How fast it is moving at all, in blocks per second. */
  speed?: number;
  /** Degrees above (positive) or below eye level, from the bot's eyes to the thing's middle. */
  elevation?: number;
  /** How tall it is, in blocks (a block is 1). */
  height?: number;
  /** The light where it stands, 0 to 15 (the brighter of block light and sky light, the sky dimmed at night). */
  light?: number;
  /** Set when the thing is out of view but was seen lately: how long ago, and where (only with the field of view switched on). */
  lastSeen?: { msAgo: number; at: { x: number; y: number; z: number } };
}

/** `id` is a target string (pos:x,y,z or entity:<id>) that can be handed straight to a skill. */
export interface Nearby {
  id: string;
  type: string;
  dist: number;
}
