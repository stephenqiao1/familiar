export {
  createMemory,
  distance,
  FACT_SUPPORT,
  feelingNear,
  memoryNotes,
  notableMemories,
  STARTING_STRENGTH,
  STRONG,
  type ConsolidationPhase,
  type Fact,
  type KnownPlace,
  type Memory,
  type MemoryEvent,
  type MemoryKind,
  type MemoryOptions,
  type MemoryStore,
  type Outcome,
  type Place,
  type RecallQuery,
} from "./memory.js";
export { createMemoryRegion, type MemoryMoment, type MemoryRegionOptions, type MemoryTrigger } from "./memory-region.js";
export {
  createMap,
  linkKey,
  type CellNow,
  type MapCell,
  type MapLink,
  type MapOptions,
  type MapStore,
  type ReportedClaim,
  type SavedMap,
  type Spot,
  type VerifiedReportOutcome,
} from "./map.js";
export { bestPatchesForKinds, FEARED_CELL, nearestCell, routeThrough, type RememberedPatch } from "./map-route.js";
export { previewRoute, replayBackward, replayInOrder, type RoutePreview } from "./map-replay.js";
export { createTrail, type Trail } from "./trail.js";
export { createPlaceKeeper, UNFAMILIAR_SIGNAL, type PlaceKeeper, type PlaceOptions } from "./place.js";
export { highestScoring } from "./rank.js";
