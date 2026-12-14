// Extensive 1st-person AI POV live testing & MP4 recording of all 15 brain regions in Familiar,
// running paired Lesion OFF vs Intact ON A/B experiments with live Bossbar + Scoreboard telemetry.
//
// Usage:
//   pnpm region-demo                                                    list all 15 brain-region A/B tests
//   pnpm region-demo all --no-pause --record logs/brain-pov-ab.mp4      record all 15 A/B POV tests to MP4
//   pnpm region-demo colliculus cerebellum frontopolar tpj language --no-pause  run selected regions in 1st-person POV
//   pnpm region-demo all --headless                                     run automated headless A/B verification
//   pnpm region-demo all --only-on --third-person                       optional intact-only or balcony camera flags
import { createInterface } from "node:readline/promises";
import { createStage, findViewer, send, type Stage } from "./demo/stage.ts";
import { rcon, sleep, tearDown } from "./primitive-check/world.ts";
import { createNeuralHud } from "./region-demo/hud.ts";
import { startRecording, type Recorder } from "./region-demo/recorder.ts";
import type { ABOutcome, RegionScene } from "./region-demo/runner.ts";
import { corticalScenes } from "./region-demo/scenes-cortical.ts";
import { subcorticalScenes } from "./region-demo/scenes-subcortical.ts";

const SCENES: RegionScene[] = [...subcorticalScenes, ...corticalScenes];

const args = process.argv.slice(2);
const hasFlag = (flag: string) => args.includes(flag);
function valueAfter(flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx < 0) return undefined;
  const next = args[idx + 1];
  return next && !next.startsWith("--") ? next : undefined;
}

const viewerArg = valueAfter("--viewer");
const screenArg = valueAfter("--screen");
const recordDir = valueAfter("--record-dir");
const wantsRecord = hasFlag("--record");
const recordFile = wantsRecord ? (valueAfter("--record") ?? `logs/brain-pov-ab-${Date.now()}.mp4`) : undefined;
const headless = hasFlag("--headless");
const onlyOn = hasFlag("--only-on");
const firstPerson = !hasFlag("--third-person");

const consumedValues = new Set([viewerArg, screenArg, recordDir, valueAfter("--record")].filter((v): v is string => v !== undefined));
const requested = args.filter((a) => !a.startsWith("--") && !consumedValues.has(a));

if (requested.length === 0) {
  console.log("1st-Person AI POV A/B Live Testing of all 15 Brain Regions in Familiar.\n");
  console.log("Usage:");
  console.log("  pnpm region-demo all --no-pause --record logs/brain-pov-ab.mp4");
  console.log("  pnpm region-demo <region ...> [--record [file.mp4]] [--screen <idx>] [--viewer <name>] [--only-on] [--third-person] [--headless] [--no-pause]\n");
  const idWidth = Math.max(...SCENES.map((s) => s.id.length));
  for (const s of SCENES) {
    console.log(`  ${s.id.padEnd(idWidth)}  [${s.chapter}] ${s.title} — ${s.subtitle}`);
    console.log(`  ${" ".repeat(idWidth)}  ${s.watch}\n`);
  }
  process.exit(0);
}

const selected = requested.includes("all") ? SCENES : requested.map((id) => SCENES.find((s) => s.id === id) ?? id);
const unknown = selected.filter((s): s is string => typeof s === "string");
if (unknown.length > 0) {
  console.error(`Unknown scene(s): ${unknown.join(", ")}.\nAvailable: ${SCENES.map((s) => s.id).join(", ")}, or all.`);
  process.exit(1);
}

const ping = rcon("list");
if (ping.startsWith("rcon failed:")) {
  const container = process.env.MC_CONTAINER ?? "familiar-m6";
  console.error(`Cannot reach Minecraft server container "${container}" over RCON.\nStart it first with:\n  docker start ${container}`);
  process.exit(1);
}

const viewer = headless ? "headless" : await findViewer(viewerArg);
console.log(`${headless ? "Running headless A/B suite" : `Connected to viewer "${viewer}" (${firstPerson ? "1st-person AI POV" : "3rd-person balcony"})`}. Running ${selected.length} brain-region test(s)...`);

let recorder: Recorder | null = null;
if (recordFile) {
  recorder = startRecording(recordFile, screenArg);
  await sleep(1500);
}

const stage: Stage = headless
  ? { viewer: "headless", camera() {}, title() {}, say() {}, readout: () => () => {}, glow: (who) => send(`effect give ${who} glowing 600 0 true`), leave() {} }
  : createStage(viewer);
const hud = createNeuralHud(viewer, firstPerson);
const rl = createInterface({ input: process.stdin, output: process.stdout });
const results: { scene: RegionScene; outcome?: ABOutcome; error?: string }[] = [];
let failed = false;

try {
  for (const [idx, scene] of (selected as RegionScene[]).entries()) {
    const globalNum = String(SCENES.indexOf(scene) + 1).padStart(2, "0");
    let clipRecorder: Recorder | null = null;
    if (recordDir) {
      clipRecorder = startRecording(`${recordDir}/${globalNum}-${scene.id}.mp4`, screenArg);
      await sleep(900);
    }
    console.log(`\n[${idx + 1}/${selected.length}] ${scene.chapter} · ${scene.title} (${scene.id})`);
    console.log(`    watch: ${scene.watch}`);
    stage.camera(scene.camera);
    hud.setPhase(`${scene.chapter}: ${scene.title} — ${scene.subtitle}`, "summary", 0);
    stage.title(scene.chapter, `${scene.title} · ${scene.subtitle}`, "gold");
    stage.say(`━━━ ${scene.chapter}: ${scene.title} (${scene.subtitle}) ━━━`, "gold");
    stage.say(scene.watch, "white");
    if (!headless) await sleep(2600);

    try {
      const outcome = await scene.run({ stage, hud, onlyOn });
      results.push({ scene, outcome });
      if (!outcome.passed) failed = true;
      const badge = outcome.passed ? "✓ A/B PASS" : "✗ A/B FAIL";
      stage.title(badge, `${scene.title} · ${outcome.onSummary}`, outcome.passed ? "green" : "red");
      stage.say(`${badge} ${scene.title} — ${outcome.summary}`, outcome.passed ? "green" : "red");
      console.log(`    ${badge} ${outcome.summary}`);
    } catch (err) {
      failed = true;
      const msg = err instanceof Error ? err.message : String(err);
      results.push({ scene, error: msg });
      stage.title("Scene Error", scene.title, "red");
      stage.say(`✗ ${scene.title} failed: ${msg}`, "red");
      console.error(`    ✗ ${err instanceof Error ? err.stack : msg}`);
    }

    if (idx < selected.length - 1 && !hasFlag("--no-pause") && !headless) {
      await rl.question("    Press Enter for the next brain region... ");
    } else if (!headless) {
      await sleep(2400);
    }
    if (clipRecorder) {
      await sleep(400);
      await clipRecorder.stop();
      await sleep(1200);
    }
  }
} finally {
  rl.close();
  hud.cleanup();
  tearDown();
  stage.leave();
  if (recorder) {
    await sleep(800);
    await recorder.stop();
  }
}

console.log("\n━━━ BRAIN REGION A/B VERIFICATION SUMMARY ━━━");
for (const r of results) {
  if (r.error) {
    console.log(`  ✗ ${r.scene.id.padEnd(15)} ERROR: ${r.error}`);
  } else if (r.outcome) {
    console.log(`  ${r.outcome.passed ? "✓" : "✗"} ${r.scene.id.padEnd(15)} ${r.outcome.summary}`);
  }
}

process.exit(failed ? 1 : 0);
