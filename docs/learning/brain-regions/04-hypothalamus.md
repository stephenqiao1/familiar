# Hypothalamus

The hypothalamus keeps the body alive and in balance, turning physiological deficits into behavioural drives: hunger, safety, sleep timing, and social belonging. In Familiar this role belongs to `hypothalamus` (`@familiar/region-hypothalamus`, configured under `drives` in `bots.json`), which reads every need once per tick and shares `ws.needs` with the rest of the brain.

## At a glance

![Side view of the brain showing the hypothalamus under the thalamus and above the pituitary gland](images/04-hypothalamus-01.png)

- **Place and scale:** an almond-sized cluster (~4 g, under 1% of brain mass) beneath the thalamus, conserved across vertebrates.
- **Job in one line:** sense what the body needs, predict upcoming shortages, and press the rest of the brain to fix them.
- **Why it matters for Familiar:** it is where bodily facts become graded wants—giving an autonomous agent endogenous reasons to forage, seek light and shelter, and gather with campmates at dusk.

## Homeostasis and allostasis

The body keeps vital variables within narrow bounds (**homeostasis**) through negative-feedback loops around a target **set point**: the larger the gap (**error**), the stronger the corrective push, which switches itself off as the gap closes.

![feedback loop · sense, compare, respond](images/04-hypothalamus-02.png)

*feedback loop · sense, compare, respond*

Biological regulation goes beyond a house thermostat in two ways (**allostasis**—stability through anticipatory change):

- **It predicts.** Hunger rises at habitual mealtimes and AgRP hunger neurons quieten within seconds of seeing food, easing the drive once relief is under way.
- **Set points move with context.** Targets shift by time of day, injury, or environment so reserves are built before demand arrives.

## Inputs, nuclei, and outputs

![inputs and outputs · 3 in, 3 out](images/04-hypothalamus-03.png)

*inputs and outputs · 3 in, 3 out*

The hypothalamus reads **internal body state** (circulating nutrients and visceral nerves), **retinal light** (for time of day), and **limbic/cortical signals** from the amygdala, hippocampus, and prefrontal cortex. It answers through fast autonomic and brainstem pathways and through graded behavioural drives sent to the dopamine, arousal, and action-selection systems.

![map of the main cell clusters · front to back](images/04-hypothalamus-04.png)

*map of the main cell clusters · front to back*

| Nucleus / area | Core behavioural role |
| --- | --- |
| Suprachiasmatic nucleus (SCN) | Master ~24 h circadian clock reset by light; weights daytime foraging vs dusk/night rest and social gathering. |
| Arcuate & lateral areas | Rival AgRP (eat) and POMC (satiety) neurons read energy deficits; lateral orexin neurons scale wakefulness and dopamine cue wanting. |
| Preoptic & posterior areas | Oppose wake-promoting orexin/histamine groups in a mutually inhibitory sleep–wake flip-flop. |
| Ventromedial nucleus | Signals predator threat intensity to the brainstem PAG for freezing and flight. |
| Paraventricular & supraoptic nuclei | Drive slow stress load and release oxytocin to support social bonding and group affiliation. |

## Core drive mechanisms

![hunger circuit · 2 signals, 2 cell groups, 2 outcomes](images/04-hypothalamus-05.png)

*hunger circuit · 2 signals, 2 cell groups, 2 outcomes*

- **Need -> drive -> value, not scripted action.** A need is a bodily deficit; a drive is the aversive push to close it. Activating AgRP neurons feels unpleasant, so **relief is the reward**, and lateral hypothalamic projections make food cues worth more to dopamine when hungry.
- **Circadian dusk clock and sleep switch.** SCN timing shifts priorities smoothly across twilight rather than flipping abruptly at dark, while preoptic sleep and lateral/brainstem wake populations form a hysteresis switch so the animal commits cleanly to waking or sleeping.
- **Slow stress suppresses spare drives.** Acute danger triggers fast alarm, while sustained load builds a slower stress state that lingers over minutes and damps non-urgent foraging, provisioning, and exploration.
- **Competition and desperation.** Immediate danger silences routine drives; conversely, an extreme bodily deficit loosens caution and shortens flight distance so a starving animal takes calculated risks.

## For Familiar

In Familiar, `@familiar/region-hypothalamus` (`createHypothalamusRegion` in `packages/region-hypothalamus/src/hypothalamus-region.ts`) is the single owner of the body's needs. Listed at layer `0` (`everyMs: 0`, `2 ms` budget) right after `medulla` in `apps/run-bot/src/brain.ts`, it calls no model and proposes no actions (`proposals: []`). Minecraft need definitions, circadian timing, and target adjustments live in `packages/minecraft-brain/src/needs.ts` and `drives.ts`; strengths live under `drives` in `bots.json` (`DriveSettings`; `Plain` sets all to `0` via `DRIVES_OFF`); learned provision multipliers persist in `data/<bot>/targets.json` (`TargetMemory`). When `hypothalamus` is omitted (`--regions`), readers fall back to `needsNow(ws, drives)`. See [How the Brain Works](../../brain.md).

![the drives region in Familiar · 1 input, 4 outputs](images/04-hypothalamus-06.png)

*the drives region in Familiar · 1 input, 4 outputs*

| Mechanism | In Familiar |
| --- | --- |
| Single need owner (`ws.needs`) | `createHypothalamusRegion` writes `{ readings, inner?, top, clock?, stress?, desperate, unmet? }` and workspace signals `STRESS_SIGNAL` (`"stress"`), `DESPERATE_SIGNAL` (`"desperate"`), and `UNMET_SIGNAL` (`"unmet"`), tuned by `drives.weights` (`{ danger: 2, body: 1, provision: 0.25 }`) and `drives.weight`. Resets `ahead`, `top`, and shortage state on death (`livesOf`). |
| Visceral signals from `medulla` | `@familiar/region-brainstem` (`medulla-region.ts`, `packages/minecraft-brain/src/medulla.ts`) shares only the 4 vanilla-accessible vital signals (`air`, `hunger`, `hurt` dulled by `1 - analgesia`, `sick`) plus `urge`, read via `NeedContext.signal`. |
| Innate survival & provision needs | `playerNeeds` (`needs.ts`): `food_bar` (`hunger`, `1 - self.food / 20`), `health` (`safety`), `danger` (`safety`, `rank: 1`, `weighs: "danger"`), `night_light` (`safety`), and `PROVISION` needs (`weighs: "provision"`, `spare: true`, `by: "day"`): `tools` (sword, pickaxe, axe, shovel), `food_stock` (base `target: 8`, `serves: "food_bar"`), and `torches` (base `target: 16`, `serves: "night_light"`). |
| Body & social needs | `bodyNeeds(drives.body)` creates only `0.05`-stepped `illness` from `sick` (completed `sleep` runs are rewarded by `slept_through_night` in `rewards.ts`). `socialNeeds(1, bonds)` adds `affiliation` (`kind: "social"`, `weighs: "provision"`, `spare: true`, `by: "night"`) when `bonds` (`data/<bot>/bonds.json`) and `tpj.enabled > 0` are active—rising from `0.35` by day across `clock.dusk` to `1` at night, relieved via `socialReliefOf` (`@familiar/neuromodulators`) by trusted campmates especially at a hearth (`isHearth` within 6 blocks or night `blockLight >= 12`), and answered by `gather_at_hearth`, `share_food`, and `speak` (`@familiar/minecraft/src/skills/social.ts`). |
| Inner curiosity | `curiosity(novelty, personality.noveltyBonus)` (`rewards.ts`, `by: "day"`, `spare: true`) runs as `inner` on `ws.needs.inner`, damped by night and stress without entering `readings` or `top`. |
| Allostatic look-ahead & easing | `createLookAhead` (`ahead.ts`, `drives.lookAhead`) projects 60 s ahead from 1-minute rise rates (with `night_light` ramping up over `clock.dusk`); each need presses at `max(level, 0.7 × lookAhead × projected)` and eases by `1/3` while the active skill has positive expected relief in dopamine's `scorebook`. |
| Moving & learned set points | `targetNow` (`targets.ts`, `drives.targets`) applies `TARGET_ADJUSTMENTS`: `food_stock × 1.5` when `health < 10` and up to `× 1.5` over dusk/night; `torches` up to `× 1.5` over dusk/night and `× 1.5` underground (`y < 50`). `TargetMemory` (`drives.learnTargets`, `data/<bot>/targets.json`) multiplies a depleted provision (`level >= 1` while its `serves` need `> 0.5`) by `1.25×` (cap `3×`), drifting back toward `1×` over `3,600 s` (3 game days). |
| Master clock & `reticular` sleep | `readClock` (`clock.ts`, `drives.clock`) and `playerDayTime` map the 24,000-tick (`1,200 s`) day (sunrise `23000`, sunset `13000`) into `phase`, `night`, `nightProgress`, and 180 s `dusk`/`dawn` ramps; `clockGain` damps off-phase needs up to `50%`. In `@familiar/region-brainstem`, `reticular` computes `sleepy` from dusk/nightfall (`0.68 × nightness`, `0` by day or when `threat >= 0.8`, damped by `stress`), uses acute `hurt` drops in `wakeDrive`, and runs the bedtime flip-flop (`0.5` on, `0.3` off). |
| Slow stress | `createStress` and `loadOf` (`stress.ts`, `drives.stress`) take the maximum of `alarm`, `threat` (`rank > 0`), `hurt`, `sick`, and amygdala `fear`, building over `60 s` and fading over `300 s` to damp `spare` needs up to `50%` and darken serotonin's outlook by `max(0, stress - danger)` (`stressOnOutlook`). |
| Competition, `desperate`, `unmet`, & social links | `pressing` (`read.ts`) silences `rank: 0` needs when `danger > 0`. `createTopDrive` (`compete.ts`) holds sticky `ws.needs.top` (`0.1` overtake, `0.2` release), `createDriveWatch` (`drives.ts`, 30 s cooldown) triggers `replan` on kind shifts, and `describeDrives` formats `"Your body: ..."` when `tell.numbers` holds (`insula` carries the 6 feelings `hungry`, `hurting`, `sick`, `short of breath`, `afraid`, `tense`). `desperateOf` (`> 0.8` weighted non-safety) eases `restraint` up to `50%`, softens `heldBack`, and trims `defence` flight distance up to `25%`; `createReliefIndex` raises `unmet` -> noradrenaline `search`. Dopamine pays `before² − after²` relief, `@familiar/region-brainstem` runs `defence`, and `@familiar/neuromodulators` (`oxytocin` + `synchrony`, `bonds.json`) plus `@familiar/region-tpj` (`ws.social`, `lexicon.json`) maintain campmate bonds. |

Verified via `pnpm drives-check`, `pnpm replay-needs`, and `pnpm brain-report`.

## Sources

- [Physiology, Hypothalamus (StatPearls, NCBI Bookshelf)](https://www.ncbi.nlm.nih.gov/books/NBK535380/)
- [Hypothalamus: Structural Organization (Neuroscience Online, UTHealth Houston)](https://nba.uth.tmc.edu/neuroscience/s4/chapter01.html)
- [Saper and Lowell, The hypothalamus (Current Biology, 2014)](https://tan-lab-siat.github.io/assets/pdf/The%20hypothalamus%20review%20by%20Lowell.pdf)
