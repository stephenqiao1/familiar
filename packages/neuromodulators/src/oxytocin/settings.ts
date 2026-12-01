/** Settings for parochial social bonding (oxytocin + synchronous hearth/endorphin warmth). */
export interface OxytocinSettings {
  /** Baseline oxytocin when no trusted companions are near, 0 to 1. */
  resting: number;
  /** Initial trust assigned to an unfamiliar individual, 0 to 1. */
  strangerTrust: number;
  /** Trust gained per minute of calm co-presence (accelerated at a lit hearth or synchronous work). */
  hearthRate: number;
  /** Trust boost when food or items are shared between partners. */
  shareBoost: number;
  /** Trust boost when one partner defends or helps another in danger. */
  helpBoost: number;
  /** Trust drop when an individual attacks or harms the agent. */
  betrayalDrop: number;
  /** Slow drift back toward `strangerTrust` per hour unseen, 0 to 1. */
  decayPerHour: number;
  /** Smoothing time constant for the tonic `oxytocin` signal, in seconds. */
  timeConstantSeconds: number;
}

export const DEFAULT_OXYTOCIN: OxytocinSettings = {
  resting: 0.2,
  strangerTrust: 0.25,
  hearthRate: 0.08,
  shareBoost: 0.2,
  helpBoost: 0.25,
  betrayalDrop: 0.4,
  decayPerHour: 0.05,
  timeConstantSeconds: 10,
};

const UNIT_KEYS = ["resting", "strangerTrust", "hearthRate", "shareBoost", "helpBoost", "betrayalDrop", "decayPerHour"] as const;

/** Returns a plain-words validation error, or null when valid. */
export function oxytocinProblem(s: OxytocinSettings): string | null {
  for (const key of UNIT_KEYS) {
    if (!(s[key] >= 0 && s[key] <= 1)) return `oxytocin.${key} must be 0 to 1, got ${s[key]}`;
  }
  if (!(s.timeConstantSeconds > 0 && Number.isFinite(s.timeConstantSeconds))) {
    return `oxytocin.timeConstantSeconds must be > 0, got ${s.timeConstantSeconds}`;
  }
  return null;
}
