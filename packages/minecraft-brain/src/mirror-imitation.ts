// Mirror-System Observational Learning (`TPJ` -> `Motor` `chunks.ts` + `Scorebook` social priors).
// Maps physical skill actions observed on trusted peers (`ws.social.observedActions`) into the observer's
// own motor vocabulary, accumulating multi-step chains (`chains.json` -> `learned-skills.json`) and seeding
// untried `scorebook` priors—amplified during juvenile stage or active joint-attention demonstration.

import type { ObservedAction, Workspace } from "@familiar/contracts";

export interface MirrorLink {
  skill: string;
  target?: string;
}

export interface MirrorLearnerOptions {
  /** Allowed chainable skill names in this body's vocabulary. */
  chainableSkills: ReadonlySet<string>;
  /** True when `doneWhen` is a valid checkable condition in `playerConditions`. */
  isValidCondition(doneWhen: string): boolean;
  /** Records a completed `2..8` step chain toward `TIMES_TO_CHUNK` (`3`). */
  recordChain(doneWhen: string, links: readonly MirrorLink[]): unknown;
  /** Optional callback fired whenever observational learning may have promoted a chain to `ready()`. */
  onReadyCheck?(): void;
  /** Optional vicarious `scorebook` prior seeder for skills the observer has not yet tried itself. */
  seedSkillPrior?(skill: string, peerTrust: number, now: number, ws: Workspace): void;
  /** Developmental maturity of `self` in `[0, 1]` (`0` = newborn juvenile, `1` = elder). */
  maturity?: () => number;
}

const SEQUENCE_WINDOW_MS = 25_000;
const MAX_BUFFER_LINKS = 8;

/** Maps an observed `(skill, targetKind)` pair into a generalized motor-chunk `Link`. */
export function linkFromObservedAction(act: Pick<ObservedAction, "skill" | "targetKind">): MirrorLink {
  const { skill, targetKind } = act;
  if (!targetKind) return { skill };
  if (skill === "place_fixture" || skill === "deposit_items") {
    return { skill };
  }
  if (skill === "craft_item" || skill === "smelt") {
    return { skill, target: `item:${targetKind}` };
  }
  return { skill, target: `nearest:${targetKind}` };
}

export interface MirrorLearner {
  observe(ws: Workspace): { linksObserved: number; chainsRecorded: number };
}

export function createMirrorLearner(options: MirrorLearnerOptions): MirrorLearner {
  const seenEventKeys = new Set<string>();
  const actorBuffers = new Map<string, { links: MirrorLink[]; lastAt: number }>();

  return {
    observe(ws) {
      const social = ws.social;
      const observed = social?.observedActions;
      if (!social || !observed || observed.length === 0) {
        return { linksObserved: 0, chainsRecorded: 0 };
      }

      const now = ws.state.timestamp;
      const selfMat = options.maturity?.() ?? 0.5;
      const pedagogicalOrJuvenile = selfMat < 0.45 || social.sharedTarget !== null;
      let linksObserved = 0;
      let chainsRecorded = 0;

      for (const act of observed) {
        if (!options.chainableSkills.has(act.skill)) continue;
        const eventKey = `${act.actor}|${act.skill}|${act.targetKind ?? ""}|${act.at}`;
        if (seenEventKeys.has(eventKey)) continue;
        seenEventKeys.add(eventKey);
        if (seenEventKeys.size > 512) {
          const first = seenEventKeys.values().next().value;
          if (first !== undefined) seenEventKeys.delete(first);
        }

        const peer = social.peers.find((p) => p.name === act.actor);
        const trust = peer?.trust ?? 0.4;
        options.seedSkillPrior?.(act.skill, trust, now, ws);

        const link = linkFromObservedAction(act);
        const prev = actorBuffers.get(act.actor);
        const freshLinks =
          prev && act.at - prev.lastAt <= SEQUENCE_WINDOW_MS ? [...prev.links] : [];
        const last = freshLinks[freshLinks.length - 1];
        if (!last || last.skill !== link.skill || last.target !== link.target) {
          freshLinks.push(link);
          if (freshLinks.length > MAX_BUFFER_LINKS) freshLinks.shift();
        }
        actorBuffers.set(act.actor, { links: freshLinks, lastAt: act.at });
        linksObserved++;

        if (freshLinks.length >= 2 && act.doneWhen && options.isValidCondition(act.doneWhen)) {
          const maxLen = Math.min(4, freshLinks.length);
          let anyRecorded = false;
          for (let len = 2; len <= maxLen; len++) {
            const suffix = freshLinks.slice(freshLinks.length - len);
            // Exclude wraparound suffixes that already contain the culminating link earlier in the chain.
            if (suffix.slice(0, -1).some((l) => l.skill === link.skill && l.target === link.target)) continue;
            options.recordChain(act.doneWhen, suffix);
            chainsRecorded++;
            if (pedagogicalOrJuvenile) {
              options.recordChain(act.doneWhen, suffix);
              chainsRecorded++;
            }
            anyRecorded = true;
          }
          if (anyRecorded) options.onReadyCheck?.();
        }
      }

      return { linksObserved, chainsRecorded };
    },
  };
}
