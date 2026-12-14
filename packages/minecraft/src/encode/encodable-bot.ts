import type { Vec3 } from "vec3";

/** The parts of a mineflayer Bot the encoder reads. A real Bot satisfies this; tests use a fake. */
export interface EncodableBot {
  health: number;
  food: number;
  heldItem: { name: string } | null;
  /** `metadata`: the bot's own flags as the server sent them (burning, air left); see body.ts. */
  entity: { id: number; position: Vec3; onGround?: boolean; yaw?: number; pitch?: number; metadata?: unknown[]; effects?: unknown; velocity?: { x: number; y: number; z: number } };
  /** What the bot is riding, if anything. */
  vehicle?: { name?: string | undefined } | null;
  /** The hidden reserve behind the food bar. */
  foodSaturation?: number;
  time: { isDay: boolean; timeOfDay?: number; moonPhase?: number; day?: number; age?: number };
  isRaining?: boolean;
  game: { dimension: string; minY?: number };
  isSleeping: boolean;
  inventory: { items(): EncodableItem[] };
  entities: Record<string, EncodableEntity>;
  registry: {
    blocksArray: { name: string; minStateId: number; maxStateId: number; boundingBox: string }[];
    foodsByName: Record<string, { foodPoints: number; saturation: number } | undefined>;
    /** Biomes by id. A block's own biome name is empty on newer versions, so names are looked up here. */
    biomes?: Record<number, { name: string } | undefined>;
    /** Status effects by id. */
    effects?: Record<number, { name: string } | undefined>;
  };
  blockAt(pos: Vec3): EncodableBlock | null;
  world: {
    getBlockStateId(pos: Vec3): number | undefined;
    /** The first block on a line that matches, or null. Fakes may leave it out (everything is then in sight). */
    raycast?(from: Vec3, direction: Vec3, range: number, matcher?: (block: { boundingBox: string; transparent?: boolean }) => boolean): unknown;
  };
}

export interface EncodableItem {
  name: string;
  count: number;
  slot: number;
  durabilityUsed: number;
  maxDurability: number;
}

export interface EncodableBlock {
  name: string;
  boundingBox: string;
  /** The block's solid parts in its present state, each [x0, y0, z0, x1, y1, z1] within the block (an open door is a thin slab at one side). */
  shapes?: number[][];
  light: number;
  skyLight: number;
  biome?: { id: number; name: string };
  getProperties?(): Record<string, string | number | boolean>;
  getSignText?(): [string, (string | undefined)?];
}

export interface EncodableEntity {
  id: number;
  name?: string | undefined;
  username?: string | undefined;
  type: string;
  position: Vec3;
  height?: number;
  yaw?: number;
  pitch?: number;
  heldItem?: { name: string } | null;
}
