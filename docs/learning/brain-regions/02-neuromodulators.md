# Neuromodulators

Nov 11, 2026 · @Stephen Qiao

How the brain's chemical dials drive human behaviour, and how to model each one in a Familiar bot.

## At a glance

A fast neurotransmitter (glutamate, GABA) carries a message from one cell to the next in about 1 to 10 milliseconds. A neuromodulator does not carry the message. It changes how the receiving circuit handles messages: how strongly it responds, how easily it learns, which mode it is in. Modulators are broadcast from tiny clusters of cells to large parts of the brain and act over hundreds of milliseconds to hours ([Marder 2012](https://scholarworks.brandeis.edu/esploro/outputs/journalArticle/Neuromodulation-of-neuronal-circuits-back-to/9923906586701921)). In Familiar, the Arbiter, Jev and the LLM planner are the wiring. A dial never carries content; it only changes their settings.

| Chemical | Made in | What it mainly signals | Timescale | Evidence strength |
| --- | --- | --- | --- | --- |
| Dopamine | Midbrain (SNc, VTA) | "Better or worse than expected" and "worth the effort now" | Bursts under 1 s; ramps of seconds; receptor change over months | Strong core, details debated |
| Serotonin | Brainstem raphe nuclei | "How good does the near future look", so how patient and careful to be | Blips of \~0.3 s; level drifts over tens of seconds to minutes; adaptation over weeks | Mixed; mostly mouse data, theory debated |
| Noradrenaline | Locus coeruleus (brainstem) | "Something matters or something changed" | Bursts under 1 s; arousal level over seconds to minutes | Strong for arousal and memory; theories debated |
| Acetylcholine | Basal forebrain, brainstem, striatal interneurons | "Trust your senses and learn this now" | Pulses of 0.2 s to seconds; level over tens to hundreds of seconds | Strong for attention and new learning |
| Opioids | Many small sites, including "hedonic hotspots" | Pleasure ("liking"), pain relief | Seconds to minutes | Strong in rats, extrapolated to humans |
| Adrenaline, cortisol | Adrenal glands | Emergency now (adrenaline); "mobilise for a long haul" (cortisol) | Seconds; then hours | Strong |
| Orexin, histamine | Hypothalamus | "Stay awake" | Minutes to hours | Strong |
| Adenosine | By-product of energy use everywhere | "You have been awake a long time" | Builds over the waking day | Strong |
| Ghrelin, leptin | Stomach, fat | Hunger and fuel stores | Minutes to days | Strong |
| Oxytocin, vasopressin | Hypothalamus | Bonding and social salience | Seconds to days | Strong in animals, weak in humans |

## Dopamine

**Where it comes from**

- Two midbrain clusters: the substantia nigra pars compacta (SNc, about 200,000 to 420,000 cells in humans) and the ventral tegmental area (VTA, about 60,000 to 65,000) ([cell-count review](https://pmc.ncbi.nlm.nih.gov/articles/PMC4266033)).
- SNc feeds the dorsal striatum (movement, habits). VTA feeds the nucleus accumbens (motivation) and prefrontal cortex.
- In the striatum it boosts "go" cells and quiets "no-go" cells (a useful model, not literal anatomy).

**What it signals**

- Reward prediction error (RPE): a brief burst when things go better than expected, a dip when worse, nothing when as expected. Background firing is about 5 Hz; bursts exceed 30 Hz.
- Burst timing (starts about 70 to 100 ms after the event, lasts under 200 ms) could not be verified in this research.
- It also ramps up near a goal and reacts to novelty, threats and movement. Different cell groups carry different signals.
- New (2025, one lab, mice): tail-of-striatum dopamine carries a value-free "action prediction error", a habit signal for "did I do what I usually do here?" ([Sainsbury Wellcome Centre](https://www.sainsburywellcome.org/research-news/scientists-discover-new-way-brain-learns)).

**What it does to behaviour**

- It sets the exchange rate between effort and reward, not what you prefer. Rats on dopamine blockers still prefer the good food but stop pressing a lever for it and eat the free chow ([Salamone & Correa 2012](https://pmc.ncbi.nlm.nih.gov/articles/PMC4450094)).
- It drives "wanting", not "liking". Rats with about 1% of normal dopamine still show normal pleasure reactions.
- It tilts learning. Parkinson's patients off medication learn better from bad outcomes; on medication, better from good ones ([Collins & Frank 2014](https://ski.clps.brown.edu/papers/CollinsFrank_OpAL_psyrev.pdf)).
- For working memory the effect is an inverted U: too little or too much both hurt.

**Too much / too little**

- Too little (Parkinson's, blockers): slow, low effort, picks the easy option, over-learns from punishment.
- Too much (agonist drugs, psychosis): impulsive, risk-seeking, sees meaning in noise. In 3,090 treated Parkinson's patients, 13.6% had an impulse-control disorder such as gambling; 17.1% on a dopamine agonist versus 6.9% without ([Voon et al. 2017](https://www.repository.cam.ac.uk/bitstream/1810/263134/1/Voon_et-al-2017-The_Lancet_Neurology-AM.pdf)).

**Still debated**

- Whether RPE should be extended or replaced. The rival ANCCR model (dopamine marks causes by looking backward) beat a simple RPE model in 11 experiments but is contested ([The Transmitter](https://www.thetransmitter.org/dopamine/reconstructing-dopamines-link-to-reward/)).
- Whether a separate slow "tonic" signal exists, or whether it is the fast signal smoothed over time ([Berke 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6358212)).

**For Familiar**

- Two signals from one stream. `da_phasic` is the surprise: reward minus expected reward, where reward is a drop in a drive (hunger falls, danger escaped, a goal reached, a friendly exchange). `DA` (0 to 1) is a leaky average of recent reward over 1 to 5 minutes.
- `da_phasic` updates skill values. In the Arbiter, keep a learned benefit and a learned cost per skill (the OpAL model): score = benefit weight × benefit − cost weight × cost.
- `DA` shifts those two weights. High: costly but rich options win (a long expedition, a big build, a trade run). Low: easy options win (stay near base, do simple chores). It also sets vigour and the go threshold.
- Do not wire `DA` to happiness. Whether dopamine raises exploration is debated, so do not tie it to choice randomness.

### Dopamine plan for Familiar

Dopamine in the bot does two jobs: it teaches the bot which actions pay off, and it sets how much effort the bot will spend right now. It is not a happiness score. Everything below is a design proposal that will need tuning in play.

**1. What counts as a reward**

A reward is any moment a need gets smaller. Scale it by how big the need was: bread is worth a lot when starving and almost nothing when full.

| Need | Minecraft signal that it dropped |
| --- | --- |
| Hunger | Food bar goes up |
| Safety | Health regenerates; a hostile mob dies or is out of range; the bot reaches shelter or light |
| Rest | Slept through the night |
| Having enough | Gained an item it was short of (first tools, food stock, torches) |
| Progress | A planner sub-goal finished; a new tool tier; an advancement unlocked |
| Curiosity | First time seeing a biome, structure, mob or item |
| Social | A trade completed; help given or received; a friendly chat |

Negative reward: damage taken, death, lost items, a failed skill, wasted time.

**2. Expectations (the scorebook)**

For each skill in each coarse situation, store how good it usually turns out. Describe the situation with four or five labels only: day or night; safe or threatened; hungry or fed; at base, on the surface or underground; alone or with others. Every entry starts at 0.

**3. Surprise after every skill**

```
surprise = reward received - reward expected
expected += 0.1 * surprise
```

- Positive: do this more in this situation. Negative: do this less here. Zero: nothing to learn.
- Keep two numbers per skill, a learned benefit and a learned cost. Positive surprises raise the benefit; negative ones raise the cost.

**4. The slow background level**

`DA` (0 to 1) is a fading average of recent rewards over the last few minutes. In the Arbiter:

```
score = (benefit weight * benefit) - (cost weight * cost)
```

- High `DA` raises the benefit weight and lowers the cost weight: the bot takes on costly but rewarding tasks and moves with more energy.
- Low `DA` does the opposite: the bot sticks to cheap, safe options near base.

**5. Wanting what it sees**

Real dopamine fires at the cue that predicts a reward, not only at the reward. When something linked to past reward comes into view (a chest, a village, ripe crops, a friendly player), give a small boost to skills that head toward it, sized from the scorebook.

**6. Novelty bonus that wears off**

The first time the bot meets something new, give a one-off reward. Halve it each time it sees the same thing again.

**7. Guardrails**

- Reward loops (repeating one cheap trick): only reward real drops in a need, and shrink repeated rewards from the same source.
- Giving up forever: keep a floor on `DA` (for example 0.15) and let it drift back to the bot's resting level.
- Overreacting to luck: the small learning step (0.1) handles this.
- Death: a large negative surprise for the skill and situation that led to it.

**8. Personality**

Give each bot its own resting `DA` level (eager or cautious), learning step (quick to change its mind or stubborn) and novelty bonus size (explorer or creature of habit).

**9. Build order**

1. Reward signals from need drops
2. Scorebook and surprise
3. `DA` wired into the Arbiter
4. Guardrails
5. Novelty bonus
6. Wanting cues
7. Per-bot personality settings

**10. Tests**

- Effort: force `DA` low. The bot should still prefer the better option but choose the easy one.
- Learning: put food in a chest ten times. The surprise should shrink toward zero.
- Disappointment: empty the chest. The bot should show a negative surprise and gradually stop checking.
- Ablation: run the same world with dopamine switched off and compare goals completed, deaths and variety of behaviour.

## Serotonin

**Where it comes from**

- The raphe nuclei in the brainstem, mainly the dorsal raphe, which sprays most of the forebrain. The usual figure is a few hundred thousand cells in humans; the exact counts could not be verified in this research.
- 14 receptor types. Some calm cells, some excite them, so "more serotonin" has no single meaning at circuit level.
- About 90% of body serotonin is in the gut, and it cannot cross into the brain. Gut and brain serotonin are separate pools.

**What it signals**

- No agreed theory. Live ideas: patience, holding back when harm is predicted, a slow readout of how good things are, flexibility when rules change.
- Leading synthesis (debated): a 2025 Nature paper says serotonin tracks the expected value of the near future plus how fast that is changing ([University of Ottawa](https://www.uottawa.ca/faculty-medicine/news-all/uottawa-led-research-team-deciphering-what-serotonin-saying-inside-our-brains)).
- In mouse recordings about 41% of serotonin cells shifted their background firing between reward-rich and punishment-rich blocks, over tens of seconds to minutes. Dopamine cells showed none of this ([Cohen et al. 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4389268)).

**What it does to behaviour**

- Patience. Switching on serotonin cells made mice wait longer for a reward that never came: 17.5 s versus 12.0 s (5 mice) ([OIST 2014](https://www.oist.jp/node/16305)).
- The effect needs confidence. It appeared when reward was 75% likely, not at 50% or 25% ([Miyazaki et al. 2018](https://ideas.repec.org/a/nat/natcom/v9y2018i1d10.1038_s41467-018-04496-y.html)). So it is "keep going, it is worth it", not blind persistence.
- Letting go. Silencing serotonin cells slowed mice in dropping a cue that had stopped paying ([Matias et al. 2017](https://elifesciences.org/articles/20552)).
- In people, lowering serotonin by diet shifts style more than mood: more small-soon choices, less holding back, more retaliation to unfair offers. Small studies; treat as suggestive.

**Too much / too little**

- Lower: impatient, reactive, retaliatory. The link to aggression is real but small (debated).
- Higher: patient, cautious, harm-averse. A sudden rise is not simply calming: a single antidepressant dose raises fear in rodents, while weeks of dosing lowers it.

**Still debated**

- Depression. A 2022 review found no consistent evidence that low serotonin causes depression. A 36-author reply said it went too far. Both sides agree that "one chemical imbalance" was never the real theory ([King's College London](https://www.kcl.ac.uk/news/a-response-to-the-serotonin-theory-of-depression-a-systematic-umbrella-review-of-the-evidence)).
- Antidepressants seem to shift emotional bias within days; mood follows over 2 to 6 weeks.
- "Serotonin = discount factor" (how much future rewards count) is a handy engineering metaphor with partial support, not settled biology.

**For Familiar**

- `patience` (0 to 1): a leaky average, over tens of seconds to minutes, of how good the near future looks (safe, fed, lit, tools in hand, goal progress), plus a small term for rising or falling.
- It changes: the planner's horizon (willing to smelt, farm, build shelter), the Arbiter's bar for abandoning the current skill (scaled by the estimated chance of payoff), and the brake on actions predicted to cause harm.
- Low: grabs what is in front of it, quits early, rushes the mob, hits back. High: waits, persists, avoids harm, with a risk of over-persisting.
- Keep `mood` as its own slower variable (a running average of recent surprises). Do not wire "low serotonin = sad bot".

## Noradrenaline

**Where it comes from**

- One tiny brainstem cluster, the locus coeruleus (LC, "blue spot"): roughly 22,000 to 51,000 cells in humans (approximate), about 3,000 in rodents, reaching nearly the whole brain ([Poe et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/8991985)).
- Firing range is narrow: near silent in REM sleep, up to 5 to 6 Hz under stress.

**What it signals**

- Adaptive gain theory (debated, most influential): the LC turns up the responsiveness of cortex. Short bursts on a low baseline mean focused work. A raised baseline means distractible and ready to switch tasks.
- Unexpected uncertainty (debated): it rises when the whole current model of the situation looks wrong, as opposed to ordinary known noise ([Yu & Dayan 2005](https://princetonuniversity.github.io/NEU-PSY-502/_static/pdf/Class%208/Yu2005.pdf)).
- In a human task with shrinking payoff, resting pupil size peaked on the trial where people quit. Effects were modest ([Gilzenrat et al. 2010](https://pmc.ncbi.nlm.nih.gov/articles/PMC3403821)).

**What it does to behaviour**

- Stamps emotional events into memory. Adrenaline just after an event strengthens the memory through noradrenaline in the amygdala, and beta-blockers remove the effect in humans ([Cahill & McGaugh 1998](https://personal.utdallas.edu/~tres/memory/emotional/mcgaugh.pdf)).
- At high levels it takes the prefrontal cortex (the planning system) offline and hands control to habit and threat circuits. This is reversible ([Arnsten et al.](https://www.scientificamerican.com/article/this-is-your-brain-in-meltdown/)).

**Too much / too little**

- Too low: drowsy, inattentive, stuck on a failing strategy.
- Too high: jumpy, distractible, plan-hopping, planner offline, over-remembering threats.

**Still debated**

- Pupil size is not a clean noradrenaline gauge. Other brain areas track the pupil just as well.
- The LC has sub-groups with different targets, so one dial is a simplification.
- Whether noradrenaline sets exploration, learning rate or both.

**For Familiar**

- Split it in two. `alarm` (fast): rises in under a second on damage, a hostile mob or a big surprise; decays in 20 to 60 s. `search` (slow): rises as reward per minute on the current task falls, or as predictions keep failing; falls with steady success.
- `alarm` shifts Arbiter weight from the LLM planner to reflexes and Jev, with slow recovery. A large spike fires an interrupt: abort the plan step, clear the working set, re-plan with fresh perception. Rate-limit it.
- `alarm` in the minute after an event sets how strongly the episode is stored, capped at the top end.
- `search` raises the Arbiter's willingness to switch goals and widens the options considered: "this isn't working, try something else".

## Acetylcholine

**Where it comes from**

- Three separate brain systems: basal forebrain (to cortex, hippocampus, amygdala), brainstem (to thalamus), and interneurons inside the striatum (only 1 to 2% of striatal cells).
- Two receptor families: fast nicotinic channels and slower muscarinic receptors. So it works as both a quick signal and a slow dial ([Ballinger et al. 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5036520)).

**What it signals**

- Encode versus consolidate (well supported): high acetylcholine lets incoming input dominate and switches learning on. Low acetylcholine (quiet rest, deep sleep) lets memory replay and consolidate ([Hasselmo 2006](https://confluence.cornell.edu/download/attachments/89461995/Hasselmo%202006.pdf)).
- Expected uncertainty (debated): "my cues here are known to be unreliable, lean on the raw senses".
- Cue detection: a brief pulse in prefrontal cortex marks the moment a cue is detected and behaviour switches from scanning to acting. Creating the pulse artificially makes mice report cues that were not there ([Sarter & Lustig 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6609491)).
- In the striatum, a pause of about 200 ms, starting about 90 ms after a salient event, lines up with dopamine bursts. It may open a "learn now" window (debated) ([Zhang & Cragg 2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC5670143)).

**What it does to behaviour**

- Supports sustained attention and new memories. Scopolamine (a blocker) stops people forming new memories but spares old ones.
- Raising it at the wrong time hurts: a booster drug given after learning and before sleep impaired memory after sleep.

**Too much / too little**

- Too low: cannot learn new facts, misses cues, runs on expectations, confabulates (the picture of anticholinergic delirium).
- Too high: swamped by sensory detail, false detections, poor consolidation.

**Still debated**

- "Acetylcholine = learning rate" is the weakest slot in the classic mapping. Attention and the encode/consolidate switch are better supported.
- What causes the striatal pause, and how much acetylcholine controls dopamine release locally.

**For Familiar**

- `focus` (0 to 1): rises at night, in caves, in unfamiliar biomes, after noisy but not rule-breaking prediction misses, and under task demand. Falls with routine, idling and rest.
- It sets the weight on live perception versus the stored map. High: re-check the chest. Low: assume its contents.
- It is the write-enable for memory. High: write new episodes. Low: replay and compress recent episodes into skills. Never consolidate while it is high.
- Two extras. A cue pulse hands control from "scan" to the cue-linked action. A short pause flag in the Arbiter means value updates only apply inside that window, which separates when to learn (the pause) from how much (dopamine).
- Rule from Yu & Dayan: declare "the world changed" only when surprise > focus / (0.5 + focus). A bot in a known-chaotic cave then does not reset at every surprise.

## Other modulators and hormones

| Chemical | Main job | Timescale | Evidence | Familiar idea |
| --- | --- | --- | --- | --- |
| Opioids | Pleasure itself, pain relief; dynorphin makes stress feel bad | Seconds to minutes | Strong in rats; social role debated | `liking`, kept separate from wanting; strain scales it down |
| Oxytocin, vasopressin | Birth, nursing, pair bonds in animals | Seconds to days | Human "trust" effect failed replication | Per-relationship bond value, not a niceness dial |
| Adrenaline | Fast body emergency response | Seconds | Strong | Part of `alarm` |
| Cortisol | Slow stress wave; wear when chronic | Peaks tens of minutes late; hours | Strong | `strain`: integrates alarm, decays slowly |
| Orexin, histamine | Hold the brain awake; orexin links hunger to arousal | Minutes to hours | Strong | Computed arousal gate that can override sleep pressure |
| Adenosine, melatonin | Sleep pressure; time-of-night signal | Builds all day; 24 h | Strong | `sleep_pressure` plus a clock tied to game night |
| Endocannabinoids | "Turn it down" feedback at synapses; brake on stress | Seconds to minutes | Good | A rule, not a dial: every dial decays to baseline |
| Ghrelin, leptin | Hunger and fat stores; act on dopamine cells | Minutes to days | Strong | `hunger` multiplies the value of food goals |
| Testosterone | Small, context-dependent effects on competition | Hours to days | Risk and aggression links near zero | Skip; a status dial is a design choice |

- Pleasure and motivation are separate systems. Opioid "hedonic hotspots" are tiny (about 1 cubic mm in rats), and the same drug a millimetre away cuts liking by half ([Berridge & Kringelbach 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4425246/)).
- Stress comes in two waves: adrenaline within seconds, cortisol later. The cortisol timing could not be verified in this research.
- "Stress flips the brain from goals to habits" is debated. Two preregistered exact replications of the key human experiments found no difference ([Smeets et al. 2023](https://research.tilburguniversity.edu/en/publications/does-stress-consistently-favor-habits-over-goal-directed-behavior/)).
- Sleep and wake behave like a flip-flop switch with two stable states. Orexin holds it in "awake"; losing most orexin cells causes narcolepsy.
- A large registered replication found no overall effect of oxytocin spray on trust ([Nature Human Behaviour 2020](https://www.nature.com/articles/s41562-020-0903-0)). Its sample size (677) could not be verified here.

## How they work together

**Key interactions**

- Hunger re-tunes reward. Ghrelin (empty stomach) raises dopamine cell activity and leptin lowers it, so the same food is worth more when hungry.
- Orexin sits upstream. It excites all the arousal systems and is itself driven by hunger, the clock and emotion.
- Acetylcholine gates dopamine: the striatal pause marks when dopamine's teaching signal can stick.
- Acetylcholine and noradrenaline are two answers to "why did my prediction fail?". Acetylcholine says "it is noisy here as usual". Noradrenaline says "the rules changed". High acetylcholine raises the bar for a noradrenaline reset.
- Dopamine and serotonin partly oppose each other (pursue versus wait). They are not mirror images: serotonin cells respond to surprise in both directions.
- Prefrontal cortex talks back. It regulates the raphe, the locus coeruleus and the basal forebrain, so the planner can turn the dials too ([Avery & Krichmar 2017](https://www.frontiersin.org/journals/neural-circuits/articles/10.3389/fncir.2017.00108/full)).

**Timescale layers**

- Sub-second: dopamine bursts and dips, noradrenaline bursts, acetylcholine pulses and pauses.
- Seconds to minutes: tonic levels of the big four, opioids, adrenaline.
- Hours: cortisol, sleep pressure, hunger, the body clock.
- Weeks and longer: receptor adaptation, chronic stress wear, antidepressant effects, personality.
- The slow layers set the fast ones: body state, then the arousal gate, then the fast modulators, then the content circuits.

**Doya's mapping and its limits**

- Doya (2002) gave each of the big four one setting of a reinforcement-learning agent: dopamine = prediction error, serotonin = how far ahead to look, noradrenaline = randomness of choice, acetylcholine = learning rate.
- It is a good first template. The dopamine and serotonin slots have reasonable support; the acetylcholine slot is the weakest.
- Its limit: each modulator does several jobs depending on target, receptor and timing, so no single fixed parameter captures one.

**Personality as resting levels**

- Theories that tie traits to chemicals are hypotheses with partial support, strongest for dopamine and extraversion ([DeYoung 2013](https://www.frontiersin.org/articles/10.3389/fnhum.2013.00762/full)).
- Single-gene stories failed. In about 620,000 people, 18 famous "depression genes" did no better than random genes.
- For bots: skip genes. Give each bot its own baselines, gains and decay speeds. Two summary knobs work: plasticity (how hard novelty and reward pull) and stability (how fast the bot returns to baseline).

## For Familiar: the dials

These are design proposals, not published results. No source in this research tested such dials in an LLM game agent, and every time constant needs tuning in play. The closest prior art is Creatures (1996), where drives were chemicals and reward was drive reduction ([Grand et al. 1997](https://www.sussex.ac.uk/informatics/cogslib/reports/csrp/csrp434.pdf)).

| Dial | Modelled on | Goes up when | Goes down when | What it changes | Build when |
| --- | --- | --- | --- | --- | --- |
| `hunger` | Ghrelin, leptin | Time, exertion, low food bar | Eating | Multiplies value of food goals; raises arousal gate | 1 |
| `alarm` | Adrenaline, fast noradrenaline | Damage, hostile mob, big surprise | Safety; decays in 20 to 60 s | Arbiter favours reflexes and Jev over the planner; interrupt and re-plan; memory strength | 1 |
| `strain` | Cortisol | Sustained alarm, unmet drives, repeated failure | Rest, safety, success | Shorter plans; leans on familiar skills; dampens liking; slow to recover | 1 |
| `sleep_pressure` + clock | Adenosine, melatonin | Time awake; game night | Sleeping | Lowers alertness and plan quality; "go to bed" with hysteresis (a gap between the on and off thresholds) | 1 |
| `da_phasic` | Dopamine bursts and dips | Outcome better than expected | Outcome worse than expected | Updates benefit and cost values of skills | 2 |
| `DA` | Tonic dopamine | Recent reward rate is high | Reward dries up | Effort versus reward weighting; vigour; go threshold | 2 |
| `search` | Slow noradrenaline | Task payoff falling; predictions failing; novelty | Steady success | Willingness to switch goals; widens options | 2 |
| `patience` | Serotonin | Near future looks good: safe, fed, progressing | Threat, deprivation | Planner horizon; persistence; brake on harmful actions | 3 |
| `focus` | Acetylcholine | Unreliable conditions, novelty, task demand | Routine, idle, rest | Senses versus memory weight; memory write-enable; learning window | 3 |
| `liking` | Opioids | Good outcomes actually received | Strain | The hedonic value fed to learning and mood | 3 |
| Arousal gate | Orexin | Max of hunger, alarm, goal excitement, clock | Sleep pressure | Overrides sleep for a while; scales `DA` and `search` | 3 |
| `bond` (per pair) | Oxytocin, vasopressin | Repeated positive contact | Slow decay over game days | Helping the in-group; wariness of strangers | Society phase |

Build order:

1. Write the shared rules first. Dials carry no content. Each one decays toward a per-bot baseline: `x = baseline + (x - baseline) * exp(-dt / tau)`. Reward is drive reduction.
2. Build the body layer: `hunger`, `alarm`, `strain`, `sleep_pressure`. These rest on well-established physiology.
3. Add `da_phasic`, `DA` and `search`. Test against the literature: lower `DA` and the bot should switch to the low-effort option without changing its stated preference; drop task payoff and `search` should make it leave.
4. Add `patience`, `focus`, `liking` and the arousal gate.
5. Wire the one-line interactions: hunger raises `DA` gain; sustained `alarm` feeds `strain`; `strain` lowers `liking` and `patience`; an `alarm` spike opens the learning window.
6. Add personality as per-bot baselines, gains and decay speeds, then `bond` for the society phase.

## Myths and sources

- "Dopamine is the pleasure chemical." It drives wanting and learning. Pleasure survives near-total dopamine loss, and the idea's originator retracted it.
- "Dopamine detox resets your dopamine." Dopamine is not a tank that empties. Salamone calls the label a marketing ploy ([UConn Today](https://today.uconn.edu/?p=157670)).
- "Serotonin is the happiness chemical." Lowering it in healthy people does not make them sad. It shifts patience and reactivity.
- "Depression is a chemical imbalance." Not supported as stated by either side.
- "Noradrenaline is the brain's adrenaline." Related molecules, separate systems.
- "Acetylcholine is the memory chemical; more is smarter." Timing matters: high helps learning and hurts consolidation.
- "Oxytocin is the love or trust hormone." The trust effect failed replication, and it can raise in-group bias ([Nave et al. 2015](https://pubmed.ncbi.nlm.nih.gov/26581735/)).
- "Testosterone makes you a risk-taker." A 2026 meta-analysis of 52 studies and 17,340 people found the link practically zero.
- "Endorphins cause the runner's high." Blocking opioids does not stop it. Endocannabinoids are the better candidate (debated).

**Sources**

- [Berke 2018, "What does dopamine mean?"](https://pmc.ncbi.nlm.nih.gov/articles/PMC6358212)
- [Salamone & Correa 2012, dopamine and effort](https://pmc.ncbi.nlm.nih.gov/articles/PMC4450094)
- [Collins & Frank 2014, the OpAL model](https://ski.clps.brown.edu/papers/CollinsFrank_OpAL_psyrev.pdf)
- [The Transmitter 2024, the dopamine and reward debate](https://www.thetransmitter.org/dopamine/reconstructing-dopamines-link-to-reward/)
- [Sainsbury Wellcome Centre 2025, action prediction error](https://www.sainsburywellcome.org/research-news/scientists-discover-new-way-brain-learns)
- [Cohen, Amoroso & Uchida 2015, serotonin on two timescales](https://pmc.ncbi.nlm.nih.gov/articles/PMC4389268)
- [OIST 2014, serotonin and patience](https://www.oist.jp/node/16305)
- [University of Ottawa 2025, serotonin as future value](https://www.uottawa.ca/faculty-medicine/news-all/uottawa-led-research-team-deciphering-what-serotonin-saying-inside-our-brains)
- [King's College London 2023, the serotonin and depression dispute](https://www.kcl.ac.uk/news/a-response-to-the-serotonin-theory-of-depression-a-systematic-umbrella-review-of-the-evidence)
- [Poe et al. 2020, locus coeruleus review](https://pmc.ncbi.nlm.nih.gov/articles/8991985)
- [Gilzenrat et al. 2010, pupil and adaptive gain](https://pmc.ncbi.nlm.nih.gov/articles/PMC3403821)
- [Yu & Dayan 2005, uncertainty, acetylcholine and noradrenaline](https://princetonuniversity.github.io/NEU-PSY-502/_static/pdf/Class%208/Yu2005.pdf)
- [Cahill & McGaugh 1998, arousal and memory](https://personal.utdallas.edu/~tres/memory/emotional/mcgaugh.pdf)
- [Hasselmo 2006, acetylcholine in learning and memory](https://confluence.cornell.edu/download/attachments/89461995/Hasselmo%202006.pdf)
- [Sarter & Lustig 2019, cholinergic cue detection](https://pmc.ncbi.nlm.nih.gov/articles/PMC6609491)
- [Berridge & Kringelbach 2015, pleasure systems](https://pmc.ncbi.nlm.nih.gov/articles/PMC4425246/)
- [Avery & Krichmar 2017, modulator interactions and models](https://www.frontiersin.org/journals/neural-circuits/articles/10.3389/fncir.2017.00108/full)
- [Grand, Cliff & Malhotra 1997, Creatures](https://www.sussex.ac.uk/informatics/cogslib/reports/csrp/csrp434.pdf)
