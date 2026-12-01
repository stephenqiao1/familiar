# Cerebellum

The cerebellum sits behind the brainstem and under the cortex, holding roughly four-fifths of the brain's neurons in a tenth of its volume. It neither chooses nor initiates actions; instead, for every command sent out, it predicts what should happen, compares that prediction against sensory reality, and learns from signed error. In Familiar this forward-model loop runs in `@familiar/region-cerebellum` (`cerebellum`, saved in `data/<bot>/models.json`), calibrating expectations, travel pace, skill durations, precursor timing, and `mismatch` alerts.

## Predict, compare, correct

![Side view of the brain showing the cerebellum at the back, behind the brainstem and under the cortex](images/09-cerebellum-01.png)

![the basic loop · predict, compare, correct](images/09-cerebellum-02.png)

- **Sensory feedback is too slow to steer live.** Proprioceptive signals take ~100 ms to arrive, after a fast movement is already finished.
- **Efference copies drive forward models.** Whenever motor centres issue a command, a copy reaches the cerebellum, which predicts the sensory outcome ahead of time, cancels expected self-caused sensations, and flags unexpected discrepancies.
- **Signed error refines the next attempt.** Any gap between predicted and actual outcome updates the internal model for the next run in that physical context.

## One circuit, repeated everywhere

![the circuit · 4 stages and a teacher](images/09-cerebellum-03.png)

- **Mossy fibres and granule cells expand context.** Mossy fibres deliver body state, sensory cues, and efference copies; billions of granule cells recombine them into sparse, situation-specific patterns.
- **Purkinje cells and climbing fibres learn from mistakes.** Purkinje cells weigh ~200,000 granule inputs to shape deep-nuclear output, while a single climbing fibre from the inferior olive delivers signed teaching errors that weaken whichever inputs were active when the mistake occurred.
- **Uniform computation across loops.** Because the microcircuit is uniform throughout, what a cerebellar zone tunes—vestibular balance, spinal limb posture, or cerebro-cerebellar loops with motor and prefrontal cortex—depends solely on what it is wired to.

## Error learning vs reward learning

![three ways of learning](images/09-cerebellum-04.png)

- **Signed error carries direction and magnitude.** Scalar reward says only "better" or "worse"; sensory prediction error says how far off an action landed and in which direction, enabling rapid calibration.
- **Division of labour.** The basal ganglia select *what* to do from reward; the cerebellum tunes *how* it is done—and frees cortical attention as practised routines run on reliable predictions.

### Calibration, timing, and coordination

![adapting to shifted vision · error over throws](images/09-cerebellum-05.png)

- **Calibration.** Prism glasses shift visual targets sideways so throws miss; within ~20 throws, climbing-fibre errors retune the forward model back onto target (producing an opposite after-effect when removed). The same calibration keeps gaze steady during head turns.
- **Sub-second timing.** In conditioned eyeblink learning, pairing a tone with a delayed puff teaches the eye to close just before arrival—tracking interval changes to tens of milliseconds.
- **Anticipatory coordination.** Multi-joint reaches, grip tightening on lift, and postural bracing act ahead of motion rather than reacting after balance slips.

## For Familiar

Familiar implements the cerebellum as `@familiar/region-cerebellum` (`createCerebellumRegion`, `layer: 0`, every tick right after `reflex` in `apps/run-bot/src/brain.ts`). Pure, deterministic, and model-free, it never proposes or blocks actions. `packages/minecraft-brain/src/cerebellum.ts` (`playerMovements`) turns body movement notes and finished skill events into `Movement` records, and `packages/minecraft-brain/src/cerebellum-readers.ts` (`playerCerebellum`) exposes trusted predictions to readers, persisting everything in `data/<bot>/models.json` (see [How the Brain Works](../../brain.md)).

![proposed cerebellum in Familiar · 2 inputs, 3 outputs](images/09-cerebellum-06.png)

| Mechanism | In Familiar |
| --- | --- |
| Five movement kinds in `models.json` | Filed under `modelId(kind, name, key)` (`model.ts`): `primitive` (`seconds`, leg `moved`, `changes`), `pace` (`secondsPerBlock` per gait and surface stretch), `journey` (`secondsPerBlock`, `recoveries`, `changes` for `goTo`, `follow`, `awayFrom`), `skill` (full-skill `seconds` and `changes` from `ws.recentEvents`), and `timing` (`seconds` between hippocampal `"leads to"` pairs) |
| Signed-error forward models | `learnMeasure` and `learnChanges` (`learn.ts`) update `{ value, spread, seen, at }` from `actual − predicted` (`rate = max(settledRate, 1 / seen)`, settling at `0.1` and scaled by `cingulate` `rateScale` within `0.02`–`0.5`), clamped to `MEASURE_BOUNDS`. `cutShort` runs (interrupted, given up, timed out, or hurt) teach nothing, except unhurt `pace` stretches already walked |
| Specific-to-general context & forgetting | `keysOf` orders physical keys from specific (`stone\|wooden_pickaxe`, `jog\|ice\|up`) to general (`stone`, `jog`, `""`); `predict` and `trustedModel` (`predict.ts`) require `trusted` (`5`) effective runs, holding counts for 1 game day (`20 min`) before halving every 3 game days (`60 min`) |
| Learned movement expectations | `learnedExpectations` (`expect.ts`, `cerebellum.expectations` → `setLearnedExpectations` in `@familiar/minecraft`) fills empty `expects` lists with changes following `>= 90%` (`expectedAt`) and overrides specific-key (`key !== ""`) written expectations that follow `< 50%` |
| Travel pace, lateness & skill clocks | `playerCerebellum.pace` prices journey `estimates` from starting ground, flags journeys `late` past crossed-stretch pace `+ 3` spreads (`>= 4 s`), and scales locomotion stumble `pace` (`0.5×`–`1.5×`, beside `surfaces.json`). `usualMs` sets `@familiar/region-motor`'s `3×` stuck limit (`30 s` fallback) and `prefrontal` `worthLines`/`checkPlan`; `giveUpBase` (`cerebellum.giveUp`) sets persistence give-up clocks to `value + 3 × spread`, clamped to `0.25×`–`3×` `TODAY_GIVE_UP_SECONDS` (`30 s`–`6 min`) |
| Fast `MISMATCH_SIGNAL` warning | `mismatch.ts` (`cerebellum.mismatch`) shares `ws.signals.mismatch` (`0..1`, fading over `1 s`) when a specific-key run lands `> 1` spread off (`0.5` `LARGE_MISMATCH` at 3 spreads, `1` at 5), when an expected change misses (`< 0.5`), or when an active journey falls `behind`. Read same-tick by `focus`, `noradrenaline` (up to `+0.2` `alarm`), `striatum` habits (yielding `>= 0.5`), `cingulate` (`ws.trouble` and `surprises.movement`), and `frontopolar` arbitration—never touching dopamine's `scorebook` |
| Precursor timing & self-cancellation | `createTiming` (`timing.ts`, `cerebellum.timing`) learns delays up to `120 s` (`WAIT_MS`) across `"leads to"` `[sign, what]` pairs and marks reachable threats `"coming"` in defence from `2 s` before `value − 3 × spread` through `value + 3 × spread`. Posture rules brace before risky steps, while self-caused changes (`targetAt`, `ws.current.target`) are cancelled in `startle`, `colliculus`, `amygdala`, and `region-sensory` |

`CerebellumSettings` (`bots.json` `cerebellum`, `packages/region-cerebellum/src/settings.ts`) configures `learn`, `trusted` (`5`), `settledRate` (`0.1`), `forgetAfterMs` (`20 min`), `forgetHalfLifeMs` (`60 min`), `expectedAt` (`0.9`), `bounds`, and seven `0`–`1` `READERS` (`estimates`, `late`, `pace`, `giveUp`, `mismatch`, `expectations`, `timing`), blending fixed fallbacks toward learned predictions via `toward(fixed, learned, strength)` (`NO_READERS` runs shadow learning). Within each physics tick, Mineflayer primitives and locomotion run deterministic control in `@familiar/minecraft`, while `@familiar/region-cerebellum` calibrates across completed stretches and movements. Hard reflexes (`in_lava_or_fire`, `drowning`, `last_stand`, `cornered_fight`, `pain_withdrawal`, `buried`, `about_to_touch`, `falling_right`) and medulla upkeep (`need_air`, `eat_to_heal`, `cure`, `eat_when_starving`) never read the cerebellum. Verified by `pnpm cerebellum-check`, `pnpm cerebellum-shadow`, `pnpm cerebellum-report`, and `pnpm brain-report`.

## Sources

- [Kawato et al. (2020), 50 years since the Marr, Ito, and Albus models of the cerebellum (arXiv)](https://arxiv.org/pdf/2003.05647)
- [Hull (2020), Prediction signals in the cerebellum: Beyond supervised motor learning (eLife)](https://elifesciences.org/articles/54073)
- [Ito (2013), Error detection and representation in the olivo-cerebellar system (Frontiers in Neural Circuits)](https://doi.org/10.3389%2ffncir.2013.00001)
- [Schmahmann et al. (2019), The cerebellum and cognition (PubMed)](https://pubmed.ncbi.nlm.nih.gov/29997061/)
