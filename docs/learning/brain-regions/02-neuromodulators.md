# Neuromodulators

Nov 11, 2026 · @Stephen Qiao

How the brain's chemical dials shape learning, effort, attention and social bonding, and how Familiar implements them in code.

## At a glance

Fast neurotransmitters (glutamate, GABA) pass point-to-point messages in 1–10 ms. Neuromodulators carry no specific message: broadcast from small subcortical clusters across wide areas over hundreds of milliseconds to hours, they reconfigure how receiving circuits respond, learn and persist ([Marder 2012](https://scholarworks.brandeis.edu/esploro/outputs/journalArticle/Neuromodulation-of-neuronal-circuits-back-to/9923906586701921)). Four common myths get them backwards: dopamine drives *wanting* and effort rather than pleasure; serotonin tunes *patience* and restraint rather than happiness; acetylcholine switches between *encoding* (high) and *consolidation* (low) rather than simply boosting memory; and oxytocin builds *parochial partner bonds* rather than indiscriminate stranger trust. In Familiar, `@familiar/basal-ganglia`, `@familiar/region-instinct` (Jev), `@familiar/region-motor` and `@familiar/region-prefrontal` are the content wiring; the five `@familiar/neuromodulators` regions never hold world content—they turn global `Workspace` dials.

| Chemical | Origin | Core biological signal | Timescale |
| --- | --- | --- | --- |
| Dopamine | Midbrain (SNc, VTA) | Reward prediction error, effort worth, cue wanting | Sub-second bursts; second-to-minute ramps |
| Serotonin | Brainstem raphe nuclei | Near-future outlook, patience, harm-averse restraint | Sub-second blips; drifts over tens of seconds to minutes |
| Noradrenaline | Locus coeruleus (brainstem) | Salient change, unexpected uncertainty, crisis handoff | Sub-second bursts; tonic arousal over seconds to minutes |
| Acetylcholine | Basal forebrain, brainstem, striatum | Sensory focus vs prior memory; encode vs consolidate | Sub-second pulses/pauses; tonic level over minutes |
| Oxytocin & β-endorphins | Hypothalamus (PVN/SON, arcuate) | Parochial partner bonding, hearth warmth & synchrony | Seconds to days |
| Companion body signals | Adrenals, hypothalamus, gut | Stress load (cortisol), wake/sleep flip-flop (orexin), hunger (ghrelin/leptin), emergency analgesia (opioids) | Seconds to hours |

## Dopamine

**Biological mechanism**

- Midbrain dopamine neurons in the substantia nigra pars compacta (SNc, projecting to dorsal striatum for movement and habits) and ventral tegmental area (VTA, projecting to nucleus accumbens and prefrontal cortex for motivation) broadcast **reward prediction errors (RPE)**: firing bursts when outcomes beat expectations, dipping when worse, and staying quiet when expected ([Berke 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6358212)).
- Dopamine governs **effort allocation** and **"wanting"**, not hedonic pleasure ("liking", which relies on tiny opioid hotspots; [Berridge & Kringelbach 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4425246/)). Blocking dopamine leaves food preference intact while shifting animals from lever-pressing to free chow ([Salamone & Correa 2012](https://pmc.ncbi.nlm.nih.gov/articles/PMC4450094)).
- In the **OpAL** model, striatal Go (`benefit`) and No-Go (`cost`) weights learn asymmetrically from positive and negative RPEs, while current tonic dopamine tilts action selection toward benefits when high and away from costs when low ([Collins & Frank 2014](https://ski.clps.brown.edu/papers/CollinsFrank_OpAL_psyrev.pdf)).

**In Familiar** (`createDopamineRegion` in `@familiar/neuromodulators`, `personality` in `bots.json`, persisted in `data/<bot>/scorebook.json` and `data/<bot>/novelty.json`)

1. **Need-change rewards:** rewards come from signed shifts across `ws.needs` (`packages/minecraft-brain/src/needs.ts`) via `needChangeReward(before, after) = before² − after²`, so relieving a desperate need pays far more than topping up a mild one, and worsening needs cost symmetrically (`newLife` ignores respawn refills).

   | Need / source | Live reading or rule |
   | --- | --- |
   | Hunger (`food_bar`) | Food bar deficit (`1 − food / 20`) |
   | Safety (`health`, `danger`, `night_light`) | Health lost/healed; reachable threat proximity; night or dusk darkness |
   | Body upkeep (`illness`) | Medulla `sick` status-effect severity (`bodyNeeds(drives.body)`, `0.05` steps) |
   | Provision (`tools`, `food_stock`, `torches`) | Shortfall below adaptive stock targets (`data/<bot>/targets.json`) |
   | Social (`affiliation`) | Isolation rising over dusk/night (`socialNeeds`), relieved via `socialReliefOf` by trusted campmates and hearth light |
   | Curiosity (`novelty`) | `NoveltyMemory` boredom building over 10 min, relieved by `bonus × 0.5^(times met)` on new sights or hippocampal `newPlace` |
   | Discrete events | `slept_through_night` (`+1` when rest is not a need), `died` (`-1`, fatal blame capped at `DEATH_OUTCOME = -5` within `BLAME_WINDOW_MS = 10` s), `skill_failed` (`-0.1`), and `wastedEffort` (`effortSpent`, capped at `MAX_WASTE = 0.5`) |

2. **Hierarchical OpAL `Scorebook`:** `createScorebook` decomposes each skill episode across `skill`, `skill | label` (`situationOf` six labels: `day`/`night`, `safe`/`threatened`, `hungry`/`fed`, `at_base`/`underground`/`surface`, `with_others`/`alone`, `falling`/`burning`/`underwater`/`steady`), `skill → kind`, and `skill → kind # id`, plus `(situation)` baseline worth (1 s trace), `skill ⇒ need` relief, and `skill ⇒ (effort)`. When a skill ends, each level updates from unexplained error (`move = step × unexplained / level.length`, scaled by `surpriseLearning`, `eventLearning` and cingulate `rateScale` within `STEP_BOUNDS = 0.02..0.5`):
   ```
   expected += move
   benefit   = max(0, benefit * (1 + move))
   cost      = max(0, cost    * (1 - move))
   ```
3. **Tonic `dopamine` and cue wanting:** `createTonicDopamine` smooths recent rewards (`FADE_MS = 180_000` ms) around `restingDA` (`DA_FLOOR = 0.15` to `1`). Basal-ganglia `learned-value` adds `0.2 × skillValue` (`2 * da * benefit - 2 * (1 - da) * cost`), and `locomotion.ts` adds `0.3 × (dopamine − 0.5)` to travel pace. Meanwhile `wantNow` and `cueProposals` score visible `approachableThings` and up to 16 `rememberedThings` (discounted by walk distance) to set `ws.wants`, publish `want`, and propose `go_to` / `take_items` up to `MAX_CUE_URGENCY = 0.45` (with `trustAfter` half-life 4 and `retryAfter` 1–60 s backoff against loops), while `holdNow` (`hold-for-want`) scales down non-relieving decider choices (down to `0.5×`). Per-bot `DopaminePersonality` in `bots.json` tunes `restingDA`, `learningRate`, `noveltyBonus`, `wastedEffort`, `situationWorth` and `wanting`; slow `mood` is kept separate in `@familiar/region-insula`.

## Serotonin

**Biological mechanism**

- Dorsal raphe serotonin neurons project across the forebrain, shifting background firing between reward-rich and punishment-rich contexts over tens of seconds to minutes ([Cohen, Amoroso & Uchida 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4389268)).
- Serotonin promotes **waiting and persistence** when expected payoff is credible—active when reward probability is high (75%) rather than uncertain ([OIST 2014](https://www.oist.jp/node/16305); [Miyazaki et al. 2018](https://ideas.repec.org/a/nat/natcom/v9y2018i1d10.1038_s41467-018-04496-y.html))—while helping animals let go of cues whose value has collapsed ([Matias et al. 2017](https://elifesciences.org/articles/20552)) and restraining impulsive costly actions.

**In Familiar** (`createPatienceRegion` in `@familiar/neuromodulators`, `patience` in `bots.json`)

- Computes near-future `outlook` (`0..1`) as `1 / (1 + Σ (weight × level)²)` over `ws.needs` plus residual hypothalamic `stress` (`stressOnOutlook` in `drives.ts`).
- Updates asymmetric `patience` (`0.05..0.95`): drops to a worse outlook within `FALL_SECONDS` (`3` s), recovers over `timeConstantSeconds` (`60` s), and adds a 30-second trend nudge (`±0.1`).
- Drives three mechanisms:
  1. **`Persistence` (`createPersistence`, `giveUpFactor`):** stretches skill give-up clocks by `(0.5 + patience) × (0.5 + chanceOfPayoff)` (capped at `3×`), grants a `stay` go-bonus while making progress, and shortens under cingulate `leave` (`LEAVE_SHORTENS`).
  2. **`planningHorizon`:** sets prefrontal `maxSteps` (`2` to `5`) and horizon guidance.
  3. **`brakeFactor` (`1.2 − 0.6 × patience`):** feeds the basal-ganglia `restraint` no-go term on `risky` or high-`cost` candidates, eased under `desperate-eases-restraint`.

## Noradrenaline

**Biological mechanism**

- The brainstem locus coeruleus (LC) broadcasts noradrenaline brain-wide ([Poe et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/8991985)). Under **adaptive gain** and **unexpected uncertainty** models, phasic bursts sharpen focus on current tasks, whereas rising tonic activity signals that the current situation or strategy has broken down and promotes task-switching and exploration ([Yu & Dayan 2005](https://princetonuniversity.github.io/NEU-PSY-502/_static/pdf/Class%208/Yu2005.pdf); [Gilzenrat et al. 2010](https://pmc.ncbi.nlm.nih.gov/articles/PMC3403821)).
- Noradrenaline in the amygdala stamps emotionally arousing events into long-term memory ([Cahill & McGaugh 1998](https://personal.utdallas.edu/~tres/memory/emotional/mcgaugh.pdf)), while high stress levels follow an inverted U—taking prefrontal planning offline and handing control to fast defensive and habitual circuits ([Arnsten 2009](https://www.nature.com/nrn/journal/v10/n6/pdf/nrn2648.pdf)).

**In Familiar** (`createNoradrenalineRegion` in `@familiar/neuromodulators`, `noradrenaline` in `bots.json`, `alarm.ts`)

- **Fast `alarm` (`0..1`):** floored by rank-1 safety needs, amygdala `fear` (`0.5×`), and cingulate `control` / large cerebellar `mismatch`, jumping on sudden need spikes or brainstem `startleOf` and decaying over `alarmDecaySeconds` (`5` s).
  - Scales `planner_weight = 1 − alarm²` and asserts `planner_offline = 1` above `0.8` until `alarm < 0.5` (recovering over `10` s), while accelerating main-loop ticks down to `150 ms`.
  - Fires `alarm_jump` and rate-limited `interrupt` (stopping the running skill while keeping the goal; max once per `20` s, raising the jump threshold from `0.5` to `0.7` after 5 interrupts in 5 min), stamps hippocampal `memoryTag`, and sets a protected `RETREAT_GOAL` (`doneWhen: "need safety below 0.5"`) if `alarm > 0.8` persists over `60` s.
- **Slow `search` (`0.05..0.95`):** integrates `gettingNowhere`, hypothalamic `unmet`, frontopolar counterfactual `explore` and fresh `novelty` bumps over `searchTimeConstantSeconds` (`60` s). Scales down `stay` via `search_switching` (`1.3 − search`), widens `instinct` choices above `0.6` (`widerOptions`), and after `30` s above `0.7` raises `rethink` and `replan` (`replan` also fires immediately on spatial displacement or top-drive shift).

## Acetylcholine

**Biological mechanism**

- Cholinergic projections from the basal forebrain, brainstem and striatal interneurons act across fast nicotinic and slower muscarinic receptors ([Ballinger et al. 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5036520)).
- High acetylcholine weights incoming sensory input over top-down expectations (tracking **expected uncertainty**; [Yu & Dayan 2005](https://princetonuniversity.github.io/NEU-PSY-502/_static/pdf/Class%208/Yu2005.pdf)) and switches hippocampus/cortex into **encoding**, whereas low acetylcholine during quiet rest or deep sleep enables **replay and consolidation** ([Hasselmo 2006](https://confluence.cornell.edu/download/attachments/89461995/Hasselmo%202006.pdf)). Brief prefrontal pulses mark cue detection ([Sarter & Lustig 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6609491)), and striatal cholinergic pauses align with dopamine bursts to gate learning ([Zhang & Cragg 2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC5670143)).

**In Familiar** (`createFocusRegion` in `@familiar/neuromodulators`, `focus` in `bots.json`, `focus.ts`)

- `focus` (`0.05..0.95`, forced to `0.05` while `asleep`) rises on `unfamiliar_place`, `predictions_failing` (recent reward surprises), colliculus `orienting` (`justNoticed`), amygdala `appeal` (`promising`), and cingulate `control` (or `conflict`, `mismatch`, `unexpected`), and falls when predictions hold in known areas.
- **Senses vs memory:** remembered chest contents (`data/<bot>/chests.json`, `trustHalfLifeMinutes = 10`) are trusted only while `trustOf(age) > focus` (`sensesVsMemory`), and `createAttention` shifts `AttentionBudget` toward live perception (`nearby = round(5 + 10 × focus)`, `remembered = round(8 − 6 × focus)`, halving `nearby` for 1 min if state size swamps).
- **Encoding, consolidation & cues:** scales initial episode strength (`memoryWrite`), restricts hippocampal replay and `consolidation` to safe calm rest (`alarm < 0.2` and `focus < LOW_FOCUS` `0.2`, or `inward`/`quiet` rest), fires a 2-tick confirmed `cuePulse` (`cue` signal, proposing heading skills at urgency `0.6` for `watchFor` targets), and gates dopamine step size via `surpriseLearning` and `eventLearning`.

## Oxytocin and endorphin-like social synchrony

**Biological mechanism**

- Hypothalamic oxytocin projections to the nucleus accumbens and central amygdala bind **specific partners' identities** to social reward and damp threat reactivity around trusted companions, promoting **parochial** in-group cooperation, food sharing and vigilance against distrusted rivals rather than indiscriminate stranger trust ([De Dreu et al. 2010](https://www.science.org/doi/10.1126/science.1189047); [Nave et al. 2015](https://pubmed.ncbi.nlm.nih.gov/26581735/); [Nature Human Behaviour 2020](https://www.nature.com/articles/s41562-020-0903-0)).
- Hominin camps scaled cohesion beyond one-on-one grooming through evening firelight, communal eating and synchronous activity, which engage **β-endorphin** warmth across multiple campmates at once ([Wiessner 2014](https://pmc.ncbi.nlm.nih.gov/articles/PMC4183312/); [Tarr, Launay & Dunbar 2016](https://royalsocietypublishing.org/doi/10.1098/rsos.160291)).

**In Familiar** (`createOxytocinRegion` and `BondStore` in `@familiar/neuromodulators`, `oxytocin` in `bots.json`, `playerOxytocinMoment` in `tpj.ts`, `socialNeeds` in `needs.ts`)

- **`BondStore` (`data/<bot>/bonds.json`):** maintains dyadic `SavedBond` (`{ trust, familiarity, reciprocity, lastSeen }`) per named player, starting at `strangerTrust` (`0.25`) and decaying slowly toward `strangerTrust` when unseen (`decayPerHour: 0.05`). Co-presence within 12 blocks (`observeCoPresence`) raises `trust` (`hearthRate: 0.08`) and `familiarity`, accelerated `2.5×` beside a lit hearth (`atHearthOf`) and `1.6×` during joint gaze or shared hearth work (`synchrony`). Discrete `recordAct` events update bonds on `shared` (`share_food`), `received` (nearby spoken food offer), `helped`, and `betrayed` (player attack, dropping trust by `betrayalDrop: 0.4`).
- **Workspace signals and social effects:** `createOxytocinRegion` publishes `oxytocin` (`resting: 0.2`, `timeConstantSeconds: 10` s) and group `synchrony` (`0..1`). `socialReliefOf` quiets the hypothalamic `affiliation` need (`1.45×` stronger at a hearth), `peerVigilanceFactor` damps vigilance for trusted campmates (`trust >= 0.4`, down to `0.35×`) while sharpening it slightly (`up to 1.25×`) toward distrusted peers (`trust < 0.2`), and `playerTpj` supplies partner trust and familiarity to `@familiar/region-tpj` (`ws.social`, gaze-following, joint goals, and grounded root words in `data/<bot>/lexicon.json`).

## Companion bodily signals and cross-modulator interactions

- **Body and hormonal companions:** endogenous opioid pain relief maps to brainstem `analgesia` (scaling shared medulla `hurt` by `1 - analgesia` during fight/flight) while hedonic `comfort` and `mood` live in `@familiar/region-insula` (`ws.feeling`); slow cortisol-like wear maps to hypothalamic `stress` (integrating `alarm`, `hurt`, `sick` and `fear`, darkening serotonin `outlook`); orexin/histamine wakefulness vs circadian sleep pressure maps to `reticular` continuous `arousal`, dusk/nightfall `sleepy` (`0.68 × nightness`, `0` by day), bedtime flip-flop (`bedtime.ts`) and `sleptAtAge` (`data/<bot>/body.json`); ghrelin/leptin hunger amplification emerges directly from `before² − after²` on `food_bar`; and endocannabinoid-like negative feedback appears in exponential baseline decay and local `habituation.ts`.
- **How the dials interact:** Doya (2002) mapped the classic four modulators to RL meta-parameters (reward error, horizon, exploration, learning rate), useful as a first scaffold though each real system spans multiple targets and timescales ([Avery & Krichmar 2017](https://www.frontiersin.org/journals/neural-circuits/articles/10.3389/fncir.2017.00108/full)). In Familiar, hunger and deficits non-linearly amplify dopamine reward; `focus` (expected noise/unfamiliarity) and `noradrenaline` (unexpected breakdown) split perceptual vs strategic adaptation; `focus` and cingulate `changeable` gate dopamine/amygdala/cerebellum plasticity; and prefrontal goals talk back through `watchFor` (`cuePulse`), `holdBack`, and effort/control loops. Per-bot temperaments are set directly via resting baselines and gains in `bots.json` ([DeYoung 2013](https://www.frontiersin.org/articles/10.3389/fnhum.2013.00762/full)).

## For Familiar

> **Engineering mappings:** time constants and curves are tuned in play (closest prior art: *Creatures*, where drives and reward followed homeostatic chemistry; [Grand, Cliff & Malhotra 1997](https://www.sussex.ac.uk/informatics/cogslib/reports/csrp/csrp434.pdf)). See [How the Brain Works](../../brain.md) and [Dopamine & Serotonin](../dopamine-and-serotonin.html).

All five `@familiar/neuromodulators` regions run at layer 0 every tick in `apps/run-bot/src/brain.ts` without calling one another or importing Minecraft types; every effect strength (`0..1`) degrades cleanly to neutral for `--regions` ablation runs (`pnpm test`, `pnpm dopamine-check`, `pnpm serotonin-check`, `pnpm noradrenaline-check`, `pnpm acetylcholine-check`, `pnpm neuro-check`, `pnpm brain-report`).

| Region | Package & translators | Signals & `Workspace` | Stores & `bots.json` | Live role in Familiar |
| --- | --- | --- | --- | --- |
| `dopamine` (`createDopamineRegion`) | `@familiar/neuromodulators` (`src/dopamine/`); `rewards.ts`, `cues.ts`, `situation-labels.ts`, `effort-spent.ts` | `dopamine`, `reward`, `surprise`, `bad_surprise`, `novelty`, `want`, `ws.wants`, `ws.surprises.reward` | `scorebook.json`, `novelty.json`; `personality` | OpAL `Scorebook` (`expected`, `benefit`, `cost`, `skill ⇒ need`), `skillValue`, `wantNow` / `holdNow` cues, `NoveltyMemory`, `wastedEffort` |
| `serotonin` (`createPatienceRegion`) | `@familiar/neuromodulators` (`src/serotonin/`); `needs.ts`, `drives.ts`, `selection-inputs.ts` | `patience`, `outlook` | `patience` | Quadratic need/stress `outlookFrom`, `Persistence` (`giveUpFactor`, `stay`, `LEAVE_SHORTENS`), `planningHorizon` (`2`–`5`), `brakeFactor` (`restraint`) |
| `noradrenaline` (`createNoradrenalineRegion`) | `@familiar/neuromodulators` (`src/noradrenaline/`); `alarm.ts`, `conditions.ts` | `alarm`, `alarm_jump`, `interrupt`, `planner_weight`, `planner_offline`, `search`, `search_switching`, `replan`, `rethink` | `noradrenaline` | Inverted-U `planner_offline` (`> 0.8` until `< 0.5`), rate-limited `interrupt`, 60 s `RETREAT_GOAL`, `memoryTag`, slow `search` & `replan` |
| `acetylcholine` (`createFocusRegion`) | `@familiar/neuromodulators` (`src/acetylcholine/`); `focus.ts` | `focus`, `cue` | `chests.json`, `memories.json`; `focus` | Chest `trustOf` vs live senses, `AttentionBudget`, `memoryWrite` vs calm `consolidation` (`focus < 0.2`), 2-tick `cuePulse`, surprise-gated learning |
| `oxytocin` (`createOxytocinRegion`) | `@familiar/neuromodulators` (`src/oxytocin/`); `tpj.ts`, `needs.ts` | `oxytocin`, `synchrony` | `bonds.json`; `oxytocin` | Parochial `BondStore` (`trust`, `familiarity`, `reciprocity` from hearth co-presence, `share_food` & betrayal), `socialReliefOf` (`affiliation`), `peerVigilanceFactor`, trust for `tpj` |
| Companion body & feeling regions | `@familiar/region-hypothalamus`, `@familiar/region-brainstem` (`medulla`, `reticular`), `@familiar/region-insula` | `ws.needs`, `stress`, `desperate`, `unmet`, `air`, `hunger`, `hurt`, `sick`, `urge`, `arousal`, `sleepy`, `upper_rate`, `analgesia`, `ws.feeling` | `targets.json`, `body.json`; `drives`, `medulla`, `arousal`, `insula` | Needs (`illness`, `affiliation`, `food_bar`, etc.) & `clock`, slow `stress`, `arousal` & dusk bedtime flip-flop, fight/flight `analgesia`, 6-feeling `ws.feeling` & `mood` |

## Sources

- [Marder 2012, Neuromodulation of neuronal circuits: back to the future](https://scholarworks.brandeis.edu/esploro/outputs/journalArticle/Neuromodulation-of-neuronal-circuits-back-to/9923906586701921)
- [Berke 2018, What does dopamine mean?](https://pmc.ncbi.nlm.nih.gov/articles/PMC6358212)
- [Salamone & Correa 2012, The mysterious motivational functions of mesolimbic dopamine](https://pmc.ncbi.nlm.nih.gov/articles/PMC4450094)
- [Collins & Frank 2014, Opponent actor learning (OpAL)](https://ski.clps.brown.edu/papers/CollinsFrank_OpAL_psyrev.pdf)
- [Berridge & Kringelbach 2015, Pleasure systems in the brain](https://pmc.ncbi.nlm.nih.gov/articles/PMC4425246/)
- [Cohen, Amoroso & Uchida 2015, Serotonergic neurons signal reward and punishment on multiple timescales](https://pmc.ncbi.nlm.nih.gov/articles/PMC4389268)
- [Miyazaki et al. 2018, Reward probability and timing uncertainty alter cell firing in dorsal raphe](https://ideas.repec.org/a/nat/natcom/v9y2018i1d10.1038_s41467-018-04496-y.html)
- [Matias et al. 2017, Activity patterns of serotonin neurons underlying cognitive flexibility](https://elifesciences.org/articles/20552)
- [Poe et al. 2020, Locus coeruleus: a new look at the blue spot](https://pmc.ncbi.nlm.nih.gov/articles/8991985)
- [Yu & Dayan 2005, Uncertainty, neuromodulation, and attention](https://princetonuniversity.github.io/NEU-PSY-502/_static/pdf/Class%208/Yu2005.pdf)
- [Gilzenrat et al. 2010, Pupil diameter tracks changes in control state predicted by adaptive gain theory of locus coeruleus](https://pmc.ncbi.nlm.nih.gov/articles/PMC3403821)
- [Cahill & McGaugh 1998, Mechanisms of emotional arousal and lasting declarative memory](https://personal.utdallas.edu/~tres/memory/emotional/mcgaugh.pdf)
- [Arnsten 2009, Stress signalling pathways that impair prefrontal cortex structure and function](https://www.nature.com/nrn/journal/v10/n6/pdf/nrn2648.pdf)
- [Hasselmo 2006, The role of acetylcholine in learning and memory](https://confluence.cornell.edu/download/attachments/89461995/Hasselmo%202006.pdf)
- [Sarter & Lustig 2019, Cholinergic transients in prefrontal cortex and cue detection](https://pmc.ncbi.nlm.nih.gov/articles/PMC6609491)
- [Zhang & Cragg 2017, Pauses in striatal cholinergic interneurons](https://pmc.ncbi.nlm.nih.gov/articles/PMC5670143)
- [De Dreu et al. 2010, The neuropeptide oxytocin regulates parochial altruism in intergroup conflict](https://www.science.org/doi/10.1126/science.1189047)
- [Nave, Camerer & McCullough 2015, Does oxytocin increase trust in humans?](https://pubmed.ncbi.nlm.nih.gov/26581735/)
- [Wiessner 2014, Embers of society: firelight talk among the Ju/'hoansi Bushmen](https://pmc.ncbi.nlm.nih.gov/articles/PMC4183312/)
- [Tarr, Launay & Dunbar 2016, Silent disco: dancing in synchrony leads to elevated pain thresholds and social closeness](https://royalsocietypublishing.org/doi/10.1098/rsos.160291)
- [Avery & Krichmar 2017, Neuromodulatory systems and their interactions](https://www.frontiersin.org/journals/neural-circuits/articles/10.3389/fncir.2017.00108/full)
- [Grand, Cliff & Malhotra 1997, Creatures: artificial life autonomous software agents](https://www.sussex.ac.uk/informatics/cogslib/reports/csrp/csrp434.pdf)
