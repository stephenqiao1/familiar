// Scenes 1–7: Paired Lesion OFF vs Intact ON A/B 1st-person POV live experiments for
// Neuromodulators, Spinal/Hard Reflexes, Medulla, Brainstem/PAG Defence, Hypothalamus,
// Superior Colliculus, and Thalamus.
//
// Note on coordinates: PLAZA_START = "60.5 151 40.5 -90 0" faces East (+X), so (64..68, 151, 40.5)
// is directly center-screen in Tester's 1st-person POV, Z < 40.5 is left (North), and Z > 40.5 is right (South).
import { OVERVIEW } from "../demo/types.ts";
import { rcon, sleep } from "../demo/plaza.ts";
import { DEMO_BOT, defineABScene, sig, sigNum, winText, withoutRegions, type RegionScene } from "./runner.ts";

const CLOSE_CAM = "60.5 157 48.5 180 32";
const HELMET = `{IsBaby:0b,PersistenceRequired:1b,Glowing:1b,equipment:{head:{id:"minecraft:leather_helmet",count:1}}}`;

export const subcorticalScenes: RegionScene[] = [
  // 1. Neuromodulators (Ch. 02)
  defineABScene({
    id: "neuromodulators",
    chapter: "Ch. 02",
    title: "Neuromodulators",
    subtitle: "Dopamine · Serotonin · Noradrenaline · Acetylcholine",
    watch: "OFF: flat dials when eating or hurt. ON: eating bread fires dopamine reward + patience; sudden hit spikes alarm & focus!",
    camera: CLOSE_CAM,
    off: {
      label: "neuromodulators lesioned",
      regions: withoutRegions("dopamine", "serotonin", "noradrenaline", "acetylcholine", "oxytocin"),
    },
    base: {
      before: ["setblock 64 151 40 cake"],
      choices: [{ when: "carrying 1 bread", choose: "eat" }],
      focal: (t) => ({ label: "Reward %", value01: sigNum(t, "reward") }),
      hud: (t) => `DA ${sig(t, "dopamine", 0.5)}  reward ${sig(t, "reward")}  alarm ${sig(t, "alarm")}  focus ${sig(t, "focus", 0.5)}  │  ${winText(t)}`,
      async act(_ctl, _mode, stage) {
        rcon(`effect give ${DEMO_BOT} hunger 4 45 true`);
        await sleep(2200);
        rcon(`effect clear ${DEMO_BOT} hunger`);
        rcon(`give ${DEMO_BOT} bread 2`);
        stage.say("Fed bread while hungry -> watch Dopamine reward & Patience!", "aqua");
        await sleep(4800);
        stage.say("Sudden hit ahead -> watch Noradrenaline alarm & Acetylcholine focus!", "gold");
        rcon(`summon firework_rocket 63.5 152 40.5 {LifeTime:0}`);
        rcon(`damage ${DEMO_BOT} 6`);
        await sleep(3800);
        rcon("setblock 64 151 40 air");
      },
    },
    measure(ticks) {
      return {
        maxReward: Math.max(0, ...ticks.map((t) => t.signals.reward?.value ?? 0)),
        maxAlarm: Math.max(0, ...ticks.map((t) => t.signals.alarm?.value ?? 0)),
      };
    },
    describeOff: (m) => `reward=${m.maxReward.toFixed(2)}, alarm=${m.maxAlarm.toFixed(2)} (chemically flat)`,
    describeOn: (m) => `reward=${m.maxReward.toFixed(2)}, alarm=${m.maxAlarm.toFixed(2)} (bursts active)`,
    verify: (off, on) => off.maxReward === 0 && off.maxAlarm === 0 && on.maxReward > 0 && on.maxAlarm > 0.2,
  }),

  // 2. Spinal Cord & Protective Reflexes (Ch. 03a)
  defineABScene({
    id: "reflex",
    chapter: "Ch. 03a",
    title: "Spinal Cord & Reflexes",
    subtitle: "Hard life-saving rules (urgency 1.00) & hazard withdrawal",
    watch: "OFF: stands burning in fire (0 escapes). ON: hard reflex `in_lava_or_fire` (1.00) leaps clear immediately!",
    camera: CLOSE_CAM,
    off: {
      label: "reflexes lesioned",
      regions: withoutRegions("reflex"),
    },
    base: {
      before: ["setblock 64 151 39 magma_block", "setblock 64 151 41 magma_block"],
      focal: (t) => ({ label: "Reflex %", value01: sigNum(t, "reflex") }),
      hud: (t) => `HP ${Math.round(t?.state.data.self.health ?? 20)}/20  hurt ${sig(t, "hurt")}  reflex ${sig(t, "reflex")}  │  ${winText(t)}`,
      async act(_ctl, _mode, stage) {
        stage.say("Igniting fire under Tester -> watch 1st-person escape reflex!", "red");
        rcon("fill 60 151 40 61 151 40 fire");
        await sleep(4500);
        rcon("fill 55 151 37 66 152 43 air");
        rcon(`effect give ${DEMO_BOT} fire_resistance 3 1 true`);
        await sleep(1200);
      },
    },
    measure(ticks) {
      const escapes = ticks.filter((t) => t.winner?.region === "reflex" && t.winner.action.skill === "escape_hazard").length;
      const minHp = Math.min(20, ...ticks.map((t) => t.state.data.self.health));
      return { escapes, minHp };
    },
    describeOff: (m) => `escapes=${m.escapes}, HP fell to ${Math.round(m.minHp)}/20`,
    describeOn: (m) => `escapes=${m.escapes} (urgency 1.00), HP=${Math.round(m.minHp)}/20`,
    verify: (off, on) => off.escapes === 0 && on.escapes >= 1,
  }),

  // 3. Medulla: Vanilla Vital Signs & Body Upkeep (Ch. 03b)
  defineABScene({
    id: "medulla",
    chapter: "Ch. 03b",
    title: "Medulla: Body Upkeep",
    subtitle: "Vanilla vitals (hurt, hunger, air, sick), milk cure & eat-to-heal",
    watch: "OFF: ignores poison & low health (`urge=0`). ON: `medulla` drinks milk (`cure`) and eats steak (`eat_to_heal`) to mend!",
    camera: CLOSE_CAM,
    off: {
      label: "medulla lesioned",
      regions: withoutRegions("medulla"),
    },
    base: {
      before: ["setblock 64 151 40 smoker[facing=west,lit=true]"],
      focal: (t) => ({ label: "Urge %", value01: sigNum(t, "urge") }),
      hud: (t) => `HP ${Math.round(t?.state.data.self.health ?? 20)}/20  hurt ${sig(t, "hurt")}  sick ${sig(t, "sick")}  urge ${sig(t, "urge")}  │  ${winText(t)}`,
      async act(_ctl, _mode, stage) {
        rcon(`give ${DEMO_BOT} milk_bucket 1`);
        rcon(`give ${DEMO_BOT} cooked_beef 2`);
        rcon(`effect give ${DEMO_BOT} hunger 2 50 true`);
        await sleep(2200);
        rcon(`effect clear ${DEMO_BOT} hunger`);
        stage.say("Poisoned + hurt (12/20 HP, food < 18) -> watch medulla cure & eat_to_heal!", "gold");
        rcon(`damage ${DEMO_BOT} 8`);
        rcon(`effect give ${DEMO_BOT} poison 8 0 true`);
        await sleep(7500);
        rcon("setblock 64 151 40 air");
      },
    },
    measure(ticks) {
      const upkeepWins = ticks.filter((t) => t.winner?.region === "medulla").length;
      const maxUrge = Math.max(0, ...ticks.map((t) => t.signals.urge?.value ?? 0));
      const maxHurt = Math.max(0, ...ticks.map((t) => t.signals.hurt?.value ?? 0));
      return { upkeepWins, maxUrge, maxHurt };
    },
    describeOff: (m) => `medulla wins=${m.upkeepWins}, urge=${m.maxUrge.toFixed(2)}, hurt=${m.maxHurt.toFixed(2)}`,
    describeOn: (m) => `medulla wins=${m.upkeepWins}, urge=${m.maxUrge.toFixed(2)}, hurt=${m.maxHurt.toFixed(2)}`,
    verify: (off, on) => off.upkeepWins === 0 && off.maxUrge === 0 && on.upkeepWins >= 1 && on.maxUrge >= 0.45,
  }),

  // 4. Brainstem: Startle, PAG Defence & Reticular Arousal (Ch. 03c)
  defineABScene({
    id: "brainstem",
    chapter: "Ch. 03c",
    title: "Brainstem & PAG Defence",
    subtitle: "Acoustic startle, threat stages, flight distance & analgesia",
    watch: "OFF: deaf to blast & stands still as zombie closes in. ON: startles at blast, then PAG `defence` sizes up zombie and flees!",
    camera: OVERVIEW,
    off: {
      label: "brainstem & PAG defence off",
      regions: withoutRegions("brainstem", "reticular", "reflex"),
      settings: { defence: { innateThreats: [], learnThreats: 0 } },
    },
    base: {
      focal: (t) => ({ label: "Threat %", value01: sigNum(t, "threat") }),
      hud: (t) => `startle ${sig(t, "startle")}  threat ${sig(t, "threat")}  analgesia ${sig(t, "analgesia")}  │  ${winText(t)}`,
      async act(_ctl, _mode, stage) {
        rcon(`effect give ${DEMO_BOT} resistance 20 1 true`);
        stage.say("1) Blast behind Tester -> watch acoustic startle!", "gold");
        rcon(`execute at ${DEMO_BOT} run playsound minecraft:entity.generic.explode master @a ~-2 ~ ~ 2 1`);
        rcon("summon firework_rocket 58.5 152 40.5 {LifeTime:0}");
        await sleep(2800);
        stage.say("2) Armored zombie 5.5m ahead -> watch PAG flight distance & flee!", "red");
        rcon("difficulty easy");
        rcon(`summon zombie 66.0 151 40.5 ${HELMET}`);
        await sleep(6500);
        rcon("kill @e[type=zombie]");
      },
    },
    measure(ticks) {
      const fled = ticks.some((t) => t.winner?.action.skill === "flee");
      const maxThreat = Math.max(0, ...ticks.map((t) => t.signals.threat?.value ?? 0));
      const maxStartle = Math.max(0, ...ticks.map((t) => t.signals.startle?.value ?? 0));
      return { fled, maxThreat, maxStartle };
    },
    describeOff: (m) => `fled=${m.fled}, threat=${m.maxThreat.toFixed(2)}, startle=${m.maxStartle.toFixed(2)}`,
    describeOn: (m) => `fled=${m.fled}, threat=${m.maxThreat.toFixed(2)}, startle=${m.maxStartle.toFixed(2)}`,
    verify: (off, on) => !off.fled && off.maxThreat === 0 && on.fled && on.maxThreat >= 0.5,
  }),

  // 5. Hypothalamus: Unified Drives, Dusk Clock & Stress (Ch. 04)
  defineABScene({
    id: "hypothalamus",
    chapter: "Ch. 04",
    title: "Hypothalamus: Drives & Clock",
    subtitle: "Anticipatory dusk look-ahead, unmet needs & allostatic stress",
    watch: "OFF: dusk & dark night cause zero `unmet` or `stress`. ON: dusk projects `night_light` ahead of time, building `unmet` & `stress`!",
    camera: OVERVIEW,
    off: {
      label: "hypothalamus lesioned",
      regions: withoutRegions("hypothalamus"),
    },
    base: {
      focal: (t) => ({ label: "Unmet %", value01: sigNum(t, "unmet") }),
      hud: (t) => `unmet ${sig(t, "unmet")}  desperate ${sig(t, "desperate")}  stress ${sig(t, "stress")}  │  ${winText(t)}`,
      async act(_ctl, _mode, stage) {
        stage.say("Dusk (12500) + hungry with no torches -> watch anticipatory unmet & stress!", "gold");
        rcon("time set 12500");
        rcon(`effect give ${DEMO_BOT} hunger 3 45 true`);
        await sleep(3800);
        rcon(`effect clear ${DEMO_BOT} hunger`);
        stage.say("Nightfall (14500) in darkness -> allostatic stress climbs!", "red");
        rcon("time set 14500");
        await sleep(4800);
        rcon("time set 1000");
      },
    },
    measure(ticks) {
      return {
        maxUnmet: Math.max(0, ...ticks.map((t) => t.signals.unmet?.value ?? 0)),
        maxStress: Math.max(0, ...ticks.map((t) => t.signals.stress?.value ?? 0)),
      };
    },
    describeOff: (m) => `unmet=${m.maxUnmet.toFixed(2)}, stress=${m.maxStress.toFixed(2)}`,
    describeOn: (m) => `unmet=${m.maxUnmet.toFixed(2)}, stress=${m.maxStress.toFixed(2)}`,
    verify: (off, on) => off.maxUnmet === 0 && off.maxStress === 0 && on.maxUnmet > 0.2 && on.maxStress > 0.01,
  }),

  // 6. Superior Colliculus: Salience Map & Gaze (Ch. 05)
  defineABScene({
    id: "colliculus",
    chapter: "Ch. 05",
    title: "Superior Colliculus",
    subtitle: "Physical salience map, 1st-person head orienting & sky elevation",
    watch: "OFF: camera stares straight ahead, blind to peripheral targets. ON: 1st-person POV snaps left (sheep) → right (villager) → sky (allay)!",
    camera: CLOSE_CAM,
    off: {
      label: "colliculus lesioned",
      regions: withoutRegions("colliculus"),
    },
    base: {
      focal: (t) => ({ label: "Orienting %", value01: sigNum(t, "orienting") }),
      hud: (t) =>
        `attended: ${t?.attended ? `${t.attended.kind} (${t.attended.bearing})` : "none"}  orienting ${sig(t, "orienting")}  │  head: ${t?.alongside?.action.skill ?? (t?.winner?.action.skill === "look_at" ? "look_at" : "steady")}`,
      async act(_ctl, _mode, stage) {
        await sleep(1000);
        stage.say("1) Glowing sheep appears LEFT (north) -> watch 1st-person gaze snap!", "aqua");
        rcon("summon sheep 63.5 151 37.0 {NoAI:1b,Glowing:1b}");
        await sleep(3200);
        stage.say("2) Villager appears RIGHT (south) -> camera swings across!", "gold");
        rcon("summon villager 63.5 151 44.0 {NoAI:1b,Glowing:1b}");
        await sleep(3200);
        stage.say("3) Allay appears OVERHEAD -> elevation pitches camera into the sky!", "green");
        rcon("summon allay 63.5 154.5 40.5 {NoAI:1b,Glowing:1b}");
        await sleep(3200);
        rcon("kill @e[type=!player,x=62,y=151,z=40,distance=..25]");
      },
    },
    measure(ticks) {
      const looks = ticks.filter((t) => t.winner?.action.skill === "look_at" || t.alongside?.action.skill === "look_at").length;
      const maxOrienting = Math.max(0, ...ticks.map((t) => t.signals.orienting?.value ?? 0));
      return { looks, maxOrienting };
    },
    describeOff: (m) => `gaze looks=${m.looks}, orienting=${m.maxOrienting.toFixed(2)} (fixed stare)`,
    describeOn: (m) => `gaze looks=${m.looks}, orienting=${m.maxOrienting.toFixed(2)} (snapped to targets)`,
    verify: (off, on) => off.looks === 0 && on.looks >= 2 && on.maxOrienting > 0.2,
  }),

  // 7. Thalamus: Attention Gateway & Burst (Ch. 06)
  defineABScene({
    id: "thalamus",
    chapter: "Ch. 06",
    title: "Thalamus: Attention Filter",
    subtitle: "Channel gating, size budgets & watched-target thalamic burst",
    watch: "OFF: raw unfiltered crowd & `burst=0`. ON: compresses 10 distractor pigs into budget and fires `burst` when watched chest appears!",
    camera: OVERVIEW,
    off: {
      label: "thalamus gate off",
      regions: withoutRegions("thalamus"),
      settings: { thalamus: { gate: 0 } },
    },
    base: {
      plan: { goal: "Spot the supply chest", steps: ["wait for chest"], watchFor: ["chest"], reason: "demo" },
      focal: (t) => ({ label: "Burst %", value01: sigNum(t, "burst") }),
      hud: (t) => {
        const tr = t?.regions.find((r) => r.region === "thalamus")?.trace as { fullSize?: number; views?: { instinct?: { size?: number } } } | undefined;
        return `raw ${tr?.fullSize ?? 0}B → view ${tr?.views?.instinct?.size ?? 0}B  burst ${sig(t, "burst")}  │  ${winText(t)}`;
      },
      async act(_ctl, _mode, stage) {
        stage.say("Spawning 10 distractor pigs ahead -> watch thalamus compress view!", "aqua");
        for (let i = 0; i < 10; i++) {
          const z = 36 + i * 0.9;
          rcon(`summon pig 65.5 151 ${z.toFixed(1)} {NoAI:1b}`);
        }
        await sleep(3800);
        stage.say("Placing watched `chest` center-screen -> thalamic `burst` wakes deciders!", "gold");
        rcon("setblock 63 151 40 chest");
        await sleep(3800);
        rcon("setblock 63 151 40 air");
        rcon("kill @e[type=pig]");
      },
    },
    measure(ticks) {
      const maxBurst = Math.max(0, ...ticks.map((t) => t.signals.burst?.value ?? 0));
      const trimmed = ticks.some((t) => {
        const tr = t.regions.find((r) => r.region === "thalamus")?.trace as { fullSize?: number; views?: { instinct?: { size?: number } } } | undefined;
        return (tr?.fullSize ?? 0) > 0 && (tr?.views?.instinct?.size ?? Infinity) < (tr?.fullSize ?? 0);
      });
      return { maxBurst, trimmed };
    },
    describeOff: (m) => `trimmed=${m.trimmed}, burst=${m.maxBurst.toFixed(2)}`,
    describeOn: (m) => `trimmed=${m.trimmed}, burst=${m.maxBurst.toFixed(2)}`,
    verify: (off, on) => off.maxBurst === 0 && !off.trimmed && on.maxBurst >= 0.5 && on.trimmed,
  }),
];
