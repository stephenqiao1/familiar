# TypeSafe Jev ("System One") as Familiar's Fast Cortical Decision Engine

Familiar pairs two external model classes behind strict game-agnostic contracts (`@familiar/contracts`): a slow structured LLM planner (`@familiar/engine-claude`) for Layer 2 (`prefrontal`) goal formation, and TypeSafe AI's non-generative System One decision model (`@familiar/engine-jev`) for Layer 1 (`instinct`) tactical action selection. Rather than asking a generative language model to stream free-form text or tool calls on a sub-second loop, Familiar uses Jev strictly as a bounded probabilistic scorer over runnable skills and visible targets while deterministic TypeScript regions own perception, safety reflexes, pathfinding, habit offloading, and final action arbitration.

---

## 1. System One API Contract & Probabilistic Primitives

Jev exposes a single stateless endpoint (`POST https://api.typesafe.ai/v1/systemone`, authenticated via `TYPESAFE_API_KEY`) that evaluates a map of named, typed questions in parallel against a shared `state` payload (JSON object, string, or array) and returns calibrated probability distributions in a single forward pass—with no text generation, tool calling, or streaming ([TypeSafe Quickstart](https://docs.typesafe.ai/introduction/quickstart.md); [TypeSafe API Reference](https://docs.typesafe.ai/api/system-one.md)).

### Question & Answer Semantics
- **`choice` (`1..255` options)**: Takes `instructions` and a `criteria` object mapping option names to descriptions (or `null` when option descriptions are supplied in the prompt). Returns `choice` (argmax option), `probabilities` summing to ~`1`, and a derived `confidence = (p_max - 1/n) / (1 - 1/n)` that equals `1` when all mass sits on one option and `0` under a uniform split ([TypeSafe Confidence](https://docs.typesafe.ai/confidence.md)).
- **`score` (`1..10` ordered rubric levels)**: Takes `instructions` and an array of `1` to `10` level descriptions (`0..n-1`). Returns `probabilities`, a fractional probability-weighted expectation `score`, and a mean-absolute-deviation `confidence = max(0, 1 - sum(p_i * |i - m|) / MAD_unif)` around mode `m`, penalizing bimodal splits more heavily than adjacent-level spread ([TypeSafe Score](https://docs.typesafe.ai/primitives/score.md)).
- **`noul` (binary predicate)**: Takes a statement in `instructions` (and optional `"true"` / `"false"` criteria) and returns `noul` in `[0, 1]` as the probability of `"yes"`, where values near `0.5` indicate uncertainty and `|2p - 1|` measures binary certainty ([TypeSafe Noul](https://docs.typesafe.ai/primitives/noul.md)).

### Verified Model Limits & Empirical Jaggedness
- **Context & billing**: Default limits are `64k` tokens per request (`state` + all questions) and `32k` tokens per question (`state` + one question). Billing applies strictly to `usage.input_tokens` at `$0.042` per million input tokens (`$42/Btok`), with output tokens free and no server-side prompt/prefix caching ([TypeSafe Models](https://docs.typesafe.ai/models.md)).
- **Documented jaggedness**: TypeSafe's engineering documentation notes that Jev is slightly nondeterministic across identical calls (mean per-label probability standard deviation `~0.01`, occasionally flipping near-tied top choices), exhibits a mild bias toward the first listed `choice` option, treats raw multi-step arithmetic and coordinates poorly compared to pre-computed named buckets, loses accuracy as irrelevant state grows, and does not treat state payloads as hostile to prompt injection by default ([TypeSafe Jev 1.13 Jaggedness](https://docs.typesafe.ai/model-jaggedness/jev-1.13.md); [Self-Consistency Cookbook](https://docs.typesafe.ai/cookbooks/consistency_choice_cookbook.md)). It also cannot perform multi-step spatial search or long-horizon planning.

---

## 2. `@familiar/engine-jev` Adapter Architecture

`packages/engine-jev/src/` isolates the `@typesafe-ai/sdk` (`^0.7.0`) behind Familiar's `DecisionEngine` interface (`decide(state, questions, signal) -> Promise<Answer[]>`), enforcing fail-fast real-time semantics:

- **Zero retries and tight timeout (`jev-engine.ts`)**: `JevEngine` initializes a single reusable `TypeSafeClient` (preserving HTTP keep-alive connection pooling) with `model: options.model ?? "jev-latest"`, `timeout: options.timeoutMs ?? 1500` ms (overriding the SDK's `10 s` default), and `retry: { maxRetries: 0 }`. In an embodied `500 ms` tick loop, a stale retried decision is worse than skipping a tick; `decide()` forwards the region's `AbortSignal`, strips `undefined` fields via `asJson(state)`, records wall-clock latency in `lastTiming()` (`{ totalMs }`), and wraps any HTTP, timeout, or schema failure in `JevError` (`jev-error.ts`).
- **Pre-flight validation (`validate.ts`)**: Before issuing any network call, `validateQuestions` rejects empty question arrays, duplicate question IDs, `choice` questions outside `1..255` options (`MAX_CHOICE_OPTIONS = 255`) or containing duplicate option strings, and `score` questions where `!(max > min)`.
- **Typed translation (`to-jev.ts`, `score-scale.ts`, `from-jev.ts`)**:
  - `Choice` maps options to `Object.fromEntries(q.options.map((o) => [o, null]))` while carrying one-line skill descriptions inside `q.prompt`.
  - `Score` maps continuous `[min, max]` contracts onto at most `MAX_SCORE_LEVELS = 10` evenly spaced string labels (`scoreLevels`, using `max - min + 1` integer levels when `<= 10`, else `10` steps—avoiding Jev's HTTP `422` rubric-length rejection) and rescales Jev's fractional level expectation back onto `[min, max]` via `levelToScore`.
  - `fromJevAnswers` verifies that every requested question ID returned the matching primitive type before emitting ordered `Answer[]` records.

---

## 3. Parallel Fan-Out & Question Design in `@familiar/region-instinct`

TypeSafe's central design rule is *"keep deterministic work in code, decompose judgments into narrow atomic questions, and fan out all questions in a single request"* ([TypeSafe Primitives](https://docs.typesafe.ai/primitives.md); [How to Build with System One](https://docs.typesafe.ai/concepts/how-to-build-with-system-one.md)). Because Jev evaluates every question in a request concurrently against the same encoded state, adding questions barely changes response latency while amortizing state input tokens across all judgments (TypeSafe's 13-question benchmark measured `12.2x` lower cost and `10.0x` lower total wall time than 13 single-question calls; [Parallel Questions Cookbook](https://docs.typesafe.ai/cookbooks/parallel_questions.md)).

Familiar implements this Speculative Fan-Out pattern directly in `@familiar/region-instinct` (`instinct-region.ts`, `questions/`) and `@familiar/minecraft-brain` (`instinct.ts`, `player-questions.ts`):

1. **One 4-question batch per active tick (`playerQuestions`)**: Instead of chaining separate calls for danger detection, skill choice, and target picking, `playerInstinct` packs four independent questions into one `engine.decide()` call evaluated against the thalamic view `ws.view("instinct")`:
   - `next_action` (`Choice`, `buildActionQuestion`): Offers only skills whose `canRun(ctx)` predicate currently passes (`menuSkills`: the 13 decider skills—`go_to`, `return_to_base`, `idle`, `eat`, `consume`, `flee`, `attack`, `sleep`, `deposit_items`, `take_items`, plus social hearth skills `gather_at_hearth`, `share_food`, and `speak`—alongside any learned primitive chains in `data/<bot>/learned-skills.json`, while excluding `reflexOnly` skills). The currently `running` skill is always kept on the menu marked `(in progress: choose it to keep going)` so ongoing actions such as `sleep` are never forcibly evicted by `canRun`. Its prompt prepends `PLAYER_CONTEXT`, active goal and step focus from `prefrontal` / `motor` (`withGoal`, weighted down when noradrenaline lowers `planner_weight` or omitted when `planner_offline` is set), and colliculus approach cues (`withCloserLook`).
   - `target` (`Choice`, `buildTargetQuestion`): Offers unique visible target IDs from `thingsInView(told)` ordered nearest-first, capped at `MAX_TARGETS = 254` plus `"none"`, so action and target are chosen in one round trip.
   - `in_danger` (`Noul`): `"The player is in immediate danger."`
   - `return_to_base` (`Noul`): `"The player should head back to base now."`
2. **Workspace signal sharing & multi-candidate proposals (`actionProposal`)**:
   - Every `noul` and normalized `score` answer is published onto `Workspace` (`ws.setSignal("in_danger", value)`, `ws.setSignal("return_to_base", value)`).
   - Rather than blindly executing Jev's single top `choice`, `actionProposal` converts the top `next_action` probabilities (`p >= minProbability`) into ranked `Proposal[]` with `urgency = p * maxUrgency`, pairing each skill with `target` via `actionFor` only if `acceptsTarget(skill, target)` (`skill.canRun(ctx, target)`) holds.
   - `maxUrgency` defaults to `0.8`, guaranteeing that Jev proposals never reach `1.0` and therefore never block Layer 0 life-saving hard reflexes.
   - Neuromodulators dynamically shape breadth: normal operation offers up to `maxOptions = 3` (`minProbability = 0.1`); high noradrenaline search (`search > 0.6`) widens proposals to `5` options (`minProbability = 0.05`) so dopamine's `scorebook` can surface novel alternatives; over-arousal (`frazzled`) narrows proposals to the top `2` options (`minProbability = 0.2`).

---

## 4. Absorbing Latency, Nondeterminism & Cost in the Live Loop

Independent benchmarks place hosted Jev latency around `78–240 ms` p50 in North America and `~240–430 ms` from Europe due to US West Coast hosting, with occasional HTTP `429` rate limits (`~1,200 req/min` per org in early access) and brief `529` capacity spikes. Familiar's architecture ensures neither network RTT, probability jitter, nor API blips degrade survival or blow up token spend:

- **Asynchronous execution & sub-millisecond reflex bypass**: `createBrainLoop` (`@familiar/core/src/brain-loop.ts`) never blocks physics or ongoing locomotion while waiting on an engine call. If `instinct` times out (`1,500 ms`), errors, or is paused, `SkillExecutor` continues the running skill via `{ keepGoing: true }`, while `@familiar/basal-ganglia`'s `settledEarly` dispatches `urgency >= 1` hard reflexes (`in_lava_or_fire`, `drowning`, `last_stand`, `cornered_fight`, `pain_withdrawal`, `buried`, `about_to_touch`, `falling_right`) immediately without waiting for `instinct`.
- **Hysteresis & post-posed arbitration**: Instead of trusting raw Jev `confidence` bands alone, `@familiar/basal-ganglia` combines `instinct` proposals with dopamine `learnedValue`, serotonin `stay` bonuses (`MAX_STAY_BONUS = 0.15` while making progress), `standingChoice` recall when `instinct` is gated silent, `bodyFirst` suppression when Layer 0 urges (`air`, `hunger`, `hurt` dulled by `1 - analgesia`, `sick`, `urge`) compete for body parts, and a `300 ms` near-tie waiter (`WAIT.margin = 0.05`) that eliminates per-tick flapping between near-equal Jev probabilities.
- **Four-stage call and token compression**:
  1. **Thalamic view budget (`@familiar/region-thalamus`)**: Compresses the 32-cap world state down to a `1,500`-character JSON view for `instinct` (`DEFAULT_THALAMUS.limits.instinct = 1500`), dressed with `insula`'s 6-feeling summary (`hungry`, `hurting`, `sick`, `short of breath`, `afraid`, `tense`) and `@familiar/region-tpj`'s `ws.social` peer/hearth context (`bonds.json`, `lexicon.json`).
  2. **Reticular `upper_rate` gating (`@familiar/region-brainstem`)**: Scales `instinct`'s `500 ms` call interval by `intervalMs / upper_rate` (`~0.3` rate when drowsy over dusk/nightfall where `sleepy = 0.68 * nightness`, `0` rate while asleep unless woken by acute `hurt` drops, startle, alarm, or urge).
  3. **Striatal habit offloading (`@familiar/basal-ganglia/src/striatum.ts`)**: Once a skill's habit strength in a situation exceeds `0.8` (`data/<bot>/habits.json`) with nothing notable amiss, the striatum proposes the skill directly and sets `habit`, pausing Jev calls except for one supervisory check every `SUPERVISE_MS = 5000` ms.
  4. **Cingulate `callBudget` (`@familiar/region-cingulate`)**: Counts `1` unit per Jev call and `15` per planner call against `callBudget = 200` calls/min, forcing `"carry on"` when the per-minute budget is spent.

---

## 5. Offline Verification & Stand-In Engines

To test regions, arbitration, and RCON scenarios deterministically without spending Jev tokens or inheriting network/model variance:
- **`@familiar/engine-echo` (`EchoEngine`, `EchoPlanner`)**: Implements the identical `DecisionEngine` and `Planner` contracts with zero network latency (`delayMs` configurable for timeout testing). Driven via `--engine echo` and `--choices '[{"when":"<condition>","choose":"<skill>"}]'`, `EchoEngine` evaluates neocortical `Conditions` against the live state to emit deterministic `SURE = 0.95` choices (defaulting to `"idle"` at `1.0`, midpoint scores, and `0` nouls) across all live `*-check` suites.
- **Live smoke & log replay**: `pnpm jev-smoke` (`apps/run-bot/scripts/jev-smoke.ts`) verifies live `TYPESAFE_API_KEY` connectivity and latency on a minimal synthetic state, while `pnpm replay-views` and `pnpm replay-selection` replay recorded `.jsonl` `TickLog` traces—including exact `instinct` questions, thalamic views, and Jev probability vectors—offline against modified thalamus or basal-ganglia settings.
