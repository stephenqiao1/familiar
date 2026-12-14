import { describe, expect, it } from "vitest";
import { createWorkspace } from "@familiar/core";
import {
  ALL_LANGUAGE_READERS,
  COMPREHENSION_SIGNAL,
  createGroundedLexicon,
  createLanguageRegion,
  createWernicke,
  DEFAULT_LANGUAGE,
  INNER_SPEECH_HOLD_MS,
  INNER_SPEECH_SIGNAL,
  LANGUAGE_SEMANTIC_HABITUATION_MS,
  LANGUAGE_WAKE_GAP_MS,
  languageProblem,
  NO_LANGUAGE,
  NO_LANGUAGE_READERS,
  SHADOW_LANGUAGE,
  SPEECH_COOLDOWN_MS,
  TURN_GAP_MIN_MS,
  WARN_COOLDOWN_MS,
  type HeardUtteranceInput,
  type LanguageInput,
} from "./index.js";

describe("@familiar/region-language", () => {
  it("validates DEFAULT_LANGUAGE, SHADOW_LANGUAGE, NO_LANGUAGE, and rejects out-of-range settings", () => {
    expect(languageProblem(DEFAULT_LANGUAGE)).toBeNull();
    expect(languageProblem(SHADOW_LANGUAGE)).toBeNull();
    expect(languageProblem(NO_LANGUAGE)).toBeNull();
    expect(DEFAULT_LANGUAGE.readers).toEqual(ALL_LANGUAGE_READERS);
    expect(SHADOW_LANGUAGE.readers).toEqual(NO_LANGUAGE_READERS);

    expect(languageProblem({ ...DEFAULT_LANGUAGE, wernicke: 1.2 })).toMatch(/language\.wernicke/);
    expect(languageProblem({ ...DEFAULT_LANGUAGE, grounding: -0.1 })).toMatch(/language\.grounding/);
    expect(
      languageProblem({
        ...DEFAULT_LANGUAGE,
        readers: { ...ALL_LANGUAGE_READERS, broca: 2 },
      }),
    ).toMatch(/language\.readers\.broca/);
  });

  it("comprehends natural chat & compact root speech, grounds words cross-situationally once per turn, and resolves displaced references", () => {
    const lexicon = createGroundedLexicon({
      // Legacy lexicon.json entry without associations/confidence stays backward-compatible.
      hearth: { word: "hearth", referent: "campfire", uses: 3, lastUsedAt: 500 },
    });
    expect(lexicon.groundedCount()).toBe(1);
    expect(lexicon.wordFor("campfire")).toBe("hearth");

    const wernicke = createWernicke();
    const firstTurn: HeardUtteranceInput = {
      speaker: "Ada",
      text: "Look, shiny_crystal here!",
      pointingAt: "pos:4,60,8",
      pointingAtKind: "iron_ore",
      speakerTrust: 0.85,
      at: 1_000,
    };

    const frames1 = wernicke.comprehend({
      utterances: [
        {
          speaker: "Ada",
          text: "Watch out, there's a zombie to the north!",
          pointingAt: null,
          pointingAtKind: null,
          speakerTrust: 0.85,
          at: 800,
        },
        {
          speaker: "Ada",
          text: "Can you share some bread?",
          pointingAt: null,
          pointingAtKind: null,
          speakerTrust: 0.85,
          at: 900,
        },
        {
          speaker: "Bram",
          text: "Come to the campfire",
          pointingAt: "pos:0,64,0",
          pointingAtKind: "campfire",
          speakerTrust: 0.7,
          at: 950,
        },
        firstTurn,
        {
          speaker: "Bram",
          text: "share food",
          pointingAt: null,
          pointingAtKind: null,
          speakerTrust: 0.7,
          at: 1_050,
        },
      ],
      perceived: [{ id: "entity:7", kind: "zombie", dist: 9 }],
      lexicon,
      now: 1_200,
    });

    expect(frames1[0]).toMatchObject({
      speaker: "Ada",
      speechAct: "warn",
      referent: "zombie",
      targetId: "entity:7",
      direction: "north",
    });
    expect(frames1[1]).toMatchObject({
      speaker: "Ada",
      speechAct: "request",
      referent: "bread",
    });
    expect(frames1[2]).toMatchObject({
      speaker: "Bram",
      speechAct: "direct",
      referent: "campfire",
      targetId: "pos:0,64,0",
    });
    expect(frames1[3]).toMatchObject({
      speaker: "Ada",
      speechAct: "inform",
      referent: "iron_ore",
      targetId: "pos:4,60,8",
      direction: "here",
    });
    expect(frames1[4]).toMatchObject({
      speaker: "Bram",
      speechAct: "offer",
      referent: "food",
    });

    // Re-running on a subsequent tick with the same utterance does NOT double-increment grounding!
    wernicke.comprehend({ utterances: [firstTurn], perceived: [], lexicon, now: 1_500 });
    expect(lexicon.entries().crystal?.uses).toBe(1);
    expect(lexicon.entries().shiny?.uses).toBe(1);
    expect(lexicon.resolve("crystal")).toEqual({ referent: "iron_ore", confidence: 1 });

    // Displaced reference: no pointing and no iron_ore in sight, yet "bring crystal" resolves to "iron_ore"!
    const displaced = wernicke.comprehend({
      utterances: [
        {
          speaker: "Ada",
          text: "Please bring crystal",
          pointingAt: null,
          pointingAtKind: null,
          speakerTrust: 0.85,
          at: 4_000,
        },
      ],
      perceived: [],
      lexicon,
      now: 4_200,
    });
    expect(displaced[0]).toMatchObject({
      speaker: "Ada",
      speechAct: "request",
      referent: "iron_ore",
      targetId: null,
    });
  });

  it("scales developmental maxWords from 2 (<5 grounded) to 3 (5..14) to 4 (15+)", () => {
    const lexicon = createGroundedLexicon();
    expect(lexicon.groundedCount()).toBe(0);
    expect(lexicon.maxWords()).toBe(2);

    const sampleWords = [
      "alpha", "bravo", "charlie", "delta", "echo",
      "foxtrot", "golf", "hotel", "india", "juliet",
      "kilo", "lima", "mike", "november", "oscar",
    ];
    for (let i = 0; i < 4; i++) {
      lexicon.record([sampleWords[i]!], `kind_${i}`, 1_000 + i);
    }
    expect(lexicon.groundedCount()).toBe(4);
    expect(lexicon.maxWords()).toBe(2);

    lexicon.record([sampleWords[4]!], "kind_4", 2_000);
    expect(lexicon.groundedCount()).toBe(5);
    expect(lexicon.maxWords()).toBe(3);

    for (let i = 5; i < 14; i++) {
      lexicon.record([sampleWords[i]!], `kind_${i}`, 2_000 + i);
    }
    expect(lexicon.groundedCount()).toBe(14);
    expect(lexicon.maxWords()).toBe(3);

    lexicon.record([sampleWords[14]!], "kind_14", 3_000);
    expect(lexicon.groundedCount()).toBe(15);
    expect(lexicon.maxWords()).toBe(4);
  });

  it("never proposes speak when alone (peersInEarshot === 0), while innerSpeech silently rehearses the active goal step", () => {
    const store = createWorkspace();
    store.viewFor("prefrontal").setGoal({
      text: "build camp",
      steps: ["gather oak_log", "place campfire"],
      reason: "dusk approaching",
    });

    const lexicon = createGroundedLexicon();
    const region = createLanguageRegion({
      lexicon,
      read: () => ({
        peersInEarshot: 0,
        peers: [],
        utterances: [],
        threat: { id: "entity:4", kind: "zombie", direction: "east" },
        pressingNeed: { name: "hunger", level: 0.9 },
      }),
    });

    store.update({ schemaVersion: 1, tick: 1, timestamp: 10_000, data: {} }, null);
    const out = region.run(store.viewFor("language"), new AbortController().signal);
    expect("proposals" in out && out.proposals).toEqual([]);
    expect(store.language()?.utterance).toBeNull();
    expect(store.language()?.innerSpeech).toBe("gather wood");
    expect(store.signals()[INNER_SPEECH_SIGNAL]?.value).toBeGreaterThan(0.5);

    // When the goal clears, inner speech holds briefly and decays after INNER_SPEECH_HOLD_MS.
    store.viewFor("prefrontal").clearGoal();
    store.update({ schemaVersion: 1, tick: 2, timestamp: 13_000, data: {} }, null);
    region.run(store.viewFor("language"), new AbortController().signal);
    expect(store.language()?.innerSpeech).toBe("gather wood");

    store.update({ schemaVersion: 1, tick: 3, timestamp: 10_000 + INNER_SPEECH_HOLD_MS + 500, data: {} }, null);
    region.run(store.viewFor("language"), new AbortController().signal);
    expect(store.language()?.innerSpeech).toBeNull();
  });

  it("yields the floor < 250ms, replies >= 250ms, sustains across 1-tick head contention until speak starts, respects cooldown, and issues urgent hostile warnings", () => {
    const store = createWorkspace();
    const lexicon = createGroundedLexicon();
    // Ground 5 words so developmental maxWords === 3 (allowing 3-word directional warnings like "danger zombie north").
    for (const [w, ref] of [
      ["ember", "campfire"],
      ["timber", "oak_log"],
      ["loaf", "bread"],
      ["shard", "flint"],
      ["pebble", "stone"],
    ] as const) {
      lexicon.record([w], ref, 500);
    }
    expect(lexicon.maxWords()).toBe(3);

    let currentInput: LanguageInput = {
      peersInEarshot: 1,
      peers: [{ name: "Ada", dist: 5, trust: 0.8 }],
      utterances: [
        {
          speaker: "Ada",
          text: "Can you help me?",
          pointingAt: null,
          pointingAtKind: null,
          speakerTrust: 0.8,
          at: 5_000,
        },
      ],
    };

    const region = createLanguageRegion({
      lexicon,
      read: () => currentInput,
    });
    const signal = new AbortController().signal;

    // 1. At 5_100 ms (100 ms < TURN_GAP_MIN_MS = 250 ms): yields the floor!
    store.update({ schemaVersion: 1, tick: 1, timestamp: 5_000 + TURN_GAP_MIN_MS - 150, data: {} }, null);
    const early = region.run(store.viewFor("language"), signal);
    expect("proposals" in early && early.proposals).toEqual([]);
    expect(store.signals()[COMPREHENSION_SIGNAL]?.value).toBeGreaterThan(0.5);
    expect(store.language()?.note).toContain("Ada");

    // 2. At 5_300 ms (>= 250 ms): formulates reply ("yes help"), say colliculus wins `head` on this tick so `speak` hasn't started yet.
    store.update({ schemaVersion: 1, tick: 2, timestamp: 5_300, data: {} }, { skill: "look_at", target: "entity:2", startedAt: 5_300 });
    const replyTick1 = region.run(store.viewFor("language"), signal);
    expect("proposals" in replyTick1 && replyTick1.proposals[0]).toMatchObject({
      action: { skill: "speak", target: "yes help" },
      urgency: 0.64,
    });

    // 3. Next tick (5_550 ms): sustains the exact same `speak` proposal until `speak` wins the head channel!
    store.update({ schemaVersion: 1, tick: 3, timestamp: 5_550, data: {} }, null);
    const replyTick2 = region.run(store.viewFor("language"), signal);
    expect("proposals" in replyTick2 && replyTick2.proposals[0]).toMatchObject({
      action: { skill: "speak", target: "yes help" },
      urgency: 0.64,
    });

    // 4. `speak` starts at 5_560 ms -> next tick retires pending reply and enters SPEECH_COOLDOWN_MS!
    store.addEvent({ skill: "speak", type: "started", timestamp: 5_560 });
    currentInput = {
      ...currentInput,
      pressingNeed: { name: "hunger", level: 0.85 },
    };
    store.update({ schemaVersion: 1, tick: 4, timestamp: 5_800, data: {} }, null);
    const afterSpoke = region.run(store.viewFor("language"), signal);
    expect("proposals" in afterSpoke && afterSpoke.proposals).toEqual([]);

    // Still inside SPEECH_COOLDOWN_MS (12_000 ms): pressing-need callout waits!
    store.update({ schemaVersion: 1, tick: 5, timestamp: 5_800 + SPEECH_COOLDOWN_MS - 1_000, data: {} }, null);
    const stillCooling = region.run(store.viewFor("language"), signal);
    expect("proposals" in stillCooling && stillCooling.proposals).toEqual([]);

    // 5. Urgent hostile threat ("danger zombie north") preempts cooldown and fires even while fleeing!
    currentInput = {
      ...currentInput,
      fleeing: true,
      threat: { id: "entity:99", kind: "zombie", direction: "north" },
    };
    store.update({ schemaVersion: 1, tick: 6, timestamp: 7_000, data: {} }, { skill: "flee", target: "entity:99", startedAt: 6_900 });
    const warnOut = region.run(store.viewFor("language"), signal);
    expect("proposals" in warnOut && warnOut.proposals[0]).toMatchObject({
      action: { skill: "speak", target: "danger zombie north" },
      urgency: 0.78,
    });

    // Once `speak` fires the warning, WARN_COOLDOWN_MS prevents immediate repeat spam.
    store.addEvent({ skill: "speak", type: "done", timestamp: 7_050 });
    store.update({ schemaVersion: 1, tick: 7, timestamp: 7_050 + WARN_COOLDOWN_MS - 500, data: {} }, null);
    const warnCooling = region.run(store.viewFor("language"), signal);
    expect("proposals" in warnCooling && warnCooling.proposals).toEqual([]);

    // After SPEECH_COOLDOWN_MS elapses and no longer fleeing, pressing-need callout fires cleanly.
    currentInput = {
      peersInEarshot: 1,
      peers: [{ name: "Ada", dist: 5, trust: 0.8 }],
      utterances: [],
      fleeing: false,
      threat: null,
      pressingNeed: { name: "hunger", level: 0.85 },
    };
    store.update({ schemaVersion: 1, tick: 8, timestamp: 7_050 + SPEECH_COOLDOWN_MS + 100, data: {} }, null);
    const needCallout = region.run(store.viewFor("language"), signal);
    expect("proposals" in needCallout && needCallout.proposals[0]).toMatchObject({
      action: { skill: "speak", target: "need food" },
      urgency: 0.54,
    });
  });

  it("disambiguates affirmative replies ('yes help', 'careful zombie') to stop dialogue ping-pong and gates planner wakes by semantic novelty", () => {
    const lexicon = createGroundedLexicon();
    const wernicke = createWernicke();
    const signal = new AbortController().signal;

    // 1. Speech-act disambiguation: "yes help" and "careful zombie" are `affirm` acknowledgements, not fresh `request`/`warn` triggers.
    const acks = wernicke.comprehend({
      utterances: [
        { speaker: "Beta", text: "yes help", pointingAt: null, pointingAtKind: null, speakerTrust: 0.8, at: 1_000 },
        { speaker: "Beta", text: "careful zombie", pointingAt: null, pointingAtKind: null, speakerTrust: 0.8, at: 1_100 },
        { speaker: "Beta", text: "yes, please bring bread", pointingAt: null, pointingAtKind: null, speakerTrust: 0.8, at: 1_200 },
      ],
      perceived: [],
      lexicon,
      now: 1_500,
    });
    expect(acks[0]?.speechAct).toBe("affirm");
    expect(acks[1]?.speechAct).toBe("affirm");
    expect(acks[2]?.speechAct).toBe("request");

    // 2. Broca never replies to "yes help" or "careful zombie", and Prefrontal (`note`) is NOT woken by locally perceived threats.
    const store = createWorkspace();
    let input: LanguageInput = {
      peersInEarshot: 1,
      peers: [{ name: "Beta", dist: 6, trust: 0.8 }],
      utterances: [
        { speaker: "Beta", text: "yes help", pointingAt: null, pointingAtKind: null, speakerTrust: 0.8, at: 1_000 },
        { speaker: "Beta", text: "danger zombie", pointingAt: null, pointingAtKind: null, speakerTrust: 0.8, at: 1_200 },
      ],
      // Zombie is already locally perceived -> Layer-0 handles it; no Prefrontal wake needed!
      perceived: [{ id: "entity:10", kind: "zombie", dist: 7 }],
      threat: { id: "entity:10", kind: "zombie", direction: "north" },
    };
    const region = createLanguageRegion({ lexicon, read: () => input });

    store.update({ schemaVersion: 1, tick: 1, timestamp: 1_600, data: {} }, null);
    region.run(store.viewFor("language"), signal);
    expect(store.language()?.note).toBeNull();

    // 3. An UNSEEN threat warning ("danger creeper east") carries new information -> wakes Prefrontal ONCE, then habituates repeats!
    input = {
      peersInEarshot: 1,
      peers: [{ name: "Beta", dist: 6, trust: 0.8 }],
      utterances: [
        { speaker: "Beta", text: "danger creeper east", pointingAt: null, pointingAtKind: null, speakerTrust: 0.8, at: 12_000 },
      ],
      perceived: [],
      threat: null,
    };
    store.update({ schemaVersion: 1, tick: 2, timestamp: 12_400, data: {} }, null);
    region.run(store.viewFor("language"), signal);
    expect(store.language()?.note).toBe('Beta (warn about creeper (east)): "danger creeper east"');

    // Repeat of the exact same proposition 15s later (> LANGUAGE_WAKE_GAP_MS, < LANGUAGE_SEMANTIC_HABITUATION_MS) is suppressed!
    input = {
      ...input,
      utterances: [
        { speaker: "Beta", text: "danger creeper east", pointingAt: null, pointingAtKind: null, speakerTrust: 0.8, at: 27_000 },
      ],
    };
    store.update({ schemaVersion: 1, tick: 3, timestamp: 12_400 + LANGUAGE_WAKE_GAP_MS + 7_000, data: {} }, null);
    region.run(store.viewFor("language"), signal);
    expect(store.language()?.note).toBeNull();

    // A genuinely DIFFERENT semantic request ("need bread") still wakes Prefrontal!
    input = {
      ...input,
      utterances: [
        { speaker: "Beta", text: "need bread", pointingAt: null, pointingAtKind: null, speakerTrust: 0.8, at: 36_000 },
      ],
    };
    store.update({ schemaVersion: 1, tick: 4, timestamp: 36_400, data: {} }, null);
    region.run(store.viewFor("language"), signal);
    expect(store.language()?.note).toBe('Beta (request about bread): "need bread"');

    // After LANGUAGE_SEMANTIC_HABITUATION_MS elapses, the earlier warning topic can wake Prefrontal again.
    input = {
      ...input,
      utterances: [
        {
          speaker: "Beta",
          text: "danger creeper east",
          pointingAt: null,
          pointingAtKind: null,
          speakerTrust: 0.8,
          at: 12_400 + LANGUAGE_SEMANTIC_HABITUATION_MS + 10_000,
        },
      ],
    };
    store.update(
      { schemaVersion: 1, tick: 5, timestamp: 12_400 + LANGUAGE_SEMANTIC_HABITUATION_MS + 10_500, data: {} },
      null,
    );
    region.run(store.viewFor("language"), signal);
    expect(store.language()?.note).toBe('Beta (warn about creeper (east)): "danger creeper east"');
  });
});
