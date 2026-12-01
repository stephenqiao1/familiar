// Spawns the real Familiar bot process for one brain-region showcase run, locks the viewer into
// Tester's 1st-person POV (`/spectate`), streams live TickLog telemetry to Bossbars + Scoreboard + Actionbar,
// and orchestrates paired Lesion OFF vs Intact ON A/B verification.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { Stage } from "../demo/stage.ts";
import { freshPlaza, rcon, sleep } from "../demo/plaza.ts";
import type { NeuralHud } from "./hud.ts";

export const DEMO_BOT = "Tester";
export const PLAZA_START = "60.5 151 40.5 -90 0";

/** Every region in `createBrain` — pass `withoutRegions(...)` in A/B lesion experiments to remove only target region(s). */
export const ALL_BRAIN_REGIONS = [
  "reflex",
  "cerebellum",
  "medulla",
  "hypothalamus",
  "brainstem",
  "reticular",
  "colliculus",
  "acetylcholine",
  "dopamine",
  "noradrenaline",
  "hippocampus",
  "amygdala",
  "insula",
  "oxytocin",
  "language",
  "tpj",
  "prefrontal",
  "thalamus",
  "sensory",
  "striatum",
  "motor",
  "cingulate",
  "frontopolar",
  "instinct",
  "serotonin",
] as const;

export function withoutRegions(...omitted: string[]): string[] {
  const omitSet = new Set(omitted);
  return ALL_BRAIN_REGIONS.filter((r) => !omitSet.has(r));
}

export interface LiveTick {
  tick: number;
  timestamp: number;
  state: {
    data: {
      self: {
        health: number;
        food: number;
        air: number;
        position: { x: number; y: number; z: number };
        gaze?: { id: string | null; yaw: number; pitch?: number };
        locomotion: { moving: boolean; gait: string; stuck: boolean };
      };
      defence?: { choice: { mode: string; stage?: string } };
      social?: { line?: string; sharedTarget?: string; jointGoal?: { partner: string; topic: string } };
      language?: { line?: string; innerSpeech?: string; heard?: string[]; utterance?: string };
      nearby?: { players?: { id: string; name?: string; dist: number }[] };
    };
  };
  attended?: { id?: string; kind: string; bearing: string; elevation?: number } | null;
  winner: { region: string; urgency: number; action: { skill?: string; target?: string }; reason: string } | null;
  alongside?: { region: string; action: { skill?: string; target?: string } } | null;
  goal: { text: string; stepsDone: number; steps: string[] } | null;
  setAside?: { text: string; stepsDone: number; steps: string[] }[];
  goalEvents?: { what: string; goal: string; why: string }[];
  signals: Record<string, { value: number }>;
  regions: { region: string; proposals?: { action: { skill?: string; target?: string }; urgency: number; reason: string }[]; trace?: Record<string, unknown> }[];
}

export interface RunContext {
  stage: Stage;
  hud: NeuralHud;
  onlyOn: boolean;
}

export interface ABOutcome {
  passed: boolean;
  offSummary?: string;
  onSummary: string;
  summary: string;
  offTicks: LiveTick[];
  onTicks: LiveTick[];
}

export interface RegionScene {
  id: string;
  chapter: string;
  title: string;
  subtitle: string;
  watch: string;
  camera: string;
  run(ctx: RunContext): Promise<ABOutcome>;
}

export interface SceneRunOptions {
  jev?: boolean;
  regions?: string[];
  plan?: unknown;
  choices?: { when: string; choose: string }[];
  settings?: Record<string, unknown>;
  seedFiles?: Record<string, unknown> | (() => Record<string, unknown>);
  keepData?: boolean;
  before?: string[];
  start?: string;
  focal?(tick: LiveTick | null): { label: string; value01: number } | undefined;
  hud(tick: LiveTick | null): string;
  act(ctl: { say(cmd: string): void; latest(): LiveTick | null; ticks(): LiveTick[] }): Promise<void>;
}

export const sig = (t: LiveTick | null, name: string, fallback = 0) => (t?.signals[name]?.value ?? fallback).toFixed(2);
export const sigNum = (t: LiveTick | null, name: string, fallback = 0) => t?.signals[name]?.value ?? fallback;
export const winText = (t: LiveTick | null) =>
  t?.winner ? `${t.winner.action.skill ?? "act"} ← ${t.winner.region} (${t.winner.urgency.toFixed(2)})` : "idle";

/** Spawns a second Familiar bot (`Ada`) in manual mode on localhost:25565 for multi-agent social scenes. */
export async function withCompanion(
  name: string,
  at: string,
  fn: (companion: { doSkill(skill: string, target?: string): void }) => Promise<void>,
): Promise<void> {
  const child = spawn(
    "node",
    [
      "--env-file-if-exists=.env",
      "apps/run-bot/dist/index.js",
      "--engine",
      "echo",
      "--planner",
      "echo",
      "--regions",
      "reflex",
      "--manual",
      "--name",
      name,
    ],
    { stdio: ["pipe", "pipe", "pipe"] },
  );
  let out = "";
  let exited = false;
  let ready = false;
  child.stdout.on("data", (d: Buffer) => {
    out += d.toString("utf8");
    if (out.includes("Logging to ")) ready = true;
  });
  child.stderr.on("data", (d: Buffer) => {
    out += d.toString("utf8");
  });
  child.once("exit", () => {
    exited = true;
  });

  const t0 = Date.now();
  while (!ready && !exited && Date.now() - t0 < 20_000) await sleep(200);
  if (!ready || exited) {
    throw new Error(`Companion ${name} failed to start:\n${out.slice(-500)}`);
  }

  try {
    rcon(`gamemode survival ${name}`);
    rcon(`clear ${name}`);
    rcon(`tp ${name} ${at}`);
    rcon(`effect give ${name} glowing 600 0 true`);
    await sleep(500);
    await fn({
      doSkill(skill, target) {
        child.stdin.write(`do ${skill}${target ? ` ${target}` : ""}\n`);
      },
    });
  } finally {
    child.stdin.end();
    child.kill("SIGINT");
    const killer = setTimeout(() => {
      if (!exited) child.kill("SIGKILL");
    }, 5000);
    if (!exited) await new Promise<void>((resolve) => child.once("exit", () => resolve()));
    clearTimeout(killer);
  }
}

export async function runRegionTrial(ctx: RunContext, fallbackCamera: string, opts: SceneRunOptions): Promise<LiveTick[]> {
  await freshPlaza();
  for (const cmd of opts.before ?? []) rcon(cmd);
  if (!opts.keepData) rmSync(`data/${DEMO_BOT}`, { recursive: true, force: true });
  if (opts.seedFiles) {
    mkdirSync(`data/${DEMO_BOT}`, { recursive: true });
    const resolved = typeof opts.seedFiles === "function" ? opts.seedFiles() : opts.seedFiles;
    for (const [file, data] of Object.entries(resolved)) {
      writeFileSync(`data/${DEMO_BOT}/${file}`, JSON.stringify(data, null, 2));
    }
  }

  const env = { ...process.env };
  if (opts.settings) {
    mkdirSync("logs", { recursive: true });
    env.FAMILIAR_BOTS_FILE = "logs/region-demo-bots.json";
    writeFileSync(env.FAMILIAR_BOTS_FILE, JSON.stringify({ [DEMO_BOT]: opts.settings }, null, 2));
  }

  const cliArgs = [
    "--env-file-if-exists=.env",
    "apps/run-bot/dist/index.js",
    "--engine",
    opts.jev ? "jev" : "echo",
    ...(opts.choices ? ["--choices", JSON.stringify(opts.choices)] : []),
    "--planner",
    "echo",
    ...(opts.plan ? ["--plan", JSON.stringify(opts.plan)] : []),
    ...(opts.regions ? ["--regions", opts.regions.join(",")] : []),
    "--manual",
    "--name",
    DEMO_BOT,
  ];

  const child = spawn("node", cliArgs, { stdio: ["pipe", "pipe", "pipe"], env });
  let output = "";
  let exited = false;
  let logFile: string | null = null;
  child.stdout.on("data", (d: Buffer) => {
    output += d.toString("utf8");
    if (!logFile) {
      const m = /Logging to (\S+)/.exec(output);
      if (m?.[1]) logFile = m[1];
    }
  });
  child.stderr.on("data", (d: Buffer) => {
    output += d.toString("utf8");
  });
  child.once("exit", () => {
    exited = true;
  });

  const waitStart = Date.now();
  while (!logFile && !exited && Date.now() - waitStart < 25_000) await sleep(200);
  if (exited || !logFile) {
    throw new Error(`Demo bot exited before starting:\n${output.slice(-600)}`);
  }

  for (const cmd of [
    `gamemode survival ${DEMO_BOT}`,
    `clear ${DEMO_BOT}`,
    `effect clear ${DEMO_BOT}`,
    `effect give ${DEMO_BOT} instant_health 1 10 true`,
    `effect give ${DEMO_BOT} saturation 1 10 true`,
    `tp ${DEMO_BOT} ${opts.start ?? PLAZA_START}`,
    `effect give ${DEMO_BOT} glowing 600 0 true`,
  ]) {
    rcon(cmd);
  }

  // Lock viewer directly inside Tester's 1st-person POV!
  await sleep(350);
  const stopPov = ctx.hud.lockPov(DEMO_BOT);

  const parsedTicks: LiveTick[] = [];
  let readLines = 0;
  const pollLog = () => {
    if (!logFile || !existsSync(logFile)) return;
    const lines = readFileSync(logFile, "utf8").trim().split("\n").filter(Boolean);
    for (let i = readLines; i < lines.length; i++) {
      try {
        parsedTicks.push(JSON.parse(lines[i]!) as LiveTick);
      } catch {
        return;
      }
      readLines = i + 1;
    }
    const latest = parsedTicks.at(-1) ?? null;
    ctx.hud.updateTick(latest, opts.focal?.(latest));
  };
  const poller = setInterval(pollLog, 200);
  const stopHud = ctx.stage.readout(() => opts.hud(parsedTicks.at(-1) ?? null));

  await sleep(1400);
  try {
    await opts.act({
      say: (cmd) => void child.stdin.write(`${cmd}\n`),
      latest: () => parsedTicks.at(-1) ?? null,
      ticks: () => parsedTicks,
    });
  } finally {
    clearInterval(poller);
    stopHud();
    stopPov();
    ctx.hud.unlockPov(fallbackCamera);
    child.stdin.end();
    child.kill("SIGINT");
    const killer = setTimeout(() => {
      if (!exited) child.kill("SIGKILL");
    }, 6000);
    if (!exited) await new Promise<void>((resolve) => child.once("exit", () => resolve()));
    clearTimeout(killer);
    pollLog();
  }
  return parsedTicks;
}

export interface ABSceneSpec<M> {
  id: string;
  chapter: string;
  title: string;
  subtitle: string;
  watch: string;
  camera: string;
  /** Shared trial setup (world prep, plans, HUD, and scripted stimulus). */
  base: Omit<SceneRunOptions, "act"> & {
    act(ctl: { say(cmd: string): void; latest(): LiveTick | null; ticks(): LiveTick[] }, mode: "off" | "on", stage: Stage): Promise<void>;
  };
  /** Lesion configuration for Part A (regions list and/or bots.json overrides). */
  off: { label: string; regions?: string[]; settings?: Record<string, unknown> };
  /** Intact configuration for Part B (optional overrides; defaults to full intact brain). */
  on?: { label?: string; regions?: string[]; settings?: Record<string, unknown> };
  measure(ticks: LiveTick[]): M;
  describeOff(m: M): string;
  describeOn(m: M): string;
  verify(off: M, on: M): boolean;
}

export function defineABScene<M>(spec: ABSceneSpec<M>): RegionScene {
  return {
    id: spec.id,
    chapter: spec.chapter,
    title: spec.title,
    subtitle: spec.subtitle,
    watch: spec.watch,
    camera: spec.camera,
    async run(ctx) {
      let offTicks: LiveTick[] = [];
      let offMetrics: M | null = null;
      let offSummary: string | undefined;

      if (!ctx.onlyOn) {
        ctx.hud.setPhase(`[A · LESIONED OFF] ${spec.chapter}: ${spec.title} (${spec.off.label})`, "off", 0.45);
        ctx.stage.title(`Part A — OFF`, `${spec.title} lesioned (${spec.off.label})`, "red");
        ctx.stage.say(`  ▶ Part A [LESIONED OFF]: ${spec.off.label}`, "red");
        offTicks = await runRegionTrial(ctx, spec.camera, {
          ...spec.base,
          ...(spec.off.regions ? { regions: spec.off.regions } : {}),
          settings: { ...(spec.base.settings ?? {}), ...(spec.off.settings ?? {}) },
          hud: (t) => `[OFF] ${spec.base.hud(t)}`,
          act: (ctl) => spec.base.act(ctl, "off", ctx.stage),
        });
        offMetrics = spec.measure(offTicks);
        offSummary = spec.describeOff(offMetrics);
        ctx.stage.say(`    ↳ OFF result: ${offSummary}`, "gray");
        console.log(`    [A · OFF] ${offSummary} (${offTicks.length} ticks)`);
        await sleep(900);
      }

      ctx.hud.setPhase(`[B · INTACT ON] ${spec.chapter}: ${spec.title} (${spec.on?.label ?? "full region active"})`, "on", 1);
      ctx.stage.title(`Part B — ON`, `${spec.title} intact`, "green");
      ctx.stage.say(`  ▶ Part B [INTACT ON]: ${spec.on?.label ?? "full region active"}`, "green");
      const onTicks = await runRegionTrial(ctx, spec.camera, {
        ...spec.base,
        ...(spec.on?.regions ? { regions: spec.on.regions } : {}),
        settings: { ...(spec.base.settings ?? {}), ...(spec.on?.settings ?? {}) },
        hud: (t) => `[ON]  ${spec.base.hud(t)}`,
        act: (ctl) => spec.base.act(ctl, "on", ctx.stage),
      });
      const onMetrics = spec.measure(onTicks);
      const onSummary = spec.describeOn(onMetrics);
      console.log(`    [B · ON ] ${onSummary} (${onTicks.length} ticks)`);

      const passed = offMetrics ? spec.verify(offMetrics, onMetrics) : true;
      const summary = offSummary ? `OFF: ${offSummary}  →  ON: ${onSummary}` : onSummary;
      ctx.hud.setPhase(`${passed ? "✓ A/B VERIFIED" : "✗ A/B MISMATCH"} · ${spec.title}`, passed ? "on" : "off", 1);
      return { passed, ...(offSummary ? { offSummary } : {}), onSummary, summary, offTicks, onTicks };
    },
  };
}
