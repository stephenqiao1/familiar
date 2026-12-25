export { surveyApproach } from "./exploration.js";
export { sleepFor } from "./abort.js";
export { homeOf, type Base } from "./base.js";
export { baseFileFor, DEFAULT_BASE_FILE, loadBase, loadPeerClaimedBeds, saveBase } from "./base-store.js";
export { bedHalvesOf, bedHeadOf, isBedBlockName, isBedOccupied, sameBed } from "./bed-utils.js";
export { keepMovements, learnedCheck, noteMovement, setLearnedExpectations, takeMovements, type LearnedCheck, type MovementFacts, type MovementNote } from "./movements.js";
export { createChestMemory, withTrust, type ChestMemory, type ChestRecord, type RememberedLookup } from "./chest-memory.js";
export { createLocomotion, createRouteQueries, type Answer, type Drive, type LearnedPace, type Locomotion, type LocomotionStatus, type Query, type RouteHint, type RouteQueries } from "./locomotion/index.js";
export { trackBodyEvents, type BodyEvents } from "./body-events.js";
export { foodValue, INNATE_BAD_FOODS, setKnownBadFoods } from "./foods.js";
export { createGut, MEALS_TO_LEARN, type Gut } from "./gut.js";
export { trackGut } from "./gut-events.js";
export { createSleepClock, type SleepClock } from "./sleep-clock.js";
export { createPain, INCIDENTS_TO_LEARN, namedCauses, type Hurt, type Pain } from "./pain.js";
export { INNATE_HURTS, isDangerousBlock, setKnownHurts } from "./safety.js";
export { findPlacementSpot } from "./placement.js";
export { setUpPosture, type Posture } from "./posture/install.js";
export { DEFAULT_POSTURE, postureProblem, type PostureSettings } from "./posture/settings.js";
export { postureCheck } from "./posture/check.js";
export { installPosture, postureOf, type Fall, type PostureNotes, type Refusal } from "./posture/runtime.js";
export { createSurfaces, INNATE_LOOSE, SIGHTINGS_TO_LEARN, setKnownSurfaces, type SurfaceCounts, type SurfaceKind } from "./posture/surfaces.js";
export { connect } from "./connect.js";
export { isPerson, RELATIONS, UNKNOWN_PERSON, type Relation } from "./encode/people.js";
export { encodeObservation, encodeState, NEARBY_CAP, SCHEMA_VERSION, type EncodeContext } from "./encode/encode-state.js";
export { isEnclosed, shelterCoverAt, shelterCoverOf } from "./encode/scan-enclosure.js";
export {
  accessibleInventoryOf,
  CHEST_FULL_REACH_BLOCKS,
  CHEST_HALF_REACH_SPAN,
  chestReachFactor,
  type StoredContainerView,
} from "./encode/encode-self.js";
export type { EncodableBot, EncodableEntity, EncodableItem } from "./encode/encodable-bot.js";
export { DEFAULT_LIMIT } from "./encode/scan-mobs.js";
export {
  CONTAINERS,
  HEARTHS,
  isBedBlock,
  isContainer,
  isHearth,
  isMineableStone,
  isOre,
  isRipeCrop,
  isTreeLog,
  isUsefulBlock,
  isWorkstation,
  scanUsefulBlocks,
  USEFUL_BLOCK_RADIUS,
} from "./encode/scan-useful-blocks.js";
export { bestCarriedToolTier, bestToolForBlock, canHarvestBlock, type ToolKind } from "./tools.js";
export { createFirstSeenTracker } from "./encode/first-seen.js";
export { isSignificantChange } from "./encode/is-significant-change.js";
export { posId, scanBlocks } from "./encode/scan-blocks.js";
export { positionOf } from "./encode/perceive.js";
export type { Danger, Defence, DefenceChoice, DefenceMode, DefenceStage, MinecraftStateData, Nearby, Sighted, ThreatView } from "./encode/state-data.js";
export { setupBase } from "./setup-base.js";
export {
  canonicalGridKey,
  createRecipeBook,
  ingredientsOfGrid,
  instantiateRecipeGrid,
  isInterchangeableIngredient,
  woodSpeciesOf,
  type DiscoveredRecipe,
  type RecipeBook,
  type SavedRecipeBook,
} from "./recipe-book.js";
export { generateTinkerHypotheses, materialRolesOf, type MaterialRole, type TinkerHypothesis } from "./tinker-templates.js";
export {
  createThermalBook,
  isCandidateThermalFuel,
  isCandidateThermalInput,
  type DiscoveredTransform,
  type SavedThermalBook,
  type ThermalBook,
  type ThermalStation,
} from "./thermal-book.js";
export {
  defaultBallisticAim,
  doCastFishingLine,
  doReleaseProjectile,
  type BallisticAim,
  type BallisticObservation,
} from "./primitives/shoot.js";
export { doWriteSign } from "./primitives/sign.js";
export {
  doPlaceBookOnLectern,
  doReadLectern,
  doWriteBook,
  extractBookContents,
  MAX_BOOK_PAGE_CHARS,
  MAX_BOOK_PAGES,
  MAX_BOOK_TITLE_CHARS,
  type BookContents,
  type LecternBookData,
} from "./primitives/book.js";
export {
  doAnvilCombine,
  doLoadThermalStation,
  doSmith,
  doStonecut,
  isAnvilBlock,
  isThermalStationBlock,
} from "./primitives/workstation.js";
export {
  doEquipChestOnMount,
  doLeadEntity,
  doLoadCargo,
  doOpenCargoEntity,
  doUnloadCargo,
  isCargoVehicleEntity,
  isPackAnimalEntity,
} from "./primitives/cargo.js";
export { doCraft } from "./primitives/craft.js";
export {
  doQuenchAtCauldron,
  doRingBell,
  doShelveBook,
  doUnshelveBook,
  isChiseledBookshelfBlock,
  isQuenchCauldronBlock,
  occupiedBookshelfSlots,
} from "./primitives/library.js";
export { doBreak } from "./primitives/break-block.js";
export { doDrop } from "./primitives/drop-item.js";
export { doEquip, doEquipSlot, type EquipSlot } from "./primitives/equip.js";
export { doLookAt } from "./primitives/look-at.js";
export { doOpen } from "./primitives/open.js";
export { doMoveItem } from "./primitives/move-item.js";
export { doClose } from "./primitives/windows.js";
export { doPlace, doPlaceNearby } from "./primitives/place-block.js";
export { doSpeak } from "./primitives/speak.js";
export { doStep } from "./primitives/step.js";
export { doUseItem } from "./primitives/use-item.js";
export { doUseOnBlock, doUseOnEntity } from "./primitives/use-on.js";
export { watched } from "./primitives/watch.js";
export {
  carriedCount,
  hasEmptySlot,
  isPerceivedBlockPos,
  isPerceivedEntity,
  parseItemNameTarget,
  scanMatchingBlocks,
  visibleDropsNear,
} from "./skills/survival-helpers.js";
export {
  boatReachedDryShore,
  canEmbarkBoat,
  isBoatEntity,
  isBoatItemName,
  ridingBoat,
} from "./locomotion/boat.js";
export {
  classifyGearAttributes,
  gearWeightsOf,
  scoreGear,
  type GearAttributes,
  type GearContextWeights,
} from "./skills/equip-gear.js";
export { bestRangedWeapon } from "./skills/attack.js";
export type {
  BallisticAdvisor,
  DelayedSiteEntry,
  DelayedSiteKind,
  DelayedSitePort,
  ExchangeCandidate,
  InscriptionCandidate,
  MinecraftCtx,
  RememberedHuntingGround,
} from "./skill-context.js";
export { acquisition } from "./skills/harvest.js";
export { isAlreadyAtGoToTarget } from "./skills/go-to.js";
export { primitives } from "./primitives/index.js";
export {
  aimNow,
  attack,
  CHAIN_RUN,
  collectDrops,
  consume,
  craftItem,
  depositItems,
  eat,
  emergentSubstrateSkills,
  equipGear,
  flee,
  forage,
  lookFor,
  gatherAtHearth,
  goTo,
  harvest,
  idle,
  menuSkills,
  minecraftSkills,
  placeFixture,
  reflexBodySkills,
  returnToBase,
  shareFood,
  sleep,
  smelt,
  speak,
  takeItems,
  tidyBody,
  tinker,
} from "./skills/index.js";
export { countByName } from "./encode/encode-self.js";
export { standingReserve, canSpend, setReserve, reserveNote, spendableStacks } from "./reserve.js";
export { resourceName, matchesItemFamily, compatibleItem, carriedFamilyCount } from "./resources.js";
export { parseTarget } from "./target.js";
export { isBlockFamilyQuery, matchesBlockFamily, normalizeBasePlaceTarget, resolveTarget, type ResolvedTarget } from "./resolve-target.js";
export { resolveAvailableBed, sleepProblem } from "./skills/sleep.js";
export {
  droppedItemNameOf,
  headingFor,
  isAnimalSpoorItem,
  trackSenses,
  type CreatureSoundCue,
  type HeardEvent,
  type PeerObservedAction,
  type PeerVicariousHarm,
  type SeenPursuitTrack,
  type Senses,
  type SpoorTrace,
} from "./senses.js";
export { bearingOf, FIELD, sightOf, type Bearing } from "./encode/bearing.js";
export { hasLineOfSight } from "./line-of-sight.js";
export { isHostile } from "./mobs.js";
export type { Block, Entity } from "./mc-types.js";
export { allGameNames, blockNamesAround, circumstances, gameNames, gameWays } from "./names.js";
