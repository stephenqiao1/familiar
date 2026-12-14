// Stage 4 Pillar 2 & 5: Cross-Biome Outpost Trade Logistics (`haul_cargo` skill).
// Connects geographically separated settlements (e.g. River Granary Town <-> Mountain Ore Outpost)
// via `chest_minecart` (rail), `chest_boat` (river/coast), or leaded chested `donkey`/`mule` caravans.

import type { Skill } from "@familiar/contracts";
import {
  doClose,
  doLeadEntity,
  doLoadCargo,
  doMoveItem,
  doOpen,
  doUnloadCargo,
  isCargoVehicleEntity,
  isContainer,
  isPackAnimalEntity,
  parseTarget,
  posId,
  scanBlocks,
  watched,
  type Block,
  type Entity,
  type MinecraftCtx,
} from "@familiar/minecraft";
import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";
import { ledgerStoreOf, type CargoMode, type LedgerRouteEntry } from "./ledger.js";

export interface CargoCarrierChoice {
  entity: Entity;
  mode: CargoMode;
  distance: number;
}

export interface HaulPlan {
  routeId: string | null;
  destName: string;
  destPos: Vec3;
  preferredMode: CargoMode | null;
  cargoItem: string | null;
}

const CARGO_SCAN_RADIUS = 24;
const DEST_CHEST_RADIUS = 8;

const MODE_PRIORITY: Record<CargoMode, number> = {
  rail: 0,
  boat: 1,
  caravan: 2,
};

export function cargoModeOfEntity(entity: Entity): CargoMode | null {
  const name = entity.name ?? "";
  if (name === "chest_minecart") return "rail";
  if (name === "chest_boat" || name.endsWith("_chest_boat")) return "boat";
  if (isPackAnimalEntity(entity)) return "caravan";
  return null;
}

/**
 * Selects the best nearby bulk cargo carrier (`chest_minecart` -> `chest_boat` -> chested `donkey`/`mule`),
 * honoring `preferredMode` first when present.
 */
export function chooseCargoCarrier(ctx: MinecraftCtx, preferredMode?: CargoMode | null): CargoCarrierChoice | null {
  const me = ctx.bot.entity?.position;
  if (!me) return null;
  const candidates: CargoCarrierChoice[] = [];

  for (const ent of Object.values(ctx.bot.entities ?? {})) {
    if (!ent || !ent.position || !isCargoVehicleEntity(ent)) continue;
    const mode = cargoModeOfEntity(ent);
    if (!mode) continue;
    const distance = ent.position.distanceTo(me);
    if (distance > CARGO_SCAN_RADIUS) continue;
    candidates.push({ entity: ent, mode, distance });
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    const prefA = preferredMode && a.mode === preferredMode ? 0 : 1;
    const prefB = preferredMode && b.mode === preferredMode ? 0 : 1;
    return prefA - prefB || MODE_PRIORITY[a.mode] - MODE_PRIORITY[b.mode] || a.distance - b.distance;
  });
  return candidates[0]!;
}

/**
 * Resolves a target (`route:<id>`, `pos:x,y,z`, destination settlement name, or auto-selected ledger route)
 * into a concrete `HaulPlan`.
 */
export function resolveHaulPlan(ctx: MinecraftCtx, target?: string): HaulPlan | null {
  const store = ledgerStoreOf(ctx);
  const routes = store.routes();
  const clean = target?.trim() ?? "";
  const lower = clean.toLowerCase();

  // 1. Explicit `route:<id>`
  if (lower.startsWith("route:")) {
    const id = clean.slice("route:".length).trim();
    const r = routes.find((rt) => rt.id.toLowerCase() === id.toLowerCase());
    if (r) return planFromRoute(r);
    return null;
  }

  // 2. Explicit coordinate `pos:x,y,z`
  if (clean) {
    const parsed = parseTarget(clean);
    if (parsed?.kind === "pos") {
      return {
        routeId: null,
        destName: `pos:${parsed.x},${parsed.y},${parsed.z}`,
        destPos: new Vec3(parsed.x, parsed.y, parsed.z),
        preferredMode: null,
        cargoItem: null,
      };
    }

    // 3. Match settlement destination name (e.g. `MountainQuarry` or `place:MountainQuarry`)
    const destQuery = lower.startsWith("place:") ? lower.slice("place:".length).trim() : lower;
    const byDest = routes.find((r) => r.destName.toLowerCase() === destQuery || r.id.toLowerCase() === destQuery);
    if (byDest) return planFromRoute(byDest);
  }

  // 4. Auto-pick the ledger route whose origin is nearest to the bot (or whose cargo is currently carried)
  if (routes.length === 0) return null;
  const me = ctx.bot.entity?.position ?? new Vec3(0, 64, 0);
  const inv = ctx.bot.inventory.items();
  const scored = routes
    .map((r) => {
      const originDist = new Vec3(r.origin.x, r.origin.y, r.origin.z).distanceTo(me);
      const carriesCargo = inv.some((i) => i.name === r.cargoItem && i.count > 0) ? 0 : 1;
      return { r, carriesCargo, originDist };
    })
    .sort((a, b) => a.carriesCargo - b.carriesCargo || a.originDist - b.originDist);

  return planFromRoute(scored[0]!.r);
}

function planFromRoute(r: LedgerRouteEntry): HaulPlan {
  return {
    routeId: r.id,
    destName: r.destName,
    destPos: new Vec3(r.dest.x, r.dest.y, r.dest.z),
    preferredMode: r.mode,
    cargoItem: r.cargoItem,
  };
}

function isPersonalGear(name: string): boolean {
  return (
    name.endsWith("_pickaxe") ||
    name.endsWith("_axe") ||
    name.endsWith("_sword") ||
    name.endsWith("_shovel") ||
    name.endsWith("_hoe") ||
    name.endsWith("_helmet") ||
    name.endsWith("_chestplate") ||
    name.endsWith("_leggings") ||
    name.endsWith("_boots") ||
    name === "shield" ||
    name === "bow" ||
    name === "crossbow" ||
    name === "writable_book" ||
    name === "written_book" ||
    name === "lead"
  );
}

function selectCargoToLoad(bot: Bot, cargoItem: string | null): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const item of bot.inventory.items()) {
    if (item.count <= 0 || isPersonalGear(item.name)) continue;
    if (cargoItem && item.name !== cargoItem) continue;
    counts.set(item.name, (counts.get(item.name) ?? 0) + item.count);
  }
  // If the route's exact cargo item wasn't carried, haul any non-gear surplus bulk stacks
  if (counts.size === 0 && cargoItem) {
    for (const item of bot.inventory.items()) {
      if (item.count <= 0 || isPersonalGear(item.name)) continue;
      counts.set(item.name, (counts.get(item.name) ?? 0) + item.count);
    }
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count: Math.min(64, count) }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);
}

function findDestinationChest(bot: Bot, destPos: Vec3): Block | null {
  const hits = scanBlocks(bot, isContainer, DEST_CHEST_RADIUS, 4);
  let best: { block: Block; dist: number } | null = null;
  for (const p of hits) {
    const b = bot.blockAt(p);
    if (!b || !isContainer(b.name)) continue;
    const dist = p.distanceTo(destPos);
    if (!best || dist < best.dist) best = { block: b, dist };
  }
  return best?.block ?? null;
}

/**
 * Stage 4 Cross-Biome Freight Skill (`haul_cargo`):
 * Loads bulk trade goods onto a `chest_minecart`, `chest_boat`, or leaded chested `donkey`/`mule`,
 * transits between linked settlements (e.g. River Granary Town <-> Mountain Ore Outpost),
 * unloads into the destination outpost chest, and credits the merchant on the civic ledger.
 */
export const haulCargo: Skill<MinecraftCtx> = {
  name: "haul_cargo",
  description:
    "Haul bulk cargo between linked settlements or outposts (route:<id>, place:<dest>, pos:x,y,z, or auto) using chest_minecart, chest_boat, or pack-animal caravan.",
  parts: ["legs", "hands", "head"],
  demanding: true,

  canRun(ctx, target) {
    const plan = resolveHaulPlan(ctx, target);
    if (!plan) return false;
    const carrier = chooseCargoCarrier(ctx, plan.preferredMode);
    const cargo = selectCargoToLoad(ctx.bot, plan.cargoItem);
    return carrier !== null || cargo.length > 0;
  },

  async run(ctx, target, signal) {
    const { bot } = ctx;
    const plan = resolveHaulPlan(ctx, target);
    if (!plan) return { status: "failed", reason: "no cross-biome trade route or destination specified" };

    const carrier = chooseCargoCarrier(ctx, plan.preferredMode);
    const cargoToLoad = selectCargoToLoad(bot, plan.cargoItem);
    let loadedCounts: Record<string, number> = {};

    // 1. Load cargo into the chosen bulk carrier at the origin settlement
    if (carrier && cargoToLoad.length > 0) {
      const walkCarrier = await ctx.locomotion.goTo(carrier.entity.position, { range: 3 }, signal);
      if (signal.aborted) return { status: "interrupted" };
      if (walkCarrier.status === "done") {
        const loaded = await watched(
          bot,
          "open",
          {},
          () => doLoadCargo(bot, carrier.entity, cargoToLoad, signal),
          signal,
        );
        if (signal.aborted) return { status: "interrupted" };
        if (loaded) loadedCounts = loaded;
        if (carrier.mode === "caravan") {
          await doLeadEntity(bot, carrier.entity).catch(() => false);
        }
      }
    }

    // 2. Transit to the destination outpost
    const transit = await ctx.locomotion.goTo(plan.destPos, { range: 4 }, signal);
    if (signal.aborted) return { status: "interrupted" };
    if (transit.status !== "done") return transit;

    // 3. Unload carrier if present at destination
    let deliveredCounts: Record<string, number> = { ...loadedCounts };
    const destCarrier = chooseCargoCarrier(ctx, plan.preferredMode);
    if (destCarrier) {
      const unloaded = await watched(
        bot,
        "open",
        {},
        () => doUnloadCargo(bot, destCarrier.entity, undefined, signal),
        signal,
      );
      if (signal.aborted) return { status: "interrupted" };
      if (unloaded && Object.keys(unloaded).length > 0) {
        deliveredCounts = unloaded;
      }
    }

    // 4. Deposit delivered cargo into destination settlement chest if present
    const destChest = findDestinationChest(bot, plan.destPos);
    const deposited: Record<string, number> = {};
    if (destChest) {
      const toBank = Object.keys(deliveredCounts).length > 0
        ? Object.entries(deliveredCounts).map(([name, count]) => ({ name, count }))
        : cargoToLoad;
      const win = await watched(bot, "open", { block: destChest.position }, () => doOpen(bot, destChest, signal), signal);
      if (win) {
        try {
          for (const item of toBank) {
            if (signal.aborted) break;
            const stacks = bot.inventory.items().filter((i) => i.name === item.name);
            const qty = Math.min(item.count, stacks.reduce((s, i) => s + i.count, 0));
            if (!stacks[0] || qty <= 0) continue;
            await watched(bot, "move_item", {}, () => doMoveItem(win, stacks[0]!.type, qty, "in"), signal);
            deposited[item.name] = (deposited[item.name] ?? 0) + qty;
          }
          const liveContents: Record<string, number> = {};
          for (const it of win.containerItems()) {
            liveContents[it.name] = (liveContents[it.name] ?? 0) + it.count;
          }
          ctx.chests.remember(posId(destChest.position), liveContents, Date.now());
        } finally {
          await watched(bot, "close", {}, () => doClose(bot));
        }
      }
    }

    const totalDelivered = Object.values(Object.keys(deposited).length ? deposited : deliveredCounts).reduce(
      (s, c) => s + c,
      0,
    );
    const store = ledgerStoreOf(ctx);
    const freightCredit = 2 + Math.floor(totalDelivered / 16);
    store.adjustCredit(bot.username || "Bot", freightCredit, "copper_ingot");

    return {
      status: "done",
      changes: {
        route: plan.routeId ?? plan.destName,
        mode: carrier?.mode ?? "foot",
        delivered: Object.keys(deposited).length ? deposited : deliveredCounts,
        freightCredit,
      },
    };
  },
};
