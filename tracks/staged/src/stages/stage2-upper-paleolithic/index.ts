import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { MinecraftCtx } from "@familiar/minecraft";
import type { LoopTrackEnv } from "@familiar/run-bot";
import type { StageDefinition } from "../types.js";
import { createDelayedSiteStore, type DelayedSiteStore, type SavedDelayedSites } from "./delayed-sites.js";
import { chooseExogramInscription, findBestExchangeOffer, marginalItemValue, type EconomyContext } from "./economy.js";
import { exchange } from "./exchange.js";
import { inscribe } from "./inscribe.js";
import { fish, setTrap } from "./trap-and-fish.js";

export {
  createDelayedSiteStore,
  DEFAULT_SITE_REPLENISH_MS,
  type DelayedSiteKind,
  type DelayedSiteRecord,
  type DelayedSiteStore,
  type SavedDelayedSites,
} from "./delayed-sites.js";
export {
  chooseExogramInscription,
  findBestExchangeOffer,
  fissionFusionStateOf,
  marginalItemValue,
  type EconomyContext,
  type FissionFusionState,
} from "./economy.js";
export { exchange } from "./exchange.js";
export { inscribe } from "./inscribe.js";
export { findKnownHurtTrapItem, fish, setTrap } from "./trap-and-fish.js";

export const stagedSitesFile = (botName: string) => `data/${botName}/sites.json`;

async function loadStagedSites(file: string): Promise<DelayedSiteStore> {
  try {
    const raw = JSON.parse(await readFile(file, "utf8")) as unknown;
    return createDelayedSiteStore(
      raw !== null && typeof raw === "object" && !Array.isArray(raw) ? (raw as Partial<SavedDelayedSites>) : null,
    );
  } catch {
    return createDelayedSiteStore();
  }
}

async function saveStagedSites(sites: DelayedSiteStore, file: string): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(sites.entries(), null, 2)}\n`);
}

export function buildEconomyContext(ctx: MinecraftCtx, env: LoopTrackEnv): EconomyContext | null {
  const data = env.stateData();
  if (!data || !data.self) return null;
  return {
    data,
    selfName: env.botName,
    bonds: env.bonds,
    recipes: env.recipes,
    transforms: env.transforms,
    ...(ctx.sites ? { sites: ctx.sites as DelayedSiteStore } : {}),
    ...(env.map ? { map: env.map } : {}),
    wants: env.wants(),
    now: Date.now(),
  };
}

export const STAGE2_UPPER_PALEOLITHIC: StageDefinition = {
  stage: 2,
  slug: "stage2-upper-paleolithic",
  era: "Stage 2: Upper Paleolithic — Ranged Mechanics, Tailored Gear & Symbolic Networks",
  summary:
    "Standoff bow/crossbow ballistics, passive delayed-return snares & fishing, sub-zero leather gear & watercraft, carved sign exograms, displaced language/promises/gossip, and full-moon fission-fusion barter.",
  status: "complete",
  stageSkills: [setTrap, fish, inscribe, exchange],
  stagedLunarFusion: true,
  async extendCtx(ctx, env) {
    const sites = await loadStagedSites(stagedSitesFile(env.botName));
    ctx.sites = sites;

    ctx.inscriptionToLeave = () => {
      const ec = buildEconomyContext(ctx, env);
      return ec ? chooseExogramInscription(ec) : null;
    };
    ctx.marginalValueOf = (item: string) => {
      const ec = buildEconomyContext(ctx, env);
      return ec ? marginalItemValue(item, ec) : 0.5;
    };
    ctx.bestExchangeOffer = () => {
      const ec = buildEconomyContext(ctx, env);
      return ec ? findBestExchangeOffer(ec) : null;
    };

    return () => saveStagedSites(sites, stagedSitesFile(env.botName));
  },
};
