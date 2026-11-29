import type { AreaPorts, Attended, Feeling, Goal, Trouble, GoalOffer, HoldBack, Needs, PlaceNow, RunningSkill, Signal, SkillEvent, State, Workspace } from "@familiar/contracts";

const MAX_EVENTS = 20;

/** Owns the brain's shared memory. Regions only ever see `viewFor(name)`. */
export interface WorkspaceStore {
  /** Sets this tick's state and running skill. */
  update(state: State, current: RunningSkill | null): void;
  /** Records a skill lifecycle event, keeping the last 20. */
  addEvent(event: SkillEvent): void;
  /** The workspace as one region sees it; its writes are stamped with the region's name. */
  viewFor(region: string): Workspace;
  goal(): Goal | null;
  /** The standing goal first, then those set aside under it. */
  goals(): Goal[];
  /** What has happened to the goals set aside since last asked (set aside, resumed, dropped), oldest first. */
  takeGoalEvents(): GoalEvent[];
  signals(): Record<string, Signal>;
  attended(): Attended | null;
  needs(): Needs | null;
  place(): PlaceNow | null;
  feeling(): Feeling | null;
  trouble(): Trouble | null;
  cortex(): Record<string, AreaPorts>;
}

/** One change to the goals set aside. */
export interface GoalEvent {
  what: "set aside" | "resumed" | "dropped";
  goal: string;
  /** How many of its steps were finished, of how many. */
  stepsDone: number;
  steps: number;
  why: string;
}

const EMPTY_STATE: State = { schemaVersion: 0, tick: -1, timestamp: 0, data: {} };
/** What a goal's priority is when nothing says. */
export const USUAL_PRIORITY = 0.5;

export interface WorkspaceOptions {
  /**
   * The goal channel: asked each time a goal is offered while another stands. A reason (in words)
   * keeps the standing goal; null lets the offered one replace it. Default: every offer replaces.
   */
  goalGate?(offered: Goal, standing: Goal, ws: Workspace): string | null;
  /**
   * The goal stack: where a goal that won the channel goes (see `Placing` in the basal ganglia's
   * goal channel), when the standing goal is over so the one under it comes back, how many goals
   * there may be, and how long one set aside is kept. Default: no goal is ever set aside.
   */
  goalStack?: {
    depth: number;
    asideMostMs: number;
    place(offered: Goal & { under?: boolean }, standing: Goal, under: readonly Goal[]): "replace" | "aside" | "revise" | "resume";
    finished(goal: Goal, ws: Workspace): boolean;
  };
}

/** A goal in full from what a region offered: the fields left out take their defaults. */
export function goalFrom(offer: GoalOffer, region: string, now: number): Goal {
  const { text, reason, wants = [], watchFor = [], ifThen = [], detail = [], expect = [], stepsDone = 0, stepDoneAt = null, priority = USUAL_PRIORITY, doneWhen = null } = offer;
  const specs = offer.steps.map((step) => (typeof step === "string" ? { text: step } : { ...step }));
  const holdBack = (offer.holdBack ?? []).map((held): HoldBack => (typeof held === "string" ? { name: held, strength: 1 } : { step: stepsDone, since: now, ...held, strength: clamp01(held.strength) }));
  const copies = { steps: specs.map((s) => s.text), specs, wants: wants.map((w) => ({ ...w })), watchFor: [...watchFor], ifThen: ifThen.map((r) => ({ ...r })), holdBack, detail: [...detail], expect: expect.map((e) => ({ ...e })) };
  return { text, reason, ...copies, priority: clamp01(priority), protected: offer.protected ?? false, doneWhen, stepsDone, stepDoneAt, setBy: region, setAt: now };
}

export function createWorkspace(options: WorkspaceOptions = {}): WorkspaceStore {
  let state = EMPTY_STATE;
  let current: RunningSkill | null = null;
  let goal: Goal | null = null;
  /** The goals set aside under the standing one, the latest first. */
  let aside: Goal[] = [];
  let goalEvents: GoalEvent[] = [];
  /** The workspace as the tidying sees it (made once the store is). */
  let tidier!: Workspace;
  const noted = (what: GoalEvent["what"], g: Goal, why: string) => void goalEvents.push({ what, goal: g.text, stepsDone: g.stepsDone, steps: g.steps.length, why });
  /** The goal set aside last comes back as it was. */
  const resume = (why: string) => {
    const [back, ...rest] = aside;
    aside = rest;
    if (!back) return (goal = null);
    const { asideAt: _asideAt, ...asItWas } = back;
    noted("resumed", back, why);
    return (goal = asItWas);
  };
  /** Each tick: a goal set aside too long is dropped, and a standing goal that is over gives way to the one under it. */
  const tidy = () => {
    const stack = options.goalStack;
    if (!stack || !aside.length) return;
    const now = state.timestamp;
    for (const old of aside.filter((g) => now - (g.asideAt ?? now) > stack.asideMostMs)) noted("dropped", old, `set aside for over ${Math.round(stack.asideMostMs / 60_000)} minutes`);
    aside = aside.filter((g) => now - (g.asideAt ?? now) <= stack.asideMostMs);
    if (goal && aside.length && stack.finished(goal, tidier)) resume("the goal above is finished");
  };
  const signals: Record<string, Signal> = {};
  const events: SkillEvent[] = [];
  let attended: Attended | null = null;
  let needs: Needs | null = null;
  let place: PlaceNow | null = null;
  let feeling: Feeling | null = null;
  let trouble: Trouble | null = null;
  const views = new Map<string, State>();
  const cortex: Record<string, AreaPorts> = {};

  const store: WorkspaceStore = {
    update(nextState, nextCurrent) {
      state = nextState;
      current = nextCurrent;
      tidy();
    },
    addEvent(event) {
      events.push(event);
      if (events.length > MAX_EVENTS) events.splice(0, events.length - MAX_EVENTS);
    },
    viewFor(region) {
      const ws: Workspace = {
        get state() {
          return state;
        },
        get current() {
          return current;
        },
        get goal() {
          return goal;
        },
        get goals() {
          return goal ? [goal, ...aside] : [];
        },
        get signals() {
          return { ...signals };
        },
        get attended() {
          return attended;
        },
        get needs() {
          return needs;
        },
        get place() {
          return place;
        },
        get feeling() {
          return feeling;
        },
        get trouble() {
          return trouble;
        },
        get cortex() {
          return { ...cortex };
        },
        get recentEvents() {
          return [...events];
        },
        setGoal(offer) {
          const offered = goalFrom(offer, region, Date.now());
          const kept = goal && options.goalGate ? options.goalGate(offered, goal, ws) : null;
          if (kept !== null) return kept;
          const placing = goal && options.goalStack ? options.goalStack.place({ ...offered, ...(offer.under ? { under: true } : {}) }, goal, aside) : "replace";
          if (placing === "resume") return void resume("the plan went back to it");
          if (placing === "aside") {
            noted("set aside", goal!, `"${offered.text}" (${region}) comes first`);
            aside = [{ ...goal!, asideAt: state.timestamp }, ...aside];
          } else if (placing === "replace" && aside.length) {
            for (const dropped of aside) noted("dropped", dropped, "a different main goal was set");
            aside = [];
          }
          goal = offered;
        },
        finishStep() {
          if (goal && goal.stepsDone < goal.steps.length) goal = { ...goal, stepsDone: goal.stepsDone + 1, stepDoneAt: Date.now() };
        },
        clearGoal() {
          resume("the goal above was given up");
        },
        setSignal(name, value) {
          signals[name] = { value: clamp01(value), source: region, at: Date.now() };
        },
        setAttended(next) {
          attended = next && { ...next };
        },
        view: (reader) => views.get(reader) ?? state,
        setView(reader, view) {
          if (view) views.set(reader, view);
          else views.delete(reader);
        },
        setNeeds(next) {
          needs = next && { ...next, readings: next.readings.map((r) => ({ ...r })) };
        },
        setCortex(area, { up = null, feedback = null, ask = [] }) {
          cortex[area] = { up, feedback, ask: [...ask], at: Date.now() };
        },
        setTrouble(next) {
          trouble = next && { ...next, events: next.events.map((e) => ({ ...e, kinds: [...e.kinds], about: [...e.about] })) };
        },
        setFeeling(next) {
          feeling = next && { ...next, feelings: next.feelings.map((f) => ({ ...f })), uneasy: { level: next.uneasy.level, about: [...next.uneasy.about] } };
        },
        setPlace(next) {
          place = next && { ...next };
        },
      };
      return ws;
    },
    goal: () => goal,
    goals: () => (goal ? [goal, ...aside] : []),
    takeGoalEvents: () => goalEvents.splice(0),
    signals: () => ({ ...signals }),
    attended: () => attended,
    needs: () => needs,
    place: () => place,
    feeling: () => feeling,
    trouble: () => trouble,
    cortex: () => ({ ...cortex }),
  };
  tidier = store.viewFor("workspace");
  return store;
}

export function clamp01(n: number): number {
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0;
}
