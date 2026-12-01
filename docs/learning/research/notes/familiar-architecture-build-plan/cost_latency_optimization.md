# Cost & Latency Optimization in Familiar's Embodied Brain Loop

Scaling autonomous embodied agents from a single survival bot to a persistent campfire band—capable of dusk hearth gathering, food sharing, grounded root-word speech, and division of labor—is governed by two hard budgets: **reaction latency** (a falling block or creeper fuse cannot wait on a network round trip) and **per-minute model spend** (calling hosted APIs blindly every half-second multiplies token bills and trips organization rate limits). Familiar keeps both latency and model calls low through structural architecture—subcortical short-circuits, reticular arousal gating, striatal habit offloading, cingulate cognitive-control budgeting, and thalamic view compression—implemented directly across `@familiar/*` packages.

---

## 1. Inference Economics & Multi-Timescale Division of Labor

In a continuous control loop, token volume is the product of *state bytes per call* and *calls per minute*:
- **Tokenization & billing physics**: Punctuation-heavy JSON tokenizes at roughly `2.5–3.0 bytes/token`, compared to `3.5–4.0 bytes/token` for compact English prose ([STHQ](https://sthq.pages.dev/guides/ai/llm-tokens-bytes-and-bandwidth)). TypeSafe's Jev bills `$0.042` per million input tokens with output tokens free and no server-side prefix cache, subject to per-organization request/sec and token/sec caps (`~1,200 req/min` in early access; [TypeSafe Models](https://docs.typesafe.ai/models.md)). Generative LLMs cost `25–100x` more per call (`$1/$5` per M tokens even at small-tier pricing) and take seconds per structured response.
- **Three-tier cognitive split**: Mirroring biological brains and multi-timescale agent architectures ([Project Sid, arXiv:2411.00114](https://ar5iv.labs.arxiv.org/html/2411.00114)), Familiar never runs an LLM on the tick loop and never polls Jev unconditionally:
  - **Layer 0 (subcortical TypeScript, `<1 ms`, `$0` cost)**: Handles all protective reflexes, bodily upkeep urges, locomotion/pathfinding, forward-model timing, neuromodulatory valuation, social bonding, and habitual actions.
  - **Layer 1 (`@familiar/engine-jev` via `@familiar/region-instinct`)**: Evaluates one batched 4-question System One request over a compressed `1,500`-character JSON view only when awake, un-habituated, and rate-permitted.
  - **Layer 2 (`@familiar/engine-claude` via `@familiar/region-prefrontal`)**: Calls `ClaudePlanner` (`claude-sonnet-5-5`, structured Zod output via `betaZodOutputFormat`) asynchronously in the background (`everyMs = 15_000` base cadence, `effort: "medium"` for `plan()`, `effort: "low"` for quiet-rest `review()` at `REVIEW_EVERY_MS = 600_000` and one-time motor-chunk `nameRoutine()`).

---

## 2. Eliminating Network & Model Latency from Physical Reactions

Hosted Jev runs on the US West Coast (`70–500 ms` model time; `~130 ms` warm backbone RTT from London vs `~5–30 ms` in US West, plus `1–3` extra RTTs on cold TLS handshakes; [hatsnet LON-LAX](https://hatsnet.io/docs/network/latency/pairs/lon-lax-rtt.md); [OneUptime Connection Reuse](https://oneuptime.com/blog/post/2026-01-25-connection-reuse-patterns/view)). Familiar decouples physical survival and motor continuity from API round-trip time at four points:

1. **Sub-millisecond early settlement (`settledEarly`)**: `createBrainLoop` (`@familiar/core/src/brain-loop.ts`) launches per-tick regions concurrently and checks `arbiter.settledEarly` as each completes. Any Layer 0 hard reflex at `urgency >= 1` (`in_lava_or_fire`, `drowning`, `last_stand`, `cornered_fight`, `pain_withdrawal`, `buried`, `about_to_touch`, `falling_right`) dispatches immediately in `<1 ms` without waiting for `instinct` or `prefrontal`.
2. **Event-driven `100 ms` watch & alarm acceleration (`loop-mode.ts`, `is-significant-change.ts`)**: Regular ticks run every `TICK_MS = 500` ms and accelerate linearly with noradrenaline `alarm` down to `FASTEST_TICK_MS = 150` ms (`minGapMs = 150`). Between ticks, `checkForChange` polls `isSignificantChange` every `watchMs = 100` ms, firing an immediate tick on a new hostile within `16` blocks, health loss / fresh hurt / fire / lava / `air <= 6`, a new sound or `sudden` visual transient, a finished/failed skill, `100%` inventory fullness, or an active `freeze`/`flee`/`fight` defence shift.
3. **Pre-loaded subcortical `ifThen` triggers & code-checked steps**: `ClaudePlanner` loads up to `3` `ifThen` rules (including optional `onStartle` release) into `@familiar/region-brainstem` so anticipated threats fire on Layer 0 the instant they appear. Similarly, `medulla` (`air`, `hunger`, `hurt` dulled by `1 - analgesia`, `sick`, plus `urge` rules `need_air`, `eat_to_heal`, `cure`, `eat_when_starving`) and `@familiar/region-motor` (`Conditions` `doneWhen` step advancement) act directly in code without round-tripping to a model.
4. **Warm client pooling, zero retries & non-blocking continuation (`@familiar/engine-jev`)**: `JevEngine` instantiates one persistent `TypeSafeClient` per bot (`timeoutMs = 1500`, `retry: { maxRetries: 0 }`) and forwards `AbortSignal` so timed-out requests never pile up behind retries. While `prefrontal` plans in `background` (`timeoutMs = 60_000`) or if `instinct` drops a late tick, `SkillExecutor` seamlessly continues the active skill via `{ keepGoing: true }`.

---

## 3. Four-Stage Call-Frequency Reduction in the Live Codebase

### 1. Single-Request Parallel Question Batching (`@familiar/region-instinct`)
Because Jev evaluates multiple questions against one `state` in parallel with negligible added latency ([TypeSafe Parallel Questions Cookbook](https://docs.typesafe.ai/cookbooks/parallel_questions.md)), `playerQuestions` (`packages/minecraft-brain/src/player-questions.ts`) packs all four per-tick judgments—`next_action` (`Choice`), `target` (`Choice`), `in_danger` (`Noul`), and `return_to_base` (`Noul`)—into one `JevEngine.decide()` call, cutting state input tokens and HTTP requests `4x` relative to per-question calls.

### 2. Reticular `upper_rate` & `upper_paused` Arousal Gating (`@familiar/region-brainstem`)
`createReticularRegion` (`reticular-region.ts`, `arousal.ts`) computes continuous arousal from two opposing drives: `sleepy` rises over dusk/nightfall (`0.68 * nightness`, zeroed under approaching threat `>= 0.8` and damped by `1 - arousal.stress * stress`), while `wakeDrive` tracks the maximum of `alarm`, `threat`, `startle`, acute `hurt` drops (`Math.min(1, dropped * 3)`), and `urge` (`+0.15` for `novel` orienting and `demanding` skills). From arousal it publishes `upper_rate` (`rateOf`) and `upper_paused` (`rate <= 0`):
- **Asleep (`arousal <= 0.15` or in bed undisturbed)**: `upper_rate = 0` and `upper_paused = 1`, halting *both* `instinct` and `prefrontal` calls completely (`0 calls/min`) until an acute `hurt`, `startle`, hard reflex, or supra-threshold `wakeDrive` (`strength > depth * 0.6 * (wakeThreshold / 0.5)`) wakes the bot.
- **Drowsy (`0.15 < arousal <= 0.35`)**: `upper_rate` ramps through `DROWSY_RATE = 0.3`; `createRateGate` (`gate.ts`) stretches `USUAL_MS.instinct` (`500 ms`) and `USUAL_MS.planner` (`15_000 ms`) to `intervalMs / upper_rate`, cutting drowsy model calls by `~70%` while `@familiar/basal-ganglia`'s `standingChoice` keeps the active skill running.
- **Urgent bypass**: Any urgent event (`wake > 0.5`, `interrupt`, thalamic `burst`, cingulate `try harder`, `replan`, fresh `motor` `Stuck` with `URGENT_GAP_MS = 5000` guard, strong sensory surprise, or `frontopolar` note with `FRONTOPOLAR_WAKE_GAP_MS = 10_000` guard) bypasses the rate gate immediately.

### 3. Striatal Habit Offloading (`SUPERVISE_MS = 5000`, `@familiar/basal-ganglia`)
`createStriatum` (`striatum.ts`, `habits.ts`, `habit-learning.ts`) records decider wins per situation in `data/<bot>/habits.json`, growing habit strength (`HABIT.grow = 0.15`) whenever a skill finishes `"done"` or runs cleanly for `STILL_GOING_MS = 5000` ms (`halfLifeMs = 2 h`, halved on skill failure or bad surprise). Once `strength > HABIT.strong` (`0.8`) with no `conflict` and nothing `notable` (`packages/minecraft-brain/src/habits.ts`: no pressing safety need, `threat < 0.5`, `orienting < 0.5`, cerebellar `mismatch < LARGE_MISMATCH`, cingulate `trouble < 0.3`, frontopolar `deliberate < DELIBERATE_YIELDS_AT`, predictions holding, and unchanged top drive across `playerNeeds`, `bodyNeeds` `illness`, and `socialNeeds` `affiliation`):
- The striatum proposes the habitual skill directly at Layer 0 and sets `HABIT_SIGNAL`.
- `instinct` is paused on every tick except once per `SUPERVISE_MS = 5000` ms (`1` Jev call every `5 s` instead of `2/s`—a `10x` call reduction during steady foraging, travel, or hearth routines, tracked in `striatum.counts().saved`). If Jev disagrees on a supervisory check, habit strength drops (`HABIT.disagree = 0.7`).
- Complementing striatal habits, `@familiar/region-motor` promotes any primitive sequence that satisfies a step's `doneWhen` 3 times (`chains.json`) into a single data-only skill in `learned-skills.json`, executing multi-step routines without per-primitive model calls.

### 4. Cingulate `callBudget` & Expected Value of Control (`@familiar/region-cingulate`)
`createCallCounter` (`packages/minecraft-brain/src/cingulate.ts`) wraps both `engine` and `planner` in a rolling `60,000 ms` window, charging `1` unit per `instinct.decide()` and `PLAN_COSTS = 15` units per `prefrontal.plan()` or `review()` against `DEFAULT_CINGULATE.callBudget = 200` calls/min (`bots.json`). Each tick, `control.ts` computes:

$$\text{cost} = \text{clamp}\!\left(0.6 \cdot \text{clamp}\!\left(\frac{\text{calls}}{\text{callBudget}}\right)^{3} + 0.2 \cdot \max(0, 1 - 2 \cdot \text{arousal}) + 0.2 \cdot \text{clamp}(2(\text{stress} - 0.5))\right)$$

$$\text{control} = \text{clamp}(\text{trouble} \times \text{stake} \times \text{chance} - \text{cost})$$

Because spend enters cubically, cognitive control stays cheap when recent calls are sparse, progressively suppresses extra planner wakes (`control > 0.7`, `WAKE_GAP_MS = 5000`) and rate-gate hurrying (`control >= 0.5`) as the bot approaches its per-minute cap, and unconditionally returns `verdict = "carry on"` once `calls >= callBudget` (`budgetSpent`). Likewise, `prefrontal`'s learned plan check (`sendBack`) skips a retry call if `<50%` of `timeoutMs` remains or if the planner already repeated the same poor step once.

---

## 4. Thalamic View Compression (`1,500` / `4,000` Character Budgets)

Because Jev and Claude bill linearly with input tokens, Familiar never sends the raw world state (`NEARBY_CAP = 32` items per category in `encodeState`) to cortical models. Instead, `@familiar/region-thalamus` (`thalamus-region.ts`, `settings.ts`, `budget.ts`, `fill.ts`) and `@familiar/minecraft-brain/src/thalamus-channels.ts` build compact, priority-ranked views per reader:

- **Hard JSON character budgets**: `DEFAULT_THALAMUS.limits` caps `ws.view("instinct")` at `1,500` characters (`~400–550` JSON tokens) and `ws.view("prefrontal")` at `4,000` characters (`DEFAULT_LIMIT = 4000`, rendered by `describeSituation` into compact English lines rather than raw JSON).
- **Arousal sizing, focus shaping & cingulate zoom**: `limitFor` shrinks view limits down to `1/3` when drowsy (`arousal <= 0.3`), `mostItems` caps non-must items to `3` when over-aroused (`arousal > 0.9`), cingulate `control` enlarges `instinct`'s view up to `+30%` (`VIEW_GROWS = 0.3`) during difficult moments, and acetylcholine `fullShare(focus)` shifts room between `full` item records (high focus) and `brief` `{ id, type, dist, bearing }` records (low focus), collapsing lower-priority items into integer counts (`told.heldBack`).
- **Cached measurement, one-shot bursts & self-expiring `detail` asks**: `createSizes` re-serializes item byte lengths only every `MEASURE_EVERY = 8` states (keeping thalamic CPU time within `THALAMUS_LIMIT_MS = 2` ms). Unattended channels stay turned down except for one-shot `brief` wake-ups via `createBursts` (`QUIET_MS = 60_000`) and up to `5` planner `goal.detail` asks tracked by `createAsks` (auto-dropped after `60_000 ms` without a match).
- **Compact somatic & social dressing (`insula.ts`, `tpj.ts`)**: `withFeeling` summarizes internal state via `insula`'s 6 feelings (`hungry`, `hurting`, `sick`, `short of breath`, `afraid`, `tense`) and, at `insula.tell >= 1`, deletes redundant raw `health`, `food`, `air`, and `healing` fields from the view; `withSocial` appends a concise `ws.social` summary (`peers` trust from `bonds.json`, `sharedTarget`, `jointGoal`, and grounded 1–3 root-word speech from `lexicon.json` / `speak`, alongside `gather_at_hearth` and `share_food`).

---

## 5. Zero-Cost Verification & Live Telemetry

All unit tests, offline log replays (`replay-views`, `replay-selection`, `replay-cortex`, `replay-needs`), and RCON live suites (`*-check.ts`, `pnpm region-demo`) run against `@familiar/engine-echo` (`--engine echo --planner echo`, `--choices`, `--plan`), exercising every brain region and skill at zero API spend and zero network latency. In live runs, every `.jsonl` `TickLog` records `encodeMs`, `decideMs`, `instinct` `engineMs`, `thalamus` `spent`/`limit`/`heldBack`, `reticular` `rate` (`createRateGate.counts()`), `striatum` `saved`/`used`/`asked`, and `cingulate` rolling `calls`/`cost` so call-rate and token-budget behavior remain continuously auditable.
