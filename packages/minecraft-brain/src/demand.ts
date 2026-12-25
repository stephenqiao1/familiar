import type { Goal, ItemWant, Skill, Step, Workspace } from "@familiar/contracts";
import type { BondStore } from "@familiar/neuromodulators";
import { carriedFamilyCount, isTreeLog, matchesItemFamily, parseTarget, resourceName, type MinecraftCtx, type MinecraftStateData } from "@familiar/minecraft";
import { compatibleItem, inventoryTargets } from "./conditions.js";
import { minecraftDataOf } from "./read-state.js";

type Stock = Record<string, number>;
type Request = Readonly<ItemWant>;

/** Holdings overlap. Consumptions add. A generic floor may be kept with other species. */
export function materialTargets(floor: Request | undefined, order: Request | undefined, uses: readonly Request[]): ItemWant[] {
  const items = new Set(uses.map(w => resourceName(w.item)));
  if (floor) items.add(floor.item);
  if (order) items.add(order.item);
  return Array.from(items, item => {
    const kept = floor && matchesItemFamily(floor.item, item) ? floor.count : 0;
    const spent = uses.reduce((n, w) => n + (matchesItemFamily(resourceName(w.item), item) ? w.count : 0), 0);
    return { item, count: Math.max(kept + spent, order?.item === item ? order.count : 0) };
  });
}

/** Specific inputs take precedence while missing. Do not count the same oak log twice. */
export function requirement(targets: readonly Request[], inventory: Stock, item: string) {
  const name = resourceName(item);
  const relevant = targets.filter(w => compatibleItem(w.item, name));
  // Preserve the ordinary wood provisioning limit without turning it into a new goal.
  if (!relevant.length && (name === "log" || isTreeLog(name))) {
    relevant.push({ item: "log", count: Math.max(0, 8 - Math.floor(carriedFamilyCount(inventory, "planks") / 4)) });
  }
  if (!relevant.length) return undefined;
  const missing = (w: Request) => Math.max(0, w.count - carriedFamilyCount(inventory, w.item));
  const want = relevant.find(w => w.item !== name && matchesItemFamily(w.item, name) && missing(w))
    ?? relevant.find(w => w.item === name && missing(w)) ?? relevant.find(w => missing(w)) ?? relevant[0]!;
  // A missing species also fills a family shortage. Do not send another species to do the same work.
  const specific = targets.reduce((n, w) => n + (w.item !== want.item && matchesItemFamily(w.item, want.item) &&
    !matchesItemFamily(name, w.item) ? missing(w) : 0), 0);
  return { ...want, missing: Math.max(0, missing(want) - specific) };
}

function source(step: Step, skills: readonly Skill<MinecraftCtx>[], data: MinecraftStateData) {
  const routine = skills.find(s => s.name === step.skill)?.routine;
  const operations = routine?.steps ?? [{ primitive: step.skill, target: step.target }];
  const outputs = new Set<string>();
  for (const op of operations) {
    if (op.primitive !== "harvest" && op.primitive !== "take_items" && op.primitive !== "craft_item") return;
    const target = op.target && parseTarget(op.target);
    const name = target && (target.kind === "nearest" || target.kind === "item" ? target.name :
      target.kind === "pos" ? data.nearby.blocks.find(b => b.id === op.target)?.type : undefined);
    if (name) outputs.add(resourceName(name));
  }
  if (outputs.size === 1) return [...outputs][0];
  if (!outputs.size) return inventoryTargets(step.doneWhen)?.[0]?.[0]?.item;
}

/** Scope a speculative input to one bot and one opportunity. Replanning cannot refill it. */
const DAY_MS = 20 * 60_000;
export function createMaterialDemand(ctx: MinecraftCtx, skills: readonly Skill<MinecraftCtx>[], bonds: BondStore, name: string) {
  const craft = skills.find(s => s.name === "craft_item");
  let order: ItemWant | undefined;
  let experimentAt = -Infinity, preparationAt = -Infinity;
  let pending: { kind: "experiment" | "preparation"; until: number; held: number } | undefined;
  const count = (inv: Stock) => carriedFamilyCount(inv, "log");

  function derive(data: MinecraftStateData, goal: Goal | null, now: number, inv: Stock) {
    const floor = data.self.reserve;
    const uses: ItemWant[] = [];
    const seen = new Set<string>();
    for (const debt of bonds.pendingObligationsOf(name, now)) {
      // The donor must not replace or reclaim a gift while the recipient can still collect it.
      if (seen.has(debt.id) || ctx.giftsInTransit?.has(debt.id)) continue;
      seen.add(debt.id);
      const item = resourceName(debt.topic);
      if (item === "food") uses.push({ item: "cooked_food", count: 1 });
      else if (item === "log" || Object.hasOwn(ctx.bot.registry.itemsByName, item)) uses.push({ item, count: 1 });
    }
    // Evaluate only the next consuming step. Its ingredients may be reused by later steps.
    const steps = goal?.specs.slice(goal.stepsDone) ?? [];
    const step = steps.find(st => {
      const s = skills.find(s => s.name === st.skill);
      return s?.materials || s?.lacks || s?.name === "tinker";
    });
    const project = step && skills.find(s => s.name === step.skill);
    const result = step?.target && parseTarget(step.target);
    const product = result && result.kind === "item" ? result.name : undefined;
    // A craft proposal authorizes a recipe, not arbitrary stockpiling of its output.
    const independent = product && requirement(materialTargets(floor, order, uses), inv, product);
    const fulfilled = project?.name === "craft_item" && product
      ? (independent ? !independent.missing : (inv[product] ?? 0) > 0)
      : inventoryTargets(step?.doneWhen)?.some(group => group.every(w => carriedFamilyCount(inv, w.item) >= w.count));
    // An unfilled delivery can be the project even before a planner names
    // a step. Expand only one known batch and prefer its inputs to searching
    // for the finished product. The craft skill accounts for protected stock.
    const committed = !step && craft?.lacks && uses.find(w => ctx.recipes?.has(w.item) &&
      carriedFamilyCount(inv, w.item) < w.count);
    const active = committed ? craft : project;
    const target = committed ? "item:" + committed.item : step?.target;
    if (active && !fulfilled) {
      if (active.materials) uses.push(...active.materials(ctx, target));
      else if (active.lacks && (active !== craft || committed || (product && ctx.recipes?.has(product)))) {
        const inputs = active.lacks(ctx, target).filter(l => l.have < l.count)
          .map(({ item, count }) => ({ item, count }));
        uses.unshift(...inputs);
      }
    }
    // A hypothesis can ask for one sample. Dusk can justify one known torch recipe.
    // No fresh allowance on cancellation, goal churn or spending the sample.
    const held = count(inv);
    const day = data.time.dayTick ?? 0;
    const dusk = day >= 11_000 && day < 12_000 && !inv.torch;
    const testing = !fulfilled && (project?.name === "tinker" ||
      (project?.name === "craft_item" && product && ctx.recipes && !ctx.recipes.has(product) && skills.some(s => s.name === "tinker")));
    const preparation = !step && dusk && ctx.recipes?.has("torch") &&
      skills.find(s => s.name === "craft_item")?.lacks?.(ctx, "item:torch").some(l => isTreeLog(l.item) || l.item === "log");
    const kind = testing ? "experiment" : preparation ? "preparation" : undefined;
    const base = floor && compatibleItem(floor.item, "log") ? floor.count : 0;
    if (pending && (held > pending.held || now >= pending.until)) pending = undefined;
    if (kind && held === base && !inv.stick && !carriedFamilyCount(inv, "planks") &&
        !uses.some(u => compatibleItem(u.item, "log")) && now - (testing ? experimentAt : preparationAt) >= DAY_MS) {
      pending = { kind, held, until: now + 30_000 };
      if (testing) experimentAt = now;
      else preparationAt = now;
    }
    if (pending && kind === pending.kind && held === pending.held) uses.push({ item: "log", count: 1 });
    if (order && carriedFamilyCount(inv, order.item) >= order.count) order = undefined;
    return materialTargets(floor, order, uses);
  }

  function reconcileGoal(goal: Goal, ws: Workspace): Goal {
    const data = minecraftDataOf(ws.state);
    if (!data || goal.protected || goal.setBy !== "prefrontal" || (goal.steps.length && goal.stepsDone >= goal.steps.length)) return goal;
    const inv = data.self.inventory;
    const targets = derive(data, goal, ws.state.timestamp, inv);
    let stepsDone = goal.stepsDone;
    let specs = goal.specs;
    while (stepsDone < specs.length) {
      const step = specs[stepsDone]!;
      const item = source(step, skills, data);
      if (!item) break;
      const requested = inventoryTargets(step.doneWhen);
      let needed = requirement(targets, inv, item);
      if (!needed && step.skill === "craft_item" && requested?.flat().some(w => compatibleItem(item, w.item))) {
        needed = { item, count: 1, missing: carriedFamilyCount(inv, item) ? 0 : 1 };
      }
      if (!needed) {
        // A block may yield something with a different name. Leave unknown drops to the skill.
        if (!requested?.flat().some(w => compatibleItem(item, w.item))) break;
        stepsDone++;
        continue;
      }
      if (needed.missing === 0) { stepsDone++; continue; }
      // An optional automatic provisioning limit must never enlarge a smaller request.
      if (!targets.some(w => compatibleItem(item, w.item)) && requested?.length === 1 && requested[0]?.length === 1 &&
          requested[0][0]!.count < needed.count) break;
      const doneWhen = "carrying " + needed.count + " " + needed.item;
      if (step.doneWhen !== doneWhen) {
        specs = specs.slice();
        specs[stepsDone] = { ...step, doneWhen };
      }
      break;
    }
    if (stepsDone === goal.stepsDone && specs === goal.specs && targets.length === goal.wants.length &&
        targets.every((w, i) => goal.wants[i]?.item === w.item && goal.wants[i]?.count === w.count)) return goal;
    return { ...goal, specs, wants: targets, stepsDone, stepDoneAt: stepsDone === goal.stepsDone ? goal.stepDoneAt : ws.state.timestamp };
  }

  return {
    setOrder(request: ItemWant) {
      const item = resourceName(request.item);
      if (!Number.isSafeInteger(request.count) || request.count < 1 ||
          !Object.keys(ctx.bot.registry.itemsByName).some(key => matchesItemFamily(key, item))) throw new Error("Invalid material order");
      order = { item, count: request.count };
    },
    derive, reconcileGoal,
  };
}
