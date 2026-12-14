// Cerebellar forward-model ballistic calibrator (`data/<bot>/ballistics.json`):
// starts from a general Newtonian gravity prior (`defaultBallisticAim`) and learns per-(weapon, distance-band)
// residual elevation bias (`pitchResidualRad`) and flight-time correction from observed projectile error
// (`verticalErrorBlocks`: negative when shots fall short/low, positive when shots fly high/over).

import { defaultBallisticAim, type BallisticAdvisor, type BallisticAim, type BallisticObservation } from "@familiar/minecraft";

export interface BallisticBandEntry {
  pitchResidualRad: number;
  flightScale: number;
  shots: number;
  hits: number;
}

export type SavedBallistics = Record<string, BallisticBandEntry>;

export interface BallisticCalibrator extends BallisticAdvisor {
  entries(): SavedBallistics;
  bandFor(weaponName: string, horizDist: number): BallisticBandEntry | null;
}

const BAND_WIDTH_BLOCKS = 4;
const MAX_RESIDUAL_RAD = 0.35;

function bandKey(weaponName: string, horizDist: number): string {
  const band = Math.max(4, Math.min(32, Math.round(horizDist / BAND_WIDTH_BLOCKS) * BAND_WIDTH_BLOCKS));
  return `${weaponName}:${band}`;
}

export function createBallisticCalibrator(saved?: SavedBallistics | null): BallisticCalibrator {
  const table = new Map<string, BallisticBandEntry>(
    Object.entries(saved ?? {}).map(([k, v]) => [k, { ...v }]),
  );

  return {
    aimFor(weaponName: string, horizDist: number, deltaY: number): BallisticAim {
      const base = defaultBallisticAim(weaponName, horizDist, deltaY);
      const entry = table.get(bandKey(weaponName, horizDist));
      if (!entry) return base;
      return {
        pitchOffsetRad: Math.min(0.75, Math.max(-0.25, base.pitchOffsetRad + entry.pitchResidualRad)),
        leadSeconds: Math.max(0.05, base.leadSeconds * entry.flightScale),
        chargeMs: base.chargeMs,
      };
    },

    recordShot(weaponName: string, obs: BallisticObservation): void {
      const key = bandKey(weaponName, obs.horizDist);
      const cur = table.get(key) ?? { pitchResidualRad: 0, flightScale: 1, shots: 0, hits: 0 };
      const nextShots = cur.shots + 1;
      const nextHits = cur.hits + (obs.hit ? 1 : 0);

      // Adaptive cerebellar step size decays gently with experience (`0.55` on shot 1 -> `0.15` steady state).
      const lr = Math.max(0.15, 0.65 / Math.sqrt(nextShots));
      let nextResidual = cur.pitchResidualRad;
      if (!obs.hit && Math.abs(obs.verticalErrorBlocks) > 0.05) {
        const angularError = Math.atan2(obs.verticalErrorBlocks, Math.max(2, obs.horizDist));
        // If `verticalErrorBlocks < 0` (landed low/short), subtract negative error -> raise pitch!
        nextResidual = Math.max(-MAX_RESIDUAL_RAD, Math.min(MAX_RESIDUAL_RAD, cur.pitchResidualRad - lr * angularError));
      }

      const base = defaultBallisticAim(weaponName, obs.horizDist, 0);
      const observedScale = obs.flightSeconds > 0.05 ? Math.max(0.5, Math.min(1.8, obs.flightSeconds / Math.max(0.05, base.leadSeconds))) : cur.flightScale;
      const nextFlightScale = Math.round(((1 - 0.25 * lr) * cur.flightScale + 0.25 * lr * observedScale) * 1000) / 1000;

      table.set(key, {
        pitchResidualRad: Math.round(nextResidual * 10_000) / 10_000,
        flightScale: nextFlightScale,
        shots: nextShots,
        hits: nextHits,
      });
    },

    bandFor(weaponName: string, horizDist: number) {
      const e = table.get(bandKey(weaponName, horizDist));
      return e ? { ...e } : null;
    },

    entries() {
      return Object.fromEntries([...table.entries()].map(([k, v]) => [k, { ...v }]));
    },
  };
}
