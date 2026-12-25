import type {
  Action,
  Arbiter,
  Candidate,
  Proposal,
  Region,
  RegionLog,
  RunningSkill,
  State,
  TickLog,
  Workspace,
} from "@familiar/contracts";
import { clamp01, createWorkspace, type WorkspaceStore } from "./workspace.js";

export interface BrainLoopOptions {
  /** The brain: every region that may propose actions or write to the workspace. */
  regions: Region[];
  /** Optionally delay one per-tick reader until local proposals can establish it is redundant. */
  deferDecision?(ws: Workspace): { region: string; shadow?: string; marker?: string; skip(logs: readonly RegionLog[]): boolean } | null;
  /** Picks one proposal per tick. */
  arbiter: Arbiter;
  getState: () => State;
  /** The skill running right now. Default: always null. */
  current?: () => RunningSkill | null;
  /** May return a promise; the tick waits for it before logging. */
  /** `by`: the proposal that won (null when nothing was proposed and the running skill just keeps going). */
  onAction: (action: Action, by: Candidate | null) => void | Promise<void>;
  /**
   * Different body parts at the same time. `isSide` marks a candidate that should run alongside
   * the main action instead of competing with it (e.g. a look while the hands are busy); the most
   * urgent one is passed to `onAction` after the main action. An arbiter with `choose` decides
   * that itself, and `isSide` is not asked. Default: nothing runs alongside.
   */
  alongside?: { isSide?(candidate: Candidate, ws: Workspace): boolean; onAction(action: Action): void | Promise<void> };
  logger: { log(entry: TickLog): void };
  /** Shared memory. Default: a new one (reachable as `loop.workspace`). */
  workspace?: WorkspaceStore;
  /** Time between regular ticks, in ms; a function is asked before each one. Default: 500. */
  intervalMs?: number | (() => number);
  /** Where tick errors go. Default: console.error. */
  onError?: (error: unknown, tick: number) => void;
  /**
   * If given, the state is checked every `watchMs` between ticks, and a tick runs at once when
   * this returns true for (state at the last tick, current state).
   */
  isSignificantChange?: (prev: State, next: State) => boolean;
  /** How often to check for a significant change. Default: 100 ms. */
  watchMs?: number;
  /** Minimum time between two ticks. Default: 150 ms. */
  minGapMs?: number;
}

export interface BrainLoop {
  workspace: WorkspaceStore;
  start(): void;
  /** Stops scheduling ticks, aborts background regions, and resolves once everything has settled. */
  stop(): Promise<void>;
}

interface Background {
  running: Promise<void> | null;
  lastStart: number;
  /** Proposals from the latest finished run; they stay in play until the next run finishes. */
  proposals: Proposal[];
}

/**
 * Runs one tick every `intervalMs`, or sooner on a significant change. A tick:
 *   1. reads the state into the workspace,
 *   2. starts any background region that is due (never waiting for it),
 *   3. checks foreground inputs in order, overlapping asynchronous work,
 *   4. lets the arbiter pick among their proposals and the background regions' latest ones,
 *   5. acts on the winner (or keeps going if there is none) and logs everything.
 * If the arbiter can tell the winner early (e.g. a full-urgency reflex), the action starts at
 * once, without waiting for slower regions. Ticks never overlap and are at least `minGapMs` apart.
 */
export function createBrainLoop(options: BrainLoopOptions): BrainLoop {
  const {
    regions,
    arbiter,
    getState,
    current = () => null,
    onAction,
    logger,
    workspace = createWorkspace(),
    intervalMs = 500,
    onError = (error, tick) => console.error(`[brain] tick ${tick} failed:`, error),
    isSignificantChange,
    watchMs = 100,
    minGapMs = 150,
  } = options;

  const names = new Set<string>();
  for (const r of regions) {
    if (names.has(r.name)) throw new Error(`Two regions are named "${r.name}"`);
    names.add(r.name);
  }

  const perTick = regions.filter((r) => r.everyMs <= 0);
  // Workspace views are live getters. Keep a private view and at most one
  // successful input snapshot per region in this loop, never across bots.
  const views = new Map(regions.map(r => [r, workspace.viewFor(r.name)]));
  const previous = new Map<Region, readonly unknown[]>();
  const background = new Map<Region, Background>(
    regions.filter((r) => r.everyMs > 0).map((r) => [r, { running: null, lastStart: -Infinity, proposals: [] }]),
  );
  const finishedBackground: RegionLog[] = [];
  const controllers = new Set<AbortController>();

  let regular: ReturnType<typeof setTimeout> | undefined;
  let watch: ReturnType<typeof setInterval> | undefined;
  let running: Promise<void> | undefined;
  let stopped = false;
  let lastStart = -Infinity;
  let lastState: State | undefined;
  let tick = 0;

  function readState(): { state: State; encodeMs: number } {
    const started = performance.now();
    const state = getState();
    return { state, encodeMs: performance.now() - started };
  }

  /** Runs one region, never throwing: failures and timeouts become `error` in the log. */
  async function runRegion(region: Region): Promise<RegionLog> {
    const started = performance.now();
    const controller = new AbortController();
    controllers.add(controller);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const base = { region: region.name, layer: region.layer };
    try {
      const view = views.get(region)!;
      let inputs: readonly unknown[] | null = null;
      let inputError: string | undefined;
      const run = Promise.resolve().then(() => {
        // Never decide at tick start. A preceding region can wake this one
        // by writing a signal, finishing a goal or clearing a pause.
        if (region.inputs && region.everyMs <= 0) {
          const before = previous.get(region);
          try {
            inputs = region.inputs(view);
            if (inputs && before && inputs.length === before.length && inputs.every((v, i) => Object.is(v, before[i]))) {
              return { proposals: [], trace: { skipped: "unchanged inputs" } };
            }
          } catch (error) {
            // A broken selector must not silence the actual reader.
            inputError = errorMessage(error);
            inputs = null;
          }
          previous.delete(region);
        }
        return region.run(view, controller.signal);
      });
      const timeout =
        region.timeoutMs === undefined
          ? []
          : [
              new Promise<never>((_, reject) => {
                timer = setTimeout(() => {
                  controller.abort(new Error("timeout"));
                  reject(new Error(`timed out after ${region.timeoutMs} ms`));
                }, region.timeoutMs);
              }),
            ];
      const output = await Promise.race([run, ...timeout]);
      const proposals = output.proposals.map((p) => ({ ...p, urgency: clamp01(p.urgency) }));
      if (inputs && !proposals.length && !previous.has(region)) previous.set(region, [...inputs]);
      return { ...base, ms: performance.now() - started, proposals, ...(output.trace ? { trace: output.trace } : {}),
        ...(inputError !== undefined ? { error: "inputs: " + inputError } : {}) };
    } catch (error) {
      return { ...base, ms: performance.now() - started, proposals: [], error: errorMessage(error) };
    } finally {
      clearTimeout(timer);
      controllers.delete(controller);
    }
  }

  function startDueBackground(): void {
    const now = performance.now();
    for (const [region, bg] of background) {
      const due = now - bg.lastStart >= region.everyMs || region.dueNow?.(views.get(region)!);
      if (bg.running || !due) continue;
      bg.lastStart = now;
      bg.running = runRegion(region).then((log) => {
        bg.proposals = log.proposals;
        bg.running = null;
        if (!stopped) finishedBackground.push({ ...log, background: true });
      });
    }
  }

  async function runTick(n: number, { state, encodeMs }: { state: State; encodeMs: number }): Promise<void> {
    const timestamp = Date.now();
    const started = performance.now();
    lastState = state;
    workspace.update(state, current());
    startDueBackground();

    const candidates: Candidate[] = [];
    for (const [region, bg] of background) candidates.push(...bg.proposals.map((p) => candidate(region, p)));
    const logs = finishedBackground.splice(0);
    const pending = new Set(perTick);

    let early: Candidate | null = null;
    let acting: Promise<void> | undefined;
    let decideMs = 0;
    const view: Workspace = workspace.viewFor("arbiter");
    /** Candidates that run alongside the main action never compete for it. */
    const isSide = (c: Candidate) => options.alongside?.isSide?.(c, view) ?? false;
    const competing = () => (options.alongside?.isSide && !arbiter.choose ? candidates.filter((c) => !isSide(c)) : candidates);
    const settleEarly = () => {
      if (early || !arbiter.settledEarly) return;
      early = arbiter.settledEarly(competing(), [...pending].map((r) => r.layer), view);
      if (!early) return;
      decideMs = performance.now() - started;
      const [action, by] = [early.action, early];
      acting = (async () => onAction(action, by))();
    };

    settleEarly();
    const deferred = options.deferDecision?.(view);
    const run = async (region: Region) => {
      const log = await runRegion(region);
      pending.delete(region);
      logs.push(log);
      candidates.push(...log.proposals.map((p) => candidate(region, p)));
      settleEarly();
      return log;
    };
    // Both modes must evaluate the same evidence before the reader can update
    // signals or a short operation can end during a model request.
    const later = deferred && perTick.find(r => r.name === deferred.region);
    await Promise.all((later ? perTick.filter(r => r !== later) : perTick).map(run));
    if (later && deferred) {
      const eligible = !early && !logs.some(l => l.error) && deferred.skip(logs);
      if (eligible && !deferred.shadow) {
        previous.delete(later);
        pending.delete(later);
        logs.push({ region: later.name, layer: later.layer, ms: 0, proposals: [], trace: { skipped: "committed action", ...(deferred.marker && { [deferred.marker]: true }) } });
      } else {
        const reader = await run(later);
        if (eligible && deferred.shadow && reader.trace) reader.trace[deferred.shadow] = true;
      }
    }

    // An arbiter with channels gives every winner at once; otherwise one winner, and the most urgent of those marked to run alongside.
    const chosen = arbiter.choose?.(candidates, view, early);
    const winner = chosen ? chosen.winner : (early ?? arbiter.pick(competing(), view));
    const selection = arbiter.trace?.();
    const beside = !options.alongside ? null : chosen ? (chosen.alongside[0] ?? null) : mostUrgent(candidates.filter(isSide));
    const action: Action = winner?.action ?? { keepGoing: true };
    if (acting) {
      await acting;
    } else {
      decideMs = performance.now() - started;
      await onAction(action, winner);
    }
    if (beside) await options.alongside!.onAction(beside.action);

    logs.sort((a, b) => a.layer - b.layer);
    logger.log({
      tick: n,
      timestamp,
      state,
      encodeMs,
      decideMs,
      regions: logs,
      winner,
      action,
      ...(beside ? { alongside: beside } : {}),
      ...(selection ? { selection } : {}),
      goal: workspace.goal(),
      // The goals set aside under it, and what happened to them this tick (left out with none).
      ...((under) => (under.length ? { setAside: under } : {}))(workspace.goals().slice(1)),
      ...((events) => (events.length ? { goalEvents: events } : {}))(workspace.takeGoalEvents()),
      signals: workspace.signals(),
      attended: workspace.attended(),
    });
    // A wait that must end on time: the next tick comes no later than it asks.
    const again = arbiter.againInMs?.() ?? null;
    if (again !== null && !stopped) {
      clearTimeout(regular);
      regular = setTimeout(() => startTick(), Math.max(again, minGapMs - (Date.now() - lastStart)));
    }
  }

  function startTick(read?: { state: State; encodeMs: number }): void {
    scheduleRegular();
    if (running || Date.now() - lastStart < minGapMs) return;
    lastStart = Date.now();
    const n = tick++;
    running = Promise.resolve()
      .then(() => runTick(n, read ?? readState()))
      .catch((error: unknown) => onError(error, n))
      .finally(() => {
        running = undefined;
      });
  }

  function scheduleRegular(): void {
    clearTimeout(regular);
    if (!stopped) regular = setTimeout(() => startTick(), typeof intervalMs === "function" ? intervalMs() : intervalMs);
  }

  function checkForChange(): void {
    if (running || !lastState || !isSignificantChange || Date.now() - lastStart < minGapMs) return;
    try {
      const read = readState();
      if (isSignificantChange(lastState, read.state)) startTick(read);
    } catch (error) {
      onError(error, tick);
    }
  }

  return {
    workspace,
    start() {
      if (regular) return;
      previous.clear();
      stopped = false;
      scheduleRegular();
      if (isSignificantChange) watch = setInterval(checkForChange, watchMs);
    },
    async stop() {
      stopped = true;
      clearTimeout(regular);
      clearInterval(watch);
      regular = undefined;
      watch = undefined;
      await running;
      for (const c of controllers) c.abort(new Error("stopped"));
      await Promise.all([...background.values()].map((bg) => bg.running));
    },
  };
}

/** The most urgent candidate (the first listed on a tie), or null. */
function mostUrgent(candidates: Candidate[]): Candidate | null {
  return candidates.reduce<Candidate | null>((best, c) => (!best || c.urgency > best.urgency ? c : best), null);
}

function candidate(region: Region, proposal: Proposal): Candidate {
  return { ...proposal, region: region.name, layer: region.layer };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
