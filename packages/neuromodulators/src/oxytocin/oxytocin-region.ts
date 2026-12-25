import type { Region, Workspace } from "@familiar/contracts";
import type { BondStore, SocialAct } from "./bonds.js";
import { OXYTOCIN_SIGNAL, socialReliefOf, SYNCHRONY_SIGNAL, TRUSTED_THRESHOLD } from "./effects.js";
import { DEFAULT_OXYTOCIN, type OxytocinSettings } from "./settings.js";

export interface OxytocinPeer {
  name: string;
  dist: number;
  /** True when working on the same target / skill or gathered at the same hearth. */
  synchrony?: boolean;
}

export interface OxytocinMoment {
  peers: OxytocinPeer[];
  atHearth: boolean;
  acts?: { peer: string; act: SocialAct }[];
}

export interface OxytocinRegionOptions {
  bonds: BondStore;
  moment(ws: Workspace): OxytocinMoment;
  /** True only when no peer or incoming social act is present. */
  alone?(ws: Workspace): boolean;
  settings?: OxytocinSettings;
  /** Default: "oxytocin". */
  name?: string;
  /** Default: 0 (runs inside every tick). */
  layer?: number;
}

const CLOSE_RADIUS = 12;

/**
 * Oxytocin & synchronous hearth bonding: updates dyadic `bonds` each tick from co-presence and
 * discrete social acts (sharing food, helping in danger, betrayal), then smooths and shares
 * `oxytocin` and `synchrony` (endorphin-like group warmth) onto the workspace.
 */
export function createOxytocinRegion(options: OxytocinRegionOptions): Region {
  const { bonds, settings = DEFAULT_OXYTOCIN, name = "oxytocin", layer = 0 } = options;
  let level = settings.resting;
  let lastAt: number | null = null;

  return {
    name,
    layer,
    everyMs: 0,
    inputs(ws) {
      if (level !== settings.resting || !options.alone?.(ws)) return null;
      // Keep the integration boundary even while resting. Time spent alone
      // must never count toward the next visitor's co-presence.
      lastAt = ws.state.timestamp;
      return [ws.recentEvents.at(-1)];
    },
    run(ws) {
      const now = ws.state.timestamp;
      const dt = lastAt !== null && now > lastAt ? Math.min(5, (now - lastAt) / 1000) : 0;
      lastAt = now;

      const { peers, atHearth, acts = [] } = options.moment(ws);
      for (const { peer, act } of acts) bonds.recordAct(peer, act, now);

      const closePeers = peers.filter((p) => p.dist <= CLOSE_RADIUS);
      for (const p of closePeers) {
        if (dt > 0) bonds.observeCoPresence(p.name, dt, { atHearth, synchrony: p.synchrony ?? false, now });
      }

      const withTrust = peers.map((p) => ({ ...p, trust: bonds.trustOf(p.name, now) }));
      const relief = socialReliefOf(withTrust, atHearth);
      const syncCount = closePeers.filter((p) => (p.synchrony ?? false) || atHearth).length;
      const synchrony = Math.min(1, syncCount * (atHearth ? 0.45 : 0.3));

      const target = Math.min(1, settings.resting + (1 - settings.resting) * (0.7 * relief + 0.3 * synchrony));
      const alpha = dt > 0 ? 1 - Math.exp(-dt / settings.timeConstantSeconds) : 1;
      level = level + (target - level) * alpha;
      const rounded = Math.round(level * 1000) / 1000;
      const roundedSync = Math.round(synchrony * 1000) / 1000;

      ws.setSignal(OXYTOCIN_SIGNAL, rounded);
      ws.setSignal(SYNCHRONY_SIGNAL, roundedSync);

      const trusted = withTrust.filter((p) => p.trust >= TRUSTED_THRESHOLD).map((p) => `${p.name}:${p.trust.toFixed(2)}`);
      return {
        proposals: [],
        trace: {
          oxytocin: rounded,
          synchrony: roundedSync,
          atHearth,
          trusted,
          acts: acts.length ? acts : undefined,
        },
      };
    },
  };
}
