import type { Action, Goal, RegionLog, RunningSkill, State, Workspace } from "@familiar/contracts";
import type { ChainStep } from "@familiar/core";
import { minecraftDataOf } from "@familiar/minecraft-brain";

const reconsider = ["reflex", "interrupt", "startle", "loaded_response", "cue", "stuck", "replan", "threat", "desperate", "hurt"];

/** Live evidence supplied by the executor, independent of who started the work.
 * Report one bounded diagnostic label locally, never the target or observation. */
export interface CommitmentChecks {
  requested?(live: boolean): boolean;
  requireDemand?: boolean;
  expected?(subject: string): boolean;
  pending?(): boolean;
  report?(reason: string): void;
}

function refuse(checks: CommitmentChecks, reason: string) {
  checks.report?.(reason);
  return null;
}

export function sameInventory(a: Record<string, number>, b: Record<string, number>) {
  return Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([item, count]) => b[item] === count);
}

function disturbance(ws: Workspace, checks: CommitmentChecks) {
  const data = minecraftDataOf(ws.state);
  if (!data) return "no-observation";
  const { self, nearby } = data;
  if (self.displaced || self.locomotion.stuck || self.asleep) return "movement";
  if (self.air < 20 || self.onFire || self.inLava || self.falling ||
      nearby.hazards.length || nearby.mobs.some(m => m.hostile)) return "danger";
  if (nearby.spoken?.length) return "speech";
  // A sound can be the only evidence of a new arrival or an unseen threat.
  if (nearby.heard?.length) return "sound";
  if (nearby.sudden.some(s => s.what !== "changed" || !checks.expected?.(s.id))) return "surprise";
  if (ws.trouble?.verdict === "leave it" || reconsider.some(k => (ws.signals[k]?.value ?? 0) > 0)) return "interrupt";
}

export function undisturbed(ws: Workspace): boolean {
  return !disturbance(ws, {});
}

export interface ActiveStep {
  step: ChainStep;
  goal: Goal | null;
  since: number;
}

/** A chain takes its aim from its saved steps. Compare the resolved work a restart would actually do. */
export function sameWork(active: ActiveStep, goal: Goal | null, first: ChainStep, resolved: string | undefined): boolean {
  return !!goal && active.goal === goal && goal.stepsDone < goal.specs.length &&
    active.step.primitive === first.primitive && !!resolved && resolved.startsWith("pos:") && active.step.target === resolved;
}

/** The caller proves progress on a specific leg. A matching plan with motor
 * support or verified outstanding demand can justify continuing it. */
export function committedDecision(ws: Workspace, before: State, current: () => RunningSkill | null,
  liveLeg?: () => boolean, equivalent?: (action: Action) => boolean, checks: CommitmentChecks = {}) {
  const run = ws.current, goal = ws.goal;
  const step = goal?.specs[goal.stepsDone];
  const positioned = run?.target?.startsWith("pos:") && (run.skill === "harvest" || run.skill === "go_to");
  if (!run || (!positioned && !liveLeg)) return refuse(checks, "unsupported");
  const a = minecraftDataOf(before), b = minecraftDataOf(ws.state);
  if (!a || !b || run.startedAt > before.timestamp || a.current?.skill !== run.skill ||
      (a.current.target ?? undefined) !== run.target || b.current?.skill !== run.skill ||
      (b.current.target ?? undefined) !== run.target) return refuse(checks, "new-action");
  const same = (action: Action) => "skill" in action && action.skill === run.skill &&
    (action.target === run.target || !!equivalent?.(action));
  const changed = () => {
    if (ws.goal !== goal || goal?.specs[goal.stepsDone] !== step ||
        (goal && (goal.setAt > run.startedAt || (goal.stepDoneAt ?? 0) > run.startedAt))) return "goal-changed";
    if (step?.skill && !same({ skill: step.skill, target: step.target })) return "other-step";
    if (ws.needs?.desperate) return "urgent-need";
    if (checks.pending?.()) return "obligation";
    return disturbance(ws, checks);
  };
  const reason = changed();
  if (reason) return refuse(checks, reason);
  if (b.nearby.players?.length) return refuse(checks, "player");
  if (b.self.health < a.self.health || b.self.food !== a.self.food || b.self.deaths !== a.self.deaths ||
      a.self.dimension !== b.self.dimension || b.self.health <= 6 || b.self.food <= 6) return refuse(checks, "body");
  if (!sameInventory(a.self.inventory, b.self.inventory)) return refuse(checks, "inventory");
  if ((!step?.skill || checks.requireDemand) && !(liveLeg && checks.requested?.(false))) return refuse(checks, "no-intent");

  return {
    region: "instinct",
    skip(logs: readonly RegionLog[]) {
      const reject = (why: string) => { refuse(checks, why); return false; };
      const live = current();
      if (live?.startedAt !== run.startedAt || live.skill !== run.skill || live.target !== run.target) return reject("action-ended");
      const reason = changed();
      if (reason) return reject(reason);
      if (liveLeg && !liveLeg()) return reject("leg-ended");
      let supported = false;
      for (const r of logs) {
        if (r.error) return reject("region-error");
        for (const p of r.proposals) {
          const motor = !r.background && r.region === "motor";
          if (motor && same(p.action)) supported = true;
          else if ((motor || r.layer === 0 || r.region === "obligation" || p.urgency >= 1) &&
              !("skill" in p.action && p.action.skill === run.skill && p.action.target === run.target))
            return reject("competing-action");
        }
      }
      if (step?.skill && supported && !checks.requireDemand) checks.report?.("planned");
      else if (liveLeg && checks.requested?.(true)) checks.report?.("demand");
      else return reject(step?.skill && !supported ? "no-motor" : "no-intent");
      return true;
    },
  };
}

export interface MaterialLeg {
  subject?: string;
  item?: string;
  phase: "approach" | "dig" | "pickup";
  target: string;
  startedAt: number;
  live(): boolean;
}

export interface SearchLeg {
  target: string;
  startedAt: number;
  found(): boolean;
}

/** Shared eligibility for experimental modes. A dig supplies its own bounded
 * progress signal. Travel needs a new closest distance on the same leg. */
function legVeto(ws: Workspace, before: State, leg: MaterialLeg | SearchLeg, advanced: boolean, lastRequest: number, mode: string) {
  if (mode === "off") return "off";
  // Never credit a walk with movement that preceded its destination. A cut
  // inside an existing harvest has independent progress evidence from the
  // executor, even when the whole cut fits between two decisions.
  if (leg.startedAt > before.timestamp && !("phase" in leg && leg.phase === "dig" &&
      leg.startedAt < ws.state.timestamp && leg.subject && leg.item)) return "new-leg";
  if (!advanced) return "no-progress";
  if (ws.state.timestamp - lastRequest >= 2000) return "heartbeat";
  const a = minecraftDataOf(before), b = minecraftDataOf(ws.state);
  if (!a || !b) return "no-observation";
  if (b.self.inWater || b.self.pushed || b.self.heldItem !== a.self.heldItem || b.self.air !== a.self.air) return "body";
  if (JSON.stringify(a.self.demand) !== JSON.stringify(b.self.demand)) return "demand-changed";
}

export function materialDecision(ws: Workspace, before: State, current: () => RunningSkill | null,
  leg: MaterialLeg, currentLeg: () => MaterialLeg | undefined, advanced: boolean, lastRequest: number, mode: string,
  equivalent?: (action: Action) => boolean, checks: CommitmentChecks = {}, positionAdvanced = false) {
  function additional() {
    const reason = legVeto(ws, before, leg, leg.phase === "dig" || advanced, lastRequest, mode);
    if (reason) return refuse(checks, reason);
    if (ws.current?.skill !== "harvest" && ws.current?.skill !== "collect_drops") return refuse(checks, "unsupported");
    const decision = committedDecision(ws, before, current, () => currentLeg() === leg && leg.live(), equivalent,
      leg.startedAt > before.timestamp ? { ...checks, requireDemand: true } : checks);
    if (!decision) return null;
    return mode === "skip" ? { ...decision, marker: "materialSkip" } : { ...decision, shadow: "materialCandidate" };
  }

  // Preserve the planned position rule. Anything extra, including an
  // approach without a motor vote, follows the experimental mode.
  const step = ws.goal?.specs[ws.goal.stepsDone];
  if (leg.phase !== "approach" || !positionAdvanced || !ws.current?.target?.startsWith("pos:") ||
      step?.skill !== ws.current.skill || step.target !== ws.current.target) return additional();

  let reason: string | undefined;
  const planned = committedDecision(ws, before, current, () => currentLeg() === leg && leg.live(), undefined,
    { pending: checks.pending, report: why => { reason = why; checks.report?.(why); } });
  if (!planned) return additional();
  return {
    ...planned,
    skip(logs: readonly RegionLog[]) {
      if (planned.skip(logs)) return true;
      if (reason !== "no-motor" || mode === "off") return false;
      // The planned path already waited for local votes. Report the additional
      // match here so shadow mode still calls the model.
      if (!additional()?.skip(logs)) return false;
      if (mode === "skip") return true;
      checks.report?.("demand-shadow");
      return false;
    },
    get marker() { return reason === "no-motor" ? "materialSkip" : undefined; },
  };
}

/** Only named searches with a live waypoint qualify. */
export function searchDecision(ws: Workspace, before: State, current: () => RunningSkill | null,
  leg: SearchLeg, currentLeg: () => SearchLeg | undefined, lastRequest: number, mode: string, checks: CommitmentChecks = {}) {
  const reason = legVeto(ws, before, leg, true, lastRequest, mode);
  if (reason) return refuse(checks, reason);
  if (ws.current?.skill !== "look_for" || !ws.current.target?.startsWith("nearest:")) return refuse(checks, "unsupported");
  const decision = committedDecision(ws, before, current, () => currentLeg() === leg && !leg.found(), undefined, checks);
  return decision && mode !== "skip" ? { ...decision, shadow: "searchCandidate" } : decision;
}
