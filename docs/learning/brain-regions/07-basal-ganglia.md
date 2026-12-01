# Basal ganglia

The basal ganglia solve the brain's central action-selection problem: many regions propose competing actions at once, and the basal ganglia hold them all back by default while releasing one winner per channel and learning from dopamine which choices pay off. In Familiar they live in `@familiar/basal-ganglia` (the arbiter, goal channel and goal stack, and the `striatum` habit region), paired with dopamine's OpAL scorebook.

## At a glance

![Front view of the brain showing the caudate, putamen and globus pallidus deep in each half](images/07-basal-ganglia-01.png)

- **Place and age:** deep subcortical nuclei wrapped around the thalamus; their circuit plan is conserved over 500 million years back to lampreys.
- **Job in one line:** brake all competing proposals, disinhibit one winner per channel, pause on close conflicts, and turn repeated successes into fast habits.
- **Why it matters for Familiar:** regions never call one another—every reflex, bodily urge, habit, motor step, and instinct option meets in one transparent, inspectable contest.

## Tonic braking, nuclei, and three pathways

![the basic job · 3 requests, 1 released](images/07-basal-ganglia-02.png)

*the basic job · 3 requests, 1 released*

Output nuclei fire tonically to hold the thalamus and brainstem down; **disinhibition** pauses that brake on a single channel so new behaviours can be added without pairwise rewiring across the brain.

| Nucleus | Role | Function |
| --- | --- | --- |
| Striatum (caudate, putamen, nucleus accumbens) | Input | Receives cortical/subcortical requests; houses D1 **Go** and D2 **No-Go** neurons plus critic/motivation signals. |
| Globus pallidus internus (GPi) & SNr | Output brakes | Tonic brake for body movement (GPi) and for eye/head gaze on the superior colliculus (SNr). |
| Globus pallidus externus (GPe) | Relay | Inhibitory relay within the indirect No-Go pathway. |
| Subthalamic nucleus (STN) | Global brake | Excitatory nucleus driven directly by cortex to tighten the brake across all options during conflict. |
| Substantia nigra pars compacta (SNc) / VTA | Teacher | Sends phasic and tonic dopamine to sculpt and tilt Go vs No-Go weights. |

![the three routes · go, no-go, wait](images/07-basal-ganglia-03.png)

*the three routes · go, no-go, wait*

- **Direct (Go), Indirect (No-Go), and Hyperdirect (Wait):** Go lifts the brake on the favoured action, No-Go suppresses rivals, and the fast cortical->STN **hyperdirect** route raises the global threshold on near ties—buying milliseconds for better evidence or cancelling an ill-timed action.

## Dopamine opponent learning, parallel loops, and habits

![how dopamine teaches · burst and dip](images/07-basal-ganglia-04.png)

*how dopamine teaches · burst and dip*

- **OpAL opponent weights, actor–critic split, and vigour:** dopamine bursts strengthen active Go cells and weaken No-Go cells; dips do the reverse. Each action acquires separate learned **benefit** and **cost** weights, tilted online by current dopamine (high dopamine amplifies benefits and travel **vigour**; low dopamine amplifies costs), while ventral striatum (**critic**) evaluates situations and dorsal striatum (**actor**) learns which action to take in them.
- **Parallel loops:** side-by-side channels arbitrate **body movement** (putamen), **gaze** (caudate/SNr, letting eyes turn while legs walk), **prefrontal working-memory gating** (caudate deciding when to update vs hold a goal), and **motivation** (nucleus accumbens).

![from goal to habit](images/07-basal-ganglia-05.png)

*from goal to habit*

- **Goal-directed choices to habits and chunks:** flexible deliberation shifts immediately when a reward loses value, whereas repeated sensorimotor **striatal habits** fire on situation cues alone (persisting under outcome devaluation unless interrupted), and practised multi-step routines compress into single **chunks** bracketed by start/end striatal firing.

## For Familiar

`@familiar/basal-ganglia` (`createBasalGanglia`, `createStriatum`, `createGoalChannel`, `createGoalStack`, wired via `createArbiter`, `createGoalGate`, and `createGoalStacking` in `apps/run-bot/src/brain.ts` and configured under `selection` and `cortex` in `bots.json`) arbitrates every tick alongside translators in `packages/minecraft-brain/src/selection-inputs.ts`, `body-channels.ts`, `habits.ts`, and `locomotion.ts` (see [How the Brain Works](../../brain.md)).

![the arbiter in Familiar · what feeds it and what is missing](images/07-basal-ganglia-06.png)

*signals, needs, goals, and learned weights feeding `@familiar/basal-ganglia`*

### Scoring, channels, STN waiting, and goal gating

- **Brake-and-release scoring & life-saving bypass.** Regions submit proposals with `urgency` (`0..1`). `createBasalGanglia` scores each candidate as `(urgency + go terms) × no-go terms` (ties to faster `layer`, then list order), while full-urgency (`1`) reflexes/startles win immediately via `settledEarly`. Dopamine also sets travel vigour (`0.3 × locomotion.speedFromDopamine × (dopamine − 0.5)` in `locomotion.ts`).
- **Parallel `body` and `head` channels (`body-channels.ts`, `selection.channels`).** Separate contests run for `body` (`legs`, `hands`) and `head` (`head`, shared by colliculus `look_at`, `speak`, and `@familiar/region-tpj` gaze-following); `head` winners run in the executor's secondary slot when their parts are free (promoted to main when `body` is empty and not waiting), while zero-part `flinch` runs beside anything (`selection.channels: 0` reverts to `ONE_CONTEST`).
- **STN near-tie wait (`wait.ts`, `selection.wait`).** When a channel's top two distinct actions are within `0.05 × selection.wait`, `createWaiter` keeps the running skill if in the vote, emits `CONFLICT_SIGNAL` (`"conflict"` -> `cingulate` trouble/control, decider rate gates, and `focus`), and resolves within `300 ms` (`againInMs`) by `faster layer` -> `already running` -> `higher go total` -> `higher score` (never delaying layer-0 body requests `> 0.8` or when `threat >= 1`).
- **Prefrontal goal channel & stack (`goal-channel.ts`, `ws.goal`, `ws.goals`).** `createGoalChannel` (`cortex.goalGate`) protects `doneWhen`-checkable `protected` goals (e.g., `RETREAT_GOAL`) for up to `10 min`, lets finished or same-region goals update freely, and otherwise requires `standing.priority − (1 − cortex.goalGate)`. `createGoalStack` (`cortex.stack`, depth `1 + round(2 × stack)` up to `3` for `10 min × stack`) sets standing goals `aside` under `under: true` detours or cross-region protected retreats—preserving `steps`, `stepsDone`, and `holdBack`—and resumes them on completion, `ws.clearGoal`, timeout, or `ws.dropAside` pruning by [frontopolar branching](13-frontopolar-cortex.md).

### Named Go, No-Go, and Gate terms

`selectionInputs` (`selection-inputs.ts`) reads `data/<bot>/scorebook.json`, neuromodulator signals, hypothalamic needs (`needsNow`, including `playerNeeds`, `bodyNeeds` `illness`, and `socialNeeds` `affiliation`), persistence, and `ws.goal` once per state for the 12 ordered `Term`s in `packages/basal-ganglia/src/terms/` (logged with single-term counterfactual `; decided by <terms>` attribution):

| Term (`name`) | Kind | Scope | Effect |
| --- | --- | --- | --- |
| `givenUp` (`given-up`) | gate | `layer >= 1` | Blocks a skill on persistence cooldown after giving up. |
| `standingChoice` (`standing-choice`) | recall (`go` `0`) | `layer >= 1` | Keeps the running skill's proposal in the contest while its decider is rate-gated/silent. |
| `learnedValue` (`learned-value`) | go | all | Adds `+0.2 × (2 × dopamine × benefit − 2 × (1 − dopamine) × cost)` from OpAL `scorebook.json`. |
| `stay` (`stay`) | go | all | Adds serotonin persistence's stay bonus while the running skill makes progress. |
| `switching` / `urgeLoosensStay` | on `stay` | all | Scales `stay` by noradrenaline `switching` (`SWITCHING_SIGNAL`) and `1 − urge` (`URGE_SIGNAL`: `need_air`, `eat_to_heal`, `cure`, `eat_when_starving`). |
| `holdForWant` (`hold-for-want`) | no-go | `layer >= 1` | Under `WANT_SIGNAL`, scales down candidates not expected (`reliefOf`) to relieve pressing needs. |
| `restraint` / `desperateEasesRestraint` | no-go / on `restraint` | `layer >= 1` | Applies serotonin `patience` `brakeFactor` to `risky` or high-`cost` skills, lifted up to `50%` (`COMPETE.brakeOff`) by `DESPERATE_SIGNAL`. |
| `heldBack` (`held-back`) | no-go | `instinct`, `striatum`, `motor` | Applies up to `2` active goal vetoes (`1 − cortex.veto × hold × (1 − desperate)`), sparing reflexes/upkeep. |
| `bodyFirst` (`body-first`) | no-go | `layer >= 1` | Scales clashing decider options by `1 − 0.25 × selection.bodyFirst × u` against layer-0 body proposals. |
| `restYields` (`rest-yields`) | no-go | deciders, `striatum` | Scales zero-part idle (`parts: []`) by `1 − cortex.motor` while `motor` proposes a goal step. |

### Striatum habits and motor chunks

`createStriatum` (`striatum.ts`, `habits.ts`, `habit-learning.ts`) and `createPlayerStriatum` (`packages/minecraft-brain/src/habits.ts`) run at layer `0` before `motor` and `instinct`, persisted in `data/<bot>/habits.json` (`selection.habits`):

- **Learning, firing, and supervision.** Non-`risky` decider/habit choices finishing `done` (or running cleanly for `5 s` `STILL_GOING_MS`) close `15% × selection.habits` of the gap to `1`, storing `urgency`, `aim` (`id:`, `kind:`, `=`), and `topDrive`; failures or `bad_surprise > 0.2` halve strength (`0.5×`), with a `2 h` disuse half-life. Above `0.8`, `striatum` proposes the skill and sets `HABIT_SIGNAL` (`"habit"`) to pause `instinct`, dropping `HABIT_SIGNAL` every `5 s` (`SUPERVISE_MS`) to check `instinct` in parallel (`0.7×` on disagreement).
- **Standing down & chunking.** Yields (`HABIT_SIGNAL = 0`) on `conflict > 0`, pressing `safety` needs, `threat >= 0.5`, `orienting >= 0.5`, cerebellar `mismatch >= 0.5`, cingulate `trouble >= 0.3`, frontopolar `deliberate >= 0.55`, `surprised`, `topDrive` shifts (unless `strength × habit.blind >= 0.8`), or missing `kind:` targets. Meanwhile, `@familiar/region-motor` `createChunks` (`data/<bot>/chains.json`, `cortex.chunks`) promotes 3× repeated 2–8 link chains into `data/<bot>/learned-skills.json`, which `striatum` can then make habitual.

Verified via `pnpm selection-check`, `pnpm replay-selection`, and `pnpm brain-report`.

## Sources

- [Redgrave, Prescott and Gurney, The basal ganglia: a vertebrate solution to the selection problem? (Neuroscience, 1999)](https://eprints.whiterose.ac.uk/107033/)
- [Making decisions in the dark basement of the brain: a look back at the GPR model of action selection and the basal ganglia](https://arxiv.org/pdf/2104.14364)
- [The Basal Ganglia Downstream Control of Action: An Evolutionarily Conserved Strategy](https://pubmed.ncbi.nlm.nih.gov/37563813/)
- [Functional neuroanatomy of the basal ganglia](https://pubmed.ncbi.nlm.nih.gov/23071379/)
- [Neuroanatomy, Basal Ganglia (StatPearls)](https://www.statpearls.com/ArticleLibrary/viewarticle/18155)
