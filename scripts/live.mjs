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

function parseArgs(argv) {
  const opts = {
    bots: ["Alpha", "Beta"],
    track: process.env.FAMILIAR_TRACK || "staged",
    stage: Number(process.env.FAMILIAR_STAGE) || 3,
    engine: process.env.FAMILIAR_ENGINE || "jev",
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
    else if (a === "--bots" && argv[i + 1]) {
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
  }
  return opts;
}

function printHelp() {
  console.log(`Usage: pnpm live [options]

Options:
  --bots Alpha,Beta       Comma-separated bot names to spawn (default: Alpha,Beta)
  --track staged|emergent|base  Agent capability track (default: staged)
  --stage 1|2|3|4|5       Civilization stage when --track staged (default: 3)
  --engine jev|echo       Instinct engine (default: jev)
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

  const children = [];
  let shuttingDown = false;

  function spawnManaged(tag, color, args) {
    const proc = spawn(process.execPath, ["--env-file-if-exists=.env", ...args], {
      stdio: ["ignore", "pipe", "pipe"],
    });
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
    ]);
  }

  console.log(`\nLive at http://localhost:${opts.broadcastPort} — press Ctrl+C to stop broadcast & all agents.\n`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
