// Scenes 8–15: Paired Lesion OFF vs Intact ON A/B 1st-person POV live experiments for
// Basal Ganglia & Striatum, Hippocampus & Amygdala, Cerebellum, Six-Layered Neocortex,
// Insula & Cingulate, Prefrontal & Frontopolar Cortex, Temporoparietal Junction (TPJ),
// and Broca's & Wernicke's Language Areas.
import { NO_LANGUAGE } from "@familiar/region-language";
import { OVERVIEW } from "../demo/types.ts";
import { rcon, sleep } from "../demo/plaza.ts";
import { DEMO_BOT, defineABScene, sig, sigNum, winText, withCompanion, withoutRegions, type LiveTick, type RegionScene } from "./runner.ts";

const CLOSE_CAM = "60.5 157 48.5 180 32";
const HELMET = `{IsBaby:0b,PersistenceRequired:1b,Glowing:1b,equipment:{head:{id:"minecraft:leather_helmet",count:1}}}`;

export const corticalScenes: RegionScene[] = [
  // 8. Basal Ganglia: Channels & Striatum Habits (Ch. 07)
  defineABScene({
    id: "basal-ganglia",
    chapter: "Ch. 07",
    title: "Basal Ganglia & Striatum",
    subtitle: "Well-worn habits + parallel body & head channels",
    watch: "OFF: sits idle with bread (`habit=0`). ON: `striatum` fires `eat` automatically by habit while `head` channel looks at sheep alongside!",
    camera: CLOSE_CAM,
    off: {
      label: "striatum habits & channels off",
      regions: withoutRegions("striatum"),
      settings: { selection: { habits: 0, channels: 0 }, colliculus: { scanning: 0 } },
    },
    on: {
      label: "striatum & parallel channels active",
      settings: { selection: { habits: 1, channels: 1, habit: { blind: 1 } } },
    },
    base: {
      before: ["setblock 64 151 40 oak_fence", "setblock 64 152 40 brown_carpet"],
      choices: [{ when: "carrying 1 melon_slice", choose: "eat" }],
      seedFiles: () => {
        const entry = { eat: { strength: 0.95, urgency: 0.85, drive: "food_bar", wins: 16, usedAt: Date.now() } };
        return {
          "habits.json": {
            "day/safe/hungry/surface/alone/steady": entry,
            "day/safe/hungry/surface/with_others/steady": entry,
            "day/safe/hungry/at_base/alone/steady": entry,
            "day/safe/hungry/at_base/with_others/steady": entry,
          },
        };
      },
      focal: (t) => ({ label: "Habit %", value01: sigNum(t, "habit") }),
      hud: (t) => `habit ${sig(t, "habit")}  body: ${winText(t)}  │  head: ${t?.alongside?.action.skill ?? "free"}`,
      async act(_ctl, _mode, stage) {
        rcon(`effect give ${DEMO_BOT} hunger 60 255 true`);
        for (let i = 0; i < 25; i++) {
          const food = Number(/(-?\d+)$/.exec(rcon(`data get entity ${DEMO_BOT} foodLevel`))?.[1] ?? 20);
          if (food <= 6) break;
          await sleep(200);
        }
        rcon(`effect clear ${DEMO_BOT} hunger`);
        await sleep(2600);
        rcon(`give ${DEMO_BOT} melon_slice 10`);
        stage.say("Hungry in familiar setting -> watch striatum `eat` by habit + parallel head look!", "aqua");
        await sleep(2800);
        rcon("summon sheep 63.5 151 37.5 {NoAI:1b,Glowing:1b}");
        await sleep(3200);
        rcon("kill @e[type=sheep]");
        rcon("fill 64 151 40 64 152 40 air");
      },
    },
    measure(ticks) {
      const habitTicks = ticks.filter((t) => (t.signals.habit?.value ?? 0) > 0 || t.winner?.region === "striatum").length;
      const dualChannel = ticks.some((t) => t.winner !== null && t.alongside != null);
      return { habitTicks, dualChannel };
    },
    describeOff: (m) => `striatum ticks=${m.habitTicks}, dual-channel=${m.dualChannel}`,
    describeOn: (m) => `striatum ticks=${m.habitTicks}, dual-channel=${m.dualChannel}`,
    verify: (off, on) => off.habitTicks === 0 && on.habitTicks >= 1 && on.dualChannel,
  }),

  // 9. Hippocampus & Amygdala: Fear Conditioning & Place Map (Ch. 08)
  defineABScene({
    id: "amygdala",
    chapter: "Ch. 08",
    title: "Hippocampus & Amygdala",
    subtitle: "Born naive (`innateThreats: []`) -> one-shot fear conditioning",
    watch: "OFF: takes zombie hits repeatedly without ever learning fear (`fear=0`). ON: one painful encounter teaches `amygdala` to fear & flee!",
    camera: OVERVIEW,
    off: {
      label: "amygdala & threat learning off",
      regions: withoutRegions("amygdala", "hippocampus"),
      settings: { defence: { innateThreats: [], innateNeverFight: [], learnThreats: 0 } },
    },
    on: {
      label: "amygdala active (born naive)",
      settings: { defence: { innateThreats: [], innateNeverFight: [] } },
    },
    base: {
      focal: (t) => ({ label: "Fear %", value01: sigNum(t, "fear") }),
      hud: (t) => `fear ${sig(t, "fear")}  matters ${sig(t, "matters")}  threat ${sig(t, "threat")}  │  ${winText(t)}`,
      async act(_ctl, _mode, stage) {
        rcon("difficulty easy");
        rcon(`effect give ${DEMO_BOT} resistance 25 0 true`);
        stage.say("Born knowing NO threats -> meets zombie 3m ahead in 1st-person POV...", "gold");
        rcon(`summon zombie 63.5 151 40.5 ${HELMET}`);
        await sleep(9000);
        rcon("kill @e[type=zombie]");
      },
    },
    measure(ticks) {
      const maxFear = Math.max(0, ...ticks.map((t) => t.signals.fear?.value ?? 0));
      const fled = ticks.some((t) => t.winner?.action.skill === "flee");
      return { maxFear, fled };
    },
    describeOff: (m) => `fear=${m.maxFear.toFixed(2)}, fled=${m.fled} (never learns threat)`,
    describeOn: (m) => `fear=${m.maxFear.toFixed(2)}, fled=${m.fled} (learned zombie harm!)`,
    verify: (off, on) => off.maxFear === 0 && !off.fled && on.maxFear >= 0.1 && on.fled,
  }),

  // 10. Cerebellum: Forward Movement Models & Mismatch (Ch. 09)
  defineABScene({
    id: "cerebellum",
    chapter: "Ch. 09",
    title: "Cerebellum: Forward Models",
    subtitle: "Calibrated hand-dig timing vs slowed-arm forward-model mismatch",
    watch: "OFF: slowed dig causes `mismatch=0`. ON: calibrates 4 fast dirt digs (~0.8s), then `mining_fatigue` slows the arm -> `mismatch` spikes!",
    camera: CLOSE_CAM,
    off: {
      label: "cerebellum forward models off",
      regions: withoutRegions("cerebellum", "instinct", "motor", "prefrontal"),
    },
    on: {
      label: "cerebellum forward models active",
      regions: withoutRegions("instinct", "motor", "prefrontal"),
    },
    base: {
      settings: { cerebellum: { trusted: 3 }, colliculus: { scanning: 0 } },
      focal: (t) => ({ label: "Mismatch %", value01: sigNum(t, "mismatch") }),
      hud: (t) => `mismatch ${sig(t, "mismatch")}  focus ${sig(t, "focus", 0.5)}  alarm ${sig(t, "alarm")}  │  ${winText(t)}`,
      async act(ctl, _mode, stage) {
        stage.say("1) Calibrating 4 fast dirt digs right in front of Tester's eyes...", "aqua");
        for (let i = 0; i < 4; i++) {
          rcon("setblock 62 151 40 dirt");
          await sleep(250);
          ctl.say("do break_block pos:62,151,40");
          await sleep(1650);
        }
        stage.say("2) Applying mining_fatigue -> slowed dig violates forward model, spiking `mismatch`!", "gold");
        rcon(`effect give ${DEMO_BOT} mining_fatigue 20 0 true`);
        rcon("setblock 62 151 40 dirt");
        await sleep(250);
        ctl.say("do break_block pos:62,151,40");
        await sleep(4800);
        rcon(`effect clear ${DEMO_BOT} mining_fatigue`);
        rcon("setblock 62 151 40 air");
      },
    },
    measure(ticks) {
      return {
        maxMismatch: Math.max(0, ...ticks.map((t) => t.signals.mismatch?.value ?? 0)),
      };
    },
    describeOff: (m) => `mismatch=${m.maxMismatch.toFixed(2)} (blind to motor error)`,
    describeOn: (m) => `mismatch=${m.maxMismatch.toFixed(2)} (forward-model error fired!)`,
    verify: (off, on) => off.maxMismatch === 0 && on.maxMismatch >= 0.4,
  }),

  // 11. Six-Layered Neocortex: Sensory, Motor & Expectations (Ch. 10)
  defineABScene({
    id: "neocortex",
    chapter: "Ch. 10",
    title: "Neocortex Ladder",
    subtitle: "Motor step execution + sensory broken-expectation surprise",
    watch: "OFF: never walks to chest (`steps=0`) & ignores its disappearance (`unexpected=0`). ON: `motor` walks to chest, then `sensory` spikes `unexpected=1.00`!",
    camera: CLOSE_CAM,
    off: {
      label: "motor & sensory neocortex off",
      regions: withoutRegions("motor", "sensory"),
      settings: { cortex: { motor: 0, sensory: 0 } },
    },
    base: {
      before: ["setblock 64 151 40 chest"],
      settings: { colliculus: { scanning: 0 } },
      plan: {
        goal: "Inspect the plaza chest",
        priority: 0.75,
        expect: [{ what: "sees chest" }],
        steps: [
          { text: "approach chest", skill: "go_to", target: "pos:64,151,40", doneWhen: "within 3 of chest" },
          { text: "stand by chest", skill: "idle" },
        ],
        reason: "demo",
      },
      focal: (t) => ({ label: "Unexpected %", value01: sigNum(t, "unexpected") }),
      hud: (t) => `step ${(t?.goal?.stepsDone ?? 0) + 1}/${t?.goal?.steps.length ?? 1}  unexpected ${sig(t, "unexpected")}  │  ${winText(t)}`,
      async act(_ctl, _mode, stage) {
        stage.say("1) Motor area executes Step 1 (`go_to` chest) in 1st-person POV...", "aqua");
        await sleep(5500);
        stage.say("2) Expected chest vanishes -> sensory area reports broken expectation!", "red");
        rcon("setblock 64 151 40 air");
        await sleep(3800);
      },
    },
    measure(ticks) {
      return {
        maxStep: Math.max(0, ...ticks.map((t) => t.goal?.stepsDone ?? 0)),
        maxUnexpected: Math.max(0, ...ticks.map((t) => t.signals.unexpected?.value ?? 0)),
      };
    },
    describeOff: (m) => `stepsDone=${m.maxStep}, unexpected=${m.maxUnexpected.toFixed(2)}`,
    describeOn: (m) => `stepsDone=${m.maxStep}, unexpected=${m.maxUnexpected.toFixed(2)}`,
    verify: (off, on) => off.maxStep === 0 && off.maxUnexpected === 0 && on.maxStep >= 1 && on.maxUnexpected >= 0.8,
  }),

  // 12. Insula & Anterior Cingulate Cortex (Ch. 11)
  defineABScene({
    id: "cingulate",
    chapter: "Ch. 11",
    title: "Insula & Cingulate Cortex",
    subtitle: "Embodied feelings + gathered trouble & cognitive control",
    watch: "OFF: broken chest + hurt yields no feeling (`control=0`). ON: `insula` feels `hungry, hurting` & `cingulate` spikes `control` (`try harder`) to wake re-planning!",
    camera: CLOSE_CAM,
    off: {
      label: "insula & cingulate lesioned",
      regions: withoutRegions("insula", "cingulate"),
      settings: { insula: { feeling: 0 }, cingulate: { gather: 0 } },
    },
    base: {
      before: ["setblock 64 151 40 chest"],
      plan: [
        {
          goal: "Guard the supply chest",
          priority: 0.95,
          expect: [{ what: "sees chest" }],
          steps: [{ text: "watch chest", skill: "idle", doneWhen: "within 1 of chest", giveUpWhen: "sees obsidian" }],
          reason: "plan 1",
        },
        {
          goal: "Recover and eat bread",
          priority: 0.9,
          steps: [{ text: "eat bread", skill: "eat", doneWhen: "carrying 0 bread" }],
          reason: "re-planned after cingulate wake",
        },
      ],
      focal: (t) => {
        const cin = t?.regions.find((r) => r.region === "cingulate")?.trace as { control?: number } | undefined;
        return { label: "Control %", value01: cin?.control ?? 0 };
      },
      hud: (t) => {
        const ins = t?.regions.find((r) => r.region === "insula")?.trace as { line?: string } | undefined;
        const cin = t?.regions.find((r) => r.region === "cingulate")?.trace as { trouble?: { level?: number }; control?: number; verdict?: string } | undefined;
        return `feeling: "${ins?.line ?? "none"}"  trouble ${(cin?.trouble?.level ?? 0).toFixed(2)}  control ${(cin?.control ?? 0).toFixed(2)} (${cin?.verdict ?? "off"})`;
      },
      async act(_ctl, _mode, stage) {
        rcon(`give ${DEMO_BOT} bread 2`);
        await sleep(1800);
        stage.say("Chest turns to obsidian + Tester hurt & hungry -> watch insula & cingulate `try harder`!", "gold");
        rcon(`effect give ${DEMO_BOT} hunger 30 255 true`);
        await sleep(1400);
        rcon(`effect clear ${DEMO_BOT} hunger`);
        rcon(`damage ${DEMO_BOT} 8`);
        rcon("setblock 64 151 40 obsidian");
        await sleep(5000);
        rcon("setblock 64 151 40 air");
      },
    },
    measure(ticks) {
      const hasFeeling = ticks.some((t) => {
        const ins = t.regions.find((r) => r.region === "insula")?.trace as { line?: string } | undefined;
        return Boolean(ins?.line && ins.line !== "steady");
      });
      const maxTrouble = Math.max(
        0,
        ...ticks.map((t) => ((t.regions.find((r) => r.region === "cingulate")?.trace as { trouble?: { level?: number } } | undefined)?.trouble?.level ?? 0)),
      );
      const maxControl = Math.max(
        0,
        ...ticks.map((t) => ((t.regions.find((r) => r.region === "cingulate")?.trace as { control?: number } | undefined)?.control ?? 0)),
      );
      return { hasFeeling, maxTrouble, maxControl };
    },
    describeOff: (m) => `feeling=${m.hasFeeling}, trouble=${m.maxTrouble.toFixed(2)}, control=${m.maxControl.toFixed(2)}`,
    describeOn: (m) => `feeling=${m.hasFeeling}, trouble=${m.maxTrouble.toFixed(2)}, control=${m.maxControl.toFixed(2)}`,
    verify: (off, on) => !off.hasFeeling && off.maxControl === 0 && on.hasFeeling && on.maxTrouble >= 0.5 && on.maxControl >= 0.4,
  }),

  // 13. Prefrontal & Frontopolar Cortex: Cognitive Branching & Prospective Memory (Ch. 12 & 13)
  defineABScene({
    id: "frontopolar",
    chapter: "Ch. 12–13",
    title: "Prefrontal & Frontopolar Cortex",
    subtitle: "Goal stack branching & paused prospective `ifThen` execution",
    watch: "OFF: ignores chicken while main goal is paused on stack. ON: `frontopolar` fires paused goal's `if chicken -> attack` mid-detour!",
    camera: CLOSE_CAM,
    off: {
      label: "frontopolar BA10 lesioned",
      regions: withoutRegions("frontopolar"),
      settings: { frontopolar: { branch: 0, prospective: 0, alternative: 0, arbitrate: 0 } },
    },
    base: {
      settings: { cortex: { stack: 1, worth: 1, check: 1, situation: 1 }, selection: { wait: 0 }, colliculus: { scanning: 0 } },
      plan: [
        {
          goal: "Hunt chicken for camp",
          priority: 0.95,
          watchFor: ["chicken"],
          ifThen: [{ when: "chicken", skill: "attack" }],
          expect: [{ what: "not sees bell" }],
          steps: [
            {
              text: "await chicken",
              skill: "idle",
              doneWhen: "carrying 1 chicken",
              giveUpWhen: "sees bell",
            },
          ],
          reason: "main goal",
        },
        {
          goal: "Detour: answer village bell",
          priority: 0.2,
          under: true,
          steps: [{ text: "stand watch by bell", skill: "idle", doneWhen: "time is night" }],
          reason: "detour stacked over main goal",
        },
      ],
      focal: (t) => ({ label: "Explore %", value01: sigNum(t, "explore") }),
      hud: (t) => `goal: "${t?.goal?.text ?? "…"}" (aside: ${t?.setAside?.length ?? 0})  explore ${sig(t, "explore")}  │  ${winText(t)}`,
      async act(_ctl, _mode, stage) {
        rcon(`give ${DEMO_BOT} iron_sword 1`);
        stage.say("1) Main goal 'Hunt chicken' active (with deferred `if chicken -> attack`)...", "aqua");
        await sleep(2000);
        stage.say("2) Village bell appears -> detours `under: true`, pausing 'Hunt chicken' on stack!", "gold");
        rcon("setblock 64 151 40 bell");
        await sleep(2500);
        stage.say("3) Glowing chicken appears ahead mid-detour -> frontopolar fires paused `attack`!", "green");
        rcon("summon chicken 62.5 151 40.5 {NoAI:1b,Glowing:1b}");
        await sleep(4500);
        rcon("kill @e[type=chicken]");
        rcon("fill 58 151 37 68 153 44 air");
      },
    },
    measure(ticks) {
      const stacked = ticks.some((t) => (t.setAside?.length ?? 0) > 0);
      const fpWon = ticks.some((t) => t.winner?.region === "frontopolar");
      return { stacked, fpWon };
    },
    describeOff: (m) => `stacked=${m.stacked}, frontopolar won=${m.fpWon}`,
    describeOn: (m) => `stacked=${m.stacked}, frontopolar won=${m.fpWon} (fired paused ifThen!)`,
    verify: (off, on) => !off.fpWon && on.stacked && on.fpWon,
  }),

  // 14. Temporoparietal Junction & Parochial Hearth: Joint Attention & We-Goals (Ch. 14)
  defineABScene({
    id: "tpj",
    chapter: "Ch. 14",
    title: "TPJ & Parochial Hearth",
    subtitle: "Oxytocin bonding, gaze-following joint attention & root-word we-goals",
    watch: "OFF: ignores companion Ada's gaze & speech (`oxytocin=0`, `joint_attention=0`). ON: follows Ada's gaze to campfire, boosts `oxytocin`, & forms `we-goal`!",
    camera: CLOSE_CAM,
    off: {
      label: "tpj & oxytocin lesioned",
      regions: withoutRegions("tpj", "oxytocin"),
      settings: { tpj: { enabled: 0 } },
    },
    base: {
      before: ["time set 13200", "setblock 64 151 40 campfire[lit=true]"],
      seedFiles: () => ({
        "bonds.json": {
          Ada: { trust: 0.78, familiarity: 0.85, reciprocity: 0.65, lastSeen: Date.now() },
        },
      }),
      focal: (t) => ({ label: "JointAttn %", value01: sigNum(t, "joint_attention") }),
      hud: (t) => {
        const tpjTr = t?.regions.find((r) => r.region === "tpj")?.trace as { sharedTarget?: string | null; jointGoal?: { topic: string; partner: string } | null; heard?: string[] } | undefined;
        return `oxytocin ${sig(t, "oxytocin")}  jointAttn ${sig(t, "joint_attention")}  we-goal: ${tpjTr?.jointGoal ? `${tpjTr.jointGoal.topic}(${tpjTr.jointGoal.partner})` : "none"}  │  ${winText(t)}`;
      },
      async act(_ctl, _mode, stage) {
        stage.say("Dusk campfire ahead + trusted campmate Ada joins beside the hearth...", "light_purple");
        await withCompanion("Ada", "63.5 151 42.2 145 12", async (ada) => {
          rcon("give Ada cooked_beef 3");
          ada.doSkill("gather_at_hearth");
          await sleep(2000);
          stage.say("Ada looks at campfire & calls 'fire' -> TPJ follows gaze & forms hearth we-goal!", "aqua");
          ada.doSkill("speak", "come_fire");
          await sleep(2500);
          stage.say("Ada offers cooked beef & says 'share food' -> oxytocin & reciprocity surge!", "green");
          ada.doSkill("share_food");
          await sleep(3500);
        });
        rcon("setblock 64 151 40 air");
        rcon("time set 1000");
      },
    },
    measure(ticks) {
      const maxOxytocin = Math.max(0, ...ticks.map((t) => t.signals.oxytocin?.value ?? 0));
      const maxJointAttn = Math.max(0, ...ticks.map((t) => t.signals.joint_attention?.value ?? 0));
      const formedWeGoal = ticks.some((t) => {
        const tpjTr = t.regions.find((r) => r.region === "tpj")?.trace as { jointGoal?: { topic: string; partner: string } | null } | undefined;
        return Boolean(tpjTr?.jointGoal);
      });
      return { maxOxytocin, maxJointAttn, formedWeGoal };
    },
    describeOff: (m) => `oxytocin=${m.maxOxytocin.toFixed(2)}, jointAttn=${m.maxJointAttn.toFixed(2)}, weGoal=${m.formedWeGoal}`,
    describeOn: (m) => `oxytocin=${m.maxOxytocin.toFixed(2)}, jointAttn=${m.maxJointAttn.toFixed(2)}, weGoal=${m.formedWeGoal}`,
    verify: (off, on) => off.maxOxytocin === 0 && off.maxJointAttn === 0 && !off.formedWeGoal && on.maxOxytocin > 0.2 && on.maxJointAttn >= 0.5 && on.formedWeGoal,
  }),

  // 15. Broca's & Wernicke's Language Areas: Comprehension, Word Grounding, Turn-Taking & Inner Speech (Ch. 15)
  defineABScene({
    id: "language",
    chapter: "Ch. 15",
    title: "Broca's & Wernicke's Areas",
    subtitle: "Semantic comprehension, word grounding, turn-taking & inner speech",
    watch: "OFF: deaf to speech & silent (`innerSpeech=none`, `comprehension=0`). ON: silent `innerSpeech` while alone, grounds Ada's 'gleaming_ore' -> `iron_ore`, & warns `danger zombie`!",
    camera: CLOSE_CAM,
    off: {
      label: "language areas lesioned",
      regions: withoutRegions("language"),
      settings: { language: NO_LANGUAGE },
    },
    base: {
      before: ["setblock 64 151 40 iron_ore"],
      settings: { defence: { freeze: 0 }, colliculus: { scanning: 0 } },
      plan: {
        goal: "Gather iron for camp",
        priority: 0.75,
        steps: [{ text: "spot iron ore", skill: "idle", doneWhen: "carrying 1 raw_iron" }],
        reason: "demo",
      },
      seedFiles: () => ({
        "bonds.json": {
          Ada: { trust: 0.82, familiarity: 0.85, reciprocity: 0.65, lastSeen: Date.now() },
        },
      }),
      focal: (t) => ({
        label: "Comprehension %",
        value01: Math.max(sigNum(t, "comprehension"), sigNum(t, "inner_speech")),
      }),
      hud: (t) => {
        const langTr = t?.regions.find((r) => r.region === "language")?.trace as
          | { innerSpeech?: string; utterance?: { text: string }; vocabularySize?: number }
          | undefined;
        return `comp ${sig(t, "comprehension")}  inner: "${langTr?.innerSpeech ?? "none"}"  vocab ${langTr?.vocabularySize ?? 0}  say: "${langTr?.utterance?.text ?? "-"}"  │  ${winText(t)}`;
      },
      async act(_ctl, _mode, stage) {
        stage.say("1) Alone with goal 'Gather iron for camp' -> silent inner speech, zero public chat!", "aqua");
        await sleep(2000);
        stage.say("2) Campmate Ada joins looking at iron_ore & chats 'Look, gleaming_ore here!'...", "light_purple");
        await withCompanion("Ada", "63.5 151 42.2 150 12", async (ada) => {
          ada.doSkill("look_at", "pos:64,151,40");
          await sleep(450);
          ada.doSkill("speak", "look_gleaming_ore_here");
          await sleep(2500);
          stage.say("3) Hostile zombie appears ahead -> Broca warns campmate Ada ('danger zombie ...')!", "red");
          rcon("summon zombie 63.5 151 39.5 {NoAI:1b,Glowing:1b,Silent:1b}");
          await sleep(3500);
        });
        rcon("kill @e[type=zombie]");
        rcon("setblock 64 151 40 air");
      },
    },
    measure(ticks) {
      type LangTrace = {
        peersInEarshot?: number;
        comprehended?: { referent?: string | null }[];
        innerSpeech?: string;
        utterance?: { text: string };
        vocabularySize?: number;
      };
      const traceOf = (t: LiveTick) => t.regions.find((r) => r.region === "language")?.trace as LangTrace | undefined;
      const spokeAt = (t: LiveTick) =>
        t.winner?.action.skill === "speak" ||
        t.alongside?.action.skill === "speak" ||
        Boolean(t.regions.find((r) => r.region === "language")?.proposals?.some((p) => p.action.skill === "speak"));

      const hasInnerSpeech = ticks.some((t) => Boolean(traceOf(t)?.innerSpeech));
      const spokeWhileAlone = ticks.some((t) => {
        const tr = traceOf(t);
        const peers = tr?.peersInEarshot ?? t.state.data.nearby?.players?.length ?? 0;
        return peers === 0 && spokeAt(t);
      });
      const comprehended = ticks.reduce((max, t) => Math.max(max, traceOf(t)?.comprehended?.length ?? 0), 0);
      const maxVocab = ticks.reduce((max, t) => Math.max(max, traceOf(t)?.vocabularySize ?? 0), 0);
      const spoke = ticks.some(spokeAt);
      return { hasInnerSpeech, spokeWhileAlone, comprehended, maxVocab, spoke };
    },
    describeOff: (m) => `innerSpeech=${m.hasInnerSpeech}, comprehended=${m.comprehended}, spoke=${m.spoke}`,
    describeOn: (m) => `innerSpeech=${m.hasInnerSpeech}, spokeAlone=${m.spokeWhileAlone}, comprehended=${m.comprehended} (vocab=${m.maxVocab}), spoke=${m.spoke}`,
    verify: (off, on) =>
      !off.hasInnerSpeech &&
      off.comprehended === 0 &&
      !off.spoke &&
      on.hasInnerSpeech &&
      !on.spokeWhileAlone &&
      on.comprehended > 0 &&
      on.spoke,
  }),
];
