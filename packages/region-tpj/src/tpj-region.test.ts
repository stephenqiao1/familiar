import { describe, expect, it } from "vitest";
import { createWorkspace } from "@familiar/core";
import { createRootLexicon, sanitizeRootUtterance } from "./lexicon.js";
import { DEFAULT_TPJ, tpjProblem } from "./settings.js";
import { createTpjRegion, JOINT_ATTENTION_SIGNAL } from "./tpj-region.js";

describe("@familiar/region-tpj", () => {
  it("sanitizes prose down to simple single-word English roots", () => {
    expect(sanitizeRootUtterance("Please come to the fire and share some meat!!")).toEqual(["come", "fire", "share"]);
    expect(sanitizeRootUtterance(["Danger!", "the", "zombie", "north"])).toEqual(["danger", "north", "zombie"]);
  });

  it("proposes gaze-following look_at when a trusted peer looks/points at an unseen target", () => {
    const store = createWorkspace();
    store.update({ schemaVersion: 1, tick: 1, timestamp: 5_000, data: {} }, null);

    const region = createTpjRegion({
      read: () => ({
        myFocus: null,
        atHearth: false,
        peers: [{ id: "entity:2", name: "Ada", dist: 4, lookingAt: "pos:10,64,10", holding: "cooked_beef", trust: 0.75, familiarity: 0.5 }],
        utterances: [{ speaker: "Ada", words: ["Come to the fire!"], pointingAt: "pos:10,64,10", at: 4_800 }],
      }),
    });

    const out = region.run(store.viewFor("tpj"), new AbortController().signal);
    expect("proposals" in out && out.proposals[0]?.action).toEqual({ skill: "look_at", target: "pos:10,64,10" });
    expect(store.social()?.jointGoal).toMatchObject({ partner: "Ada", topic: "hearth", target: "pos:10,64,10" });
    expect(store.social()?.heard[0]?.words).toEqual(["come", "fire"]);
  });

  it("detects sharedTarget and raises joint_attention=1 when both agents attend to the same target", () => {
    const store = createWorkspace();
    const lexicon = createRootLexicon();
    store.update({ schemaVersion: 1, tick: 1, timestamp: 8_000, data: {} }, null);

    const region = createTpjRegion({
      lexicon,
      read: () => ({
        myFocus: "entity:99",
        atHearth: true,
        peers: [{ id: "entity:2", name: "Bram", dist: 3, lookingAt: "entity:99", holding: "stone_sword", trust: 0.8, familiarity: 0.7 }],
        utterances: [{ speaker: "Bram", words: ["hunt", "meat"], pointingAt: "entity:99", at: 7_900 }],
      }),
    });

    const out = region.run(store.viewFor("tpj"), new AbortController().signal);
    expect("proposals" in out && out.proposals).toEqual([]);
    expect(store.social()?.sharedTarget).toBe("entity:99");
    expect(store.signals()[JOINT_ATTENTION_SIGNAL]?.value).toBe(1);
    expect(lexicon.entries().hunt?.referent).toBe("entity:99");
    expect(tpjProblem(DEFAULT_TPJ)).toBeNull();
  });

  it("forms dyadic jointGoals from ws.language comprehended natural-language partner invitations", () => {
    const store = createWorkspace();
    store.update({ schemaVersion: 1, tick: 1, timestamp: 12_000, data: {} }, null);

    // Simulate @familiar/region-language having run right before tpj on the same workspace.
    store.viewFor("language").setLanguage({
      comprehended: [
        {
          speaker: "Ada",
          speechAct: "direct",
          words: ["come", "sit", "campfire"],
          referent: "campfire",
          targetId: "pos:2,64,2",
          direction: null,
          confidence: 0.9,
          at: 11_900,
        },
      ],
      latest: null,
      innerSpeech: null,
      utterance: null,
      vocabularySize: 2,
      maxWords: 2,
      note: null,
      line: "heard Ada (direct campfire)",
    });

    const region = createTpjRegion({
      read: () => ({
        myFocus: "pos:2,64,2",
        atHearth: false,
        peers: [{ id: "entity:2", name: "Ada", dist: 4, lookingAt: "pos:2,64,2", holding: null, trust: 0.75, familiarity: 0.6 }],
        utterances: [{ speaker: "Ada", words: ["Come", "sit", "by", "the", "campfire!"], pointingAt: "pos:2,64,2", at: 11_900 }],
      }),
    });

    region.run(store.viewFor("tpj"), new AbortController().signal);
    expect(store.social()?.jointGoal).toMatchObject({
      partner: "Ada",
      topic: "hearth",
      target: "pos:2,64,2",
    });

    // Now Ada asks in natural language: "Can you help me mine iron?"
    store.update({ schemaVersion: 1, tick: 2, timestamp: 14_000, data: {} }, null);
    store.viewFor("language").setLanguage({
      comprehended: [
        {
          speaker: "Ada",
          speechAct: "request",
          words: ["help", "mine", "iron"],
          referent: "iron_ore",
          targetId: "pos:8,60,8",
          direction: null,
          confidence: 0.88,
          at: 13_900,
        },
      ],
      latest: null,
      innerSpeech: null,
      utterance: null,
      vocabularySize: 2,
      maxWords: 2,
      note: null,
      line: "heard Ada (request iron_ore)",
    });

    region.run(store.viewFor("tpj"), new AbortController().signal);
    expect(store.social()?.jointGoal).toMatchObject({
      partner: "Ada",
      topic: "mine",
      target: "pos:8,60,8",
    });
  });
});
