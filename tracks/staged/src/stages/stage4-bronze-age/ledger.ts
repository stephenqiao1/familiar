// Stage 4 Pillar 3: Literacy, Civic Lectern Ledgers & Extended-Mind Multi-Hour Coordination.
// Encodes multi-hour public works (`TASK`), standardized unit-of-account balances (`CREDIT`),
// asynchronous market contracts (`ORDER`), and written civic rules (`LAW`) into plain-text
// Minecraft `writable_book` pages placed on public `lectern`s.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { Skill } from "@familiar/contracts";
import {
  doPlaceBookOnLectern,
  doReadLectern,
  doWriteBook,
  MAX_BOOK_PAGE_CHARS,
  MAX_BOOK_PAGES,
  parseTarget,
  scanBlocks,
  watched,
  type Block,
  type MinecraftCtx,
} from "@familiar/minecraft";
import { Vec3 } from "vec3";
import { settleLedgerOrder } from "./economy.js";

export type PublicWorkKind = "wall" | "road" | "canal" | "dock" | "rail";

export type CargoMode = "rail" | "boat" | "caravan";

export interface LedgerPos {
  x: number;
  y: number;
  z: number;
}

export interface LedgerTaskEntry {
  kind: "task";
  id: string;
  workKind: PublicWorkKind;
  origin: LedgerPos;
  end?: LedgerPos;
  radius?: number;
  material: string;
  done: number;
  total: number;
  status: "open" | "done";
  claimedBy?: string;
}

export interface LedgerCreditEntry {
  kind: "credit";
  actor: string;
  balance: number;
  unit: string;
}

export interface LedgerOrderEntry {
  kind: "order";
  id: string;
  giveItem: string;
  giveCount: number;
  wantItem: string;
  wantCount: number;
  poster: string;
  status: "open" | "filled";
}

export interface LedgerLawEntry {
  kind: "law";
  subject: string;
  rule: string;
}

export interface LedgerRouteEntry {
  kind: "route";
  id: string;
  originName: string;
  origin: LedgerPos;
  destName: string;
  dest: LedgerPos;
  mode: CargoMode;
  cargoItem: string;
}

export type LedgerEntry = LedgerTaskEntry | LedgerCreditEntry | LedgerOrderEntry | LedgerLawEntry | LedgerRouteEntry;

export interface SavedCivicLedger {
  lecternPos: LedgerPos | null;
  syncedAt: number;
  entries: LedgerEntry[];
}

export interface CivicLedgerStore {
  lecternPos(): LedgerPos | null;
  setLecternPos(pos: LedgerPos | null): void;
  syncedAt(): number;
  entries(): LedgerEntry[];
  saved(): SavedCivicLedger;
  syncFromPages(pos: LedgerPos, pages: readonly string[], now?: number): number;
  upsertTask(task: LedgerTaskEntry): void;
  updateTaskProgress(id: string, done: number, total: number): void;
  claimTask(id: string, actor: string): boolean;
  adjustCredit(actor: string, delta: number, unit?: string): number;
  creditOf(actor: string): number;
  upsertOrder(order: LedgerOrderEntry): void;
  fillOrder(id: string): boolean;
  upsertLaw(subject: string, rule: string): void;
  upsertRoute(route: LedgerRouteEntry): void;
  openTasks(): LedgerTaskEntry[];
  openOrders(): LedgerOrderEntry[];
  laws(): LedgerLawEntry[];
  routes(): LedgerRouteEntry[];
  toPages(): string[];
  describeForPlanner(botName: string): string[];
}

const VALID_WORK_KINDS = new Set<PublicWorkKind>(["wall", "road", "canal", "dock", "rail"]);
const VALID_CARGO_MODES = new Set<CargoMode>(["rail", "boat", "caravan"]);

function parseCoord(raw: string): LedgerPos | null {
  const m = /^(-?\d+),(-?\d+),(-?\d+)$/.exec(raw.trim());
  if (!m) return null;
  return { x: Number(m[1]), y: Number(m[2]), z: Number(m[3]) };
}

function formatCoord(p: LedgerPos): string {
  return `${Math.floor(p.x)},${Math.floor(p.y)},${Math.floor(p.z)}`;
}

/** Parses one structured line from a civic `lectern` book into a `LedgerEntry`, or `null` for comments/prose. */
export function parseLedgerLine(line: string): LedgerEntry | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) return null;
  const tokens = trimmed.split(/\s+/);
  const tag = tokens[0]?.toUpperCase();

  if (tag === "TASK" && tokens.length >= 6) {
    // Format: TASK <id> <wall|road|canal|dock|rail> <x,y,z[->x2,y2,z2]> [r=N] <material> <done>/<total> [open|done] [@Actor]
    const id = tokens[1]!;
    const workKind = tokens[2] as PublicWorkKind;
    if (!VALID_WORK_KINDS.has(workKind)) return null;
    const span = tokens[3]!;
    let origin: LedgerPos | null = null;
    let end: LedgerPos | undefined;
    if (span.includes("->")) {
      const [a, b] = span.split("->");
      origin = a ? parseCoord(a) : null;
      const parsedEnd = b ? parseCoord(b) : null;
      if (!origin || !parsedEnd) return null;
      end = parsedEnd;
    } else {
      origin = parseCoord(span);
      if (!origin) return null;
    }
    let idx = 4;
    let radius: number | undefined;
    if (tokens[idx]?.startsWith("r=")) {
      const r = Number(tokens[idx]!.slice(2));
      if (Number.isFinite(r) && r > 0) radius = Math.floor(r);
      idx++;
    }
    const material = tokens[idx++] ?? "stone_bricks";
    const frac = /^(\d+)\/(\d+)$/.exec(tokens[idx++] ?? "");
    if (!frac) return null;
    const done = Number(frac[1]);
    const total = Number(frac[2]);
    let status: "open" | "done" = done >= total && total > 0 ? "done" : "open";
    let claimedBy: string | undefined;
    for (; idx < tokens.length; idx++) {
      const t = tokens[idx]!;
      if (t === "done" || t === "open") status = t;
      else if (t.startsWith("@") && t.length > 1) claimedBy = t.slice(1);
    }
    return {
      kind: "task",
      id,
      workKind,
      origin,
      ...(end ? { end } : {}),
      ...(radius !== undefined ? { radius } : {}),
      material,
      done,
      total,
      status,
      ...(claimedBy ? { claimedBy } : {}),
    };
  }

  if (tag === "CREDIT" && tokens.length >= 3) {
    // Format: CREDIT <Actor> <+N|-N|N> [unit]
    const actor = tokens[1]!;
    const balance = Number(tokens[2]);
    if (!Number.isFinite(balance)) return null;
    const unit = tokens[3] ?? "copper_ingot";
    return { kind: "credit", actor, balance, unit };
  }

  if (tag === "ORDER" && tokens.length >= 7) {
    // Format: ORDER <id> <giveCount> <giveItem> -> <wantCount> <wantItem> [@Poster] [open|filled]
    const id = tokens[1]!;
    const giveCount = Number(tokens[2]);
    const giveItem = tokens[3]!;
    const arrow = tokens[4];
    const wantCount = Number(tokens[5]);
    const wantItem = tokens[6]!;
    if (arrow !== "->" || !Number.isFinite(giveCount) || !Number.isFinite(wantCount)) return null;
    let poster = "Civic";
    let status: "open" | "filled" = "open";
    for (let i = 7; i < tokens.length; i++) {
      const t = tokens[i]!;
      if (t.startsWith("@") && t.length > 1) poster = t.slice(1);
      else if (t === "open" || t === "filled") status = t;
    }
    return { kind: "order", id, giveItem, giveCount, wantItem, wantCount, poster, status };
  }

  if (tag === "LAW" && tokens.length >= 3) {
    // Format: LAW <subject> <rule...>
    return { kind: "law", subject: tokens[1]!, rule: tokens.slice(2).join(" ") };
  }

  if (tag === "ROUTE" && tokens.length >= 5) {
    // Format: ROUTE <id> <OriginName>@<x,y,z>-><DestName>@<x2,y2,z2> <rail|boat|caravan> <cargoItem>
    const id = tokens[1]!;
    const span = tokens[2]!;
    const mode = tokens[3] as CargoMode;
    const cargoItem = tokens[4]!;
    if (!VALID_CARGO_MODES.has(mode) || !span.includes("->")) return null;
    const [left, right] = span.split("->");
    const parseNamed = (raw: string | undefined): { name: string; pos: LedgerPos } | null => {
      if (!raw || !raw.includes("@")) return null;
      const atIdx = raw.lastIndexOf("@");
      const name = raw.slice(0, atIdx).trim();
      const pos = parseCoord(raw.slice(atIdx + 1));
      return name && pos ? { name, pos } : null;
    };
    const a = parseNamed(left);
    const b = parseNamed(right);
    if (!a || !b) return null;
    return {
      kind: "route",
      id,
      originName: a.name,
      origin: a.pos,
      destName: b.name,
      dest: b.pos,
      mode,
      cargoItem,
    };
  }

  return null;
}

/** Formats one `LedgerEntry` into a compact single line suitable for Minecraft `writable_book` pages. */
export function formatLedgerLine(entry: LedgerEntry): string {
  switch (entry.kind) {
    case "task": {
      const span = entry.end ? `${formatCoord(entry.origin)}->${formatCoord(entry.end)}` : formatCoord(entry.origin);
      const rad = entry.radius !== undefined ? ` r=${entry.radius}` : "";
      const claim = entry.claimedBy ? ` @${entry.claimedBy}` : "";
      return `TASK ${entry.id} ${entry.workKind} ${span}${rad} ${entry.material} ${entry.done}/${entry.total} ${entry.status}${claim}`;
    }
    case "credit": {
      const sign = entry.balance >= 0 ? "+" : "";
      return `CREDIT ${entry.actor} ${sign}${entry.balance} ${entry.unit}`;
    }
    case "order":
      return `ORDER ${entry.id} ${entry.giveCount} ${entry.giveItem} -> ${entry.wantCount} ${entry.wantItem} @${entry.poster} ${entry.status}`;
    case "law":
      return `LAW ${entry.subject} ${entry.rule}`;
    case "route":
      return `ROUTE ${entry.id} ${entry.originName}@${formatCoord(entry.origin)}->${entry.destName}@${formatCoord(entry.dest)} ${entry.mode} ${entry.cargoItem}`;
  }
}

/** Parses all structured entries from an array of Minecraft book pages. */
export function parseLedgerPages(pages: readonly string[]): LedgerEntry[] {
  const entries: LedgerEntry[] = [];
  for (const page of pages) {
    for (const line of page.split(/\r?\n/)) {
      const parsed = parseLedgerLine(line);
      if (parsed) entries.push(parsed);
    }
  }
  return entries;
}

/** Packs structured ledger entries into paginated Minecraft `writable_book` pages (`<= 256` chars/page, `<= 100` pages). */
export function serializeLedgerPages(entries: readonly LedgerEntry[]): string[] {
  if (entries.length === 0) return ["# Civic Ledger"];
  const pages: string[] = [];
  let current = "";
  for (const entry of entries) {
    const line = formatLedgerLine(entry).slice(0, MAX_BOOK_PAGE_CHARS);
    const candidate = current ? `${current}\n${line}` : line;
    if (candidate.length <= MAX_BOOK_PAGE_CHARS) {
      current = candidate;
    } else {
      if (current) pages.push(current);
      if (pages.length >= MAX_BOOK_PAGES) break;
      current = line;
    }
  }
  if (current && pages.length < MAX_BOOK_PAGES) pages.push(current);
  return pages;
}

export function createCivicLedgerStore(saved?: Partial<SavedCivicLedger> | null): CivicLedgerStore {
  let lectern: LedgerPos | null = saved?.lecternPos ?? null;
  let lastSync = typeof saved?.syncedAt === "number" ? saved.syncedAt : 0;
  let list: LedgerEntry[] = Array.isArray(saved?.entries) ? saved.entries.map((e) => ({ ...e })) : [];

  const upsertTask = (task: LedgerTaskEntry) => {
    const idx = list.findIndex((e) => e.kind === "task" && e.id === task.id);
    const normalized: LedgerTaskEntry = {
      ...task,
      status: task.done >= task.total && task.total > 0 ? "done" : task.status,
    };
    if (idx >= 0) list[idx] = normalized;
    else list.push(normalized);
  };

  return {
    lecternPos: () => (lectern ? { ...lectern } : null),
    setLecternPos(pos) {
      lectern = pos ? { x: Math.floor(pos.x), y: Math.floor(pos.y), z: Math.floor(pos.z) } : null;
    },
    syncedAt: () => lastSync,
    entries: () => list.map((e) => ({ ...e })),
    saved: () => ({
      lecternPos: lectern ? { ...lectern } : null,
      syncedAt: lastSync,
      entries: list.map((e) => ({ ...e })),
    }),
    syncFromPages(pos, pages, now = Date.now()) {
      lectern = { x: Math.floor(pos.x), y: Math.floor(pos.y), z: Math.floor(pos.z) };
      lastSync = now;
      const parsed = parseLedgerPages(pages);
      if (parsed.length > 0 || pages.length > 0) {
        list = parsed;
      }
      return parsed.length;
    },
    upsertTask,
    updateTaskProgress(id, done, total) {
      const existing = list.find((e): e is LedgerTaskEntry => e.kind === "task" && e.id === id);
      if (!existing) return;
      existing.done = Math.max(0, done);
      existing.total = Math.max(0, total);
      existing.status = existing.total > 0 && existing.done >= existing.total ? "done" : "open";
    },
    claimTask(id, actor) {
      const existing = list.find((e): e is LedgerTaskEntry => e.kind === "task" && e.id === id);
      if (!existing || existing.status === "done") return false;
      existing.claimedBy = actor;
      return true;
    },
    adjustCredit(actor, delta, unit = "copper_ingot") {
      const existing = list.find(
        (e): e is LedgerCreditEntry => e.kind === "credit" && e.actor.toLowerCase() === actor.toLowerCase(),
      );
      if (existing) {
        existing.balance = Math.round((existing.balance + delta) * 100) / 100;
        return existing.balance;
      }
      const next = Math.round(delta * 100) / 100;
      list.push({ kind: "credit", actor, balance: next, unit });
      return next;
    },
    creditOf(actor) {
      const existing = list.find(
        (e): e is LedgerCreditEntry => e.kind === "credit" && e.actor.toLowerCase() === actor.toLowerCase(),
      );
      return existing?.balance ?? 0;
    },
    upsertOrder(order) {
      const idx = list.findIndex((e) => e.kind === "order" && e.id === order.id);
      if (idx >= 0) list[idx] = { ...order };
      else list.push({ ...order });
    },
    fillOrder(id) {
      const existing = list.find((e): e is LedgerOrderEntry => e.kind === "order" && e.id === id);
      if (!existing || existing.status === "filled") return false;
      existing.status = "filled";
      return true;
    },
    upsertLaw(subject, rule) {
      const idx = list.findIndex((e) => e.kind === "law" && e.subject === subject);
      if (idx >= 0) list[idx] = { kind: "law", subject, rule };
      else list.push({ kind: "law", subject, rule });
    },
    upsertRoute(route) {
      const idx = list.findIndex((e) => e.kind === "route" && e.id === route.id);
      if (idx >= 0) list[idx] = { ...route };
      else list.push({ ...route });
    },
    openTasks: () => list.filter((e): e is LedgerTaskEntry => e.kind === "task" && e.status === "open"),
    openOrders: () => list.filter((e): e is LedgerOrderEntry => e.kind === "order" && e.status === "open"),
    laws: () => list.filter((e): e is LedgerLawEntry => e.kind === "law"),
    routes: () => list.filter((e): e is LedgerRouteEntry => e.kind === "route"),
    toPages: () => serializeLedgerPages(list),
    describeForPlanner(botName) {
      const open = list.filter((e): e is LedgerTaskEntry => e.kind === "task" && e.status === "open");
      const orders = list.filter((e): e is LedgerOrderEntry => e.kind === "order" && e.status === "open");
      const routes = list.filter((e): e is LedgerRouteEntry => e.kind === "route");
      const credit = list.find(
        (e): e is LedgerCreditEntry => e.kind === "credit" && e.actor.toLowerCase() === botName.toLowerCase(),
      );
      if (!lectern && open.length === 0 && orders.length === 0 && routes.length === 0 && !credit) return [];
      const parts: string[] = [];
      if (open.length > 0) {
        const top = open
          .slice(0, 3)
          .map((t) => `${t.id} (${t.workKind} ${t.done}/${t.total} ${t.material}${t.claimedBy ? `, @${t.claimedBy}` : ""})`)
          .join("; ");
        parts.push(`active public works: ${top}`);
      }
      if (orders.length > 0) {
        const topOrders = orders
          .slice(0, 2)
          .map((o) => `${o.id}: ${o.giveCount} ${o.giveItem} -> ${o.wantCount} ${o.wantItem}`)
          .join("; ");
        parts.push(`open orders: ${topOrders}`);
      }
      if (routes.length > 0) {
        const topRoutes = routes
          .slice(0, 2)
          .map((r) => `${r.id}: ${r.originName}->${r.destName} (${r.mode}, ${r.cargoItem})`)
          .join("; ");
        parts.push(`trade routes: ${topRoutes}`);
      }
      if (credit) {
        const sign = credit.balance >= 0 ? "+" : "";
        parts.push(`your civic credit: ${sign}${credit.balance} ${credit.unit}`);
      }
      const where = lectern ? ` at ${formatCoord(lectern)}` : "";
      return [
        parts.length > 0
          ? `Civic ledger${where}: ${parts.join(" | ")}.`
          : `Civic lectern known${where} (use use_ledger to read or post multi-hour public work tasks).`,
      ];
    },
  };
}

export const stagedLedgerFile = (botName: string) => `data/${botName}/ledger.json`;

export async function loadCivicLedger(file: string): Promise<CivicLedgerStore> {
  try {
    const raw = JSON.parse(await readFile(file, "utf8")) as unknown;
    return createCivicLedgerStore(
      raw !== null && typeof raw === "object" && !Array.isArray(raw) ? (raw as Partial<SavedCivicLedger>) : null,
    );
  } catch {
    return createCivicLedgerStore();
  }
}

export async function saveCivicLedger(store: CivicLedgerStore, file: string): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(store.saved(), null, 2)}\n`);
}

// WeakMap association keeps `@familiar/minecraft`'s `MinecraftCtx` completely free of Stage-4-specific types.
const ledgerByCtx = new WeakMap<MinecraftCtx, CivicLedgerStore>();

export function attachLedgerStore(ctx: MinecraftCtx, store: CivicLedgerStore): void {
  ledgerByCtx.set(ctx, store);
}

export function ledgerStoreOf(ctx: MinecraftCtx): CivicLedgerStore {
  let store = ledgerByCtx.get(ctx);
  if (!store) {
    store = createCivicLedgerStore();
    ledgerByCtx.set(ctx, store);
  }
  return store;
}

const LECTERN_SCAN_RADIUS = 24;

function findLecternBlock(ctx: MinecraftCtx, target?: string): Block | null {
  const { bot } = ctx;
  const parsed = target ? parseTarget(target) : null;
  if (parsed?.kind === "pos") {
    const b = bot.blockAt(new Vec3(parsed.x, parsed.y, parsed.z));
    if (b?.name === "lectern") return b;
  }
  const remembered = ledgerStoreOf(ctx).lecternPos();
  if (remembered) {
    const b = bot.blockAt(new Vec3(remembered.x, remembered.y, remembered.z));
    if (b?.name === "lectern") return b;
  }
  const found = scanBlocks(bot, (name) => name === "lectern", LECTERN_SCAN_RADIUS, 4);
  for (const pos of found) {
    const b = bot.blockAt(pos);
    if (b?.name === "lectern") return b;
  }
  return null;
}

/**
 * Stage 4 Civic Literacy Skill (`use_ledger`):
 * Reads or updates the town's public `lectern` book (`TASK`, `CREDIT`, `ORDER`, `LAW`),
 * allowing a 3-branch biological brain to coordinate multi-hour public works and trade across bots.
 */
export const useLedger: Skill<MinecraftCtx> = {
  name: "use_ledger",
  description:
    "Read or update a nearby civic lectern book (read, sync, post:wall|road|canal|dock|rail, claim:<taskId>, fill:<orderId>, or post_order:<giveN>:<giveItem>:<wantN>:<wantItem>) to coordinate multi-hour public works, credits, and trade orders.",
  parts: ["legs", "hands", "head"],
  demanding: true,

  canRun(ctx, target) {
    const lectern = findLecternBlock(ctx, target);
    if (lectern) return true;
    // Allow writing a carried `writable_book` directly if posting/syncing/filling without a placed lectern yet
    const t = target?.trim().toLowerCase() ?? "";
    if (t.startsWith("post:") || t.startsWith("post_order:") || t.startsWith("fill:") || t === "sync") {
      return ctx.bot.inventory.items().some((i) => i.name === "writable_book");
    }
    return false;
  },

  async run(ctx, target, signal) {
    const { bot } = ctx;
    const store = ledgerStoreOf(ctx);
    const clean = target?.trim() ?? "read";
    const lower = clean.toLowerCase();
    const lectern = findLecternBlock(ctx, target);

    if (lectern) {
      const walk = await ctx.locomotion.goTo(lectern.position, { range: 2, see: true }, signal);
      if (signal.aborted) return { status: "interrupted" };
      if (walk.status !== "done") return walk;
      store.setLecternPos({ x: lectern.position.x, y: lectern.position.y, z: lectern.position.z });
    }

    // Mode 1: Read civic lectern
    if (!lower || lower === "read" || lower.startsWith("pos:")) {
      if (!lectern) return { status: "failed", reason: "no lectern found nearby" };
      const data = await watched(bot, "open", { block: lectern.position }, () => doReadLectern(bot, lectern, signal), signal);
      if (signal.aborted) return { status: "interrupted" };
      if (!data) return { status: "failed", reason: "could not read lectern" };
      if (data.empty) {
        return { status: "done", reason: "lectern has no book yet", changes: { ledgerEntries: 0 } };
      }
      const count = store.syncFromPages(
        { x: lectern.position.x, y: lectern.position.y, z: lectern.position.z },
        data.pages,
        Date.now(),
      );
      ctx.log(`use_ledger: read ${count} civic entries from lectern at ${formatCoord(lectern.position)}`);
      return { status: "done", changes: { ledgerEntries: count, openTasks: store.openTasks().length } };
    }

    // Mode 2: Claim an existing open task
    if (lower.startsWith("claim:")) {
      const taskId = clean.slice("claim:".length).trim();
      if (!taskId) return { status: "failed", reason: "missing task id to claim" };
      const claimed = store.claimTask(taskId, bot.username || "Bot");
      if (!claimed) return { status: "failed", reason: `no open task "${taskId}" in civic ledger` };
    }

    // Mode 3: Post a new public work task (e.g. `post:wall`, `post:road`, `post:canal`)
    if (lower.startsWith("post:")) {
      const kindRaw = lower.slice("post:".length).trim() as PublicWorkKind;
      if (!VALID_WORK_KINDS.has(kindRaw)) {
        return { status: "failed", reason: `unknown public work kind "${kindRaw}" (use wall|road|canal|dock|rail)` };
      }
      const origin = ctx.base.camp ?? bot.entity.position.floored();
      const id = `${kindRaw}_${Math.floor(origin.x)}_${Math.floor(origin.z)}`;
      const defaultMat =
        kindRaw === "road"
          ? "stone_brick_slab"
          : kindRaw === "dock"
            ? "oak_planks"
            : kindRaw === "rail"
              ? "rail"
              : "stone_bricks";
      const end =
        kindRaw === "road" || kindRaw === "canal" || kindRaw === "rail"
          ? { x: Math.floor(origin.x) + 16, y: Math.floor(origin.y), z: Math.floor(origin.z) }
          : undefined;
      store.upsertTask({
        kind: "task",
        id,
        workKind: kindRaw,
        origin: { x: Math.floor(origin.x), y: Math.floor(origin.y), z: Math.floor(origin.z) },
        ...(end ? { end } : { radius: kindRaw === "wall" ? 10 : undefined }),
        material: defaultMat,
        done: 0,
        total: kindRaw === "wall" ? 120 : 32,
        status: "open",
        claimedBy: bot.username || "Bot",
      });
    }

    // Mode 4: Settle an open asynchronous ORDER (`fill:<orderId>`)
    if (lower.startsWith("fill:")) {
      const orderId = clean.slice("fill:".length).trim();
      const settled = settleLedgerOrder(store, orderId, bot.username || "Bot");
      if (!settled.settled) {
        return { status: "failed", reason: settled.reason ?? `could not settle order "${orderId}"` };
      }
      ctx.log(`use_ledger: settled order ${orderId} (+${settled.creditValue} copper_ingot for ${bot.username || "Bot"})`);
    }

    // Mode 5: Post a new asynchronous ORDER (`post_order:<giveCount>:<giveItem>:<wantCount>:<wantItem>`)
    if (lower.startsWith("post_order:")) {
      const parts = clean.slice("post_order:".length).trim().split(":");
      const giveCount = Number(parts[0]);
      const giveItem = parts[1]?.trim();
      const wantCount = Number(parts[2]);
      const wantItem = parts[3]?.trim();
      if (!giveItem || !wantItem || !Number.isFinite(giveCount) || !Number.isFinite(wantCount) || giveCount <= 0 || wantCount <= 0) {
        return { status: "failed", reason: "invalid post_order format (use post_order:<giveN>:<giveItem>:<wantN>:<wantItem>)" };
      }
      const orderId = `o${store.entries().filter((e) => e.kind === "order").length + 1}`;
      store.upsertOrder({
        kind: "order",
        id: orderId,
        giveItem,
        giveCount,
        wantItem,
        wantCount,
        poster: bot.username || "Bot",
        status: "open",
      });
    }

    // Persist updated pages into a carried `writable_book` (and place on empty lectern if present)
    const hasWritable = bot.inventory.items().some((i) => i.name === "writable_book");
    let wroteBook = false;
    if (hasWritable) {
      wroteBook = await doWriteBook(bot, store.toPages());
      if (wroteBook && lectern && lectern.getProperties?.()?.has_book === false) {
        await doPlaceBookOnLectern(bot, lectern);
      }
    }

    return {
      status: "done",
      changes: {
        ledgerEntries: store.entries().length,
        wroteBook,
      },
    };
  },
};
