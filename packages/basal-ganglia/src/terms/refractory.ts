import type { Candidate, SkillEvent, Workspace } from "@familiar/contracts";
import { skillOf, type Term } from "../term.js";

export interface RefractoryOptions {
  /** Base inhibition window after the first zero-progress failure (doubles each consecutive failure). Default: 2 000 ms. */
  baseCooldownMs?: number;
  /** Maximum inhibition window cap. Default: 30 000 ms. */
  maxCooldownMs?: number;
  /** Runs failing within this window at an unchanged state fingerprint count as zero-progress failures. Default: 4 000 ms. */
  maxFastFailureMs?: number;
  /** Consecutive identical-state failures required before gating layer-0 reflexes (anti-tetanus). Default: 2. */
  reflexThreshold?: number;
}

interface FailureRecord {
  fingerprint: string;
  consecutive: number;
  until: number;
}

interface ActiveStart {
  startedAt: number;
  fingerprint: string;
}

export interface RefractoryTracker {
  /** Records a skill lifecycle event (`started`, `done`, `failed`) at the current physical state fingerprint. */
  recordEvent(event: SkillEvent, stateFingerprint: string, now?: number): void;
  /** Whether `(skill, target)` is currently in refractory inhibition for `candidate` at `stateFingerprint`. */
  isInhibited(
    skill: string,
    target: string | undefined,
    candidate: Pick<Candidate, "layer" | "region">,
    stateFingerprint: string,
    now: number,
  ): boolean;
  /** Clears all tracked refractory state. */
  clear(): void;
}

const keyOf = (skill: string, target: string | undefined) => `${skill}\u0000${target ?? ""}`;

/**
 * Tracks fast, zero-progress skill failures keyed by `(skill, target)` and a coarse physical state
 * fingerprint (e.g. floored position + inventory signature). Inhibits immediate re-selection with
 * exponential backoff, and automatically lifts inhibition the instant the state fingerprint changes.
 */
export function createRefractoryTracker(options: RefractoryOptions = {}): RefractoryTracker {
  const {
    baseCooldownMs = 2_000,
    maxCooldownMs = 30_000,
    maxFastFailureMs = 4_000,
    reflexThreshold = 2,
  } = options;

  const starts = new Map<string, ActiveStart>();
  const failures = new Map<string, FailureRecord>();

  return {
    recordEvent(event, stateFingerprint, now = event.timestamp) {
      const key = keyOf(event.skill, event.target);
      if (event.type === "started") {
        starts.set(key, { startedAt: now, fingerprint: stateFingerprint });
        return;
      }
      if (event.type === "done") {
        starts.delete(key);
        failures.delete(key);
        return;
      }
      if (event.type === "failed") {
        const started = starts.get(key);
        starts.delete(key);
        const neverStarted = event.reason === "cannot run" || event.reason === "unknown skill";
        const zeroProgress =
          neverStarted ||
          (started !== undefined &&
            started.fingerprint === stateFingerprint &&
            (now - started.startedAt <= maxFastFailureMs || /no path to the goal|nothing actionable|no untried|cannot/i.test(event.reason ?? "")));
        if (!zeroProgress) {
          if (started && started.fingerprint !== stateFingerprint) {
            failures.delete(key);
          }
          return;
        }
        const prev = failures.get(key);
        const consecutive = prev && prev.fingerprint === stateFingerprint ? prev.consecutive + 1 : 1;
        const cooldown = Math.min(maxCooldownMs, baseCooldownMs * 2 ** Math.min(consecutive - 1, 4));
        failures.set(key, {
          fingerprint: stateFingerprint,
          consecutive,
          until: now + cooldown,
        });
      }
    },

    isInhibited(skill, target, candidate, stateFingerprint, now) {
      const key = keyOf(skill, target);
      const rec = failures.get(key);
      if (!rec) return false;
      // Immediate biological release when physical state (position / inventory) changes
      if (rec.fingerprint !== stateFingerprint) {
        failures.delete(key);
        return false;
      }
      if (now >= rec.until) {
        return false;
      }
      const isDecider = candidate.layer >= 1 || candidate.region === "striatum";
      const needed = isDecider ? 1 : reflexThreshold;
      return rec.consecutive >= needed;
    },

    clear() {
      starts.clear();
      failures.clear();
    },
  };
}

/**
 * Gate, all layers: inhibits re-selecting `(skill, target)` during its refractory backoff window
 * after fast zero-progress failures at the exact same physical state fingerprint.
 */
export function refractory(options: {
  tracker: RefractoryTracker;
  fingerprintOf(ws: Workspace): string;
  now?(): number;
}): Term {
  const { tracker, fingerprintOf, now = () => Date.now() } = options;
  return {
    name: "refractory",
    kind: "gate",
    amount: (candidate, ws) => {
      const skill = skillOf(candidate);
      if (skill === null) return 1;
      const target = "target" in candidate.action ? candidate.action.target : undefined;
      if (ws.current && ws.current.skill === skill && ws.current.target === target) return 1;
      return tracker.isInhibited(skill, target, candidate, fingerprintOf(ws), now()) ? 0 : 1;
    },
  };
}
