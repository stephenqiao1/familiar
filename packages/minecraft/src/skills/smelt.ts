import { checkSpend, spendableStacks } from "../reserve.js";
import type { Skill } from "@familiar/contracts";
import type { Bot } from "mineflayer";
import { Vec3 } from "vec3";
import { sleepFor } from "../abort.js";
import { countByName } from "../encode/encode-self.js";
import { posId } from "../encode/scan-blocks.js";
import { isHearth, isTreeLog } from "../encode/scan-useful-blocks.js";
import { foodValue, isFood } from "../foods.js";
import type { Block } from "../mc-types.js";
import { doClose } from "../primitives/close.js";
import { doEquip } from "../primitives/equip.js";
import {
  doOpenFurnace,
  doPutFurnaceFuel,
  doPutFurnaceInput,
  doTakeFurnaceFuel,
  doTakeFurnaceInput,
  doTakeFurnaceOutput,
} from "../primitives/furnace.js";
import { syncPlayerInventory } from "../primitives/tinker-grid.js";
import { doUseOnBlock } from "../primitives/use-on.js";
import { watched } from "../primitives/watch.js";
import type { MinecraftCtx } from "../skill-context.js";
import { parseTarget } from "../target.js";
import { isCandidateThermalFuel, isCandidateThermalInput, type ThermalBook, type ThermalStation } from "../thermal-book.js";
import { isPerceivedBlockPos, parseItemNameTarget, scanMatchingBlocks } from "./survival-helpers.js";

type InventoryItem = ReturnType<Bot["inventory"]["items"]>[number];

const SMELT_RADIUS = 16;
const WALK_RANGE = 3;
const POLL_MS = 500;
const MS_PER_ITEM = 14_000;
const CAMPFIRE_COOK_MAX_MS = 34_000;

// Legacy fallback lists used ONLY when `ctx.transforms` is omitted (offline unit-test harnesses).
const LEGACY_ORE_INPUTS = ["raw_iron", "raw_copper", "raw_gold", "iron_ore", "copper_ore", "gold_ore"] as const;
const LEGACY_FOOD_INPUTS = ["beef", "porkchop", "mutton", "chicken", "salmon", "cod", "potato"] as const;
const LEGACY_ALL_INPUTS = [...LEGACY_ORE_INPUTS, ...LEGACY_FOOD_INPUTS] as const;
const LEGACY_ORE_SET = new Set<string>(LEGACY_ORE_INPUTS);
const LEGACY_FOOD_SET = new Set<string>(LEGACY_FOOD_INPUTS);

const FURNACE_KINDS = new Set(["furnace", "smoker", "blast_furnace"]);
const FIRE_LIGHTERS = new Set(["flint_and_steel", "fire_charge"]);

interface SmeltChoice {
  mode: "kindle" | "known" | "discover";
  kind: ThermalStation;
  block: Block;
  input?: InventoryItem;
  fuel?: InventoryItem;
  lighter?: InventoryItem;
}

function legacyAcceptsInput(stationName: string, itemName: string): boolean {
  if (stationName === "furnace") return LEGACY_ORE_SET.has(itemName) || LEGACY_FOOD_SET.has(itemName);
  if (stationName === "blast_furnace") return LEGACY_ORE_SET.has(itemName);
  if (stationName === "smoker") return LEGACY_FOOD_SET.has(itemName);
  if (isHearth(stationName)) return LEGACY_FOOD_SET.has(itemName);
  return false;
}

function legacyBestFuel(bot: Bot): { item: InventoryItem; itemsPerUnit: number } | null {
  const items = spendableStacks(bot);
  const coal = items.find((i) => i.name === "coal" && i.count >= 1);
  if (coal) return { item: coal, itemsPerUnit: 8 };
  const charcoal = items.find((i) => i.name === "charcoal" && i.count >= 1);
  if (charcoal) return { item: charcoal, itemsPerUnit: 8 };
  const planks = items.find((i) => i.name.endsWith("_planks") && i.count >= 1);
  if (planks) return { item: planks, itemsPerUnit: 1 };
  const sticks = items.find((i) => i.name === "stick" && i.count >= 2);
  if (sticks) return { item: sticks, itemsPerUnit: 0.5 };
  const logs = items.find((i) => isTreeLog(i.name) && i.count >= 1);
  if (logs) return { item: logs, itemsPerUnit: 1 };
  return null;
}

function knownFuelItem(bot: Bot, book: ThermalBook, reserveInputName?: string): { item: InventoryItem; itemsPerUnit: number } | null {
  const items = spendableStacks(bot);
  const knownFuels = book.fuels();
  const ranked = [...knownFuels].sort((a, b) => {
    const rank = (n: string) => (n === "coal" || n === "charcoal" ? 0 : n.endsWith("_planks") ? 1 : n === "stick" ? 2 : 3);
    return rank(a) - rank(b);
  });
  for (const fname of ranked) {
    const minNeeded = fname === "stick" ? 2 : 1;
    const extraForInput = fname === reserveInputName ? 1 : 0;
    const found = items.find((i) => i.name === fname && i.count >= minNeeded + extraForInput);
    if (found) {
      const itemsPerUnit = fname === "coal" || fname === "charcoal" ? 8 : fname === "stick" ? 0.5 : 1;
      return { item: found, itemsPerUnit };
    }
  }
  return null;
}

function untriedFuelCandidates(bot: Bot, book: ThermalBook, reserveInputName?: string): InventoryItem[] {
  const seen = new Set<string>();
  const out: InventoryItem[] = [];
  // Try wood/stick/coal-like items naturally carried without hardcoding what succeeds: non-fuels get rejected by slot 1!
  for (const item of spendableStacks(bot)) {
    if (seen.has(item.name)) continue;
    const needed = item.name === reserveInputName ? 2 : 1;
    if (item.count < needed) continue;
    if (book.hasTriedFuel(item.name)) continue;
    if (!isCandidateThermalFuel(item.name, isFood(bot, item.name))) continue;
    seen.add(item.name);
    out.push(item);
  }
  return out;
}

function untriedInputCandidates(bot: Bot, book: ThermalBook, station: ThermalStation): InventoryItem[] {
  const seen = new Set<string>();
  const out: InventoryItem[] = [];
  for (const item of spendableStacks(bot)) {
    if (item.count <= 0 || seen.has(item.name)) continue;
    if (book.hasTriedInput(station, item.name)) continue;
    if (!isCandidateThermalInput(item.name)) continue;
    // Right-clicking an open `campfire` with a solid placeable block places the block onto the fire rather than testing it on the grill!
    if (station === "campfire" && bot.registry?.blocksByName?.[item.name]?.boundingBox === "block") continue;
    seen.add(item.name);
    out.push(item);
  }
  // Prioritize raw meats/foods first when hungry or on a campfire, then ores/logs/clays/sands.
  return out.sort((a, b) => {
    const fa = foodValue(bot, a.name) !== null ? 0 : 1;
    const fb = foodValue(bot, b.name) !== null ? 0 : 1;
    return fa - fb;
  });
}

function choiceForBlockWithBook(
  ctx: MinecraftCtx,
  block: Block | null,
  book: ThermalBook,
  filterItem?: string,
): SmeltChoice | null {
  const { bot } = ctx;
  if (!block || !isPerceivedBlockPos(bot, block.position)) return null;

  // 1. Unlit campfire + carried fire-lighter -> kindle it!
  if (isHearth(block.name) && block.getProperties?.()?.lit === false) {
    const lighter = bot.inventory.items().find((i) => FIRE_LIGHTERS.has(i.name) && i.count > 0);
    if (lighter) return { mode: "kindle", kind: "campfire", block, lighter };
    return null;
  }

  const station: ThermalStation | null = FURNACE_KINDS.has(block.name)
    ? "furnace"
    : isHearth(block.name) && block.getProperties?.()?.lit !== false
      ? "campfire"
      : null;
  if (!station) return null;

  const items = spendableStacks(bot);
  const matchesFilter = (inp: string, out?: string) => !filterItem || inp === filterItem || out === filterItem;

  // 2. Known transforms in `ThermalBook` (wants first, then edible outputs, then material transforms).
  const known = book.list().filter((t) => t.station === station && matchesFilter(t.input, t.output));
  const wantedOutputs = new Set(ctx.wants().map((w) => w.item));
  const sortedKnown = [...known].sort((a, b) => {
    const wa = wantedOutputs.has(a.output) ? 0 : 1;
    const wb = wantedOutputs.has(b.output) ? 0 : 1;
    if (wa !== wb) return wa - wb;
    const ea = foodValue(bot, a.output) !== null ? 0 : 1;
    const eb = foodValue(bot, b.output) !== null ? 0 : 1;
    return ea - eb;
  });

  for (const t of sortedKnown) {
    const inputStack = items.find((i) => i.name === t.input && i.count > 0);
    if (!inputStack) continue;
    if (station === "campfire") {
      return { mode: "known", kind: "campfire", block, input: inputStack };
    }
    const alreadyLit = block.getProperties?.()?.lit === true;
    const fuel = knownFuelItem(bot, book, inputStack.name);
    if (fuel || alreadyLit) {
      return { mode: "known", kind: "furnace", block, input: inputStack, ...(fuel ? { fuel: fuel.item } : {}) };
    }
  }

  // 3. Zero-knowledge thermal experimentation (when an untried candidate input/fuel is carried)!
  const untriedInputs = untriedInputCandidates(bot, book, station).filter((i) => !filterItem || i.name === filterItem);
  if (station === "campfire") {
    if (untriedInputs.length > 0) {
      return { mode: "discover", kind: "campfire", block, input: untriedInputs[0] };
    }
    return null;
  }

  // Furnace discovery: need either (untried input + known/untried fuel) or (known input + untried fuel).
  for (const inp of untriedInputs) {
    const kFuel = knownFuelItem(bot, book, inp.name);
    if (kFuel) return { mode: "discover", kind: "furnace", block, input: inp, fuel: kFuel.item };
    const uFuels = untriedFuelCandidates(bot, book, inp.name);
    if (uFuels.length > 0) return { mode: "discover", kind: "furnace", block, input: inp, fuel: uFuels[0] };
  }
  // Or we know a smeltable input (e.g. from campfire or peer) / want to discover a new fuel for a known furnace input:
  for (const t of sortedKnown) {
    const inputStack = items.find((i) => i.name === t.input && i.count > 0);
    if (!inputStack) continue;
    const uFuels = untriedFuelCandidates(bot, book, inputStack.name);
    if (uFuels.length > 0) return { mode: "discover", kind: "furnace", block, input: inputStack, fuel: uFuels[0] };
  }

  return null;
}

function legacyChoiceForBlock(bot: Bot, block: Block | null, filterItem?: string): SmeltChoice | null {
  if (!block || !isPerceivedBlockPos(bot, block.position)) return null;
  if (isHearth(block.name) && block.getProperties?.()?.lit === false) {
    const lighter = bot.inventory.items().find((i) => FIRE_LIGHTERS.has(i.name) && i.count > 0);
    if (lighter) return { mode: "kindle", kind: "campfire", block, lighter };
    return null;
  }
  if (FURNACE_KINDS.has(block.name)) {
    const items = spendableStacks(bot);
    let input: InventoryItem | null = null;
    for (const name of LEGACY_ALL_INPUTS) {
      if (filterItem && name !== filterItem) continue;
      if (!legacyAcceptsInput(block.name, name)) continue;
      const found = items.find((i) => i.name === name && i.count > 0);
      if (found) {
        input = found;
        break;
      }
    }
    const fuel = legacyBestFuel(bot);
    if (!input || !fuel) return null;
    return { mode: "known", kind: "furnace", block, input, fuel: fuel.item };
  }
  if (isHearth(block.name) && block.getProperties?.()?.lit !== false) {
    const items = spendableStacks(bot);
    for (const name of LEGACY_ALL_INPUTS) {
      if (filterItem && name !== filterItem) continue;
      if (!legacyAcceptsInput(block.name, name)) continue;
      const found = items.find((i) => i.name === name && i.count > 0);
      if (found) return { mode: "known", kind: "campfire", block, input: found };
    }
  }
  return null;
}

function pickForBlock(ctx: MinecraftCtx, block: Block | null, filterItem?: string): SmeltChoice | null {
  return ctx.transforms
    ? choiceForBlockWithBook(ctx, block, ctx.transforms, filterItem)
    : legacyChoiceForBlock(ctx.bot, block, filterItem);
}

function chooseAutoSmelt(ctx: MinecraftCtx, filterItem?: string): SmeltChoice | null {
  const { bot } = ctx;
  const furnaces = scanMatchingBlocks(bot, (n) => FURNACE_KINDS.has(n), SMELT_RADIUS, 32);
  for (const pos of furnaces) {
    const choice = pickForBlock(ctx, bot.blockAt(pos), filterItem);
    if (choice) return choice;
  }
  const campfires = scanMatchingBlocks(bot, isHearth, SMELT_RADIUS, 32);
  for (const pos of campfires) {
    const choice = pickForBlock(ctx, bot.blockAt(pos), filterItem);
    if (choice) return choice;
  }
  return null;
}

function chooseSmelt(ctx: MinecraftCtx, target: string | undefined): SmeltChoice | null {
  const { bot } = ctx;
  if (target === undefined) return chooseAutoSmelt(ctx);

  const itemName = parseItemNameTarget(target);
  if (itemName) {
    if (FURNACE_KINDS.has(itemName) || isHearth(itemName)) {
      const hits = scanMatchingBlocks(bot, (n) => n === itemName, SMELT_RADIUS, 32);
      for (const pos of hits) {
        const c = pickForBlock(ctx, bot.blockAt(pos));
        if (c) return c;
      }
      return null;
    }
    return chooseAutoSmelt(ctx, itemName);
  }

  const parsed = parseTarget(target);
  if (parsed?.kind === "pos") {
    const pos = new Vec3(parsed.x, parsed.y, parsed.z).floored();
    if (pos.distanceTo(bot.entity.position) > SMELT_RADIUS) return null;
    return pickForBlock(ctx, bot.blockAt(pos));
  }
  if (parsed?.kind === "nearest") {
    const hits = scanMatchingBlocks(bot, (n) => n === parsed.name, SMELT_RADIUS, 32);
    for (const pos of hits) {
      const c = pickForBlock(ctx, bot.blockAt(pos));
      if (c) return c;
    }
  }
  return null;
}

function fuelNeededFor(fuelName: string, batchCount: number, available: number): number {
  if (fuelName === "coal" || fuelName === "charcoal") {
    return Math.min(available, Math.max(1, Math.ceil(batchCount / 8)));
  }
  if (fuelName === "stick") {
    return Math.min(available, batchCount * 2);
  }
  return Math.min(available, batchCount);
}

function countItem(bot: Bot, name: string): number {
  return bot.inventory.items().filter((i) => i.name === name).reduce((s, i) => s + i.count, 0);
}

async function sweepFreshCampfireOutput(
  ctx: MinecraftCtx,
  stationPos: Vec3,
  beforeInv: Record<string, number>,
  excludeInput: string,
  preExistingEntityIds: ReadonlySet<number>,
  signal: AbortSignal,
): Promise<string | null> {
  const { bot } = ctx;
  const center = stationPos.offset(0.5, 0.5, 0.5);
  const freshDrops = Object.values(bot.entities ?? {})
    .filter(
      (e) =>
        e &&
        e !== bot.entity &&
        e.name === "item" &&
        e.isValid !== false &&
        !preExistingEntityIds.has(e.id) &&
        e.position.distanceTo(center) <= 3.2,
    )
    .sort((a, b) => a.position.distanceTo(bot.entity.position) - b.position.distanceTo(bot.entity.position));

  const isIncidentalForestDrop = (name: string) =>
    isTreeLog(name) ||
    name === "stick" ||
    name.endsWith("_sapling") ||
    name === "apple" ||
    name === "leaf_litter" ||
    name.endsWith("_seeds");

  // 1. Check if the bot was standing close enough to the campfire (<1.5m) that vanilla already auto-picked up the roasted item!
  const directInv = countByName(bot.inventory.items());
  for (const [name, cnt] of Object.entries(directInv)) {
    if (name !== excludeInput && !isIncidentalForestDrop(name) && cnt > (beforeInv[name] ?? 0)) {
      return name;
    }
  }

  if (freshDrops.length === 0) return null;

  for (const drop of freshDrops) {
    if (signal.aborted) break;
    if (bot.entity.position.distanceTo(drop.position) > 1.2) {
      await ctx.locomotion.goTo(drop.position, { range: 1 }, signal).catch(() => {});
    }
    await sleepFor(250, signal).catch(() => {});
  }
  await syncPlayerInventory(bot).catch(() => {});
  const nowInv = countByName(bot.inventory.items());
  for (const [name, cnt] of Object.entries(nowInv)) {
    if (name !== excludeInput && !isIncidentalForestDrop(name) && cnt > (beforeInv[name] ?? 0)) {
      return name;
    }
  }
  return null;
}

/**
 * Kindles unlit hearths, experiments with untried materials on campfires & furnaces to discover
 * thermal transformations (`known-transforms.json`), and batch-cooks/smelts discovered transforms.
 */
export const smelt: Skill<MinecraftCtx> = {
  name: "smelt",
  description:
    "Cook, fire, or smelt materials on a campfire or furnace (discovers which carried items transform on heat or burn as fuel, and kindles unlit campfires).",
  parts: ["legs", "hands", "head"],
  demanding: true,

  canRun(ctx, target) {
    return chooseSmelt(ctx, target) !== null;
  },

  async run(ctx, target, signal) {
    const { bot, transforms } = ctx;
    const chosen = chooseSmelt(ctx, target);
    if (!chosen) return { status: "failed", reason: "no reachable furnace/campfire with matching or untried input" };

    const stationPos = chosen.block.position.clone();
    if (bot.entity.position.distanceTo(stationPos.offset(0.5, 0.5, 0.5)) > WALK_RANGE + 0.5) {
      const walk = await ctx.locomotion.goTo(stationPos, { range: WALK_RANGE }, signal);
      if (walk.status !== "done") return walk;
    }
    if (signal.aborted) return { status: "interrupted" };

    const live = bot.blockAt(stationPos);
    if (!live) return { status: "failed", reason: `nothing at ${posId(stationPos)}` };

    // ── MODE 0: Kindle an unlit campfire ──
    if (chosen.mode === "kindle" && chosen.lighter) {
      const lighter = bot.inventory.items().find((i) => i.name === chosen.lighter!.name && i.count > 0);
      if (!lighter) return { status: "failed", reason: "no fire-lighter in hand" };
      await watched(bot, "equip", {}, () => doEquip(bot, lighter), signal);
      await watched(bot, "use_on", { block: stationPos }, () => doUseOnBlock(bot, live), signal);
      await sleepFor(200, signal).catch(() => {});
      const afterBlock = bot.blockAt(stationPos);
      return afterBlock?.getProperties?.()?.lit === true
        ? { status: "done", aimedAt: posId(stationPos), changes: { kindled: live.name } }
        : { status: "failed", reason: `could not light ${live.name}` };
    }

    // ── CAMPFIRE FLOW (Known cooking & Zero-knowledge thermal experimentation) ──
    if (chosen.kind === "campfire") {
      if (!isHearth(live.name) || live.getProperties?.()?.lit === false) {
        return { status: "failed", reason: "campfire is not lit" };
      }

      if (chosen.mode === "discover" && transforms) {
        const requestedItem = parseItemNameTarget(target);
        const candidates = untriedInputCandidates(bot, transforms, "campfire")
          .filter((c) => !requestedItem || c.name === requestedItem)
          .slice(0, 6);
        let rejectedCount = 0;
        for (const cand of candidates) {
          if (signal.aborted) return { status: "interrupted" };
          const stack = bot.inventory.items().find((i) => i.name === cand.name && i.count > 0);
          if (!stack) continue;
          const beforeInv = countByName(bot.inventory.items());
          const beforeCnt = beforeInv[stack.name] ?? 0;
          if (bot.heldItem?.name !== stack.name) {
            await watched(bot, "equip", {}, () => doEquip(bot, stack), signal);
          }
          await watched(bot, "use_on", { block: stationPos }, () => doUseOnBlock(bot, live), signal);
          await sleepFor(180, signal).catch(() => {});

          if (countItem(bot, stack.name) >= beforeCnt) {
            // Campfire rejected this material with zero item loss -> mark tried and test next!
            transforms.markTriedInput("campfire", stack.name);
            rejectedCount++;
            ctx.log(`smelt: ${stack.name} did not catch on ${live.name}`);
            continue;
          }

          // Accepted onto campfire embers! Vanilla campfire roasts for 30s (600 ticks); snapshot pre-existing items so falling forest sticks/saplings aren't mistaken for roast output!
          const preExistingIds = new Set(
            Object.values(bot.entities ?? {})
              .filter((e) => e && e.name === "item")
              .map((e) => e.id),
          );
          ctx.log(`smelt: ${stack.name} accepted onto ${live.name} — watching what it roasts into...`);
          let elapsed = 0;
          let outputName: string | null = null;
          while (elapsed < CAMPFIRE_COOK_MAX_MS && !signal.aborted) {
            await sleepFor(POLL_MS, signal).catch(() => {});
            if (signal.aborted) return { status: "interrupted" };
            elapsed += POLL_MS;
            if (elapsed < 24_000) continue;
            outputName = await sweepFreshCampfireOutput(ctx, stationPos, beforeInv, stack.name, preExistingIds, signal);
            if (outputName) break;
          }
          if (outputName) {
            transforms.record({
              input: stack.name,
              output: outputName,
              station: "campfire",
              learnedBy: "experiment",
              discoveredAt: Date.now(),
            });
            ctx.log(`smelt: discovered campfire transform ${stack.name} -> ${outputName}!`);
            return {
              status: "done",
              aimedAt: posId(stationPos),
              changes: { cooking: stack.name, cooked: outputName, count: 1, discoveredTransforms: [outputName] },
            };
          }
          return { status: "done", aimedAt: posId(stationPos), changes: { cooking: stack.name, count: 1 } };
        }
        return rejectedCount > 0
          ? { status: "done", aimedAt: posId(stationPos), changes: { testedThermalInputs: rejectedCount, discoveredTransforms: [] } }
          : { status: "failed", reason: "no untried items left for campfire" };
      }

      // Known campfire cooking (preserves legacy `changes: { cooking, count }` contract).
      const meatName = chosen.input!.name;
      let placed = 0;
      for (let i = 0; i < 2; i++) {
        if (signal.aborted) return { status: "interrupted" };
        const stack = bot.inventory.items().find((it) => it.name === meatName && it.count > 0);
        if (!stack) break;
        if (bot.heldItem?.name !== stack.name) {
          await watched(bot, "equip", {}, () => doEquip(bot, stack), signal);
        }
        await watched(bot, "use_on", { block: stationPos }, () => doUseOnBlock(bot, live), signal);
        placed++;
      }
      return placed > 0
        ? { status: "done", aimedAt: posId(stationPos), changes: { cooking: meatName, count: placed } }
        : { status: "failed", reason: "no raw food left to cook" };
    }

    // ── FURNACE / SMOKER / BLAST_FURNACE FLOW ──
    const furnace = await watched(bot, "open", { block: stationPos }, () => doOpenFurnace(bot, live, signal), signal);
    if (!furnace) return { status: "interrupted" };

    try {
      let smelted = await doTakeFurnaceOutput(furnace);

      // Zero-knowledge furnace experimentation!
      if (chosen.mode === "discover" && transforms) {
        const requestedItem = parseItemNameTarget(target);
        await doTakeFurnaceInput(furnace).catch(() => {});
        await doTakeFurnaceFuel(furnace).catch(() => {});

        const candidateInputs = [
          ...untriedInputCandidates(bot, transforms, "furnace"),
          ...transforms
            .list()
            .filter((t) => t.station === "furnace")
            .flatMap((t) => {
              const s = bot.inventory.items().find((i) => i.name === t.input && i.count > 0);
              return s ? [s] : [];
            }),
        ].filter((c) => !requestedItem || c.name === requestedItem);
        let probes = 0;
        for (const inpCand of candidateInputs) {
          if (probes >= 5 || signal.aborted) break;
          const inpNow = bot.inventory.items().find((i) => i.name === inpCand.name && i.count > 0);
          if (!inpNow) continue;

          const fuelCandidates = [
            ...(knownFuelItem(bot, transforms, inpNow.name) ? [knownFuelItem(bot, transforms, inpNow.name)!.item] : []),
            ...untriedFuelCandidates(bot, transforms, inpNow.name),
          ];
          if (fuelCandidates.length === 0 && !(bot.blockAt(stationPos)?.getProperties?.()?.lit === true)) continue;

          const wasAlreadyLit = bot.blockAt(stationPos)?.getProperties?.()?.lit === true;
          let fuelVerified = wasAlreadyLit;
          let activeFuelName: string | null = null;

          // Always stage enough fuel in slot 1 for a full 10s smelt (2 units for small kindling like sticks/slabs/saplings)!
          if (furnace.fuelItem() === null && fuelCandidates.length > 0) {
            for (const fCand of fuelCandidates) {
              if (signal.aborted) break;
              const isSmallKindling =
                fCand.name === "stick" || fCand.name.endsWith("_slab") || fCand.name.endsWith("_sapling") || fCand.name === "bamboo";
              const fuelDose = isSmallKindling ? 2 : 1;
              const minRequired = fuelDose + (fCand.name === inpNow.name ? 1 : 0);
              const fStack = bot.inventory.items().find((i) => i.name === fCand.name && i.count >= minRequired);
              if (!fStack) continue;
              try {
                checkSpend(bot, { [fStack.name]: fuelDose });
                await doPutFurnaceFuel(furnace, fStack.type, fuelDose);
              } catch {
                // Server rejected non-fuel in slot 1!
              }
              await sleepFor(150, signal).catch(() => {});
              if (furnace.fuelItem() !== null || (furnace.fuel ?? 0) > 0) {
                activeFuelName = fStack.name;
                transforms.recordFuel(fStack.name);
                fuelVerified = true;
                break;
              }
              transforms.markTriedFuel(fStack.name);
              ctx.log(`smelt: ${fStack.name} is not furnace fuel`);
            }
          }

          if (!fuelVerified) continue;

          const inpAfterFuel = bot.inventory.items().find((i) => i.name === inpNow.name && i.count > 0);
          if (!inpAfterFuel) {
            await doTakeFurnaceFuel(furnace).catch(() => {});
            continue;
          }

          probes++;
          try {
            checkSpend(bot, { [inpAfterFuel.name]: 1 });
            await doPutFurnaceInput(furnace, inpAfterFuel.type, 1);
          } catch {
            transforms.markTriedInput("furnace", inpNow.name);
            await doTakeFurnaceFuel(furnace).catch(() => {});
            continue;
          }

          await sleepFor(650, signal).catch(() => {});
          const ignited =
            furnace.fuelItem() === null ||
            (furnace.fuel ?? 0) > 0 ||
            (furnace.progress ?? 0) > 0 ||
            furnace.outputItem() !== null ||
            bot.blockAt(stationPos)?.getProperties?.()?.lit === true;

          if (!ignited) {
            // Valid fuel in slot 1 did NOT ignite for this input -> input is non-smeltable! Return 100% of items!
            await doTakeFurnaceInput(furnace).catch(() => {});
            await doTakeFurnaceFuel(furnace).catch(() => {});
            transforms.markTriedInput("furnace", inpNow.name);
            ctx.log(`smelt: ${inpNow.name} did not smelt in ${live.name}`);
            continue;
          }

          if (activeFuelName) transforms.recordFuel(activeFuelName);
          ctx.log(`smelt: ${inpNow.name} ignited in ${live.name} — waiting for output...`);
          let elapsed = 0;
          while (furnace.outputItem() === null && furnace.inputItem() !== null && elapsed < MS_PER_ITEM) {
            await sleepFor(POLL_MS, signal);
            elapsed += POLL_MS;
          }
          const discoveredOut = await doTakeFurnaceOutput(furnace);
          await doTakeFurnaceInput(furnace).catch(() => {});
          await doTakeFurnaceFuel(furnace).catch(() => {});

          if (discoveredOut) {
            const isNew = transforms.record({
              input: inpNow.name,
              output: discoveredOut,
              station: "furnace",
              learnedBy: "experiment",
              discoveredAt: Date.now(),
            });
            ctx.log(`smelt: discovered furnace transform ${inpNow.name} -> ${discoveredOut}!`);
            return {
              status: "done",
              aimedAt: posId(stationPos),
              changes: {
                smelted: discoveredOut,
                ...(isNew ? { discoveredTransforms: [discoveredOut] } : {}),
              },
            };
          }
          transforms.markTriedInput("furnace", inpNow.name);
        }

        await doTakeFurnaceInput(furnace).catch(() => {});
        await doTakeFurnaceFuel(furnace).catch(() => {});
        return probes > 0
          ? { status: "done", aimedAt: posId(stationPos), changes: { testedThermalInputs: probes, discoveredTransforms: [] } }
          : { status: "failed", reason: "no valid fuel or untried smeltable item available" };
      }

      // Known furnace batch smelting.
      const inputStack = chosen.input ? bot.inventory.items().find((i) => i.name === chosen.input!.name && i.count > 0) : null;
      const fuelInfo = transforms ? knownFuelItem(bot, transforms, inputStack?.name) : legacyBestFuel(bot);
      const alreadyBurning = (furnace.fuel ?? 0) > 0 || bot.blockAt(stationPos)?.getProperties?.()?.lit === true;

      if (inputStack && (fuelInfo || furnace.fuelItem() || alreadyBurning)) {
        const maxByFuel = fuelInfo
          ? Math.max(1, Math.floor(fuelInfo.item.count * fuelInfo.itemsPerUnit))
          : 4;
        const batchCount = Math.min(4, inputStack.count, maxByFuel);

        if (!furnace.fuelItem() && !alreadyBurning && fuelInfo) {
          const fuelCount = fuelNeededFor(fuelInfo.item.name, batchCount, fuelInfo.item.count);
          if (fuelCount > 0) {
            checkSpend(bot, { [fuelInfo.item.name]: fuelCount });
            await doPutFurnaceFuel(furnace, fuelInfo.item.type, fuelCount);
          }
        }

        const existingIn = furnace.inputItem();
        if (!existingIn || existingIn.type === inputStack.type) {
          checkSpend(bot, { [inputStack.name]: batchCount });
          await doPutFurnaceInput(furnace, inputStack.type, batchCount);
        }

        const maxWaitMs = MS_PER_ITEM * Math.max(1, batchCount);
        let elapsed = 0;
        while (furnace.inputItem() !== null && elapsed < maxWaitMs) {
          const stillLit = (furnace.fuel ?? 0) > 0 || bot.blockAt(stationPos)?.getProperties?.()?.lit === true;
          if (elapsed >= MS_PER_ITEM && !furnace.outputItem() && !stillLit && !furnace.fuelItem()) break;
          await sleepFor(POLL_MS, signal);
          elapsed += POLL_MS;
        }
        const freshOut = await doTakeFurnaceOutput(furnace);
        if (freshOut) smelted = freshOut;
      }

      return smelted
        ? { status: "done", aimedAt: posId(stationPos), changes: { smelted } }
        : { status: "failed", reason: "nothing finished smelting in time" };
    } catch (error) {
      if (signal.aborted) return { status: "interrupted" };
      return { status: "failed", reason: error instanceof Error ? error.message : String(error) };
    } finally {
      await watched(bot, "close", {}, () => doClose(bot)).catch(() => {});
      await syncPlayerInventory(bot).catch(() => {});
    }
  },
};
