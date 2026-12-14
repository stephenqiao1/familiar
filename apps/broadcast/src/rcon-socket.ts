// Persistent zero-overhead TCP RCON client for Minecraft (`127.0.0.1:25575`).
// Replaces spawning `docker exec ... rcon-cli` subprocesses (100ms+ each) with a single persistent
// TCP socket (~0.2ms per command, zero CPU overhead, and zero player chat-spam kicks).

import { execFile } from "node:child_process";
import { createConnection, type Socket } from "node:net";

export interface FastRconClient {
  send(command: string): void;
  query(command: string, timeoutMs?: number): Promise<string | null>;
  close(): void;
}

function encodeRconPacket(requestId: number, type: number, payload: string): Buffer {
  const body = Buffer.from(payload, "utf8");
  const length = 4 + 4 + body.length + 2;
  const buf = Buffer.allocUnsafe(4 + length);
  buf.writeInt32LE(length, 0);
  buf.writeInt32LE(requestId, 4);
  buf.writeInt32LE(type, 8);
  body.copy(buf, 12);
  buf[12 + body.length] = 0;
  buf[13 + body.length] = 0;
  return buf;
}

/**
 * Parses Minecraft `data get block <x> <y> <z> Items` SNBT output into `{ itemName: totalCount }`.
 * Handles both 1.20.5+/1.21 `{Slot: 0b, count: 17, id: "minecraft:birch_planks", components: {...}}`
 * and legacy `{Slot: 0b, Count: 17b, id: "minecraft:stick"}`, ignoring nested `components` compounds.
 * Returns `null` when the chunk is unloaded or the target is not a container block entity.
 */
export function parseContainerItemsSnbt(response: string): Record<string, number> | null {
  if (!response) return null;
  if (
    response.includes("That position is not loaded") ||
    response.includes("The target block is not a block entity")
  ) {
    return null;
  }
  if (response.includes("Found no elements")) {
    return {};
  }
  const markerIdx = response.indexOf("has the following block data:");
  const listPart = (markerIdx >= 0 ? response.slice(markerIdx + "has the following block data:".length) : response).trim();
  const openBracket = listPart.indexOf("[");
  if (openBracket < 0) return null;

  const counts: Record<string, number> = {};
  let inQuote: '"' | "'" | null = null;
  let escaped = false;
  let depth = 0;
  let itemTopLevel = "";

  for (let i = openBracket; i < listPart.length; i++) {
    const ch = listPart[i]!;
    if (inQuote) {
      if (depth === 2) itemTopLevel += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === inQuote) {
        inQuote = null;
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      inQuote = ch;
      if (depth === 2) itemTopLevel += ch;
      continue;
    }

    if (ch === "[" || ch === "{") {
      depth++;
      if (depth === 2 && ch === "{") {
        itemTopLevel = "";
      }
      continue;
    }

    if (ch === "]" || ch === "}") {
      if (depth === 2 && ch === "}") {
        const idMatch = /(?:^|,\s*)id\s*:\s*["'](?:minecraft:)?([a-z0-9_./-]+)["']/.exec(itemTopLevel);
        const countMatch = /(?:^|,\s*)(?:count|Count)\s*:\s*(\d+)[bBsSlL]?/.exec(itemTopLevel);
        if (idMatch?.[1]) {
          const item = idMatch[1];
          const qty = countMatch?.[1] ? Number(countMatch[1]) : 1;
          if (qty > 0) {
            counts[item] = (counts[item] ?? 0) + qty;
          }
        }
        itemTopLevel = "";
      }
      depth--;
      if (depth <= 0) break;
      continue;
    }

    if (depth === 2) {
      itemTopLevel += ch;
    }
  }

  return counts;
}

export function createFastRconClient(options: {
  enabled: boolean;
  host?: string;
  port?: number;
  password?: string;
  mcContainer?: string;
}): FastRconClient {
  const host = options.host ?? "127.0.0.1";
  const port = options.port ?? (Number(process.env.MC_RCON_PORT) || 25575);
  const password = options.password ?? (process.env.MC_RCON_PASSWORD || "familiar");
  const mcContainer = options.mcContainer ?? (process.env.MC_CONTAINER || "familiar-m6");

  let sock: Socket | null = null;
  let authed = false;
  let connecting = false;
  let closed = false;
  let seq = 10;
  let lastFallbackAt = 0;
  let recvBuf: Buffer = Buffer.alloc(0);

  const pendingQueries = new Map<number, { resolve: (val: string | null) => void; timer: ReturnType<typeof setTimeout> }>();

  function flushPendingQueries(): void {
    for (const [, entry] of pendingQueries) {
      clearTimeout(entry.timer);
      entry.resolve(null);
    }
    pendingQueries.clear();
  }

  function connectSocket(): void {
    if (!options.enabled || closed || connecting || sock) return;
    connecting = true;
    authed = false;
    recvBuf = Buffer.alloc(0);

    const s = createConnection({ host, port });
    s.setNoDelay(true);

    s.once("connect", () => {
      connecting = false;
      sock = s;
      // Type 3 = SERVERDATA_AUTH
      s.write(encodeRconPacket(1, 3, password));
    });

    s.on("data", (chunk: Buffer) => {
      recvBuf = recvBuf.length === 0 ? chunk : Buffer.concat([recvBuf, chunk]);
      while (recvBuf.length >= 4) {
        const pktLen = recvBuf.readInt32LE(0);
        if (pktLen < 10 || pktLen > 4_194_304) {
          recvBuf = Buffer.alloc(0);
          break;
        }
        if (recvBuf.length < 4 + pktLen) break;

        const reqId = recvBuf.readInt32LE(4);
        const bodyEnd = 4 + pktLen - 2;
        const body = bodyEnd > 12 ? recvBuf.subarray(12, bodyEnd).toString("utf8") : "";
        recvBuf = recvBuf.subarray(4 + pktLen);

        if (reqId === 1) {
          authed = true;
          // Silence server command log spam once authenticated
          s.write(encodeRconPacket(2, 2, "gamerule sendCommandFeedback false"));
          s.write(encodeRconPacket(3, 2, "gamerule logAdminCommands false"));
        } else if (reqId === -1) {
          authed = false;
          flushPendingQueries();
          s.destroy();
        } else {
          const pending = pendingQueries.get(reqId);
          if (pending) {
            clearTimeout(pending.timer);
            pendingQueries.delete(reqId);
            pending.resolve(body);
          }
        }
      }
    });

    const cleanup = () => {
      connecting = false;
      authed = false;
      recvBuf = Buffer.alloc(0);
      flushPendingQueries();
      if (sock === s) sock = null;
    };
    s.on("error", cleanup);
    s.on("close", cleanup);
  }

  if (options.enabled) {
    connectSocket();
  }

  return {
    send(command: string) {
      if (!options.enabled || closed) return;
      if (sock && authed) {
        seq = ((seq + 1) & 0x7fffffff) || 10;
        sock.write(encodeRconPacket(seq, 2, command));
        return;
      }
      connectSocket();
      // Throttled fallback via `docker exec` at most once every 1.2s if TCP RCON port isn't open yet
      const now = Date.now();
      if (now - lastFallbackAt >= 1200) {
        lastFallbackAt = now;
        execFile("docker", ["exec", mcContainer, "rcon-cli", "--", command], () => {});
      }
    },

    query(command: string, timeoutMs = 1200): Promise<string | null> {
      if (!options.enabled || closed) return Promise.resolve(null);
      if (sock && authed) {
        seq = ((seq + 1) & 0x7fffffff) || 10;
        const reqId = seq;
        return new Promise<string | null>((resolve) => {
          const timer = setTimeout(() => {
            pendingQueries.delete(reqId);
            resolve(null);
          }, timeoutMs);
          pendingQueries.set(reqId, { resolve, timer });
          try {
            sock!.write(encodeRconPacket(reqId, 2, command));
          } catch {
            clearTimeout(timer);
            pendingQueries.delete(reqId);
            resolve(null);
          }
        });
      }
      connectSocket();
      return Promise.resolve(null);
    },

    close() {
      closed = true;
      flushPendingQueries();
      if (sock) {
        try {
          sock.destroy();
        } catch {}
        sock = null;
      }
    },
  };
}
