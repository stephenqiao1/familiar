// Live Incremental Brain Telemetry & Cultural Notebook Tailer + Auto-Director Salience Scorer.
// Reads appended lines from `logs/<bot>-*.jsonl` in O(1) byte slices and refreshes `data/<bot>/*.json`
// whenever mtime changes, enriching every online AI character with real-time neuromodulator dials,
// prefrontal goals/notes, insula feelings, oxytocin trust bonds, and discovered recipes/transforms.

import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync, statSync } from "node:fs";
import { join } from "node:path";
import type { BrainTelemetry, BroadcastActor, BroadcastChest, FeedEvent, LlmCostStats, RememberedBotChest } from "./types.js";

interface FileCursor {
  path: string;
  offset: number;
  remainder: string;
}

interface JsonCacheEntry<T> {
  mtimeMs: number;
  value: T;
}

export interface TelemetryWatcher {
  poll(knownBots: readonly string[]): {
    telemetryByBot: Map<string, BrainTelemetry>;
    newEvents: FeedEvent[];
  };
}

export function emptyLlmCost(): LlmCostStats {
  return {
    costUsd: 0,
    burnPerHourUsd: 0,
    projectedDayUsd: 0,
    plannerCalls: 0,
    instinctCalls: 0,
    inputTokens: 0,
    cacheWriteTokens: 0,
    cacheReadTokens: 0,
    outputTokens: 0,
    cacheHitPct: 0,
    model: null,
    firstTickAt: null,
    lastCallAt: null,
  };
}

function defaultTelemetry(botName: string): BrainTelemetry {
  return {
    botName,
    updatedAt: Date.now(),
    goal: null,
    reason: null,
    steps: [],
    stepsDone: 0,
    wants: [],
    notes: [],
    feeling: null,
    activeSkill: null,
    winningRegion: null,
    urgency: null,
    health: null,
    food: null,
    inventory: [],
    baseChest: null,
    chests: [],
    signals: {
      dopamine: 0.5,
      patience: 0.5,
      alarm: 0,
      focus: 0.2,
      arousal: 0.5,
      trouble: 0,
      control: 0,
    },
    bonds: {},
    recipes: [],
    transforms: [],
    sites: [],
    llmCost: emptyLlmCost(),
  };
}

function num(v: unknown, fallback = 0): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.round(v * 1000) / 1000 : fallback;
}

export function parseTickIntoTelemetry(raw: Record<string, unknown>, prev: BrainTelemetry): {
  next: BrainTelemetry;
  events: Omit<FeedEvent, "id">[];
} {
  const events: Omit<FeedEvent, "id">[] = [];
  const at = typeof raw.timestamp === "number" ? raw.timestamp : Date.now();
  const prevCost = prev.llmCost ?? emptyLlmCost();
  const nextCost: LlmCostStats = {
    ...prevCost,
    firstTickAt: prevCost.firstTickAt ?? at,
  };
  const next: BrainTelemetry = {
    ...prev,
    updatedAt: at,
    signals: { ...prev.signals },
    llmCost: nextCost,
  };

  // 1. Signals
  const signals = raw.signals as Record<string, { value?: number }> | undefined;
  if (signals && typeof signals === "object") {
    if (signals.dopamine) next.signals.dopamine = num(signals.dopamine.value, next.signals.dopamine);
    if (signals.patience) next.signals.patience = num(signals.patience.value, next.signals.patience);
    if (signals.alarm) next.signals.alarm = num(signals.alarm.value, next.signals.alarm);
    if (signals.focus) next.signals.focus = num(signals.focus.value, next.signals.focus);
    if (signals.arousal) next.signals.arousal = num(signals.arousal.value, next.signals.arousal);
  }

  // 2. State vitals & inventory
  const state = raw.state as { data?: { self?: Record<string, unknown> } } | undefined;
  const self = state?.data?.self;
  if (self && typeof self === "object") {
    if (typeof self.health === "number") next.health = Math.round(self.health);
    if (typeof self.food === "number") next.food = Math.round(self.food);
    const inv = self.inventory as Record<string, number> | undefined;
    if (inv && typeof inv === "object") {
      next.inventory = Object.entries(inv)
        .filter(([, c]) => typeof c === "number" && c > 0)
        .map(([item, count]) => ({ item, count }))
        .sort((a, b) => b.count - a.count || a.item.localeCompare(b.item))
        .slice(0, 36);
    }
  }

  // 3. Goal & Steps
  const goal = raw.goal as
    | {
        text?: string;
        reason?: string;
        steps?: string[];
        stepsDone?: number;
        wants?: { item: string; count: number }[];
      }
    | null
    | undefined;
  if (goal && typeof goal.text === "string") {
    if (goal.text !== prev.goal) {
      events.push({
        at,
        kind: "goal",
        actor: prev.botName,
        text: `New goal: ${goal.text}`,
        ...(goal.reason ? { detail: goal.reason } : {}),
      });
    }
    next.goal = goal.text;
    next.reason = typeof goal.reason === "string" ? goal.reason : null;
    next.steps = Array.isArray(goal.steps) ? goal.steps.filter((s): s is string => typeof s === "string") : [];
    next.stepsDone = typeof goal.stepsDone === "number" ? goal.stepsDone : 0;
    next.wants = Array.isArray(goal.wants) ? goal.wants.slice(0, 8) : [];
  }

  // 4. Winner & Active Skill
  const action = raw.action as { skill?: string; target?: string; keepGoing?: boolean } | undefined;
  const winner = raw.winner as { region?: string; urgency?: number; reason?: string } | null | undefined;
  if (winner) {
    next.winningRegion = winner.region ?? null;
    next.urgency = typeof winner.urgency === "number" ? num(winner.urgency) : null;
  }
  if (action && typeof action.skill === "string") {
    next.activeSkill = action.target ? `${action.skill} (${action.target})` : action.skill;
  }

  // 5. Region traces (Insula feeling, Cingulate trouble/control, Prefrontal notes, LLM token usage & cost)
  const jevPerCallUsd = Number(process.env.FAMILIAR_JEV_COST_PER_CALL) || 0;
  const regions = raw.regions as { region?: string; trace?: Record<string, unknown> }[] | undefined;
  if (Array.isArray(regions)) {
    for (const r of regions) {
      if (!r?.trace) continue;
      if (r.region === "insula" && typeof r.trace.line === "string") {
        next.feeling = r.trace.line;
      }
      if (r.region === "cingulate") {
        const trouble = r.trace.trouble as { level?: number } | undefined;
        if (trouble && typeof trouble.level === "number") next.signals.trouble = num(trouble.level);
        if (typeof r.trace.control === "number") next.signals.control = num(r.trace.control);
      }
      if (r.region === "instinct" && r.trace.engine === "jev" && !r.trace.paused) {
        nextCost.instinctCalls += 1;
        if (jevPerCallUsd > 0) {
          nextCost.costUsd = Math.round((nextCost.costUsd + jevPerCallUsd) * 1_000_000) / 1_000_000;
        }
      }
      if (r.region === "prefrontal") {
        if (r.trace.plan && typeof r.trace.plan === "object") {
          const plan = r.trace.plan as { notes?: { key: string; text: string }[] };
          if (Array.isArray(plan.notes)) {
            next.notes = plan.notes.slice(0, 5);
          }
        }
        if ((r.trace.planner === "claude" || r.trace.planner === "openai") && !r.trace.paused) {
          const u = r.trace.usage as
            | {
                model?: string;
                calls?: number;
                inputTokens?: number;
                cacheWriteTokens?: number;
                cacheReadTokens?: number;
                outputTokens?: number;
                costUsd?: number;
              }
            | undefined;
          if (u && typeof u === "object" && typeof u.costUsd === "number") {
            nextCost.plannerCalls += Math.max(1, Number(u.calls ?? 1));
            nextCost.inputTokens += Math.max(0, Number(u.inputTokens ?? 0));
            nextCost.cacheWriteTokens += Math.max(0, Number(u.cacheWriteTokens ?? 0));
            nextCost.cacheReadTokens += Math.max(0, Number(u.cacheReadTokens ?? 0));
            nextCost.outputTokens += Math.max(0, Number(u.outputTokens ?? 0));
            nextCost.costUsd = Math.round((nextCost.costUsd + u.costUsd) * 1_000_000) / 1_000_000;
            if (typeof u.model === "string" && u.model) nextCost.model = u.model;
            nextCost.lastCallAt = at;
          } else if (r.trace.plan || r.trace.review) {
            // Fallback estimation for legacy tick logs recorded before `trace.usage` existed (~Sonnet $3/$15 per MTok)
            const sitChars = typeof r.trace.situation === "string" ? r.trace.situation.length : 2200;
            const outChars = r.trace.plan ? JSON.stringify(r.trace.plan).length : 800;
            const estIn = Math.round(sitChars / 4) + 900;
            const estOut = Math.round(outChars / 4);
            const calls = r.trace.sentBack && !(r.trace.sentBack as { skipped?: unknown }).skipped ? 2 : 1;
            const estCost = ((estIn * 3.0 + estOut * 15.0) / 1_000_000) * calls;
            nextCost.plannerCalls += calls;
            nextCost.inputTokens += estIn * calls;
            nextCost.outputTokens += estOut * calls;
            nextCost.costUsd = Math.round((nextCost.costUsd + estCost) * 1_000_000) / 1_000_000;
            nextCost.model = nextCost.model ?? "claude-sonnet (est)";
            nextCost.lastCallAt = at;
          }
        }
      }
    }
  }

  const totalPromptTokens = nextCost.inputTokens + nextCost.cacheWriteTokens + nextCost.cacheReadTokens;
  nextCost.cacheHitPct = totalPromptTokens > 0 ? Math.round((nextCost.cacheReadTokens / totalPromptTokens) * 100) : 0;
  if (nextCost.costUsd > 0 && nextCost.firstTickAt !== null) {
    // 5-minute floor prevents a single startup call at t=1s from flashing an inflated $/hr spike
    const elapsedMs = Math.max(at - nextCost.firstTickAt, 300_000);
    nextCost.burnPerHourUsd = Math.round((nextCost.costUsd / (elapsedMs / 3_600_000)) * 10_000) / 10_000;
    nextCost.projectedDayUsd = Math.round(nextCost.burnPerHourUsd * 24 * 100) / 100;
  }

  // 6. Skill completion & combat events
  const skillEvents = raw.skillEvents as { skill?: string; target?: string; type?: string; reason?: string; changes?: Record<string, unknown> }[] | undefined;
  if (Array.isArray(skillEvents)) {
    for (const ev of skillEvents) {
      if (!ev.skill || ev.skill.startsWith("primitive:")) continue;
      if (ev.type === "done") {
        if (ev.skill === "tinker" || ev.skill === "smelt") {
          const detail = ev.changes ? JSON.stringify(ev.changes) : undefined;
          events.push({
            at,
            kind: "eureka",
            actor: prev.botName,
            text: `Completed ${ev.skill}${ev.target ? ` (${ev.target})` : ""}`,
            ...(detail ? { detail } : {}),
          });
        } else if (ev.skill === "attack" || ev.skill === "flee") {
          events.push({
            at,
            kind: "combat",
            actor: prev.botName,
            text: `${ev.skill}${ev.target ? ` -> ${ev.target}` : ""}`,
          });
        } else {
          events.push({
            at,
            kind: "skill",
            actor: prev.botName,
            text: `Finished ${ev.skill}${ev.target ? ` (${ev.target})` : ""}`,
          });
        }
      }
    }
  }

  return { next, events };
}

export function aggregateKnownChests(
  telemetryByBot: ReadonlyMap<string, BrainTelemetry>,
  activeBotNames?: readonly string[],
): BroadcastChest[] {
  const entries = [...telemetryByBot.entries()];
  let selected: [string, BrainTelemetry][];
  if (activeBotNames && activeBotNames.length > 0) {
    const activeLower = new Set(activeBotNames.map((n) => n.toLowerCase()));
    selected = entries.filter(([name]) => activeLower.has(name.toLowerCase()));
  } else if (activeBotNames) {
    // No bots currently online: show only chests from the most recent session window (within 15 min of newest seenAt)
    let newestSeen = 0;
    for (const [, tel] of entries) {
      for (const c of tel.chests ?? []) {
        if (c.seenAt > newestSeen) newestSeen = c.seenAt;
      }
    }
    selected =
      newestSeen > 0
        ? entries.filter(([, tel]) => (tel.chests ?? []).some((c) => newestSeen - c.seenAt <= 15 * 60_000))
        : [];
  } else {
    selected = entries;
  }

  const baseCoords = new Set<string>();
  for (const [, tel] of selected) {
    if (tel.baseChest) {
      baseCoords.add(`${tel.baseChest.x},${tel.baseChest.y},${tel.baseChest.z}`);
    }
  }

  const merged = new Map<
    string,
    {
      id: string;
      x: number;
      y: number;
      z: number;
      seenAt: number;
      knownBy: Set<string>;
      items: { item: string; count: number }[];
    }
  >();

  for (const [botName, tel] of selected) {
    for (const c of tel.chests ?? []) {
      const key = `${c.x},${c.y},${c.z}`;
      const existing = merged.get(key);
      if (!existing) {
        merged.set(key, {
          id: c.id,
          x: c.x,
          y: c.y,
          z: c.z,
          seenAt: c.seenAt,
          knownBy: new Set([botName]),
          items: c.items,
        });
      } else {
        existing.knownBy.add(botName);
        if (c.seenAt >= existing.seenAt) {
          existing.seenAt = c.seenAt;
          existing.items = c.items;
        }
      }
    }
  }

  const out: BroadcastChest[] = [];
  for (const [coordKey, rec] of merged.entries()) {
    const isBase = baseCoords.has(coordKey);
    out.push({
      id: rec.id,
      label: isBase ? "Base Chest" : "Chest",
      kind: "chest",
      x: rec.x,
      y: rec.y,
      z: rec.z,
      isBase,
      source: "memory",
      updatedAt: rec.seenAt,
      knownBy: [...rec.knownBy].sort(),
      items: rec.items,
    });
  }

  out.sort((a, b) => {
    if (a.isBase !== b.isBase) return a.isBase ? -1 : 1;
    const totalA = a.items.reduce((s, it) => s + it.count, 0);
    const totalB = b.items.reduce((s, it) => s + it.count, 0);
    return totalB - totalA || b.updatedAt - a.updatedAt;
  });
  return out;
}

export function aggregateSessionCost(
  telemetryByBot: ReadonlyMap<string, BrainTelemetry>,
  onlineBotNames: readonly string[] = [],
): LlmCostStats & { byBot: Record<string, number> } {
  const onlineLower = new Set(onlineBotNames.map((n) => n.toLowerCase()));
  const agg = emptyLlmCost();
  const byBot: Record<string, number> = {};

  for (const [botName, tel] of telemetryByBot.entries()) {
    const c = tel.llmCost;
    if (!c || (c.plannerCalls === 0 && c.instinctCalls === 0 && c.costUsd === 0)) continue;
    byBot[botName] = c.costUsd;
    agg.costUsd = Math.round((agg.costUsd + c.costUsd) * 1_000_000) / 1_000_000;
    agg.plannerCalls += c.plannerCalls;
    agg.instinctCalls += c.instinctCalls;
    agg.inputTokens += c.inputTokens;
    agg.cacheWriteTokens += c.cacheWriteTokens;
    agg.cacheReadTokens += c.cacheReadTokens;
    agg.outputTokens += c.outputTokens;
    if (c.model) agg.model = c.model;
    if (c.firstTickAt !== null) {
      agg.firstTickAt = agg.firstTickAt === null ? c.firstTickAt : Math.min(agg.firstTickAt, c.firstTickAt);
    }
    if (c.lastCallAt !== null) {
      agg.lastCallAt = agg.lastCallAt === null ? c.lastCallAt : Math.max(agg.lastCallAt, c.lastCallAt);
    }
    if (onlineLower.has(botName.toLowerCase())) {
      agg.burnPerHourUsd = Math.round((agg.burnPerHourUsd + c.burnPerHourUsd) * 10_000) / 10_000;
    }
  }

  const totalPrompt = agg.inputTokens + agg.cacheWriteTokens + agg.cacheReadTokens;
  agg.cacheHitPct = totalPrompt > 0 ? Math.round((agg.cacheReadTokens / totalPrompt) * 100) : 0;
  agg.projectedDayUsd = Math.round(agg.burnPerHourUsd * 24 * 100) / 100;
  return { ...agg, byBot };
}

function fastScanPrefixLlmUsage(
  jsonlPath: string,
  endOffset: number,
  initialTel: BrainTelemetry,
): { tel: BrainTelemetry; remainder: string } {
  let tel = initialTel;
  let offset = 0;
  let remainder = "";
  const chunkSize = 262_144;
  const buf = Buffer.allocUnsafe(Math.min(chunkSize, Math.max(1, endOffset)));
  let sawFirstTimestamp = false;
  const fd = openSync(jsonlPath, "r");
  try {
    while (offset < endOffset) {
      const toRead = Math.min(buf.length, endOffset - offset);
      const bytesRead = readSync(fd, buf, 0, toRead, offset);
      if (bytesRead <= 0) break;
      offset += bytesRead;
      const text = remainder + buf.subarray(0, bytesRead).toString("utf8");
      const lines = text.split("\n");
      remainder = lines.pop() ?? "";
      for (const line of lines) {
        if (!sawFirstTimestamp && line.startsWith("{")) {
          try {
            const firstObj = JSON.parse(line) as { timestamp?: number };
            if (typeof firstObj.timestamp === "number" && tel.llmCost) {
              tel = { ...tel, llmCost: { ...tel.llmCost, firstTickAt: tel.llmCost.firstTickAt ?? firstObj.timestamp } };
              sawFirstTimestamp = true;
            }
          } catch {}
        }
        const hasLlmPlanner = line.includes('"claude"') || line.includes('"openai"');
        const hasJev = line.includes('"jev"');
        if (!hasLlmPlanner && !hasJev) continue;
        const trimmed = line.trim();
        if (!trimmed.startsWith("{")) continue;
        try {
          const parsed = JSON.parse(trimmed) as Record<string, unknown>;
          tel = parseTickIntoTelemetry(parsed, tel).next;
          sawFirstTimestamp = true;
        } catch {}
      }
    }
  } finally {
    closeSync(fd);
  }
  return { tel, remainder };
}

export function createTelemetryWatcher(logsDir = "logs", dataDir = "data"): TelemetryWatcher {
  const byBot = new Map<string, BrainTelemetry>();
  const cursors = new Map<string, FileCursor>();
  const jsonCache = new Map<string, JsonCacheEntry<unknown>>();
  let eventSeq = 1;

  function readCachedJson<T>(filePath: string): T | null {
    if (!existsSync(filePath)) return null;
    try {
      const st = statSync(filePath);
      const cached = jsonCache.get(filePath);
      if (cached && cached.mtimeMs === st.mtimeMs) return cached.value as T;
      const parsed = JSON.parse(readFileSync(filePath, "utf8")) as T;
      jsonCache.set(filePath, { mtimeMs: st.mtimeMs, value: parsed });
      return parsed;
    } catch {
      return null;
    }
  }

  function findNewestJsonlForBot(botName: string): string | null {
    if (!existsSync(logsDir)) return null;
    const prefix = `${botName.toLowerCase()}-`;
    let bestPath: string | null = null;
    let bestMtime = 0;
    try {
      for (const name of readdirSync(logsDir)) {
        if (!name.endsWith(".jsonl") || !name.toLowerCase().startsWith(prefix)) continue;
        const full = join(logsDir, name);
        const st = statSync(full);
        // Only tail logs updated within the last 12 hours
        if (Date.now() - st.mtimeMs > 12 * 3600_000) continue;
        if (st.mtimeMs > bestMtime) {
          bestMtime = st.mtimeMs;
          bestPath = full;
        }
      }
    } catch {
      return null;
    }
    return bestPath;
  }

  return {
    poll(knownBots) {
      const newEvents: FeedEvent[] = [];

      // Also discover any bots with a `data/<bot>` folder updated recently
      const botSet = new Set<string>(knownBots);
      if (existsSync(dataDir)) {
        try {
          for (const d of readdirSync(dataDir)) {
            if (!d.startsWith(".")) botSet.add(d);
          }
        } catch {}
      }

      for (const botName of botSet) {
        let tel = byBot.get(botName) ?? defaultTelemetry(botName);

        // 1. Tail active `.jsonl` tick log (reading at most the tail 64 KB on initial attach)
        const jsonlPath = findNewestJsonlForBot(botName);
        if (jsonlPath) {
          try {
            const st = statSync(jsonlPath);
            let cur = cursors.get(botName);
            if (!cur || cur.path !== jsonlPath || st.size < cur.offset) {
              // Preserve cumulative cost if the bot rotated to a new `.jsonl` log file during this broadcast session
              const carriedCost = cur && cur.path !== jsonlPath ? tel.llmCost : emptyLlmCost();
              tel = { ...tel, llmCost: carriedCost ? { ...carriedCost } : emptyLlmCost() };
              const tailStart = Math.max(0, st.size - 65_536);
              let remainder = "";
              if (tailStart > 0) {
                const scanned = fastScanPrefixLlmUsage(jsonlPath, tailStart, tel);
                tel = scanned.tel;
                remainder = scanned.remainder;
              }
              cur = {
                path: jsonlPath,
                offset: tailStart,
                remainder,
              };
              cursors.set(botName, cur);
            }
            if (st.size > cur.offset) {
              const len = Math.min(262_144, st.size - cur.offset);
              const buf = Buffer.allocUnsafe(len);
              const fd = openSync(jsonlPath, "r");
              let bytesRead = 0;
              try {
                bytesRead = readSync(fd, buf, 0, len, cur.offset);
              } finally {
                closeSync(fd);
              }
              cur.offset += bytesRead;
              const text = cur.remainder + buf.subarray(0, bytesRead).toString("utf8");
              const lines = text.split("\n");
              cur.remainder = lines.pop() ?? "";
              for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed.startsWith("{")) continue;
                try {
                  const parsed = JSON.parse(trimmed) as Record<string, unknown>;
                  const res = parseTickIntoTelemetry(parsed, tel);
                  tel = res.next;
                  for (const ev of res.events) {
                    newEvents.push({ id: `ev-${eventSeq++}`, ...ev });
                  }
                } catch {}
              }
            }
          } catch {}
        }

        // 2. Enrich with persisted `data/<bot>/{known-recipes,known-transforms,bonds,sites}.json`
        const botDir = join(dataDir, botName);
        if (existsSync(botDir)) {
          const prevRecipeSet = new Set(tel.recipes);
          const recipesJson = readCachedJson<{ recipes?: Record<string, { output?: string }> }>(
            join(botDir, "known-recipes.json"),
          );
          if (recipesJson?.recipes) {
            const list = Object.keys(recipesJson.recipes);
            if (prevRecipeSet.size > 0 && list.length > prevRecipeSet.size) {
              for (const r of list) {
                if (!prevRecipeSet.has(r)) {
                  newEvents.push({
                    id: `ev-${eventSeq++}`,
                    at: Date.now(),
                    kind: "eureka",
                    actor: botName,
                    text: `Discovered recipe: ${r}`,
                  });
                }
              }
            }
            tel.recipes = list;
          }

          const transformsJson = readCachedJson<{
            transforms?: Record<string, { input: string; output: string; station: string }>;
          }>(join(botDir, "known-transforms.json"));
          if (transformsJson?.transforms) {
            tel.transforms = Object.values(transformsJson.transforms).map((t) => ({
              input: t.input,
              output: t.output,
              station: t.station,
            }));
          }

          const bondsJson = readCachedJson<
            Record<
              string,
              {
                trust?: number;
                familiarity?: number;
                reciprocity?: number;
                commitments?: { id?: string; status?: string }[];
              }
            >
          >(join(botDir, "bonds.json"));
          if (bondsJson) {
            const mapped: BrainTelemetry["bonds"] = {};
            for (const [peer, b] of Object.entries(bondsJson)) {
              mapped[peer] = {
                trust: num(b.trust, 0.3),
                familiarity: num(b.familiarity, 0),
                reciprocity: num(b.reciprocity, 0),
                pendingRestitution: Boolean(
                  b.commitments?.some((c) => c.id?.startsWith("restitution:") && c.status === "pending"),
                ),
              };
            }
            tel.bonds = mapped;
          }

          const sitesJson = readCachedJson<{ sites?: { kind: string; x: number; y: number; z: number; totalYield?: number }[] }>(
            join(botDir, "sites.json"),
          );
          if (sitesJson?.sites) {
            tel.sites = sitesJson.sites.map((s) => ({
              kind: s.kind,
              x: s.x,
              y: s.y,
              z: s.z,
              totalYield: s.totalYield ?? 0,
            }));
          }

          const baseJson = readCachedJson<{ chest?: { x?: number; y?: number; z?: number } | null }>(
            join(botDir, "base.json"),
          );
          if (
            baseJson?.chest &&
            typeof baseJson.chest.x === "number" &&
            typeof baseJson.chest.y === "number" &&
            typeof baseJson.chest.z === "number"
          ) {
            tel.baseChest = {
              x: Math.floor(baseJson.chest.x),
              y: Math.floor(baseJson.chest.y),
              z: Math.floor(baseJson.chest.z),
            };
          } else {
            tel.baseChest = null;
          }

          const chestsJson = readCachedJson<Record<string, { contents?: Record<string, number>; seenAt?: number }>>(
            join(botDir, "chests.json"),
          );
          if (chestsJson && typeof chestsJson === "object") {
            const parsedChests: RememberedBotChest[] = [];
            for (const [id, rec] of Object.entries(chestsJson)) {
              const m = /^pos:(-?\d+),(-?\d+),(-?\d+)$/.exec(id);
              if (!m || !rec || typeof rec !== "object") continue;
              const items = Object.entries(rec.contents ?? {})
                .filter(([, c]) => typeof c === "number" && c > 0)
                .map(([item, count]) => ({ item, count }))
                .sort((a, b) => b.count - a.count || a.item.localeCompare(b.item));
              parsedChests.push({
                id,
                x: Number(m[1]),
                y: Number(m[2]),
                z: Number(m[3]),
                seenAt: typeof rec.seenAt === "number" ? rec.seenAt : 0,
                items,
              });
            }
            tel.chests = parsedChests;
          }
        }

        byBot.set(botName, tel);
      }

      return { telemetryByBot: byBot, newEvents };
    },
  };
}

/**
 * Scores which AI character currently has the highest "broadcast drama / action salience"
 * so the Auto-Director camera smoothly features combat, spoken dialogue, building, or active exploration!
 */
export function scoreActorSalience(actor: BroadcastActor, now = Date.now()): { score: number; reason: string } {
  let score = 1.0;
  let reason = "Exploring the world";

  const speed = Math.hypot(actor.vx, actor.vz);
  if (speed > 0.05) {
    score += Math.min(1.5, speed * 8);
    reason = "On the move";
  }
  if (now - actor.lastSwingAt < 2_500) {
    score += 3.0;
    reason = actor.heldItem ? `Working with ${actor.heldItem}` : "Crafting & gathering";
  }
  if (actor.speech && now - actor.speech.at < 8_000) {
    score += 5.5;
    reason = `Speaking: "${actor.speech.text}"`;
  }
  const tel = actor.telemetry;
  if (tel) {
    if (tel.signals.alarm > 0.45) {
      score += tel.signals.alarm * 6.0;
      reason = `High alert (${tel.activeSkill ?? "defending"})`;
    } else if (tel.activeSkill && !tel.activeSkill.startsWith("idle")) {
      score += 2.0;
      reason = tel.activeSkill;
    }
    if (tel.signals.trouble > 0.4) {
      score += 1.5;
    }
  }
  return { score, reason };
}
