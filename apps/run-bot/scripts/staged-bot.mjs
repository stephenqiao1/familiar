// Shared experiment launcher and matching request audit.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { prepareComparison } from "./model-shortlist.ts";
import { readReplay } from "./read-replay.ts";
import { wait } from "./staged-world.mjs";

// One fresh snapshot for the whole matched panel, outside the timed sessions.
export async function trialDirectory(name, paid, models = ["jev", "gpt41"]) {
  const root = mkdtempSync(join(tmpdir(), "familiar-" + name + "-"));
  if (paid) await prepareComparison(models, root);
  return root;
}

export function launchTrialBot(d, self, port, { seed, paid, launch, plannerModel = "gpt-4.1-mini", local = false, shared = false, population = 1, group, choices = ["idle"], emergent = false, personal = false, communityDay = false, gameplay = false, plannerOnly = false }) {
  const limit = communityDay || gameplay ? 210000 : 90000;
  const cli = resolve(emergent ? "tracks/emergent/dist/cli.js" : "tracks/staged/dist/cli.js");
  const env = {
    HOME: process.env.HOME, PATH: process.env.PATH, FAMILIAR_TRACE_BOTS: "*", FAMILIAR_SKIP_COMMITTED: "0",
    FAMILIAR_RUN_SEED: String(seed),
    ...(emergent ? { FAMILIAR_PRIVATE_WORDS: personal ? "1" : "0", TRIAL_PLANNER_CAP: "15" }
      : { FAMILIAR_KEEP: "8:spruce_log", FAMILIAR_RUN_TRACK: "staged:stage-3" }),
    FAMILIAR_RUN_POPULATION: String(population), TRIAL_END: String(launch + limit),
    ...(communityDay && { TRIAL_COMMUNITY_DAY: "1" }),
    ...(gameplay && { TRIAL_GAMEPLAY: "1" }),
  };
  if (group) env.FAMILIAR_GROUP_MEMBERS = JSON.stringify(group);
  const args = [cli, ...(emergent ? [] : ["--stage", "3"]), "--host", "127.0.0.1", "--port", port, "--name", self];
  if (plannerOnly) {
    // Keep observations, memory, plan execution and feasibility checks. Only
    // the planner supplies goals and actions for this experimental control.
    assert.ok(gameplay && local);
    args.push("--regions", "cerebellum,noradrenaline,hippocampus,amygdala,insula,oxytocin,thalamus,sensory,motor,cingulate,serotonin,prefrontal");
  }
  if (local) {
    assert.ok(!shared);
    args.push("--engine", "local", "--planner", paid ? "openai" : "echo");
    if (gameplay && !paid) {
      // Reproduce an intention with no executable next step. The bot must
      // still restore its own reserve using only what it observes.
      args.push("--plan", JSON.stringify({ goal: "Stay near camp", steps: [{ text: "Keep supplies available" }] }));
    }
    if (paid) {
      // Exercise the production planner default with no fast credential.
      env.OPENAI_API_KEY = process.env.OPENAI_API_KEY;
      args.unshift("--import", join(import.meta.dirname, "experience-meter.mjs"));
    }
  } else if (shared) {
    Object.assign(env, { FAMILIAR_SHARED_INFERENCE: "1", FAMILIAR_OPENAI_MODEL: plannerModel });
    args.push("--engine", "jev", "--planner", "openai");
  } else if (paid) {
    Object.assign(env, { TYPESAFE_API_KEY: process.env.TYPESAFE_API_KEY, OPENAI_API_KEY: process.env.OPENAI_API_KEY,
      FAMILIAR_OPENAI_MODEL: plannerModel });
    args.unshift("--import", join(import.meta.dirname, "experience-meter.mjs"));
    args.push("--engine", "jev", "--planner", "openai");
  } else args.push("--engine", "echo", "--planner", "echo", "--choices", JSON.stringify(choices.map(choose => ({ when: "time is day", choose }))));
  const bot = spawn(process.execPath, args, { cwd: d, env, stdio: ["ignore", "pipe", "pipe", shared || group ? "ipc" : "ignore"] });
  // Node can lose the final IPC close notification when a paced bot
  // disconnects during shutdown. Exit still follows the bot's file flush.
  const exit = once(bot, "exit");
  const timeout = setTimeout(() => bot.kill("SIGKILL"), Math.max(0, launch + limit - Date.now()));
  let output = "";
  for (const s of [bot.stdout, bot.stderr]) s.on("data", chunk => { output += chunk; });
  async function ready() {
    for (let n = 0; !readdirSync(join(d, "logs")).length; n++) {
      assert.ok(n < 200 && bot.exitCode === null, "Startup failed in " + d);
      await wait(100);
    }
  }
  async function stop(graceMs = 7000) {
    bot.kill("SIGINT");
    const force = setTimeout(() => bot.kill("SIGKILL"), graceMs);
    await exit;
    clearTimeout(force);
    clearTimeout(timeout);
    writeFileSync(join(d, "console.txt"), output);
  }
  return { bot, ready, stop };
}

export function paidUsage(dir, launch, { restOnly = false, plannerCap = 8, communityDay = false, gameplay = false, plannerModel = "gpt-4.1-mini" } = {}) {
  const records = readReplay(join(dir, "usage.jsonl"));
  assert.ok(!records.some(r => r.blocked));
  const requests = records.filter(r => r.start);
  assert.equal(new Set(requests.map(r => r.key)).size, requests.length);
  assert.ok(requests.every(r => r.start >= launch && r.start < launch + (communityDay || gameplay ? 210000 : 90000)));
  const provider = (host, cap) => {
    const calls = requests.filter(r => r.key.startsWith("https://" + host + "/"));
    // Some menus contain only rest for the entire trial. Accept zero fast
    // calls only when the caller checked every traced instinct decision.
    if (!calls.length && restOnly && host === "api.typesafe.ai")
      return { calls: 0, missing: 0, model: "", input: 0, output: 0, cached: 0 };
    assert.ok(calls.length > 0 && calls.length <= cap);
    const responses = calls.map(c => records.find(r => r.key === c.key && r.status));
    const ok = responses.filter(r => r?.status === 200 && Number.isFinite(r.input));
    assert.ok(ok.length);
    const sum = field => ok.reduce((n, r) => n + (r[field] ?? 0), 0);
    return { calls: calls.length, missing: calls.length - ok.length, model: [...new Set(ok.map(r => r.model))].join("|"),
      input: sum("input"), output: sum("output"), cached: sum("cached"), written: sum("written") };
  };
  const j = provider("api.typesafe.ai", communityDay || gameplay ? 550 : 240), o = provider("api.openai.com", gameplay ? 100 : communityDay ? 32 : plannerCap);
  assert.equal(j.calls + o.calls, requests.length);
  assert.ok(o.model.split("|").every(m => m === plannerModel || m.startsWith(plannerModel + "-")));
  // Independent short-context estimates for these two trial arms. Never use a local rate override.
  assert.ok(["gpt-4.1-mini", "gpt-6-luna"].includes(plannerModel));
  if (plannerModel === "gpt-6-luna") {
    assert.ok(records.every(r => !r.key.startsWith("https://api.openai.com/") || !r.input || r.input <= 272000));
  }
  const planner = plannerModel === "gpt-6-luna"
    ? (o.input - o.cached - o.written) * 0.10 + o.cached * 0.01 + o.written * 0.125 + o.output * 0.50
    : (o.input - o.cached) * 0.40 + o.cached * 0.10 + o.output * 1.60;
  const usd = (j.input * 0.042 + planner) / 1e6;
  return { jev: j.calls, jevModel: j.model, jevIn: j.input, jevOut: j.output, jevMissing: j.missing,
    openai: o.calls, plannerModel: o.model, plannerIn: o.input, cached: o.cached, plannerOut: o.output,
    plannerMissing: o.missing, usd: usd.toFixed(8) };
}
