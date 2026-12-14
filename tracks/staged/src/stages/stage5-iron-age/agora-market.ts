// Stage 5 Pillar 4: Liquid Coined Agora Markets & Enforceable Commercial Contracts (`trade_agora`).
// Standardized tri-metallic bearer coinage (`iron_nugget` chalkous = 1, `gold_nugget` obol = 4,
// `iron_ingot` = 9, `gold_ingot` stater = 36, `emerald` tetradrachm = 72), physical `barrel` market stalls
// enabling instant stranger-to-stranger spot clearing, and collateralized deadline contracts.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { definePlannedSkill, type Skill } from "@familiar/contracts";
import {
  carriedCount,
  doClose,
  doCraft,
  doMoveItem,
  doOpen,
  doWriteSign,
  scanBlocks,
  watched,
  type Block,
  type MinecraftCtx,
} from "@familiar/minecraft";
import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";

const AGORA_SCAN_RADIUS = 20;

/**
 * Tri-metallic Classical coinage values in `chalkous` (`1`) base units,
 * honoring exact 1:9 Minecraft ingot-to-nugget crafting parity (`iron_ingot` = 9, `gold_ingot` = 36).
 */
export const COIN_DENOMINATIONS_CHALKOI: Record<string, number> = {
  iron_nugget: 1, // chalkous
  gold_nugget: 4, // obol
  iron_ingot: 9, // 9 chalkoi
  gold_ingot: 36, // stater (9 obols)
  emerald: 72, // tetradrachm
};

const ORDERED_COIN_ITEMS = ["emerald", "gold_ingot", "iron_ingot", "gold_nugget", "iron_nugget"] as const;

export function isCoinItem(name: string): boolean {
  return name in COIN_DENOMINATIONS_CHALKOI;
}

export function coinValueChalkoi(name: string): number {
  return COIN_DENOMINATIONS_CHALKOI[name] ?? 0;
}

export function carriedCoinWealthChalkoi(inventory: Record<string, number>): number {
  let total = 0;
  for (const [name, count] of Object.entries(inventory)) {
    if (count > 0 && isCoinItem(name)) {
      total += count * coinValueChalkoi(name);
    }
  }
  return total;
}

export function formatCoinAmount(chalkoi: number): string {
  const n = Math.max(0, Math.round(chalkoi));
  const staters = Math.floor(n / 36);
  const rem1 = n % 36;
  const obols = Math.floor(rem1 / 4);
  const chalks = rem1 % 4;
  const parts: string[] = [];
  if (staters > 0) parts.push(`${staters} stater${staters === 1 ? "" : "s"}`);
  if (obols > 0) parts.push(`${obols} obol${obols === 1 ? "" : "s"}`);
  if (chalks > 0 || parts.length === 0) parts.push(`${chalks} chalko${chalks === 1 ? "us" : "i"}`);
  return `${parts.join(", ")} (${n}ch)`;
}

export interface CoinPaymentSelection {
  coins: Record<string, number>;
  totalChalkoi: number;
  overpaymentChalkoi: number;
  /** Non-null (`"gold_ingot"` or `"iron_ingot"`) when subdividing 1 ingot into 9 nuggets eliminates overpayment. */
  needsSubdivideIngot: "gold_ingot" | "iron_ingot" | null;
}

/**
 * Selects a physical bearer-coin tender from `inventory` to cover `priceChalkoi` with minimal overpayment,
 * flagging when subdividing an ingot into 9 nuggets (`iron_nugget` / `gold_nugget`) yields exact change.
 */
export function selectCoinPayment(
  inventory: Record<string, number>,
  priceChalkoi: number,
): CoinPaymentSelection | null {
  const needed = Math.max(1, Math.ceil(priceChalkoi));
  if (carriedCoinWealthChalkoi(inventory) < needed) return null;

  const chosen: Record<string, number> = {};
  let paid = 0;

  // 1. Greedy pass from largest denomination that doesn't exceed remaining deficit
  let rem = needed;
  const avail: Record<string, number> = {};
  for (const k of ORDERED_COIN_ITEMS) avail[k] = Math.max(0, Math.floor(inventory[k] ?? 0));

  for (const coin of ORDERED_COIN_ITEMS) {
    const val = coinValueChalkoi(coin);
    const take = Math.min(avail[coin]!, Math.floor(rem / val));
    if (take > 0) {
      chosen[coin] = take;
      avail[coin]! -= take;
      rem -= take * val;
      paid += take * val;
    }
  }

  // 2. If small-change remainder still > 0, top up with the smallest available coin >= rem
  if (rem > 0) {
    const smallestFirst = [...ORDERED_COIN_ITEMS].reverse();
    for (const coin of smallestFirst) {
      const val = coinValueChalkoi(coin);
      while (rem > 0 && avail[coin]! > 0) {
        chosen[coin] = (chosen[coin] ?? 0) + 1;
        avail[coin]! -= 1;
        rem -= val;
        paid += val;
      }
      if (rem <= 0) break;
    }
  }

  const overpayment = Math.max(0, paid - needed);
  let needsSubdivideIngot: "gold_ingot" | "iron_ingot" | null = null;
  if (overpayment > 0) {
    if ((inventory.iron_ingot ?? 0) > 0 && (inventory.iron_nugget ?? 0) < needed % 9) {
      needsSubdivideIngot = "iron_ingot";
    } else if ((inventory.gold_ingot ?? 0) > 0 && overpayment >= 4) {
      needsSubdivideIngot = "gold_ingot";
    }
  }

  return {
    coins: chosen,
    totalChalkoi: paid,
    overpaymentChalkoi: overpayment,
    needsSubdivideIngot,
  };
}

/** Standardized Classical Agora base prices in `chalkoi` (`iron_nugget` = 1). */
export const AGORA_BASE_PRICES_CHALKOI: Record<string, number> = {
  bread: 3,
  cooked_beef: 5,
  cooked_porkchop: 5,
  cooked_mutton: 4,
  wheat: 1,
  coal: 2,
  charcoal: 2,
  stone_bricks: 1,
  white_concrete: 2,
  white_concrete_powder: 2,
  bricks: 2,
  book: 6,
  writable_book: 10,
  written_book: 14,
  chiseled_bookshelf: 12,
  raw_iron: 7,
  copper_ingot: 3,
  iron_pickaxe: 30,
  iron_axe: 30,
  iron_shovel: 12,
  iron_hoe: 20,
  iron_sword: 20,
  shield: 12,
  shears: 18,
  bucket: 27,
  hopper: 48,
  piston: 20,
  cauldron: 63,
  iron_helmet: 45,
  iron_chestplate: 72,
  iron_leggings: 63,
  iron_boots: 36,
};

/** Dynamic supply-sensitive Agora spot price in `chalkoi`. */
export function quoteAgoraPriceChalkoi(item: string, marketStock = 0): number {
  if (isCoinItem(item)) return coinValueChalkoi(item);
  const base = AGORA_BASE_PRICES_CHALKOI[item] ?? 4;
  const scarcity = Math.min(2.5, Math.max(0.5, 1.35 / (1 + 0.12 * Math.max(0, marketStock))));
  return Math.max(1, Math.round(base * scarcity));
}

export interface AgoraPos {
  x: number;
  y: number;
  z: number;
}

export interface AgoraListing {
  id: string;
  seller: string;
  stallPos: AgoraPos;
  item: string;
  count: number;
  unitPriceChalkoi: number;
}

export interface AgoraContract {
  id: string;
  promisor: string;
  promisee: string;
  deliverItem: string;
  deliverCount: number;
  paymentChalkoi: number;
  collateralChalkoi: number;
  createdDay: number;
  deadlineDay: number;
  status: "open" | "fulfilled" | "defaulted";
}

export interface SavedAgoraMarket {
  version: 1;
  listings: AgoraListing[];
  contracts: AgoraContract[];
  balancesChalkoi: Record<string, number>;
}

export interface ContractAuditDefault {
  contract: AgoraContract;
  forfeitedCollateralChalkoi: number;
}

export interface AgoraMarketStore {
  listings(): readonly AgoraListing[];
  contracts(): readonly AgoraContract[];
  postListing(listing: Omit<AgoraListing, "id"> & { id?: string }): AgoraListing;
  buyFromListing(listingId: string, buyer: string, count: number, paidChalkoi: number): boolean;
  postContract(contract: Omit<AgoraContract, "status">): AgoraContract;
  fulfillContract(contractId: string, fulfiller: string, currentDay: number): { ok: boolean; payoutChalkoi: number; reason?: string };
  auditDeadlines(currentDay: number): ContractAuditDefault[];
  escrowBalanceOf(botName: string): number;
  describeForPlanner(botName: string, carriedCoinsChalkoi: number): string[];
  snapshot(): SavedAgoraMarket;
}

export function createAgoraMarketStore(initial?: SavedAgoraMarket): AgoraMarketStore {
  const listings = new Map<string, AgoraListing>();
  const contracts = new Map<string, AgoraContract>();
  const balances = new Map<string, number>(Object.entries(initial?.balancesChalkoi ?? {}));

  for (const l of initial?.listings ?? []) listings.set(l.id, { ...l });
  for (const c of initial?.contracts ?? []) contracts.set(c.id, { ...c });

  let seq = listings.size + contracts.size + 1;

  return {
    listings: () => [...listings.values()].filter((l) => l.count > 0),
    contracts: () => [...contracts.values()],

    postListing(listing) {
      const id = listing.id ?? `stall-${seq++}`;
      const existing = [...listings.values()].find(
        (l) =>
          l.seller === listing.seller &&
          l.item === listing.item &&
          l.stallPos.x === listing.stallPos.x &&
          l.stallPos.y === listing.stallPos.y &&
          l.stallPos.z === listing.stallPos.z,
      );
      if (existing) {
        existing.count += listing.count;
        existing.unitPriceChalkoi = listing.unitPriceChalkoi;
        return { ...existing };
      }
      const created: AgoraListing = { ...listing, id };
      listings.set(id, created);
      return { ...created };
    },

    buyFromListing(listingId, buyer, count, paidChalkoi) {
      const l = listings.get(listingId);
      if (!l || l.count < count || count <= 0) return false;
      const required = count * l.unitPriceChalkoi;
      if (paidChalkoi < required) return false;
      l.count -= count;
      if (l.count <= 0) listings.delete(listingId);
      balances.set(l.seller, (balances.get(l.seller) ?? 0) + paidChalkoi);
      if (buyer === l.seller) {
        balances.set(buyer, Math.max(0, (balances.get(buyer) ?? 0) - paidChalkoi));
      }
      return true;
    },

    postContract(contract) {
      const created: AgoraContract = { ...contract, status: "open" };
      contracts.set(created.id, created);
      return { ...created };
    },

    fulfillContract(contractId, fulfiller, currentDay) {
      const c = contracts.get(contractId);
      if (!c) return { ok: false, payoutChalkoi: 0, reason: "unknown contract" };
      if (c.status !== "open") return { ok: false, payoutChalkoi: 0, reason: `contract already ${c.status}` };
      if (currentDay > c.deadlineDay) {
        c.status = "defaulted";
        balances.set(c.promisee, (balances.get(c.promisee) ?? 0) + c.collateralChalkoi);
        return { ok: false, payoutChalkoi: 0, reason: "past deadline — collateral forfeited" };
      }
      c.status = "fulfilled";
      const payout = c.paymentChalkoi + (fulfiller === c.promisor ? c.collateralChalkoi : 0);
      balances.set(fulfiller, (balances.get(fulfiller) ?? 0) + payout);
      return { ok: true, payoutChalkoi: payout };
    },

    auditDeadlines(currentDay) {
      const defaults: ContractAuditDefault[] = [];
      for (const c of contracts.values()) {
        if (c.status === "open" && currentDay > c.deadlineDay) {
          c.status = "defaulted";
          balances.set(c.promisee, (balances.get(c.promisee) ?? 0) + c.collateralChalkoi);
          defaults.push({ contract: { ...c }, forfeitedCollateralChalkoi: c.collateralChalkoi });
        }
      }
      return defaults;
    },

    escrowBalanceOf(botName) {
      return balances.get(botName) ?? 0;
    },

    describeForPlanner(botName, carriedCoinsChalkoi) {
      const lines: string[] = [];
      const activeListings = this.listings();
      const openContracts = [...contracts.values()].filter((c) => c.status === "open");
      if (carriedCoinsChalkoi > 0 || activeListings.length > 0 || openContracts.length > 0) {
        lines.push(
          `Agora Purse: ${formatCoinAmount(carriedCoinsChalkoi)} carried (escrow credit ${this.escrowBalanceOf(botName)}ch); ${activeListings.length} active market stall listings, ${openContracts.length} open contracts.`,
        );
      }
      const myObligations = openContracts.filter((c) => c.promisor === botName);
      for (const c of myObligations.slice(0, 2)) {
        lines.push(
          `Contract "${c.id}": deliver ${c.deliverCount}x ${c.deliverItem} to ${c.promisee} by day ${c.deadlineDay} for ${c.paymentChalkoi}ch (collateral ${c.collateralChalkoi}ch).`,
        );
      }
      return lines;
    },

    snapshot() {
      return {
        version: 1,
        listings: [...listings.values()],
        contracts: [...contracts.values()],
        balancesChalkoi: Object.fromEntries(balances),
      };
    },
  };
}

export function stagedAgoraFile(): string {
  return "data/staged-agora.json";
}

export async function loadAgoraMarket(filePath = stagedAgoraFile()): Promise<AgoraMarketStore> {
  try {
    const raw = JSON.parse(await readFile(filePath, "utf8")) as SavedAgoraMarket;
    return createAgoraMarketStore(raw);
  } catch {
    return createAgoraMarketStore();
  }
}

export async function saveAgoraMarket(store: AgoraMarketStore, filePath = stagedAgoraFile()): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(store.snapshot(), null, 2), "utf8");
}

const agoraByCtx = new WeakMap<MinecraftCtx, { store: AgoraMarketStore; botName: string }>();

export function attachAgoraMarket(ctx: MinecraftCtx, store: AgoraMarketStore, botName: string): void {
  agoraByCtx.set(ctx, { store, botName });
}

export function agoraMarketOf(ctx: MinecraftCtx): { store: AgoraMarketStore; botName: string } | undefined {
  return agoraByCtx.get(ctx);
}

export type AgoraTradePlan =
  | { kind: "mint_change"; ingot: "gold_ingot" | "iron_ingot"; outputNugget: "gold_nugget" | "iron_nugget" }
  | { kind: "fulfill_contract"; stall: Block; contract: AgoraContract }
  | { kind: "buy_listing"; stall: Block; listing: AgoraListing; buyCount: number; payment: CoinPaymentSelection }
  | { kind: "stock_stall"; stall: Block; signBlock: Block | null; item: string; count: number; unitPrice: number };

function inventoryCounts(bot: Bot): Record<string, number> {
  const inv: Record<string, number> = {};
  for (const i of bot.inventory.items()) {
    inv[i.name] = (inv[i.name] ?? 0) + i.count;
  }
  return inv;
}

function nearestAgoraStall(bot: Bot): Block | null {
  const barrels = scanBlocks(bot, (n) => n === "barrel", AGORA_SCAN_RADIUS, 16);
  for (const pos of barrels) {
    const b = bot.blockAt(pos);
    if (b?.name === "barrel") return b;
  }
  return null;
}

function wantedByBot(ctx: MinecraftCtx, item: string): boolean {
  if (ctx.wants().some((w) => w.item === item && carriedCount(ctx.bot, (n) => n === item) < w.count)) return true;
  if ((item === "bread" || item.startsWith("cooked_")) && ctx.bot.food < 16) return true;
  return false;
}

function findSurplusMarketGood(bot: Bot): { item: string; count: number } | null {
  const inv = inventoryCounts(bot);
  const candidates: [string, number][] = [
    ["bread", 6],
    ["cooked_beef", 6],
    ["cooked_porkchop", 6],
    ["writable_book", 1],
    ["book", 2],
    ["shears", 1],
    ["bucket", 1],
    ["stone_bricks", 16],
    ["white_concrete", 8],
  ];
  for (const [item, keepFloor] of candidates) {
    const have = inv[item] ?? 0;
    if (have > keepFloor) {
      return { item, count: Math.min(8, have - keepFloor) };
    }
  }
  return null;
}

export function planTradeAgora(ctx: MinecraftCtx): AgoraTradePlan | null {
  const attached = agoraByCtx.get(ctx);
  if (!attached) return null;
  const { bot } = ctx;
  const { store, botName } = attached;
  const inv = inventoryCounts(bot);

  // 1. Settle an open commercial contract when carrying the promised deliverable near a stall:
  const stall = nearestAgoraStall(bot);
  if (stall) {
    for (const c of store.contracts()) {
      if (c.status !== "open") continue;
      if (c.promisor !== botName) continue;
      if ((inv[c.deliverItem] ?? 0) >= c.deliverCount) {
        return { kind: "fulfill_contract", stall, contract: c };
      }
    }
  }

  // 2. Buy a needed listing from a physical Agora stall using bearer coins (or mint exact change first!):
  for (const listing of store.listings()) {
    if (listing.seller === botName) continue;
    if (!wantedByBot(ctx, listing.item)) continue;
    const stallBlock = bot.blockAt(new Vec3(listing.stallPos.x, listing.stallPos.y, listing.stallPos.z));
    if (!stallBlock || (stallBlock.name !== "barrel" && stallBlock.name !== "chest")) continue;
    if (stallBlock.position.distanceTo(bot.entity.position) > AGORA_SCAN_RADIUS) continue;
    const payment = selectCoinPayment(inv, listing.unitPriceChalkoi);
    if (!payment) continue;
    if (payment.needsSubdivideIngot) {
      const nugget = payment.needsSubdivideIngot === "gold_ingot" ? "gold_nugget" : "iron_nugget";
      const regNugget = bot.registry?.itemsByName?.[nugget];
      if (!regNugget || bot.recipesFor(regNugget.id, null, 1, null).length > 0) {
        return { kind: "mint_change", ingot: payment.needsSubdivideIngot, outputNugget: nugget };
      }
    }
    return { kind: "buy_listing", stall: stallBlock, listing, buyCount: 1, payment };
  }

  // 3. Stock surplus wares into a `barrel` Agora market stall at dynamic coin pricing:
  if (stall) {
    const surplus = findSurplusMarketGood(bot);
    if (surplus) {
      const existingStock = store
        .listings()
        .filter((l) => l.item === surplus.item)
        .reduce((s, l) => s + l.count, 0);
      const unitPrice = quoteAgoraPriceChalkoi(surplus.item, existingStock);
      const signPos = scanBlocks(bot, (n) => n.endsWith("_sign"), 4, 4).find(
        (p) => p.distanceTo(stall.position) <= 2.5,
      );
      const signBlock = signPos ? bot.blockAt(signPos) : null;
      return { kind: "stock_stall", stall, signBlock, item: surplus.item, count: surplus.count, unitPrice };
    }
  }

  return null;
}

export const tradeAgora: Skill<MinecraftCtx> = definePlannedSkill<MinecraftCtx, AgoraTradePlan>({
  name: "trade_agora",
  description:
    "Mint coin denominations, stock or buy goods at physical barrel Agora market stalls using iron/gold/emerald coins, and settle enforceable commercial contracts.",
  parts: ["legs", "hands", "head"],
  long: true,
  demanding: true,
  effects: { inventory: "both", movesAgent: true, world: true, terminates: true },
  emptyReason: "no open contract deliverable, affordable needed Agora stall listing, or surplus market good + barrel stall nearby",

  whyBlocked(ctx) {
    if (planTradeAgora(ctx) !== null) return null;
    if (!nearestAgoraStall(ctx.bot)) return "no barrel Agora market stall within 20 blocks";
    return "carrying neither surplus market goods to list nor coins matching a needed stall listing/contract";
  },

  plan: planTradeAgora,

  execute: (ctx, plan, _target, signal) =>
    watched(
      ctx.bot,
      "trade_agora",
      {},
      async () => {
      const attached = agoraByCtx.get(ctx);
      if (!attached) return { status: "failed", reason: "Agora market store not attached" };
      const { bot } = ctx;
      const { store, botName } = attached;
      if (signal.aborted) return { status: "interrupted" };

      if (plan.kind === "mint_change") {
        const regItem = bot.registry?.itemsByName?.[plan.outputNugget];
        const recipe = regItem ? bot.recipesFor(regItem.id, null, 1, null)[0] : undefined;
        if (!recipe) return { status: "failed", reason: `cannot mint ${plan.outputNugget} from ${plan.ingot}` };
        await doCraft(bot, recipe, null);
        ctx.log(`trade_agora: minted 9x ${plan.outputNugget} from 1x ${plan.ingot} for liquid market tender`);
        return { status: "done", changes: { agoraAction: "mint_change", minted: plan.outputNugget, count: 9 } };
      }

      if (bot.entity.position.distanceTo(plan.stall.position.offset(0.5, 0.5, 0.5)) > 3.6) {
        const nav = await ctx.locomotion.goTo(plan.stall.position.offset(0.5, 0, 0.5), { range: 2.5 }, signal);
        if (nav.status !== "done") return { status: "failed", reason: `could not reach Agora stall at ${plan.stall.position}` };
      }
      if (signal.aborted) return { status: "interrupted" };
      const liveStall = bot.blockAt(plan.stall.position) ?? plan.stall;

      if (plan.kind === "fulfill_contract") {
        const win = await doOpen(bot, liveStall, signal);
        if (!win) return { status: "failed", reason: "could not open Agora escrow stall" };
        try {
          const itemObj = bot.inventory.items().find((i) => i.name === plan.contract.deliverItem);
          if (!itemObj) return { status: "failed", reason: `missing ${plan.contract.deliverItem}` };
          await doMoveItem(win, itemObj.type, plan.contract.deliverCount, "in");
        } finally {
          doClose(bot);
        }
        const dayCount = Math.floor((bot.time?.age ?? 0) / 24_000);
        const settled = store.fulfillContract(plan.contract.id, botName, dayCount);
        ctx.log(
          `trade_agora: fulfilled contract "${plan.contract.id}" (${plan.contract.deliverCount}x ${plan.contract.deliverItem}) -> payout ${settled.payoutChalkoi}ch`,
        );
        return {
          status: "done",
          changes: { agoraAction: "fulfill_contract", contractId: plan.contract.id, payoutChalkoi: settled.payoutChalkoi },
        };
      }

      if (plan.kind === "buy_listing") {
        const win = await doOpen(bot, liveStall, signal);
        if (!win) return { status: "failed", reason: "could not open Agora market stall" };
        try {
          const stored = win.containerItems().find((i) => i.name === plan.listing.item && i.count >= plan.buyCount);
          if (!stored) return { status: "failed", reason: `stall out of stock for ${plan.listing.item}` };
          // Deposit bearer coin payment into the stall container
          for (const [coinName, coinCount] of Object.entries(plan.payment.coins)) {
            if (coinCount <= 0) continue;
            const coinStack = bot.inventory.items().find((i) => i.name === coinName);
            if (!coinStack) return { status: "failed", reason: `missing coin ${coinName}` };
            await doMoveItem(win, coinStack.type, coinCount, "in");
          }
          // Withdraw purchased good
          await doMoveItem(win, stored.type, plan.buyCount, "out");
        } finally {
          doClose(bot);
        }
        store.buyFromListing(plan.listing.id, botName, plan.buyCount, plan.payment.totalChalkoi);
        ctx.onExchangeCompleted?.(plan.listing.seller, "coin", plan.listing.item);
        ctx.log(
          `trade_agora: bought ${plan.buyCount}x ${plan.listing.item} from ${plan.listing.seller}'s stall for ${formatCoinAmount(plan.payment.totalChalkoi)}`,
        );
        return {
          status: "done",
          changes: {
            agoraAction: "buy_listing",
            item: plan.listing.item,
            count: plan.buyCount,
            paidChalkoi: plan.payment.totalChalkoi,
          },
        };
      }

      // stock_stall
      const win = await doOpen(bot, liveStall, signal);
      if (!win) return { status: "failed", reason: "could not open Agora barrel stall" };
      try {
        const stack = bot.inventory.items().find((i) => i.name === plan.item);
        if (!stack) return { status: "failed", reason: `missing ${plan.item}` };
        await doMoveItem(win, stack.type, plan.count, "in");
      } finally {
        doClose(bot);
      }
      const posted = store.postListing({
        seller: botName,
        stallPos: { x: liveStall.position.x, y: liveStall.position.y, z: liveStall.position.z },
        item: plan.item,
        count: plan.count,
        unitPriceChalkoi: plan.unitPrice,
      });
      if (plan.signBlock) {
        await doWriteSign(bot, plan.signBlock, `AGORA ${botName}\n${plan.item} x${posted.count}\n@ ${plan.unitPrice} chalkoi`);
      }
      ctx.log(`trade_agora: stocked ${plan.count}x ${plan.item} in Agora stall @ ${plan.unitPrice}ch each`);
      return {
        status: "done",
        changes: { agoraAction: "stock_stall", item: plan.item, count: plan.count, unitPriceChalkoi: plan.unitPrice },
      };
    },
      signal,
    ),
});
