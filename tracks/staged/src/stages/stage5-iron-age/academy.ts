// Stage 5 Pillar 3 & 5A: Alphabetic Literacy, Formal Geometry & The Great Library / Academy (`consult_academy`).
// Authors, shelves, and studies compositional treatises in Minecraft 1.21 `chiseled_bookshelf` libraries,
// enabling cross-generational & stranger-to-stranger transfer of crafting grids (`RecipeBook`),
// pyrotechnic tables (`ThermalBook`), deductive geometric bills-of-materials, and surveyor atlases.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { definePlannedSkill, type Skill } from "@familiar/contracts";
import {
  carriedCount,
  doShelveBook,
  doUnshelveBook,
  doWriteBook,
  extractBookContents,
  isChiseledBookshelfBlock,
  MAX_BOOK_PAGE_CHARS,
  MAX_BOOK_PAGES,
  occupiedBookshelfSlots,
  scanBlocks,
  watched,
  type Block,
  type DiscoveredRecipe,
  type DiscoveredTransform,
  type MinecraftCtx,
  type ThermalStation,
} from "@familiar/minecraft";
import {
  computeClassicalBillOfMaterials,
  type ClassicalBlueprint,
  type ClassicalTileRole,
  type ClassicalWorkKind,
} from "./engineering.js";

const LIBRARY_SCAN_RADIUS = 20;

export type AcademyTreatise =
  | {
      kind: "recipe";
      id: string;
      author: string;
      output: string;
      makes: number;
      size: 2 | 3;
      template: string;
      grid: (string | null)[];
    }
  | {
      kind: "thermal";
      id: string;
      author: string;
      station: ThermalStation;
      input: string;
      output: string;
      fuels: string[];
    }
  | {
      kind: "geometry";
      id: string;
      author: string;
      workKind: ClassicalWorkKind;
      parameter: number;
      totalTiles: number;
      bom: Partial<Record<ClassicalTileRole, number>>;
    }
  | {
      kind: "atlas";
      id: string;
      author: string;
      label: string;
      x: number;
      y: number;
      z: number;
    };

export interface SavedAcademyLibrary {
  version: 1;
  treatises: AcademyTreatise[];
}

export interface AcademyLibraryStore {
  treatises(): readonly AcademyTreatise[];
  addTreatise(entry: AcademyTreatise): boolean;
  hasRecipeTreatise(output: string): boolean;
  hasThermalTreatise(station: ThermalStation, input: string): boolean;
  unlearnedCountFor(ctx: MinecraftCtx): number;
  unsharedDiscoveriesOf(ctx: MinecraftCtx, author: string): AcademyTreatise[];
  ingestInto(ctx: MinecraftCtx): { recipesLearned: string[]; transformsLearned: string[] };
  describeForPlanner(ctx: MinecraftCtx): string | null;
  snapshot(): SavedAcademyLibrary;
}

export function formatTreatiseLine(t: AcademyTreatise): string {
  switch (t.kind) {
    case "recipe": {
      const gridCsv = t.grid.map((cell) => cell ?? "_").join(",");
      return `RECIPE|${t.author}|${t.output}|${t.makes}|${t.size}|${t.template}|${gridCsv}`;
    }
    case "thermal": {
      const fuelCsv = t.fuels.join(",") || "coal";
      return `THERMAL|${t.author}|${t.station}|${t.input}|${t.output}|${fuelCsv}`;
    }
    case "geometry": {
      const compactBom = Object.entries(t.bom)
        .filter(([, n]) => (n ?? 0) > 0)
        .map(([role, n]) => `${role}:${n}`)
        .join(",");
      return `GEOMETRY|${t.author}|${t.workKind}|${t.parameter}|${t.totalTiles}|${compactBom}`;
    }
    case "atlas":
      return `ATLAS|${t.author}|${t.label}|${t.x},${t.y},${t.z}`;
  }
}

export function parseTreatiseLine(raw: string): AcademyTreatise | null {
  const line = raw.trim();
  if (!line || line.startsWith("#")) return null;
  const parts = line.split("|");
  const head = parts[0]?.toUpperCase();

  if (head === "RECIPE" && parts.length >= 7) {
    const [, author, output, makesStr, sizeStr, template, gridCsv] = parts;
    const makes = Number(makesStr);
    const size = Number(sizeStr);
    if (!author || !output || !Number.isFinite(makes) || (size !== 2 && size !== 3) || !gridCsv) return null;
    const cells = gridCsv.split(",").map((c) => (c === "_" || c === "" ? null : c));
    if (cells.length !== size * size) return null;
    return {
      kind: "recipe",
      id: `recipe:${output}`,
      author,
      output,
      makes,
      size,
      template: template || "codex",
      grid: cells,
    };
  }

  if (head === "THERMAL" && parts.length >= 6) {
    const [, author, stationRaw, input, output, fuelCsv] = parts;
    const station: ThermalStation | null =
      stationRaw === "campfire" || stationRaw === "furnace" ? stationRaw : null;
    if (!author || !station || !input || !output) return null;
    const fuels = (fuelCsv ?? "")
      .split(",")
      .map((f) => f.trim())
      .filter(Boolean);
    return {
      kind: "thermal",
      id: `thermal:${station}:${input}`,
      author,
      station,
      input,
      output,
      fuels,
    };
  }

  if (head === "GEOMETRY" && parts.length >= 6) {
    const [, author, workKindRaw, paramStr, totalStr, bomCsv] = parts;
    const validKinds = new Set<ClassicalWorkKind>(["aqueduct", "dome", "lighthouse", "auto_foundry", "piston_gate"]);
    if (!author || !validKinds.has(workKindRaw as ClassicalWorkKind)) return null;
    const parameter = Number(paramStr);
    const totalTiles = Number(totalStr);
    if (!Number.isFinite(parameter) || !Number.isFinite(totalTiles)) return null;
    const bom: Partial<Record<ClassicalTileRole, number>> = {};
    for (const kv of (bomCsv ?? "").split(",")) {
      const [k, v] = kv.split(":");
      if (k && Number.isFinite(Number(v))) {
        bom[k as ClassicalTileRole] = Number(v);
      }
    }
    return {
      kind: "geometry",
      id: `geometry:${workKindRaw}:${parameter}`,
      author,
      workKind: workKindRaw as ClassicalWorkKind,
      parameter,
      totalTiles,
      bom,
    };
  }

  if (head === "ATLAS" && parts.length >= 4) {
    const [, author, label, coords] = parts;
    const [xs, ys, zs] = (coords ?? "").split(",");
    const [x, y, z] = [Number(xs), Number(ys), Number(zs)];
    if (!author || !label || ![x, y, z].every(Number.isFinite)) return null;
    return {
      kind: "atlas",
      id: `atlas:${label}:${x},${y},${z}`,
      author,
      label,
      x,
      y,
      z,
    };
  }

  return null;
}

export function serializeTreatisePages(treatises: readonly AcademyTreatise[]): string[] {
  const pages: string[] = [];
  let current = "";
  for (const t of treatises) {
    const line = formatTreatiseLine(t);
    if (line.length > MAX_BOOK_PAGE_CHARS) continue;
    if (current.length === 0) {
      current = line;
    } else if (current.length + 1 + line.length <= MAX_BOOK_PAGE_CHARS) {
      current += `\n${line}`;
    } else {
      pages.push(current);
      current = line;
      if (pages.length >= MAX_BOOK_PAGES - 1) break;
    }
  }
  if (current.length > 0 && pages.length < MAX_BOOK_PAGES) pages.push(current);
  return pages;
}

export function parseTreatisePages(pages: readonly string[]): AcademyTreatise[] {
  const out: AcademyTreatise[] = [];
  for (const page of pages) {
    for (const line of page.split(/\r?\n/)) {
      const parsed = parseTreatiseLine(line);
      if (parsed) out.push(parsed);
    }
  }
  return out;
}

/** Creates a deductive geometric treatise from a 3D classical blueprint, summarizing its exact Bill of Materials. */
export function deduceGeometricTreatise(author: string, blueprint: ClassicalBlueprint): AcademyTreatise {
  const fullBom = computeClassicalBillOfMaterials(blueprint);
  const bom: Partial<Record<ClassicalTileRole, number>> = {};
  for (const [role, count] of Object.entries(fullBom)) {
    if (count > 0) bom[role as ClassicalTileRole] = count;
  }
  return {
    kind: "geometry",
    id: `geometry:${blueprint.kind}:${blueprint.radius ?? blueprint.height ?? blueprint.tiles.length}`,
    author,
    workKind: blueprint.kind,
    parameter: blueprint.radius ?? blueprint.height ?? blueprint.tiles.length,
    totalTiles: blueprint.tiles.length,
    bom,
  };
}

export function createAcademyLibraryStore(initial?: SavedAcademyLibrary): AcademyLibraryStore {
  const byId = new Map<string, AcademyTreatise>();
  for (const t of initial?.treatises ?? []) {
    byId.set(t.id, t);
  }

  return {
    treatises: () => [...byId.values()],

    addTreatise(entry) {
      const existed = byId.has(entry.id);
      byId.set(entry.id, entry);
      return !existed;
    },

    hasRecipeTreatise(output) {
      return byId.has(`recipe:${output}`);
    },

    hasThermalTreatise(station, input) {
      return byId.has(`thermal:${station}:${input}`);
    },

    unlearnedCountFor(ctx) {
      let count = 0;
      for (const t of byId.values()) {
        if (t.kind === "recipe" && ctx.recipes && !ctx.recipes.has(t.output)) count++;
        if (t.kind === "thermal" && ctx.transforms && !ctx.transforms.hasInput(t.input, t.station)) count++;
      }
      return count;
    },

    unsharedDiscoveriesOf(ctx, author) {
      const out: AcademyTreatise[] = [];
      for (const r of ctx.recipes?.list() ?? []) {
        if (!byId.has(`recipe:${r.output}`)) {
          out.push({
            kind: "recipe",
            id: `recipe:${r.output}`,
            author,
            output: r.output,
            makes: r.makes,
            size: r.size,
            template: r.template,
            grid: [...r.grid],
          });
        }
      }
      const fuels = ctx.transforms?.fuels() ?? [];
      for (const tr of ctx.transforms?.list() ?? []) {
        if (!byId.has(`thermal:${tr.station}:${tr.input}`)) {
          out.push({
            kind: "thermal",
            id: `thermal:${tr.station}:${tr.input}`,
            author,
            station: tr.station,
            input: tr.input,
            output: tr.output,
            fuels: [...fuels],
          });
        }
      }
      return out;
    },

    ingestInto(ctx) {
      const recipesLearned: string[] = [];
      const transformsLearned: string[] = [];
      const now = Date.now();
      for (const t of byId.values()) {
        if (t.kind === "recipe" && ctx.recipes && !ctx.recipes.has(t.output)) {
          const rec: Omit<DiscoveredRecipe, "ingredients"> = {
            output: t.output,
            makes: t.makes,
            size: t.size,
            grid: [...t.grid],
            template: t.template,
            learnedBy: "observed",
            discoveredAt: now,
          };
          if (ctx.recipes.record(rec)) recipesLearned.push(t.output);
        } else if (t.kind === "thermal" && ctx.transforms) {
          for (const f of t.fuels) ctx.transforms.recordFuel(f);
          if (!ctx.transforms.hasInput(t.input, t.station)) {
            const tr: DiscoveredTransform = {
              input: t.input,
              output: t.output,
              station: t.station,
              learnedBy: "observed",
              discoveredAt: now,
            };
            if (ctx.transforms.record(tr)) transformsLearned.push(`${t.input}->${t.output}`);
          }
        }
      }
      return { recipesLearned, transformsLearned };
    },

    describeForPlanner(ctx) {
      const total = byId.size;
      if (total === 0) return null;
      const unlearned = this.unlearnedCountFor(ctx);
      const geomCount = [...byId.values()].filter((t) => t.kind === "geometry").length;
      return `Academy Library: ${total} archived treatises (${geomCount} geometric blueprints)${unlearned > 0 ? ` — ${unlearned} unread technical treatises available via consult_academy!` : "."}`;
    },

    snapshot() {
      return { version: 1, treatises: [...byId.values()] };
    },
  };
}

export function stagedAcademyFile(): string {
  return "data/staged-academy.json";
}

export async function loadAcademyLibrary(filePath = stagedAcademyFile()): Promise<AcademyLibraryStore> {
  try {
    const raw = JSON.parse(await readFile(filePath, "utf8")) as SavedAcademyLibrary;
    return createAcademyLibraryStore(raw);
  } catch {
    return createAcademyLibraryStore();
  }
}

export async function saveAcademyLibrary(store: AcademyLibraryStore, filePath = stagedAcademyFile()): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(store.snapshot(), null, 2), "utf8");
}

const academyByCtx = new WeakMap<MinecraftCtx, { store: AcademyLibraryStore; author: string }>();

export function attachAcademyLibrary(ctx: MinecraftCtx, store: AcademyLibraryStore, author: string): void {
  academyByCtx.set(ctx, { store, author });
}

export function academyLibraryOf(ctx: MinecraftCtx): { store: AcademyLibraryStore; author: string } | undefined {
  return academyByCtx.get(ctx);
}

export type AcademyActionPlan =
  | { kind: "study_library"; shelf: Block; unlearnedCount: number }
  | { kind: "publish_codex"; shelf: Block; treatises: AcademyTreatise[]; hasWritableBook: boolean };

function nearestBookshelf(ctx: MinecraftCtx): Block | null {
  const positions = scanBlocks(ctx.bot, isChiseledBookshelfBlock, LIBRARY_SCAN_RADIUS, 16);
  let best: { block: Block; dist: number } | null = null;
  for (const pos of positions) {
    const b = ctx.bot.blockAt(pos);
    if (!b || !isChiseledBookshelfBlock(b.name)) continue;
    const dist = pos.distanceTo(ctx.bot.entity.position);
    if (!best || dist < best.dist) best = { block: b, dist };
  }
  return best?.block ?? null;
}

export function planConsultAcademy(ctx: MinecraftCtx): AcademyActionPlan | null {
  const attached = academyByCtx.get(ctx);
  if (!attached) return null;
  const shelf = nearestBookshelf(ctx);
  if (!shelf) return null;

  // 1. Study unread treatises from the Great Library (`chiseled_bookshelf`) to ratchet recipes & smelting knowledge:
  const unlearned = attached.store.unlearnedCountFor(ctx);
  if (unlearned > 0) {
    return { kind: "study_library", shelf, unlearnedCount: unlearned };
  }

  // 2. Publish & shelve newly discovered crafting/thermal treatises onto an open `chiseled_bookshelf` slot:
  const unshared = attached.store.unsharedDiscoveriesOf(ctx, attached.author);
  const openSlots = 6 - occupiedBookshelfSlots(shelf).length;
  const hasWritableBook = carriedCount(ctx.bot, (n) => n === "writable_book") > 0;
  const hasAnyBook = hasWritableBook || carriedCount(ctx.bot, (n) => n === "book" || n === "written_book") > 0;
  if (unshared.length > 0 && openSlots > 0 && hasAnyBook) {
    return {
      kind: "publish_codex",
      shelf,
      treatises: unshared.slice(0, 12),
      hasWritableBook,
    };
  }

  return null;
}

export const consultAcademy: Skill<MinecraftCtx> = definePlannedSkill<MinecraftCtx, AcademyActionPlan>({
  name: "consult_academy",
  description:
    "Author, shelve, or study technical treatises in a chiseled_bookshelf Academy library to share and ingest crafting recipes, smelting tables, and geometric blueprints across bots.",
  parts: ["legs", "hands", "head"],
  long: true,
  demanding: true,
  effects: { inventory: "both", movesAgent: true, world: true, terminates: true },
  emptyReason: "no nearby chiseled_bookshelf with unread treatises or publishable discoveries + carried book",

  whyBlocked(ctx) {
    if (planConsultAcademy(ctx) !== null) return null;
    if (!nearestBookshelf(ctx)) return "no chiseled_bookshelf library within 20 blocks";
    return "all archived treatises are already learned and either no new discoveries or no book is carried to publish";
  },

  plan: planConsultAcademy,

  execute: (ctx, plan, _target, signal) =>
    watched(
      ctx.bot,
      "consult_academy",
      {},
      async () => {
      const attached = academyByCtx.get(ctx);
      if (!attached) return { status: "failed", reason: "Academy store not attached" };
      if (signal.aborted) return { status: "interrupted" };

      if (ctx.bot.entity.position.distanceTo(plan.shelf.position.offset(0.5, 0.5, 0.5)) > 3.6) {
        const nav = await ctx.locomotion.goTo(plan.shelf.position.offset(0.5, 0, 0.5), { range: 2.5 }, signal);
        if (nav.status !== "done") {
          return { status: "failed", reason: `could not reach chiseled_bookshelf at ${plan.shelf.position}` };
        }
      }
      if (signal.aborted) return { status: "interrupted" };
      const liveShelf = ctx.bot.blockAt(plan.shelf.position) ?? plan.shelf;

      if (plan.kind === "study_library") {
        // If a physical volume is shelved in the chiseled_bookshelf, pull it, read any embedded NBT/component pages, and re-shelve it!
        if (occupiedBookshelfSlots(liveShelf).length > 0) {
          const pulled = await doUnshelveBook(ctx.bot, liveShelf);
          if (pulled) {
            for (const item of ctx.bot.inventory.items()) {
              if (item.name === "writable_book" || item.name === "written_book") {
                const contents = extractBookContents(item);
                for (const t of parseTreatisePages(contents.pages)) {
                  attached.store.addTreatise(t);
                }
              }
            }
            const refreshedShelf = ctx.bot.blockAt(plan.shelf.position) ?? liveShelf;
            await doShelveBook(ctx.bot, refreshedShelf);
          }
        }
        const ingested = attached.store.ingestInto(ctx);
        ctx.log(
          `consult_academy: studied Academy treatises — learned ${ingested.recipesLearned.length} recipes and ${ingested.transformsLearned.length} thermal transforms`,
        );
        return {
          status: "done",
          changes: {
            academyAction: "study",
            recipesLearned: ingested.recipesLearned.length,
            transformsLearned: ingested.transformsLearned.length,
          },
        };
      }

      // Publish new codex volume
      let publishedCount = 0;
      for (const t of plan.treatises) {
        if (attached.store.addTreatise(t)) publishedCount++;
      }
      if (plan.hasWritableBook) {
        const pages = serializeTreatisePages(plan.treatises);
        if (pages.length > 0) {
          await doWriteBook(ctx.bot, pages);
        }
      }
      const shelved = await doShelveBook(ctx.bot, liveShelf);
      ctx.log(
        `consult_academy: published ${publishedCount} treatises into Academy library${shelved ? " (shelved volume in chiseled_bookshelf)" : ""}`,
      );
      return {
        status: "done",
        changes: {
          academyAction: "publish",
          publishedTreatises: publishedCount,
          shelved,
        },
      };
    },
      signal,
    ),
});
