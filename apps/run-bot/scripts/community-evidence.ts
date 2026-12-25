import type { ContactTurn } from "./contact-evidence.ts";

export type Counts = Record<string, number>;
export const units = (counts: Counts) => Object.values(counts).reduce((s, n) => s + n, 0);

// Pairwise absolute differences divided by twice population times total.
// A community with no stock has no measurable inequality.
export function gini(counts: number[]): number | null {
  const total = counts.reduce((s, n) => s + n, 0);
  if (!total) return null;
  const differences = counts.reduce((s, n) => s + counts.reduce((t, m) => t + Math.abs(m - n), 0), 0);
  return differences / (2 * counts.length * total);
}

interface Worker {
  name: string;
  start: Counts;
  end: Counts;
  dropped: Counts;
  picked: Counts;
  tossed: string[];
}

// Conservative lower bound. Exclude material acquired from the world, ambiguous
// sources, re-pickups and mere coincidence of adjacent inventory changes.
export function transfers(workers: Worker[], alternativeSources: Set<string>) {
  const results: { from: string; to: string; item: string; amount: number }[] = [];
  for (const item of new Set(workers.flatMap(w => Object.keys(w.dropped)))) {
    if (alternativeSources.has(item)) continue;
    const sources = workers.filter(w => w.dropped[item]);
    const giver = sources[0];
    if (sources.length !== 1 || !giver?.tossed.includes(item)) continue;
    const change = (w: Worker) => (w.end[item] ?? 0) - (w.start[item] ?? 0);
    const lost = -change(giver);
    if (lost <= 0 || lost !== giver.dropped[item]! - (giver.picked[item] ?? 0)) continue;
    const receipts = workers.filter(w => w.name !== giver.name && change(w) > 0 && change(w) === w.picked[item]);
    if (receipts.reduce((s, w) => s + change(w), 0) !== lost) continue;
    for (const r of receipts) results.push({ from: giver.name, to: r.name, item, amount: change(r) });
  }
  return results;
}

// Count an independent return only after a sustained trip beyond the core.
// First entry and idling at the forced meeting never count.
export function settlement(samples: { x: number; z: number }[]) {
  let away = 0, inside = 0, returns = 0;
  for (const p of samples) {
    const r = Math.hypot(p.x, p.z);
    if (r <= 4) {
      if (away >= 2) returns++;
      inside++;
      away = 0;
    } else if (r >= 7) away++;
    else if (away < 2) away = 0;
  }
  return { inside, returns, samples: samples.length };
}

// One outcome is too little evidence for a role. A persistent role must
// dominate on two separate working days, with no competing dominant role.
export function dominant(work: Counts) {
  const total = units(work);
  return total >= 2 ? Object.keys(work).find(k => work[k]! * 2 > total) : undefined;
}

export function persistentRole(days: Counts[]) {
  const roles = days.map(dominant).filter(Boolean);
  return roles.length >= 2 && new Set(roles).size === 1 ? roles[0] : undefined;
}

interface Meeting {
  turns: ContactTurn[];
  recall: Record<string, string>;
}

export function persistence(word: string | undefined, absence: Meeting, reunion: Meeting) {
  if (!word) return null;
  const use = (d: Meeting, name: string) => d.turns.find(t => t.speaker === name && t.word === word);
  const firstHearing = (d: Meeting, name: string) => Math.min(...d.turns.flatMap(t =>
    t.speaker !== name && t.word === word
      ? t.heard.filter(h => h.by === name && h.at >= t.at).map(h => h.at)
      : []));
  const newcomer = use(absence, "Finch"), returning = use(reunion, "Wren");
  const residents = ["Pip","Lark"].filter(n => use(absence, n)).length;
  const first = firstHearing(absence, "Finch");
  const exposed = Number.isFinite(first);
  const adoptionMs = newcomer && exposed ? newcomer.at - first : undefined;
  const adopted = adoptionMs !== undefined && adoptionMs > 0;
  const carried = adopted && absence.recall.Finch === word && !!use(reunion, "Finch");
  const unprompted = !!returning && returning.at < firstHearing(reunion, "Wren");
  const addressed = (who: string, to: string) => reunion.turns.some(t =>
    t.speaker === who && t.to === to && t.word === word && t.heard.some(h => h.by === to && h.at >= t.at));
  const exchange = addressed("Pip","Wren") && addressed("Wren","Pip");
  const retained = ["Pip","Wren","Finch"].filter(n => reunion.recall[n] === word).length;
  const survived = residents === 2 && carried && exchange && retained === 3;
  return { residents, exposed, adopted, adoptionMs, carried, returned: !!returning, unprompted, exchange, retained, survived };
}
