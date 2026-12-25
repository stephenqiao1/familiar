import { createWorkspace } from "@familiar/core";
import { fakeData, fakeState, inView } from "../../../packages/minecraft-brain/src/state.test-helper.js";
import { DEFAULT_AMYGDALA } from "@familiar/region-amygdala";
import { DEFAULT_CEREBELLUM } from "@familiar/region-cerebellum";
import { DEFAULT_CORTEX } from "@familiar/neocortex";
import { DEFAULT_INSULA } from "@familiar/region-insula";
import { DEFAULT_CINGULATE } from "@familiar/region-cingulate";
import { DEFAULT_FRONTOPOLAR } from "@familiar/region-frontopolar";
import { DEFAULT_TPJ } from "@familiar/region-tpj";
import { DEFAULT_LANGUAGE } from "@familiar/region-language";
import { DEFAULT_SELECTION } from "@familiar/basal-ganglia";
import { DEFAULT_THALAMUS } from "@familiar/region-thalamus";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEFAULT_FOCUS, DEFAULT_NORADRENALINE, DEFAULT_OXYTOCIN, DEFAULT_PATIENCE, DEFAULT_PERSONALITY } from "@familiar/neuromodulators";
import { createPain, DEFAULT_POSTURE } from "@familiar/minecraft";
import { bornThreat, cheapDefence, describeSituation, DEFAULT_DEFENCE, DEFAULT_LOCOMOTION, DEFAULT_MEDULLA, DEFAULT_REFLEXES } from "@familiar/minecraft-brain";
import { DEFAULT_DRIVES, targetNow } from "@familiar/region-hypothalamus";
import { DEFAULT_AROUSAL, DEFAULT_BRAINSTEM, DEFAULT_COLLICULUS, depthOf, wakes } from "@familiar/region-brainstem";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_MEMORY, loadBotConfig, resolveBotConfig } from "./bot-config.js";

const REST = { noradrenaline: DEFAULT_NORADRENALINE, focus: DEFAULT_FOCUS, brainstem: DEFAULT_BRAINSTEM, locomotion: DEFAULT_LOCOMOTION, reflexes: DEFAULT_REFLEXES, medulla: DEFAULT_MEDULLA, posture: DEFAULT_POSTURE, colliculus: DEFAULT_COLLICULUS, defence: DEFAULT_DEFENCE, arousal: DEFAULT_AROUSAL, drives: DEFAULT_DRIVES, thalamus: DEFAULT_THALAMUS, selection: DEFAULT_SELECTION, memory: DEFAULT_MEMORY, amygdala: DEFAULT_AMYGDALA, cerebellum: DEFAULT_CEREBELLUM, cortex: DEFAULT_CORTEX, insula: DEFAULT_INSULA, cingulate: DEFAULT_CINGULATE, frontopolar: DEFAULT_FRONTOPOLAR, oxytocin: DEFAULT_OXYTOCIN, tpj: DEFAULT_TPJ, language: DEFAULT_LANGUAGE };

let dir: string;
let file: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "bots-"));
  file = join(dir, "bots.json");
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("loadBotConfig", () => {
  it("reads one bot's personality, filling in what is left out", async () => {
    await writeFile(file, JSON.stringify({ Scout: { personality: { restingDA: 0.65, noveltyBonus: 1 } }, Other: {} }));
    expect(await loadBotConfig("Scout", file)).toEqual({ personality: { restingDA: 0.65, learningRate: 0.1, noveltyBonus: 1, wastedEffort: 1, situationWorth: 1, wanting: 1 }, patience: DEFAULT_PATIENCE, ...REST });
  });

  it("uses the defaults for a bot with no entry, or no file", async () => {
    await writeFile(file, JSON.stringify({ Scout: {} }));
    expect(await loadBotConfig("Player", file)).toEqual({ personality: DEFAULT_PERSONALITY, patience: DEFAULT_PATIENCE, ...REST });
    expect(await loadBotConfig("Player", join(dir, "missing.json"))).toEqual({ personality: DEFAULT_PERSONALITY, patience: DEFAULT_PATIENCE, ...REST });
  });

  it("reads patience settings, filling in what is left out", async () => {
    await writeFile(file, JSON.stringify({ Calm: { patience: { resting: 0.8, brake: 0 } } }));
    expect((await loadBotConfig("Calm", file)).patience).toEqual({ ...DEFAULT_PATIENCE, resting: 0.8, brake: 0 });
    await writeFile(file, JSON.stringify({ Calm: { patience: { resting: 2 } } }));
    await expect(loadBotConfig("Calm", file)).rejects.toThrow(/bot "Calm": patience.resting/);
  });

  it("reads the insula block: a strength left out keeps its default, and a bad one stops the bot", async () => {
    await writeFile(file, JSON.stringify({ Plain: { insula: { tell: 0 } }, Odd: { insula: { mood: -1 } } }));
    expect((await loadBotConfig("Plain", file)).insula).toEqual({ ...DEFAULT_INSULA, tell: 0 });
    await expect(loadBotConfig("Odd", file)).rejects.toThrow('bot "Odd": insula.mood must be a number from 0 to 1, got -1');
  });

  it("reads the cingulate block: a strength left out keeps its default, and a bad one stops the bot", async () => {
    await writeFile(file, JSON.stringify({ Plain: { cingulate: { leave: 0, callBudget: 90, readers: { planner: 0, focus: 0.5 } } }, Odd: { cingulate: { control: 3 } }, Broke: { cingulate: { callBudget: 0 } }, Loud: { cingulate: { readers: { gate: 2 } } } }));
    expect((await loadBotConfig("Plain", file)).cingulate).toEqual({ ...DEFAULT_CINGULATE, leave: 0, callBudget: 90, readers: { ...DEFAULT_CINGULATE.readers, planner: 0, focus: 0.5 } });
    await expect(loadBotConfig("Loud", file)).rejects.toThrow("cingulate.readers.gate must be a number from 0 to 1, got 2");
    await expect(loadBotConfig("Odd", file)).rejects.toThrow('bot "Odd": cingulate.control must be a number from 0 to 1, got 3');
    await expect(loadBotConfig("Broke", file)).rejects.toThrow("cingulate.callBudget must be a number above 0, got 0");
  });

  it("reads the cortex block: a strength left out keeps its default, and a bad one stops the bot", async () => {
    await writeFile(file, JSON.stringify({ Plain: { cortex: { motor: 0, goalGate: 0.5, situation: 1 } }, Odd: { cortex: { conditions: 2 } } }));
    expect((await loadBotConfig("Plain", file)).cortex).toEqual({ ...DEFAULT_CORTEX, motor: 0, goalGate: 0.5, situation: 1 });
    await expect(loadBotConfig("Odd", file)).rejects.toThrow('bot "Odd": cortex.conditions must be a number from 0 to 1, got 2');
  });

  it("reads the cerebellum block: a strength left out keeps its default, and a bad one stops the bot", async () => {
    await writeFile(file, JSON.stringify({ Calm: { cerebellum: { late: 0, giveUp: 0.5 } }, Odd: { cerebellum: { mismatch: 2 } } }));
    expect((await loadBotConfig("Calm", file)).cerebellum).toEqual({ ...DEFAULT_CEREBELLUM, late: 0, giveUp: 0.5 });
    await expect(loadBotConfig("Odd", file)).rejects.toThrow("mismatch must be from 0 to 1");
  });

  it("reads the amygdala block: a reader left out keeps its default, and a bad strength stops the bot", async () => {
    await writeFile(file, JSON.stringify({ Calm: { amygdala: { learn: 0.5, readers: { alarm: 0 } } } }));
    expect((await loadBotConfig("Calm", file)).amygdala).toEqual({ ...DEFAULT_AMYGDALA, learn: 0.5, readers: { ...DEFAULT_AMYGDALA.readers, alarm: 0 } });
    await writeFile(file, JSON.stringify({ Calm: { amygdala: { readers: { defence: 2 } } } }));
    await expect(loadBotConfig("Calm", file)).rejects.toThrow(/amygdala.readers.defence must be a number from 0 to 1/);
    await writeFile(file, JSON.stringify({ Calm: { amygdala: { spread: -1 } } }));
    await expect(loadBotConfig("Calm", file)).rejects.toThrow(/amygdala.spread/);
  });

  it("reads alarm, search and memory settings", async () => {
    await writeFile(file, JSON.stringify({ Jumpy: { noradrenaline: { alarmGain: 2, interrupt: 0 }, memory: { halfLifeDays: 5 } } }));
    const config = await loadBotConfig("Jumpy", file);
    expect(config.noradrenaline).toEqual({ ...DEFAULT_NORADRENALINE, alarmGain: 2, interrupt: 0 });
    expect(config.memory).toEqual({ ...DEFAULT_MEMORY, halfLifeDays: 5 });
    await writeFile(file, JSON.stringify({ Jumpy: { memory: { map: 0, replay: 0.5 } } }));
    expect((await loadBotConfig("Jumpy", file)).memory).toEqual({ ...DEFAULT_MEMORY, map: 0, replay: 0.5 });
    await writeFile(file, JSON.stringify({ Jumpy: { memory: { waypoints: 2 } } }));
    await expect(loadBotConfig("Jumpy", file)).rejects.toThrow(/memory.waypoints must be between 0 and 1/);
    await writeFile(file, JSON.stringify({ Jumpy: { noradrenaline: { searchResting: 2 } } }));
    await expect(loadBotConfig("Jumpy", file)).rejects.toThrow(/noradrenaline.searchResting/);
    await writeFile(file, JSON.stringify({ Jumpy: { memory: { halfLifeDays: 0 } } }));
    await expect(loadBotConfig("Jumpy", file)).rejects.toThrow(/memory.halfLifeDays/);
  });

  it("reads focus settings", async () => {
    await writeFile(file, JSON.stringify({ Watchful: { focus: { resting: 0.7, trustHalfLifeMinutes: 3, cuePulse: 0 } } }));
    expect((await loadBotConfig("Watchful", file)).focus).toEqual({ ...DEFAULT_FOCUS, resting: 0.7, trustHalfLifeMinutes: 3, cuePulse: 0 });
    await writeFile(file, JSON.stringify({ Watchful: { focus: { factSupport: 1 } } }));
    await expect(loadBotConfig("Watchful", file)).rejects.toThrow(/focus.factSupport/);
  });

  it("stops on a bad value or a broken file", async () => {
    await writeFile(file, JSON.stringify({ Scout: { personality: { learningRate: 5 } } }));
    await expect(loadBotConfig("Scout", file)).rejects.toThrow(/bot "Scout": learningRate/);
    await writeFile(file, "[]");
    await expect(loadBotConfig("Scout", file)).rejects.toThrow(/must map bot names/);
    await writeFile(file, "{oops");
    await expect(loadBotConfig("Scout", file)).rejects.toThrow();
  });

  it("reads the reflexes block: what the bot is born knowing, and which reflexes are on", async () => {
    await writeFile(file, JSON.stringify({ Naive: { reflexes: { innateHurts: ["lava", "fire"], edgeGuard: 0.5 } }, Half: { reflexes: { painWithdrawal: 0.5 } }, List: { reflexes: { innateHurts: "lava" } } }));
    expect((await loadBotConfig("Naive", file)).reflexes).toEqual({ ...DEFAULT_REFLEXES, innateHurts: ["lava", "fire"], edgeGuard: 0.5 });
    // A hard reflex is on or off: nothing in between.
    await expect(loadBotConfig("Half", file)).rejects.toThrow(/reflexes.painWithdrawal must be 0 or 1/);
    await expect(loadBotConfig("List", file)).rejects.toThrow(/reflexes.innateHurts must be a list/);
  });

  it("brainstem.startle is a real strength: 0 to 1.5, with a strength for each thing that changes a startle's size", async () => {
    await writeFile(file, JSON.stringify({ Jumpy: { brainstem: { startle: 1.5, habituation: 0.5, startReact: 0 } }, TooJumpy: { brainstem: { startle: 2 } }, Bad: { brainstem: { warning: 1.2 } } }));
    expect((await loadBotConfig("Jumpy", file)).brainstem).toEqual({ ...DEFAULT_BRAINSTEM, startle: 1.5, habituation: 0.5, startReact: 0 });
    await expect(loadBotConfig("TooJumpy", file)).rejects.toThrow(/brainstem.startle must be 0 to 1.5/);
    await expect(loadBotConfig("Bad", file)).rejects.toThrow(/brainstem.warning must be 0 to 1/);
  });

  it("reads the colliculus block: the weights, the threshold and each part's strength", async () => {
    await writeFile(file, JSON.stringify({ Jumpy: { colliculus: { threshold: 0.2, weights: { looming: 2 }, fieldOfView: 1 } }, Bad: { colliculus: { hearing: 2 } }, Odd: { colliculus: { weights: { hostile: 1 } } } }));
    // A bot may give only some weights: the rest keep their defaults.
    expect((await loadBotConfig("Jumpy", file)).colliculus).toEqual({ ...DEFAULT_COLLICULUS, threshold: 0.2, weights: { ...DEFAULT_COLLICULUS.weights, looming: 2 } });
    // The field of view moved to the thalamus block; the old place still works (with a warning).
    expect((await loadBotConfig("Jumpy", file)).thalamus.fieldOfView).toBe(1);
    expect((await loadBotConfig("Nobody", file)).thalamus.fieldOfView).toBe(1);
    await expect(loadBotConfig("Bad", file)).rejects.toThrow(/colliculus.hearing must be 0 to 1/);
    await expect(loadBotConfig("Odd", file)).rejects.toThrow(/colliculus.weights.hostile is not a feature/);
    await writeFile(file, JSON.stringify({ Both: { colliculus: { fieldOfView: 1 }, thalamus: { fieldOfView: 0 } }, Own: { thalamus: { fieldOfView: 1 } }, Bad: { thalamus: { fieldOfView: 3 } } }));
    expect((await loadBotConfig("Both", file)).thalamus.fieldOfView).toBe(0);
    expect((await loadBotConfig("Own", file)).thalamus.fieldOfView).toBe(1);
    await expect(loadBotConfig("Bad", file)).rejects.toThrow(/thalamus.fieldOfView must be 0 to 1/);
    // The parts added with the two-dimensional map are each 0 to 1, and on unless said otherwise.
    await writeFile(file, JSON.stringify({ Flat: { colliculus: { elevation: 0, wants: 0, fixation: 0, fields: 0, event: 0, darkness: 0, followUp: 0 } }, Bad: { colliculus: { fixation: 1.5 } } }));
    expect((await loadBotConfig("Flat", file)).colliculus).toMatchObject({ elevation: 0, wants: 0, fixation: 0, fields: 0, event: 0, darkness: 0, followUp: 0 });
    expect((await loadBotConfig("Nobody", file)).colliculus).toMatchObject({ elevation: 1, wants: 1, fixation: 1, fields: 1, event: 1, darkness: 1, followUp: 1 });
    await expect(loadBotConfig("Bad", file)).rejects.toThrow(/colliculus.fixation must be 0 to 1/);
  });

  it("reads the posture block: what the bot is born knowing is loose, and each part's strength", async () => {
    await writeFile(file, JSON.stringify({ Newborn: { posture: { innateLoose: [], stance: 0.5 } }, Bad: { posture: { righting: 2 } }, Half: { posture: { check: 0.5 } }, List: { posture: { innateLoose: "sand" } } }));
    expect((await loadBotConfig("Newborn", file)).posture).toEqual({ ...DEFAULT_POSTURE, innateLoose: [], stance: 0.5 });
    await expect(loadBotConfig("Bad", file)).rejects.toThrow(/posture.righting must be 0 to 1/);
    await expect(loadBotConfig("Half", file)).rejects.toThrow(/posture.check must be 0 or 1/);
    await expect(loadBotConfig("List", file)).rejects.toThrow(/posture.innateLoose must be a list/);
  });

  it("reads the medulla block: what the bot is born knowing about food, and each urge's strength", async () => {
    await writeFile(file, JSON.stringify({ Newborn: { medulla: { innateBadFoods: [], needAir: 0.5 } }, Bad: { medulla: { cure: 2 } }, List: { medulla: { innateBadFoods: "rotten_flesh" } } }));
    expect((await loadBotConfig("Newborn", file)).medulla).toEqual({ ...DEFAULT_MEDULLA, innateBadFoods: [], needAir: 0.5 });
    await expect(loadBotConfig("Bad", file)).rejects.toThrow(/medulla.cure must be 0 to 1/);
    await expect(loadBotConfig("List", file)).rejects.toThrow(/medulla.innateBadFoods must be a list/);
  });

  it("reads locomotion strengths and rejects a bad one", async () => {
    await writeFile(file, JSON.stringify({ Steady: { locomotion: { speedFromAlarm: 0 } }, Bad: { locomotion: { cautionFromFocus: 2 } } }));
    expect((await loadBotConfig("Steady", file)).locomotion).toEqual({ ...DEFAULT_LOCOMOTION, speedFromAlarm: 0 });
    await expect(loadBotConfig("Bad", file)).rejects.toThrow(/locomotion.cautionFromFocus must be 0 to 1/);
  });

  it("reads defence settings and rejects a bad one", async () => {
    await writeFile(file, JSON.stringify({ Naive: { defence: { innateThreats: [], innateNeverFight: [], freeze: 0.5 } }, Bad: { defence: { reachCheck: 2 } }, Worse: { defence: { innateThreats: "everything" } } }));
    expect((await loadBotConfig("Naive", file)).defence).toEqual({ ...DEFAULT_DEFENCE, innateThreats: [], innateNeverFight: [], freeze: 0.5 });
    await expect(loadBotConfig("Bad", file)).rejects.toThrow(/defence.reachCheck must be 0 to 1/);
    await expect(loadBotConfig("Worse", file)).rejects.toThrow(/defence.innateThreats/);
  });

  it("reads arousal settings, rejects a bad one, and still loads the old brainstem.arousalGate", async () => {
    await writeFile(file, JSON.stringify({ Heavy: { arousal: { wakeThreshold: 0.9 } }, Bad: { arousal: { bedtime: 3 } }, Old: { brainstem: { arousalGate: 0, bravery: 0.7 } }, Both: { brainstem: { arousalGate: 0 }, arousal: { gate: 0.5 } } }));
    expect((await loadBotConfig("Heavy", file)).arousal).toEqual({ ...DEFAULT_AROUSAL, wakeThreshold: 0.9 });
    await expect(loadBotConfig("Bad", file)).rejects.toThrow(/arousal.bedtime must be 0 to 1/);
    const warned: string[] = [];
    const warn = console.warn;
    console.warn = (msg: string) => void warned.push(msg);
    try {
      const old = await loadBotConfig("Old", file);
      expect(old.arousal.gate).toBe(0);
      expect(old.brainstem).toEqual({ ...DEFAULT_BRAINSTEM, bravery: 0.7 });
      expect((await loadBotConfig("Both", file)).arousal.gate).toBe(0.5);
    } finally {
      console.warn = warn;
    }
    expect(warned[0]).toMatch(/brainstem.arousalGate is now arousal.gate/);
    expect(warned).toHaveLength(2);
  });

  it("reads brainstem settings and rejects a bad one", async () => {
    await writeFile(file, JSON.stringify({ Brave: { brainstem: { bravery: 0.8, startle: 0 } }, Bad: { brainstem: { bravery: 1.2 } } }));
    expect((await loadBotConfig("Brave", file)).brainstem).toEqual({ ...DEFAULT_BRAINSTEM, bravery: 0.8, startle: 0 });
    await expect(loadBotConfig("Bad", file)).rejects.toThrow(/brainstem.bravery must be 0 to 1/);
  });

  it("reads a bot's drives, keeping the default weights it does not give, and refuses a bad one", async () => {
    await writeFile(file, JSON.stringify({ Calm: { drives: { stress: 0, weights: { danger: 3 }, weight: { food_bar: 1.5 } } }, Bad: { drives: { lookAhead: 2 } } }));
    expect((await loadBotConfig("Calm", file)).drives).toEqual({ ...DEFAULT_DRIVES, stress: 0, weights: { danger: 3, body: 1, provision: 0.25 }, weight: { food_bar: 1.5 } });
    await expect(loadBotConfig("Bad", file)).rejects.toThrow("drives.lookAhead must be 0 to 1");
  });

  it("reads frontopolar settings, merges partial readers, and rejects out-of-range values", async () => {
    await writeFile(file, JSON.stringify({ Pole: { frontopolar: { branch: 0.5, readers: { habit: 0 } } }, Bad: { frontopolar: { alternative: 2 } } }));
    expect((await loadBotConfig("Pole", file)).frontopolar).toEqual({ ...DEFAULT_FRONTOPOLAR, branch: 0.5, readers: { ...DEFAULT_FRONTOPOLAR.readers, habit: 0 } });
    await expect(loadBotConfig("Bad", file)).rejects.toThrow(/frontopolar\.alternative must be a number from 0 to 1/);
  });

  it("reads language settings, merges partial readers, and rejects out-of-range values", async () => {
    await writeFile(
      file,
      JSON.stringify({
        Speaker: { language: { innerSpeech: 0.5, readers: { broca: 0, focus: 0.75 } } },
        BadModule: { language: { wernicke: 1.5 } },
        BadReader: { language: { readers: { planner: -0.2 } } },
      }),
    );
    expect((await loadBotConfig("Speaker", file)).language).toEqual({
      ...DEFAULT_LANGUAGE,
      innerSpeech: 0.5,
      readers: { ...DEFAULT_LANGUAGE.readers, broca: 0, focus: 0.75 },
    });
    await expect(loadBotConfig("BadModule", file)).rejects.toThrow(/language\.wernicke must be a number from 0 to 1/);
    await expect(loadBotConfig("BadReader", file)).rejects.toThrow(/language\.readers\.planner must be a number from 0 to 1/);
  });
});

describe("character traits", () => {
  const shipped = join(import.meta.dirname, "../../../bots.json");
  it("keeps every shipped profile equivalent to its old region settings and distinct from the others", async () => {
    const legacy = {
      Player: { cortex: { worth: 1, check: 1, stack: 1, situation: 1 } },
      Brave: { brainstem: { bravery: 0.8 } },
      Timid: { brainstem: { bravery: 0.2 } },
      Naive: { reflexes: { innateHurts: ["lava", "fire", "soul_fire"] }, medulla: { innateBadFoods: [] },
        posture: { innateLoose: [] }, defence: { learnThreats: 0 } },
      Wary: {},
      Blank: { defence: { innateThreats: [], innateNeverFight: [] } },
      Sleeper: { arousal: { wakeThreshold: 0.9 } },
      Plain: { drives: { body: 0, lookAhead: 0, targets: 0, learnTargets: 0, clock: 0, stress: 0, desperate: 0, unmet: 0, tellPlanner: 0 } },
    };
    expect(Object.keys(JSON.parse(await readFile(shipped, "utf8"))).sort()).toEqual(Object.keys(legacy).sort());
    const profiles = [];
    for (const [name, settings] of Object.entries(legacy)) {
      const resolved = await loadBotConfig(name, shipped);
      expect(resolved, name).toStrictEqual(resolveBotConfig(settings));
      for (const other of profiles) expect(resolved).not.toEqual(other);
      profiles.push(resolved);
    }
  });

  it("uses the same threat assessment with either spelling and protects both characters at close range", async () => {
    for (const [name, bravery] of [["Brave", 0.8], ["Timid", 0.2]] as const) {
      for (const cfg of [await loadBotConfig(name, shipped), resolveBotConfig({ brainstem: { bravery } })]) {
        const react = (dist: number) => cheapDefence(fakeData({ nearby: { mobs: [
          { ...inView({ closing: 1 }), id: "entity:1", type: "husk", dist, hostile: true, reachable: true },
        ] } }), { bravery: cfg.brainstem.bravery, strengths: cfg.defence }).choice.mode;
        expect(react(8)).toBe(name === "Brave" ? "wary" : "flee");
        expect(react(2)).toBe("flee");
      }
    }
  });

  it("preserves the other profiles' distinct responses to the same inputs", async () => {
    const baseline = await loadBotConfig("Wary", shipped);
    const store = createWorkspace();
    store.update(fakeState({ nearby: { blocks: [{ id: "pos:0,63,2", type: "chest", dist: 2 }] } }), null);
    const report = (detail: number) => describeSituation(store.viewFor("prefrontal"), [], undefined, [], "prefrontal", detail);
    expect(report(baseline.cortex.situation)).not.toContain("pos:0,63,2");
    expect(report((await loadBotConfig("Player", shipped)).cortex.situation)).toContain("pos:0,63,2");

    const knowsCactus = (innate: string[]) => createPain({ innate }).knows("cactus");
    expect(knowsCactus(baseline.reflexes.innateHurts)).toBe(true);
    expect(knowsCactus((await loadBotConfig("Naive", shipped)).reflexes.innateHurts)).toBe(false);
    expect(bornThreat(baseline.defence, "husk", true)).toBe(true);
    expect(bornThreat((await loadBotConfig("Blank", shipped)).defence, "husk", true)).toBe(false);
    expect(wakes(0.6, depthOf(0.1), baseline.arousal.wakeThreshold)).toBe(true);
    expect(wakes(0.6, depthOf(0.1), (await loadBotConfig("Sleeper", shipped)).arousal.wakeThreshold)).toBe(false);
    expect(targetNow(8, [1.5], 1, baseline.drives)).toBe(12);
    expect(targetNow(8, [1.5], 1, (await loadBotConfig("Plain", shipped)).drives)).toBe(8);
  });

  it("combines traits once and lets explicit fields override only their own values", () => {
    const traits = { bravery: 0.9, focus: 0.05, patience: 0.95, curiosity: 0, reflectivePlanning: true, adaptiveNeeds: false };
    const raw = { traits, brainstem: { bravery: 0 }, cortex: { stack: 0.3 }, drives: { clock: 1 } };
    const before = structuredClone(raw);
    const config = resolveBotConfig(raw);
    expect(config).toMatchObject({
      brainstem: { bravery: 0 }, focus: { resting: 0.05 }, patience: { resting: 0.95 }, personality: { noveltyBonus: 0 },
      cortex: { worth: 1, stack: 0.3 }, drives: { body: 0, clock: 1 },
    });
    expect(config).not.toHaveProperty("traits");
    expect(raw).toEqual(before);
    expect(resolveBotConfig({ traits: { hazardKnowledge: "standard", threatKnowledge: "standard",
      adaptiveNeeds: true, reflectivePlanning: false } })).toEqual(resolveBotConfig({}));
  });

  it.each([null, [], "bold", { brave: 1 }, { bravery: "1" }, { focus: 0 }, { patience: 1 }, { curiosity: -1 },
    { sleepDepth: 1.1 }, { reflectivePlanning: 1 }, { adaptiveNeeds: "false" },
    { hazardKnowledge: "none" }, { threatKnowledge: false }])("rejects invalid traits %j with the bot name", async traits => {
    await writeFile(file, JSON.stringify({ Bad: { traits, brainstem: { bravery: 0.7 } } }));
    await expect(loadBotConfig("Bad", file)).rejects.toThrow(/bot "Bad": traits/);
  });
});
