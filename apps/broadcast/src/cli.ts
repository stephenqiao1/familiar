// CLI entry for Familiar Live Broadcast Studio (`pnpm broadcast [--port 4321]`)
import { pathToFileURL } from "node:url";
import { startBroadcastServer } from "./server.js";

function parseArgs(argv: string[]): { port?: number; host?: string; mcHost?: string; mcPort?: number } {
  const out: { port?: number; host?: string; mcHost?: string; mcPort?: number } = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--port" && argv[i + 1]) out.port = Number(argv[++i]);
    else if (a === "--host" && argv[i + 1]) out.host = argv[++i]!;
    else if (a === "--mc-host" && argv[i + 1]) out.mcHost = argv[++i]!;
    else if (a === "--mc-port" && argv[i + 1]) out.mcPort = Number(argv[++i]);
  }
  return out;
}

export async function runBroadcastCli(argv: string[] = process.argv.slice(2)): Promise<void> {
  const opts = parseArgs(argv);
  const running = await startBroadcastServer(opts);
  console.log(`\n🔴 Familiar TV — Live AI Civilization Broadcast Studio`);
  console.log(`   Watch live in browser: ${running.url}`);
  console.log(`   Minecraft target:      ${opts.mcHost ?? "localhost"}:${opts.mcPort ?? 25565}\n`);

  const shutdown = async () => {
    console.log("\nShutting down Familiar TV broadcast studio...");
    await running.close();
    process.exit(0);
  };
  process.once("SIGINT", () => void shutdown());
  process.once("SIGTERM", () => void shutdown());
}

const isDirect =
  typeof process.argv[1] === "string" && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirect) {
  runBroadcastCli().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
