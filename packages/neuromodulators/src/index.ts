export { aimAt, MAX_CUE_URGENCY, type Cue, type Thing } from "./dopamine/cues.js";
export { createDopamineRegion, DEATH_OUTCOME, SITUATION, STEP_BOUNDS } from "./dopamine/dopamine-region.js";
export { skillValue } from "./dopamine/effort.js";
export { needChangeReward } from "./dopamine/need-change.js";
export { createNoveltyMemory, createNoveltyRule, type NoveltyMemory } from "./dopamine/novelty.js";
export { DEFAULT_PERSONALITY, personalityProblem, type DopaminePersonality } from "./dopamine/personality.js";
export { needLevels } from "./dopamine/rewards.js";
export type { Reward, RewardMoment, RewardRule } from "./dopamine/rewards.js";
export { effortOf, reliefOf, retryAfter, trustAfter, holdNow, wantNow, type NeedLevels } from "./dopamine/wanting.js";
export { MAX_WASTE, WASTED_EFFORT_RULE, wastedEffort } from "./dopamine/wasted.js";
export { chanceOfPayoff, createScorebook, featuresOf, kindFeature, labelFeature, skillFeature, thingFeature, type Aim, type SavedScore, type Scorebook } from "./dopamine/scorebook.js";
export { BAD_SURPRISE_SIGNAL, DOPAMINE_SIGNAL, NOVELTY_SIGNAL, REWARD_SIGNAL, SURPRISE_SIGNAL, WANT_SIGNAL } from "./dopamine/tonic.js";
export { brakeFactor, giveUpFactor, planningHorizon, type PlanningHorizon } from "./serotonin/effects.js";
export { PATIENCE_SIGNAL } from "./serotonin/patience.js";
export { createPatienceRegion } from "./serotonin/patience-region.js";
export { createPersistence, LEAVE_SHORTENS, type Persistence } from "./serotonin/persistence.js";
export { DEFAULT_PATIENCE, patienceProblem, type PatienceSettings } from "./serotonin/settings.js";
export { createAlarm } from "./noradrenaline/alarm.js";
export { createNoradrenalineRegion, NORADRENALINE } from "./noradrenaline/noradrenaline-region.js";
export { createSearch, gettingNowhere, type SearchInput } from "./noradrenaline/search.js";
export { DEFAULT_NORADRENALINE, noradrenalineProblem, type NoradrenalineSettings } from "./noradrenaline/settings.js";
export * from "./noradrenaline/signals.js";
export { createAttention, NEUTRAL_BUDGET, type Attention, type AttentionBudget } from "./acetylcholine/attention.js";
export { createCuePulse } from "./acetylcholine/cue-pulse.js";
export { createFocus, CUE_SIGNAL, FOCUS_SIGNAL, LOW_FOCUS, trustOf } from "./acetylcholine/focus.js";
export { createFocusRegion, justNoticed, predictionsFailing, type FocusInput } from "./acetylcholine/focus-region.js";
export { DEFAULT_FOCUS, focusProblem, type FocusSettings } from "./acetylcholine/settings.js";
export {
  createBondStore,
  type BondStore,
  type CommitmentRecord,
  type ReputationEvent,
  type SavedBond,
  type SocialAct,
  type VerdictKind,
} from "./oxytocin/bonds.js";
export { DISTRUST_THRESHOLD, OXYTOCIN_SIGNAL, peerVigilanceFactor, socialReliefOf, SYNCHRONY_SIGNAL, TRUSTED_THRESHOLD } from "./oxytocin/effects.js";
export { createOxytocinRegion, type OxytocinMoment, type OxytocinPeer, type OxytocinRegionOptions } from "./oxytocin/oxytocin-region.js";
export { DEFAULT_OXYTOCIN, oxytocinProblem, type OxytocinSettings } from "./oxytocin/settings.js";
