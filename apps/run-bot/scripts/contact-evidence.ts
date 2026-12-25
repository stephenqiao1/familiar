// Only completed vocal actions belong here. A listener's own trace must
// independently show that the same live turn was heard and understood.
export interface ContactTurn {
  speaker: string;
  to: string;
  word: string;
  at: number;
  heard: { by: string; at: number }[];
}

export function contactEvidence(names: string[], turns: ContactTurn[], recall: Record<string, string>) {
  const ordered = [...turns].sort((a, b) => a.at - b.at);
  const said = (name: string) => ordered.filter(t => t.speaker === name);
  const finals = names.map(n => said(n).at(-1)?.word);
  const word = finals[0] && finals.every(w => w === finals[0]) ? finals[0] : undefined;
  const shared = ordered.filter(t => t.word === word);
  const first = shared[0];
  const adopted = names.filter(n => {
    const use = shared.find(t => t.speaker === n);
    return use && first?.speaker !== n && shared.some(t => t.speaker !== n && t.at < use.at &&
      t.heard.some(h => h.by === n && h.at >= t.at && h.at < use.at));
  });
  const reused = names.filter(n => shared.some(t => t.speaker === n && shared.some(later =>
    later.speaker === n && later.to !== t.to && later.at - t.at >= 12_000)));
  const retained = names.filter(n => word && recall[n] === word);
  const speakers = names.filter(n => said(n).length);
  const listeners = names.filter(n => ordered.some(t => t.speaker !== n && t.heard.some(h => h.by === n)));
  const converged = !!word && adopted.length === names.length - 1 && reused.length > 0 && retained.length === names.length;
  return { word, speakers: speakers.length, listeners: listeners.length, variants: new Set(finals.filter(Boolean)).size,
    adopted: adopted.length, reused: reused.length, retained: retained.length, converged };
}
