// Stage 5 Pillar 5B: Civic Assemblies, Formal Legal Codes & Trans-Ethnic Commonwealths (`convene_assembly`).
// Unites strangers across settlements under codified statutes (`LEX_AGORA`, `LEX_AQUEDUCT`, `LEX_PAX`, `LEX_AERARIUM`),
// impartial restitutive coin fines (`LegalDispute`), forum `bell` assemblies, and federated `*_banner` citizenship.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { definePlannedSkill, type Skill } from "@familiar/contracts";
import {
  carriedCount,
  doClose,
  doEquip,
  doMoveItem,
  doOpen,
  doPlaceNearby,
  doRingBell,
  doSpeak,
  scanBlocks,
  watched,
  type Block,
  type MinecraftCtx,
} from "@familiar/minecraft";
import type { Bot } from "mineflayer";
import {
  carriedCoinWealthChalkoi,
  formatCoinAmount,
  selectCoinPayment,
  type CoinPaymentSelection,
} from "./agora-market.js";

const FORUM_SCAN_RADIUS = 20;

export type StatuteCode = "LEX_AGORA" | "LEX_AQUEDUCT" | "LEX_PAX" | "LEX_AERARIUM";

export interface CivicStatute {
  code: StatuteCode;
  title: string;
  rule: string;
  fineChalkoi: number;
  enactedBy: string;
}

export const FOUNDATIONAL_STATUTES: readonly Omit<CivicStatute, "enactedBy">[] = [
  {
    code: "LEX_AGORA",
    title: "Law of Commercial Contracts",
    rule: "Defaulting past a contract deadline forfeits collateral and incurs restitutive coin damages.",
    fineChalkoi: 12,
  },
  {
    code: "LEX_AQUEDUCT",
    title: "Law of Public Monuments",
    rule: "Aqueducts, Pharos lighthouses, roads, and Academy shelves are inviolable civic property.",
    fineChalkoi: 24,
  },
  {
    code: "LEX_PAX",
    title: "Peace of the Forum",
    rule: "Interpersonal violence within polis sanctuary bounds is prohibited across all citizens and treaty guests.",
    fineChalkoi: 36,
  },
  {
    code: "LEX_AERARIUM",
    title: "Treasury Infrastructure Tithe",
    rule: "Public treasury (aerarium) coin reserves fund civic masonry, harbor lights, and shared libraries.",
    fineChalkoi: 4,
  },
];

export type ViolationKind = "contract_default" | "monument_damage" | "sanctuary_breach";

export interface LegalDispute {
  id: string;
  kind: ViolationKind;
  statute: StatuteCode;
  respondent: string;
  claimant: string; // Injured bot name or "aerarium"
  fineChalkoi: number;
  detail: string;
  status: "open" | "settled";
}

export interface SavedCivicPolis {
  version: 1;
  polisName: string;
  bannerStandard: string;
  citizens: string[];
  federatedBanners: string[];
  statutes: CivicStatute[];
  disputes: LegalDispute[];
  treasuryChalkoi: number;
}

export interface CivicPolisStore {
  polisName(): string;
  bannerStandard(): string;
  statutes(): readonly CivicStatute[];
  citizens(): readonly string[];
  federatedBanners(): readonly string[];
  disputes(): readonly LegalDispute[];
  treasuryChalkoi(): number;
  ratifyFoundationalCode(enactedBy: string): number;
  naturalizeCitizen(botName: string, carriedBanner?: string): boolean;
  registerTreatyBanner(bannerItemName: string): boolean;
  /** True when `botName` is a naturalized citizen OR bears a federated commonwealth banner (stranger inclusion!). */
  isFederatedCitizen(botName: string, carriedOrWornItems?: readonly string[]): boolean;
  hasCleanLegalStanding(botName: string): boolean;
  fileDispute(input: Omit<LegalDispute, "id" | "status" | "fineChalkoi"> & { fineChalkoi?: number }): LegalDispute;
  settleDispute(disputeId: string, paidChalkoi: number): boolean;
  openDisputesAgainst(botName: string): LegalDispute[];
  describeForPlanner(botName: string, carriedItems?: readonly string[]): string[];
  snapshot(): SavedCivicPolis;
}

export function isBannerItemName(name: string): boolean {
  return name.endsWith("_banner") && !name.includes("wall_banner") && !name.endsWith("_banner_pattern");
}

export function createCivicPolisStore(initial?: Partial<SavedCivicPolis>): CivicPolisStore {
  const polisNameVal = initial?.polisName ?? "Commonwealth";
  let bannerVal = initial?.bannerStandard ?? "white_banner";
  const citizensSet = new Set<string>(initial?.citizens ?? []);
  const bannersSet = new Set<string>(initial?.federatedBanners ?? [bannerVal]);
  const statutesMap = new Map<StatuteCode, CivicStatute>();
  const disputesMap = new Map<string, LegalDispute>();
  let treasury = initial?.treasuryChalkoi ?? 0;

  for (const s of initial?.statutes ?? []) statutesMap.set(s.code, { ...s });
  for (const d of initial?.disputes ?? []) disputesMap.set(d.id, { ...d });
  let seq = disputesMap.size + 1;

  return {
    polisName: () => polisNameVal,
    bannerStandard: () => bannerVal,
    statutes: () => [...statutesMap.values()],
    citizens: () => [...citizensSet],
    federatedBanners: () => [...bannersSet],
    disputes: () => [...disputesMap.values()],
    treasuryChalkoi: () => treasury,

    ratifyFoundationalCode(enactedBy) {
      let added = 0;
      for (const base of FOUNDATIONAL_STATUTES) {
        if (!statutesMap.has(base.code)) {
          statutesMap.set(base.code, { ...base, enactedBy });
          added++;
        }
      }
      citizensSet.add(enactedBy);
      return added;
    },

    naturalizeCitizen(botName, carriedBanner) {
      const wasNew = !citizensSet.has(botName);
      citizensSet.add(botName);
      if (carriedBanner && isBannerItemName(carriedBanner)) {
        bannersSet.add(carriedBanner);
        if (statutesMap.size === 0) bannerVal = carriedBanner;
      }
      return wasNew;
    },

    registerTreatyBanner(bannerItemName) {
      if (!isBannerItemName(bannerItemName)) return false;
      const wasNew = !bannersSet.has(bannerItemName);
      bannersSet.add(bannerItemName);
      return wasNew;
    },

    isFederatedCitizen(botName, carriedOrWornItems = []) {
      if (citizensSet.has(botName)) return true;
      return carriedOrWornItems.some((item) => bannersSet.has(item));
    },

    hasCleanLegalStanding(botName) {
      for (const d of disputesMap.values()) {
        if (d.status === "open" && d.respondent === botName) return false;
      }
      return true;
    },

    fileDispute(input) {
      // Deduplicate identical open dispute for same respondent + detail
      const dup = [...disputesMap.values()].find(
        (d) =>
          d.status === "open" &&
          d.respondent === input.respondent &&
          d.statute === input.statute &&
          d.detail === input.detail,
      );
      if (dup) return { ...dup };
      const statuteFine =
        statutesMap.get(input.statute)?.fineChalkoi ??
        FOUNDATIONAL_STATUTES.find((s) => s.code === input.statute)?.fineChalkoi ??
        12;
      const created: LegalDispute = {
        id: `case-${seq++}`,
        kind: input.kind,
        statute: input.statute,
        respondent: input.respondent,
        claimant: input.claimant,
        fineChalkoi: input.fineChalkoi ?? statuteFine,
        detail: input.detail,
        status: "open",
      };
      disputesMap.set(created.id, created);
      return { ...created };
    },

    settleDispute(disputeId, paidChalkoi) {
      const d = disputesMap.get(disputeId);
      if (!d || d.status !== "open") return false;
      if (paidChalkoi < d.fineChalkoi) return false;
      d.status = "settled";
      treasury += paidChalkoi;
      return true;
    },

    openDisputesAgainst(botName) {
      return [...disputesMap.values()].filter((d) => d.status === "open" && d.respondent === botName);
    },

    describeForPlanner(botName, carriedItems = []) {
      if (statutesMap.size === 0 && citizensSet.size === 0 && disputesMap.size === 0) return [];
      const isCitizen = this.isFederatedCitizen(botName, carriedItems);
      const openCases = this.openDisputesAgainst(botName);
      const lines = [
        `Polis "${polisNameVal}" (${statutesMap.size}/${FOUNDATIONAL_STATUTES.length} statutes, ${citizensSet.size} citizens, banner ${bannerVal}, aerarium ${formatCoinAmount(treasury)}): standing=${isCitizen ? (openCases.length === 0 ? "citizen in good standing" : `respondent in ${openCases.length} open case(s)`) : "unregistered stranger"}.`,
      ];
      for (const c of openCases.slice(0, 2)) {
        lines.push(
          `Legal Case "${c.id}" (${c.statute}): pay restitutive fine of ${c.fineChalkoi}ch to ${c.claimant} via convene_assembly (${c.detail}).`,
        );
      }
      return lines;
    },

    snapshot() {
      return {
        version: 1,
        polisName: polisNameVal,
        bannerStandard: bannerVal,
        citizens: [...citizensSet],
        federatedBanners: [...bannersSet],
        statutes: [...statutesMap.values()],
        disputes: [...disputesMap.values()],
        treasuryChalkoi: treasury,
      };
    },
  };
}

export function stagedPolisFile(): string {
  return "data/staged-polis.json";
}

export async function loadCivicPolis(filePath = stagedPolisFile()): Promise<CivicPolisStore> {
  try {
    const raw = JSON.parse(await readFile(filePath, "utf8")) as SavedCivicPolis;
    return createCivicPolisStore(raw);
  } catch {
    return createCivicPolisStore();
  }
}

export async function saveCivicPolis(store: CivicPolisStore, filePath = stagedPolisFile()): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(store.snapshot(), null, 2), "utf8");
}

const polisByCtx = new WeakMap<MinecraftCtx, { store: CivicPolisStore; botName: string }>();

export function attachCivicPolis(ctx: MinecraftCtx, store: CivicPolisStore, botName: string): void {
  polisByCtx.set(ctx, { store, botName });
}

export function civicPolisOf(ctx: MinecraftCtx): { store: CivicPolisStore; botName: string } | undefined {
  return polisByCtx.get(ctx);
}

export type AssemblyActionPlan =
  | {
      kind: "settle_dispute";
      bell: Block | null;
      treasuryBox: Block;
      dispute: LegalDispute;
      payment: CoinPaymentSelection;
    }
  | {
      kind: "ratify_and_naturalize";
      bell: Block;
      carriedBanner: string | null;
      missingStatutes: number;
    }
  | {
      kind: "plant_standard";
      bell: Block;
      bannerItem: string;
    };

function inventoryCounts(bot: Bot): Record<string, number> {
  const inv: Record<string, number> = {};
  for (const i of bot.inventory.items()) {
    inv[i.name] = (inv[i.name] ?? 0) + i.count;
  }
  return inv;
}

function nearestForumBell(bot: Bot): Block | null {
  const bells = scanBlocks(bot, (n) => n === "bell", FORUM_SCAN_RADIUS, 8);
  for (const pos of bells) {
    const b = bot.blockAt(pos);
    if (b?.name === "bell") return b;
  }
  return null;
}

function nearestTreasuryContainer(bot: Bot): Block | null {
  const boxes = scanBlocks(bot, (n) => n === "chest" || n === "barrel", FORUM_SCAN_RADIUS, 16);
  for (const pos of boxes) {
    const b = bot.blockAt(pos);
    if (b && (b.name === "chest" || b.name === "barrel")) return b;
  }
  return null;
}

export function planConveneAssembly(ctx: MinecraftCtx): AssemblyActionPlan | null {
  const attached = polisByCtx.get(ctx);
  if (!attached) return null;
  const { bot } = ctx;
  const { store, botName } = attached;
  const bell = nearestForumBell(bot);
  const inv = inventoryCounts(bot);

  // 1. Impartial restitutive justice: pay an open legal fine into the aerarium treasury chest/barrel:
  const openDisputes = store.openDisputesAgainst(botName);
  if (openDisputes.length > 0) {
    const treasuryBox = nearestTreasuryContainer(bot);
    const dispute = openDisputes[0]!;
    if (treasuryBox && carriedCoinWealthChalkoi(inv) >= dispute.fineChalkoi) {
      const payment = selectCoinPayment(inv, dispute.fineChalkoi);
      if (payment) {
        return { kind: "settle_dispute", bell, treasuryBox, dispute, payment };
      }
    }
  }

  if (!bell) return null;

  // 2. Ring the forum `bell` to ratify the foundational legal code or naturalize into the Commonwealth:
  const missingStatutes = FOUNDATIONAL_STATUTES.length - store.statutes().length;
  const isRegisteredCitizen = store.citizens().includes(botName);
  const carriedBanner = bot.inventory.items().find((i) => isBannerItemName(i.name))?.name ?? null;
  if (missingStatutes > 0 || !isRegisteredCitizen) {
    return { kind: "ratify_and_naturalize", bell, carriedBanner, missingStatutes };
  }

  // 3. Plant a federated commonwealth `*_banner` standard at the forum if carrying one and none stands nearby:
  if (carriedBanner && carriedCount(bot, (n) => n === carriedBanner) > 0) {
    const nearbyBanners = scanBlocks(bot, (n) => n.endsWith("_banner"), 12, 8);
    if (nearbyBanners.length === 0) {
      return { kind: "plant_standard", bell, bannerItem: carriedBanner };
    }
  }

  return null;
}

export const conveneAssembly: Skill<MinecraftCtx> = definePlannedSkill<MinecraftCtx, AssemblyActionPlan>({
  name: "convene_assembly",
  description:
    "Ring the forum bell to convene a civic assembly, ratify formal legal statutes, naturalize into the polis commonwealth, plant treaty banners, or pay restitutive coin fines into the treasury.",
  parts: ["legs", "hands", "head"],
  long: true,
  demanding: true,
  effects: { inventory: "both", movesAgent: true, world: true, terminates: true },
  emptyReason: "no forum bell assembly action, unratified statute, banner standard, or payable legal dispute nearby",

  whyBlocked(ctx) {
    if (planConveneAssembly(ctx) !== null) return null;
    if (!nearestForumBell(ctx.bot)) return "no civic forum bell within 20 blocks";
    return "foundational statutes already ratified, citizen in good standing, and no open fine or unplanted banner";
  },

  plan: planConveneAssembly,

  execute: (ctx, plan, _target, signal) =>
    watched(
      ctx.bot,
      "convene_assembly",
      {},
      async () => {
      const attached = polisByCtx.get(ctx);
      if (!attached) return { status: "failed", reason: "CivicPolisStore not attached" };
      const { bot } = ctx;
      const { store, botName } = attached;
      if (signal.aborted) return { status: "interrupted" };

      if (plan.kind === "settle_dispute") {
        if (plan.bell && bot.entity.position.distanceTo(plan.bell.position.offset(0.5, 0.5, 0.5)) <= 4) {
          await doRingBell(bot, plan.bell);
        }
        if (bot.entity.position.distanceTo(plan.treasuryBox.position.offset(0.5, 0.5, 0.5)) > 3.6) {
          const nav = await ctx.locomotion.goTo(plan.treasuryBox.position.offset(0.5, 0, 0.5), { range: 2.5 }, signal);
          if (nav.status !== "done") return { status: "failed", reason: "could not reach aerarium treasury container" };
        }
        const liveBox = bot.blockAt(plan.treasuryBox.position) ?? plan.treasuryBox;
        const win = await doOpen(bot, liveBox, signal);
        if (!win) return { status: "failed", reason: "could not open aerarium treasury container" };
        try {
          for (const [coinName, count] of Object.entries(plan.payment.coins)) {
            if (count <= 0) continue;
            const stack = bot.inventory.items().find((i) => i.name === coinName);
            if (!stack) return { status: "failed", reason: `missing coin ${coinName}` };
            await doMoveItem(win, stack.type, count, "in");
          }
        } finally {
          doClose(bot);
        }
        store.settleDispute(plan.dispute.id, plan.payment.totalChalkoi);
        ctx.log(
          `convene_assembly: settled legal case "${plan.dispute.id}" (${plan.dispute.statute}) via restitutive payment of ${formatCoinAmount(plan.payment.totalChalkoi)}`,
        );
        return {
          status: "done",
          changes: {
            assemblyAction: "settle_dispute",
            caseId: plan.dispute.id,
            paidChalkoi: plan.payment.totalChalkoi,
          },
        };
      }

      if (bot.entity.position.distanceTo(plan.bell.position.offset(0.5, 0.5, 0.5)) > 3.6) {
        const nav = await ctx.locomotion.goTo(plan.bell.position.offset(0.5, 0, 0.5), { range: 2.5 }, signal);
        if (nav.status !== "done") return { status: "failed", reason: `could not reach forum bell at ${plan.bell.position}` };
      }
      if (signal.aborted) return { status: "interrupted" };
      const liveBell = bot.blockAt(plan.bell.position) ?? plan.bell;
      await doRingBell(bot, liveBell);

      if (plan.kind === "ratify_and_naturalize") {
        const enacted = store.ratifyFoundationalCode(botName);
        const naturalized = store.naturalizeCitizen(botName, plan.carriedBanner ?? undefined);
        doSpeak(bot, `lex pax ${store.polisName().toLowerCase()}`);
        ctx.log(
          `convene_assembly: rang forum bell — ratified ${enacted} statutes and naturalized ${botName} into ${store.polisName()}`,
        );
        return {
          status: "done",
          changes: { assemblyAction: "ratify_and_naturalize", statutesEnacted: enacted, naturalized },
        };
      }

      // plant_standard
      const bannerStack = bot.inventory.items().find((i) => i.name === plan.bannerItem);
      if (!bannerStack) return { status: "failed", reason: `missing ${plan.bannerItem}` };
      await doEquip(bot, bannerStack);
      const placedAt = await doPlaceNearby(bot, bannerStack);
      if (!placedAt) return { status: "failed", reason: "no open ground near forum bell to plant banner standard" };
      store.registerTreatyBanner(plan.bannerItem);
      ctx.log(`convene_assembly: raised commonwealth treaty standard (${plan.bannerItem}) at ${placedAt}`);
      return {
        status: "done",
        changes: { assemblyAction: "plant_standard", banner: plan.bannerItem },
      };
    },
      signal,
    ),
});
