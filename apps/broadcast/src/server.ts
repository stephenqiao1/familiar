// Familiar Live Broadcast Server ("Twitch for AI Civilizations"):
//   - Connects a silent `gamemode spectator` observer (`BroadcastCam`) to the Minecraft server
//   - Streams 3D exposed voxels, real-time `blockUpdate` deltas, 8.3 Hz entity/character motion,
//     spoken chat bubbles, and live 26-region inner-brain telemetry over Server-Sent Events (`/api/stream`)
//   - Serves the self-contained WebGL2 3D Broadcast Studio UI and optional one-click Cast/Showcase launcher.

import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { connect, isHostile } from "@familiar/minecraft";
import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";
import { openMinecraftJarAssetStore, type MinecraftAssetStore } from "./jar-assets.js";
import { createFastRconClient, parseContainerItemsSnbt } from "./rcon-socket.js";
import { createRealMinecraftBridge } from "./real-client.js";
import { aggregateKnownChests, aggregateSessionCost, createTelemetryWatcher, scoreActorSalience } from "./telemetry.js";
import type {
  BlockDelta,
  BroadcastActor,
  BroadcastChest,
  FeedEvent,
  ManagedBotProcess,
  VoxelSceneSnapshot,
  WorldEnvironment,
} from "./types.js";
import { extractExposedScene, makeBlockDelta } from "./world-scanner.js";

export interface BroadcastServerOptions {
  port?: number;
  host?: string;
  mcHost?: string;
  mcPort?: number;
  mcContainer?: string;
  camName?: string;
  logsDir?: string;
  dataDir?: string;
  connectObserver?: boolean;
  minecraftJarPath?: string | null;
  assetStore?: MinecraftAssetStore;
}

export interface BroadcastApp {
  handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void>;
  close(): Promise<void>;
}

export interface RunningBroadcastServer {
  server: Server;
  port: number;
  url: string;
  close(): Promise<void>;
}

const MIME_BY_EXT: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

const KNOWN_AI_NAMES = new Set([
  "Origin",
  "Kin",
  "Mariner",
  "Mason",
  "Shepherd",
  "Ada",
  "Player",
  "Leader",
  "Brave",
  "Timid",
  "Tester",
]);

const ANIMAL_NAMES = new Set([
  "sheep",
  "cow",
  "mooshroom",
  "pig",
  "chicken",
  "wolf",
  "fox",
  "rabbit",
  "horse",
  "donkey",
  "goat",
  "villager",
  "cod",
  "salmon",
  "squid",
  "glow_squid",
]);

function resolvePublicDir(): string {
  const here = fileURLToPath(new URL(".", import.meta.url));
  const candidates = [
    resolve(here, "../public"),
    resolve(process.cwd(), "apps/broadcast/public"),
  ];
  return candidates.find((p) => existsSync(p)) ?? candidates[0]!;
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

function isStorageContainerBlock(name: string): boolean {
  return (
    name === "chest" ||
    name === "trapped_chest" ||
    name === "barrel" ||
    name === "shulker_box" ||
    name.endsWith("_shulker_box")
  );
}

function doubleChestPartnerOffset(facing: string, chestType: string): [number, number] | null {
  const cw: Record<string, [number, number]> = {
    north: [1, 0],
    east: [0, 1],
    south: [-1, 0],
    west: [0, -1],
  };
  const base = cw[facing];
  if (!base) return null;
  if (chestType === "left") return base;
  if (chestType === "right") return [-base[0], -base[1]];
  return null;
}

function containerKindOf(blockName: string, isDouble: boolean): BroadcastChest["kind"] {
  if (isDouble) return "double_chest";
  if (blockName === "trapped_chest") return "trapped_chest";
  if (blockName === "barrel") return "barrel";
  if (blockName === "shulker_box" || blockName.endsWith("_shulker_box")) return "shulker_box";
  return "chest";
}

function containerLabelOf(kind: BroadcastChest["kind"], isBase: boolean): string {
  const noun =
    kind === "double_chest"
      ? "Double Chest"
      : kind === "trapped_chest"
        ? "Trapped Chest"
        : kind === "barrel"
          ? "Barrel"
          : kind === "shulker_box"
            ? "Shulker Box"
            : "Chest";
  return isBase ? `Base ${noun}` : noun;
}

export function createBroadcastApp(options: BroadcastServerOptions = {}): BroadcastApp {
  const mcHost = options.mcHost ?? (process.env.MC_HOST || "localhost");
  const mcPort = options.mcPort ?? (Number(process.env.MC_PORT) || 25565);
  const mcContainer = options.mcContainer ?? (process.env.MC_CONTAINER || "familiar-m6");
  const camName = options.camName ?? "BroadcastCam";
  const lensName = "FamiliarLens";
  const publicDir = resolvePublicDir();
  const startedAt = Date.now();

  const telemetryWatcher = createTelemetryWatcher(options.logsDir ?? "logs", options.dataDir ?? "data");
  const mcAssets = options.assetStore ?? openMinecraftJarAssetStore(options.minecraftJarPath);
  const ownsAssetStore = !options.assetStore;
  const realClient = createRealMinecraftBridge({
    enabled: options.connectObserver !== false,
    mcPort,
  });
  const fastRcon = createFastRconClient({
    enabled: options.connectObserver !== false,
    mcContainer,
  });
  if (options.connectObserver !== false) {
    void realClient.ensureStarted();
  }

  let camBot: Bot | null = null;
  let shuttingDown = false;
  let pinnedActor: string | null = null;
  let featuredActor: string | null = null;
  let realCameraMode: "director" | "pov" | "chase" | "orbit" = "director";
  let lensSpectatingTarget: string | null = null;
  let lensGamemodeSet = false;
  let lastLensCmd = "";
  let tripodPos: { x: number; y: number; z: number; angleIdx: number; chosenAt: number } | null = null;
  let lastLensRconAt = 0;
  let directorReason = "Scanning Overworld...";
  let lastDirectorSwitchAt = 0;
  let cameraCenter = { x: 0, y: 68, z: 0 };
  let lastSceneCenter = { x: 99999, y: 99999, z: 99999 };
  let lastSceneAt = 0;
  let latestScene: VoxelSceneSnapshot = {
    center: cameraCenter,
    radiusXZ: 30,
    halfHeightY: 14,
    palette: [],
    voxels: [],
    at: Date.now(),
  };

  const pendingDeltas = new Map<string, BlockDelta>();
  const feed: FeedEvent[] = [];
  let feedSeq = 1;
  const recentSpeech = new Map<string, { text: string; at: number }>();
  const recentSwings = new Map<number, number>();
  const managedProcesses = new Map<string, { info: ManagedBotProcess; proc: ChildProcess }>();
  let activeShowcase: { stage: number; proc: ChildProcess; startedAt: number } | null = null;

  interface LiveContainerSnapshot {
    id: string;
    kind: BroadcastChest["kind"];
    x: number;
    y: number;
    z: number;
    coordKeys: string[];
    items: { item: string; count: number }[];
    updatedAt: number;
  }
  let liveContainers: LiveContainerSnapshot[] = [];
  let lastMemoryChests: BroadcastChest[] = [];
  let lastBaseCoordKeys = new Set<string>();
  let scanningContainers = false;

  const sseClients = new Set<ServerResponse>();

  function sendFastServerCmd(cmd: string): void {
    fastRcon.send(cmd);
  }

  function pushFeed(ev: Omit<FeedEvent, "id">): FeedEvent {
    const full: FeedEvent = { id: `f-${feedSeq++}`, ...ev };
    feed.push(full);
    if (feed.length > 160) feed.splice(0, feed.length - 160);
    broadcastSse("feed", { events: [full] });
    return full;
  }

  function broadcastSse(event: string, payload: unknown): void {
    if (sseClients.size === 0) return;
    const msg = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(msg);
      } catch {
        sseClients.delete(res);
      }
    }
  }

  function buildActorsAndEnv(): { actors: BroadcastActor[]; env: WorldEnvironment; chests: BroadcastChest[] } {
    const now = Date.now();
    const onlinePlayerNames: string[] = [];
    if (camBot) {
      for (const pName of Object.keys(camBot.players ?? {})) {
        if (pName !== camName && pName !== lensName) onlinePlayerNames.push(pName);
      }
    }
    for (const mName of managedProcesses.keys()) {
      if (!onlinePlayerNames.includes(mName)) onlinePlayerNames.push(mName);
    }

    const { telemetryByBot, newEvents } = telemetryWatcher.poll(onlinePlayerNames);
    for (const ev of newEvents) {
      feed.push(ev);
      if (feed.length > 160) feed.splice(0, feed.length - 160);
    }
    if (newEvents.length > 0) {
      broadcastSse("feed", { events: newEvents });
    }

    const actors: BroadcastActor[] = [];
    if (camBot && camBot.entity) {
      const playerModes = (camBot as unknown as { players?: Record<string, { gamemode?: number }> }).players;
      for (const ent of Object.values(camBot.entities ?? {})) {
        if (!ent || ent.id === camBot.entity.id || !ent.position) continue;
        if (ent.type === "player" && (ent.username === camName || ent.username === lensName)) continue;
        if (ent.type === "player" && ent.username && playerModes?.[ent.username]?.gamemode === 3) continue;

        const dist = ent.position.distanceTo(camBot.entity.position);
        if (ent.type !== "player" && dist > 36) continue;

        const displayName = ent.username || ent.name || "entity";
        let category: BroadcastActor["category"] = "other";
        if (ent.type === "player") {
          const hasTelemetry =
            KNOWN_AI_NAMES.has(displayName) ||
            managedProcesses.has(displayName) ||
            Boolean(telemetryByBot.get(displayName)?.goal) ||
            (telemetryByBot.get(displayName)?.recipes.length ?? 0) > 0;
          category = hasTelemetry ? "ai" : "human";
        } else if (ent.name === "item") {
          category = "item";
        } else if (isHostile(ent)) {
          category = "hostile";
        } else if (ANIMAL_NAMES.has(ent.name ?? "")) {
          category = "animal";
        }

        const equipRaw = (ent as unknown as { equipment?: ({ name?: string } | null)[] }).equipment ?? [];
        const held = ent.heldItem?.name ?? equipRaw[0]?.name ?? null;
        const armor: (string | null)[] = [
          equipRaw[1]?.name ?? null,
          equipRaw[2]?.name ?? null,
          equipRaw[3]?.name ?? null,
          equipRaw[4]?.name ?? null,
        ];

        const speech = ent.username ? recentSpeech.get(ent.username) : undefined;
        const activeSpeech = speech && now - speech.at < 9_000 ? speech : undefined;
        const tel = ent.username ? telemetryByBot.get(ent.username) : undefined;

        actors.push({
          id: ent.id,
          name: displayName,
          kind: ent.name ?? ent.type ?? "unknown",
          category,
          x: Math.round(ent.position.x * 100) / 100,
          y: Math.round(ent.position.y * 100) / 100,
          z: Math.round(ent.position.z * 100) / 100,
          yaw: Math.round((ent.yaw ?? 0) * 1000) / 1000,
          pitch: Math.round((ent.pitch ?? 0) * 1000) / 1000,
          vx: Math.round((ent.velocity?.x ?? 0) * 1000) / 1000,
          vy: Math.round((ent.velocity?.y ?? 0) * 1000) / 1000,
          vz: Math.round((ent.velocity?.z ?? 0) * 1000) / 1000,
          heldItem: held,
          armor,
          lastSwingAt: recentSwings.get(ent.id) ?? 0,
          ...(activeSpeech ? { speech: activeSpeech } : {}),
          ...(tel ? { telemetry: tel } : {}),
        });
      }
    }

    // Auto-Director selection: either follow `pinnedActor` or pick highest-salience AI character (with 6s dwell hysteresis)
    const aiActors = actors.filter((a) => a.category === "ai" || a.category === "human");
    aiActors.sort((a, b) => (a.category === "ai" ? 0 : 1) - (b.category === "ai" ? 0 : 1));

    if (pinnedActor) {
      const pinned = aiActors.find((a) => a.name.toLowerCase() === pinnedActor!.toLowerCase());
      if (pinned) {
        featuredActor = pinned.name;
        directorReason = `Pinned to ${pinned.name}`;
        cameraCenter = { x: Math.round(pinned.x), y: Math.round(pinned.y), z: Math.round(pinned.z) };
      }
    } else if (aiActors.length > 0) {
      const scored = aiActors
        .map((a) => ({ actor: a, ...scoreActorSalience(a, now) }))
        .sort((a, b) => b.score - a.score);
      const best = scored[0]!;
      const current = scored.find((s) => s.actor.name === featuredActor);
      if (!current || (best.actor.name !== current.actor.name && (now - lastDirectorSwitchAt > 6_500 || best.score > current.score + 2.5))) {
        featuredActor = best.actor.name;
        directorReason = best.reason;
        lastDirectorSwitchAt = now;
      } else {
        directorReason = current.reason;
      }
      const target = aiActors.find((a) => a.name === featuredActor) ?? best.actor;
      cameraCenter = { x: Math.round(target.x), y: Math.round(target.y), z: Math.round(target.z) };
    } else if (camBot?.entity) {
      featuredActor = null;
      directorReason = "Waiting for AI cast on server...";
      cameraCenter = {
        x: Math.round(camBot.entity.position.x),
        y: Math.round(camBot.entity.position.y),
        z: Math.round(camBot.entity.position.z),
      };
    }

    const timeOfDay = camBot?.time?.timeOfDay ?? 4000;
    const day = camBot?.time?.day ?? 0;
    const moonPhase = camBot?.time?.moonPhase ?? 0;
    const isNight = timeOfDay >= 13_000 && timeOfDay <= 23_000;
    const isRaining = Boolean(camBot?.isRaining);
    let biome = "overworld";
    if (camBot && camBot.entity) {
      const bAt = camBot.blockAt(camBot.entity.position.floored());
      biome =
        (bAt?.biome && (camBot.registry.biomes?.[bAt.biome.id]?.name || bAt.biome.name)) || "overworld";
    }

    const env: WorldEnvironment = {
      connected: Boolean(camBot?.entity),
      serverHost: mcHost,
      serverPort: mcPort,
      timeOfDay,
      day,
      isNight,
      moonPhase,
      isRaining,
      biome,
      cameraCenter,
      featuredActor,
      directorReason,
      uptimeSec: Math.floor((now - startedAt) / 1000),
      llmCost: aggregateSessionCost(telemetryByBot, onlinePlayerNames),
    };

    const memoryChests = aggregateKnownChests(telemetryByBot, onlinePlayerNames);
    lastMemoryChests = memoryChests;

    const baseCoords = new Set<string>();
    const activeSet = new Set(onlinePlayerNames.map((n) => n.toLowerCase()));
    for (const [botName, tel] of telemetryByBot.entries()) {
      if (activeSet.size > 0 && !activeSet.has(botName.toLowerCase())) continue;
      if (tel.baseChest) {
        baseCoords.add(`${tel.baseChest.x},${tel.baseChest.y},${tel.baseChest.z}`);
      }
    }
    for (const mc of memoryChests) {
      if (mc.isBase) baseCoords.add(`${mc.x},${mc.y},${mc.z}`);
    }
    lastBaseCoordKeys = baseCoords;

    const knownByCoord = new Map<string, Set<string>>();
    for (const mc of memoryChests) {
      const k = `${mc.x},${mc.y},${mc.z}`;
      const set = knownByCoord.get(k) ?? new Set<string>();
      for (const b of mc.knownBy) set.add(b);
      knownByCoord.set(k, set);
    }

    const coveredCoords = new Set<string>();
    const chests: BroadcastChest[] = [];

    if (camBot?.entity && liveContainers.length > 0) {
      for (const lc of liveContainers) {
        const block = camBot.blockAt(new Vec3(lc.x, lc.y, lc.z));
        if (block && !isStorageContainerBlock(block.name)) continue;
        for (const ck of lc.coordKeys) coveredCoords.add(ck);
        const isBase = lc.coordKeys.some((ck) => baseCoords.has(ck));
        const knownSet = new Set<string>();
        for (const ck of lc.coordKeys) {
          const kb = knownByCoord.get(ck);
          if (kb) for (const b of kb) knownSet.add(b);
        }
        chests.push({
          id: lc.id,
          label: containerLabelOf(lc.kind, isBase),
          kind: lc.kind,
          x: lc.x,
          y: lc.y,
          z: lc.z,
          isBase,
          source: "live",
          updatedAt: lc.updatedAt,
          knownBy: [...knownSet].sort(),
          items: lc.items,
        });
      }
    }

    for (const mc of memoryChests) {
      const ck = `${mc.x},${mc.y},${mc.z}`;
      if (coveredCoords.has(ck)) continue;
      if (camBot?.entity) {
        const block = camBot.blockAt(new Vec3(mc.x, mc.y, mc.z));
        // If the chunk is loaded and the block is no longer a storage container (e.g. world reset), omit stale memory
        if (block && !isStorageContainerBlock(block.name)) continue;
      }
      chests.push(mc);
    }

    chests.sort((a, b) => {
      if (a.isBase !== b.isBase) return a.isBase ? -1 : 1;
      const totalA = a.items.reduce((s, it) => s + it.count, 0);
      const totalB = b.items.reduce((s, it) => s + it.count, 0);
      return totalB - totalA || b.updatedAt - a.updatedAt;
    });

    return { actors, env, chests };
  }

  async function connectCameraLoop(): Promise<void> {
    if (options.connectObserver === false) return;
    while (!shuttingDown) {
      try {
        const bot = await connect({ host: mcHost, port: mcPort, username: camName });
        camBot = bot;
        sendFastServerCmd(`gamemode spectator ${camName}`);
        pushFeed({
          at: Date.now(),
          kind: "system",
          actor: "Director",
          text: `Broadcast camera connected to ${mcHost}:${mcPort}`,
        });

        bot.on("chat", (username, message) => {
          if (!username || username === camName || username === lensName) return;
          const now = Date.now();
          recentSpeech.set(username, { text: message, at: now });
          const isNorm = /\b(broke|kept|restored)\s+(rule|word)\b|\breturn\s+\w+/i.test(message);
          pushFeed({
            at: now,
            kind: isNorm ? "norm" : "speech",
            actor: username,
            text: message,
          });
        });

        bot.on("entitySwingArm", (entity) => {
          if (entity?.id) recentSwings.set(entity.id, Date.now());
        });

        bot.on("entityHurt", (entity) => {
          if (!entity || entity.id === bot.entity?.id) return;
          const who = entity.username || entity.name || "creature";
          pushFeed({
            at: Date.now(),
            kind: "combat",
            actor: who,
            text: `${who} took damage!`,
          });
        });

        bot.on("blockUpdate", (_before, after) => {
          if (!after) return;
          const p = after.position.floored();
          if (
            Math.abs(p.x - latestScene.center.x) <= latestScene.radiusXZ &&
            Math.abs(p.z - latestScene.center.z) <= latestScene.radiusXZ &&
            Math.abs(p.y - latestScene.center.y) <= latestScene.halfHeightY
          ) {
            pendingDeltas.set(`${p.x},${p.y},${p.z}`, makeBlockDelta(p, after));
          }
        });

        await new Promise<void>((resolveEnd) => {
          bot.once("end", () => resolveEnd());
          bot.once("error", () => resolveEnd());
        });
      } catch {
        // Retry in 4s if Minecraft server isn't reachable yet
      } finally {
        camBot = null;
      }
      if (!shuttingDown) {
        await new Promise((r) => setTimeout(r, 4_000));
      }
    }
  }

  void connectCameraLoop();

  function isClearCameraSpot(bot: Bot, x: number, y: number, z: number): boolean {
    const b0 = bot.blockAt(new Vec3(Math.floor(x), Math.floor(y), Math.floor(z)));
    const b1 = bot.blockAt(new Vec3(Math.floor(x), Math.floor(y + 1), Math.floor(z)));
    const passable = (b: typeof b0) =>
      !b || b.boundingBox === "empty" || b.name === "air" || b.name === "cave_air" || b.name === "short_grass";
    return passable(b0) && passable(b1);
  }

  function pickClearTripodAround(
    bot: Bot,
    tx: number,
    ty: number,
    tz: number,
    preferredIdx = 0,
  ): { x: number; y: number; z: number; angleIdx: number } {
    for (let step = 0; step < 8; step++) {
      const idx = (preferredIdx + step) % 8;
      const ang = (idx / 8) * Math.PI * 2 + 0.38;
      for (const dist of [6.8, 4.8, 8.5]) {
        const cx = tx + Math.cos(ang) * dist;
        const cz = tz + Math.sin(ang) * dist;
        for (const dy of [2.6, 3.8, 1.8, 5.2]) {
          const cy = ty + dy;
          if (isClearCameraSpot(bot, cx, cy, cz)) {
            return {
              x: Math.round(cx * 100) / 100,
              y: Math.round(cy * 100) / 100,
              z: Math.round(cz * 100) / 100,
              angleIdx: idx,
            };
          }
        }
      }
    }
    return { x: Math.round(tx + 5), y: Math.round(ty + 4), z: Math.round(tz + 5), angleIdx: preferredIdx };
  }

  function updateRealMinecraftLensCamera(actors: BroadcastActor[], env: WorldEnvironment, now: number): void {
    if (!camBot || now - lastLensRconAt < 100) return;
    const players = (camBot as unknown as { players?: Record<string, { gamemode?: number; entity?: { position?: Vec3 } }> }).players;
    const lensPlayer = players?.[lensName];
    if (!lensPlayer) {
      lensGamemodeSet = false;
      lensSpectatingTarget = null;
      return;
    }

    lastLensRconAt = now;
    if (!lensGamemodeSet || lensPlayer.gamemode !== 3) {
      sendFastServerCmd(`gamemode spectator ${lensName}`);
      lensGamemodeSet = true;
    }

    const aiChars = actors.filter((a) => a.category === "ai" || a.category === "human");
    const subject =
      (pinnedActor && aiChars.find((a) => a.name.toLowerCase() === pinnedActor!.toLowerCase())) ||
      (env.featuredActor && aiChars.find((a) => a.name === env.featuredActor)) ||
      aiChars[0] ||
      null;

    if (!subject) {
      if (lensSpectatingTarget) {
        sendFastServerCmd(`execute as ${lensName} run spectate`);
        lensSpectatingTarget = null;
      }
      // Steady scenic overlook above spawn while waiting for AI cast
      const idleCmd = `tp ${lensName} ${(env.cameraCenter.x + 6).toFixed(1)} ${(env.cameraCenter.y + 6.5).toFixed(1)} ${(env.cameraCenter.z + 6).toFixed(1)} 135 22`;
      if (idleCmd !== lastLensCmd) {
        sendFastServerCmd(idleCmd);
        lastLensCmd = idleCmd;
      }
      return;
    }

    if (realCameraMode === "pov") {
      if (lensSpectatingTarget !== subject.name) {
        sendFastServerCmd(`tp ${lensName} ${subject.x.toFixed(2)} ${(subject.y + 1.6).toFixed(2)} ${subject.z.toFixed(2)}`);
        sendFastServerCmd(`execute as ${lensName} run spectate ${subject.name}`);
        lensSpectatingTarget = subject.name;
        lastLensCmd = `pov:${subject.name}`;
      }
      return;
    }

    if (lensSpectatingTarget) {
      sendFastServerCmd(`execute as ${lensName} run spectate`);
      lensSpectatingTarget = null;
    }

    if (realCameraMode === "chase") {
      let cx = subject.x + Math.sin(subject.yaw) * 4.8;
      let cy = subject.y + 2.25;
      let cz = subject.z + Math.cos(subject.yaw) * 4.8;
      if (!isClearCameraSpot(camBot, cx, cy, cz)) {
        const alt = pickClearTripodAround(camBot, subject.x, subject.y, subject.z, 0);
        cx = alt.x;
        cy = alt.y;
        cz = alt.z;
      }
      const cmd = `tp ${lensName} ${cx.toFixed(2)} ${cy.toFixed(2)} ${cz.toFixed(2)} facing entity ${subject.name} eyes`;
      if (cmd !== lastLensCmd) {
        sendFastServerCmd(cmd);
        lastLensCmd = cmd;
      }
      return;
    }

    // Default `director` mode: steady unobstructed cinematic tripod shots that pan smoothly & cut cleanly!
    const distFromTripod = tripodPos
      ? Math.hypot(subject.x - tripodPos.x, subject.z - tripodPos.z)
      : 999;
    if (
      !tripodPos ||
      distFromTripod > 11.5 ||
      distFromTripod < 2.2 ||
      now - tripodPos.chosenAt > 11_000 ||
      !isClearCameraSpot(camBot, tripodPos.x, tripodPos.y, tripodPos.z)
    ) {
      const nextAngle = tripodPos ? (tripodPos.angleIdx + 3) % 8 : 1;
      const picked = pickClearTripodAround(camBot, subject.x, subject.y, subject.z, nextAngle);
      tripodPos = { ...picked, chosenAt: now };
    }
    const dirCmd = `tp ${lensName} ${tripodPos.x.toFixed(2)} ${tripodPos.y.toFixed(2)} ${tripodPos.z.toFixed(2)} facing ${subject.x.toFixed(1)} ${(subject.y + 1.5).toFixed(1)} ${subject.z.toFixed(1)}`;
    if (dirCmd !== lastLensCmd) {
      sendFastServerCmd(dirCmd);
      lastLensCmd = dirCmd;
    }
  }

  async function pollLiveWorldContainers(): Promise<void> {
    if (scanningContainers || shuttingDown || !camBot?.entity) return;
    scanningContainers = true;
    try {
      const bot = camBot;
      const candidateMap = new Map<string, Vec3>();
      const addCandidate = (x: number, y: number, z: number) => {
        const fx = Math.floor(x);
        const fy = Math.floor(y);
        const fz = Math.floor(z);
        candidateMap.set(`${fx},${fy},${fz}`, new Vec3(fx, fy, fz));
      };

      if (typeof bot.findBlocks === "function") {
        const found = bot.findBlocks({
          point: new Vec3(cameraCenter.x, cameraCenter.y, cameraCenter.z),
          matching: (b) => Boolean(b && isStorageContainerBlock(b.name)),
          maxDistance: 48,
          count: 32,
        });
        for (const p of found) addCandidate(p.x, p.y, p.z);
      }

      for (const mc of lastMemoryChests) addCandidate(mc.x, mc.y, mc.z);
      for (const ck of lastBaseCoordKeys) {
        const [bx, by, bz] = ck.split(",").map(Number);
        if (Number.isFinite(bx) && Number.isFinite(by) && Number.isFinite(bz)) {
          addCandidate(bx!, by!, bz!);
        }
      }

      const visited = new Set<string>();
      const groups: {
        primary: Vec3;
        halves: Vec3[];
        coordKeys: string[];
        kind: BroadcastChest["kind"];
      }[] = [];

      for (const [coordKey, pos] of candidateMap.entries()) {
        if (visited.has(coordKey)) continue;
        const block = bot.blockAt(pos);
        if (!block || !isStorageContainerBlock(block.name)) continue;

        visited.add(coordKey);
        const halves: Vec3[] = [pos];
        const coordKeys: string[] = [coordKey];
        let isDouble = false;

        if (block.name === "chest" || block.name === "trapped_chest") {
          const props = ((block as unknown as { getProperties?: () => Record<string, unknown> }).getProperties?.() ??
            {}) as Record<string, unknown>;
          const facing = typeof props.facing === "string" ? props.facing : "";
          const cType = typeof props.type === "string" ? props.type : "single";
          const offset = doubleChestPartnerOffset(facing, cType);
          if (offset) {
            const partnerPos = new Vec3(pos.x + offset[0], pos.y, pos.z + offset[1]);
            const partnerKey = `${partnerPos.x},${partnerPos.y},${partnerPos.z}`;
            const partnerBlock = bot.blockAt(partnerPos);
            if (partnerBlock && partnerBlock.name === block.name) {
              const pProps = ((partnerBlock as unknown as { getProperties?: () => Record<string, unknown> }).getProperties?.() ??
                {}) as Record<string, unknown>;
              const opposite = cType === "left" ? "right" : "left";
              if (pProps.facing === facing && pProps.type === opposite) {
                visited.add(partnerKey);
                halves.push(partnerPos);
                coordKeys.push(partnerKey);
                isDouble = true;
              }
            }
          }
        }

        // Choose canonical primary coordinate: prefer whichever half is marked as baseChest, otherwise lexicographically first
        let primary = halves[0]!;
        if (halves.length === 2) {
          if (lastBaseCoordKeys.has(coordKeys[1]!) && !lastBaseCoordKeys.has(coordKeys[0]!)) {
            primary = halves[1]!;
          } else if (!lastBaseCoordKeys.has(coordKeys[0]!) && coordKeys[1]! < coordKeys[0]!) {
            primary = halves[1]!;
          }
        }

        groups.push({
          primary,
          halves,
          coordKeys,
          kind: containerKindOf(block.name, isDouble),
        });
      }

      const nextSnapshots: LiveContainerSnapshot[] = [];
      const now = Date.now();

      for (const g of groups) {
        const combinedCounts: Record<string, number> = {};
        let anySucceeded = false;

        for (const h of g.halves) {
          const resp = await fastRcon.query(`data get block ${h.x} ${h.y} ${h.z} Items`, 1000);
          if (resp === null) continue;
          const parsed = parseContainerItemsSnbt(resp);
          if (parsed === null) continue;
          anySucceeded = true;
          for (const [item, count] of Object.entries(parsed)) {
            if (count > 0) combinedCounts[item] = (combinedCounts[item] ?? 0) + count;
          }
        }

        if (!anySucceeded) continue;
        const items = Object.entries(combinedCounts)
          .filter(([, c]) => c > 0)
          .map(([item, count]) => ({ item, count }))
          .sort((a, b) => b.count - a.count || a.item.localeCompare(b.item));

        nextSnapshots.push({
          id: `pos:${g.primary.x},${g.primary.y},${g.primary.z}`,
          kind: g.kind,
          x: g.primary.x,
          y: g.primary.y,
          z: g.primary.z,
          coordKeys: g.coordKeys,
          items,
          updatedAt: now,
        });
      }

      if (nextSnapshots.length > 0 || groups.length === 0) {
        liveContainers = nextSnapshots;
      }
    } catch {
      // Ignore transient RCON/chunk boundary errors
    } finally {
      scanningContainers = false;
    }
  }

  const chestScanInterval = setInterval(() => {
    void pollLiveWorldContainers();
  }, 1500);

  // Main 120ms (~8.3 Hz) live broadcast loop
  const frameInterval = setInterval(() => {
    const { actors, env, chests } = buildActorsAndEnv();
    updateRealMinecraftLensCamera(actors, env, Date.now());

    // Keep spectator camera within loaded chunk range of `cameraCenter`
    if (camBot?.entity) {
      const dx = env.cameraCenter.x - camBot.entity.position.x;
      const dz = env.cameraCenter.z - camBot.entity.position.z;
      if (Math.hypot(dx, dz) > 18) {
        sendFastServerCmd(`gamemode spectator ${camName}`);
        sendFastServerCmd(`tp ${camName} ${env.cameraCenter.x + 0.5} ${env.cameraCenter.y + 10} ${env.cameraCenter.z + 0.5}`);
      }

      const now = Date.now();
      const movedFar =
        Math.hypot(env.cameraCenter.x - lastSceneCenter.x, env.cameraCenter.z - lastSceneCenter.z) >= 8 ||
        Math.abs(env.cameraCenter.y - lastSceneCenter.y) >= 6;
      if (movedFar || now - lastSceneAt >= 3_500 || latestScene.voxels.length === 0) {
        latestScene = extractExposedScene(camBot, env.cameraCenter, 30, 14);
        lastSceneCenter = { ...env.cameraCenter };
        lastSceneAt = now;
        pendingDeltas.clear();
        broadcastSse("scene", latestScene);
      } else if (pendingDeltas.size > 0) {
        const deltas = [...pendingDeltas.values()];
        pendingDeltas.clear();
        broadcastSse("deltas", { deltas });
      }
    }

    broadcastSse("frame", {
      env,
      actors,
      chests,
      managedBots: [...managedProcesses.values()].map((m) => m.info),
      showcase: activeShowcase ? { stage: activeShowcase.stage, startedAt: activeShowcase.startedAt } : null,
    });
  }, 120);

  function spawnCastBot(params: {
    name: string;
    track: ManagedBotProcess["track"];
    engine: ManagedBotProcess["engine"];
    planner: ManagedBotProcess["planner"];
  }): ManagedBotProcess {
    const cleanName = params.name.replace(/[^a-zA-Z0-9_]/g, "").slice(0, 16) || "Origin";
    if (managedProcesses.has(cleanName)) {
      throw new Error(`Bot "${cleanName}" is already running.`);
    }

    const args: string[] = ["--env-file-if-exists=.env"];
    if (params.track === "emergent") {
      args.push("tracks/emergent/dist/cli.js", "--engine", params.engine, "--planner", params.planner, "--name", cleanName);
    } else {
      const stageNum =
        params.track === "staged-1"
          ? "1"
          : params.track === "staged-2"
            ? "2"
            : params.track === "staged-4"
              ? "4"
              : params.track === "staged-5"
                ? "5"
                : "3";
      args.push(
        "tracks/staged/dist/cli.js",
        "--stage",
        stageNum,
        "--engine",
        params.engine,
        "--planner",
        params.planner,
        "--name",
        cleanName,
      );
    }

    const proc = spawn(process.execPath, args, {
      cwd: process.cwd(),
      stdio: ["ignore", "pipe", "pipe"],
    });
    const info: ManagedBotProcess = {
      name: cleanName,
      track: params.track,
      engine: params.engine,
      planner: params.planner,
      pid: proc.pid ?? 0,
      startedAt: Date.now(),
    };
    managedProcesses.set(cleanName, { info, proc });

    pushFeed({
      at: Date.now(),
      kind: "system",
      actor: "Studio",
      text: `Launched ${cleanName} (${params.track}, ${params.engine}/${params.planner})`,
    });

    proc.once("exit", (code) => {
      managedProcesses.delete(cleanName);
      pushFeed({
        at: Date.now(),
        kind: "system",
        actor: "Studio",
        text: `${cleanName} disconnected (exit ${code ?? 0})`,
      });
    });

    return info;
  }

  function startShowcaseScript(stage: 1 | 2 | 3): { stage: number; pid: number } {
    if (activeShowcase) {
      throw new Error(`Stage ${activeShowcase.stage} showcase is already running.`);
    }
    const scriptPath = `tracks/staged/scripts/stage${stage}/natural-world-sim.ts`;
    const proc = spawn(process.execPath, ["--env-file-if-exists=.env", scriptPath], {
      cwd: process.cwd(),
      stdio: ["ignore", "pipe", "pipe"],
    });
    activeShowcase = { stage, proc, startedAt: Date.now() };
    pushFeed({
      at: Date.now(),
      kind: "system",
      actor: "Director",
      text: `Started live Stage ${stage} Natural-World Showcase ($0 API cost)`,
    });

    proc.stdout?.on("data", (buf: Buffer) => {
      for (const line of buf.toString("utf8").split("\n")) {
        const t = line.trim();
        if (t.startsWith("[PASS]") || t.startsWith("[FAIL]") || t.startsWith("--- Milestone") || t.startsWith("=== Act")) {
          pushFeed({ at: Date.now(), kind: "eureka", actor: `Stage ${stage}`, text: t });
        }
      }
    });

    proc.once("exit", (code) => {
      activeShowcase = null;
      pushFeed({
        at: Date.now(),
        kind: "system",
        actor: "Director",
        text: `Stage ${stage} Showcase finished (exit ${code ?? 0})`,
      });
    });

    return { stage, pid: proc.pid ?? 0 };
  }

  async function handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    try {
      const urlObj = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
      const pathname = urlObj.pathname;

      if (req.method === "GET" && pathname === "/api/stream") {
        res.writeHead(200, {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
          "Access-Control-Allow-Origin": "*",
        });
        sseClients.add(res);
        const { actors, env, chests } = buildActorsAndEnv();
        res.write(
          `event: init\ndata: ${JSON.stringify({
            env,
            actors,
            chests,
            scene: latestScene,
            feed,
            managedBots: [...managedProcesses.values()].map((m) => m.info),
            showcase: activeShowcase ? { stage: activeShowcase.stage, startedAt: activeShowcase.startedAt } : null,
          })}\n\n`,
        );
        req.on("close", () => sseClients.delete(res));
        return;
      }

      if (req.method === "GET" && pathname === "/api/mc-assets/status") {
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(
          JSON.stringify({
            available: mcAssets.available,
            version: mcAssets.version,
          }),
        );
        return;
      }

      if (req.method === "GET" && pathname.startsWith("/api/mc-tex/")) {
        const texRel = decodeURIComponent(pathname.slice("/api/mc-tex/".length));
        const buf = mcAssets.readTexture(texRel);
        if (!buf) {
          res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
          res.end(JSON.stringify({ ok: false, error: `Texture not found: ${texRel}` }));
          return;
        }
        const contentType = texRel.endsWith(".mcmeta") ? "application/json; charset=utf-8" : "image/png";
        res.writeHead(200, {
          "Content-Type": contentType,
          "Cache-Control": "public, max-age=86400",
        });
        res.end(buf);
        return;
      }

      if (req.method === "GET" && pathname === "/api/state") {
        const { actors, env, chests } = buildActorsAndEnv();
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(
          JSON.stringify({
            env,
            actors,
            chests,
            voxelCount: latestScene.voxels.length,
            feedCount: feed.length,
            managedBots: [...managedProcesses.values()].map((m) => m.info),
          }),
        );
        return;
      }

      if (req.method === "GET" && pathname === "/api/mc-video/status") {
        const st = await realClient.getStatus();
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ ...st, cameraMode: realCameraMode }));
        return;
      }

      if (req.method === "POST" && pathname === "/api/mc-video/start") {
        const st = await realClient.ensureStarted();
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify(st));
        return;
      }

      if (req.method === "GET" && pathname === "/api/mc-video/frame.jpg") {
        realClient.proxySnapshot(res);
        return;
      }

      if (req.method === "GET" && pathname === "/api/mc-video/stream.mjpeg") {
        realClient.proxyMjpegStream(res);
        return;
      }

      if (req.method === "POST" && pathname === "/api/night-vision") {
        const body = await readJsonBody(req);
        const enabled = Boolean(body.enabled);
        if (enabled) {
          sendFastServerCmd(`effect give ${lensName} minecraft:night_vision infinite 0 true`);
        } else {
          sendFastServerCmd(`effect clear ${lensName} minecraft:night_vision`);
        }
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ ok: true, enabled }));
        return;
      }

      if (req.method === "POST" && pathname === "/api/camera-mode") {
        const body = await readJsonBody(req);
        const m = body.mode;
        if (m === "director" || m === "pov" || m === "chase" || m === "orbit") {
          realCameraMode = m;
          lensSpectatingTarget = null;
          tripodPos = null;
        }
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ ok: true, mode: realCameraMode }));
        return;
      }

      if (req.method === "POST" && pathname === "/api/focus") {
        const body = await readJsonBody(req);
        pinnedActor = typeof body.actor === "string" && body.actor.trim() ? body.actor.trim() : null;
        lensSpectatingTarget = null;
        tripodPos = null;
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ ok: true, pinnedActor }));
        return;
      }

      if (req.method === "POST" && pathname === "/api/cast/spawn") {
        const body = await readJsonBody(req);
        const track = (body.track as ManagedBotProcess["track"]) || "staged-3";
        const engine = (body.engine as ManagedBotProcess["engine"]) || "jev";
        const planner = (body.planner as ManagedBotProcess["planner"]) || "openai";
        const name = typeof body.name === "string" ? body.name : "Origin";
        const info = spawnCastBot({ name, track, engine, planner });
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ ok: true, bot: info }));
        return;
      }

      if (req.method === "POST" && pathname === "/api/cast/stop") {
        const body = await readJsonBody(req);
        if (body.all === true) {
          for (const { proc } of managedProcesses.values()) proc.kill("SIGTERM");
          managedProcesses.clear();
          if (activeShowcase) {
            activeShowcase.proc.kill("SIGTERM");
            activeShowcase = null;
          }
        } else if (typeof body.name === "string") {
          const hit = managedProcesses.get(body.name);
          if (hit) {
            hit.proc.kill("SIGTERM");
            managedProcesses.delete(body.name);
          }
        }
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      if (req.method === "POST" && pathname === "/api/sim/run") {
        const body = await readJsonBody(req);
        const stage = body.stage === 1 ? 1 : body.stage === 2 ? 2 : 3;
        const started = startShowcaseScript(stage);
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ ok: true, ...started }));
        return;
      }

      // Static frontend assets (`apps/broadcast/public`)
      const relPath = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
      if (relPath.includes("..")) {
        res.writeHead(403);
        res.end("Forbidden");
        return;
      }
      const filePath = join(publicDir, relPath);
      const data = await readFile(filePath);
      const mime = MIME_BY_EXT[extname(filePath)] ?? "application/octet-stream";
      res.writeHead(200, { "Content-Type": mime, "Cache-Control": "no-cache" });
      res.end(data);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code === "ENOENT" ? 404 : 500;
      res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }));
    }
  }

  return {
    handleRequest,
    async close() {
      shuttingDown = true;
      clearInterval(frameInterval);
      clearInterval(chestScanInterval);
      for (const client of sseClients) {
        try {
          client.end();
        } catch {}
      }
      sseClients.clear();
      for (const { proc } of managedProcesses.values()) {
        try {
          proc.kill("SIGTERM");
        } catch {}
      }
      managedProcesses.clear();
      if (activeShowcase) {
        try {
          activeShowcase.proc.kill("SIGTERM");
        } catch {}
        activeShowcase = null;
      }
      try {
        camBot?.quit();
      } catch {}
      if (ownsAssetStore) {
        mcAssets.close();
      }
      realClient.close();
      fastRcon.close();
    },
  };
}

export async function startBroadcastServer(options: BroadcastServerOptions = {}): Promise<RunningBroadcastServer> {
  const port = options.port ?? (Number(process.env.BROADCAST_PORT) || 4321);
  const host = options.host ?? "127.0.0.1";
  const app = createBroadcastApp(options);
  const server = createServer((req, res) => {
    void app.handleRequest(req, res);
  });

  await new Promise<void>((resolveListen, rejectListen) => {
    server.once("error", rejectListen);
    server.listen(port, host, () => resolveListen());
  });

  const addr = server.address();
  const actualPort = typeof addr === "object" && addr ? addr.port : port;
  const url = `http://${host === "0.0.0.0" ? "localhost" : host}:${actualPort}`;

  return {
    server,
    port: actualPort,
    url,
    async close() {
      await app.close();
      await new Promise<void>((r) => server.close(() => r()));
    },
  };
}
