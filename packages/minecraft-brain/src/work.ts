import { chanceOfPayoff, type BondStore, type CommitmentRecord, type Scorebook } from "@familiar/neuromodulators";
import type { Candidate, Goal, ItemWant, Proposal, Skill, Workspace } from "@familiar/contracts";
import { type MinecraftStateData, carriedFamilyCount, isHearth, isTreeLog, matchesItemFamily, parseTarget, resourceName } from "@familiar/minecraft";
import { compatibleItem, inventoryTargets } from "./conditions.js";
import { requirement } from "./demand.js";
import { jointResource } from "./decision-view.js";
import { isPerceived, minecraftDataOf } from "./read-state.js";
import { situationOf } from "./situation-labels.js";

/** A finished plan remains visible to the planner for review, but no longer motivates actions. */
export function activePlan(goal: Goal | null): Goal | null {
  return goal?.steps.length && goal.stepsDone >= goal.steps.length ? null : goal;
}

/** In the live loop the workspace has reconciled planner wants with the same observed facts. */
export function stockTargets(ws: Workspace, goal = ws.goal) {
  const self = minecraftDataOf(ws.state)?.self;
  if (!self?.demand) return;
  const plan = activePlan(goal);
  return plan?.setBy === "prefrontal" ? plan.wants : self.demand;
}

export function shortfall(inventory: Record<string, number>, want: ItemWant): number {
  return Math.max(0, want.count - carriedFamilyCount(inventory, want.item));
}

/** A family routine can be reused for an exact species, but must seek the missing species. */
export function routineAim(target: string | undefined, goal: Goal | null, inventory: Record<string, number>) {
  if (!goal || !target) return target;
  const aimed = parseTarget(target);
  if (aimed?.kind !== "nearest" || resourceName(aimed.name) !== "log") return target;
  const required = inventoryTargets(goal.specs[goal.stepsDone]?.doneWhen);
  if (required?.length !== 1) return target;
  const exact = required[0]?.find(w => isTreeLog(w.item) && shortfall(inventory, w));
  return exact ? "nearest:" + exact.item : target;
}

/** Only attribute an entire action to one output when every operation makes that resource. */
function outputOf(steps: readonly { primitive: string; target?: string }[], ws: Workspace) {
  let output: string | undefined;
  for (const step of steps) {
    const aim = step.target && parseTarget(step.target);
    if (!aim) return;
    let item: string | undefined;
    if (step.primitive === "harvest") {
      const name = aim.kind === "nearest" ? aim.name : aim.kind === "pos" ?
        minecraftDataOf(ws.state)?.nearby.blocks.find(b => b.id === step.target)?.type : undefined;
      if (name) item = resourceName(name);
    } else if (step.primitive === "craft_item" && aim.kind === "item") item = aim.name;
    if (!item || (output && item !== output)) return;
    output = item;
  }
  return output;
}

/** Between primitives, stop a standalone replenishment chain as soon as the reserve is restored.
 * A mixed chain may still need to spend the ingredients it just gathered. */
export function routineTargets(ws: Workspace, steps: readonly { primitive: string; target?: string }[]) {
  const goal = activePlan(ws.goal);
  const step = goal?.specs[goal.stepsDone];
  const targets = stockTargets(ws);
  if (targets) {
    const item = outputOf(steps, ws);
    const relevant = item ? targets.filter(w => compatibleItem(item, w.item)) : [];
    if (relevant.length) return [relevant];
    const needed = item && requirement(targets, minecraftDataOf(ws.state)!.self.inventory, item);
    if (needed) return [[{ item: needed.item, count: needed.count }]];
  }
  if (step || goal?.wants.length) return inventoryTargets(step?.doneWhen);
  const reserve = minecraftDataOf(ws.state)?.self.reserve;
  const output = reserve && outputOf(steps, ws);
  return reserve && output && compatibleItem(output, reserve.item) ? [[reserve]] : null;
}

/** Fraction still missing for the strongest applicable reason. Unknown work keeps its normal score.
 * A learned example's quantity is not a ceiling on an explicit larger request. */
export function remainingWork<Ctx>(skill: Skill<Ctx>, target: string | undefined, ws: Workspace, goal = ws.goal): number | null {
  if (!skill.routine && skill.name !== "harvest" && skill.name !== "craft_item") return null;
  const data = minecraftDataOf(ws.state);
  const item = outputOf(skill.routine?.steps ?? [{ primitive: skill.name, target }], ws);
  if (!item || !data) return null;
  const { inventory, reserve } = data.self;
  const plan = activePlan(goal);
  const targets = stockTargets(ws, goal);
  const needed = targets && requirement(targets, inventory, item);
  if (needed) return needed.missing / Math.max(1, needed.count);
  // A planner threshold by itself cannot renew a met reserve, including in older replays.
  if (!targets && reserve && goal?.setBy === "prefrontal" && compatibleItem(item, reserve.item))
    return shortfall(inventory, reserve) / reserve.count;
  const step = plan?.specs[plan.stepsDone];
  const matches = (w: ItemWant) => compatibleItem(item, w.item);
  const reasons: ItemWant[] = [];
  if (reserve && matches(reserve)) reasons.push(reserve);
  for (const w of plan?.wants ?? []) if (matches(w)) reasons.push(w);
  const requirements = inventoryTargets(step?.doneWhen);
  if (requirements) {
    const met = requirements.some(group => group.every(w => !shortfall(inventory, w)));
    const requested = requirements.flat().filter(matches);
    if (met && requested.length && step?.skill === skill.name) return 0;
    if (!met) reasons.push(...requested);
  }
  // Keep an explicit building or crafting prerequisite when no direct quantity describes it.
  if (step && !requirements && step.skill === skill.name && !reasons.some(w => w !== reserve)) return null;
  if (!reasons.length && skill.routine && !step) {
    const example = inventoryTargets(skill.routine.outcome);
    if (example?.length === 1 && example[0]?.length === 1 && matches(example[0][0]!)) reasons.push(example[0][0]!);
  }
  if (!reasons.length) return null;
  return Math.max(...reasons.map(w => shortfall(inventory, w) / Math.max(1, w.count)));
}

export type Acquire = (item: string, missing: number) => { skill: "harvest" | "collect_drops" | "look_for"; target: string } | null;

type WorkContext = {
  scorebook: Pick<Scorebook, "get">;
  personality: { noveltyBonus: number };
  sustaining?: (ws: Workspace) => boolean;
};

// Compare only real jobs. Reliability comes from finished attempts. The value
// of trying a less familiar method falls with practice, even after failures.
function workValue(skill: string, left: number, ws: Workspace, { scorebook, personality }: WorkContext) {
  // A near deadline outranks any practice bonus. Prefer available work
  // over a speculative search when there is time to choose.
  if (left < 10_000) return 4 - left / 10_000;
  if (skill === "look_for") return -1;
  const record = scorebook.get(situationOf(ws.state), skill);
  return chanceOfPayoff(record) + Math.min(1, personality.noveltyBonus) / Math.sqrt(1 + record.runs);
}

function openOrders(targets: readonly ItemWant[], due: CommitmentRecord[], relevant: (w: ItemWant) => boolean) {
  const deadlines = new Map<string, number>();
  for (const { topic, dueAt } of due) {
    const item = resourceName(topic);
    deadlines.set(item, Math.min(deadlines.get(item) ?? Infinity, dueAt));
  }
  return targets.filter(w => deadlines.has(w.item) && relevant(w))
    .map(want => ({ want, deadline: deadlines.get(want.item)! }))
    .sort((a, b) => a.deadline - b.deadline).slice(0, 4);
}

/** A distant cliff is compatible with work on firm ground. The route still has its own safety checks. */
export function unsafeForGathering({ self, nearby }: MinecraftStateData): boolean {
  return self.asleep || self.air < 20 || self.onFire || self.inLava || self.falling || self.health <= 6 ||
    nearby.mobs.some(m => m.hostile) || (nearby.hazards.length > 0 && (
      !!self.support.edges || !self.velocity.onGround || self.inWater || !!self.pushed ||
      nearby.hazards.some(h => h.type !== "drop" || h.dist <= 1)));
}

/** A local pickup has already won the travel/work comparison. Only yield to it if it
 * survived the execution gates and would supply the same resource as this proposal. */
export function pickupSupersedes({ action, region }: Candidate, ws: Workspace, vote: readonly Candidate[]): boolean {
  if (!("skill" in action) || !action.target ||
      (action.skill !== "look_for" && action.skill !== "go_to" && action.skill !== "harvest")) return false;
  if (region !== "motor" && region !== "instinct" && region !== "striatum" && region !== "acetylcholine" && region !== "dopamine") return false;
  const pickup = vote.find(p => p.region === "obligation" && "skill" in p.action && p.action.skill === "collect_drops")?.action;
  if (!pickup || !("skill" in pickup) || !pickup.target?.startsWith("item:")) return false;
  const data = minecraftDataOf(ws.state);
  if (!data || !data.self.demand || ws.goal?.protected || ws.needs?.desperate || ws.trouble?.verdict === "leave it" ||
      data.self.locomotion.stuck || data.self.displaced || data.nearby.spoken?.length || unsafeForGathering(data)) return false;
  const aim = parseTarget(action.target);
  const kind = aim?.kind === "nearest" ? aim.name : aim?.kind === "pos" ?
    data.nearby.blocks.find(b => b.id === action.target)?.type : undefined;
  const item = pickup.target.slice("item:".length);
  return !!kind && matchesItemFamily(item, kind) &&
    !!stockTargets(ws)?.some(w => matchesItemFamily(item, w.item) && shortfall(data.self.inventory, w));
}

const MEAL_LEVEL = 15;

/** With no work source there is no proposal. A potential recipient keeps
 * delivery deadlines live, even when inventory and position are unchanged. */
export function followUpInputs(ws: Workspace) {
  const data = minecraftDataOf(ws.state);
  return !data || data.self.food <= MEAL_LEVEL || data.nearby.players.length || data.self.reserve || stockTargets(ws)?.length
    ? null : [];
}

/** Offer work from observed deficits and promises, using only the character's available skills. */
export function followUp(ws: Workspace, canStart: (name: string, target?: string) => boolean, bonds: BondStore, selfName: string,
    acquire?: Acquire, practice?: WorkContext): Proposal[] {
  const data = minecraftDataOf(ws.state);
  if (!data || ws.goal?.protected || ws.needs?.desperate) return [];
  const { self, nearby } = data;
  const cliffs = nearby.hazards.length > 0;
  if (unsafeForGathering(data) || (cliffs && (!acquire || !self.demand))) return [];
  const proposals: Proposal[] = [];
  const plan = activePlan(ws.goal);
  const idle = !plan;
  if (!cliffs && idle && self.food <= MEAL_LEVEL && canStart("eat")) {
    return [{ action: { skill: "eat" }, urgency: 1 - self.food / 20, reason: "unmet hunger after work" }];
  }
  const step = plan?.specs[plan.stepsDone];
  const aim = step?.target ? parseTarget(step.target) : null;
  const seeking = aim?.kind === "nearest" && (step?.skill === "look_for" || step?.skill === "harvest") ? aim.name :
    aim?.kind === "item" && step?.skill === "collect_drops" ? aim.name : null;
  const missing = (w: ItemWant) => shortfall(self.inventory, w) > 0;
  const free = !ws.current || ws.current.skill === "idle";
  // A plan occupies a free character only if its next step can actually run.
  // Keep the plan intact. Only independent demand can fill the gap.
  const blocked = free && plan?.setBy === "prefrontal" && self.demand?.some(missing) &&
    (!step?.skill || !canStart(step.skill, step.target));
  const available = idle || blocked;
  const relevant = (w: ItemWant) => (available || (seeking !== null && compatibleItem(w.item, seeking))) && missing(w);
  const targets = blocked ? self.demand : stockTargets(ws);
  const fallback = targets?.find(relevant) ?? (self.reserve && relevant(self.reserve) ? self.reserve : undefined);
  // Renew only the same targeted pickup. The skill bounds each approach and suppresses misses.
  const collecting = ws.current?.skill === "collect_drops";
  const canRenew = collecting && acquire && self.demand && ws.current?.target?.startsWith("item:") &&
    !nearby.spoken?.length && !self.displaced;
  // A craft can still be unwinding after its receipt. Let the updated
  // inventory select the next job as soon as the current need is met.
  const choosing = ws.current?.skill !== "harvest" && !self.locomotion.stuck && ws.trouble?.verdict !== "leave it";
  // A discretionary plan (e.g. travelling to storage) need not hide real
  // shortages. Only directly available orders compete with such a plan.
  const reserve = self.reserve && missing(self.reserve) ? self.reserve : undefined;
  const compare = choosing && !collecting && practice && acquire && targets && self.demand &&
    (!plan || plan.setBy === "prefrontal" || available) && self.food > MEAL_LEVEL &&
    !nearby.spoken?.length && !self.displaced;
  const due = fallback || nearby.players.length || (compare && (reserve || targets.some(missing)))
    ? bonds.pendingObligationsOf(selfName, ws.state.timestamp) : [];
  const deliveryRange = 16;
  const canDeliver = nearby.players.length && due.some(c => carriedFamilyCount(self.inventory, c.topic) &&
    nearby.players.some(p => p.name === c.promisee && p.dist <= deliveryRange));
  const orders = compare && !reserve && due.length > 1 ? openOrders(targets, due, missing) : [];
  // A reachable shortfall can compete with optional travel. A live promise
  // retains its turn, and the search check below still bars a rival trip.
  const competingReserve = compare && !fallback && !due.length ? reserve : undefined;
  if (competingReserve) orders.push({ want: competingReserve, deadline: Infinity });
  const request = fallback ?? orders[0]?.want;
  // Revalidate the executor's job directly. A passing vote for the same
  // work can otherwise erase its priority even while progress continues.
  if (ws.current && !canDeliver && practice?.sustaining?.(ws)) {
    const { skill, target } = ws.current;
    proposals.push({ action: { skill, target }, urgency: 0.8, reason: "finishing verified material work" });
  } else if (request && choosing && (!collecting || canRenew)) {
    const item = seeking && matchesItemFamily(seeking, request.item) ? seeking : request.item;
    // Resolve the live trade-off once, then check that this track can actually do the work.
    if (self.demand && acquire) {
      // A blocked product must not hide a usable prerequisite.
      if (fallback && !orders.some(o => o.want === fallback)) orders.push({ want: fallback, deadline: Infinity });
      let best: Proposal | undefined;
      let value = -Infinity;
      for (const { want: job, deadline } of orders) {
        const promised = Number.isFinite(deadline);
        if (!promised && best && value >= 0) break;
        const wanted = promised ? job.item : item;
        const product = "item:" + wanted;
        const craft = (promised || (available && !collecting && due.some(c => c.topic === wanted))) &&
          canStart("craft_item", product);
        const action = craft ? { skill: "craft_item", target: product } : acquire(wanted, shortfall(self.inventory, job));
        if (!action || (!craft && !canStart(action.skill, action.target))) continue;
        const search = action.skill === "look_for";
        const continuing = ws.current?.skill === action.skill && ws.current.target === action.target;
        if (collecting && !continuing) continue;
        if (search && (self.displaced || nearby.spoken?.length || (!free && !continuing) || !relevant(job))) continue;
        const recover = action.skill === "collect_drops";
        // Starting a trip has low priority. Once underway the same live
        // request gets the ordinary active-work weight and the normal stay bonus.
        const urgency = search ? (continuing && self.locomotion.moving ? 0.7 : 0.4) : idle ? 0.5 : 0.7;
        if (practice && orders.length > 1) {
          const score = workValue(action.skill, deadline - ws.state.timestamp, ws, practice);
          if (score <= value) continue;
          value = score;
        }
        // Give immediate work priority over optional travel. Ordinary reserve
        // proposals keep their usual weight when the character is free.
        const immediate = (promised || job === competingReserve) && !search && !canDeliver;
        best = { action, urgency: immediate ? 0.8 : recover ? 0.75 : urgency,
          reason: (craft ? "craft " : recover ? "recover " : search ? "seek " : "harvest ") + wanted + " for outstanding demand" };
      }
      if (best) proposals.push(best);
    } else if (self.demand && canStart("collect_drops", "item:" + item)) {
      proposals.push({ action: { skill: "collect_drops", target: "item:" + item }, urgency: 0.75, reason: "needed material already dropped" });
    } else if ((available || step?.skill === "look_for") && canStart("harvest", "nearest:" + item)) {
      proposals.push({ action: { skill: "harvest", target: "nearest:" + item }, urgency: idle ? 0.5 : 0.7, reason: "outstanding " + request.item + " demand" });
    }
  }
  if (cliffs || !nearby.players.length || self.food <= 10) return proposals;
  due.sort((a,b) => a.dueAt - b.dueAt);
  for (const debt of due) {
    if (debt.topic !== "share" && debt.topic !== "food" && !carriedFamilyCount(self.inventory, debt.topic)) continue;
    const peer = nearby.players.find(p => p.name === debt.promisee && p.dist <= deliveryRange);
    if (!peer || !canStart("share_food", peer.id)) continue;
    const remaining = (debt.dueAt - ws.state.timestamp) / Math.max(1, debt.dueAt - debt.createdAt);
    // Preserve the existing competition with missing supplies. Once
    // stocked, use the chance to deliver before a nearby recipient leaves.
    const wait = Math.min(1, remaining) * (request ? 1 : peer.dist / deliveryRange);
    proposals.push({ action: { skill: "share_food", target: peer.id }, urgency: 0.8 - 0.4 * wait,
      reason: "pending delivery to " + debt.promisee });
    break;
  }
  // A trusted invitation with a concrete referent can fill otherwise idle
  // time. Do not invent a quota, chase an inferred target or preempt other work.
  const joint = ws.social?.jointGoal;
  const target = joint?.target;
  if (!proposals.length && !step && joint && target && !self.displaced && !self.locomotion.stuck &&
      ws.trouble?.verdict !== "leave it" && nearby.players.some(p => p.name === joint.partner) &&
      nearby.spoken?.some(u => u.speaker === joint.partner && u.pointingAt === target)) {
    const hearth = joint.topic === "hearth" && nearby.blocks.some(b => b.id === target && isHearth(b.type) && isPerceived(b));
    const skill = hearth ? "gather_at_hearth" : jointResource(joint, nearby) ? "harvest" : null;
    if (skill && (!ws.current || ws.current.skill === "idle" ||
        (ws.current.skill === skill && ws.current.target === target)) && canStart(skill, target)) {
      proposals.push({ action: { skill, target }, urgency: 0.6, reason: "joint goal with " + joint.partner });
    }
  }
  return proposals;
}
