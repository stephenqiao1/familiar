// Matched synthetic histories. Learn through the same updates used by the bot.
// Only the outcome of each encounter varies. Never read a player's history.
import { createAssociations, DEFAULT_AMYGDALA, harmOf, learnHarmless, learnOutcome } from "@familiar/region-amygdala";
import { createBondStore } from "@familiar/neuromodulators";

export const cue = "kind:wolf";
export const delayMs = 30 * 60_000;

export function experience(self: string, peer: string, harm: boolean, kept: boolean, last: number) {
  const associations = createAssociations();
  const bonds = createBondStore();
  const trajectory = [];
  associations.set(cue, { harm: 0, sure: 0, good: 0, at: last - 120_000 });
  for (let i = 0; i < 3; i++) {
    const now = last - (2 - i) * 60_000;
    const moment = { now, settings: DEFAULT_AMYGDALA, area: null };
    const wolf = { key: cue, salience: 1 };
    if (harm) learnOutcome(associations, [wolf],
      { sign: "harm", size: 0.65, what: "wolf bite", points: [cue] }, moment);
    else learnHarmless(associations, { ...wolf, ms: 20_000 }, [], moment);

    const promise = bonds.recordPromise({ promisor: peer, promisee: self, topic: "bread",
      createdAt: now - 20_000, dueAt: now - 1000 });
    if (kept) bonds.fulfillPromise(peer, "bread", now - 2000, self, promise.id);
    bonds.expirePromises(now);
    trajectory.push({ fear: harmOf(associations.get(cue), null, now), trust: bonds.trustOf(peer, now) });
  }
  return { associations, bonds, trajectory };
}
