#!/usr/bin/env node
// One-command launcher (`pnpm live`):
//   1. Starts Docker stack (`familiar-m6` Minecraft 1.21.11 server + `familiar-mc-cam` headless camera)
//   2. Waits until the Minecraft server is ready to accept logins
//   3. Builds TypeScript packages once (`tsc -b`)
//   4. Starts Familiar TV Broadcast Studio (`http://localhost:4321`) + spawns 2 AI agents (`Alpha` & `Beta`)
//   5. Cleanly saves & shuts down both agents and the broadcast server together on Ctrl+C ($0 background leak).

import { execFile, spawn } from "node:child_process";
import net from "node:net";
import { createInterface } from "node:readline";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

function parseBudget(flag, value) {
  if (!/^\d+(?::\d+){0,2}$/.test(value ?? "")) throw Error(`Expected ${flag} TOTAL[:PER_BOT[:PARALLEL]]`);
  const [total, perBot = total, parallel = 1] = value.split(":").map(Number);
  if (![total, perBot, parallel].every(Number.isSafeInteger) || parallel < 1) throw Error(`Invalid ${flag} limits`);
  return { total, perBot, parallel };
}

function parseArgs(argv) {
  const opts = {
    bots: ["Alpha", "Beta"],
    budgets: {},
    shared: false,
    groupPacing: false,
    track: process.env.FAMILIAR_TRACK || "staged",
    stage: Number(process.env.FAMILIAR_STAGE) || 3,
    engine: process.env.FAMILIAR_ENGINE || "local",
    planner: process.env.FAMILIAR_PLANNER || "openai",
    mcHost: process.env.MC_HOST || "localhost",
    mcPort: Number(process.env.MC_PORT) || 25565,
    mcContainer: process.env.MC_CONTAINER || "familiar-m6",
    broadcastPort: Number(process.env.BROADCAST_PORT) || 4321,
    skipDocker: false,
    reset: false,
    wipeBrains: false,
    seed: "",
    openBrowser: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--help" || a === "-h") opts.help = true;
    else if (a === "--group-pacing") opts.groupPacing = true;
    else if (a === "--shared-inference") opts.shared = true;
    else if (a === "--fast-budget" || a === "--planner-budget") {
      const lane = a === "--fast-budget" ? "fast" : "planner";
      if (opts.budgets[lane]) throw Error(`Duplicate ${a}`);
      opts.budgets[lane] = parseBudget(a, argv[++i]);
    } else if (a === "--bots" && argv[i + 1]) {
      opts.bots = argv[++i]
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (a === "--track" && argv[i + 1]) opts.track = argv[++i];
    else if (a === "--stage" && argv[i + 1]) opts.stage = Number(argv[++i]);
    else if (a === "--engine" && argv[i + 1]) opts.engine = argv[++i];
    else if (a === "--planner" && argv[i + 1]) opts.planner = argv[++i];
    else if (a === "--port" && argv[i + 1]) opts.broadcastPort = Number(argv[++i]);
    else if (a === "--mc-host" && argv[i + 1]) opts.mcHost = argv[++i];
    else if (a === "--mc-port" && argv[i + 1]) opts.mcPort = Number(argv[++i]);
    else if (a === "--seed" && argv[i + 1]) opts.seed = argv[++i];
    else if (a === "--reset") opts.reset = true;
    else if (a === "--wipe-brains") opts.wipeBrains = true;
    else if (a === "--skip-docker") opts.skipDocker = true;
    else if (a === "--open") opts.openBrowser = true;
    else if (a !== "--") throw Error(`Unknown or incomplete live option: ${a}`);
  }
  return opts;
}

function printHelp() {
  console.log(`Usage: pnpm live [options]

Options:
  --group-pacing          Slow decisions for quiet or distant bot groups
  --shared-inference      Share Jev and OpenAI workers across bots (8 parallel by default)
  --fast-budget TOTAL[:PER_BOT[:PARALLEL]]     Jev requests per launch
  --planner-budget TOTAL[:PER_BOT[:PARALLEL]]  OpenAI or Claude requests per launch
                          Limits are optional. PER_BOT defaults to TOTAL, PARALLEL to 1.
  --bots Alpha,Beta       Comma-separated bot names to spawn (default: Alpha,Beta)
  --track staged|emergent|base  Agent capability track (default: staged)
  --stage 1|2|3|4|5       Civilization stage when --track staged (default: 3)
  --engine local|jev|echo  Fast decisions (default: local reflexes and motor control)
  --planner openai|claude|echo  Prefrontal planner (default: openai)
  --port 4321             Broadcast UI HTTP port (default: 4321)
  --mc-host localhost     Minecraft server host (default: localhost)
  --mc-port 25565         Minecraft server port (default: 25565)
  --reset                 Wipe world & generate fresh Easy-mode camp with 2 beds
  --seed <seed>           Optional world seed when used with --reset
  --wipe-brains           With --reset, also wipe persisted bot memories/skills
  --open                  Open http://localhost:4321 in default browser
  --skip-docker           Skip running scripts/docker-stack.sh up
  -h, --help              Show this help
`);
}

function runInherited(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: "inherit" });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} ${args.join(" ")} exited with code ${code}`));
    });
  });
}

function checkTcpOpen(host, port, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const sock = net.createConnection({ host, port });
    const done = (ok) => {
      sock.destroy();
      resolve(ok);
    };
    sock.setTimeout(timeoutMs);
    sock.once("connect", () => done(true));
    sock.once("timeout", () => done(false));
    sock.once("error", () => done(false));
  });
}

async function waitForMinecraftReady({ mcHost, mcPort, mcContainer, skipDocker }, maxWaitMs = 90_000) {
  const deadline = Date.now() + maxWaitMs;
  process.stdout.write(`Waiting for Minecraft server (${mcHost}:${mcPort}) to be ready...`);
  while (Date.now() < deadline) {
    const tcpOk = await checkTcpOpen(mcHost, mcPort);
    if (tcpOk) {
      if (skipDocker) {
        process.stdout.write(" ready!\n");
        return;
      }
      try {
        await execFileAsync("docker", ["exec", mcContainer, "rcon-cli", "list"], { timeout: 4000 });
        process.stdout.write(" ready!\n");
        return;
      } catch {
        // RCON still booting while world loads
      }
    }
    process.stdout.write(".");
    await new Promise((r) => setTimeout(r, 2000));
  }
  process.stdout.write("\n");
  throw new Error(`Timed out waiting for Minecraft server on ${mcHost}:${mcPort}`);
}

const COLORS = ["\x1b[35m", "\x1b[36m", "\x1b[32m", "\x1b[33m"];
const RESET = "\x1b[0m";

function pipePrefixed(stream, tag, color) {
  if (!stream) return;
  const rl = createInterface({ input: stream });
  rl.on("line", (line) => {
    console.log(`${color}[${tag}]${RESET} ${line}`);
  });
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  const providers = {};
  if (opts.shared) {
    try { process.loadEnvFile(); } catch (err) { if (err.code !== "ENOENT") throw err; }
    if (opts.engine === "jev") providers.fast = {
      url: (process.env.TYPESAFE_BASE_URL || "https://api.typesafe.ai").replace(/\/+$/, "") + "/v1/systemone",
      key: process.env.TYPESAFE_API_KEY,
    };
    if (opts.planner === "openai") providers.planner = {
      url: (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "") + "/chat/completions",
      key: process.env.OPENAI_API_KEY,
    };
    for (const [lane, provider] of Object.entries(providers)) {
      if (!provider.key) throw Error("Missing API key for " + lane);
      opts.budgets[lane] ??= { total: Number.MAX_SAFE_INTEGER, perBot: Number.MAX_SAFE_INTEGER, parallel: 8 };
    }
  }
  if ((opts.groupPacing || Object.keys(opts.budgets).length) && new Set(opts.bots.map(b => b.toLowerCase())).size !== opts.bots.length)
    throw Error("Coordinated bots need distinct names");

  // 1. Setup Docker stack (Minecraft 1.21.11 server + headless camera)
  if (!opts.skipDocker) {
    const stackAction = opts.reset ? "reset" : "up";
    const stackArgs = ["scripts/docker-stack.sh", stackAction];
    if (opts.reset && opts.seed) stackArgs.push("--seed", opts.seed);
    if (opts.reset && opts.wipeBrains) stackArgs.push("--wipe-brains");
    console.log(
      opts.reset
        ? "==> [1/4] Resetting Minecraft world (Easy mode, 2 beds + chest) & starting Docker stack..."
        : "==> [1/4] Starting Docker stack (Minecraft 1.21.11 Easy mode + headless camera)...",
    );
    await runInherited("bash", stackArgs);
  }

  // 2. Build workspace packages once
  console.log("==> [2/4] Building TypeScript workspace...");
  await runInherited("pnpm", ["build"]);

  // 3. Wait for Minecraft server to accept logins
  console.log("==> [3/4] Checking Minecraft server readiness...");
  await waitForMinecraftReady(opts);

  // 4. Launch Broadcast Studio + AI Agents
  const trackLabel = opts.track === "staged" ? `staged:stage-${opts.stage}` : opts.track;
  console.log(
    `==> [4/4] Starting Broadcast (http://localhost:${opts.broadcastPort}) + ${opts.bots.length} AI agent(s): ${opts.bots.join(", ")} (${trackLabel}, ${opts.engine}/${opts.planner})`,
  );

  // Record only launch settings we know. A reused world can have an unknown seed.
  const revision = await execFileAsync("git", ["rev-parse", "HEAD"]).then(({ stdout }) => stdout.trim(), () => "");
  const dirty = await execFileAsync("git", ["status", "--porcelain"]).then(({ stdout }) => String(Boolean(stdout)), () => "");
  const { RequestPool } = await import("../apps/run-bot/dist/request-budget.js");
  const { InferencePool } = await import("../apps/run-bot/dist/inference-pool.js");
  const pools = Object.entries(opts.budgets).map(([lane, limits]) => {
    const pool = new RequestPool(lane, limits);
    return providers[lane] ? new InferencePool(pool, providers[lane]) : pool;
  });
  const { GroupClock } = await import("../apps/run-bot/dist/group-clock.js");
  const groups = opts.groupPacing ? new GroupClock() : null;
  const children = [];
  let shuttingDown = false;

  function spawnManaged(tag, color, args, budgeted = false) {
    const env = { ...process.env };
    if (opts.shared) {
      delete env.TYPESAFE_API_KEY;
      delete env.OPENAI_API_KEY;
    }
    const proc = spawn(process.execPath, opts.shared ? args : ["--env-file-if-exists=.env", ...args], {
      env: {
        ...env,
        FAMILIAR_GROUP_MEMBERS: groups && budgeted ? JSON.stringify(opts.bots) : "",
        FAMILIAR_SHARED_INFERENCE: opts.shared && budgeted ? "1" : "0",
        FAMILIAR_BUDGET_LANES: budgeted ? Object.keys(opts.budgets).join(",") : "",
        FAMILIAR_RUN_REVISION: revision, FAMILIAR_RUN_DIRTY: dirty,
        FAMILIAR_RUN_TRACK: trackLabel, FAMILIAR_RUN_POPULATION: String(opts.bots.length),
        FAMILIAR_RUN_SEED: !opts.skipDocker && opts.reset ? opts.seed : "",
      },
      stdio: budgeted ? ["ignore", "pipe", "pipe", "ipc"] : ["ignore", "pipe", "pipe"],
    });
    if (budgeted) groups?.attach(proc, tag);
    if (budgeted) for (const pool of pools) pool.attach(proc, tag);
    pipePrefixed(proc.stdout, tag, color);
    pipePrefixed(proc.stderr, tag, color);
    proc.on("exit", (code, sig) => {
      if (!shuttingDown) {
        console.log(`${color}[${tag}]${RESET} exited (${sig || `code ${code ?? 0}`})`);
      }
    });
    children.push({ tag, proc });
    return proc;
  }

  async function shutdown(reason) {
    if (shuttingDown) return;
    shuttingDown = true;
    for (const pool of pools) pool.close();
    console.log(`\nStopping broadcast and AI agents (${reason})...`);
    for (const { proc } of children) {
      if (proc.exitCode === null && !proc.killed) {
        proc.kill("SIGINT");
      }
    }
    await Promise.race([
      Promise.all(
        children.map(
          ({ proc }) =>
            new Promise((resolve) => {
              if (proc.exitCode !== null) resolve();
              else proc.once("exit", resolve);
            }),
        ),
      ),
      new Promise((r) => setTimeout(r, 6000)),
    ]);
    for (const { proc } of children) {
      if (proc.exitCode === null) proc.kill("SIGKILL");
    }
    for (const pool of pools) console.log("[budget]", JSON.stringify(pool.report()));
    console.log("All agents and broadcast stopped cleanly ($0 active LLM spend).");
    process.exit(0);
  }

  process.once("SIGINT", () => void shutdown("Ctrl+C"));
  process.once("SIGTERM", () => void shutdown("SIGTERM"));

  // Start Broadcast Studio
  spawnManaged("TV", "\x1b[31m", [
    "apps/broadcast/dist/cli.js",
    "--port",
    String(opts.broadcastPort),
    "--mc-host",
    opts.mcHost,
    "--mc-port",
    String(opts.mcPort),
  ]);

  if (opts.openBrowser && process.platform === "darwin") {
    setTimeout(() => {
      spawn("open", [`http://localhost:${opts.broadcastPort}`], { stdio: "ignore" }).unref();
    }, 1200);
  }

  // Spawn each AI agent with a 2.5s stagger so base/bed claims deduplicate cleanly
  for (let i = 0; i < opts.bots.length; i++) {
    if (i > 0) await new Promise((r) => setTimeout(r, 2500));
    if (shuttingDown) break;
    const botName = opts.bots[i];
    const color = COLORS[i % COLORS.length];
    const entryArgs =
      opts.track === "emergent"
        ? ["tracks/emergent/dist/cli.js"]
        : opts.track === "base"
          ? ["apps/run-bot/dist/index.js"]
          : ["tracks/staged/dist/cli.js", "--stage", String(opts.stage)];
    spawnManaged(botName, color, [
      ...entryArgs,
      "--host",
      opts.mcHost,
      "--port",
      String(opts.mcPort),
      "--name",
      botName,
      "--engine",
      opts.engine,
      "--planner",
      opts.planner,
    ], pools.length > 0 || !!groups);
  }

  console.log(`\nLive at http://localhost:${opts.broadcastPort} — press Ctrl+C to stop broadcast & all agents.\n`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
