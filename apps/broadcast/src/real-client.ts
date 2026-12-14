// Manages the invisible headless Docker Minecraft 1.21.11 client (`familiar-mc-cam`)
// and proxies its low-latency MJPEG stream (`/stream.mjpeg`, `/frame.jpg`, `/health`)
// into the `@familiar/broadcast` HTTP server.

import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { get as httpGet, type ServerResponse } from "node:http";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { discoverMinecraftJarPath } from "./jar-assets.js";

const execFileAsync = promisify(execFile);

export interface RealClientStatus {
  available: boolean;
  containerRunning: boolean;
  mcAlive: boolean;
  inWorld: boolean;
  frameSeq: number;
  streamPort: number;
  error?: string;
}

export interface RealMinecraftBridge {
  getStatus(): Promise<RealClientStatus>;
  ensureStarted(): Promise<RealClientStatus>;
  proxySnapshot(res: ServerResponse): void;
  proxyMjpegStream(res: ServerResponse): void;
  close(): void;
}

function resolveHostMinecraftDir(): string | null {
  const jar = discoverMinecraftJarPath();
  if (jar) {
    // `<mcRoot>/versions/1.21.11/1.21.11.jar` -> `<mcRoot>`
    return dirname(dirname(dirname(jar)));
  }
  const macDefault = join(homedir(), "Library/Application Support/minecraft");
  if (existsSync(macDefault)) return macDefault;
  const linuxDefault = join(homedir(), ".minecraft");
  if (existsSync(linuxDefault)) return linuxDefault;
  return null;
}

export function createRealMinecraftBridge(options: {
  enabled: boolean;
  containerName?: string;
  imageName?: string;
  streamPort?: number;
  mcPort?: number;
}): RealMinecraftBridge {
  const containerName = options.containerName ?? "familiar-mc-cam";
  const imageName = options.imageName ?? "familiar-mc-cam:latest";
  const streamPort = options.streamPort ?? (Number(process.env.MC_CAM_STREAM_PORT) || 4322);
  const mcPort = options.mcPort ?? (Number(process.env.MC_PORT) || 25565);

  let startingPromise: Promise<RealClientStatus> | null = null;
  const activeStreamResponses = new Set<ServerResponse>();

  async function fetchCamHealth(): Promise<{ mcAlive: boolean; inWorld: boolean; frameSeq: number } | null> {
    return new Promise((resolve) => {
      const req = httpGet(`http://127.0.0.1:${streamPort}/health`, { timeout: 900 }, (up) => {
        if (up.statusCode !== 200) {
          up.resume();
          resolve(null);
          return;
        }
        const chunks: Buffer[] = [];
        up.on("data", (c: Buffer) => chunks.push(c));
        up.on("end", () => {
          try {
            const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
              mcAlive?: boolean;
              inWorld?: boolean;
              frameSeq?: number;
            };
            resolve({
              mcAlive: Boolean(parsed.mcAlive),
              inWorld: Boolean(parsed.inWorld),
              frameSeq: Number(parsed.frameSeq ?? 0),
            });
          } catch {
            resolve(null);
          }
        });
      });
      req.on("error", () => resolve(null));
      req.on("timeout", () => {
        req.destroy();
        resolve(null);
      });
    });
  }

  async function getStatus(): Promise<RealClientStatus> {
    if (!options.enabled) {
      return {
        available: false,
        containerRunning: false,
        mcAlive: false,
        inWorld: false,
        frameSeq: 0,
        streamPort,
      };
    }

    const health = await fetchCamHealth();
    if (health) {
      return {
        available: true,
        containerRunning: true,
        mcAlive: health.mcAlive,
        inWorld: health.inWorld,
        frameSeq: health.frameSeq,
        streamPort,
      };
    }

    try {
      const { stdout } = await execFileAsync("docker", ["images", "-q", imageName]);
      const hasImage = Boolean(stdout.trim());
      return {
        available: hasImage && Boolean(resolveHostMinecraftDir()),
        containerRunning: false,
        mcAlive: false,
        inWorld: false,
        frameSeq: 0,
        streamPort,
      };
    } catch {
      return {
        available: false,
        containerRunning: false,
        mcAlive: false,
        inWorld: false,
        frameSeq: 0,
        streamPort,
      };
    }
  }

  async function ensureStarted(): Promise<RealClientStatus> {
    if (!options.enabled) return getStatus();
    const cur = await getStatus();
    if (cur.containerRunning) return cur;
    if (startingPromise) return startingPromise;

    startingPromise = (async () => {
      try {
        const mcDir = resolveHostMinecraftDir();
        if (!mcDir) {
          return { ...cur, available: false, error: "Local Minecraft directory not found." };
        }
        const { stdout: imgOut } = await execFileAsync("docker", ["images", "-q", imageName]);
        if (!imgOut.trim()) {
          return { ...cur, available: false, error: `Docker image ${imageName} is not built yet.` };
        }

        // Auto-size heap & threads based on Docker VM memory + CPU cores
        let vmMemBytes = 8 * 1024 * 1024 * 1024;
        let vmCpus = 10;
        try {
          const { stdout: infoOut } = await execFileAsync("docker", [
            "info",
            "--format",
            "{{.MemTotal}} {{.NCPU}}",
          ]);
          const [mStr, cStr] = infoOut.trim().split(/\s+/);
          if (Number(mStr) > 0) vmMemBytes = Number(mStr);
          if (Number(cStr) > 0) vmCpus = Number(cStr);
        } catch {}

        const heap = process.env.MC_CAM_HEAP || (vmMemBytes >= 11.5 * 1024 ** 3 ? "4G" : "3G");
        const lpThreads = process.env.LP_NUM_THREADS || String(Math.max(4, Math.min(12, vmCpus - 2)));

        // If `familiar-m6` is on Docker bridge, connect directly to its container IP to bypass macOS NAT overhead!
        let targetMcAddr = `host.docker.internal:${mcPort}`;
        try {
          const { stdout: ipOut } = await execFileAsync("docker", [
            "inspect",
            "-f",
            "{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}",
            process.env.MC_CONTAINER || "familiar-m6",
          ]);
          const containerIp = ipOut.trim();
          if (containerIp) targetMcAddr = `${containerIp}:25565`;
        } catch {}

        // Clean up any stopped container with the same name
        await execFileAsync("docker", ["rm", "-f", containerName]).catch(() => {});

        await execFileAsync("docker", [
          "run",
          "-d",
          "--rm",
          "--name",
          containerName,
          "--cpus",
          String(Math.max(4, vmCpus - 1)),
          "--shm-size=1g",
          "-p",
          `127.0.0.1:${streamPort}:8090`,
          "-v",
          `${mcDir}:/mc-host:ro`,
          "-e",
          `MC_SERVER=${targetMcAddr}`,
          "-e",
          `MC_HEAP=${heap}`,
          "-e",
          `LP_NUM_THREADS=${lpThreads}`,
          "--add-host=host.docker.internal:host-gateway",
          imageName,
        ]);

        // Give Xvfb + HTTP server up to 2.5s to start listening
        for (let i = 0; i < 6; i++) {
          await new Promise((r) => setTimeout(r, 400));
          const st = await getStatus();
          if (st.containerRunning) return st;
        }
        return getStatus();
      } catch (err) {
        return {
          ...cur,
          error: err instanceof Error ? err.message : String(err),
        };
      } finally {
        startingPromise = null;
      }
    })();

    return startingPromise;
  }

  function proxySnapshot(res: ServerResponse): void {
    const upReq = httpGet(`http://127.0.0.1:${streamPort}/frame.jpg`, { timeout: 2500 }, (upRes) => {
      if (upRes.statusCode !== 200) {
        upRes.resume();
        res.writeHead(503, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ ok: false, error: "Minecraft frame not ready yet" }));
        return;
      }
      res.writeHead(200, {
        "Content-Type": "image/jpeg",
        "Cache-Control": "no-store",
      });
      upRes.pipe(res);
    });
    upReq.on("error", () => {
      if (!res.headersSent) {
        res.writeHead(503, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ ok: false, error: "Headless Minecraft stream offline" }));
      }
    });
  }

  function proxyMjpegStream(res: ServerResponse): void {
    activeStreamResponses.add(res);
    const upReq = httpGet(`http://127.0.0.1:${streamPort}/stream.mjpeg`, (upRes) => {
      if (upRes.statusCode !== 200) {
        upRes.resume();
        activeStreamResponses.delete(res);
        if (!res.headersSent) {
          res.writeHead(503, { "Content-Type": "text/plain; charset=utf-8" });
          res.end("Minecraft stream unavailable");
        }
        return;
      }
      res.writeHead(200, {
        "Content-Type": upRes.headers["content-type"] ?? "multipart/x-mixed-replace; boundary=mcframe",
        "Cache-Control": "no-cache, no-store, must-revalidate",
        Connection: "keep-alive",
      });
      upRes.pipe(res);
      res.on("close", () => {
        activeStreamResponses.delete(res);
        upReq.destroy();
      });
    });

    upReq.on("error", () => {
      activeStreamResponses.delete(res);
      if (!res.headersSent) {
        res.writeHead(503, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Minecraft stream offline");
      } else {
        res.end();
      }
    });
  }

  return {
    getStatus,
    ensureStarted,
    proxySnapshot,
    proxyMjpegStream,
    close() {
      for (const res of activeStreamResponses) {
        try {
          res.end();
        } catch {}
      }
      activeStreamResponses.clear();
    },
  };
}
