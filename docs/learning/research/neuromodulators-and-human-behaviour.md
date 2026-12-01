# Neuromodulators and Human Behaviour

Fast neurotransmitters (glutamate, GABA) carry point-to-point signals in 1–10 ms. Neuromodulators carry no content; broadcast from small brainstem and forebrain nuclei over hundreds of milliseconds to hours, they re-parameterise receiving circuits—changing gain, plasticity, persistence, and exploration ([Marder 2012](https://scholarworks.brandeis.edu/esploro/outputs/journalArticle/Neuromodulation-of-neuronal-circuits-back-to/9923906586701921)). In Familiar, regions, Jev, and `ClaudePlanner` carry content while `@familiar/neuromodulators` adjusts their thresholds, horizons, and weights.

| System | Biological source | Primary signal | Timescale | Evidence |
|---|---|---|---|---|
| **Dopamine** | Midbrain SNc & VTA | Reward prediction error, incentive salience ("wanting"), effort-reward gain | Sub-second bursts; second-to-minute ramps | Strong core; tonic/causal details debated |
| **Serotonin** | Brainstem raphe nuclei | Expected near-future outlook, patience, harm-avoidant restraint | Sub-second blips; tens of seconds to minutes | Solid rodent recordings; unified theory debated |
| **Noradrenaline** | Locus coeruleus (LC) | Urgent state change (`alarm`), unexpected uncertainty & task switching (`search`) | Sub-second bursts; seconds to minutes | Strong for arousal, memory stamping, and PFC gating |
| **Acetylcholine** | Basal forebrain, brainstem, striatal interneurons | Sensory precision vs. prior memory, cue detection, encode vs. consolidate gate | 0.2 s pulses/pauses; tens of seconds | Strong for attention and memory encoding |
| **Oxytocin & $\mu$-opioids** | Hypothalamus; hedonic hotspots | Parochial partner bonding, synchronous group warmth, hedonic "liking" | Seconds to days | Strong in mammals; human spray-trust failed replication |

---

## 1. Dopamine

- **Biology & behaviour:** Substantia nigra pars compacta (SNc, ~200k–420k human neurons) innervates dorsal striatum (habits/movement), while ventral tegmental area (VTA, ~60k–65k) innervates nucleus accumbens and prefrontal cortex ([cell-count review](https://pmc.ncbi.nlm.nih.gov/articles/PMC4266033)). Phasic firing encodes reward prediction error (bursting above ~30 Hz when outcomes beat expectations, dipping below ~5 Hz when worse), alongside motivational ramps toward goals ([Berke 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6358212); rival causal-retrospective accounts remain debated, [The Transmitter 2024](https://www.thetransmitter.org/dopamine/reconstructing-dopamines-link-to-reward/)). In mouse tail-of-striatum, a distinct dopamine stream signals value-free action-repetition error ([Sainsbury Wellcome Centre 2025](https://www.sainsburywellcome.org/research-news/scientists-discover-new-way-brain-learns)). Behaviorally, dopamine governs **effort allocation and "wanting"**, not hedonic "liking": dopamine-depleted rats still enjoy sweet food yet choose effortless chow over lever-pressing ([Salamone & Correa 2012](https://pmc.ncbi.nlm.nih.gov/articles/PMC4450094)), and striatal dopamine asymmetrically weights Go vs. No-Go learning ([Collins & Frank 2014](https://ski.clps.brown.edu/papers/CollinsFrank_OpAL_psyrev.pdf)).
- **In Familiar (`packages/neuromodulators/src/dopamine/`):** `createDopamineRegion` evaluates signed changes in hypothalamic needs (`needChangeReward`), reward rules (`playerRewards`), curiosity (`data/<bot>/novelty.json`), situation-worth shifts, and `wastedEffort`. It shares `dopamine` (tonic recent-reward level around `personality.restingDA`), `reward`, `novelty`, `surprise`, `bad_surprise`, and `want` (plus `ws.wants` and approach cue proposals), while teaching `Scorebook` (`data/<bot>/scorebook.json`) expected skill payoff, per-need `reliefOf`, and `effortOf` read by `@familiar/basal-ganglia`.

---

## 2. Serotonin

- **Biology & behaviour:** Dorsal raphe neurons broadcast across the forebrain through 14 receptor subtypes. In mouse recordings, ~41% of dorsal raphe serotonin neurons track reward-rich vs. punishment-rich blocks over tens of seconds to minutes—unlike dopamine cells ([Cohen, Amoroso & Uchida 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4389268))—and recent syntheses model serotonin as encoding prospective value plus its rate of change ([University of Ottawa 2025](https://www.uottawa.ca/faculty-medicine/news-all/uottawa-led-research-team-deciphering-what-serotonin-saying-inside-our-brains)). Optogenetic raphe activation extends waiting for delayed reward (17.5 s vs. 12.0 s, [OIST 2014](https://www.oist.jp/node/16305)), but only when reward probability is high (75% vs. 25–50%, [Miyazaki et al. 2018](https://ideas.repec.org/a/nat/natcom/v9y2018i1d10.1038_s41467-018-04496-y.html)), whereas silencing raphe neurons slows abandoning formerly rewarding cues ([Matias et al. 2017](https://elifesciences.org/articles/20552)). Depleting serotonin in healthy humans shifts impulsivity and retaliation rather than inducing sadness.
- **In Familiar (`packages/neuromodulators/src/serotonin/`):** `createPatienceRegion` computes `outlook` from `ws.needs` and uncounted `stress` (`stressOnOutlook`), smoothing it into `patience` (`PATIENCE_SIGNAL`). `patience` lengthens `planningHorizon` for `ClaudePlanner`, scales persistence before giving up (`createPersistence`, weighted by `chanceOfPayoff`), and strengthens basal-ganglia `restraint` (`brakeFactor`) on costly actions. Affective `mood` is kept separate in `@familiar/region-insula` (`ws.feeling.mood`).

---

## 3. Noradrenaline

- **Biology & behaviour:** Roughly 22k–51k human locus coeruleus (LC) neurons project brain-wide, silent in REM sleep and peaking near 5–6 Hz under acute stress ([Poe et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/8991985)). Phasic LC bursts on a moderate baseline sharpen task focus, whereas elevated tonic firing tracks unexpected uncertainty—when the current task model fails—promoting disengagement and exploration ([Yu & Dayan 2005](https://princetonuniversity.github.io/NEU-PSY-502/_static/pdf/Class%208/Yu2005.pdf); [Gilzenrat et al. 2010](https://pmc.ncbi.nlm.nih.gov/articles/PMC3403821)). Post-event adrenergic/noradrenergic surges stamp emotional episodes into amygdala-hippocampal memory ([Cahill & McGaugh 1998](https://personal.utdallas.edu/~tres/memory/emotional/mcgaugh.pdf)), while high catecholamine surges reversibly take prefrontal planning offline in favour of rapid subcortical responses ([Arnsten et al.](https://www.scientificamerican.com/article/this-is-your-brain-in-meltdown/)).
- **In Familiar (`packages/neuromodulators/src/noradrenaline/`):** `createNoradrenalineRegion` maintains two dials:
  - **`alarm` (fast):** Driven by rank-1 safety needs, amygdala `fear`, cingulate `control` (or large cerebellar `mismatch`), and `startle`. Scales `planner_weight = 1 − alarm²`, sets `planner_offline` above `0.8` (recovering below `0.5`), fires rate-limited `interrupt` jumps (`> 0.5` in 1 s), stamps hippocampal memory salience, and forces a protected `RETREAT_GOAL` after 60 s above `0.8`.
  - **`search` (slow):** Driven by `gettingNowhere`, hypothalamic `unmet`, and frontopolar `explore`. Lowers basal-ganglia `stay` inertia (`switching`), widens `instinct` candidate options above `0.6`, and triggers `replan` / `rethink` after 30 s above `0.7`.

---

## 4. Acetylcholine

- **Biology & behaviour:** Basal forebrain, brainstem, and striatal cholinergic interneurons act via fast nicotinic and slower muscarinic receptors ([Ballinger et al. 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5036520)). High acetylcholine weights live sensory input and enables synaptic encoding, while low acetylcholine during quiet rest and deep sleep permits hippocampal replay and consolidation ([Hasselmo 2006](https://confluence.cornell.edu/download/attachments/89461995/Hasselmo%202006.pdf); [Yu & Dayan 2005](https://princetonuniversity.github.io/NEU-PSY-502/_static/pdf/Class%208/Yu2005.pdf)). Prefrontal cholinergic transients trigger the shift from scanning to cue-directed action ([Sarter & Lustig 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6609491)), and ~200 ms pauses in striatal cholinergic interneurons align with phasic dopamine learning windows ([Zhang & Cragg 2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC5670143)).
- **In Familiar (`packages/neuromodulators/src/acetylcholine/`):** `createFocusRegion` integrates unfamiliar places, `predictions_failing`, colliculus `just_noticed`, amygdala `appeal`, and cingulate `control` into `focus` (`FOCUS_SIGNAL`, forced low while asleep). `focus` governs live-sense vs. stored-memory trust (`trustOf`), thalamic `AttentionBudget` (`createAttention`), surprise-scaled dopamine learning, hippocampal memory writing vs. calm rest consolidation (`focus < LOW_FOCUS`), and `cue` pulses (`CUE_SIGNAL`, proposing watched targets at urgency `0.6`).

---

## 5. Oxytocin, Arousal, and Homeostatic Interactions

- **Social & homeostatic coupling:** Hedonic pleasure ("liking") relies on tiny opioid hotspots distinct from dopamine motivation ([Berridge & Kringelbach 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4425246/)). Oxytocin supports selective partner bonds rather than indiscriminate trust—human intranasal trust effects failed large replications ([Nave et al. 2015](https://pubmed.ncbi.nlm.nih.gov/26581735/); [Nature Human Behaviour 2020](https://www.nature.com/articles/s41562-020-0903-0))—and synchronous group activity recruits endorphin bonding. Similarly, human stress-to-habit switches failed preregistered exact replications ([Smeets et al. 2023](https://research.tilburguniversity.edu/en/publications/does-stress-consistently-favor-habits-over-goal-directed-behavior/)). Across timescales, hypothalamic/brainstem homeostatic and sleep-wake states modulate fast chemical dials while prefrontal/cingulate cortex regulates neuromodulator nuclei top-down ([Avery & Krichmar 2017](https://www.frontiersin.org/journals/neural-circuits/articles/10.3389/fncir.2017.00108/full)), moving well beyond Doya's one-modulator-per-RL-parameter sketch and single-gene personality myths ([DeYoung 2013](https://www.frontiersin.org/articles/10.3389/fnhum.2013.00762/full); prior artificial-life precedent in [Grand, Cliff & Malhotra 1997](https://www.sussex.ac.uk/informatics/cogslib/reports/csrp/csrp434.pdf)).

### Live Signals Across Familiar (`apps/run-bot/src/brain.ts`)

| Module | Package | Live Signals & Stores |
|---|---|---|
| **Oxytocin & Synchrony** | `@familiar/neuromodulators` (`src/oxytocin/`) | Updates per-peer `{ trust, familiarity, reciprocity, lastSeen }` in `data/<bot>/bonds.json` from co-presence, hearth/gaze synchrony, `share_food`, and betrayal; shares `oxytocin` and `synchrony`, relieves `affiliation` (`socialReliefOf`), and scales parochial threat vigilance (`peerVigilanceFactor`). |
| **Medullary Vitals** | `@familiar/region-brainstem`, `@familiar/minecraft-brain/src/medulla.ts` | Shares only the 4 vanilla-accessible vital signals (`air`, `hunger`, `hurt` dulled by `1 - analgesia`, `sick`) plus `urge` (`need_air`, `eat_to_heal`, `cure`, `eat_when_starving`). |
| **Reticular Arousal** | `@familiar/region-brainstem` (`arousal.ts`, `reticular-region.ts`) | Computes `arousal`, dusk/nightfall `sleepy` (`0.68 * nightness`), sleep `depth`, `upper_rate` / `upper_paused`, `quiet`, and `frazzled`; `wakeDrive` responds to `alarm`, `threat`, `startle`, acute `hurt` drops, and `urge`. |
| **Hypothalamic Drives** | `@familiar/region-hypothalamus`, `@familiar/minecraft-brain/src/needs.ts` | Computes `ws.needs` (`food_bar`, `health`, `danger`, `night_light`, `tools`, `food_stock`, `torches`, `illness` via `bodyNeeds`, and `affiliation` via `socialNeeds`), body `clock`, and slow `stress`. |
| **Insular Feeling** | `@familiar/region-insula`, `@familiar/minecraft-brain/src/insula.ts` | Restates internal signals into `ws.feeling`: 6 feelings (`hungry`, `hurting`, `sick`, `short of breath`, `afraid`, `tense`), overall `comfort`, slow `mood` (comfort + reward surprises), and `uneasy`. |

---

## Sources

- [Marder 2012, neuromodulation of neuronal circuits](https://scholarworks.brandeis.edu/esploro/outputs/journalArticle/Neuromodulation-of-neuronal-circuits-back-to/9923906586701921)
- [Berke 2018, "What does dopamine mean?"](https://pmc.ncbi.nlm.nih.gov/articles/PMC6358212)
- [Salamone & Correa 2012, dopamine and effort](https://pmc.ncbi.nlm.nih.gov/articles/PMC4450094)
- [Collins & Frank 2014, OpAL striatal model](https://ski.clps.brown.edu/papers/CollinsFrank_OpAL_psyrev.pdf)
- [Cohen, Amoroso & Uchida 2015, dorsal raphe serotonin](https://pmc.ncbi.nlm.nih.gov/articles/PMC4389268)
- [Miyazaki et al. 2018, serotonin, confidence, and patience](https://ideas.repec.org/a/nat/natcom/v9y2018i1d10.1038_s41467-018-04496-y.html)
- [Matias et al. 2017, serotonin and uncertainty](https://elifesciences.org/articles/20552)
- [Poe et al. 2020, locus coeruleus review](https://pmc.ncbi.nlm.nih.gov/articles/8991985)
- [Yu & Dayan 2005, expected vs. unexpected uncertainty](https://princetonuniversity.github.io/NEU-PSY-502/_static/pdf/Class%208/Yu2005.pdf)
- [Cahill & McGaugh 1998, adrenergic arousal and memory](https://personal.utdallas.edu/~tres/memory/emotional/mcgaugh.pdf)
- [Hasselmo 2006, acetylcholine in encoding vs. consolidation](https://confluence.cornell.edu/download/attachments/89461995/Hasselmo%202006.pdf)
- [Sarter & Lustig 2019, prefrontal cholinergic cue detection](https://pmc.ncbi.nlm.nih.gov/articles/PMC6609491)
- [Berridge & Kringelbach 2015, pleasure systems in the brain](https://pmc.ncbi.nlm.nih.gov/articles/PMC4425246/)
- [Avery & Krichmar 2017, neuromodulatory systems and models](https://www.frontiersin.org/journals/neural-circuits/articles/10.3389/fncir.2017.00108/full)
- [Grand, Cliff & Malhotra 1997, Creatures biochemical drives](https://www.sussex.ac.uk/informatics/cogslib/reports/csrp/csrp434.pdf)
