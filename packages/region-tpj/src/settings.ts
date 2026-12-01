export interface TpjReaders {
  thalamus: number;
  prefrontal: number;
  instinct: number;
}

export interface TpjSettings {
  /** 0 turns the TPJ region off (sets `ws.social` to null). */
  enabled: number;
  /** Strength of joint-attention tracking and gaze-following (`look_at`) proposals, 0 to 1. */
  jointAttention: number;
  /** Strength of forming and keeping dyadic `jointGoal` commitments with trusted peers, 0 to 1. */
  jointGoals: number;
  /** How long a heard utterance stays active in `ws.social.heard` (ms). */
  utteranceWindowMs: number;
  /** How long a dyadic `jointGoal` holds without renewal (ms). */
  jointGoalLeaseMs: number;
  readers: TpjReaders;
}

export const DEFAULT_TPJ: TpjSettings = {
  enabled: 1,
  jointAttention: 1,
  jointGoals: 1,
  utteranceWindowMs: 12_000,
  jointGoalLeaseMs: 45_000,
  readers: { thalamus: 1, prefrontal: 1, instinct: 1 },
};

export const SHADOW_TPJ: TpjSettings = {
  ...DEFAULT_TPJ,
  jointAttention: 0,
  readers: { thalamus: 0, prefrontal: 0, instinct: 0 },
};

/** Validates TPJ settings, returning a plain-words problem or null. */
export function tpjProblem(s: TpjSettings): string | null {
  for (const key of ["enabled", "jointAttention", "jointGoals"] as const) {
    if (!(s[key] >= 0 && s[key] <= 1)) return `tpj.${key} must be 0 to 1, got ${s[key]}`;
  }
  for (const key of ["thalamus", "prefrontal", "instinct"] as const) {
    if (!(s.readers[key] >= 0 && s.readers[key] <= 1)) return `tpj.readers.${key} must be 0 to 1, got ${s.readers[key]}`;
  }
  if (!(s.utteranceWindowMs >= 1000)) return `tpj.utteranceWindowMs must be >= 1000, got ${s.utteranceWindowMs}`;
  if (!(s.jointGoalLeaseMs >= 1000)) return `tpj.jointGoalLeaseMs must be >= 1000, got ${s.jointGoalLeaseMs}`;
  return null;
}
