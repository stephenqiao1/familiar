import { isDoing, type Action, type Candidate, type ItemWant, type Skill, type SkillEvent, type Work, type Workspace } from "@familiar/contracts";
import { carriedFamilyCount, matchesItemFamily } from "@familiar/minecraft";
import { minecraftDataOf, requirement, stockTargets, unsafeForGathering } from "@familiar/minecraft-brain";
import { sameInventory, type MaterialLeg } from "./commitment.js";

// Time spent searching is a cost even when locomotion is progressing. Only
// discoveries with a concrete next step can bypass a pause, and inventory
// progress starts a fresh budget. These are conservative heuristics, not fitted odds.
const SEARCH_MS = 30_000;
const PAUSE_MS = 15_000;
const PROGRESS_MS = 1_500;
type Budget = { item: string; count: number; last: number; spent: number; failures: number; until: number };
type Attempt = {
  work: Work; goal: Workspace["goal"]; step: number | undefined; observation: number;
  skill: string; target?: string; best: number; advanced: number; confirmed?: number; checked: number; budget?: Budget;
};

function requestedAmount(targets: readonly ItemWant[], inventory: Record<string, number>, item: string) {
  const need = requirement(targets, inventory, item);
  return need?.missing && matchesItemFamily(item, need.item) && targets.some(w => w.item === need.item) ? need : undefined;
}

export function ongoingWork<Ctx>(skills: Skill<Ctx>[], ctx: Ctx, material: () => MaterialLeg | undefined,
  latestChange?: (subject: string, now: number) => object | undefined) {
  let active: Attempt | undefined;
  let dimension: string | undefined;
  const history = new Map<string, Budget>();
  const cache = new Map<string, Work | null>();
  let cooling = false;
  const changed = new Map<string, { at: number; event?: object; observed?: number }>();

  function resolve(action: Action, live = false) {
    if (!("skill" in action)) return null;
    const key = action.skill + "/" + (action.target ?? "");
    if (!live && cache.has(key)) return cache.get(key)!;
    const skill = skills.find(s => s.name === action.skill);
    if (!skill?.work) return null;
    const work = skill.work(ctx, action.target);
    if (!live) cache.set(key, work);
    return work;
  }

  function itemOf(ws: Workspace, item?: string) {
    const self = minecraftDataOf(ws.state)?.self;
    return item && self ? requirement(stockTargets(ws) ?? [], self.inventory, item)?.item ?? item : undefined;
  }

  function charge(now: number) {
    if (!active?.budget || active.work.effect !== "search") return;
    const b = active.budget;
    // A skill event can arrive after the observation carrying it was sampled.
    if (now <= active.checked) return;
    b.spent += now - active.checked;
    active.checked = now;
    if (!b.until && b.spent >= SEARCH_MS) b.until = now + PAUSE_MS;
  }

  function event(ws: Workspace, e: SkillEvent) {
    if (e.alongside) return;
    charge(e.timestamp);
    // A proposal rejected before launch leaves the previous action running.
    if (active && e.type !== "started" && (active.skill !== e.skill || e.reason === "cannot run")) return;
    if (active?.budget && e.type === "failed") {
      const b = active.budget;
      if (++b.failures >= 3 && !b.until) b.until = e.timestamp + PAUSE_MS;
    }
    active = undefined;
    changed.clear();
    if (e.type !== "started") return;
    const work = resolve(e, true);
    const self = minecraftDataOf(ws.state)?.self;
    if (!work || !self) return;
    active = { work, goal: ws.goal, step: ws.goal?.stepsDone, observation: ws.state.timestamp,
      skill: e.skill, target: e.target, best: work.distance(),
      advanced: -Infinity, checked: e.timestamp };
    const item = itemOf(ws, work.item);
    if (!item) return;
    const budget = history.get(item) ?? { item, last: e.timestamp, count: carriedFamilyCount(self.inventory, item), spent: 0, failures: 0, until: 0 };
    budget.last = e.timestamp;
    history.set(item, budget);
    active.budget = budget;
  }

  function observe(ws: Workspace) {
    cache.clear();
    const self = minecraftDataOf(ws.state)?.self;
    if (!self) return;
    const now = ws.state.timestamp;
    if (dimension !== self.dimension) {
      history.clear();
      changed.clear();
      active = undefined;
      dimension = self.dimension;
    }
    charge(now);
    for (const [subject, change] of changed) {
      if (now - change.at > PROGRESS_MS) changed.delete(subject);
      else if (change.event && latestChange?.(subject, now) === change.event) change.observed = now;
    }
    cooling = false;
    for (const [item, b] of history) {
      const count = carriedFamilyCount(self.inventory, item);
      // A partial pickup renews the allowance without detaching the active
      // operation from its objective. A completed order needs no protection.
      if (count !== b.count && active?.budget === b &&
          (requirement(stockTargets(ws) ?? [], self.inventory, item)?.missing ?? 0) > 0) {
        Object.assign(b, { count, last: now, spent: 0, failures: 0, until: 0 });
      } else if (count !== b.count || (b.until && now >= b.until) ||
          (!b.until && b !== active?.budget && now - b.last > 60_000)) {
        history.delete(item);
        if (active?.budget === b) delete active.budget;
      } else if (b.until) cooling = true;
    }
    if (!active) return;
    const d = active.work.distance();
    if (d < active.best - 0.2) {
      active.best = d;
      active.advanced = now;
    }
  }

  function progress(now: number, subject?: string) {
    if (!active) return;
    active.confirmed = active.advanced = now;
    if (subject) changed.set(subject, { at: now, event: latestChange?.(subject, now) });
  }

  // A second update at the same coordinates is a different event, even within one millisecond.
  function expected(subject: string, now: number, allowExpiredObservation = false) {
    const seen = changed.get(subject);
    if (!seen || now - seen.at > PROGRESS_MS) return false;
    if (!latestChange) return true;
    // An event can age out of the sensory buffer during inference. Only an
    // exact match at observation time survives that gap for continuation.
    const current = latestChange(subject, now);
    return current ? current === seen.event : allowExpiredObservation && seen.observed === now;
  }

  /** Bind a live leg to its launch and a real, still missing requirement.
   * The implicit gathering limit in requirement() is never authority to skip. */
  function requested(ws: Workspace, targets?: readonly ItemWant[], inventory?: Record<string, number>) {
    const a = active, item = a?.work.item, self = minecraftDataOf(ws.state)?.self;
    if (!a || !item || !self || ws.current?.skill !== a.skill || ws.current.target !== a.target ||
        ws.goal !== a.goal || ws.goal?.stepsDone !== a.step || stop(ws)) return false;
    const leg = material();
    if (a.work.effect === "search") {
      if (leg || !a.work.valid()) return false;
    } else {
      if (!leg?.subject || leg.item !== item) return false;
      // After a confirmed break the executor may be cutting another block in the stack.
      if (leg.subject !== a.work.subject && !(leg.phase === "dig" && a.confirmed !== undefined)) return false;
    }
    const need = requestedAmount(stockTargets(ws) ?? [], self.inventory, item);
    if (!need) return false;
    // Before the local vote only use the observation. The final check reads the executor.
    if (!targets && !inventory) return true;
    if (!inventory || !targets || !sameInventory(inventory, self.inventory)) return false;
    const live = requestedAmount(targets, inventory, item);
    return live?.item === need.item && live.count === need.count && live.missing === need.missing;
  }

  function quiet(ws: Workspace, invitation?: string, finishing = false, startedFrom?: number) {
    const data = minecraftDataOf(ws.state);
    if (!data || ws.needs?.desperate || ws.trouble?.verdict === "leave it" ||
        data.self.displaced || data.self.locomotion.stuck || unsafeForGathering(data) ||
        data.nearby.spoken?.some(u => !invitation || u.speaker !== ws.social?.jointGoal?.partner || u.pointingAt !== invitation || u.at > (ws.current?.startedAt ?? 0)) ||
        (ws.signals.interrupt?.value ?? 0) > 0) return;
    // A confirmed placement or break is expected. Keep every unrelated surprise,
    // including an arriving player. Inference still sees the full event stream.
    for (const s of data.nearby.sudden) {
      if (s.what === "changed" && expected(s.id, ws.state.timestamp, true)) continue;
      // A change already visible when choosing the job isn't a new event.
      // Compare the most recent change, including repeats at the same block.
      if (s.what === "changed" && startedFrom !== undefined) {
        const latest = latestChange?.(s.id, ws.state.timestamp);
        if (latest && "at" in latest && typeof latest.at === "number" && latest.at < startedFrom) continue;
      }
      // A distant player's ordinary motion can coincide with our pickup.
      // Keep arrivals and players projected to enter interaction range.
      if (finishing && s.what === "started_moving" && s.dist > 8 &&
          data.nearby.players.some(p => p.id === s.id && p.closing !== undefined &&
            s.dist - p.closing * PROGRESS_MS / 1000 > 8)) continue;
      return;
    }
    return data;
  }

  function paused(ws: Workspace, work: Work | null) {
    if (work?.effect !== "search") return false;
    const item = itemOf(ws, work.item);
    return !!item && (history.get(item)?.until ?? 0) > ws.state.timestamp;
  }

  function stop(ws: Workspace) {
    if (!active) return false;
    return paused(ws, active.work) || (!!active.work.cancelIfInvalid && !active.work.valid());
  }

  // A running job may no longer be startable (e.g. the block just broke).
  // Keep its vote only during real progress or the bounded setup/pickup gap.
  function sustaining(ws: Workspace) {
    const a = active, current = ws.current;
    if (!a || !current || current.skill !== a.skill || current.target !== a.target ||
        !a.work.item || (a.work.effect !== "harvest" && a.work.effect !== "collect" && a.work.effect !== "produce") ||
        ws.goal?.protected) return false;
    // A planner refresh is advisory. The live shortage below must still
    // justify the work. An external change of task takes effect immediately.
    if ((ws.goal !== a.goal || ws.goal?.stepsDone !== a.step) && ws.goal?.setBy !== "prefrontal") return false;
    const data = quiet(ws, undefined, false, a.observation);
    if (!data || !requestedAmount(stockTargets(ws) ?? [], data.self.inventory, a.work.item)) return false;
    const now = ws.state.timestamp;
    if (a.confirmed !== undefined && now - a.confirmed < PROGRESS_MS) return true;
    const leg = material();
    return a.work.valid() && (now - Math.max(current.startedAt, a.advanced) < PROGRESS_MS ||
      (leg?.phase === "dig" && leg.subject === a.work.subject && leg.item === a.work.item && leg.live()));
  }

  // A gathering limit can make optional stock runnable. It cannot justify
  // replacing an available source that fills an actual order in that family.
  function preferredTo(ws: Workspace, optional: Work, direct: Work) {
    if (!optional.item || !direct.item || optional.item === direct.item ||
        optional.effect !== direct.effect || ws.goal?.protected) return false;
    const targets = stockTargets(ws), self = minecraftDataOf(ws.state)?.self;
    if (!self || !targets?.length) return false;
    const limit = requirement(targets, self.inventory, optional.item);
    return !!limit?.missing && !targets.some(w => w.item === limit.item) &&
      matchesItemFamily(direct.item, limit.item) && !!requestedAmount(targets, self.inventory, direct.item);
  }

  function covered(ws: Workspace, action: Action, live = false) {
    const a = active;
    if (!a || ws.current?.skill !== a.skill || isDoing(ws.current, action)) return false;
    const planChanged = ws.goal !== a.goal || ws.goal?.stepsDone !== a.step;
    if (planChanged && (!("skill" in action) || action.skill !== a.skill || ws.goal?.protected)) return false;
    const redundant = "skill" in action && (action.skill === "idle" ||
      (action.skill === "look_at" && action.target === a.work.subject));
    // Once a block breaks the partner's gaze may resolve to the drop.
    // Match the original gesture, and still yield to every later utterance.
    const joint = redundant && a.work.effect === "harvest" && ws.social?.jointGoal &&
      minecraftDataOf(ws.state)?.nearby.spoken?.some(u => u.speaker === ws.social?.jointGoal?.partner && u.pointingAt === a.work.subject);
    const data = quiet(ws, joint ? a.work.subject : undefined);
    if (!data) return false;
    const leg = material();
    // The body may have advanced while the model was deciding.
    if (leg?.phase !== "dig" && ws.state.timestamp - a.advanced > PROGRESS_MS &&
        !(leg && a.work.distance() < a.best - 0.2)) return false;
    const next = resolve(action, live);
    const settling = a.confirmed !== undefined && ws.state.timestamp - a.confirmed < PROGRESS_MS;
    // A rest vote has no competing outcome. Keep a live operation for a
    // verified shortage through the short gap between breaking and pickup.
    if (!next) return redundant && ((!!joint && settling) ||
      (!!a.budget && !!requestedAmount(stockTargets(ws) ?? [], data.self.inventory, a.budget.item) &&
        !!(leg?.live() || settling || a.work.valid())));
    const subject = leg?.subject ?? a.work.subject;
    // A dig can start during inference and reach its predicted duration
    // before the block update arrives. That transition is progress for this
    // observation only. As for a refreshed plan, require the same valid work.
    const progressing = leg ? leg.live() : (a.budget && settling) || a.work.valid();
    if (!progressing && !(live && leg && leg.startedAt > ws.state.timestamp)) return false;
    if (planChanged || !progressing) {
      return "skill" in action && action.skill === a.skill &&
        !!leg?.subject && !!leg.item && leg.item === a.work.item && next.item === leg.item &&
        next.subject === subject && next.effect === a.work.effect && next.valid() &&
        !!requestedAmount(stockTargets(ws) ?? [], data.self.inventory, leg.item);
    }
    if (next.subject === subject && (next.effect === a.work.effect || next.effect === "approach")) return true;
    // A distant replacement for the same outstanding need must beat a productive
    // approach. Don't redirect an active dig to another interchangeable source.
    if (!a.budget || a.work.effect === "search") return false;
    if (next.effect === "approach") {
      const block = data.nearby.blocks.find(b => b.id === next.subject);
      return !!block && itemOf(ws, block.type) === a.budget.item;
    }
    if (preferredTo(ws, next, a.work)) return true;
    if (itemOf(ws, next.item) !== a.budget.item || next.effect !== a.work.effect) return false;
    return leg?.phase === "dig" || next.distance() + 2 >= a.work.distance();
  }

  function optionalSearch(ws: Workspace, work: Work | null) {
    if (work?.effect !== "search" || ws.goal?.protected) return false;
    const data = minecraftDataOf(ws.state);
    return !!data && !(work.item && requestedAmount(stockTargets(ws) ?? [], data.self.inventory, work.item));
  }

  // Recheck the executor after inference. A bounded handoff covers the
  // time between doing the work and seeing its result in the next state.
  function finishing(ws: Workspace, action: Action) {
    const a = active, current = ws.current;
    if (!a || !current || current.skill !== a.skill || current.target !== a.target ||
        !("skill" in action) || ws.goal?.protected) return false;
    const now = ws.state.timestamp;
    if (a.work.commitment) {
      return now - Math.max(current.startedAt, a.advanced) < PROGRESS_MS &&
        (action.skill === "idle" || optionalSearch(ws, resolve(action, true))) &&
        !!quiet(ws) && a.work.valid();
    }
    if (a.work.effect !== "harvest" || !a.work.item) return false;
    const leg = material();
    const settling = a.confirmed !== undefined && now - a.confirmed < PROGRESS_MS;
    const digging = leg?.phase === "dig" && leg.subject === a.work.subject &&
      leg.item === a.work.item && (leg.live() || (now - leg.startedAt < PROGRESS_MS && a.work.valid()));
    if (!settling && !digging) return false;
    const data = quiet(ws, undefined, true);
    if (!data || !requestedAmount(stockTargets(ws) ?? [], data.self.inventory, a.work.item)) return false;
    if (action.skill === "idle") return true;
    const next = resolve(action, true);
    return next?.item === a.work.item && (next.effect === a.work.effect || (settling && next.effect === "collect"));
  }

  function gate(ws: Workspace, action: Action, live = false) {
    // A pickup can complete the request during inference. Recheck the chosen
    // operation before it can abort the current skill, even after a goal change.
    if (live) {
      const candidate = resolve(action);
      const self = minecraftDataOf(ws.state)?.self;
      if (candidate?.item && self && requestedAmount(stockTargets(ws) ?? [], self.inventory, candidate.item) &&
          !candidate.valid()) return true;
    }
    if (live && finishing(ws, action)) return true;
    const a = active;
    // A strict target cannot be substituted at launch. Re-resolving the
    // same operation under a new spelling during setup would cancel it
    // before the first progress sample (e.g. while equipping the tool).
    if (live && a && ws.current?.skill === a.skill && "skill" in action && action.skill === a.skill &&
        action.target !== a.target && ws.state.timestamp - ws.current.startedAt < PROGRESS_MS &&
        skills.find(s => s.name === a.skill)?.strictTarget && a.work.item && !ws.goal?.protected &&
        !ws.needs?.desperate && ws.trouble?.verdict !== "leave it") {
      const data = minecraftDataOf(ws.state), next = resolve(action, true);
      if (data && !unsafeForGathering(data) && !data.nearby.spoken?.length &&
          next?.subject === a.work.subject && next.effect === a.work.effect && next.item === a.work.item &&
          next.valid() && a.work.valid() && requestedAmount(stockTargets(ws) ?? [], data.self.inventory, a.work.item)) return true;
    }
    if (cooling && paused(ws, resolve(action, live))) return true;
    return covered(ws, action, live);
  }

  /** Discount work only when a feasible alternative is on offer. */
  function alternativeValue(ws: Workspace, c: Candidate, vote: readonly Candidate[], rivals: (other: Candidate) => boolean) {
    const work = resolve(c.action);
    if (work?.item && c.urgency < 1 && work.effect !== "search") {
      for (const other of vote) {
        if (other === c || !rivals(other)) continue;
        const direct = resolve(other.action);
        if (direct && preferredTo(ws, work, direct) && direct.valid()) return 0;
      }
    }
    if (work?.effect === "approach" && quiet(ws)) {
      // Walking can win even after arrival when the block is above the feet.
      // Compare only proposals left after the runnable and safety gates.
      for (const other of vote) {
        if (other === c || other.urgency < c.urgency || !rivals(other)) continue;
        const direct = resolve(other.action);
        if (direct?.ready && direct.subject === work.subject && direct.valid()) return 0;
      }
    }
    if (work?.effect !== "search") return 1;
    // A runnable delivery has a concrete outcome now. A discretionary
    // search can resume when that opportunity has passed.
    if (c.urgency < 1 && optionalSearch(ws, work) &&
        vote.some(other => {
          if (other === c || other.region !== "obligation" || !rivals(other)) return false;
          const direct = resolve(other.action);
          return direct?.commitment && direct.valid();
        })) return 0;
    const item = itemOf(ws, work.item);
    if (!item) return 1;
    const b = history.get(item);
    const chance = 1 / (1 + (b?.failures ?? 0));
    const cost = (b?.spent ?? 0) / SEARCH_MS;
    const value = Math.max(0, chance * c.urgency - cost);
    let best = 0;
    for (const other of vote) {
      if (other === c || !rivals(other)) continue;
      const alt = resolve(other.action);
      if (alt?.effect === "search") continue;
      if (alt?.item && itemOf(ws, alt.item) === item && alt.valid()) return 0;
      if (other.region === "obligation" || other.layer === 0) best = Math.max(best, other.urgency);
    }
    return best > value ? value / best : 1;
  }

  // Compare the next operation for a near tie. This never authorizes a
  // model skip or replaces either candidate's targeting instructions.
  function sameOperation(a: Candidate, b: Candidate) {
    if (!("skill" in a.action) || !("skill" in b.action) || a.action.skill !== b.action.skill) return false;
    const left = resolve(a.action, true), right = resolve(b.action, true);
    return !!left?.item && !!right && left.item === right.item && left.effect === right.effect &&
      left.subject === right.subject && left.valid() && right.valid();
  }

  // Only exact physical equivalents can stand in for the planned motor vote.
  // A replacement serving the same need is never enough to suppress inference.
  function equivalent(action: Action) {
    const leg = material();
    if (!active || !leg?.subject || !("skill" in action) || action.skill !== active.skill) return false;
    const next = resolve(action, true);
    return next?.subject === leg.subject && next.effect === active.work.effect && next.valid();
  }

  return { observe, event, progress, expected, requested, sustaining, gate, stop, alternativeValue, equivalent, sameOperation };
}

export type OngoingWork = ReturnType<typeof ongoingWork>;
