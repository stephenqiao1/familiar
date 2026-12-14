export type VoxelTuple = [x: number, y: number, z: number, paletteIdx: number, signText?: string];

export interface VoxelSceneSnapshot {
  center: { x: number; y: number; z: number };
  radiusXZ: number;
  halfHeightY: number;
  palette: string[];
  voxels: VoxelTuple[];
  at: number;
}

export interface BlockDelta {
  x: number;
  y: number;
  z: number;
  block: string;
  signText?: string;
  at: number;
}

export interface LlmCostStats {
  costUsd: number;
  burnPerHourUsd: number;
  projectedDayUsd: number;
  plannerCalls: number;
  instinctCalls: number;
  inputTokens: number;
  cacheWriteTokens: number;
  cacheReadTokens: number;
  outputTokens: number;
  cacheHitPct: number;
  model: string | null;
  firstTickAt: number | null;
  lastCallAt: number | null;
}

export interface RememberedBotChest {
  id: string;
  x: number;
  y: number;
  z: number;
  seenAt: number;
  items: { item: string; count: number }[];
}

export interface BroadcastChest {
  id: string;
  label: string;
  kind: "chest" | "double_chest" | "trapped_chest" | "barrel" | "shulker_box";
  x: number;
  y: number;
  z: number;
  isBase: boolean;
  source: "live" | "memory";
  updatedAt: number;
  knownBy: string[];
  items: { item: string; count: number }[];
}

export interface BrainTelemetry {
  botName: string;
  updatedAt: number;
  goal: string | null;
  reason: string | null;
  steps: string[];
  stepsDone: number;
  wants: { item: string; count: number }[];
  notes: { key: string; text: string }[];
  feeling: string | null;
  activeSkill: string | null;
  winningRegion: string | null;
  urgency: number | null;
  health: number | null;
  food: number | null;
  inventory: { item: string; count: number }[];
  baseChest?: { x: number; y: number; z: number } | null;
  chests?: RememberedBotChest[];
  signals: {
    dopamine: number;
    patience: number;
    alarm: number;
    focus: number;
    arousal: number;
    trouble: number;
    control: number;
  };
  bonds: Record<string, { trust: number; familiarity: number; reciprocity: number; pendingRestitution: boolean }>;
  recipes: string[];
  transforms: { input: string; output: string; station: string }[];
  sites: { kind: string; x: number; y: number; z: number; totalYield: number }[];
  llmCost?: LlmCostStats;
}

export interface BroadcastActor {
  id: number;
  name: string;
  kind: string;
  category: "ai" | "human" | "animal" | "hostile" | "item" | "other";
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  vx: number;
  vy: number;
  vz: number;
  heldItem: string | null;
  armor: (string | null)[];
  lastSwingAt: number;
  speech?: { text: string; at: number };
  telemetry?: BrainTelemetry;
}

export interface FeedEvent {
  id: string;
  at: number;
  kind: "speech" | "eureka" | "skill" | "goal" | "norm" | "combat" | "system";
  actor: string;
  text: string;
  detail?: string;
}

export interface WorldEnvironment {
  connected: boolean;
  serverHost: string;
  serverPort: number;
  timeOfDay: number;
  day: number;
  isNight: boolean;
  moonPhase: number;
  isRaining: boolean;
  biome: string;
  cameraCenter: { x: number; y: number; z: number };
  featuredActor: string | null;
  directorReason: string;
  uptimeSec: number;
  llmCost?: LlmCostStats & { byBot: Record<string, number> };
}

export interface ManagedBotProcess {
  name: string;
  track: "staged-1" | "staged-2" | "staged-3" | "staged-4" | "staged-5" | "emergent";
  engine: "jev" | "echo";
  planner: "openai" | "claude" | "echo";
  pid: number;
  startedAt: number;
}
