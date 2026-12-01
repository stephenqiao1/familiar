# Brain Regions for Familiar

Nov 11, 2026 · @Stephen Qiao

A reference of the brain's main regions, how each solves survival and adaptation, and which package in a Familiar bot implements it.

## At a glance

The brain splits decision-making into five jobs, each running at its own speed. Familiar implements every core region as a game-free `@familiar/*` package wired in `apps/run-bot/src/brain.ts` around one shared `Workspace`, with `@familiar/minecraft` holding the physical body and `@familiar/minecraft-brain` translating between them (see [../../brain.md](../../brain.md)).

![brain regions grouped by job · 15 regions, 5 groups](images/01-brain-regions-01.png)

*brain regions grouped by job · 15 regions, 5 groups*

Read each row as one job: the top plans slowly, the bottom acts every tick, and the middle rows choose, feel and sense in between. "Cortex fast guess" stands for the cortex's rapid sense of plausible actions (`@familiar/region-instinct`, Jev).

## Spinal cord and brainstem

The oldest, fastest layer keeps the body alive and reacts before slower circuits finish noticing.

![Side view of the brain with the brainstem and superior colliculus highlighted](images/01-brain-regions-02.png)

- **Spinal cord:** runs local withdrawal, stretch and posture reflexes without waiting for the brain. In monkeys, the first stretch response fires at ~20 ms regardless of goals; a goal-aware wave arrives from motor cortex at ~40–70 ms (Pruszynski 2014), showing that even reflexes are tuned from above.
- **Brainstem** (medulla, pons, midbrain): maintains vital upkeep, arousal and startle. The **superior colliculus** turns eyes and head toward sudden motion; the **periaqueductal gray (PAG)** selects freeze, flight or fight and dulls pain; the **reticular formation** governs wakefulness and sleep; and brainstem nuclei broadcast global neuromodulators.

**For Familiar:** `@familiar/region-reflex` and `@familiar/region-brainstem` (`reflex`, `medulla`, `brainstem`, `reticular`, `colliculus`; configured under `reflexes`, `posture`, `medulla`, `brainstem`, `defence`, `arousal`, `colliculus` in `bots.json`).

- *Reflexes* (`reflex`): hard rules (`in_lava_or_fire`, `drowning`, `last_stand`, `cornered_fight`, `pain_withdrawal`, `buried`, `about_to_touch`, `falling_right`) propose at `urgency = 1` (`reflex` signal) and settle immediately; soft stretch/edge protections (`hold_ground`, `edge_guard`) and learned harmful blocks (`data/<bot>/hurts.json`) guard movement.
- *Vitals and arousal* (`medulla`, `reticular`): `medulla` shares only the four vanilla-accessible vital signals—`air`, `hunger`, `hurt` (dulled by `1 - analgesia`) and `sick`—plus `urge` and graded upkeep urges (`need_air`, `eat_to_heal`, `cure`, `eat_when_starving`; bad foods in `data/<bot>/bad-foods.json`). `reticular` computes dusk/nightfall `sleepy` (`0.68 × nightness`, `0` by day) and `wakeDrive` (from `alarm`, `threat`, `startle`, acute `hurt` health drops and `urge`), managing continuous `arousal`, `depth`, `quiet`, `frazzled`, bedtime (`sleptAtAge` in `data/<bot>/body.json`), and `upper_rate` / `upper_paused` gates.
- *Defence, startle and orienting* (`brainstem`, `colliculus`): `brainstem` chooses `defence_freeze`, `defence_flee`, `defence_fight` or `recuperate` (`data/<bot>/threats.json`), shares `threat`, `wary`, `analgesia` and `recovering`, fires `startle` and `goal.ifThen` responses, and scales soft-reflex gains by `alarm`, `bravery` and `goal.holdBack`. `colliculus` tracks salient entities with habituation (`ws.damped`), sets `ws.attended` and `orienting`, and proposes `look_at` on the `head` channel.

## Cerebellum

The cerebellum predicts the sensory outcome of your own movements and corrects timing when reality diverges.

![Side view of the brain with the cerebellum highlighted at the lower back](images/01-brain-regions-03.png)

- Holds a **forward model** predicting where a command will carry the body before feedback arrives, and learns from signed **prediction errors** to keep movement smooth and accurately timed.

**For Familiar:** `@familiar/region-cerebellum` (`data/<bot>/models.json`, `data/<bot>/surfaces.json`). Learns forward models of primitives, locomotion stretches, journeys and skills per situation (duration, distance, block/inventory changes), publishes `mismatch` when outcomes depart from prediction (raising `focus`, nudging `alarm`, loosening habits and feeding `ws.trouble`), and supplies learned `usualMs`, primitive expectations and locomotion pace.

## Thalamus and hypothalamus

One gates what sensory and motor signals get through; the other regulates what the body needs.

![Side and front views of the brain with the thalamus and hypothalamus highlighted in the centre](images/01-brain-regions-04.png)

- **Thalamus:** relays sensory inputs to cortex and acts as the exit gate opened by the basal ganglia, scaling signal gain by attention and alertness.
- **Hypothalamus:** tracks internal deficits and circadian time, converting them into *drives* through **allostasis**—predicting upcoming needs before they become emergencies (Sterling 2012).

**For Familiar:**

- *Thalamus* (`@familiar/region-thalamus`): builds budgeted views `ws.view("instinct")` and `ws.view("prefrontal")` weighted by salience, habituation (`ws.damped`), dopamine `ws.wants`, amygdala fear, `focus`, `arousal` and `goal.detail` / `watchFor`, attaching `ws.feeling` (`withFeeling`), `ws.language` (`withLanguage`) and `ws.social` (`withSocial`), while passing unbudgeted state to `sensory`.
- *Hypothalamus* (`@familiar/region-hypothalamus`, `data/<bot>/targets.json`): reads `ws.needs` every tick—core survival and provision needs (`food_bar`, `health`, `danger`, `night_light`, `tools`, `food_stock`, `torches`), `illness` from medulla `sick` (`bodyNeeds`), inner `boredom`, and social `affiliation` (`socialNeeds`, rising when alone and over dusk/night, eased by trusted campmates and hearth light via `data/<bot>/bonds.json`)—forecasting `projected` trajectories, tracking the circadian `clock` and allostatic `stress`, raising `desperate` and `unmet`, and holding the sticky `top` drive.

## Limbic system

A ring of regions that tags experiences with emotional weight, monitors conflict, and turns events into memories.

![Three brain views highlighting the cingulate cortex, amygdala, hippocampus and insula](images/01-brain-regions-05.png)

- **Amygdala:** learns fast cue-to-threat and cue-to-value associations, raising alertness and strengthening emotional memory.
- **Hippocampus:** records episodic memories (what, where, when) and a spatial place map, replaying events during safe rest to consolidate long-term facts and previewing routes forward.
- **Anterior cingulate cortex (ACC):** detects response conflict, errors and falling payoff, weighing whether recruiting effortful prefrontal control is worth its cost.
- **Insula:** translates raw visceral states (hunger, pain, illness, breathlessness, arousal) into felt bodily states.

**For Familiar:**

- *Amygdala* (`@familiar/region-amygdala`, `data/<bot>/associations.json`): learns cue-to-harm and cue-to-good associations by surprise, place (`ws.place`) and kind similarity (`alike.ts`), publishing `fear`, `appeal` and `matters` plus per-thing `harm`.
- *Hippocampus* (`@familiar/memory`, `data/<bot>/memories.json`, `data/<bot>/map.json`): records episodes stamped by `alarm` and `matters`, maintains cell-and-area `ws.place`, previews routes (`wayTo`), distils semantic facts, and consolidates during sleep or quiet `inward` rest.
- *ACC* (`@familiar/region-cingulate`): deduplicates `conflict`, `mismatch`, `unexpected`, `stuck` steps/legs, `bad_surprise`, fresh `hurt` jumps (`"being hurt"`), `uneasy` and `replan` into `ws.trouble`, computes expected value of control (`control = trouble × stake × chance − cost`) with a `"try harder" | "carry on" | "leave it"` verdict, tracks `leave`, volatility `changeable` and `inward` review, and wakes `prefrontal` when worthwhile.
- *Insula* (`@familiar/region-insula`): restates bodily and emotional signals into `ws.feeling`—six named `feelings` (`hungry`, `hurting`, `sick`, `short of breath`, `afraid`, `tense`), `comfort`, slow `mood`, unexplained bodily `uneasy`, and `self.feels` (`line`), stripping raw `health`, `food`, `air` and `healing` when `insula.tell = 1`.

## Basal ganglia

Deep nuclei that solve the action-selection problem: holding competing actions back by default and disinhibiting one winner per channel (Redgrave, Prescott & Gurney 1999).

![Front and top views of the brain with the caudate, putamen, globus pallidus and thalamus highlighted](images/01-brain-regions-06.png)

- **Go, No-Go and hyperdirect brake:** the direct ("Go") pathway promotes an action, the indirect ("No-Go") pathway suppresses rivals, a persistence loop prevents flip-flopping, and the subthalamic hyperdirect brake briefly pauses near-ties ("hold your horses").
- **Habits vs deliberation:** the *striatum* learns action values from dopamine; control shifts between flexible prefrontal planning and fast striatal habits according to relative reliability (Daw, Niv & Dayan 2005).

**For Familiar:** `@familiar/basal-ganglia` (`createBasalGanglia`, `createGoalChannel`, `createGoalStack`, `createStriatum`, `data/<bot>/habits.json`). Runs separate contests per body channel (`body` and `head`) plus `ws.goal` / `ws.goals` stacking using named Go/No-Go/gate terms (`givenUp`, `standingChoice`, `learnedValue`, `stay`, `switching`, `urgeLoosensStay`, `holdForWant`, `restraint`, `desperateEasesRestraint`, `heldBack`, `bodyFirst`, `restYields`) and near-tie `conflict` waits. Above `0.8` strength, `striatum` proposes habitual actions directly (`habit` signal, skipping Jev) until `mismatch`, `ws.trouble` or `ws.frontopolar.deliberate` hands control back.

## Neuromodulator systems

Small brainstem and forebrain clusters broadcast chemicals that tune how every circuit learns, attends and persists, rather than carrying specific content (Doya 2002). Stress follows an inverted U: moderate noradrenaline sharpens focus, whereas high levels take the prefrontal planner offline and hand control to fast threat and habit circuits (Arnsten 2009).

![Side view of the brain marking where dopamine, serotonin, noradrenaline and acetylcholine are made](images/01-brain-regions-07.png)

| Chemical | Origin | Biological dial | Familiar region (`@familiar/neuromodulators`) |
| --- | --- | --- | --- |
| Dopamine | Midbrain (VTA, SNc) | Reward prediction error, effort worth, cue wanting | `createDopamineRegion` (`scorebook.json`, `novelty.json`): OpAL `Scorebook`, tonic `dopamine`, `reward`/`surprise`/`bad_surprise`, `novelty`, `ws.wants` |
| Noradrenaline | Locus coeruleus | Alertness, unexpected change, task reset | `createNoradrenalineRegion`: fast `alarm`, `interrupt`, `planner_weight`, `planner_offline` + `RETREAT_GOAL` (ticks down to `150 ms`), slow `search`, `replan`/`rethink` |
| Serotonin | Raphe nuclei | Near-future outlook, patience, harm restraint | `createPatienceRegion`: `outlook` & `patience` scaling `Persistence` (`giveUpFactor`), `planningHorizon` and `restraint` (`brakeFactor`) |
| Acetylcholine | Basal forebrain | Sensory attention vs prior memory; encode vs consolidate | `createFocusRegion`: `focus` & `cue`, chest-memory trust (`chests.json`), `AttentionBudget`, memory write vs calm consolidation, surprise-scaled learning |
| Oxytocin & β-endorphins | Hypothalamus | Parochial partner bonding & hearth synchrony | `createOxytocinRegion` (`bonds.json`): per-peer `trust`, `familiarity`, `reciprocity` from hearth co-presence, `share_food` & betrayal; `oxytocin` & `synchrony` |

## Cerebral cortex

The outer sheet handles perception, action generation, executive bias and social communication.

![Outer and inner views of the left half of the brain with the four lobes and insula coloured](images/01-brain-regions-08.png)

![The same two views with the key frontal areas, motor cortex and Wernicke's area coloured](images/01-brain-regions-09.png)

- **Frontal lobe:** the **prefrontal cortex (PFC)** holds goals and steers lower circuits by top-down *bias* rather than direct micromanagement (Miller & Cohen 2001):
  - *Dorsolateral PFC* (working memory and planning) → `@familiar/region-prefrontal` (`prefrontal` + `prefrontal-hold`, Claude): `ws.goal` (`specs`, `wants`, `watchFor`, `ifThen`, `holdBack`, `expect`), working `notes` (`data/<bot>/notes.json`), and learned step checks (`data/<bot>/steps.json`).
  - *Frontopolar cortex* (area 10, cognitive branching across detours) → `@familiar/region-frontopolar` (`ws.frontopolar`: `overrun`, `satisfiedAside`, prospective `watchFor`/`cue`, counterfactual `explore`, `deliberate`) + `createGoalStack` (`ws.goals`).
  - *vmPFC / OFC* (common-currency value) → `skillValue` (`scorebook.json`) + basal-ganglia `learnedValue`, `holdForWant`, `restraint`.
  - *Inferior frontal cortex* (response inhibition) → `heldBack` (`cortex.veto`) + `@familiar/core` skill `AbortSignal`.
  - *Motor / premotor cortex* → `@familiar/region-motor` (checkable `Step` execution, `stuck` reports, routine chunking in `chains.json` and `learned-skills.json`) + `@familiar/minecraft` skills/primitives.
  - *Broca's area* (`BA44/45`, speech production, turn-taking and inner speech; [15-language-areas.md](15-language-areas.md)) → `@familiar/region-language` (`ws.language`: `broca.ts` proposing 1–4 grounded-word `speak` on `head` only when peers are in `<= 24`-block earshot, and `inner-speech.ts` maintaining silent phonological-loop rehearsal / `inner_speech`) + `speak` in `@familiar/minecraft/src/skills/social.ts`.
- **Parietal lobe:** egocentric spatial layout and attention → `encodeState` in `@familiar/minecraft`, `colliculus.ts` (`ws.attended`), and `field-of-view.ts`.
- **Temporal lobe & TPJ:** object/semantic memory, speech comprehension & cross-situational word grounding (**Wernicke's area**; [15-language-areas.md](15-language-areas.md)), and the **temporoparietal junction (TPJ)** ([14-temporoparietal-junction.md](14-temporoparietal-junction.md)) for gaze-following, joint attention and shared goals → `@familiar/region-sensory` (`unexpected` vs `usual` / `goal.expect`), `@familiar/memory` semantic facts, `alike.ts`, `@familiar/region-language` (`ws.language`, `wernicke.ts` `MeaningFrame` comprehension & `comprehension` signal, `lexicon.ts` grounding words in `data/<bot>/lexicon.json`), and `@familiar/region-tpj` (`ws.social`, reading `ws.language` alongside gaze/pointing for `joint_attention` and `jointGoal`, paired with `gather_at_hearth`, `share_food` and `speak`).
- **Occipital lobe:** early pixel vision is skipped because Mineflayer supplies labelled blocks and entities; `field-of-view.ts` checks frustum and raycast line of sight when enabled.

In code, `@familiar/neocortex` connects `LADDER` (`sensory` → `instinct` → `motor` → `prefrontal`) via five ports (`input`, `feedback`, `up`, `action`, `ask`), sending goals/predictions down and `unexpected` / `stuck` surprises up through `ws.cortex`.

## How the regions connect

![how the regions connect · 1 fast loop, 3 slower loops](images/01-brain-regions-10.png)

*how the regions connect · 1 fast loop, 3 slower loops*

1. **Fast loop:** `encodeState` → `thalamus` / `sensory` → `striatum` / `motor` / `instinct` (Jev) → `basal-ganglia` → `@familiar/core` executor & `@familiar/minecraft` primitives.
2. **Prediction loop:** `motor` & primitives → `cerebellum`, raising `mismatch` and `unexpected` upward when outcomes diverge.
3. **Control loop:** `cingulate` (`ws.trouble`) and `frontopolar` (`ws.frontopolar`) wake `prefrontal`, which sends standing goals (`ws.goal`), stacked detours (`ws.goals`) and top-down bias (`holdBack`, `wants`, `watchFor`, `ifThen`, `expect`) downward.
4. **Body and social loop:** `hypothalamus` (`ws.needs`), `insula` (`ws.feeling`), `amygdala` (`fear`, `appeal`), `language` (`ws.language`) and `tpj` (`ws.social`) drive the five `@familiar/neuromodulators` dials (`dopamine`, `noradrenaline`, `patience`, `focus`, `oxytocin`). Hard reflexes (`urgency = 1`) bypass deliberation unconditionally.

## Evolutionary order and ablation

Vertebrate brains did not stack separate "reptile", "limbic" and "neocortical" brains—older circuits kept co-evolving with newer ones—but their order of appearance matches Familiar's survival-first architecture:

1. **Neuromodulators** (invertebrates, 600+ Ma) and **spinal cord, brainstem, hypothalamus, colliculus, thalamus & basal ganglia** (early vertebrates, ~550 Ma): reflexes, vital upkeep, predictive drives, orienting and action selection.
2. **Amygdala, hippocampus & cerebellum** (early/jawed fishes, ~500–450 Ma): associative threat/reward learning, spatial-episodic memory and forward motor models.
3. **Six-layered neocortex, insula & cingulate** (mammals, ~200 Ma): sensory-motor hierarchies, interoceptive feelings and conflict/effort monitoring.
4. **Granular prefrontal, enlarged frontopolar & language/TPJ networks** (primates to hominins, ~65 Ma to <2 Ma): top-down biasing, goal branching, campmate bonding, joint attention and grounded speech.

**For Familiar (lesion testing):** every layer stands on its own when higher regions are disabled via `--regions <list>` (`createBrain(parts, only)` in `apps/run-bot/src/brain.ts`) or `0..1` strengths in `bots.json`, letting ablation runs measure survival time, deaths, stuck loops, Jev/planner call rates and campmate coordination.

## For Familiar: mapping table

| Brain region | Familiar package & stores | Workspace reads | Sends / writes |
| --- | --- | --- | --- |
| Spinal cord, brainstem & PAG | `@familiar/region-reflex`, `@familiar/region-brainstem` (`reflex`, `medulla`, `brainstem`, `reticular`; `hurts.json`, `bad-foods.json`, `threats.json`, `body.json`) | `ws.state`, `alarm`, `analgesia`, `stress`, `goal.holdBack`, `goal.ifThen` | Hard (`urgency = 1`) & soft reflex proposals, upkeep urges & `urge`, `air`/`hunger`/`hurt` (`× (1 - analgesia)`)/`sick`, `threat`/`wary`/`analgesia`/`recovering`, `startle`, `arousal`/`sleepy`/`depth`/`quiet`/`frazzled`, `upper_rate`/`upper_paused` |
| Superior colliculus | `@familiar/region-brainstem` (`colliculus`) | Moving/sudden entities, sounds, `alarm`, `arousal`, `watchFor`, `ws.damped` | `ws.attended`, `ws.damped`, `orienting`, `looming`, `head`-channel `look_at` |
| Cerebellum | `@familiar/region-cerebellum` (`models.json`, `surfaces.json`) | Completed primitives, journeys & skills vs forward models | `mismatch`, learned `usualMs`, primitive expectations, locomotion pace |
| Thalamus | `@familiar/region-thalamus` | `ws.state`, `ws.wants`, `ws.damped`, `focus`, `arousal`, `fear`, `goal.detail`, `ws.feeling`, `ws.language`, `ws.social` | Budgeted `ws.view("instinct")` & `ws.view("prefrontal")`, `burst` |
| Hypothalamus | `@familiar/region-hypothalamus` (`targets.json`) | `ws.state`, medulla `sick` & `hurt`, `clock`, `alarm`, `fear`, `bonds.json` | `ws.needs` (`food_bar`, `health`, `danger`, `night_light`, `tools`, `food_stock`, `torches`, `illness`, `affiliation`, inner `boredom`, `projected`, `top`, `clock`, `stress`), `stress`/`desperate`/`unmet` |
| Insula | `@familiar/region-insula` | `hunger`, `hurt`, `sore`, `sick`, `air`, `stress`, `fear`, `arousal`, raw `health`/`food`/`breath`, `ws.surprises.reward` | `ws.feeling` (`hungry`, `hurting`, `sick`, `short of breath`, `afraid`, `tense`; `comfort`, `mood`, `uneasy`, `line`), `withFeeling` |
| Amygdala | `@familiar/region-amygdala` (`associations.json`) | Cues in `ws.state` & `ws.place`, harm/reward outcomes, `alike.ts` | `fear`, `appeal`, `matters`, per-thing `harm` |
| Hippocampus | `@familiar/memory` (`memories.json`, `map.json`) | Triggered events, `alarm`, `matters`, `focus`, spatial cells/areas | Recalled episodes, semantic facts, `ws.place`, `wayTo`, calm-rest consolidation |
| Anterior cingulate | `@familiar/region-cingulate` | `conflict`, `mismatch`, `unexpected`, `stuck` step/legs, `bad_surprise`, fresh `hurt`, `uneasy`, `replan`, `ws.needs`, `arousal`, `stress`, `mood`, call cost | `ws.trouble` (`level`, `control`, `verdict`, `leave`, `changeable`, `inward`), `inward` |
| Basal ganglia & striatum | `@familiar/basal-ganglia` (`habits.json`) | Proposals, `scorebook`, `patience`, `goal.holdBack`, `mismatch`, `ws.trouble`, `deliberate` | Winning `body` & `head` actions, `conflict` wait, `ws.goal` & `ws.goals`, direct `striatum` habits (`> 0.8`, `habit`) |
| Neuromodulators | `@familiar/neuromodulators` (`scorebook.json`, `novelty.json`, `bonds.json`) | Skill outcomes, `ws.needs`, `fear`, `ws.trouble`, `orienting`, campmate co-presence & `share_food` | `dopamine`, `want` (`ws.wants`), `alarm`, `search`, `replan`, `planner_offline`, `patience`, `focus`, `cue`, `oxytocin`, `synchrony` |
| Neocortex ladder | `@familiar/neocortex`, `@familiar/region-sensory`, `@familiar/region-instinct`, `@familiar/region-motor`, `@familiar/region-prefrontal` (`notes.json`, `steps.json`, `chains.json`, `learned-skills.json`) | `ws.state` / `ws.view`, `usual`, `conditions`, `ws.trouble`, `ws.frontopolar`, memories, storage | `unexpected`, Jev proposals, `Step` proposals & `LearnedSkill`s, `ws.goal` & working `notes` |
| Frontopolar cortex | `@familiar/region-frontopolar` | `ws.goal`, `ws.goals`, `scorebook`, `conditions`, `stuck`, step vs habit reliability | `ws.frontopolar` (`overrun`, `satisfiedAside`, `watchFor`, `cue`, `explore`, `deliberate`, `note`), `explore` |
| Language areas (Broca & Wernicke; [15-language-areas.md](15-language-areas.md)) | `@familiar/region-language` (`wernicke.ts`, `broca.ts`, `inner-speech.ts`, `lexicon.ts`; `lexicon.json`) + `@familiar/minecraft` (`speak`) | Earshot speech (`<= 24` blocks), speaker `pointingAt` / shared attention, `ws.goal`, `ws.frontopolar.watchFor`, threats & needs | `ws.language` (`comprehended`, `latest`, `innerSpeech`, `lexiconSize`, `maxWords`, `line`), `comprehension` & `inner_speech` signals, `head`-channel `speak`, grounded `lexicon.json` |
| TPJ ([14-temporoparietal-junction.md](14-temporoparietal-junction.md)) | `@familiar/region-tpj` (`bonds.json`) + `@familiar/minecraft` (`gather_at_hearth`, `share_food`) | Nearby players, gaze/pointing, held items, hearth light, `ws.language`, `BondStore` | `ws.social` (`peers`, `trustedNear`, `atHearth`, `sharedTarget`, `heard`, `jointGoal`, `line`), `joint_attention`, `look_at` |

## Sources

- [Miller & Cohen 2001, An integrative theory of prefrontal cortex function](https://ekmillerlab.mit.edu/wp-content/uploads/2013/03/Miller-Cohen-2001.pdf)
- [Daw, Niv & Dayan 2005, Uncertainty-based competition between prefrontal and dorsolateral striatal systems](https://sites.socsci.uci.edu/~lpearl/courses/readings/DawEtAl2005.pdf)
- [Sterling 2012, Allostasis: a model of predictive regulation](https://pubmed.ncbi.nlm.nih.gov/21684297/)
- [Arnsten 2009, Stress signalling pathways that impair prefrontal cortex](https://www.nature.com/nrn/journal/v10/n6/pdf/nrn2648.pdf)
- [Pruszynski et al. 2014, Long-latency stretch response and goal-dependent reflexes](https://www.frontiersin.org/journals/integrative-neuroscience/articles/10.3389/fnint.2014.00072/full)
- Redgrave, Prescott & Gurney 1999, The basal ganglia: a vertebrate solution to the selection problem? (*Neuroscience*)
- Doya 2002, Metalearning and neuromodulation (*Neural Networks*)
