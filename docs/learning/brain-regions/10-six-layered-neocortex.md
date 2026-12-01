# Six-layered neocortex

The neocortex is the folded six-layered outer sheet unique to mammals (~200 million years old, ~16 billion neurons in humans). Using one canonical microcircuit repeated across stacked columns, it learns a model of the world to predict incoming sensations, recognise situations, hold goals, and plan ahead. In Familiar its job spans a four-area cortical ladder on `@familiar/neocortex` (`sensory`, `instinct`, `motor`, and `prefrontal`, alongside `frontopolar` and `tpj`), pairing model-free sensory prediction and step execution with Jev and Claude.

## One canonical column, six layers

![The four lobes of the cortex](images/10-six-layered-neocortex-01.png)

- **Uniform columns.** Stacked columns (~0.5 mm wide) reuse one circuit design across cortex; what a patch computes depends on its inputs and outputs rather than bespoke cell types—classic cross-modal rewiring experiments showed auditory cortex can learn visual features when fed retinal input—and evolutionary expansion adds more columns sideways rather than new layers.

![the six layers · what comes in and what goes out](images/10-six-layered-neocortex-02.png)

| Layer | Port role | Connects with |
| --- | --- | --- |
| 1 | Top-down feedback and context | Higher cortical areas and matrix thalamus |
| 2 & 3 | Local processing and feedforward output | Higher areas of cortex |
| 4 | Sensory inbox | Thalamus |
| 5 | Subcortical action output | Basal ganglia, superior colliculus, brainstem, and spinal cord |
| 6 | Input gating | Corticothalamic feedback to the thalamus |

![the path through one column](images/10-six-layered-neocortex-03.png)

- **Canonical flow and area proportions.** Signals enter at layer 4, rise to layers 2/3 to pass findings upward, and drop to layer 5 to propose actions to subcortical centres—so every cortical area can bias action, not only motor cortex—while layer 6 tells the thalamus what to emphasize next. Sensory areas thicken layer 4 to receive heavy thalamic input, whereas motor areas shrink layer 4 and enlarge layer 5 output neurons. Excitatory projection cells (~80%) are sharpened by local inhibitory interneurons (~20%), and local recurrent connections far outnumber thalamic inputs so incoming sense data nudges an active internal model.

## Hierarchical timescales and predictive coding

![the ladder of areas · 4 levels](images/10-six-layered-neocortex-04.png)

- **Features to goals.** Early visual areas track edges at millisecond timescales, ventral and dorsal streams extract object identity ("what") and action geometry ("where/how"), and prefrontal cortex holds goals, rules, and working memory across minutes—sustained by thalamic loops, updated via basal-ganglia gating, and degraded under high stress—while inhibiting impulsive responses.
- **Slow statistical and procedural learning.** While the hippocampus captures single episodes rapidly, cortex extracts recurring regularities and chunks practised action sequences over repeated experience, gated when acetylcholine and dopamine mark salient or surprising moments.

![prediction between two areas](images/10-six-layered-neocortex-05.png)

- **Top-down expectations vs bottom-up surprise.** Descending connections match ascending ones in number: deep layers send predictions downward to lower areas, while superficial layers pass only unpredicted mismatches (prediction errors) upward. Perception and control continuously test top-down guesses against incoming reality.

## For Familiar

Familiar models the cortical sheet with one five-port `Area` interface in `@familiar/neocortex` (`packages/neocortex/src/area.ts`), wrapped into runnable regions by `areaRegions(area, LADDER)` (`area-region.ts`) on `LADDER = ["sensory", "instinct", "motor", "prefrontal"]` in `apps/run-bot/src/brain.ts`. Areas never call one another; they communicate solely via `ws.cortex[name]` (`{ up, feedback, ask }`), with `feedbackFor` (`ladder.ts`) passing `{ goal, step }` downward from the nearest active area above. Because `prefrontal` plans in the background every ~15 s, `areaRegions` pairs it with an every-tick model-free `prefrontal-hold` region so top-down `feedback` and thalamic `ask` channels stay live every tick (see [How the Brain Works](../../brain.md), [Prefrontal cortex](12-prefrontal-cortex.md), [Frontopolar cortex](13-frontopolar-cortex.md), and [Temporoparietal junction](14-temporoparietal-junction.md)).

![the deciding layers in Familiar](images/10-six-layered-neocortex-06.png)

| Cortical principle | In Familiar |
| --- | --- |
| Canonical column ports (layers 1–6) | `Area` in `@familiar/neocortex`: `input` (layer 4 view via `ws.view(area.input)`), `feedback` (layer 1 top-down `{ goal, step }` from `feedbackFor`, traced as `down`), `up` (layers 2/3 feedforward report in `ws.cortex[name].up`), `action` (layer 5 `Proposal[]` weighed by `@familiar/basal-ganglia`), and `ask` (layer 6 detail requests in `ws.cortex[name].ask`, read by `@familiar/region-thalamus`) |
| Four-area ladder + association cortex | `LADDER = ["sensory", "instinct", "motor", "prefrontal"]` in `apps/run-bot/src/brain.ts`, alongside `@familiar/region-frontopolar` (`ws.frontopolar`: paused-branch timekeeping, prospective cues, counterfactual alternatives, and habit-vs-plan arbitration) and `@familiar/region-tpj` (`ws.social`, `data/<bot>/bonds.json`, `data/<bot>/lexicon.json`: peer mindreading, joint attention, grounded root-word speech, and dyadic joint goals paired with `speak`, `gather_at_hearth`, and `share_food` in `@familiar/minecraft`) |
| Bottom-up scene surprise (`sensory`, layer 0) | `@familiar/region-sensory` (`createSensoryArea`, `playerSensory` in `place.ts`, `surpriseKept` in `surprise.ts`): compares unbudgeted `ws.view("sensory")` against `5 s` `MOMENT_MS` memory, hippocampal cell/area `usual` shares (`data/<bot>/map.json`, `>= 60%` across `>= 3` day/night looks after `2 s` `SETTLE_MS`), and `goal.expect`; writes `Surprise` (`new` `0.6`, `missing` `0.8`, `changed` `0.5` excluding `ws.current.target`, `expectation` `1.0`, held `3 s`) to `ws.cortex.sensory.up` and `UNEXPECTED_SIGNAL` (`"unexpected"`, scaled by `cortex.sensory`) |
| Tactical recognition & choice (`instinct`, layer 1) | `@familiar/region-instinct` (`createInstinctArea`, `playerInstinct` in `instinct.ts`): queries Jev on `ws.view("instinct")` and `{ goal, step }` feedback each tick, proposing up to 3 options (`5` when `search > 0.6`, `2` when `frazzled`; urgency `probability × 0.8`) and sharing `noul`/`score` answers as `0..1` signals |
| Condition-checked step execution (`motor`, layer 1) | `@familiar/region-motor` (`createMotorArea`): parses `doneWhen` and `giveUpWhen` (`createConditions` + `playerConditions` in `conditions.ts`), proposes `step.skill` at `cortex.motor × min(goal.priority, 0.8) × weightOf(goal)` (`"skill"`), passes skill-less steps down as Jev focus (`"focus"`), calls `ws.finishStep()` the tick `doneWhen` holds, tallies `data/<bot>/steps.json`, and reports `up.stuck` upward |
| Deliberate planning, working memory & vetoes (`prefrontal`, layer 2) | `@familiar/region-prefrontal` (`createPrefrontalArea` + `prefrontal-hold`, `prefrontal.ts`, `learned.ts`, `situation.ts`): plans with Claude every ~15 s (or early on `urgent`/`wake`), keeps up to 5 notes (`data/<bot>/notes.json`), grounds prompts in `worthLines` (`cortex.worth`), checks and sends back poor plans once (`checkPlan`, `cortex.check`), stacks/gates up to 3 goals (`ws.goal`, `ws.goals` via `cortex.goalGate` and `cortex.stack`), and steers lower circuits via `detail`, `expect`, `watchFor`, `wants`, `ifThen`, and graded `holdBack` (damping soft reflexes via `cortex.holdBack` and vetoing up to 2 `MOST_VETOES` `instinct`/`striatum`/`motor` skills via `held-back` and `cortex.veto`) |
| Procedural chunking (`chains.json` → `learned-skills.json`) | `createChunks` (`chunks.ts`, `cortex.chunks`) records 2–8 link decider chains (excluding `BODY_REGIONS`, targets generalised via `targetAsKind` such as `nearest:chest`) in `data/<bot>/chains.json`; at 3 completions (`TIMES_TO_CHUNK`) of one `doneWhen`, `Planner.nameRoutine` and `createLearnedStore` register a live `LearnedSkill` in `data/<bot>/learned-skills.json` (marked `retired: true` after 3 consecutive failures, `RETIRE_AFTER`). Jev and Claude weights stay fixed while these stores and `lexicon.json` adapt behaviour |

Key runtime details:

- **Surprise routing vs outcome surprise.** `UNEXPECTED_SIGNAL` and `ws.cortex.sensory.up` mark items `fresh` in `thalamus`, raise `focus`, store strong surprises (`>= 0.7`, `STRONG_SURPRISE`) as hippocampal discoveries, and feed `cingulate` `ws.trouble` / wake `prefrontal`. Separately, `ws.surprises` (`FeltSurprise` stamped via `ws.setSurprise`) carries signed episode errors (`reward` from dopamine and `harm` from the amygdala) for `focus`, `insula` mood, and `cingulate` `changeable`.
- **Condition syntax and `stuckWhy`.** `playerConditions` checks `carrying <count> <item>`, `within <blocks> of <what>`, `need <name> below <level>`, `time is day | time is night`, `sees <kind>`, and `not <condition>`. `stuckWhy` (`step-run.ts`) fires when `giveUpWhen` holds, `step.skill` fails 3 times (`MOST_FAILS`), ends within `1 s` (`QUICK_END_MS`) 5 times in a row (`MOST_ENDS`, with `0.5 s`–`8 s` exponential `retryWait`), or runs/waits past `3×` cerebellar `usualMs` (`30 s` `UNLEARNED_MS` fallback).
- **`cortex` settings (`bots.json`).** `CortexSettings` (`packages/neocortex/src/settings.ts`) defines twelve `0`–`1` switches (`motor`, `conditions`, `holdBack`, `goalGate`, `sensory`, `notes`, `chunks`, `worth`, `check`, `stack`, `veto`, `situation`; `DEFAULT_CORTEX` sets the first seven to `1`, and `"Player"` in `bots.json` also enables `worth`, `check`, `stack`, and `situation` at `1`; `NO_CORTEX` sets all twelve to `0`). Verified by `pnpm cortex-check`, `pnpm replay-cortex`, and `pnpm brain-report`.

## Sources

- [Harris & Shepherd (2015), The neocortical circuit: themes and variations (Nature Neuroscience)](https://www.nature.com/articles/nn.3917)
- [Douglas & Martin (2004), Neuronal circuits of the neocortex](https://www.cns.nyu.edu/~tony/vns/readings/douglas-martin-2004.pdf)
- [Bastos et al. (2012), Canonical microcircuits for predictive coding (PubMed)](https://pubmed.ncbi.nlm.nih.gov/23177956/)
