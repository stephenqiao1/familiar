# How the Brain Works

The [live hybrid](hybrid-routing.md) runs local control and the background planner. The diagrams below include the optional `instinct` area, which is enabled by selecting Jev or scripted Echo. Local mode omits this area and its observation view.

Familiar builds embodied agents whose decisions emerge from independent **regions** (brain parts) rather than scripted loops. Regions never call each other directly. Every region reads from and writes to one shared **workspace** (`Workspace`), and the **basal ganglia** (`Arbiter`) select which proposed actions drive the body and head each tick. Across time, the same architecture scales from individual homeostatic survival to campfire-centered parochial bonding, joint attention, grounded root-word speech, dyadic shared goals, and self-saved routines.

```
Workspace (state · views · goal & goals · signals · wants · damped · surprises · attended
           needs · place · feeling · trouble · frontopolar · language · social · cortex · events)
   ▲ read/write            ▲ read/write          ▲ read/write
Spinal cord and brainstem  Instinct (layer 1)    Prefrontal cortex (layer 2)
(layer 0, every tick)      Jev, when needed      Planner, on events or heartbeat
 Reflex: hard and soft     │ proposals           │ goals only, never proposals;
   rules                   │                     │ a goal can load responses (ifThen),
 Medulla: vital signs and  │                     │ hold back reflexes/abilities (holdBack)
   the urges of upkeep     │                     │ and detour under the main goal (under)
 Hypothalamus: the needs,  │                     │
   read once and shared    │                     │
 Brainstem: reflex gains,  │   ◄── called less often when drowsy, ──►
   startle, loaded         │       not at all while asleep
   responses               │
 Reticular: arousal, bed-
   time, waking, the gate
 Colliculus: the map of
   where things are; turns
   the head (look_at)
   │ proposals             │
   ▼                       ▼
Basal ganglia: one contest for the body and one for the head. In each,
         score = (urgency + the go terms) × the no-go terms; every rule about who wins is a named term;
         a request of the body holds back the deciders' rivals; a near tie is waited on for a moment;
         a well-worn choice becomes a habit (the striatum), and Jev is asked less;
         a full-urgency proposal (a hard reflex, a startle) always wins; ties go to the faster layer
   ▼
Skill executor → skills → primitives (every movement) and locomotion (all travel) → Minecraft
```

Alongside `instinct` and `prefrontal` sit two additional cortical areas and two layer-1 cortical regions:
- **Sensory area** (`sensory`, layer 0, while awake, no model): predicts what is in view from recent sight, hippocampal map regularities, and `goal.expect`, sharing `unexpected` when predictions fail.
- **Motor area** (`motor`, layer 1, on active steps or changes, no model): executes checkable `goal.specs` steps by proposing each step's skill at cortical urgency, advancing `stepsDone` the tick `doneWhen` holds, and recording repeated ability chains as self-saved skills.
- **Frontopolar cortex** (`frontopolar`, layer 1, every tick, no model): tracks paused branches on `ws.goals` (pruning satisfied set-aside goals and clearing stalled detours), keeps paused `watchFor` and non-startle `ifThen` cues armed, evaluates counterfactual `explore` alternatives, and arbitrates between deliberation and striatum habits (`deliberate`).
- **Language areas** (`language`, layer 1, on input or rehearsal, no model; [docs/learning/brain-regions/15-language-areas.md](learning/brain-regions/15-language-areas.md)): runs Wernicke comprehension (`MeaningFrame`s and displaced lexical reference), cross-situational `data/<bot>/lexicon.json` word grounding, Broca turn-taking `speak` proposals (`<= 24`-block earshot), and silent phonological-loop `innerSpeech` (`ws.language`, sharing `comprehension` and `inner_speech`).

The [loop](../packages/core/src/brain-loop.ts) checks foreground inputs in the order listed in [the Minecraft brain](../apps/run-bot/src/brain.ts). Each region sees earlier synchronous writes immediately. Later writes and asynchronous results become available after publication. The planner checks for a background wake before foreground work starts. See [scheduling and verification](region-scheduling.md).

| Order | Region (`name`) | Layer | Cadence | Primary role |
|---|---|---|---|---|
| 0 | `obligation` | 1 | Hunger, outstanding stock, reserves or potential recipients | Proposes eating, acquiring missing supplies and delivering promised items |
| 1 | `reflex` | 0 | Every tick | Hard life-saving reflexes (urgency `1`) and soft protective/defence reflexes |
| 2 | `cerebellum` | 0 | Every tick | Forward models of movement duration, pace, and changes; shares `mismatch` |
| 3 | `medulla` | 0 | Every tick | Shares the 4 vanilla vital signals (`air`, `hunger`, `hurt`, `sick`) and `urge`; proposes soft upkeep urges |
| 4 | `hypothalamus` | 0 | Every tick | Evaluates bodily, safety, provision, social, and curiosity needs (`ws.needs`); shares `stress`, `desperate`, `unmet` |
| 5 | `brainstem` | 0 | Every tick | Computes reflex gains, graded `startle`, `ifThen` loaded responses, defence signals (`threat`, `wary`, `analgesia`, `recovering`), `stuck`, `sore`, `unsteady` |
| 6 | `reticular` | 0 | Every tick | Computes `arousal`, dusk/night `sleepy`, `depth`, `upper_rate` / `upper_paused` gate, `quiet`, `frazzled`, and bedtime `sleep` proposals |
| 7 | `colliculus` | 0 | Every tick | 2D physical salience + top-down priority map; sets `ws.attended`, shares `looming` and `orienting`, proposes `look_at` |
| 8 | `acetylcholine` | 0 | Every tick | Computes `focus` and `watchFor` `cue` pulses; governs sensory trust vs chest memory and memory write/consolidation |
| 9 | `dopamine` | 0 | Every tick | Computes need-change and event rewards, updates `scorebook`, tracks `novelty`, sets `ws.wants`, proposes approach cues |
| 10 | `noradrenaline` | 0 | Every tick | Computes fast `alarm` (interrupts, `planner_offline`, tick speed-up, `RETREAT_GOAL`) and slow `search` (`replan`, `rethink`, switching) |
| 11 | `hippocampus` | 0 | Every tick | Records episodic memories, updates 8-block topological `map` (`ws.place`, `unfamiliar`), runs rest consolidation and trajectory replay |
| 12 | `amygdala` | 0 | Every tick | Rescorla–Wagner cue conditioning with per-area extinction (`safeHere`) and similarity generalisation; shares `fear`, `appeal`, `matters` |
| 13 | `insula` | 0 | Every tick | Integrates bodily and affective signals into 6 named feelings, `comfort`, `mood`, and `uneasy` (`ws.feeling`) |
| 14 | `oxytocin` | 0 | Peers, new events or ongoing decay | Updates partner-specific `bonds.json` trust from co-presence, hearth synchrony, food sharing, and betrayal; shares `oxytocin` and `synchrony` |
| 15 | `language` | 1 | Conversation, writing, rehearsal or vocabulary changes | Wernicke comprehension, cross-situational `lexicon.json` grounding, Broca turn-taking `speak` proposals, and silent `innerSpeech` (`ws.language`; shares `comprehension`, `inner_speech`) |
| 16 | `tpj` | 0 | Peers, speech, shared goals or hearth changes | Tracks individual peers, reads `ws.language` alongside gaze/pointing for `joint_attention` (`sharedTarget`) and dyadic `jointGoal` (`ws.social`) |
| 17 | `prefrontal-hold` | 2 | Goal changes | Publishes standing `ws.goal` as downward cortical `feedback` and `goal.detail` as thalamic `ask` between background plans |
| 18 | `thalamus` | 0 | Every tick | Builds channel-gated, character-budgeted `ws.view("instinct")`, `ws.view("prefrontal")`, and unbudgeted `ws.view("sensory")`; shares `burst` |
| 19 | `sensory` | 0 | Awake or entering a pause | Compares `ws.view("sensory")` against recent sight, cell regularities, and `goal.expect`; publishes `Surprise[]` and `unexpected` |
| 20 | `striatum` | 0 | Every tick | Proposes well-worn `habits.json` skills above `0.8` when nothing notable is happening, suppressing Jev calls via `habit` |
| 21 | `motor` | 1 | Active step, goal change, skill event or pause transition | Proposes `goal.specs` skills, advances `doneWhen`, detects `stuck` steps, and chunks repeated ability sequences |
| 22 | `cingulate` | 0 | Every tick | Deduplicates 10 trouble sources into `ws.trouble`, computes `control = trouble × stake × chance − cost`, `verdict`, `leave`, `changeable`, and `inward` |
| 23 | `frontopolar` | 1 | Every tick | Manages paused `ws.goals` overrun/pruning, prospective `watchFor`/`ifThen` cues, counterfactual `explore`, and `deliberate` habit arbitration |
| 24 | `instinct` | 1 | Check gates each tick | Queries the decision engine (`jev` or `echo`) over `ws.view("instinct")` and `feedback`, proposing top action candidates |
| 25 | `serotonin` | 0 | Every tick | Computes `patience` from weighted need outlook and `stress`, scaling persistence (`stay` bonus, give-up clock), planning horizon, and cost `restraint` |
| 26 | `prefrontal` | 2 | Wake event or 330 s heartbeat by default | Queries the background planner (`claude` or `echo`) over `ws.view("prefrontal")`, checking steps, maintaining `notes.json`, and naming learned routines |

---

## Words used in the code

All shared brain interfaces live in `packages/contracts/src/brain.ts`.

| Word | Meaning |
|---|---|
| `Region` | Independent brain module with `name`, `layer` (speed rank; lower wins ties), `everyMs` (`0` = inside every tick; `> 0` = background cadence), optional `inputs(ws)`, `timeoutMs` and background `dueNow(ws)`, and `run(ws, signal)`. |
| `Proposal` | A region's action suggestion: `{ action, urgency, reason }`, with `urgency` in `[0, 1]`. |
| `Candidate` | A `Proposal` tagged with `{ region, layer }` for basal-ganglia arbitration. |
| `Workspace` | Shared memory (`ws`): holds `state`, `current`, `goal`, `goals`, `signals`, `wants`, `damped`, `surprises`, `attended`, `needs`, `place`, `feeling`, `trouble`, `frontopolar`, `language`, `social`, `cortex`, `recentEvents` (last 20 `SkillEvent`s), and reader `view(reader)` snapshots. |
| `Area` | Cortical module (`packages/neocortex/src/area.ts`) with five standard ports (`input`, `feedback`, `up`, `action`, `ask`). `sensory`, `instinct`, `motor`, and `prefrontal` are `Area`s. |
| `LADDER` | Ordered cortical hierarchy in `apps/run-bot/src/brain.ts`, lowest first: `["sensory", "instinct", "motor", "prefrontal"]`. `up` flows upward; `feedback` flows downward. |
| `Feedback` | Top-down cortical message `{ goal, step? }` written by an upper area to guide the area below it (`step` focuses `instinct` when `motor` delegates a step without a named skill). |
| `Step` | Structured goal step (`{ text, skill?, target?, doneWhen?, giveUpWhen? }`). `goal.steps` stores plain strings; `goal.specs` stores full `Step` objects. |
| `Condition` | Deterministic workspace predicate (`carrying 3 bread`, `carrying 4 log`, `carrying 1 pickaxe`, `within 3 of chest`, `within 3 of furnace`, `need safety below 0.5`, `time is day`, `sees tree`, `sees zombie`, `not <condition>`), parsed by `createConditions` (`packages/neocortex`) using `packages/minecraft-brain/src/conditions.ts` (including item/block family shorthands across wood species, tool tiers, beds, trees, ores, and workstations). |
| `HoldBack` | Goal-scoped damping or veto entry `{ name, of?, strength, until?, step?, since? }`. `strength` is `0..1`; `until` is `"step"`, seconds, or omitted (goal lifetime); `of` narrows an ability veto to one target kind. |
| `Expectation` | Goal-scoped sensory prediction `{ what, when? }` (up to 3 on `goal.expect`), both written as `Condition` strings. `sensory` flags a violation when `when` holds and `what` is false. |
| `Surprise` | Sensory prediction error `{ what, kind, ids, size, why, at }` (`what` in `"new" \| "missing" \| "changed" \| "expectation"`). Strongest active surprise scales `unexpected`. |
| `FeltSurprise` | Signed episode outcome surprise (`{ value, source, at, seq }`) stored on `ws.surprises` (`"reward"`, `"harm"`) with a monotonic `seq` so multiple regions read each episode once. |
| `Note` | Working-memory entry (`key` <= 40 chars, text <= 200 chars; max 5) carried across plans by `prefrontal` and persisted in `data/<bot>/notes.json`. Dropped after 3 consecutive unkept plans (`UNKEPT_PLANS`). |
| `Chain`, `Link` | Ordered sequence of non-body ability runs (`2..8` links, targets generalised as kinds such as `nearest:chest`) that completed a checkable `Step`. Stored in `data/<bot>/chains.json`. |
| `LearnedSkill` | Self-saved routine (`{ name, description, steps: [{ primitive, target }], doneWhen, retired?, fails? }`) promoted after 3 identical step completions and persisted in `data/<bot>/learned-skills.json`. |
| `Goal` | Standing objective (`ws.goal`) and stack entries (`ws.goals`): `{ text, steps, specs, reason, priority, protected, doneWhen, wants, watchFor, ifThen, holdBack, detail, expect, stepsDone, stepDoneAt, setBy, setAt, asideAt? }`. |
| `Goal channel` | Basal-ganglia gate (`createGoalChannel`, `createGoalStack`) called by `ws.setGoal` to arbitrate whether a `GoalOffer` replaces, detours above (`under: true`), or yields to `ws.goal`. |
| `View` | Budgeted `State` projection (`ws.view(reader)`) built each tick by `thalamus` for `"instinct"` and `"prefrontal"` (and unbudgeted for `"sensory"`). Non-decider regions always read `ws.state`. |
| `Attended` | Current attentional spotlight (`ws.attended`): `{ id, kind, bearing, salience, since, angle?, elevation?, field?, lean?, harm? }` or `null`, set by `colliculus`. |
| `Needs` | Hypothalamic homeostasis snapshot (`ws.needs`): `{ readings, inner?, top?, clock?, stress?, desperate?, unmet? }`, or `null` when `hypothalamus` is omitted. |
| `Feeling` | Insular interoceptive snapshot (`ws.feeling`): `{ feelings, comfort, mood, uneasy, line }`, restating existing bodily/affective signals in `[0, 1]` (`mood` in `[-1, 1]`). |
| `Trouble` | Cingulate executive monitor (`ws.trouble`): `{ level, events, control, verdict, leave, changeable, inward? }`, read by 8 downstream readers according to `cingulate.readers`. |
| `Frontopolar` | Area-10 supervisory reading (`ws.frontopolar`): `{ overrun, satisfiedAside, watchFor, cue, explore, note, deliberate, reliability: { plan, habit } }`. |
| `Language` | Dual-stream Broca–Wernicke reading (`ws.language`): `{ comprehended, latest, innerSpeech, lexiconSize, maxWords, line }`, paired with signals `comprehension` and `inner_speech` (`0..1`). |
| `Social` | Temporoparietal junction reading (`ws.social`): `{ peers, trustedNear, atHearth, sharedTarget, heard, jointGoal, line }`. |
| `Oxytocin` | Parochial bonding neuromodulator (`oxytocin` and `synchrony` signals, `0..1`) backed by per-individual `BondStore` (`data/<bot>/bonds.json`: `{ trust, familiarity, reciprocity, lastSeen }`). |
| `PlaceNow` | Hippocampal map location (`ws.place`): `{ cell, area, familiarity }`, where `cell` is an 8×8×8 block cube and `area` groups connected cells sharing setting (`"open"` / `"covered"`) without doors or climbs. |
| `Cue`, `Association` | Typed stimulus key (`kind:zombie`, `block:cactus`, `food:bread`, `area:a3`, `time:night`, `sound:explosion`, `sign:danger\|creeper`) and its amygdala record (`{ harm, good, sure, safe, born, met }`) in `data/<bot>/associations.json`. |
| `fear`, `appeal`, `matters` | Amygdala signals (`0..1`): strongest local net harm prediction (`fear`), strongest good prediction (`appeal`), and `max(fear, appeal)` (`matters`). |
| `Signal` | Named scalar in `[0, 1]` (`{ value, source, at }`) published on `ws.signals` via `ws.setSignal`. |
| `Hard reflex` | Life-saving `ReflexRule` (`kind: "hard"`). Always proposed at urgency `1`; bypasses gains, `holdBack`, basal-ganglia terms, near-tie waits, and habits. |
| `Soft reflex` | Tunable `ReflexRule` (`kind: "soft"`). Urgency is `min(0.95, base × gain)`, competing through normal basal-ganglia terms. |
| `Primitive` | Atomic, abortable movement skill (`primitive: true` in `packages/minecraft/src/primitives/`, plus `doSpeak`), forming the sole action doorway to Mineflayer. |
| `Changes` | Before/after state diff attached to `SkillEvent.changes` (`moved`, `turned`, `gained`, `lost`, `held`, `targetBlockWas`, `targetBlock`, `targetChanged`, `health`, `food`, `targetHurt`, `targetGone`, `opened`, `closed`, `drops`, `sneaking`, `asExpected`). |
| `Movement`, `Model` | Completed primitive, journey, ground stretch (`pace`), whole skill, or hippocampal event pair (`timing`), and its cerebellar error-learned forward model in `data/<bot>/models.json`. |
| `Arbiter`, `Term`, `Channel` | `createBasalGanglia` selector (`apps/run-bot/src/brain.ts`), named scoring rule (`gate`, `go`, `no-go`, or modifier), and body-part contest (`body` for legs/hands, `head` for gaze/speech). |
| `Habit` | Situational choice strength (`0..1` in `data/<bot>/habits.json`). Above `0.8` with nothing notable occurring, `striatum` proposes the action directly and suppresses `instinct` via `habit`. |

---

## Where things are

### Workspace packages

Region packages are 100% game-free; `@familiar/minecraft` knows nothing about brain regions; `@familiar/minecraft-brain` translates between the two; and `apps/run-bot/src/brain.ts` wires the complete region list and arbiter.

| Package | Responsibility |
|---|---|
| `@familiar/contracts` | Pure TypeScript interfaces for `Workspace`, `Region`, `Proposal`, `Goal`, `State`, `Skill`, `SkillEvent`, and cortical/social readings. |
| `@familiar/core` | Tick loop (`createBrainLoop`), `Workspace` implementation, `SkillExecutor`, rule runner (`fireRules`), chain runner (`createChainSkill`), JSONL logger. |
| `@familiar/basal-ganglia` | Active arbiter (`createBasalGanglia`), scoring terms (`src/terms/`), `body`/`head` channels, near-tie waiting, `createGoalChannel` / `createGoalStack`, and `createStriatum` (`habits.ts`). Game-free. |
| `@familiar/arbiter` | Baseline comparators (`value-weighted` and `highest-urgency`) retained for A/B tests and `createOldArbiter`. |
| `@familiar/region-reflex` | Evaluates hard and soft `ReflexRule` lists and logs fired rules (`rule`, `kind`, `skill`, `base`, `gain`, `urgency`). |
| `@familiar/region-brainstem` | Reflex gain (`gain.ts`), PAG defence selector (`defence.ts`), `brainstem` (startle, `ifThen`, defence signals), `reticular` (`arousal.ts`, `bedtime.ts`, rate gate), `medulla` (4 vital signals + upkeep urges), and `colliculus` (2D salience, darkness, elevation, fixation, lean, orienting, habituation). Game-free. |
| `@familiar/region-thalamus` | Builds channel-gated, priority-sorted, character-budgeted `State` views (`ws.view`), handling `burst` news and cortical `ask` (`detail`) requests. Game-free. |
| `@familiar/region-hypothalamus` | Evaluates `Need` definitions once per tick into `ws.needs` with moving/learned targets (`targets.ts`), 60 s projection (`ahead.ts`), circadian `clock.ts`, slow `stress.ts`, and sticky drive competition (`compete.ts`). Game-free. |
| `@familiar/region-insula` | Computes hysteresis-filtered `feelings` (`felt.ts`), `comfort`, 5-minute `mood.ts`, unexplained bodily `unease.ts`, and summary `line.ts` (`ws.feeling`). Game-free. |
| `@familiar/region-cingulate` | Deduplicates `trouble.ts` events, computes expected value of `control.ts` (`verdict`), foraging `leave.ts`, surprise-rate `changeable.ts`, and resting `inward.ts` (`ws.trouble`). Game-free. |
| `@familiar/region-amygdala` | Rescorla–Wagner associative learning (`learn.ts`), latent inhibition (`met`), context-specific safety (`presence.ts`), similarity spreading (`spread.ts`), and `fear`/`appeal`/`matters` signals. Game-free. |
| `@familiar/region-cerebellum` | Signed-error forward models (`learn.ts`, `predict.ts`), reader interpolation (`readers.ts`), `mismatch.ts` signal, and hippocampal sequence `timing.ts`. Game-free. |
| `@familiar/neocortex` | Cortical `Area` contract, 5-port wrapper (`areaRegions` + `-hold` region), `LADDER` feedback routing (`feedbackFor`), `CortexSettings`, and `createConditions`. Game-free. |
| `@familiar/region-sensory` | Cortical area predicting visible kinds/states from short-term memory, map `usual` statistics, and `goal.expect`, outputting `Surprise[]` and `unexpected`. Game-free. |
| `@familiar/region-motor` | Cortical area executing `goal.specs` steps, tracking `step-run.ts` stuck states, logging `step-record.ts` outcomes, and extracting `chunks.ts` routines. Game-free. |
| `@familiar/region-instinct` | Cortical area building action/target questions (`questions/`) for a `DecisionEngine` and converting answers into up to 3 `Proposal`s. Game-free. |
| `@familiar/region-prefrontal` | Top cortical area calling a background `Planner`, managing `notes.ts`, compiling `worth.ts` experience summaries, and validating plans via `check.ts`. Game-free. |
| `@familiar/region-frontopolar` | Layer-1 supervisory region managing paused-branch `branch.ts` overrun/pruning, `prospective.ts` watches and deferred `ifThen` intentions, `alternative.ts` (`explore`), and `arbitrate.ts` (`deliberate`). Game-free. |
| `@familiar/region-language` | Layer-1 dual-stream language region: Wernicke `MeaningFrame` comprehension (`wernicke.ts`), cross-situational `lexicon.ts` word grounding, Broca turn-taking `speak` production (`broca.ts`), and silent phonological-loop `inner-speech.ts` (`ws.language`, `comprehension`, `inner_speech`). Game-free. |
| `@familiar/region-tpj` | Temporoparietal junction tracking individual peers, reading `ws.language` alongside gaze/pointing for `joint-attention.ts` (`sharedTarget`, gaze-following `look_at`), and `joint-goal.ts` commitments (`ws.social`). Game-free. |
| `@familiar/neuromodulators` | Five chemical regions and stores: `dopamine` (`scorebook`, `novelty`, `wanting`), `serotonin` (`patience`, `persistence`), `noradrenaline` (`alarm`, `search`), `acetylcholine` (`focus`, `attention`, `cue-pulse`), and `oxytocin` (`bonds`, `peerVigilanceFactor`, `socialReliefOf`). Game-free. |
| `@familiar/memory` | Episodic/semantic `memory.ts` (`record`, `recall`, `consolidate`, `knownPlaces`), 8-block `map.ts`, `map-areas.ts`, `map-route.ts`, `map-replay.ts`, `leads-to.ts`, `trail.ts`, and `hippocampus` region. Game-free. |
| `@familiar/engine-jev`, `@familiar/engine-claude`, `@familiar/engine-echo` | Model backends: `engine-jev` (`TYPESAFE_API_KEY`) for tick decisions, `engine-claude` (`ANTHROPIC_API_KEY`) for background planning/reviews/routine naming, and `engine-echo` for deterministic offline runs and tests. |
| `@familiar/minecraft` | Mineflayer body & world layer (`schemaVersion: 19` encoder, 19 primitives + `doSpeak`, `locomotion/`, `posture/`, `pain.ts`, `gut.ts`, `chests.ts`, `movements.ts`, and built-in skills including `speak`, `gather_at_hearth`, `share_food`). Imports only `@familiar/contracts`. |
| `@familiar/minecraft-brain` | All Minecraft-to-brain translators: reflexes, medulla vitals/urges, `playerNeeds` + `bodyNeeds` + `socialNeeds`, defence sizing-up, thalamus channels, condition grammar, cues/outcomes, situation text, and per-region `player*` adapters. |
| `apps/run-bot` | CLI entrypoint, `bots.json` loader (`src/bot-config.ts`), persistent JSON stores (`src/memory-store.ts`), loop wiring (`src/loop-mode.ts`), **`src/brain.ts`**, reports, and live-check / `region-demo` scripts. |

### Persistent per-bot stores (`data/<bot>/`)

Saved atomically via `.tmp` rename every 30 s (`SAVE_LEARNING_MS`) and on clean shutdown (`apps/run-bot/src/memory-store.ts`):

| File | Owner | Contents |
|---|---|---|
| `base.json` | `minecraft` / `run-bot` | Per-bot base `{ camp?, chest, bed }` (`baseFileFor(bot)`), supporting natural wilderness spawn without pre-placed chests or beds (`chest: null`, `bed: null`, `camp` anchored to saved camp, visible lit hearth, chest, bed, or spawn position) and dynamic embodied adoption when a chest, bed, or lit campfire is seen or placed. |
| `scorebook.json` | `dopamine` | Expected value, benefit, cost, runs, and successes per `(situation, feature)` (`skill`, `kind`, `thing`, `skill=>need`). |
| `novelty.json` | `dopamine` | Encounter counts per entity/block kind for boredom/curiosity decay. |
| `targets.json` | `hypothalamus` | Learned provision multipliers `{ times, at }` after running out while a served need pressed `> 0.5`. |
| `memories.json` | `hippocampus` | Episodic `memories`, named `places` (`base chest` or `camp`, `bed`, opened chests), and consolidated semantic/sequence `facts`. |
| `map.json` | `hippocampus` | Explored 8-block `cells`, walked `links`, `nextArea` counter, per-cell day/night `looks`/`had` counts, and first-seen `changes`. |
| `associations.json` | `amygdala` | Cue conditioning records `{ harm, good, sure, safe, born, met }` keyed by `<type>:<name>`. |
| `before-amygdala/` | `amygdala` | One-time startup backup folder created by `moveOldLearning` when importing `threats.json`, `hurts.json`, and `bad-foods.json` into `associations.json`. |
| `models.json` | `cerebellum` | Forward models (`{ value, spread, seen, at }` per measure + change frequencies) keyed by movement kind, name, and situation. |
| `habits.json` | `striatum` | Situational habit strengths (`situation → skill@aim → 0..1`). |
| `notes.json` | `prefrontal` | Up to 5 working-memory planner `Note`s (`{ key, text, unkept }`). |
| `chains.json` | `motor` | Observed ability chains and completion counts (`doneWhen` + generalised links) toward `TIMES_TO_CHUNK` (`3`). |
| `steps.json` | `motor` / `prefrontal` | Per-`(skill, targetKind)` step outcomes (`finished`, `stuck`, durations) read by `checkPlan` when `cortex.check > 0`. |
| `learned-skills.json` | `motor` / `core` | Self-saved `LearnedSkill` definitions (active and `retired`). |
| `bonds.json` | `oxytocin` | Partner-specific social bonds `{ trust, familiarity, reciprocity, lastSeen }` keyed by player name. |
| `lexicon.json` | `language` | Cross-situational grounded lexicon `{ word, referent, uses, lastUsedAt, associations, confidence }` learned when content words co-occur with speaker `pointingAt` or shared world attention (expanding Broca `maxWords` from `2` to `4`). |
| `chests.json` | `minecraft` / `focus` | Remembered chest inventories `{ contents, seenAt }`, gated by age-decayed trust vs `focus`. |
| `known-recipes.json` | `minecraft` (`recipe-book.ts`) | Personal zero-knowledge crafting notebook `{ discovered, tried }` storing physically discovered `2×2` and `3×3` recipes (`tinker` slot-`0` server probes + line-of-sight social imitation) and canonical mirror/shift-invariant tried layout keys so `craft_item` never relies on innate recipe tables. |
| `threats.json` | `defence` | Per-kind combat record `{ seen, hurts, damage, kills, deaths, badLosses, rangedHurts, danger }`. |
| `hurts.json` | `minecraft` (`pain.ts`) | Non-attacker block damage incident counts (used directly when `amygdala.readers.blocks == 0`). |
| `bad-foods.json` | `minecraft` (`gut.ts`) | Post-meal sickness counts per food item (used directly when `amygdala.readers.foods == 0`). |
| `surfaces.json` | `minecraft` (`posture`) | Sighting counts for `loose`, `slippery`, and `slow` block types. |
| `body.json` | `minecraft` | `{ sleptAtAge }` world-tick timestamp backing `self.sinceSleepMinutes`. |

---

## The spinal cord and brainstem

The lowest, fastest layer protects the body before slower regions finish thinking. Life-saving hard rules always fire at urgency `1`; soft rules scale with brainstem gain and goal hold-backs. Settings live under `brainstem` and `reflexes` in `bots.json`.

### Core survival and defence reflexes (`packages/minecraft-brain/src/reflexes.ts`)

- **Hard survival reflexes (always urgency `1`, non-overridable):**
  - `in_lava_or_fire` → `escape_hazard` when `self.inLava` or `self.onFire`.
  - `drowning` → `surface` when `self.inWater` and `self.air <= 6` (`LOW_AIR`).
  - `last_stand` → `flee` when `self.health <= 6` and an entity with the game's hostile flag is within 4 blocks — *unless* `defence` marks the bot cornered (`!escapable`), in which case `last_stand` stays silent so `defence_fight` engages instead of fleeing into a wall.
- **Soft defence reflexes (`packages/minecraft-brain/src/defence.ts`):** `defence_freeze`, `defence_flee`, `defence_fight`, and `recuperate`. At most one fires per tick (see "The defence circuit").

### Withdrawal, stretch, and righting reflexes (`packages/minecraft-brain/src/protective-reflexes.ts`)

| Reflex | Kind | Trigger | Skill & behaviour |
|---|---|---|---|
| `pain_withdrawal` | hard (`1`) | Hurt within 600 ms with no entity attacker, excluding fall, drowning, starving, lava, or fire (`NOT_A_PLACE`) | `withdraw`: moves to nearest safe spot >= 2 blocks from hurt origin (escalating to 4, then 6 blocks on repeat hurts there); stays put if no safe spot exists within 6 blocks |
| `buried` | hard (`1`) | Head inside a solid block (`self.inBlock`) | `dig_out`: breaks head block or steps into open space, whichever is faster |
| `about_to_touch` | hard (`1`) | Unplanned step/push toward lava, fire, or a block known to hurt within 1 block (2 blocks while `sore > 0`) | `recoil`: halts immediately and steps back |
| `falling_right` | hard (`1`) | Falling onto a damaging landing (`self.landing.hurts`) with water or safe ground >= 3 blocks higher within 2 blocks horizontally (`self.landing.steer`); toggled by `posture.righting` | `air_steer`: faces and steers onto the safer landing; silent when no better landing is reachable |
| `hold_ground` | soft (base `0.8`, `0.9` while `sore > 0`) | Involuntary push (`self.pushed`, never on teleport/`displaced`) carrying the bot toward a >= 3-block drop, lava, fire, or hurtful block within 2 blocks | `steady`: sneaks and steps back to prior footing |
| `edge_guard` | soft (base `0.6`) | Unplanned step toward a drop >= 3 blocks within 1 block | `steady`: stops and steps back |

- **Opposing movement cutoff & soreness:** When a hard protective reflex cuts short a running skill, locomotion halts, routes avoid the hurt block for 5 minutes, and the interrupted skill ends as `failed` (`"cut short by withdraw at x,y,z"`) so `scorebook` records its cost. For 30 s after withdrawal, `brainstem` shares `sore` (`1 → 0`), extending `about_to_touch` lookahead to 2 blocks and raising `hold_ground` base to `0.9`.
- **Soft suppression:** `hold_ground` and `edge_guard` take `brainstem` reflex gain, yield to `goal.holdBack` (e.g., intentional drop-downs), and never fire while a hard reflex skill (`REFLEX_SKILLS`) is running.
- **Withdrawal telemetry:** `SkillEvent.changes` records blamed cause, hurt coordinates, destination, `hurtToStartMs`, and newly learned blocks.
- **Harmful block learning (`packages/minecraft/src/pain.ts`, `data/<bot>/hurts.json`):** Innate blocks come from `reflexes.innateHurts` (default: `lava`, `fire`, `soul_fire`, `magma_block`, `cactus`). Non-attacker contact damage blames the matching damage-kind block (or all touched blocks); 2 incidents >= 2 s apart (`INCIDENTS_TO_LEARN`) mark the block hurtful and trigger a `"danger"` memory (air, water, `chest`, `*_bed`, and `crafting_table` are never learned). With `amygdala.readers.blocks > 0` (default `1`), `amygdala.knowsHurt` supplies learned hurtful blocks (`harm >= 0.12` plus `innateHurts`); at `0`, `pain.ts` supplies them directly.
- **Somatosensory state (`schemaVersion: 19`):** `self.lastHurt` (`{ kind, by, at, msAgo }`), `self.touching` (feet, head, under, 4 sides), `self.inBlock`, `self.pushed` (direction + danger within 2 blocks), `self.motion` (direction + danger ahead), and `nearby.hazards` (known hurtful blocks within 3 blocks).

### Brainstem tuning, startle, and loaded responses (`packages/region-brainstem/`, `packages/minecraft-brain/src/brainstem.ts`)

- **Reflex gain (`gain.ts`):** Soft reflex urgency is `min(0.95, base × gain)`, where:
  `gain = clamp((0.6 + 0.8 × effectiveAlarm) × braveryFactor × holdBackFactor, 0.3, 1.5)`
  `effectiveAlarm` uses `max(alarm, threat)` so the first tick a threat starts closing is not damped. `bravery` (`0` timid .. `1` brave) boosts approach/fight (`LEANINGS`) and damps retreat/flee; `holdBackFactor` is `1 − 0.7 × brainstem.holdBack × heldBackStrength` (damping a fully held-back reflex to `0.3×`).
- **Graded acoustic/tactile/visual startle (`packages/region-brainstem/src/startle.ts`):**
  `magnitude = clamp(intensity × potentiation × (1 − warning) × (1 − habituated) × arousalFactor × brainstem.startle, 0, 1)` (`0` when self-caused; max 1 startle/s).

  | Term | Range | Computation (`packages/minecraft-brain/src/startle.ts`, `startle.ts`) |
  |---|---|---|
  | `intensity` | `0..1` | Strongest tick event: loud/sudden sound, hostile first seen <= 3 blocks, sudden hit or non-attacker damage (by health fraction lost), or looming object. |
  | `potentiation` | `1..1.6` | `1` + `alarm` (`+0.3`) + `sore` (`+0.2`) + darkness (`+0.15`) + bad memory near (`+0.15`), scaled by `brainstem.potentiation`. |
  | `warning` | `0..0.8` | Source/spot was `attended` or visible & closing within 2 s, or preceded by a weaker same-kind event within 500 ms (`brainstem.warning`). |
  | `habituated` | `0..0.9` | Halves response per repeat of `(kind, 8-block square)`, recovering over ~60 s; resets if harm follows within 3 s (`habituation.ts`). |
  | `arousalFactor` | `0.8..1.1` | Scales down to `0.8×` when drowsy (`arousal <= 0.35`) and up to `1.1×` above `0.9` (`brainstem.arousalStartle`). |
  | `selfCaused` | `0` or `1` | Zeroes events within 4.5 s and 8 blocks of the bot's own `changes.targetAt` (break/place/light/open) or strike target (`brainstem.selfCaused`). |

  If health dropped on the same tick, `warning` and `habituated` cap at `0.5`.
  - `magnitude < 0.25`: no motor response (`colliculus` orienting suffices).
  - `0.25 <= magnitude <= 0.6`: **`flinch`** proposed at `0.9` (`parts: []`, pauses `locomotion` for ~150 ms and snaps gaze to source alongside the running skill; suppressed during hard reflexes).
  - `magnitude > 0.6`: **full startle** — proposes `brace` at urgency `1` (hold `250..500 ms` by magnitude), or, if `goal.ifThen` has an `onStartle: true` rule (`brainstem.startReact > 0`), releases that prepared skill immediately at urgency `1` (`StartReact`, >= 3 s cooldown).
  - Publishes `startle` and `startle_from_<cause>` so `noradrenaline` takes `max(trigger, 0.4 × magnitude)` rather than double-counting shared alarm triggers.
- **Loaded responses (`ifThen`):** Up to 3 `{ when, skill, onStartle? }` entries on `ws.goal`. When a fresh entity/block of kind `when` appears, `brainstem` proposes `skill` at urgency `0.95` (`loaded_response` signal = `1`, >= 3 s cooldown). Unknown, primitive, or `reflexOnly` skills are rejected and logged. Goals carrying `ifThen` or `holdBack` survive alarm interrupts without being wiped.
- **Other brainstem signals (`brainstem.bodySignals`):** `stuck` (`1` while locomotion is stuck, fading over ~5 s), `sore` (`1 → 0` over 30 s after withdrawal), and `unsteady` (`(1 − self.balance) × posture.unsteady`).
- **Settings (`brainstem` & `reflexes` in `bots.json`):**
  - `brainstem`: `bravery` (`0.5`), `gains`, `startle`, `potentiation`, `warning`, `habituation`, `selfCaused`, `startReact`, `arousalStartle`, `loadedResponses`, `holdBack`, `bodySignals` (all `1`).
  - `reflexes`: `innateHurts`, `painWithdrawal`, `buried`, `aboutToTouch`, `holdGround`, `edgeGuard`, `learnHurts`, `sensitise` (all `1`).
- **Checks:** `pnpm reflex-check`, `pnpm startle-check`, `pnpm reaction-check`, `pnpm reaction-report <log>`.

---

## The defence circuit

Modeled on the periaqueductal gray (PAG), the defence circuit evaluates threat imminence, notice, reachability, and escapability every tick, then selects a single defensive mode. Settings live under `defence` in `bots.json`.

### Threat sizing-up (`packages/minecraft-brain/src/defence/`, encoded as `state.data.defence`)

| Attribute | Evaluation rule |
|---|---|
| `noticed` | Closing by own motion at `>= 0.5` blocks/s, facing the bot for `>= 1 s`, hurt the bot within 10 s, or struck by the bot; latched for 5 s. |
| `canReach` | Real pathfinder walking-route check (`locomotion/route-queries.ts`, `defence.reachCheck`) for the nearest 2 threats within 16 blocks (<= 1 Hz per threat, ~1 ms cap, cached across ticks, skipped while planning a journey); line-of-sight + `|dy| <= 3` fallback otherwise. Known shooters (`shoots`) can reach whenever in line of sight. |
| `escapable` | For the nearest 2 threats: true if a walking route exists to `>= 16` blocks from the threat without passing within 3 blocks of it; false means **cornered**. |
| `danger` | `0..1` harm rating: from `amygdala` cue `harm` when `amygdala.readers.defence > 0`, else from `threats.json` (`0.5` if unmet). |
| `beatable` | `kills − (deaths + badLosses)` advantage from `threats.json` (ordinary mobs start `+1`; `innateNeverFight` mobs start `−2`). |
| `stage` | `possible` (unseen cue/darkness/sound/feared area), `seen` (in view), `coming` (`noticed` + `canReach` + inside flight distance, or `looming` at any distance, or cerebellar `due` timing), `on_it` (`<= 3` blocks & `canReach`, `<= 6` blocks while fighting it, or just dealt damage). |

- **Flight distance:** `8 × (0.5 + danger) × (1.3 − 0.6 × bravery) × defence.flightDistance × (1 − 0.25 × desperate)` blocks.
- **Unseen `possible` danger:** Triggered with no threat in view by darkness, feared `ws.place.area` or active warning `sign` (`amygdala.readers.wary > 0`; at `0`, a bad memory within 24 blocks), worrying sound, or unseen nearby threat. States built without the live threat sense (`--skill`, unit tests) use `cheapDefence`.

### Mode selection (`packages/region-brainstem/src/defence.ts`)

| Threat state | Mode | Proposed reflex & skill | Base urgency |
|---|---|---|---|
| `possible`, or `seen` beyond `1.5×` flight distance, or unreachable | `wary` | None (sets `wary = 1`) | — |
| `seen`, unnoticed, within `1.5×` flight distance, standing still | `freeze` | `defence_freeze` → `freeze` (or `hold_still` on colliculus overhead `freeze` lean): stop, sneak, watch | `0.5` |
| Same while on a journey | `avoid` | None (`locomotion` routes around a circle of radius = flight distance; sets `wary = 1`) | — |
| `coming`, `escapable` | `flee` | `defence_flee` → `flee` (or `take_cover` under a roof on colliculus `avoid` lean) until `2×` flight distance or out of sight | `0.7` |
| `coming`, cornered (`!escapable`) | `freeze` | `defence_freeze` → `freeze` | `0.6` |
| `on_it`, `escapable`, and (unarmed, weak, or `!beatable`) | `flee` | `defence_flee` → `flee` | `0.9` |
| `on_it`, and (cornered, or armed & healthy & `beatable`) | `fight` | `defence_fight` → `attack` | `0.9` |

*Weak* means `health < 10` or `>= 3` threats `coming` simultaneously. `alarm.ts` aligns with `defence`: only reachable threats at `coming` or `on_it` trigger `hostile_appeared` / `threatPresent`.

### Signals shared by defence (via `brainstem`)

| Signal | Value | Readers |
|---|---|---|
| `threat` | `0` none, `0.3` possible, `0.5` seen, `0.8` coming, `1` on_it | Reflex gain, `reticular` (`wakeDrive`, `sleepy = 0` at `>= 0.8`), `striatum` (`>= 0.5` suppresses habits), `basal-ganglia` (`>= 1` disables near-tie wait). |
| `wary` | `1` in `wary` or `avoid` | `locomotion` (`caution + 0.15`), `colliculus` (`threshold − 0.1`). |
| `analgesia` | `0.7` while fleeing/fighting, decaying over ~10 s | `medulla` scales shared `hurt` by `1 − analgesia` (raw trace, urges, hard reflexes, and waking still use unscaled damage); suppresses `sore` startle potentiation. |
| `recovering` | `1` post-combat/flight when `health < 10` and safe, until `health > 15` | `recuperate` soft reflex (base `0.4`: return home if `<= 48` blocks, stay still) and `reticular` restfulness. |

### Combat learning (`defence/threat-record.ts`, `data/<bot>/threats.json`)

Tracks `beatable`, `shoots` (2 hits from `> 4.5` blocks), `kills` (death within 5 s of bot's strike), and fallback `danger` / neutral-mob provocation (players require 2 hits `2..60 s` apart via `createPlayerHits`). Only attacker-attributed damage packets count.

- **Settings (`defence` in `bots.json`):** `innateThreats` (`"game"` or string list), `innateNeverFight` (default 13 ranged/explosive/aquatic mobs), `freeze`, `avoid`, `cornered`, `flightDistance`, `learnThreats`, `analgesia`, `recuperate`, `reachCheck`, `lean` (all `1`).
- **Telemetry & checks:** Logged under `brainstem.defence`, `defenceBeforeDeath` (last 5 s of modes on death), and `defenceOverruledBeforeDeath` (`!! DIED WITH DEFENCE OVERRULED` if a soft defence reflex was held back or outvoted shortly before death). Summarised in `pnpm brain-report`; live scenes in `pnpm defence-check`.

---

## The reticular formation: how awake

One continuous `arousal` state (`packages/region-brainstem/src/reticular-region.ts`, `arousal.ts`, `bedtime.ts`; Minecraft adapter `packages/minecraft-brain/src/reticular.ts`; `bots.json` block `arousal`) governs sleep/wake transitions and throttles cortical call rates. Omitting `reticular` via `--regions` leaves arousal at `0.5` with `upper_rate = 1`.

### Drives, dynamics, and bands

- **Wake drive (`wakeDrive`, `0..1`):** `clamp(max(alarm, threat, startle, acuteHurt, urge) + (novel ? 0.15 : 0) + (demanding ? 0.15 : 0), 0, 1)`, where `acuteHurt = min(1, 3 × healthDrop)` on ticks where `self.health` drops, and `novel` holds for `2 s` after `arousal.orienting × orienting > 0`.
- **Sleep pressure (`sleepy`, `0..1`):** `sleepy = clamp(arousal.sleepPressure × nightness × 0.68, 0, 1) × (1 − arousal.stress × stress)` (`0` whenever `threat >= 0.8`). `nightness` is `0` by day, rises over `clock.dusk`, holds `1` at night, and falls over `clock.dawn` (`SLEEPY_NIGHT = 0.68`).
- **Sleep drive (`sleepDrive`, `0..1`):** `sleepy × min(1, restful)`, where `restful` adds `0.25` each for `night`, `safe` (`threat < 0.5`), `idle` (no skill or `idle`/`sleep`/`recuperate`), and `recovering > 0`, plus `+0.25` when `safe && idle`.
- **Target & smoothing:** Awake target is `clamp(resting + 0.5 × wake − 0.45 × sleep, 0, 1)` (`resting = 0.5`). Asleep target is `0.15 × 0.8 × (1 − depth)`. `stepArousal` approaches higher targets with `tau = 0.35 s` (~1 s, or `3.3 s` while `groggy`) and lower targets with `tau = 7 s` (~20 s).
- **Bands** (debounced by `3 s` except upward under danger): `asleep` (`< 0.15`), `drowsy` (`< 0.35`), `awake` (`0.35..0.7`), `alert` (`> 0.7`), `over-aroused` (`> 0.9`).

### Signals, bedtime, sleep, and the rate gate

| Signal | Range / Meaning |
|---|---|
| `arousal` | `0..1` (`0.5` quietly awake) |
| `sleepy` | `0..0.68` dusk/night sleep pressure (`0` by day or when `threat >= 0.8`) |
| `depth` | `0` awake; `0.9` for first third of night (`nightProgress <= 1/3`), easing linearly to `0.4` by dawn |
| `upper_rate` | `0..1` decider call rate (`0` asleep, `0.3` at `arousal = 0.35`, `1` awake or whenever `wake > 0.5`) |
| `upper_paused` | `1` when `upper_rate == 0`, else `0` |
| `quiet` | `1` after 60 s continuously drowsy (`< 0.35`), safe, and still |
| `frazzled` | `1` when band is `over-aroused` (`> 0.9`) |

- **Bedtime flip-flop (`bedtime.ts`):** When `sleepy > 0.5`, safe (`threat < 0.5`), `wake < 0.5`, no risky skill runs, and a bed is reachable (`<= 64` blocks at night), proposes `sleep` at urgency `0.2..0.6 × arousal.bedtime`. Latches until `sleepy < 0.3` or `wake > 0.5`; after a failed `sleep` attempt, backs off for 30 s (matching `sleep.ts`'s 30 s cooldown).
- **Asleep & waking:** While asleep, `reticular` proposes keeping the running `sleep` skill at `0.3 + 0.4 × depth`, `persistence` resets the give-up clock, and `cue` / dopamine want proposals are silenced. Any health drop (`hurt`), full startle (`>= 0.6`), or hard reflex wakes immediately; otherwise an event wakes the sleeper when `max(alarm, threat, startle, acuteHurt, urge) > depth × 0.6 × (wakeThreshold / 0.5)` (`0.54` early night, `0.24` near dawn — so `eat_when_starving` at `urge = 0.9` wakes a starving sleeper before starvation damage). Calm waking enters `groggy` sleep inertia (`arousal` starts at `0.25`, `tau = 3.3 s`); danger jumps straight to awake target.
- **Graded rate gate (`createRateGate`):** Scales minimum intervals to `500 ms / upper_rate` for `instinct` and `15 s / upper_rate` for `prefrontal`. Bypassed immediately by `interrupt`, `burst`, `replan`, `worthWaking`, `frontopolarWorthWaking`, or `cingulate` control `>= 0.5`.
- **Downstream arousal effects:** `colliculus` lowers threshold (`topDown`), `brainstem` scales startle (`0.8×..1.1×`), `locomotion` subtracts up to `0.15` speed when drowsy (`slowWhenDrowsy`), `hippocampus` consolidates on `quiet` when `cingulate.inward == 0`, `instinct` caps `frazzled` proposals to top 2 `>= 0.2`, and `prefrontal` adds `FRAZZLED_NOTE` ("keep the plan short and simple, and put safety first").
- **Settings (`arousal` in `bots.json`):** `resting` (`0.5`), `sleepPressure` (`1`), `bedtime` (`1`), `wakeThreshold` (`0.5`), `inertia` (`1`), `gate` (`1`; legacy `brainstem.arousalGate` aliases here with a startup warning), `quietRest` (`1`), `frazzled` (`1`), `stress` (`1`), `orienting` (`1`).
- **Checks:** `pnpm arousal-check`; summarised under `RETICULAR` in `pnpm brain-report`.

---

## The medulla: body upkeep

The medulla (`packages/region-brainstem/src/medulla-region.ts`, `packages/minecraft-brain/src/medulla.ts`; `bots.json` block `medulla`) runs at layer 0 immediately after `reflex`, remains active during sleep, calls no model, shares strictly the four vanilla-accessible vital signals plus `urge`, and proposes graded upkeep actions.

### Vital signals (`medulla.vitals > 0`)

| Signal | `0` means | `1` means | Formula (`playerVitals`) |
|---|---|---|---|
| `air` | Full air (`20/20`) | Out of breath (`0/20`) | `1 − self.air / 20` |
| `hunger` | Full food (`20/20`) | Empty food (`0/20`) | `1 − self.food / 20` |
| `hurt` | Full health (`20/20`) | Zero health (`0/20`) | `(1 − self.health / 20) × (1 − analgesia)` (`trace.vitals.hurt` stays unscaled; `trace.hurtDulled` logs `{ felt, analgesia }`) |
| `sick` | No harmful effect | Poison or wither | `max` over `self.effects` in `SICKNESS` (`poison: 1`, `wither: 1`, `hunger: 0.5`, `nausea: 0.4`, `blindness: 0.4`, `weakness: 0.3`, `mining_fatigue: 0.2`, `slowness: 0.2`) |
| `urge` | No upkeep urge fired | Max upkeep urgency | `max` urgency among fired medulla urges this tick (shrinks `stay` bonus by `1 − urge` and feeds `reticular` waking) |

### Graded upkeep urges (`MEDULLA_URGES`)

| Urge rule | Skill & target | Base × setting | Fires when (never while a `REFLEX_SKILLS` action runs) |
|---|---|---|---|
| `need_air` | `surface` | `(0.3..0.9) × medulla.needAir` | `self.inWater` and `6 < self.air <= 12` (linear from `0.3` at `12` to `0.9` at `7`; hard `drowning` reflex takes over at `<= 6`) |
| `eat_to_heal` | `eat` (`level:18`) | `0.5 × medulla.eatToHeal` | `self.health < 20`, `self.food < 18` (`HEALING_FOOD`), `self.foodItems > 0`, and no threat `on_it` |
| `cure` | `consume` (`item:milk_bucket`) | `0.7 × medulla.cure` | Carrying an item in `CURES` (`milk_bucket`) that clears an active harmful effect |
| `eat_when_starving` | `eat` | `0.9 × medulla.starving` | `self.food <= 6` (`STARVING_FOOD`), carrying safe or bad food, and no threat `on_it` (eats known bad food only when `self.foodItems == 0`) |

Upkeep urges apply `upkeepGain` (`goal.holdBack` damping to `0.3×`, e.g. holding `need_air` for deliberate diving), ignoring `alarm` and `bravery`.

### Bad-food learning (`packages/minecraft/src/gut.ts`, `data/<bot>/bad-foods.json`)

Innate bad foods come from `medulla.innateBadFoods` (default: `rotten_flesh`, `spider_eye`, `poisonous_potato`, `pufferfish`, `chorus_fruit`, `suspicious_stew`). A harmful effect starting within 5 s of eating with no hostile within 8 blocks blames that food; 2 incidents >= 30 s apart (`MEALS_TO_LEARN`, or 3 if it is the only food ever eaten) mark it bad and record a `"danger"` memory. With `amygdala.readers.foods > 0` (default `1`), `amygdala.knowsBadFood` (`harm >= 0.12` or innate) governs `self.foodItems` vs `self.badFoodItems`; at `0`, `gut.ts` governs directly.

- **Body state fields (`schemaVersion: 19`):** `self.saturation`, `self.effects`, `self.freezing`, `self.sinceSleepMinutes` (`data/<bot>/body.json`), `self.healing`, `self.foodItems`, `self.badFoodItems`.
- **Settings (`medulla` in `bots.json`):** `innateBadFoods`, `needAir`, `eatToHeal`, `cure`, `starving`, `learnBadFoods`, `vitals` (all `1`).
- **Trace & checks:** `trace.medulla` logs `vitals`, `hurtDulled`, `urges`, `urgeWhileAsleep`, `errors`. Summarised under `MEDULLA` in `pnpm brain-report`; live scenes in `pnpm medulla-check`.

---

## The hypothalamus: what the body needs

`createHypothalamusRegion` (`packages/region-hypothalamus/`, `packages/minecraft-brain/src/needs.ts`; `bots.json` block `drives`) runs right after `medulla`, evaluates all needs once per tick into `ws.needs`, calls no model, and proposes no actions. Omitting `hypothalamus` falls back to `needsNow` (the 7 `playerNeeds` at base targets).

### Needs catalog

Each need reports `level` in `[0, 1]` (`0` = met, `1` = desperate), `rank` (higher rank silences lower-rank `pressing` when `> 0`), and weight class (`drives.weights`: `danger: 2`, `body: 1`, `provision: 0.25`, overridable per need via `drives.weight`).

| Need | Kind | Source | Rank / Weight / Timing |
|---|---|---|---|
| `food_bar` | `hunger` | `playerNeeds`: `1 − self.food / 20` | Rank `0`, `body` (`1`) |
| `health` | `safety` | `playerNeeds`: `1 − self.health / 20` | Rank `0`, `body` (`1`) |
| `danger` | `safety` | `playerNeeds`: `1 − dist / within` for nearest reachable/noticed threat | Rank `1` (silences rank-0 `pressing`), `danger` (`2`) |
| `night_light` | `safety` | `playerNeeds`: `1 − lightLevel / 15` at night; ramps over `clock.dusk` toward post-sunset block/sky light | Rank `0`, `body` (`1`) |
| `tools` | `having_enough` | `playerNeeds`: fraction of `["sword", "pickaxe", "axe", "shovel"]` missing | Rank `0`, `provision` (`0.25`), `by: "day"`, `spare: true` |
| `food_stock` | `having_enough` | `playerNeeds`: shortfall below target (base `8`, `serves: "food_bar"`) | Rank `0`, `provision` (`0.25`), `by: "day"`, `spare: true` |
| `torches` | `having_enough` | `playerNeeds`: shortfall below target across accessible personal + distance/trust-discounted camp chest reserves (base `16`, `serves: "night_light"`) | Rank `0`, `provision` (`0.25`), `by: "day"`, `spare: true` |
| `encumbrance` | `having_enough` | `playerNeeds`: carried backpack burden (`freeSlots <= 18` or `carriedStacks >= 10`) when a camp chest is known | Rank `0`, `provision` (`0.35`), `by: "day"`, `spare: true` |
| `exposure` | `shelter` | `playerNeeds`: `max(freezing, isRaining ? 0.65 : 0, isNight ? 0.75 : 0.55 × dusk) × (1 − shelterCover)` (`0.4` roof + `0.2` per cardinal wall up to `3` walls; inactive on clear unfrozen days) | Rank `0`, `provision` (`0.25`), `spare: true`; pays progressive `needChangeReward` dopamine per wall/roof added |
| `illness` | `illness` | `bodyNeeds(drives.body)`: `medulla`'s `sick` signal quantised in `0.05` steps (`BODY_STEP`) | Rank `0`, `body` (`1`); only need created by `bodyNeeds` |
| `affiliation` | `social` | `socialNeeds`: `(isNight ? 1 : max(0.35, dusk)) × (1 − socialReliefOf(peers, atHearth))` in `0.05` steps | Rank `0`, `provision` (`0.25`), `by: "night"`, `spare: true`; active when `bonds` and `tpj.enabled > 0` |
| `care` | `social` | `socialNeeds`: bond-weighted vicarious peer distress `max_j(trust_j × distress_j × (novice ? 1.2 : 1))` inferred purely from vanilla cues (`entityHurt` trauma relieved by eating, nearby hostiles, spoken help, bare-handed novices) | Rank `0`, `provision` (`0.55`), `spare: true`; active day & night when `bonds` and `tpj.enabled > 0`, paying prosocial `needChangeReward` dopamine on relief |
| `novelty` (boredom) | `curiosity` | `inner` need from `dopamine`'s `novelty` memory | Tuned by `by: "day"` and `spare: true`; paid only inside `dopamine` |

### Homeostatic mechanisms (`packages/region-hypothalamus/src/`)

| Sub-module | Setting | Formula & behaviour |
|---|---|---|
| Body need (`needs.ts`) | `body` | Adds `illness` from `sick` in `0.05` increments. |
| Context targets (`targets.ts`) | `targets` | Multiplies base targets via `TARGET_ADJUSTMENTS`: `food_stock × 1.5` when `health < 10`; `food_stock` and `torches` up to `× 1.5` across dusk/night; `torches × 1.5` underground (`y < 50`). |
| Learned targets (`targets.ts`) | `learnTargets` | Running out of `food_stock` or `torches` while its served need (`food_bar` / `night_light`) presses `> 0.5` raises target by `+0.25×` (capped at `3×` base), decaying over a 3-game-day (`60 min`) time constant in `data/<bot>/targets.json`. |
| Anticipation (`ahead.ts`) | `lookAhead` | Projects 60 s ahead from 60 s slope or `coming` callback (`night_light` dusk); `pressing` uses `max(level, 0.7 × projected)`, reduced by `1/3` while the running skill has positive `skill=>need` relief in `scorebook`. Dopamine rewards always use raw `level`. |
| Circadian clock (`clock.ts`, `encode-state.ts`) | `clock` | Tracks 20-minute (`24,000`-tick) game day from sunrise (`tick 23,000`) to sunset (`tick 13,000`), with 3-minute `dusk` and `dawn` ramps. Underground (`skyLight == 0`), `encodeTime` runs on an entrained circadian clock estimated from the last sky-lit reading unless carrying a `clock` item. Halves `"day"` needs at night and `"night"` needs (`affiliation`) by day. |
| Slow stress (`stress.ts`) | `stress` | Rises (`~1 min` tau) toward `max(alarm, danger, hurt, sick, amygdala.readers.stress × fear)` and decays (`~5 min` tau). Compresses `spare` needs (provisions, `affiliation`, `novelty`) down to `0.5×`. |
| Drive competition (`compete.ts`) | `desperate`, `unmet`, `tellPlanner` | `danger > 0` silences rank-0 `pressing`. Sticky `top` drive requires a `+0.1` margin to overtake (or current `< 0.2`). Body needs `> 0.8` emit `desperate`; `top` pressing with no positive `scorebook` relief emits `unmet`. |

### Outputs & readers

- **`ws.needs`:** `readings`, `inner`, `top` (kind change triggers `replan` at most once per 30 s when safe via `drives.tellPlanner`), `clock`, `stress`, `desperate`, `unmet`.
- **Signals:**
  - `stress` (`0..1`): darkens `serotonin` outlook by the residual above current danger (`patience.stress`), damps `reticular` `sleepy` (`1 − arousal.stress × stress`), feeds `insula` (`tense`) and `cingulate` (`cost`).
  - `desperate` (`0..1` above body-need `0.8`): eases `basal-ganglia` `restraint` up to `50%`, lifts `held-back` veto (`1 − desperate`), shortens `defence` flight distance up to `25%`.
  - `unmet` (`0..1`): drives `noradrenaline` `search`.
- **Checks:** Trace enforces `< 2 ms` (`slow` logged otherwise). `pnpm drives-check`, `pnpm replay-needs`, and `HYPOTHALAMUS` in `pnpm brain-report`.

---

## The thalamus: what the deciding layers are told

Non-decider regions read `ws.state` (capped at `NEARBY_CAP = 32` per nearby list in `encode-state.ts`). `createThalamusRegion` (`packages/region-thalamus/`, `packages/minecraft-brain/src/thalamus.ts`, `thalamus-channels.ts`; `bots.json` block `thalamus`) runs just before `sensory`, `striatum`, `motor`, and `instinct` to build filtered, character-budgeted `State` projections (`ws.view("instinct")` and `ws.view("prefrontal")`) plus unbudgeted `ws.view("sensory")`. Views only filter, summarise, and attach interoceptive/social lines — they never fabricate values.

### Field of view and channels

- **Field of view (`thalamus.fieldOfView`, default `1`):** On by default: restricts views to items that are `seen` (`±110°` horizontal FOV, unobstructed by opaque blocks; glass is transparent), `heard`, or within `2` blocks. Recently seen items persist for `10 s` tagged with `lastSeen: { msAgo, at }`.
- **Gate off (`thalamus.gate == 0`):** Passes the nearest `5..15` items per list (`attention.budget(focus)`) plus optional `fieldOfView`.
- **Seven channels (`thalamus-channels.ts`):**

  | Channel | Items | Base priority |
  |---|---|---|
  | `threats` | Hostile mobs or entities sized up by `defence` | `0.45` |
  | `players` | Nearby players | `0.35` |
  | `changes` | Unlisted sudden events (projectiles, block placements/breaks) | `0.35` |
  | `things` | Chests, hearths, workstations, beds, exposed ores, quota-capped accessible tree logs (`<= 3`) & pickaxe-harvestable stone (`<= 2`), ripe crops, bells | `0.30` |
  | `hazards` | Lava, fire, steep drops, blocks known to hurt | `0.30` |
  | `sounds` | Entries in `nearby.heard` | `0.30` |
  | `creatures` | Passive/neutral mobs | `0.25` |

  Each item renders in one of three forms: **`full`** (complete state entry + defence assessment + news tag), **`brief`** (`id`, `kind`, `dist`, `bearing`, plus `hostile`/`reachable` on mobs), or **`counted`** (omitted, tallied in `told.heldBack`, shown to the planner as `"Not shown: N more ..."`). Self state, inventory, time, memory feeling, current skill, and defence choice always pass whole, dressed via `dress` with `withFeeling` (`self.feels`), `withLanguage` (`data.language` when `language.readers.thalamus > 0`), and `withSocial` (`data.social` when `tpj.readers.thalamus > 0`).

### Priority, gating, budget, and burst

- **Modulators (`priority.ts`, `WEIGHTS`):** Added to channel base:
  - `attended` spotlight (`+0.5 × spotlight`), running skill target (`+0.5 × spotlight`)
  - Defence threat `seen` (`+0.35 × threats`), `coming` / `on_it` (`+0.6 × threats`), amygdala `fearOf` (`+0.6 × harm × amygdala.readers.thalamus`)
  - Cortical `ask` / `goal.detail` (`+0.3 × detail`), dopamine `ws.wants[kind]` (`+0.3 × want × wants`)
  - `goal.watchFor` or `ws.frontopolar.watchFor` (`+0.25`)
  - Fresh/changed or sensory `unexpected` (`+0.20`), nearness `0..16` blocks (`+0.15`), colliculus habituation `usedTo` (`−0.25`).
- **Channel gate (`gate.ts`):** A channel opens (allowing `full` items) when it contains `ws.attended`, the running skill's target, a threat in view, a wanted kind, a `watchFor` kind, or a `goal.detail` match; closed channels cap items at `brief` or `counted`.
- **Budget & shape (`budget.ts`, `fill.ts`):** JSON character budgets default to `limits.instinct = 2000` (enlarged up to `+30%` by cingulate `control` via `cingulate.readers.view`) and `limits.prefrontal = 4000`.
  - `shape`: `focus` sets the fraction of budget allocated to `full` items (high focus = narrow deep `full` + `counted`; low focus = wide `brief`).
  - `size`: `arousal < 0.3` shrinks budget to `1/3` (full from `0.5`); `arousal > 0.9` restricts output to top 3 items; paused readers skip view construction.
  - **Protected items (never omitted):** `self`, `ws.attended`, running skill target, threats `coming`/`on_it`, closing entities, and hazards `<= 3` blocks; visible threats are always at least `brief`.
- **Breakthrough `burst` (`burst.ts`):** Fresh items in a closed channel pass once in `brief` (`told.new`, demoting the lowest `full` item if needed), deduplicated per source or `(soundKind, place)` with a `60 s` quiet reset (`QUIET_MS`). When `burst` coincides with `orienting >= 0.6`, `thalamus` sets signal `burst = 1`, bypassing `instinct` and `prefrontal` rate gates that tick.
- **Cortical `ask` (`asks.ts`):** Reads `ws.cortex[area].ask` (`goal.detail`, up to 5 kinds/ids; unmatched entries expire after `60 s`).
- **Settings (`thalamus` in `bots.json`):** `fieldOfView` (`1`; legacy `colliculus.fieldOfView` aliases here), `gate`, `spotlight`, `wants`, `threats`, `burst`, `shape`, `size`, `detail` (all `1`), `limits: { instinct: 2000, prefrontal: 4000 }`.
- **Checks:** `pnpm thalamus-check`, `pnpm replay-views <logs>`, and `THALAMUS` in `pnpm brain-report` (including blind-spot analysis).

---

## The colliculus: where is it, and how sudden

`createColliculusRegion` (`packages/region-brainstem/src/colliculus-region.ts` + 9 pure files; Minecraft side in `packages/minecraft-brain/src/colliculus.ts`, `colliculus-percepts.ts`, `glance.ts`; `bots.json` block `colliculus`) maintains a 2D egocentric spatial map, selects a single winner (`ws.attended`), shares `looming` and `orienting`, and proposes `look_at` on the `head` channel.

### Perceptual inputs (`schemaVersion: 19`, `encode/perceive.ts`, `senses.ts`)

- **Spatial fields on mobs, players, and listed blocks:** `bearing` (`{ side: "ahead" \| "left" \| "right" \| "behind", angle }` in degrees, left `+`), `seen` (`±110°` horizontal, `±30°` fovea), `closing` & `speed` (own movement in blocks/s, discounting the bot's own walking), `elevation` (degrees from eye height `1.6 m`), `height`, and `light` (`0..15`).
- **`nearby.sudden`:** `appeared`, `started_moving`, `changed` (block placed/broken/toggled `<= 8` blocks), `looming` (`closing >= 4` blocks/s or incoming projectile).
- **`nearby.heard` & `nearby.spoken`:** Last `2 s` of reliable 1.21.11 sound categories (`explosion`, `thunder`, `hurt`, `door`, `shot`, generic `sound` with `{ type, bearing, dist, position, loudness }`), `unseenHostileHeard` (`presence` within `8` blocks as a footsteps stand-in), and `nearby.spoken` (player chat heard only within `<= 24` blocks earshot, kept for `12 s` and paired with speaker `pointingAt`).
- **`time` (`encode-state.ts`, `bearing.ts`):** `isNight`, `lightLevel`, `blockLight` (combining chunk light with unoccluded local light emitters via `blockLightAt`), `dayTick`, and `nightProgress`. Underground (`skyLight == 0`), `dayTick` and `isNight` run on an entrained circadian clock from the last sky-lit reading unless carrying a `clock`.
- **`self.gaze`:** Nearest seen target within `12°` of centre (or `null`), compass `yaw`, and `pitch`.

### Salience, priority, fields, and habituation

- **Pure physical salience (`salience.ts` — identity/kind/hostile fields are excluded by test):**
  `salience = w.suddenness·suddenness + w.motion·motion + w.looming·looming + w.nearness·nearness + w.loudness·loudness + w.touch·touch`
  Default `colliculus.weights`: `suddenness: 0.5`, `motion: 0.3` (`0.6×` inside `±30°` fovea, full at `4` blocks/s), `looming: 1` (`0.5` at `4` blocks/s, `1` at `8` blocks/s or incoming projectile), `nearness: 0.25` (`1 → 0` over `16` blocks), `loudness: 0.6`, `touch: 3` (hurt within `0.7 s` or push origin). Default `threshold = 0.45`.
- **Darkness (`darkness.ts`, `colliculus.darkness`):** Scales visual features by local `light` (at light `0`: `nearness × 0.2`, `suddenness × 0.5`, `motion × 0.7`, `looming × 0.8`; sound and touch unscaled).
- **2D fields (`field.ts`, `colliculus.elevation`):** Classifies `elevation > +20°` as `upper`, `< −20°` as `lower`, else `level`.
- **Top-down priority (`priority.ts`, `topDown`, `wants`):** Adds up to `+0.4 × max(watched, ws.wants[kind])`, where `watched = 1` for kinds in `ws.goal.watchFor`, `ws.frontopolar.watchFor` (`frontopolar.readers.colliculus > 0`), or `ws.language.latest.referent` (`language.readers.colliculus > 0`). Never outranks pressing physical inputs (`touch` or `looming >= 0.5`). Threshold drops with `alarm` (up to `−0.25`), `arousal`, and `wary` (`−0.1`), and rises during `demanding` skills (`+0.3`). Asleep, only `touch` and `loudness >= 0.5` pass.
- **Task fixation (`fixation.ts`, `colliculus.fixation`):** Fixates the running skill's target (non-`look_at`), adding `+0.3` threshold brake against non-pressing rivals (combined `demanding` + `fixation` raise capped at `+0.4`).
- **Physical `lean` (`lean.ts`, `colliculus.fields`, `defence.lean`):**
  - `avoid` (`upper` field & `looming >= 0.5`): `defence` flee chooses `take_cover` (run under roof) when threat is not yet `on_it` (`leanFromState` also checks on the reflex tick).
  - `freeze` (`upper` field, crossing `>= 1` block/s, closing `<= 0.5` block/s): `defence` holds still (`hold_still`) when nothing is `coming`.
  - `approach` (not `upper`, `height <= 1`, moving `<= 2` blocks/s, `dist <= 6`, not closing, no safety need pressing): holds gaze up to `3 s` and adds a one-line curiosity hint for `instinct`.
- **Habituation & follow-up worth (`habituation.ts`, `worth.ts`):** Unrewarded/inconsequential looks multiply salience by `0.8×` per item and `(kind, 8-block place)` (`ws.damped`), recovering over `~60 s` or immediately on novel action; attended items have a `3 s` refractory period unless looming/touching. If hurt, reward, targeting skill start, need shift `>= 0.1`, or defence mode shift occurs during or within `2 s` after attendance, damping is released.

### Motor output, signals, and scanning

- **Winner & `look_at`:** Highest-priority item above threshold becomes `ws.attended` (held `1..2 s`, max 1 shift/s) and proposes `look_at` (`urgency = 0.35..0.7`), running on the `head` channel alongside body skills. Never interrupts hard reflexes or `demanding` skills except on touch/looming.
- **Signals:** `looming` (`0..1`, raises `alarm` up to `0.6` and promotes unseen/ranged threats to `coming` in `defence`) and `orienting` (`0..1` salience of non-self-caused new winners, decaying within `0.5 s`; read by `dopamine` `focus.eventLearning`, `acetylcholine` `focus.orienting`, `reticular` `arousal.orienting`, and `thalamus` `burst`).
- **Idle scanning (`glance.ts`, `colliculus.scanning`):** Faces travel direction while moving; when still/idle, glances every `4 s` toward the least-recently-viewed compass sector, with every 4th glance checking sky (outdoors) or ceiling/floor (indoors) when `elevation > 0`.
- **Settings (`colliculus` in `bots.json`):** `weights`, `threshold` (`0.45`), `sight`, `hearing`, `looming`, `topDown`, `habituation`, `scanning`, `elevation`, `wants`, `fixation`, `fields`, `event`, `darkness`, `followUp` (all `1`; setting the last 7 to `0` reproduces `COLLICULUS_AS_BEFORE`).
- **Checks:** Trace enforces `< 2 ms` (`worstMs`). `pnpm colliculus-check`; `COLLICULUS` in `pnpm brain-report`.

---

## Balance and posture

The vestibular/postural subsystem (`packages/minecraft/src/posture/`, `encode/balance.ts`, `packages/minecraft-brain/src/posture.ts`; `bots.json` block `posture`) tracks footing stability, vetoes self-endangering block/step actions before execution, holds protective sneak stance, steers falls, and learns surface physics.

### Balance encoding (`schemaVersion: 19`)

- **`self.support`:** `{ on, kind, edges }`, where `kind` is `solid` (`1.0`), `slow` (`0.8`), `riding` (`0.8`), `loose` (`0.7`), `slippery` (`0.6`), `liquid` (`0.6` still, `0.4` flowing), `climbing` (`0.5`), or `none` (airborne: `0.9` hop, `0.4` safe fall, `0` damaging fall). `edges` counts cardinal neighbours with drops `>= 3` blocks, multiplying `self.balance` by `0.85` (1 edge), `0.5` (2 edges), `0.4` (3 edges), or `0.3` (4 edges).
- **`self.velocity`**, **`self.landing`** (`{ blocks, onto, hurts, steer }` while airborne), and **`self.displaced`** (`true` for 1 tick on `> 8`-block position jump or dimension change).

### Pre-action `postureCheck` (`posture/check.ts`, `posture/rules.ts`, `< 2 ms` budget)

Called before `break_block`, `place_block`, `step`, `jump`, `dig_out`, and pathfinder dig/place rules (`posture.check: 0` disables for experiments). Refusals fail the primitive cleanly (so `canRun` stays true and `scorebook` learns the cost), appending `"stand to the side"` when stepping 1 block laterally makes the action safe:

| Action | Refusal condition |
|---|---|
| `break` | Adjacent lava/water would flood in; block underfoot opens a `>= 3`-block or hazardous drop (1-block pillar-down steps are allowed); loose overhead/head-level block (`sand`, `gravel`, etc.) would collapse onto the bot; breaking active ladder/vine or its anchor; breaking support under a `loose` block stood upon; route-planning dig touches liquid or loose overburden. |
| `place` | Placing a `loose` block where it would fall into the bot's space. |
| `step` / `jump` | No safe standing support or insufficient headroom (`±1` block vertical included). |

- **Protective sneak `stance` (`posture.stance`):** Automatically holds sneak during leg-free primitives (`break_block`, `place_block`, `hit`, `use_item`, `eat`, `look_at`) within 1 block of a `>= 3`-block drop or hurtful block, releasing instantly on completion/abort (`changes.stance`). Skipped in air/water, while travelling, and on `standing` primitives (`open`, `use_on`, `craft`) where sneaking blocks container interaction.
- **`unsteady` signal:** `(1 − self.balance) × posture.unsteady` adds `+0.7 × unsteady` to `locomotion` `caution`, enforcing careful pathing and edge-sneaking even under high `alarm`.
- **Surface learning (`posture/surfaces.ts`, `posture/learn.ts`, `data/<bot>/surfaces.json`, `posture.learnSurfaces`):**
  - *Loose:* Starts from `posture.innateLoose` (`sand`, `red_sand`, `gravel`, all 16 `*_concrete_powder`). Breaking a block whose overhead neighbour drops (`changes.cameDown`, with no player `<= 8` blocks or explosion `<= 3 s`) increments its count; `2` incidents mark it `loose`.
  - *Slippery & slow:* Starts empty. Level straight stretches under `0.7×` expected gait speed (`gait.ts`) count as `slow`; over `1.3×` expected speed or `> 1`-block post-stop slide count as `slippery`; `3` sightings (`SIGHTINGS_TO_LEARN`) mark it known.
- **Displacement (`self.displaced`, `posture.displaced`):** Stops active journey, clears locomotion stuck/avoid marks (`locomotion.forget()`), triggers `noradrenaline` `replan`, resets perceptual tracking, and suppresses `hold_ground`.
- **Checks:** `pnpm posture-check`; `POSTURE` in `pnpm brain-report`.

---

## The spinal motor layer: primitives

Primitives (`packages/minecraft/src/primitives/`) are the 19 atomic `Skill`s (`primitive: true`) — plus `doSpeak` in `primitives/speak.ts` — through which **all** bodily actions execute:

| Body part (`parts`) | Primitives (`19`) |
|---|---|
| `head` | `look_at`, `turn` (plus `doSpeak` helper used by `speak` and `share_food`) |
| `legs` | `step`, `step_toward`, `jump`, `sneak`, `brace`, `pick_up` |
| `hands` | `equip`, `drop_item`, `use_item`, `use_on`, `hit`, `break_block` (`long: true`), `place_block`, `open`, `move_item`, `close`, `craft` (plus `doProbeCraftingGrid` / `doCraftKnownGrid` in `primitives/tinker-grid.ts` and `doOpenFurnace` / `doPutFurnaceInput` / `doPutFurnaceFuel` / `doTakeFurnaceOutput` in `primitives/furnace.ts`) |

- **Single-doorway invariant (enforced by `pnpm test` and `pnpm skill-check`):** No file outside `primitives/` and `locomotion/` may call Mineflayer action methods, touch `bot.pathfinder`, or hold movement keys. Higher-level skills compose `do*` functions (`doHit`, `doEquip`, `doLookAt`, `doDrop`, `doSpeak`, ...) wrapped in `watched()` (`primitives/watch.ts`) so inner movements are logged to `movements.ts` for the cerebellum.
- **Target grammar (`target.ts`, `resolve-target.ts`):** `nearest:<name>` (requires unobstructed line-of-sight or touch `<= 2.5` blocks, within `16` blocks for blocks and `24` blocks for entities), `pos:x,y,z`, `entity:<id>`, `player:<name>`, `ahead`, `dir:forward|back|left|right|up|down`, `held`, and `item:<name>` (`:in` / `:out` on `move_item`).
- **Snapshots & expectations (`primitive.ts`, `snapshot.ts`):** Every run computes `SkillEvent.changes` and sets `changes.asExpected` against its static `expects` list or trusted cerebellar situation expectations (`setLearnedExpectations`). `open` keeps containers open only for `move_item` and `close`; any other primitive closes open windows first.
- **Concurrent channels:** Skills declare `parts` (`[]` on `idle`, `["head"]` on `look_at` and `speak`, `["legs", "hands"]` on `gather_at_hearth`, `["legs", "hands", "head"]` on `share_food`). With `selection.channels > 0` (default `1`), `body` and `head` run independent contests; while walking straight, `gaze.ts` and `locomotion` counter-rotate movement keys so the head looks sideways while legs hold course. At `selection.channels == 0`, head-only `look_at` runs alongside `idle` (and alongside head-free skills when `--same-time` is passed).
- **Menu visibility & chains:** Primitives are available to reflexes and `--primitives` engine runs (`escape_hazard`, `surface`, `withdraw`, `dig_out`, `recoil`, `steady`, `air_steer`, `flinch`, `freeze`, `hold_still`, `take_cover`, `recuperate` are `reflexOnly`). Self-saved chains in `data/<bot>/learned-skills.json` load at startup via `createChainSkill` (`packages/core/src/chain.ts`).
- **Checks:** `pnpm skill-check` (`primitive-check.ts`) and `pnpm skill-check:skills`.

---

## Locomotion: one controller owns all travel

`createLocomotion` (`packages/minecraft/src/locomotion/`, exposed on `MinecraftCtx.locomotion`; drive mapping in `packages/minecraft-brain/src/locomotion.ts`; `bots.json` block `locomotion`) owns all pathfinding and travel key-states.

### Commands and patterns

- **Commands (single active journey, abort-safe, releases all keys on exit):**
  - `goTo(place, { range, see, urgent, until })`
  - `follow(entity, { range, once })`
  - `awayFrom(threat, { distance, prefer, until })`
  - `stop()`, `setDrive({ speed, caution })`, `status()` (`{ moving, pattern, gait, stuck, progress, recoveries, behind }`).
- **Patterns (`patterns.ts`):**
  - `walk`: Mineflayer pathfinder using *Normal* rules (may dig) or *Careful* rules (no digging/placing; used within `16` blocks of base or when `caution > 0.6`), respecting `safety.ts`, `protected.ts`, and `postureCheck` (never parkours or breaks doors).
  - `swim`: Direct key steering while afloat, switching back to `walk` on land.
  - `dash`: Direct straight-line key steering on land for `urgent` escapes (`escape_hazard`, `surface`).

### Continuous neuromodulatory drive (`driveFrom`)

Computed every tick in `packages/minecraft-brain/src/locomotion.ts` (`drowsiness = clamp((0.5 − arousal) / 0.35, 0, 1)`):
- `speed = clamp(0.4 + 0.5·speedFromAlarm·alarm + 0.3·speedFromDopamine·(dopamine − 0.5) − 0.3·max(speedFromAlarm, speedFromDopamine)·hunger − 0.15·slowWhenDrowsy·drowsiness, 0, 1)`
- `caution = clamp((speedFromAlarm > 0 && alarm > 0.6 ? 0 : 0.3 + 0.3·cautionFromFocus·focus + 0.15·wary) + 0.7·unsteady, 0, 1)`

With all four `locomotion` settings (`speedFromAlarm`, `speedFromDopamine`, `cautionFromFocus`, `slowWhenDrowsy`) at `0`, drive stays at `{ speed: 0.4, caution: 0.3 }`.
- **Gaits (`gait.ts`):** `< 0.3` walk, `0.3..0.7` jog (sprints on proven straight stretches), `> 0.7` sprint (never at `food <= 6`; `follow` sprints when lagging). `caution > 0.6` activates careful pathing and ground-only sneak within 1 block of `>= 3`-block drops.
- **Ground feel & recovery (`feel.ts`, `recover.ts`, ~4 Hz):** Under `0.5` blocks covered in `1.5 s` (scaled `0.5×..1.5×` by cerebellar `pace`) while not digging triggers up to 3 recoveries (jump → safe step-back/sidestep → replan; `urgent` journeys replan immediately), then fails with `"stuck at x,y,z"` (3 stuck failures in 1 min mark a 5-min route-avoid zone). Closed doors along the path are walked up to, opened via `use_on`, and stepped through.
- **Telemetry & checks:** Reports `self.locomotion`, brainstem `stuck`, `SkillEvent.changes` (`distance`, `seconds`, `patternSwitches`, `recoveries`, `late`, `asExpected`), and `locomotion/stretches.ts` (`>= 3` blocks and `>= 1 s`) for cerebellar pace learning. `pnpm locomotion-check`; `LOCOMOTION` in `pnpm brain-report`.

---

## The hippocampus: where, and in what order

`createMemoryRegion` (`packages/memory/`, game adapters `packages/minecraft-brain/src/memories.ts`, `place.ts`, `map-routes.ts`; `bots.json` block `memory`) runs at layer 0 every tick with no proposals or model calls, maintaining episodic/semantic `memories.json`, topological `map.json`, event sequences, and trajectory replay.

### Episodic memory, consolidation, and sequences

- **Encoding (`memory.ts`, `memories.ts`):** Triggers record notable events (`{ id, time, kind, summary, involved, outcome, place, strength, strengthAt }`), stamped stronger by `max(alarm, amygdala.readers.memory × matters)` and `focus.memoryWrite`, decaying with `halfLifeDays` (default `2` game days = `40 min`).
- **Event order (`order > 0`, `leads-to.ts`, `trail.ts`):** Links consecutive memories `< 2 min` apart, prevents merging opposite-valence outcomes, and keeps a 10-minute cell trail.
- **Rest consolidation (1 phase/tick while `alarm < 0.2` and (`focus < LOW_FOCUS` or `inward` / `quiet`)):** `prune` → `merge` → `generalise` (semantic `Fact` from `focus.factSupport = 3` agreeing memories) → `sequence` (`"leads to"` `Fact` after 3 repeated event transitions) → `replay`.

### Topological map and trajectory replay (`map.ts`, `map-areas.ts`, `map-route.ts`, `map-replay.ts`)

| Element | Specification |
|---|---|
| `Cell` | `8×8×8` block cube (`CELL_BLOCKS = 8`) per dimension storing last stood spot, visit count (`30 s` stay = 1 visit), dwell time, seen kind counts (halving every 2 game days), and day/night `looks` & `had` frequencies (`LOOK_EVERY_MS = 30 s`) plus first-seen kinds/changes for `sensory`. |
| `Way` & `Area` | Walked cell-to-cell links (`ms`, count, door/climb `barrier`). `map-areas.ts` groups barrier-free cells sharing `"open"` or `"covered"` setting into persistent named areas (`a1`, `a2`, ...). |
| `Familiarity` | `0..1` per cell (`0.5` after 4 visits); publishes `ws.place = { cell, area, familiarity }` and signal `unfamiliar = 1 − familiarity` (read by `dopamine` novelty and `cingulate` `chance`). |
| `Replay` | **Backward** after outcomes `>= 0.2` (discounts `0.7^k` across the last `BACK = 8` cells, marking death at the death cell rather than respawn); **Rest** forward replay (`+0.5` walk weight along recent ways); **Pre-journey** forward route preview (`wayTo` warning line for `prefrontal` + feared-cell avoid circles and waypoints for `locomotion`, active for `>= 3`-cell routes within `DETOUR = 1.5×` straight-line distance); **Patch foraging** (`bestPatchesForKinds` / `MapRoutes.huntingGrounds`, ranking unfeared explored cells where prey or berry bushes were seen by `seenCount / (1 + dist / 16) × (1 − harm)`). |

- **Settings (`memory` in `bots.json`):** `halfLifeDays` (`2`), `map` (`1`), `order` (`1`), `replay` (`1`), `waypoints` (`1`) (`NO_MAP` sets the last four to `0`).
- **Checks:** `pnpm map-check` (`wander`, `route`, `replay`).

---

## The amygdala: what predicts harm, and what predicts good

`createAmygdalaRegion` (`packages/region-amygdala/`, `packages/minecraft-brain/src/amygdala.ts`, `player-amygdala.ts`, `alike.ts`; `bots.json` block `amygdala`) runs after `hippocampus` (using `ws.place.area`), conditioning cues in `data/<bot>/associations.json` without proposing actions or calling models.

### Associations, cues, and outcomes

- **Association record (`association.ts`):** `{ harm: -0.5..1, good: 0..1, sure: 0..1, safe: Record<area, 0..1>, born?: number, met: 0..20 }`. `sure` halves every 5 game days unused (unsure cues scale toward `born` or `0.4×`); per-area `safe` halves every 3 game days (cross-area safety transfers at `1/3`). Effective local harm is `harm × (1 − safeHere)`.
- **Seven cue types (`CUE_READERS`):**
  - `kind:<mob|block|player:name>`: in view or just struck (`salience = 1` if attended/struck, else `0.3..0.6` by proximity).
  - `block:<name>`: touched or nearby hazard (`0.15`; `direct` — blamed only when damage names it; unseen/untouched proximity is `apart`).
  - `food:<name>`: eaten within `60 s` (`0.8` fading; blamed only for gut illness).
  - `area:<id>`: current `ws.place.area` (`0.2`).
  - `time:<day|dusk|night|dawn>`: current phase (`0.1`).
  - `sound:<type>`: heard within `1 s` (`0.6 × loudness`).
  - `sign:<event>`: active hippocampal `"leads to"` precursor (`0.5`, `amygdala.signs`).
  - **Inborn priors (`inbornFears`):** `defence.innateThreats` (`0.5`), `reflexes.innateHurts` (`0.8`), `medulla.innateBadFoods` (`0.8`). Unmet `kind:*` cues initialise at `0.5 × similarity × nearestKnown` via physical traits (`alike.ts`, `amygdala.spread`).
- **Outcomes (`playerOutcomes`):** Health loss (`feltSize = sqrt(lost / 20)`: `1 HP → 0.22`, `5 HP → 0.5`, `20 HP → 1`), death (`1.0`, full-step learning), gut illness onset (`0.5 × sickness`), and non-danger need drops `>= 0.1/tick` (good). Excludes `selfCaused`, `OWN_DOING` (`fall`, `fly_into_wall`, `drown`, `starve`), single-hit player accidents (`createPlayerHits`), and hippocampal replay; publishes `ws.setSurprise("harm", ...)`.
- **Rescorla–Wagner learning (`learn.ts`, `presence.ts`):** Cues from the last `5 s` split `outcome − combinedPrediction` (`amygdala.surprise`) by salience share (pointed-at cue takes `1.0`, bystanders `0.25`; non-pointed bystander shares divide by `1 + 0.5 × met` latent inhibition). Learning rate scales `0.3×..1.0×` with outcome size and multiplies by cingulate `rateScale` (`cingulate.readers.learning`). `harm` never erases directly; harmless `>= 20 s` exposures increment `safe[area]` (`+10%` toward `1`, `amygdala.safeHere`), whereas neutral cues present alongside feared cues (`>= 0.2`) without harm move negative (`-0.5..0`) as conditioned safety inhibitors.

### Signals and gated readers (`amygdala.readers`, `KNOWN_HARM = 0.12`)

Publishes `fear` (max local cue harm minus safety inhibitors, `0..1`), `appeal` (max cue good, `0..1`), `matters` (`max(fear, appeal)`), `attended.harm`, and per-threat `harm`.

| Reader (`amygdala.readers.<key>`) | Active (`> 0`) | Fallback at `0` (or `--regions` without `amygdala`) |
|---|---|---|
| `defence` | Threat `danger` & learned threat status (`harm >= 0.12` or innate) | `threats.json` (`beatable`, `shoots`, `kills` always stay in `threats.json`) |
| `wary` | Feared `area` or `sign` sets unseen `possible` danger | Bad memory within `24` blocks |
| `alarm` | Adds `0.5 × fear` (`FEAR_ALARM`) to `noradrenaline` needs | No pre-harm fear alarm |
| `memory` | Stamps memory strength with `max(alarm, matters)` | `alarm` alone |
| `thalamus` | Boosts item priority by `+0.6 × harm` | `0` |
| `stress` | Feeds `fear` into hypothalamic `stress` load | `0` |
| `focus` | Feeds `appeal` (`promising`) into `acetylcholine` | `0` |
| `blocks` | Harmful blocks = `innateHurts` ∪ (`block:*` `harm >= 0.12`) | `hurts.json` (`pain.ts`) |
| `foods` | Bad foods = `innateBadFoods` ∪ (`food:*` `harm >= 0.12`) | `bad-foods.json` (`gut.ts`) |

Hard survival reflexes (`in_lava_or_fire`, `drowning`, `last_stand`, `buried`, `falling_right`) and hard medulla limits never read `amygdala`. On first boot, `moveOldLearning` backs up legacy `threats.json`/`hurts.json`/`bad-foods.json` into `data/<bot>/before-amygdala/` and seeds `associations.json`.

- **Settings (`amygdala` in `bots.json`):** `learn`, `surprise`, `safeHere`, `spread`, `signs`, and all 9 `readers` (default `1`).
- **Checks:** `pnpm amygdala-check`, `pnpm shadow-check [minutes]`, `pnpm shadow-report <log>`, and `AMYGDALA` in `pnpm brain-report`.

---

## The cerebellum: what each movement comes to

`createCerebellumRegion` (`packages/region-cerebellum/`, `packages/minecraft-brain/src/cerebellum.ts`, `cerebellum-readers.ts`; `bots.json` block `cerebellum`) runs right after `reflex`, learning forward models in `data/<bot>/models.json` from signed prediction errors without choosing, blocking, or starting actions.

### Movements, hierarchical keys, and error learning

- **Inputs (`movements.ts`, `watched()`, `SkillEvent`s):**
  - Kinds: `primitive` (`hit`, `break_block`, ...), `journey` (`goTo`, `follow`, `awayFrom`), `pace` (`walk`, `swim`, `dash` stretches `>= 3` blocks & `>= 1 s`), `skill` (`eat`, `attack`, ...), and hippocampal `timing` (`leadsTo` delays).
  - Hierarchical physical keys (specific → general, all updated together; `predict.ts` falls back until `seen >= trusted` = `5` runs):
    - Hands/head: `<targetBlock>|<tool>` → `<targetBlock>` → `any`
    - Legs: `<block>|<stance>` → `<surfaceKind>|<stance>` → `any`
    - Travel: `<gait>|<block>|<slope>` → `<gait>|<surfaceKind>|<slope>` → `<gait>` → `any`
    - Whole skill: `any`.
  - Measures (`MEASURE_BOUNDS`: `seconds` in `[0, 600]`, `secondsPerBlock` in `[0.05, 20]`): `seconds` (finished primitives/skills/timings), `secondsPerBlock` (stretches/journeys), `recoveries` (journeys), `moved` (leg primitives), plus observed `changes` frequencies (`>= 0.9` = `expectedAt`).
  - **Exclusions:** Interrupted, reflex-cut-short, abandoned/timed-out, or health-losing runs teach nothing (already-completed stretches before a journey interruption still teach `pace`; failed primitives update change frequencies but not `seconds`).
- **Update rule (`learn.ts`):** `error = actual − predicted`; `value += rate × error` and `spread += rate × (|error| − spread)` where `rate = max(settledRate, 1 / seen)` (`settledRate = 0.1`, scaled by cingulate `rateScale`). Unused > `1` game day (`20 min`), `seen` halves every `3` game days (`60 min`) so tool/body changes relearn rapidly.

### Readers and `mismatch` (`playerCerebellum`, `toward` interpolation)

| Reader (`cerebellum.<key>`) | Active (`1`) | Fixed rule (`0` or `--regions` without `cerebellum`) |
|---|---|---|
| `estimates` | Journey ETA = `distance × learnedPace(startGround)` | `distance / fixedGaitSpeed` |
| `late` | `late: true` past `Σ stretchLearnedTime + 3·spread` (min `4 s`) | Past `2 × estimate` |
| `pace` | Scales stumble-check distance allowance by `clamp(fixedPace / learnedPace, 0.5, 1.5)` | `0.5` blocks per `1.5 s` |
| `giveUp` | Serotonin give-up base = `clamp(usualTime + 3·spread, 30 s, 6 min)` | `2 min` for all skills |
| `mismatch` | Publishes `mismatch` (`0..1`: `0` at `<= 1` spread, `0.5` at `3` spreads `LARGE_MISMATCH`, `1` at `5` spreads, min spread `0.1 × predicted`, decaying in `1 s`; missing expected changes cap `< 0.5`; specific-situation models & lagging journeys `status().behind` only) | `0` (`mismatch` read by `acetylcholine`, `noradrenaline` `+0.2` alarm at `>= 0.5`, `cingulate`, and `striatum` habit yield at `>= 0.5`) |
| `expectations` | Fills empty `expects` with `>= 90%` changes; overrides written `expects` in specific situations when a written change occurs `< 50%` | Static `expects` list |
| `timing` | Marks hippocampal `leadsTo` threat `"due"` from `delay − 3·spread − 2 s` to `delay + 3·spread`, promoting visible reachable threats to `coming` in `defence` | Never `due` |

- **Settings (`cerebellum` in `bots.json`):** `learn` (`1`), `trusted` (`5`), `settledRate` (`0.1`), `forgetAfterMs` (`1,200,000`), `forgetHalfLifeMs` (`3,600,000`), `expectedAt` (`0.9`), and reader strengths `estimates`, `late`, `pace`, `giveUp`, `mismatch`, `expectations`, `timing` (all `1`).
- **Checks:** `pnpm cerebellum-check`, `pnpm cerebellum-shadow [minutes]`, `pnpm cerebellum-report <log> [models.json]`, and `CEREBELLUM` in `pnpm brain-report`.

---

## The insula: how the bot feels

`createInsulaRegion` (`packages/region-insula/`, `packages/minecraft-brain/src/insula.ts`; `bots.json` block `insula`) runs after `hypothalamus` and `amygdala` and before `thalamus`, restating existing bodily/affective signals into `ws.feeling` with no proposals and no model calls.

### Interoceptive state (`ws.feeling`)

- **Six named feelings (`FEELINGS` in `packages/minecraft-brain/src/insula.ts`):**

  | Feeling word | Source signal / fallback |
  |---|---|
  | `hungry` | `medulla`'s `hunger` (fallback `1 − self.food / 20`) |
  | `hurting` | `max(hurt, 0.5 × sore)` (fallback `1 − self.health / 20`) |
  | `sick` | `medulla`'s `sick` |
  | `short of breath` | `medulla`'s `air` (fallback `1 − self.air / 20`) |
  | `afraid` | `amygdala`'s `fear` |
  | `tense` | `max(stress, (arousal − 0.7) / 0.3)` |

  Hysteresis (`felt.ts`): a feeling enters at `>= 0.25` and clears below `0.15`, sorted strongest first.
- **`comfort` (`0..1`):** `clamp(1 − strongest − 0.25 × sumOfRest, 0, 1)`.
- **`mood` (`-1..1`, `mood.ts`):** 5-minute exponential average blending `0.5 × recentredComfort` and `0.5 × ws.surprises.reward`.
- **`uneasy` (`{ level, about }`, `unease.ts`):** Monitors raw `health`, `food`, and `breath` (`0..1`). A 30 s shift exceeding the 5-min drift by `> 0.08` (`MARGIN`, full `1` at `+0.28`) with no known cause in `playerExplains` (visible/attributed hit `<= 3 s`, fall/fire/buried/drowning/starving/poison/wither/healing for `health`; hunger effect or `eat`/`consume` `<= 5 s` / saturation for `food`; water/inBlock/recovery for `breath`) raises `uneasy` (read by `cingulate`).
- **`line` (`line.ts`):** `"a little <word>"` (`< 0.45`), `"<word>"` (`0.45..0.7`), `"very <word>"` (`>= 0.7`), `"at ease"` when empty, plus `"in low spirits"` / `"in good spirits"` when `|mood| > 0.3`, and `"uneasy"`.
- **Thalamic dressing (`insula.tell`):** `0` = raw numbers only; `0.5` (default) = both `self.feels` (`"Feels: ..."`) and numbers; `1` = `self.feels` alone, stripping `RESTATED` (`health`, `food`, `air`, `healing`) and numeric drives from decider views.
- **Settings (`insula` in `bots.json`):** `feeling` (`1`), `uneasy` (`1`), `mood` (`1`), `tell` (`0.5`).
- **Checks:** `pnpm monitor-check [line feeling]`; `INSULA` in `pnpm brain-report`.

---

## The cingulate: is there trouble, and is more effort worth it

`createCingulateRegion` (`packages/region-cingulate/`, `packages/minecraft-brain/src/cingulate.ts`; `bots.json` block `cingulate`) runs after `cerebellum`, `sensory`, `motor`, and `insula` and before `instinct`, publishing `ws.trouble` and signal `inward`.

### Trouble deduplication, expected value of control, and verdicts

- **Ten trouble sources (`troubleSources` + `leave`):** `conflict` (running skill/target), `mismatch` (running skill/target), `unexpected` (surprise ids/kinds), `stuck step` (running skill/target), `bad surprise` (general), `hurt` (fresh upward jumps in `hurt`, `tau = 3.3 s`, `"body"`), `uneasy` (`"body"`), `replan` (general), `stuck` (running skill/target), and `slow progress` (`leave`, running activity). Sources rising within `1 s` on overlapping `about` targets merge as **faces** of one `TroubleEvent` (`strength = max(faces)`); overall `level = 1 − Π(1 − event.strength)`.
- **Expected value of control (`control.ts`):**
  `control = clamp(trouble × stake × chance − cost, 0, 1)`
  - `stake`: `max(max_n(pressing_n × min(1, weight_n)), goal.priority, max(0, scorebook.expected))`, reduced up to `−20%` by negative `ws.feeling.mood` (`cingulate.mood`).
  - `chance`: `0.3 + 0.7 × max(conflict, 1 − min(1, runs / 5), unfamiliar)`, multiplied by `0.2×` when a hard reflex (`reflex >= 1`) or strong upkeep urge (`urge >= 0.5`) is already handling it.
  - `cost`: `0.6 × (callsPerMin / callBudget)³ + 0.2 × max(0, 1 − 2·arousal) + 0.2 × max(0, 2·stress − 1)`. The planner spends 15 units per plan or review against a default budget of 200 units per minute. Routine instinct calls are excluded.
- **Verdict (`verdictOf`):** `"carry on"` if `callsPerMin >= callBudget`; else `"try harder"` if `control >= 0.5` (`TRY_HARDER_AT`); else `"leave it"` if `leave >= 0.8` or (`trouble >= 0.4` for `15 s` with `control < 0.1`); else `"carry on"`.
- **Foraging `leave` (`leave.ts`):** After `20 s` on a non-rest activity (excludes `asleep` and `parts.length == 0` `idle`), compares current progress rate (`reward + 0.5·steps + 0.02·blocks`/min) against the 10-minute background average; `> 30%` below background ramps `leave` to `1` (`80%` below) over `60 s`.
- **Environmental volatility (`changeable.ts`):** Compares 2-minute vs 30-minute surprise rate across `dopamine` (`surprise`), `cerebellum` (`mismatch`), `sensory` (`unexpected`), and `amygdala` (`ws.surprises.harm`); rises above `1.5×` baseline (`+0.2`/min).
- **Looking inward (`inward.ts`, `cingulate.inward > 0`):** Sets signal `inward = 1` (and stamps `ws.trouble.inward`) whenever `quiet == 1`, `trouble < 0.1` (`INWARD_UNDER`), and `verdict == "carry on"`. Triggers `hippocampus` consolidation/replay and one background `Planner.review` per spell (`>= 10 min` apart, `REVIEW_EVERY_MS`, updating `notes.json` over `notableMemories` of the last 20-min game day + `ws.feeling.line`).

### Eight gated readers (`cingulate.readers`, default `1`)

| Reader | Active (`> 0`) | Fallback at `0` |
|---|---|---|
| `planner` | Wakes `prefrontal` when `verdict == "try harder"` and `control > 0.7` (`WAKE_ABOVE`, `>= 5 s` gap) with `troubleNote`; queues `trouble >= 0.4` (`<= 30 s`, `TOLD_WITHIN_MS`) for next scheduled plan (`replan` wake always stays active) | Direct wake on `replan`, `burst`, `stuckStep`, or `strongSurprise` |
| `gate` | Opens `reticular` decider rate gate to `1` while `control >= 0.5` | Direct read of `conflict` |
| `view` | Enlarges `ws.view("instinct")` budget up to `1 + 0.3 × control` (`VIEW_GROWS`) | Fixed `1500` limit |
| `focus` | Single `control` input to `acetylcholine` | Separate `near_tie`, `mismatch`, and `unexpected` inputs |
| `alarm` | Adds `0.2 × control` (`CONTROL_ALARM`) to `noradrenaline` needs | Large `mismatch` (`>= 0.5`) adds `0.2 × mismatch` |
| `patience` | Shortens serotonin give-up limit by up to `50%` (`LEAVE_SHORTENS × leave`); `"leave it"` abandons non-rest skills after `15 s` without progress (`"not worth more effort"`) | Patience clock alone |
| `habit` | `striatum` habits yield when `trouble >= 0.3` (`HABIT_YIELDS_AT`, alongside `mismatch`) | No trouble check |
| `learning` | Scales `dopamine` step, `cerebellum` `settledRate`, and `amygdala` rate by `rateScale` (`0.5 + changeable` within package bounds) | Fixed configured rates |

- **Settings (`cingulate` in `bots.json`):** `gather`, `control`, `leave`, `changeable`, `mood`, `inward` (all `1`), `callBudget` (`200`), and `readers` (all `1`; `SHADOW_CINGULATE` sets `inward` and `readers` to `0`).
- **Checks:** `pnpm monitor-check` (`one`, `worth`, `spent`, `harm`, `feeling`, `leave`, `changeable`, `inward`, `shadow`, `switched`); `CINGULATE` in `pnpm brain-report`.

---

## The neocortex: one design for every deciding part

Every cortical region implements one 5-port `Area` interface (`packages/neocortex/src/area.ts`) wired through `ws.cortex` (`areaRegions` in `area-region.ts`) along `LADDER = ["sensory", "instinct", "motor", "prefrontal"]`. Background areas (`everyMs > 0`) emit a companion `-hold` region (`prefrontal-hold`) that checks the goal each tick and republishes changes without model calls to keep downward `feedback` (`ws.goal`) and thalamic `ask` (`goal.detail`) current.

| Area | Layer & cadence | `input` | `feedback` in | `up` out | `action` out | `ask` out |
|---|---|---|---|---|---|---|
| `sensory` | `0`, awake or entering pause | `ws.view("sensory")` (whole) | `goal.expect` | `{ unexpected: Surprise[] }` | — | — |
| `instinct` | `1`, every tick | `ws.view("instinct")` + `withNeeds(ws.needs)` | `{ goal, step? }` | — | Top Jev/Echo proposals | — |
| `motor` | `1`, active step or input change | `ws.state` (full) | `goal`, `stepsDone` | `{ as, step, stuck? }` | Step skill at `<= 0.8` | — |
| `prefrontal` | `2`, event or heartbeat (`prefrontal-hold` on goal change) | `ws.view("prefrontal")` | — (top) | — | None (`ws.setGoal` only) | `goal.detail` |

### Checkable steps, conditions, and hold-backs

- **Condition grammar (`packages/minecraft-brain/src/conditions.ts`, `createConditions`):** `carrying <count> <item>` (supporting both exact items and Survival families `log`, `planks`, `pickaxe`/`axe`/`sword`/`shovel`/`hoe`, `bed`, `coal`, `cooked_food`, `raw_food`, `armor`), `within <blocks> of <pos:x,y,z | base | knownPlace | kind>`, `need <name|kind> below <0..1>` (`0` = met, `1` = desperate), `time is day`, `time is night`, `sees <kind>` (including `tree`, `ore`, `bed`, `furnace`, `hearth`, `chest`), and `not <condition>`. Unparseable strings return `null` (`unread` in trace, falling back to planner-judged text steps).
- **Motor area (`packages/region-motor/src/motor-area.ts`, `step-run.ts`):** Inspects `goal.specs[goal.stepsDone]`:
  - Checkable `doneWhen` + valid `skill`: proposes `skill` at `min(0.8, cortex.motor × goal.priority × plannerWeight)` (`up.as = "skill"`). Calls `ws.finishStep()` the tick `doneWhen` holds (`1` step/tick).
  - Checkable `doneWhen`, no skill: passes `{ index, text }` as `feedback.step` to `instinct` (`up.as = "focus"`).
  - Uncheckable/missing `doneWhen`: passes `goal` unchanged (`up.as = "words"`); `prefrontal` advances `stepsDone` only past uncheckable steps (`stepsDoneAfter`).
  - **Stuck detection & backoff:** Reports `up.stuck = { step, text, why, at }` (re-reporting no sooner than `30 s`, `REPORT_AGAIN_MS`) when `giveUpWhen` holds, the skill fails `3` times (`MOST_FAILS`, including reflex cut-shorts), ends within `1 s` `5` times running without finishing the step (`MOST_ENDS` — backed off exponentially `0.5 → 1 → 2 → 4 → 8 s` via `retryWait`), runs `> 3×` cerebellar `usualMs` (`30 s` if unlearned; `idle` is exempt), or cannot start for `3× usualMs`. Zeroed while `planner_offline` (except `NORADRENALINE`'s own `RETREAT_GOAL`) or `upper_paused`.
- **Graded `holdBack` (`cortex.holdBack`):** `{ name, of?, strength, until? }` (`until: "step"` or seconds; preserved across replans by `heldOver`). Scales soft reflex gain by `1 − 0.7 × brainstem.holdBack × strength`.

### The goal channel and goal stack (`packages/basal-ganglia/src/goal-channel.ts`)

Every `ws.setGoal` offer passes through five rules in order:
1. A **protected** standing goal with a checkable `doneWhen` (`RETREAT_GOAL`: priority `1`, `doneWhen: "need safety below 0.5"`, max `10 min`; planner goals cannot set `protected`) blocks replacements (`goalKept` logged).
2. A finished standing goal (all steps done or `doneWhen` true) yields to any offer.
3. The same `setBy` region may always revise its own standing goal.
4. Otherwise `offer.priority >= standing.priority − (1 − cortex.goalGate)`.
5. **Goal stack (`cortex.stack > 0`):** Winning offers with `under: true` (detours) or `protected: true` from another region push the standing goal onto `ws.goals` (depth `1 + 2 × cortex.stack` = up to `3` goals, timeout `10 min × cortex.stack` at `1`). Offering the set-aside goal's text without `under` pops and resumes it; finishing/expiring the top goal automatically resumes the goal underneath; plain replacement drops set-aside goals. Paused goals do not enforce their own `holdBack`/`expect` directly (prospective `watchFor`/`ifThen` is handled by `frontopolar`).

```
 a goal wins the channel (rules 1 to 4)
      │
      ├─ it says `under`, or it is protected and from another region (RETREAT_GOAL)
      │      └─► standing goal is SET ASIDE on ws.goals (steps, stepsDone, holdBack preserved)
      ├─ it matches the set-aside goal's text without `under`
      │      └─► standing goal is dropped; set-aside goal COMES BACK as it was
      └─ anything else ─► replaces standing goal, and set-aside goals are DROPPED

 every tick: standing goal finished (doneWhen true, all steps done, or protected >= 10 min)
             ─► set-aside goal underneath COMES BACK; goals set aside > 10 min × stack ─► DROPPED
```

### Sensory area (`packages/region-sensory/src/sensory-area.ts`, `surprise.ts`)

Compares `ws.view("sensory")` against 5 s visual memory (`MOMENT_MS`), hippocampal cell/band regularities (`USUAL_SHARE = 0.6`, `known = 1 − 0.5^(looks / 4)` after `>= 3` looks), and up to 3 `goal.expect` rules:
- `new` (`0.6 × areaKnown`), `missing` (`0.8 × share × cellKnown` after `2 s` in cell), `changed` (`0.5` for first-ever change not targeted by `ws.current`), `expectation` (`1.0` when `when` holds and `what` is false).
- Holds surprises for `3 s` (`HOLD_MS`), publishes `unexpected = cortex.sensory × maxSize`, marks items fresh in `thalamus`, feeds `acetylcholine` (deducting recent `orienting` within `1.5 s` so one sudden event is not double-counted), records `>= 0.7` (`STRONG_SURPRISE`) in `hippocampus`, and feeds `cingulate` / `prefrontal` waking. Distinct from `novelty` (global rarity reward), `orienting` (raw physical suddenness), `unfamiliar` (low cell visits), `mismatch` (self-movement error), and `burst` (closed-channel news).

### Working-memory notes and self-saved routines (`chunks.ts`)

- **Notes (`packages/region-prefrontal/src/notes.ts`, `data/<bot>/notes.json`, `cortex.notes`):** Up to `5` `{ key, text }` notes shown on every `PlanRequest`, updated/dropped (`dropNotes`) by accepted plans or `inward` reviews (ignored if `goalGate` rejects the plan), and auto-expired after `3` consecutive unkept plans.
- **Self-saved skills (`packages/region-motor/src/chunks.ts`, `apps/run-bot/src/learned-skills.ts`, `cortex.chunks`):** Tracks `2..8` consecutive `done` non-`BODY_REGIONS` skill runs (`targetAsKind` generalises entities/blocks to `nearest:<kind>`, rejecting bare coordinates or players) that complete a checkable `doneWhen` step (`data/<bot>/chains.json`). At `3` completions (`TIMES_TO_CHUNK`), `Planner.nameRoutine` names the routine (fallback `<a>_then_<b>`), saving it to `data/<bot>/learned-skills.json` and registering it live via `createChainSkill` (`aimNow`, `2 s` inter-link settle). Each completion checks `doneWhen`; `3` consecutive failures (`RETIRE_AFTER`) mark it `retired` and remove it from `menuSkills`.

### Prefrontal worth, plan check, and ability veto (`packages/region-prefrontal/`)

```
            ┌──────────── what the bot has learned ────────────┐
            ▼                                                  ▼
   the situation ──► PLANNER ──► plan ──► the plan check ──► the goal channel ──► ws.goal
   (+ worth lines)      ▲                  │ poor: once more      (rule 5: set aside     │ hold-backs on
                        └──────────────────┘                       or replace)           ▼ abilities
                                                                              basal ganglia: `held-back`
```

```
 scorebook (dopamine) ─┐                                    ┌─► trace `worth`
 associations (amygdala)├─► sources ─► worth.ts ─► lines ───┤
 models (cerebellum)  ─┘     (plain)                        └─► cortex.worth × the caps ─► the situation,
                                                                 under "What you have learned:"
                                       check.ts ─► verdicts ─► trace `check`
                                          ▲            │
                              the plan's steps         └─► poor at cortex.check's limits?
                              (after the planner            ─► asked once more, told which step and why
                               answers)                     ─► the second answer is set, whatever it is

 motor area ─► how each step ended (finished, stuck) ─► the record of steps ─► one more source (check on)
```

- **Experience summary (`worth.ts`, `cortex.worth`):** Compiles up to `8` lines / `600` chars (`639` chars with header `"What you have learned:"`, scaled by `cortex.worth`, outside the thalamus JSON cap) from trusted `scorebook` runs (`>= cerebellum.trusted`), `amygdala` associations (`sure >= 0.5`), `cerebellum` durations, and `>= 2` consecutive unfinished runs at a target, instructing Claude (`CORTEX_ROLE.worth`) that lived experience overrides generic priors.
- **Plan check (`check.ts`, `steps.json`, `cortex.check`):** Evaluates each skill step using `steps.json` (`(finished + 1) / (ended + 2)` per `(skill, targetKind)`), `scorebook` fallback, consecutive target failures (`1 / (n + 1)`), amygdala target `harm`, already-true step-1 `giveUpWhen`, and `mapRoutes.wayTo` harmed cells. If poor (`chance < 1/3` or feared `harm` at `cortex.check = 1`; `< 1/6` or `harm >= 0.65` at `0.5`), rejects once and re-queries with `sentBackNote` (costs `15` calls; skipped for repeated identical `complaintOf`, protected standing goals, danger wakes at `alarm >= 0.5`, text-only plans, or `> 30 s` first calls).
- **Ability veto (`held-back` basal-ganglia term, `cortex.veto`):** Up to `2` `goal.holdBack` entries (`MOST_VETOES`) naming a menu ability (optionally `of: "<kind>"`) multiply `instinct`, `striatum`, and `motor` candidate scores by `1 − cortex.veto × strength × (1 − desperate)` (never touching reflexes or medulla urges).
- **Settings (`cortex` in `bots.json`):** `motor`, `conditions`, `holdBack`, `goalGate`, `sensory`, `notes`, `chunks` (default `1`), and `worth`, `check`, `stack`, `veto`, `situation` (default `0`; `Player` in `bots.json` sets `worth: 1, check: 1, stack: 1, veto: 0, situation: 1`). `cortex.situation > 0` expands `describeSituation` with target ids, blocks, players, sounds, and uncapped thalamic view items.
- **Checks:** `pnpm replay-cortex <logs>`, `pnpm cortex-check` (`plan`, `stuck`, `staystill`, `retreat`, `surprise`, `skill`, `skilljev`, `notes`, `veto`, `stack`, `check`, `worth`, `cost`, `claude`); `CORTEX` and `PREFRONTAL` in `pnpm brain-report`.

---

## The frontopolar cortex: paused branches, alternatives and arbitration

`createFrontopolarRegion` (`packages/region-frontopolar/`, `packages/minecraft-brain/src/frontopolar.ts`; `bots.json` block `frontopolar`) runs inside every tick at `layer: 1` with no model calls, writing `ws.frontopolar` and signals `explore` and `deliberate`:

- **Cognitive branching timekeeper (`branch.ts`, `frontopolar.branch`, `readers.stack`):**
  - Prunes non-protected set-aside goals on `ws.goals` whose `doneWhen` (or step count) became true while paused (`ws.dropAside`, logged in `goalEvents`).
  - Tracks non-protected detours sitting above a waiting main goal: past `DETOUR_BUDGET_MS × (0.5 + standing.priority) / max(0.25, waiting.priority)` (`90 s` base) without step progress, `overrun` ramps `0 → 1` over `60 s` (`OVERRUN_RAMP_MS`), waking `prefrontal` at `OVERRUN_WAKE = 0.6` (`>= 10 s` gap, `FRONTOPOLAR_WAKE_GAP_MS`) and calling `ws.clearGoal()` at `overrun >= 1` so the main goal resumes. Protected retreats never overrun.
- **Prospective memory across paused branches (`prospective.ts`, `frontopolar.prospective`, `readers.colliculus`, `readers.loaded`):** During non-protected detours, keeps up to `4` (`MAX_PROSPECTIVE_WATCH`) paused-goal `watchFor` kinds active in `colliculus` and `thalamus`, holds spotted `ProspectiveCue`s for `8 s` (`PROSPECTIVE_HOLD_MS`), and proposes paused non-startle `ifThen` skills on fresh cues at cortical urgency `min(0.9, 0.72 × prospective × readers.loaded)` (`PROSPECTIVE_GAP_MS = 5 s`), yielding to layer-0 reflexes/urges via `body-first`. Silent during protected emergencies.
- **Counterfactual alternatives (`alternative.ts`, `frontopolar.alternative`, `readers.planner`, `readers.search`):** After `12 s` (`EXPLORE_AFTER_MS`) on a non-protected course, compares current worth against resumable paused branches and `scorebook` skills (`>= 3` runs). Excess advantage above `0.2` (`ADVANTAGE_MARGIN`, span `0.45`, `tau = 5 s`) drives signal `explore` (`0..1`), feeding `noradrenaline` `search` and waking `prefrontal` at `EXPLORE_WAKE = 0.65`.
- **Model-based vs habit arbitration (`arbitrate.ts`, `frontopolar.arbitrate`, `readers.habit`):** Updates rolling `plan` and `habit` reliabilities (`resting = 0.6`, `alpha = 0.28`, `3 min` drift) plus `0.35 × surprise` into `deliberate = clamp((plan − habit + 0.35·surprise) / 0.55, 0, 1)`. When `readers.habit × deliberate >= 0.55` (`DELIBERATE_YIELDS_AT`), `createPlayerStriatum` yields habitual control to fresh deliberation.
- **Settings (`frontopolar` in `bots.json`):** `branch`, `prospective`, `alternative`, `arbitrate`, and `readers: { stack, planner, colliculus, loaded, habit, search }` (all `1`; `SHADOW_FRONTOPOLAR` sets all `readers` to `0`). Summarised under `FRONTOPOLAR` in `pnpm brain-report`.

---

## Language and the social brain: Broca–Wernicke, oxytocin, and the TPJ

Three every-tick, model-free regions (`packages/region-language/`, `packages/neuromodulators/src/oxytocin/`, `packages/region-tpj/`, translators `packages/minecraft-brain/src/{language,tpj,needs}.ts`, and `packages/minecraft/src/skills/social.ts`) support dual-stream language, partner-specific bonding, Theory of Mind, joint attention, and dyadic shared goals (see [docs/learning/brain-regions/15-language-areas.md](learning/brain-regions/15-language-areas.md) and [docs/learning/brain-regions/14-temporoparietal-junction.md](learning/brain-regions/14-temporoparietal-junction.md)).

### Language areas (`language`, `layer: 1`, `ws.language`, `data/<bot>/lexicon.json`)

`createLanguageRegion` runs right before `tpj` inside every tick, writing `ws.language` and sharing signals `comprehension` and `inner_speech`:
- **Wernicke comprehension (`wernicke.ts`, `language.wernicke`):** Parses both natural player chat and compact peer speech heard within `<= 24` blocks earshot (`EARSHOT_BLOCKS = 24`, `COMPREHENSION_WINDOW_MS = 12 s`) into `MeaningFrame`s (`speechAct` in `warn | request | offer | direct | inform | greet | affirm | negate`, `words`, `referent`, `targetId`, `direction`, `confidence`), resolving deictic speaker `pointingAt` first and falling back to learned `lexicon.resolve(word)` displaced reference (`confidence >= 0.45`) or core referents; publishes `comprehension` (`0..1`).
- **Cross-situational grounding (`lexicon.ts`, `data/<bot>/lexicon.json`, `language.grounding`):** `createGroundedLexicon` tracks `{ word, referent, uses, lastUsedAt, associations, confidence }`. When content tokens co-occur with a perceived `pointingAtKind` or `sharedKind`, Hebbian counts update `associations[kind]` and promote the modal referent (`confidence = best / total`), expanding developmental `maxWords` from `2` (`< 5` grounded words) to `3` (`5..14`) and `4` (`15+`).
- **Broca speech & turn-taking (`broca.ts`, `language.broca`, `readers.broca`):** Proposes head-channel `speak` (`1–4` grounded words via `lexicon.wordFor(kind)`) **only when `peersInEarshot > 0` (`<= 24` blocks)**: urgent hostile warnings (`"danger <kind> <dir>"`, `0.78`, `WARN_COOLDOWN_MS = 4 s`), conversational turn replies (`request`/`warn`/`direct`/`greet`) after `TURN_GAP_MIN_MS = 250 ms` within `TURN_WINDOW_MS = 6 s` (`0.64`), and need/surplus/watched callouts (`0.54`, `SPEECH_COOLDOWN_MS = 12 s`), staying silent while asleep or fleeing unless issuing an urgent warning.
- **Silent inner speech (`inner-speech.ts`, `language.innerSpeech`):** Refreshes a silent `1–4` word phonological-loop phrase on `ws.language.innerSpeech` (`INNER_SPEECH_REFRESH_MS = 2 s`, `INNER_SPEECH_HOLD_MS = 6 s`) from active `ws.goal` steps, partner requests, or `ws.frontopolar.watchFor` even when alone (`peersInEarshot === 0`), publishing `inner_speech` (`0..1`).
- **Workspace readers & settings (`language` in `bots.json`):** `tpj` reads `ws.language.comprehended` for `jointGoal`; `colliculus` adds `ws.language.latest.referent` to watched targets (`readers.colliculus`); `acetylcholine` adds `comprehension` and `inner_speech` boosts (`readers.focus`); `thalamus` attaches `withLanguage` (`readers.thalamus`); `prefrontal` wakes on partner `warn`/`request`/`direct` (`LANGUAGE_WAKE_GAP_MS = 8 s`, `readers.planner`). `DEFAULT_LANGUAGE` sets all dials to `1`; `SHADOW_LANGUAGE` zeroes `readers`; `NO_LANGUAGE` zeroes all modules.

### Parochial partner bonding (`oxytocin`, `data/<bot>/bonds.json`)

- **`BondStore` (`bonds.ts`):** Tracks per-individual `{ trust, familiarity, reciprocity, lastSeen }`, initialising strangers at `strangerTrust = 0.25`:
  - Close co-presence (`<= 12` blocks) raises `trust` at `hearthRate = 0.08`/min, multiplied `2.5×` at a lit hearth (`campfire` / `soul_campfire` `<= 6` blocks or night `blockLight >= 12`) and `1.6×` during gaze/hearth synchrony; unseen bonds drift back toward `strangerTrust` at `decayPerHour = 0.05`/hr.
  - Discrete `SocialAct`s (`playerOxytocinMoment`): completing `share_food` (`"shared"`), hearing `"share food/meat/bread"` within `6` blocks (`"received"`, `+shareBoost = 0.2`), `"helped"` (`+helpBoost = 0.25`), and player attack (`"betrayed"`, `−betrayalDrop = 0.4`).
- **Signals & effects (`oxytocin-region.ts`, `effects.ts`):** Smooths `oxytocin` (`resting = 0.2`, `timeConstantSeconds = 10`) toward `resting + (1 − resting)·(0.7·relief + 0.3·synchrony)` and publishes `synchrony = min(1, syncPeers × (atHearth ? 0.45 : 0.3))`.
  - `socialReliefOf(peers, atHearth)` (`1.45×` at a lit hearth) relieves the dusk/night `affiliation` need.
  - `peerVigilanceFactor(trust, oxytocin)` scales vigilance down to `0.35×` for trusted campmates (`trust >= 0.4`) and up to `1.25×` for distrusted rivals (`trust < 0.2`).

### Temporoparietal junction (`tpj`, `ws.social`)

- **Joint attention, distress empathy & developmental annealing (`joint-attention.ts`, `tpj.ts`, `needs.ts`):** Computes `PeerView[]` (`lookingAt`, `holding`, `trust`, `familiarity`, `distress`, `novice`, `sharedTarget`), sets signals `joint_attention` and `care_demand`, and proposes head-channel `look_at` (`0.48 × tpj.jointAttention`, boosted `1.35×` when paired with speech and up to `1.45×` during juvenile `imitationGain` when `developmentalMaturityOf(runs, recipes, learnedSkills)` is near `0`). Peer `distress` is inferred strictly from vanilla protocol cues (`entityHurt` trauma decaying with `entityEat`/eating sounds, nearby threats, spoken distress, and bare-handed novices), driving the hypothalamic `care` need and prosocial dopamine when relieved.
- **Mirror-system observational motor learning & vicarious fear (`mirror-imitation.ts`, `senses.ts`, `amygdala.ts`):** `senses.peerActions` inverts visible arm-swung block breaks (`harvest`), placements (`place_fixture` / `place_block`), workstation outputs (`craft_item` / `smelt`), and kills (`attack`) into `ObservedAction`s filtered by `tpj` (`trust >= 0.3`). `createMirrorLearner` compiles recurring multi-step peer routines directly into motor `Chunks` (`chains.json` → `learned-skills.json`, counted `2×` during juvenile stage or active joint attention) while seeding untried `scorebook` social priors; `senses.peerHarms` feeds seen peer contact/mob injuries into vicarious `amygdala` conditioning (`associations.json`).
- **Language handoff & dyadic `jointGoal` (`joint-goal.ts`):** Reads comprehended `ws.language.comprehended` frames alongside speaker gaze/pointing (retaining compact `1..3` root `sanitizeRootUtterance` in `ws.social.heard` for `utteranceWindowMs = 12,000` when `language` is disabled) to form/renew `ws.social.jointGoal` (`{ partner, topic, target, since }`, held `jointGoalLeaseMs = 45,000`) with a trusted ally (`trust >= 0.4`, `<= 20` blocks) on actionable invitations (`hearth`/`fire`, `share`/`food`, `hunt`, `help`, `danger`, `gather`, `mine`, `build`) or hearth co-presence (`<= 8` blocks).
- **Thalamic dressing & embodied skills:** `withSocial` attaches `{ line, sharedTarget?, jointGoal?, heard? }` onto decider views when `tpj.readers.thalamus > 0`. Embodied skills in `skills/social.ts`:
  - `speak` (`parts: ["head"]`): speaks `1..4` grounded words via `doSpeak`.
  - `gather_at_hearth` (`parts: ["legs", "hands"]`): walks within `3` blocks of nearest lit campfire (or `<= 20`-block campmate) and faces the fire.
  - `share_food` (`parts: ["legs", "hands", "head"]`): approaches campmate within `2.5` blocks, faces them, and drops `1` safe food item (`>= 2` carried, prioritized when the peer is visibly hurt) or `1` spare duplicate tool/weapon to a visibly bare-handed campmate, uttering `"share food"` / `"share <tool>"`.
- **Settings (`oxytocin` & `tpj` in `bots.json`):** `oxytocin` (`resting`, `strangerTrust`, `hearthRate`, `shareBoost`, `helpBoost`, `betrayalDrop`, `decayPerHour`, `timeConstantSeconds`); `tpj` (`enabled: 1`, `jointAttention: 1`, `jointGoals: 1`, `utteranceWindowMs: 12000`, `jointGoalLeaseMs: 45000`, `readers: { thalamus: 1, prefrontal: 1, instinct: 1 }`; `SHADOW_TPJ` zeroes `jointAttention` and `readers`).

---

## The basal ganglia: who goes ahead

`createArbiter` (`apps/run-bot/src/brain.ts`, built on `packages/basal-ganglia`) runs independent contests for `body` (`legs`, `hands`) and `head` (`packages/minecraft-brain/src/body-channels.ts`). Proposals never mutate; urgency-`1` candidates win their channel immediately without terms, waits, or habits; ties go to lower `layer`, then declaration order.

### Scoring formula and the 12 named terms

`score = (urgency + Σ go_terms) × Π nogo_terms` (logged per candidate under `selection` in `TickLog`):

| # | Term | Kind | Applies to | Rule |
|---|---|---|---|---|
| 1 | `given-up` | gate | deciders | Drops skills still in post-abandon cooldown (`retryAfter`). |
| 2 | `standing-choice` | keep | deciders | Retains the running skill's proposal while its deciding layer is gated/silent. |
| 3 | `learned-value` | go | all | Adds `+0.2 × skillValue(benefit, cost, DA)` from `scorebook`. |
| 4 | `stay` | go | all | Adds persistence stay bonus for `ws.current` while making progress. |
| 5 | `switching` | on `stay` | all | Scales `stay` by `noradrenaline`'s `search_switching` (high search shrinks `stay`). |
| 6 | `urge-loosens-stay` | on `stay` | all | Scales `stay` by `1 − urge` so bodily upkeep is not outvoted by inertia. |
| 7 | `hold-for-want` | no-go | deciders | Scales down options that do not serve the pressing wanted need (`holdNow`). |
| 8 | `restraint` | no-go | deciders | Applies `serotonin` patience brake against costly skills (`brakeFactor`). |
| 9 | `desperate-eases-restraint` | on `restraint` | deciders | Relaxes `restraint` by up to `50%` as `desperate` rises. |
| 10 | `held-back` | no-go | `instinct`, `striatum`, `motor` | Scales goal-vetoed abilities by `1 − cortex.veto × strength × (1 − desperate)`. |
| 11 | `body-first` | no-go | deciders | When a non-`striatum` layer-0 proposal (`u`) rivals the same body parts (or `idle`), scales decider score by `1 − 0.25 × selection.bodyFirst × u`. |
| 12 | `rest-yields` | no-go | deciders & `striatum` | Scales `parts: []` (`idle`) by `1 − cortex.motor` while a `motor` step is in the contest. |

### Channels, near-tie waiting, and striatum habits

- **Channels:** A skill touching both `body` and `head` must win both contests or gets neither; `head`-only winners (`look_at`, `speak`) run concurrently via `executor.startAlongside` when `body` leaves `head` free; `parts: []` reflexes (`flinch`) bypass contests.
- **Near-tie wait (`selection.wait`):** When top two distinct actions are within `0.05 × wait` (never for layer-0 `> 0.8` or when `threat >= 1`), keeps `ws.current`, shares `conflict` (`0..1`), requests `againInMs` (`<= 300 ms`), and settles remaining ties at `300 ms` (faster layer → already running → higher go total).
- **Striatum habits (`packages/basal-ganglia/src/striatum.ts`, `packages/minecraft-brain/src/habits.ts`, `data/<bot>/habits.json`):**
  - A matching successful finish closes 15% of the gap to full strength. The Minecraft loop also rewards each five seconds of continued work with positive progress. Failures and bad surprises halve strength. Disuse has a two-hour half-life. Switching the remembered aim starts new evidence for that skill. A different entity of the same remembered kind can still match.
  - Above 0.8, the bot checks the current drive, safety, conflict, surprises, movement mismatch, trouble and the relative reliability of deliberation. It checks the plan, remaining work, recent failures and whether the resolved skill can run before pausing instinct. The executor checks again at launch. A supervision check is due every five seconds. Disagreement weakens the habit by 30%.
  - Two near-tied descriptions of the same valid operation can go straight to the scored winner when the skill, physical subject, effect and item match. The [habit audit](habit-trials.md) counts independent launches and outcomes separately from continuing an existing action.
- **Settings (`selection` in `bots.json`):** `bodyFirst` (`1`), `inHand` (`1`: a different `instinct` action that rivals the `motor` area's action in hand, urgency `u`, is scaled by `1 − 0.5 × selection.inHand × u`; term `in-hand`), `wait` (`1`), `channels` (`1`), `habits` (`1`), `habit: { blind: 0 }`.
- **Checks:** `pnpm selection-check`, `pnpm replay-selection <logs>`; `BASAL GANGLIA` in `pnpm brain-report`.

---

## The neuromodulators

Five layer-0 regions publish global chemical signals (`0..1`) configured per bot in `bots.json` (`packages/neuromodulators/`):

| Region (`bots.json` block) | Shared signals | Core equations, effects, and settings |
|---|---|---|
| **`dopamine`** (`personality`) | `dopamine`, `reward`, `surprise`, `bad_surprise`, `novelty`, `want` (+ `ws.wants`, `ws.surprises.reward`) | Pays signed need-level relief `before² − after²` (`newLife` skips respawn jumps) plus event rules (`rewards.ts`: `died` `-1`, `skill_failed` `-0.1`, `toolTierUpgraded` `+0.25` on `tools`, `recipeDiscovered` `+0.35`/recipe on `curiosity` for `tinker`, `transformDiscovered` `+0.35`/transform on `curiosity` for `smelt`, `forageSucceeded` `+0.2` on `food_stock` for `forage`, `slept_through_night` `+1` when `drives.body == 0` or `hypothalamus`/`medulla` is omitted, and `curiosity` `novelty.json` halving per encounter) minus `wastedEffort`. Updates `scorebook.json` (`expected`, `benefit`, `cost`, `skill=>need` relief) at step scaled by `focus.surpriseLearning`, `focus.eventLearning × orienting`, and cingulate `rateScale`. Tonic `dopamine` weights benefit vs cost in `learned-value`; `wanting` proposes approaching visible/remembered `scorebook` targets (`pressing × relief`). Settings: `restingDA` (`0.5`), `learningRate` (`0.1`), `noveltyBonus` (`0.5`), `wastedEffort` (`1`), `situationWorth` (`1`), `wanting` (`1`). Check: `pnpm dopamine-check`. |
| **`serotonin`** (`patience`) | `patience` | Outlook = `1 / (1 + Σ (weight × level)²)` over `ws.needs` plus residual `stress` (`patience.stress`). `patience` drops within seconds on bad outlook and recovers with `timeConstantSeconds` (`60 s`), scaling (a) `persistence` (`stay` bonus & give-up limit, reset by reward, need drop, movement, or sleep), (b) `horizon` (`planningHorizon` guidance for `prefrontal`), and (c) `brake` (`restraint` no-go term on costly skills). Settings: `resting` (`0.5`), `timeConstantSeconds` (`60`), `persistence`, `horizon`, `brake`, `stress` (all `1`). Check: `pnpm serotonin-check`. |
| **`noradrenaline`** (`noradrenaline`) | `alarm`, `alarm_jump`, `interrupt`, `planner_weight`, `planner_offline`, `search`, `search_switching`, `replan`, `rethink` | **Fast `alarm`:** floor = `max` vital need, `0.5 × fear` (`amygdala.readers.alarm`), and `0.2 × control` (`cingulate.readers.alarm`; or `0.2 × mismatch` at `>= 0.5`), plus jumps from sudden need spikes / `startle` (`alarmGain = 1`, `alarmDecaySeconds = 5`). Takes planner offline (`> 0.8` until `< 0.5`, setting protected `RETREAT_GOAL`), fires `interrupt` on jumps, stamps `hippocampus` (`memoryTag`), and accelerates tick rate (`500 ms → 150 ms`, `focus`). **Slow `search`:** (`searchResting = 0.3`, `tau = 60 s`) driven by `gettingNowhere`, `unmet`, and `frontopolar` `explore`; shrinks `stay` (`1.3 − search`, `switching`), widens Jev options above `0.6` (`widerOptions`), and sets `replan` / `rethink` (`tellPlanner`, plus `displaced` and `top` drive kind shifts). Check: `pnpm noradrenaline-check`. |
| **`acetylcholine`** (`focus`) | `focus`, `cue` | Rises on failing predictions (`surprised()`), `unfamiliar` places, `orienting` (`focus.orienting`, `5 s`), `appeal` (`amygdala.readers.focus`), `comprehension` & `inner_speech` (`language.readers.focus`), and `cingulate` `control` (or `near_tie`/`mismatch`/`unexpected` at `cingulate.readers.focus == 0`); lowest asleep. Controls (a) `sensesVsMemory` (`chests.json` trusted only while `trustOf(age, trustHalfLifeMinutes=10) > focus`), (b) `attention` (`5..15` nearby budget & recalled memory count, plus thalamic `shape`), (c) `memoryWrite` initial strength, (d) `consolidation` (`factSupport = 3` at rest), (e) `cuePulse` proposals for `goal.watchFor`, and (f) `surpriseLearning` / `eventLearning`. Check: `pnpm acetylcholine-check`. |
| **`oxytocin`** (`oxytocin`) | `oxytocin`, `synchrony` | Updates dyadic `{ trust, familiarity, reciprocity, lastSeen }` in `data/<bot>/bonds.json`, relieves `affiliation` (`socialReliefOf`), and modulates parochial vigilance (`peerVigilanceFactor`; see "Language and the social brain"). |

Run all four core neuromodulator suites offline via `pnpm neuro-check`.

---

## Common changes

| Goal | Where to edit |
|---|---|
| Tune bot temperament or toggle features | Use [character traits](character-traits.md) in `bots.json`. Explicit region fields take precedence at load time in `apps/run-bot/src/bot-config.ts`. Select another file with `FAMILIAR_BOTS_FILE`. |
| Lesion regions at runtime | Pass `--regions reflex,medulla,instinct` on `pnpm start` (no code edit; `-hold` pairs follow their cortical `Area`). |
| Change innate harmful blocks, bad foods, loose blocks, or threats | `bots.json`: `reflexes.innateHurts`, `medulla.innateBadFoods`, `posture.innateLoose`, `defence.innateThreats` (`"game"` or list), `defence.innateNeverFight`. |
| Add a survival, protective, or defence reflex | Hard/soft survival: `packages/minecraft-brain/src/reflexes.ts` (`playerReflexes`, `LEANINGS` in `brainstem.ts`). Protective: `protective-reflexes.ts` + `ReflexSettings` + `REFLEX_SKILLS`. Defence mode: `chooseDefence` (`packages/region-brainstem/src/defence.ts`) + `size-up.ts` + `packages/minecraft-brain/src/defence.ts`. |
| Add a startle detector or prepare a `StartReact` action | Detector: `createPlayerStartles` in `packages/minecraft-brain/src/startle.ts` (tuning in `region-brainstem/src/startle.ts`). Prepared action: `ifThen: [{ when, skill, onStartle: true }]` on `Goal`. |
| Add an upkeep urge, cure, or vital sign | Urge/cure/sickness: `medullaUrges`, `CURES`, `SICKNESS`, `MedullaSettings` in `packages/minecraft-brain/src/medulla.ts`. Vital sign: `Vitals` & signal in `region-brainstem/src/medulla-region.ts` + `signals.ts` and `playerVitals` in `medulla.ts`. |
| Change bedtime, wake sensitivity, or decider rate gating | `arousal.wakeThreshold`, `bedtime`, `sleepPressure`, `gate` in `bots.json`; formulas in `packages/region-brainstem/src/arousal.ts` (`SLEEPY_NIGHT`, `WAKE_FACTOR`, `rateOf`), `bedtime.ts`, `packages/minecraft-brain/src/reticular.ts`, and `skills/sleep.ts`. |
| Add or tune a homeostatic need or moving target | `packages/minecraft-brain/src/needs.ts` (`playerNeeds`, `bodyNeeds`, `socialNeeds`, `TARGET_ADJUSTMENTS`). Target learning/projection/clock/stress/competition in `packages/region-hypothalamus/src/` (`targets.ts`, `ahead.ts`, `clock.ts`, `stress.ts`, `compete.ts`). |
| Add a thalamic channel, modulator, or view reader | Channel: `CHANNEL_BASE`, `splitState`, `assemble` in `packages/minecraft-brain/src/thalamus-channels.ts`. Priority/gate: `WEIGHTS` in `region-thalamus/src/priority.ts` and `gate.ts`. Reader: `DECIDERS` in `apps/run-bot/src/brain.ts` + `thalamus.limits`. |
| Tune colliculus salience, leans, darkness, or scanning | Weights/threshold in `bots.json` (`colliculus`); physical features in `packages/minecraft-brain/src/colliculus.ts` (`featuresOf`) and `glance.ts`; `LEAN` table in `region-brainstem/src/lean.ts`; sounds in `packages/minecraft/src/senses.ts` (`LOUD`). |
| Add a posture check rule or surface rule | `breakReason`, `placeReason`, `moveReason` in `packages/minecraft/src/posture/rules.ts`; footing scores in `encode/balance.ts`; surface thresholds in `posture/surfaces.ts`. |
| Add a primitive, skill, or locomotion pattern | Primitive: export `do*` + `primitive(...)` in `packages/minecraft/src/primitives/`, register in `primitives/index.ts`, add scene in `scripts/primitive-check/scenes.ts`. Skill: compose `do*` (wrapped in `watched()` for inner movements) and `ctx.locomotion` in `packages/minecraft/src/skills/`. Pattern: `packages/minecraft/src/locomotion/patterns.ts`. |
| Change map cell size, area boundaries, or route replay | `CELL_BLOCKS` and `createCellReader` in `packages/minecraft-brain/src/place.ts` (delete stale `map.json` if `CELL_BLOCKS` changes); `BACK` in `packages/memory/src/map-replay.ts`; `HARM_MS`/`AVOID` in `map-route.ts` and `map-routes.ts`. |
| Add an amygdala cue, outcome, or reader | `CUE_READERS` and `playerOutcomes` in `packages/minecraft-brain/src/amygdala.ts`; similarity in `alike.ts`; reader wiring in `AmygdalaReaders`, `player-amygdala.ts`, and `apps/run-bot/src/brain.ts` (`KNOWN_HARM` in `threat-record.ts`). |
| Add a cerebellar measure, situation key, or reader | `measuresOf`, `MEASURE_BOUNDS`, and `handKeys`/`legKeys`/`travelKeys` in `packages/minecraft-brain/src/cerebellum.ts` + `MovementFacts` (`movements.ts`); reader in `cerebellum-readers.ts` + `CerebellumSettings`. |
| Add an insula feeling or unexplained-change cause | `FEELINGS`, `RESTATED`, and `playerExplains` in `packages/minecraft-brain/src/insula.ts`; drift thresholds in `packages/region-insula/src/unease.ts`. |
| Add a trouble source or cingulate reader | `troubleSources`, `SAID`, `stake`, `chance` in `packages/minecraft-brain/src/cingulate.ts`; thresholds in `packages/region-cingulate/src/control.ts`, `leave.ts`, `inward.ts`; readers in `CingulateReaders` and `apps/run-bot/src/brain.ts`. |
| Add a cortical `Area`, `Condition`, or tune `worth`/`check`/chunks | `Area`: `packages/neocortex/src/area.ts`, add to `LADDER` and `areaRegions` in `apps/run-bot/src/brain.ts`. `Condition`: `packages/minecraft-brain/src/conditions.ts`. Prefrontal `worth`/`check`/notes: `packages/region-prefrontal/src/` and `engine-claude`. Chunks/retirement: `region-motor/src/chunks.ts` and `apps/run-bot/src/learned-skills.ts`. |
| Tune frontopolar branching, prospective cues, or arbitration | `DETOUR_BUDGET_MS`, `OVERRUN_WAKE` (`branch.ts`), `PROSPECTIVE_URGENCY` (`prospective.ts`), `EXPLORE_AFTER_MS`, `EXPLORE_WAKE` (`alternative.ts`), `DELIBERATE_YIELDS_AT` (`arbitrate.ts`) in `packages/region-frontopolar/src/`, and `frontopolar` in `bots.json`. |
| Tune language comprehension, lexical grounding, Broca speech, or inner speech | `bots.json` under `language`; `wernicke.ts`, `lexicon.ts`, `broca.ts`, `inner-speech.ts` in `packages/region-language/src/`, and `packages/minecraft-brain/src/language.ts`. |
| Tune oxytocin bonding, joint attention, or joint goals | `bots.json` under `oxytocin` and `tpj`; `joint-attention.ts`, `joint-goal.ts` (`packages/region-tpj/src/`), `effects.ts` (`packages/neuromodulators/src/oxytocin/`), and `packages/minecraft/src/skills/social.ts`. |
| Add or modify a basal-ganglia selection term or habit guard | Term in `packages/basal-ganglia/src/terms/`, inputs in `packages/minecraft-brain/src/selection-inputs.ts`, wired in `createArbiter` (`apps/run-bot/src/brain.ts`); habit guards in `notable` (`packages/minecraft-brain/src/habits.ts`). |

---

## Adding a new region

(For a cortical deciding module, implement `Area` from `@familiar/neocortex` and add it to `LADDER` instead.)

1. Copy `packages/region-reflex` to `packages/region-<name>` and update `name` in `package.json`.
2. Export a factory returning a `Region`:
   ```ts
   export function createMyRegion(): Region {
     return {
       name: "my-region",
       layer: 0,       // speed rank: lower is faster and wins ties
       everyMs: 0,     // 0 = inside every tick; > 0 = background interval in ms
       run(ws) {
         const danger = ws.signals.threat?.value ?? 0;
         ws.setSignal("my_signal", danger);
         return { proposals: [], trace: { danger } };
       },
     };
   }
   ```
3. Reference the package in root `tsconfig.json` and `apps/run-bot` (`package.json`, `tsconfig.json`), place any Minecraft adapter in `packages/minecraft-brain/src/`, and run `pnpm install`.
4. Add one entry to `createBrain` in `apps/run-bot/src/brain.ts`.

---

## Running and live verification

### Running the bot (`apps/run-bot`)

```sh
pnpm start -- --engine local --planner openai        # live hybrid (requires OPENAI_API_KEY)
pnpm start -- --engine jev --planner claude          # full brain (requires TYPESAFE_API_KEY and ANTHROPIC_API_KEY in .env)
pnpm start -- --regions reflex,instinct              # lesion run without prefrontal/subcortical extras
pnpm start -- --engine jev --primitives              # include the 19 primitives on Jev's menu
pnpm start -- --regions reflex,brainstem --manual    # reflexes only; drive via stdin: "do <skill> [target]" / "stop"
pnpm start -- --engine jev --same-time               # with selection.channels 0: allow look_at alongside head-free skills
pnpm start -- skills                                 # list all registered skills
pnpm start -- skill break_block --target dir:forward # run a single skill/primitive (--interrupt-after s, --linger s, --wants item:n)
pnpm start -- --plan '{"goal":"Explore","ifThen":[{"when":"creeper","skill":"flee"}]}'   # fixed plan (or JSON array) for echo planner
pnpm start -- --engine echo --choices '[{"when":"carrying 1 bread","choose":"eat"}]'      # deterministic condition-driven echo engine
pnpm start -- --plan '{"goal":"Fetch bread","steps":[{"text":"go to the chest","skill":"go_to","target":"nearest:chest","doneWhen":"within 3 of chest"}]}'
```

All commands also accept `--host <host>` (`localhost`), `--port <port>` (`25565`), and `--name <bot>` (`Player`).

### Build, unit tests, offline replays, and live server checks (`package.json`)

Prefix any live check with `LIVE_OUTPUT=<file>` to capture console output.

| Command | Purpose |
|---|---|
| `pnpm build` / `pnpm lint` / `pnpm test` | Build all packages (`tsc -b`), typecheck tests, and run Vitest unit/behaviour suites (including single-doorway rules). |
| `pnpm region-demo [all \| <id ...>]` | **14-region 1st-person AI POV Lesion-OFF vs Intact-ON A/B test suite** with live Bossbar/Scoreboard neural HUD and optional MP4 capture (`--no-pause`, `--record [file.mp4]`, `--record-dir <dir>`, `--headless`, `--only-on`, `--third-person`, `--viewer <name>`). Scene IDs: `neuromodulators`, `reflex`, `medulla`, `brainstem`, `hypothalamus`, `colliculus`, `thalamus`, `basal-ganglia`, `amygdala`, `cerebellum`, `neocortex`, `cingulate`, `frontopolar`, `tpj`. |
| `pnpm demo` | Interactive multi-scene showcase (`apps/run-bot/scripts/demo.ts`). |
| `pnpm skill-check` / `pnpm skill-check:skills` | Live verification of all 19 primitives (`primitive-check.ts`) and composite skills (`skill-check.ts`). |
| `pnpm reflex-check` / `pnpm startle-check` / `pnpm defence-check` / `pnpm reaction-check` | Live brainstem, protective withdrawal, graded startle, and PAG defence suites (`pnpm reaction-report <log>`). |
| `pnpm medulla-check` / `pnpm posture-check` / `pnpm locomotion-check` | Live upkeep/bad-food, balance/refusal/surface-learning, and gait/stuck-recovery suites. |
| `pnpm arousal-check` / `pnpm drives-check` / `pnpm colliculus-check` / `pnpm thalamus-check` | Live reticular sleep/wake, hypothalamic needs, 2D colliculus map, and thalamic gating/burst suites. |
| `pnpm neuro-check` / `pnpm dopamine-check` / `pnpm serotonin-check` / `pnpm noradrenaline-check` / `pnpm acetylcholine-check` | Offline combined neuromodulator check plus per-modulator live server suites. |
| `pnpm map-check` / `pnpm amygdala-check` / `pnpm cerebellum-check` / `pnpm selection-check` | Live hippocampal map/replay, amygdala conditioning (`pnpm shadow-check`, `pnpm shadow-report`), cerebellar forward-model (`pnpm cerebellum-shadow`, `pnpm cerebellum-report`), and basal-ganglia/striatum suites. |
| `pnpm monitor-check` / `pnpm cortex-check` / `pnpm jev-smoke` | Live insula/cingulate (`inward`, `leave`, `changeable`), cortical (`plan`, `stuck`, `notes`, `veto`, `stack`, `check`, `worth`, `claude`), and Jev engine smoke checks. |
| `pnpm replay-needs` / `pnpm replay-views` / `pnpm replay-cortex` / `pnpm replay-selection` | Deterministic offline log replays verifying hypothalamic readers, thalamic views, cortical areas, and basal-ganglia arbitration. |
| `pnpm brain-report <log>` / `pnpm check-log <log>` | Comprehensive per-region telemetry summary across any `.jsonl` run log and structural log validator. |

---

## Logs (for research)

Every tick appends one JSON object to `logs/player-<time>.jsonl` (`TickLog`), recording the encoded `state`, every region's `proposals`, execution `ms`, errors, and `trace` (questions/answers, prompts/plans/reviews, fired reflexes with `base`/`gain`/`urgency`, startles, defence modes, vitals/urges, needs, feelings, trouble/verdicts, frontopolar readings, language readings, social/TPJ readings, cerebellar errors, amygdala updates), full basal-ganglia `selection` scores across channels, `winner`, `alongside`, `goal` / `setAside` / `goalEvents`, `signals`, `skillEvents`, and death diagnostics (`defenceBeforeDeath`, `defenceOverruledBeforeDeath`).

Open behavioural observations and follow-up notes are tracked in [findings.md](findings.md).
