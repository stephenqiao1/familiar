export const OXYTOCIN_SIGNAL = "oxytocin";
export const SYNCHRONY_SIGNAL = "synchrony";

/** Trust threshold above which an individual counts as a bonded in-group campmate. */
export const TRUSTED_THRESHOLD = 0.4;
/** Trust below which an individual counts as a distrusted out-group / rival. */
export const DISTRUST_THRESHOLD = 0.2;

/**
 * Parochial vigilance multiplier (De Dreu et al. 2010):
 * - Trusted campmates (`trust >= 0.4`) have threat/vigilance damped down as oxytocin rises (down to 0.35x).
 * - Distrusted strangers/rivals (`trust < 0.2`) sharpen vigilance slightly (up to 1.25x) when bonded allies are present.
 */
export function peerVigilanceFactor(trust: number, oxytocin: number): number {
  const ox = Math.min(1, Math.max(0, oxytocin));
  if (trust >= TRUSTED_THRESHOLD) {
    const warmth = (trust - TRUSTED_THRESHOLD) / (1 - TRUSTED_THRESHOLD);
    return Math.max(0.35, 1 - 0.65 * warmth * (0.4 + 0.6 * ox));
  }
  if (trust < DISTRUST_THRESHOLD) {
    const suspicion = (DISTRUST_THRESHOLD - trust) / DISTRUST_THRESHOLD;
    return 1 + 0.25 * suspicion * ox;
  }
  return 1;
}

/**
 * How strongly current company relieves the `affiliation` need (0 = isolated, 1 = warmly accompanied):
 * nearby trusted peers relieve isolation, and gathering around a lit hearth amplifies relief across the group.
 */
export function socialReliefOf(peers: readonly { trust: number; dist: number }[], atHearth: boolean): number {
  if (peers.length === 0) return 0;
  let sum = 0;
  for (const p of peers) {
    if (p.trust <= 0.1) continue;
    const closeness = Math.max(0, 1 - p.dist / 16);
    sum += closeness * (0.35 + 0.65 * p.trust);
  }
  const raw = sum * (atHearth ? 1.45 : 1);
  return Math.min(1, Math.max(0, raw));
}
