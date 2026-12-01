# Prefrontal cortex

The prefrontal cortex occupies the front of the frontal lobe. Without sensing the world or moving muscles directly, it holds active goals and rules in mind and biases the rest of the brain so behaviour follows a plan instead of the strongest habitual pull of the moment. In Familiar it is the `prefrontal` cortical area (`@familiar/region-prefrontal`), pairing a background LLM planner with an every-tick `prefrontal-hold` region.

## At a glance

![The areas of the frontal lobe](images/12-prefrontal-cortex-01.png)

- **Place & scale:** six-layered association cortex covering nearly a third of the human cortex—largest among primates—and among the last regions to mature.
- **Indirect control:** connects exclusively with sensory, motor, limbic and subcortical hubs, steering behaviour via top-down bias.
- **Fragility:** acute stress, fatigue and extreme arousal rapidly take it offline in favour of fast habits and reflexes.

## Top-down biasing and working memory

![top-down bias · a strong route, a weak route, and the goal](images/12-prefrontal-cortex-02.png)

- **Tipping the contest (Miller and Cohen, 2001).** Practised responses run straight from sensation to action. When the habitual response conflicts with the current task (naming blue ink on the word RED), prefrontal cortex maintains the rule and boosts the weaker task-relevant route until it wins—setting the points on the track rather than driving the train.
- **Sustained firing and gating.** Recurrent thalamocortical loops hold roughly four items across delays, while the basal ganglia gate when new information updates working memory versus when active contents stay protected against distraction.

## Subdivisions and the frontal hierarchy

![the parts · 3 on the outer side, 3 on the inner side](images/12-prefrontal-cortex-03.png)

| Subdivision | Primary role |
| --- | --- |
| Dorsolateral (upper outer) | Working memory, active task rules, multi-step planning |
| Ventrolateral (lower outer) | Response inhibition (stopping an action) and controlled retrieval |
| Frontopolar (frontal pole) | Suspending a main goal across detours (see [13-frontopolar-cortex.md](13-frontopolar-cortex.md)) |
| Orbitofrontal (above the eyes) | Current state-dependent outcome value (updating after satiety) and task-state maps |
| Ventromedial (lower middle) | Integrating bodily feeling into choices and inhibiting extinguished amygdala fear |
| Dorsomedial / anterior cingulate | Monitoring conflict, effort cost and social intentions |

![front to back · 4 levels](images/12-prefrontal-cortex-04.png)

- **Rostro-caudal cascade.** Control grows more abstract and longer-lasting from back to front: overarching goal at the pole, active sub-task in mid-lateral PFC, concrete action in premotor cortex, and movement in primary motor cortex.

## Chemistry, arousal and acute stress

![performance against arousal](images/12-prefrontal-cortex-05.png)

- **The catecholamine inverted U (Arnsten, 2009).** Moderate noradrenaline and dopamine sustain coherent delay firing; too little causes drowsy drift, whereas acute danger surges disconnect prefrontal recurrent loops within seconds, handing control to amygdala defence and basal-ganglia habits.

## For Familiar

`createPrefrontalArea` (`@familiar/region-prefrontal`, top of `LADDER` in `apps/run-bot/src/brain.ts`, paired with `packages/minecraft-brain/src/{prefrontal,situation}.ts`) separates slow planning from every-tick maintenance. `prefrontal` (`layer: 2`, `everyMs: 15_000`, `timeoutMs: 60_000`) formats `ws.view("prefrontal")` via `describeSituation`—carrying `Feels: <line>.` from `insula` (stripping `health`, `food`, `air`, `healing` and numeric drives at `insula.tell = 1`), `data.social` from `tpj` (`withSocial`), chest storage, memories, `describeDrives(ws.needs)`, `conditionsNote`, and `menuSkills` (`speak`, `gather_at_hearth`, `share_food` and learned skills)—calls a `Planner` (`@familiar/engine-claude` or `@familiar/engine-echo`), and offers goals via `ws.setGoal`. `areaRegions` (`@familiar/neocortex`) pairs it with `prefrontal-hold`, broadcasting `ws.goal` on `feedback` (to `motor` and `instinct`) and `goal.detail` (up to `5` kinds/ids) on `ask` (to `thalamus`). See [../../brain.md](../../brain.md).

| Mechanism | In Familiar | Built in |
| --- | --- | --- |
| Goals & checkable `doneWhen` steps | `ws.goal` (`text`, `reason`, `priority` `0..1`, `protected`, `doneWhen`, `steps`, `specs`). `createConditions` (`conditions.ts`) checks `carrying`, `within`, `need ... below` (`playerNeeds`, `illness` from `bodyNeeds(drives.body)`, `affiliation` from `socialNeeds`), `time is day\|night`, `sees` and `not`. `motor` proposes `step.skill` (up to `0.8`) and advances `stepsDone` on `doneWhen`; `stepsDoneAfter` restricts planner counts to uncheckable steps | `prefrontal-region.ts`, `@familiar/region-motor`, `@familiar/neocortex` |
| Inventory `wants` & chunk naming | `goal.wants` guides `take_items` / `deposit_items`; when `motor` chunks a 3x chain (`chains.json` -> `learned-skills.json`, `cortex.chunks`), `prefrontal` calls `planner.nameRoutine` once | `prefrontal-region.ts`, `packages/region-motor/src/chunks.ts` |
| Top-down bias | `watchFor` boosts `colliculus`, `thalamus` and acetylcholine cue pulses; `ifThen` (up to `3`) arms `brainstem` responses at `0.95` on sight (`1.0` on full startle, `3 s` gap); `expect` (up to `3`) arms `sensory` `unexpected` checks; `detail` (up to `5`) opens thalamic detail | `prefrontal-region.ts`, `@familiar/region-{brainstem,sensory,thalamus}` |
| Graded `holdBack` & `veto` | `goal.holdBack` (`heldOver`, `cortex.holdBack`) damps soft defence reflexes and `medulla` urges (`need_air`, `eat_to_heal`, `cure`, `eat_when_starving`) by `1 - brainstem.holdBack * strength * 0.7` (never hard reflexes), and with `cortex.veto > 0` feeds up to `MOST_VETOES = 2` skill vetoes into basal-ganglia `held-back` (`1 - cortex.veto * hold * (1 - desperate)`) | `prefrontal-region.ts`, `packages/basal-ganglia/src/terms/held-back.ts`, `selection-inputs.ts` |
| Goal gating & stacking (`under`) | `createGoalChannel` + `createGoalStack` (`goal-channel.ts`, `cortex.goalGate`, `cortex.stack`): protected goals (e.g. `RETREAT_GOAL`, `10 min` cap) stand until satisfied and rivals must match `priority`; retreats or `under: true` detours push up to `3` goals onto `ws.goals` (`10 min`), showing `PlanRequest.setAside` (`"Set aside: ..."`) and resuming at the exact step left | `@familiar/basal-ganglia`, `@familiar/engine-claude` |
| Working memory (`notes.json`) | `createNotes` (`notes.ts`, `cortex.notes`) stores up to `5` `{ key, text, unkept }` notes (`40`/`200` chars) in `data/<bot>/notes.json`, lapsing after `UNKEPT_PLANS = 3` omitted plans, held under protected goals, and reviewed during `cingulate` `inward` spells via `planner.review` (`REVIEW_EVERY_MS = 10 min`) | `notes.ts`, `data/<bot>/notes.json` |
| Learned worth & `checkPlan` | `playerLearned` (`prefrontal.ts`) distils scorebook, amygdala `associations.json` (`sureness >= 0.5`), cerebellum `models.json` (`usualMs`) and `steps.json` into `worthLines` (`cortex.worth`, `<= 8` lines / `600` chars). `checkPlan` (`check.ts`, `cortex.check`) vets steps (`chance < 1/3`, `harm >= 0.3`, true first-step `giveUpWhen`, `mapRoutes.wayTo` harm) and sends poor plans back once (`sentBackNote`, `PLAN_COSTS = 15`) unless exempt (protected goal, alarm `>= 0.5`, `> 30 s`) | `worth.ts`, `check.ts`, `packages/minecraft-brain/src/{prefrontal,map-routes}.ts` |
| Arousal & stress gating | Stretched by reticular `upper_rate` when drowsy (`sleepy = 0.68 * nightness`; `wakeDrive` uses `alarm`, `threat`, `startle`, acute `hurt` drops, `urge`), paused by `upper_paused` asleep, taken offline by noradrenaline `planner_offline` (`planner_weight` scales motor urgency; `frazzled` at `arousal > 0.9`), horizon-capped by serotonin `planningHorizon`, and woken (`5 s` gap) by `cingulate`, `frontopolar`, `replan`, stuck steps or strong surprises | `apps/run-bot/src/brain.ts`, `@familiar/neuromodulators`, `@familiar/region-{brainstem,cingulate}` |

![the prefrontal region in Familiar · 3 inputs, 3 outputs](images/12-prefrontal-cortex-06.png)

### Configuration and verification

Dialled `0..1` per bot under `cortex` in `bots.json` (`CortexSettings` in `packages/neocortex/src/settings.ts`, `DEFAULT_CORTEX`: `motor`, `conditions`, `holdBack`, `goalGate`, `sensory`, `notes`, `chunks` at `1`; `worth`, `check`, `stack`, `veto`, `situation` at `0`), persisting `notes.json`, `steps.json`, `chains.json` and `learned-skills.json` in `data/<bot>/`. Verified via `pnpm cortex-check` and `CORTEX` / `PREFRONTAL` in `pnpm brain-report`.

## How solid is this

- **Well established:** thalamocortical delay firing, top-down rule biasing over prepotent habits (Miller and Cohen, 2001), orbitofrontal current-value tracking, and acute catecholamine/stress gating of prefrontal control (Arnsten, 2009). `## For Familiar` describes software engineering mappings.

## Sources

- [Miller and Cohen, An integrative theory of prefrontal cortex function (2001)](https://pubmed.ncbi.nlm.nih.gov/11283309/)
- [Arnsten, Stress signalling pathways that impair prefrontal cortex structure and function (2009)](https://pubmed.ncbi.nlm.nih.gov/19455173/)
