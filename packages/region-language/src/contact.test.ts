import { describe, expect, it } from "vitest";
import { createBroca, type BrocaInput } from "./broca.js";
import { CONTACT } from "./contact.js";
import { createGroundedLexicon } from "./lexicon.js";
import { createWernicke, type HeardUtteranceInput } from "./wernicke.js";

const peer = { name: "Kai", trust: 0.25, dist: 2 };
const spoken: HeardUtteranceInput = { speaker: "Kai", text: "menalo jay", medium: "spoken",
  pointingAt: "tree", pointingAtKind: "oak_log", speakerTrust: 0.25, at: 20 };
function scene() {
  const lexicon = createGroundedLexicon();
  const ear = createWernicke();
  const hear = (turn: Partial<HeardUtteranceInput>, now = 500, contactPeers = ["Kai"]) =>
    ear.comprehend({ lexicon, now, selfName: "Jay", contactPeers, utterances: [{ ...spoken, ...turn }] });
  const voice = createBroca(() => 0);
  const say = (now: number, overrides: Partial<BrocaInput> = {}) => voice.formulate({
    now, lexicon, strength: 1, contactWords: "social", peers: [peer], peersInEarshot: 1,
    comprehended: [], ...overrides,
  });
  return { lexicon, hear, say };
}

describe("emergent contact words", () => {
  it("counts a repeated sensory window once and keeps incidental gaze separate", () => {
    const { lexicon, hear } = scene();
    expect(hear({})[0]).toMatchObject({ speechAct: "greet", referent: CONTACT, targetId: null });
    hear({}, 1000);
    hear({}, 4000);
    expect(lexicon.entries()).toEqual({ menalo: expect.objectContaining({ uses: 1, associations: { [CONTACT]: 1 } }) });
    expect(lexicon.wordFor(CONTACT, 1)).toBe("menalo");
    expect(lexicon.wordFor(CONTACT)).not.toBe("menalo");
    hear({ at: 510, text: "pupeno jay" }, 600);
    hear({ at: 650 }, 700);
    expect(lexicon.wordFor(CONTACT)).toBe("menalo");
  });

  it("rejects signs, absent or distrusted speakers, self, stale words and unrelated addresses", () => {
    for (const [turn, now, names] of [
      [{ medium: "inscribed" }, 100, ["Kai"]], [{ speaker: "Jay" }, 100, ["Jay"]],
      [{ speakerTrust: 0.1 }, 100, ["Kai"]], [{}, 100, []], [{}, 2600, ["Kai"]],
      [{ text: "menalo ash" }, 100, ["Kai"]], [{ text: "help jay" }, 100, ["Kai"]],
    ] as const) {
      const { lexicon, hear } = scene();
      hear(turn, now, [...names]);
      expect(lexicon.entries().menalo?.referent).not.toBe(CONTACT);
      expect(lexicon.wordFor(CONTACT, 1)).toBe("contact");
    }
  });

  it("can overhear an address to a nearby peer and reuse it without prompting", () => {
    const { hear, say } = scene();
    hear({ text: "menalo ash" }, 100, ["Kai", "Ash"]);
    expect(say(3000).proposal).toBeNull();
    expect(say(5000).proposal?.action).toEqual({ skill: "speak", target: "menalo kai" });
    expect(say(5400, { didSpeak: () => 5050 }).proposal).toBeNull();
    expect(say(30_000).proposal).toBeNull();
    expect(say(60_000).proposal).toBeNull();
    expect(say(121_000).proposal).toBeNull();
    expect(say(123_000).utterance?.text).toBe("menalo kai");
  });

  it("keeps an individual invention in the control and never introduces contact on the staged path", () => {
    for (const mode of ["personal", "social", undefined] as const) {
      const { hear, say } = scene();
      hear({});
      say(0, { contactWords: mode });
      expect(say(2000, { contactWords: mode }).utterance?.text)
        .toBe(mode === "personal" ? "bababa kai" : mode === "social" ? "menalo kai" : undefined);
    }
  });

  it("reconsiders an unsent invention when someone speaks during head contention", () => {
    const { hear, say } = scene();
    say(0);
    expect(say(1200).utterance?.text).toBe("bababa kai");
    const comprehended = hear({ at: 1250 }, 1300);
    expect(say(1300, { comprehended }).proposal).toBeNull();
    expect(say(1600, { comprehended }).utterance?.text).toBe("menalo kai");
  });

  it("lets urgent warnings supersede a pending greeting and cancels a departed listener", () => {
    for (const interruption of [{ fleeing: true }, { asleep: true }, { peers: [], peersInEarshot: 0 },
      { peers: [{ ...peer, trust: 0.1 }] }, { peers: [{ ...peer, dist: 25 }] }]) {
      const { say } = scene();
      say(0);
      expect(say(1200).utterance?.speechAct).toBe("greet");
      expect(say(1300, interruption).proposal).toBeNull();
    }
    const { say } = scene();
    say(0);
    say(1200);
    expect(say(1300, { threat: { id: "x", kind: "zombie" } }).utterance?.speechAct).toBe("warn");
  });
});
