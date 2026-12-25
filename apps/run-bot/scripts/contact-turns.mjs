import assert from "node:assert/strict";
import { createBroca } from "@familiar/region-language";
import { BANNED_AUTHORED_CULTURAL_SKILLS } from "../../../tracks/emergent/dist/index.js";
import { loadLexicon } from "../dist/memory-store.js";
import { existsSync } from "node:fs";

export const language = tick => tick.regions.find(r => r.region === "language")?.trace;

// Offline transfer probe. Load one personal file, no current speakers, no
// access to other saves. Expose a silent, previously unseen peer.
export async function recall(file, excluded) {
  assert.ok(existsSync(file));
  const lexicon = await loadLexicon(file);
  if (excluded) assert.ok(!lexicon.entries()[excluded]);
  const voice = createBroca();
  const input = { lexicon, strength: 1, contactWords: "social", peersInEarshot: 1,
    peers: [{ name: "Guest", dist: 2, trust: 0.25 }], comprehended: [] };
  voice.formulate({ ...input, now: 0 });
  const word = voice.formulate({ ...input, now: 10_000 }).utterance?.text.split(" ")[0];
  return word && lexicon.resolve(word)?.referent === "social:contact" ? word : "";
}

export function contactTurns(logs) {
  const turns = [];
  const names = [...logs.keys()];
  for (const [name, ticks] of logs) {
    for (const t of ticks) {
      for (const e of t.skillEvents ?? []) {
        assert.ok(!BANNED_AUTHORED_CULTURAL_SKILLS.has(e.skill));
        if (e.type !== "done" || e.skill !== "speak" || !e.changes?.spoke) continue;
        const text = e.changes.spoke;
        const proposal = ticks.findLast(p => p.state.timestamp <= e.timestamp &&
          e.timestamp - p.state.timestamp < 2500 && language(p)?.utterance?.speechAct === "greet" &&
          language(p).utterance.text === text);
        if (!proposal) continue;
        const to = language(proposal).utterance.targetPeer;
        const [word, address] = text.split(" ");
        assert.ok(names.includes(to) && to !== name && to.toLowerCase() === address);
        turns.push({ speaker: name, to, word, text, at: e.timestamp, heard: [] });
      }
    }
  }
  for (const turn of turns) {
    for (const [by, ticks] of logs) {
      if (by === turn.speaker) continue;
      const heard = ticks.find(t => t.state.timestamp >= turn.at && t.state.timestamp - turn.at < 3000 &&
        t.state.data.nearby.spoken?.some(u => u.speaker === turn.speaker && u.text === turn.text && u.at >= turn.at - 50) &&
        language(t)?.comprehended?.some(f => f.speaker === turn.speaker && f.words === turn.text &&
          f.act === "greet" && f.referent === "social:contact"));
      if (heard) turn.heard.push({ by, at: heard.state.timestamp });
    }
  }
  return turns.sort((a,b) => a.at - b.at);
}
