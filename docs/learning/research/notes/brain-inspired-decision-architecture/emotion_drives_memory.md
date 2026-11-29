# Emotion, Drives, Memory and Personality in Human Decisions, and How to Model Them in a Game Agent (as of Nov 2026)

Context: "Familiar" Minecraft bots with a reflex layer (rules), an instinct layer (Jev picks skills like eat/flee/mine with a confidence score), and an LLM "neocortex" (goals, reflection). Aim: many bots, each with its own personality, forming a society.

Verification legend: claims marked **[verified]** were read in the source text this session. Claims marked **[not re-read]** cite the real paper, but its full text was blocked (PubMed/PMC served a captcha) or not fetched, so the claim comes from the researcher's prior knowledge of a well-known paper. The report writer should treat [not re-read] items as established background, not freshly checked figures.

---

## 1. Homeostatic drives, interoception, allostasis, and "needs" models in game AI

### Takeaway
Biology regulates needs mostly *predictively* (allostasis: act before the deficit), not just by reacting to errors (drive reduction). The Sims' "needs + object advertisements + attenuation curves" design is a good, proven engineering version of drive reduction; adding a forecast of each need turns it into allostasis cheaply.

### Cited Findings
- Sterling argues the classic homeostasis model is flawed: the aim of regulation is "not to preserve constancy of the internal milieu" but to adjust it to serve survival and reproduction. Error-correcting feedback is too inefficient to be the main regulator. **[verified]** — [Sterling 2012, Allostasis: a model of predictive regulation (abstract)](https://www.qigonginstitute.org/abstract-print/16743); also [PubMed 21684297](https://pubmed.ncbi.nlm.nih.gov/21684297/)
- Sterling's claimed benefits of predictive regulation: fewer and smaller errors, matched capacities across components, shared resources, learning from past errors. The brain integrates many variables plus prior knowledge to predict needs and set priorities. Anticipatory behaviour (e.g., seeking warmth before getting cold) counts as regulation. **[verified]** — [Sterling 2012 abstract](https://www.qigonginstitute.org/abstract-print/16743)
- Sterling's motivational model: specific needs feed a *common reward pathway*. Anxiety pushes action; a brief pleasure reinforces it once the need is met. Modern life reduces the variety of small pleasures and the effort they take, raising the dose needed for satisfaction and feeding addiction. **[verified]** — [Sterling 2012 abstract](https://www.qigonginstitute.org/abstract-print/16743)
- The Sims (2000) uses 8 motives: hunger, comfort, hygiene, bladder, energy, fun, social, room. Objects "advertise" actions and the need gain they give (a fridge advertises food; a broken fridge advertises "repair"). Each Sim scores every advertised action against all its needs, then takes the top action or picks randomly among the top few. **[verified]** — [Artificial intelligence in The Sims (wiki draft summarising Wright, Zubek and others)](https://wiki.riteme.site/wiki/User:ElijahPepe/Artificial_intelligence_in_The_Sims)
- Robert Zubek's three scoring schemes for needs AI: (1) trivial sum of future values (fails to prioritise very low needs); (2) attenuated need scoring, a non-linear curve that favours raising low needs; (3) attenuated *need-delta* scoring, which scores the change relative to the current value and fixes the flaws of (2). Also: distance-based attenuation (risk: picks a near, worse option over a far, better one if mistuned), filtering of who can see an advertisement, need decay rates, personality effects, and piecewise-linear curves tuned in a spreadsheet. **[verified]** — [same wiki summary](https://wiki.riteme.site/wiki/User:ElijahPepe/Artificial_intelligence_in_The_Sims)
- Cautionary tale: Will Wright's "Joy Booth" object had very high advertisement values; early Sims used it "until they collapsed". A needs system with an over-advertised reward reproduces addiction. **[verified]** — [same wiki summary](https://wiki.riteme.site/wiki/User:ElijahPepe/Artificial_intelligence_in_The_Sims)
- Scaling tricks from The Sims 3/4: a per-need map of which objects satisfy it (instead of scoring every action on every object); places can have their own motives; background Sims auto-satisfy needs along curves until they come on screen ("level of detail" for simulation). The Sims 3 replaced personality meters with traits that bias action choice. The original was explicitly Maslow-based; The Sims 4 moved away from that. **[verified]** — [same wiki summary](https://wiki.riteme.site/wiki/User:ElijahPepe/Artificial_intelligence_in_The_Sims)
- Tyrrell's 1993 Edinburgh PhD built a detailed simulated animal environment (example: a zebra choosing between grazing, drinking and staying still to avoid a predator) and tested the drive model, Lorenz's hydraulic model and Maes' spreading-activation network, then proposed a new method. **[verified]** — [Tyrrell 1993, Computational mechanisms for action selection](https://era.ed.ac.uk/items/f882b365-c98c-417f-b934-ecff1f710e29/full)
- Tyrrell's new method is a *free-flow hierarchy* (each behaviour node passes graded activation down instead of a winner-take-all choice at each level), so the chosen low-level action can serve several needs at once (e.g., graze while moving toward cover). **[not re-read]**: the abstract did not state this; it is widely reported, e.g. in [Wikipedia: Action selection](https://en.wikipedia.org/wiki/Action_selection) and [Bryson, Hierarchy and sequence vs full parallelism in action selection](https://www.joannajbryson.org/s/hierarchy-and-sequence-vs-full-parallelism-in-action-selection.pdf), which reported that a simpler structured approach matched free-flow on Tyrrell's task.

### Inferences
- **Drive representation:** each bot gets `needs = {food, energy(sleep), safety, health, warmth/shelter, social, curiosity}` in [0,1], each with a decay rate (trait-adjustable). Use attenuated need-delta scoring: `utility(action) = Σ_i w_i · [U_i(n_i) − U_i(n_i + Δ_i(action))]`, where `U_i` is a convex "urgency" curve (e.g., `U(n) = (1−n)^k`, k≈2–3) so low needs dominate.
- **Allostasis, cheaply:** score against the *predicted* need at time `t + horizon` (`n_i − decay_i · horizon`) rather than the current value. This makes bots gather food before nightfall or build shelter before dark, which reads as foresight. Horizon length is a good trait knob (ties to conscientiousness, see section 6).
- **Minecraft advertisements:** blocks/entities/places advertise skill-need gains (furnace advertises "cook → food +0.4", bed "sleep → energy +1, safety +0.3", villager "trade/talk → social +0.2"). This plugs straight into Jev: advertisements become candidate skills, and Jev's confidence can be blended with need utility.
- Avoid pure winner-take-all between drives: add a free-flow style bonus for actions that serve several needs (e.g., mine-while-near-base).
- Add a small "anxiety" signal that grows with predicted shortfall (Sterling) and a short "pleasure" spike on need satisfaction; feed the spike into the memory salience score (section 4).

### Gaps
- I did not find hard numbers for Sims decay rates or curve shapes in primary EA/Maxis sources; designers tune them by hand.
- Barrett's interoception/"body budget" account was not fetched this session (see section 2 gap). No direct comparison study of Maslow vs allostatic models in game agents was found.

---

## 2. Emotion as fast appraisal and decision signal

### Takeaway
Emotions bias choices in predictable, direction-specific ways (e.g., fear raises perceived risk, anger lowers it), act as interrupts that reset priorities, and can be modelled as a small vector of appraisal-driven states with decay. Damasio's somatic marker hypothesis is influential but its main evidence (the Iowa Gambling Task) is seriously contested.

### Cited Findings
- **Lerner et al. 2015** (Annual Review of Psychology 66) is the standard review: emotions are "potent, pervasive, predictable, sometimes harmful and sometimes beneficial drivers of decision making". It separates *integral* emotion (caused by the decision itself) from *incidental* emotion (carried over from unrelated events), describes the Appraisal Tendency Framework, and proposes an "emotion-imbued choice model". **[not re-read]**: abstract and full text blocked this session — [SSRN record](https://papers.ssrn.com/abstract=2547444); [Harvard Kennedy School page](https://www.hks.harvard.edu/publications/emotion-and-decision-making); DOI 10.1146/annurev-psych-010213-115043 (bibliographic details [verified] via [eScholarship](https://escholarship.org/uc/item/8552m415.pdf)).
- Appraisal Tendency Framework results summarised in that review (well-known): fear and anger have the same valence but opposite effects on risk: fearful people judge risks higher and choose safer options, angry people judge risks lower and act more boldly (Lerner & Keltner 2000/2001). Sadness increases impatience/willingness to trade for immediate reward and raises buying prices; disgust lowers both buying and selling prices. Incidental emotions carry over to unrelated choices. **[not re-read]** — [Lerner et al. 2015 via SSRN](https://papers.ssrn.com/abstract=2547444)
- **Somatic marker hypothesis critique (Dunn, Dalgleish & Lawrence 2006):** **[verified]** — [Dunn et al. 2006 PDF](https://www.mrc-cbu.cam.ac.uk/personal/tim.dalgleish/dunnsmhreview.pdf)
  - Maia & McClelland (2004, n=20, questioned after each 20-trial block): good IGT performance was almost always accompanied by accurate verbal knowledge of the decks, so the task is not learned "non-consciously".
  - In the Iowa lab's own data, about 30% of controls never reached the conceptual stage but still performed normally; half of VMPFC patients did reach it but still chose badly.
  - Reversal-learning confound: when Fellows & Farah (2005) removed the early advantage of the bad decks, VMPFC patients performed like controls.
  - Skin-conductance (SCR) evidence is weak: Crone et al. (2004, n=96) found anticipatory SCR differences only in the best-performing third; Tomb et al. (2002) found SCRs track payoff *variance*, not long-run value; patients with pure autonomic failure (n=6) did *better* than controls; spinal cord injury patients showed no deficit.
  - About 20% of healthy adults perform disadvantageously on the IGT.
  - Conclusion: the IGT is no longer sufficient evidence; the hypothesis "requires additional empirical support to remain tenable", and later versions (non-conscious "as-if" loops) are hard to falsify.
- Status: **contested**. The weaker claim (VMPFC damage impairs value-based choice; emotion-related value signals help decisions) remains broadly supported; the strong claim (bodily feedback is needed to choose well) is not. — [Dunn et al. 2006](https://www.mrc-cbu.cam.ac.uk/personal/tim.dalgleish/dunnsmhreview.pdf)

### Inferences
- **Emotion state vector per bot:** `{fear, anger, joy/contentment, sadness, disgust, surprise}` each in [0,1] with exponential decay toward a trait baseline (half-life seconds to minutes). Plus two continuous core dimensions, *valence* and *arousal*, which work for both "basic emotion" and Barrett's "constructed emotion" views (constructed-emotion view: the core is valence/arousal, labels are built by the cortex; for a game the LLM layer can attach the label).
- **Appraisal step (Scherer/Lazarus style) as a cheap rule table**, run on events: novelty, goal relevance (which need does it touch?), goal congruence (helps or hurts?), agency (who caused it?), coping potential (can I handle it? = health, gear, allies), norm compatibility. Example mappings: hurts goal + other agent caused + high coping → anger; hurts goal + low coping → fear; loss that cannot be undone → sadness; violates norm → disgust/contempt.
- **Decision effects (what to wire):** fear raises the weight on safety and the perceived risk of actions (multiply the expected damage term), anger lowers perceived risk and raises approach/attack, sadness raises discounting (prefers immediate rewards) and lowers effort willingness, joy raises exploration.
- **Emotion as interrupt:** if any emotion exceeds a threshold (e.g., fear > 0.7), pre-empt the current LLM plan and hand control to the reflex/instinct layer; log the event for the LLM to reflect on later. This mirrors the "interrupt and re-prioritise" role.
- Somatic markers as an engineering idea are still useful even though the biology is contested: cache a learned valence tag on objects/places/agents ("the ravine = bad") from past outcomes, and add it as a bias in Jev's scoring. Present it as a heuristic, not as proven neuroscience.

### Gaps
- Primary texts for Scherer's component process model, Lazarus' appraisal theory, Barrett 2017 ("How Emotions Are Made"/theory of constructed emotion) and amygdala valuation studies were not fetched this session (time budget). The basic-vs-constructed emotion debate remains open in the field; no single resolution exists.
- Exact effect sizes from the Lerner review (e.g., the sadness "misery is not miserly" price effect) could not be checked because the text was blocked.

---

## 3. Arousal and stress: inverted-U, habit shift, narrowing under threat

### Takeaway
Stress shifts control from slow, goal-directed, prefrontal thinking to fast habits and amygdala-driven conditioned responses, and prefrontal function follows an inverted-U in catecholamine levels. A single "stress/arousal" variable that changes which layer of Familiar is in charge is a faithful and cheap model of panic vs calm.

### Cited Findings
- Schwabe & Wolf 2011: two systems control instrumental action: goal-directed (prefrontal cortex and dorsomedial striatum) and habitual (dorsolateral striatum). Stress "favors habitual over goal-directed action", via glucocorticoids acting together with noradrenergic arousal. The shift is often adaptive but may contribute to addiction and other disorders. **[verified]** — [Schwabe & Wolf 2011, Behav Brain Res 219:321-8](https://pubmed.ncbi.nlm.nih.gov/21219935/) ([PDF](https://dev2.imp10.ruhr-uni-bochum.de/cog/mam/paper/2011/schwabe2011b_bbr.pdf))
- Contested/qualified: later work asks whether stress *consistently* favours habits; some studies find the effect depends on timing and task, and replications are mixed. — [Tilburg: "Does stress consistently favor habits over goal-directed behavior?"](https://research.tilburguniversity.edu/en/publications/does-stress-consistently-favor-habits-over-goal-directed-behavior/); [Buabang et al. 2023](https://dev2.imp10.ruhr-uni-bochum.de/cog/mam/paper/2023/buabang_stressgoalstasteaversion_behavneurosci_2023_.pdf) (titles seen in search; texts not read, so the exact verdicts are **[not re-read]**).
- Arnsten 2009: even mild, acute, uncontrollable stress rapidly impairs prefrontal function, which "might have survival value when we are in danger" but is maladaptive when a complex response is needed. "Either too little or too much noradrenaline or dopamine markedly impairs prefrontal spatial working memory function" (an inverted-U). The same stress chemistry *strengthens* amygdala function; uncontrollable stress "switches control of behaviour" from PFC to amygdala conditioned responses. Chronic stress shrinks prefrontal dendrites and grows amygdala dendrites; prefrontal dendritic loss correlates with cognitive loss. No numeric thresholds given. **[verified]** — [Arnsten 2009, Nat Rev Neurosci 10:410](https://www.nature.com/nrn/journal/v10/n6/pdf/nrn2648.pdf)
- Yerkes-Dodson (1908) inverted-U is the classic framing; modern readings treat it as task-dependent (harder tasks peak at lower arousal) and the original data were in mice with shock strength, so it is a heuristic rather than a precise law. **[not re-read]** — no source fetched; see Gaps.

### Inferences
- **State variable `stress ∈ [0,1]`**, driven by threat appraisal (fear), damage taken, low health, unmet critical needs and lack of control (uncontrollability is the key amplifier in Arnsten). Decays when safe; recovery speed = trait (low neuroticism → faster).
- **Arbitration between layers by stress (the main design payoff):**
  - Low stress (calm): LLM neocortex sets goals and plans; instinct executes.
  - Medium: instinct (Jev) picks skills with planning only every N seconds.
  - High (panic): reflex rules + cached habits only; LLM calls suspended; choose the highest-confidence familiar skill even if it's suboptimal ("habit under stress").
- **Inverted-U on performance:** multiply skill success/precision (aim, pathing, building accuracy) by `perf(stress) = 1 − a·(stress − s_opt)^2`, with `s_opt` lower for complex skills (building, crafting) than for simple ones (fleeing, sprinting).
- **Attention narrowing:** under high stress shrink the perception radius / number of entities passed to the decision layer, and drop low-priority needs from scoring (only safety, health, food remain). This produces believable tunnel vision.
- **Chronic stress:** keep a slow `chronic_stress` accumulator; if high over many in-game days, permanently (but reversibly) lower the LLM planning frequency and raise baseline fear, mirroring Arnsten's dendritic changes. Recovery after safe periods.

### Gaps
- No numbers for how much stress shifts goal-directed vs habitual choice in humans were extracted (Schwabe & Wolf papers report outcome-devaluation insensitivity, but effect sizes were not read).
- Yerkes-Dodson primary source and modern critiques not fetched.

---

## 4. Memory systems feeding decisions; consolidation, replay, forgetting

### Takeaway
Humans decide using several memory systems: episodic (specific events, hippocampus), semantic (facts), procedural (skills/habits). Episodic memory is especially valuable when experience is scarce: you can act on "what happened last time I was here" before slow value learning catches up. For an agent: an event log with salience, retrieval by similarity, periodic "sleep" consolidation into semantic facts and skill updates, and decay-based forgetting.

### Cited Findings
- Gershman & Daw 2017 (Annual Review of Psychology 68:101) propose an integrative framework in which episodic memory supports reinforcement learning: value can be estimated by retrieving and averaging returns from individual similar past episodes (a kernel/nearest-neighbour estimate), which is efficient when data are sparse and the environment is complex; this is related to "episodic control" in AI. **[not re-read]**: full text blocked by captcha — [CBMM record](https://cbmm.mit.edu/publications/reinforcement-learning-and-episodic-memory-humans-and-animals-integrative-framework) (bibliographic details [verified]); [PMC full text](https://pmc.ncbi.nlm.nih.gov/articles/PMC5953519).
- Episodic control in AI (Blundell et al. 2016, Pritzel et al. 2017 "Neural Episodic Control") learned Atari games far faster early in training than standard deep RL by storing (state, return) pairs and looking up neighbours. **[not re-read]** — related discussion in [Episodic Control as Meta-RL](https://www.researchgate.net/publication/326167837_Episodic_Control_as_Meta-Reinforcement_Learning/fulltext/5b3c225f4585150d23f6756a/Episodic-Control-as-Meta-Reinforcement-Learning.pdf)
- Schwabe & Wolf frame the stress shift as a move between memory systems ("from thinking to doing"): hippocampus-dependent, flexible memory vs striatum-dependent habit memory. **[verified for the title/framing]** — [Stress and multiple memory systems: from 'thinking' to 'doing'](https://www.bohrium.com/paper-details/stress-and-multiple-memory-systems-from-thinking-to-doing/813258525210836994-11577); [Schwabe & Wolf 2011](https://pubmed.ncbi.nlm.nih.gov/21219935/)
- Background (not fetched this session; **[not re-read]**): hippocampal replay during sleep/rest reactivates recent sequences and supports consolidation into cortex; Ebbinghaus' forgetting curve shows rapid early loss (a 2015 replication by Murre & Dros reproduced the shape: most loss within the first day); the "adaptive forgetting" view holds that forgetting is useful because it removes outdated and irrelevant detail; emotional arousal (amygdala/noradrenaline) strengthens memory storage. Generative Agents (Park et al. 2023) is the main LLM-agent precedent: retrieval score = recency + importance + relevance, with periodic "reflection" that writes higher-level summaries.

### Inferences
- **Memory store per bot (three tiers):**
  1. *Episodic log:* `{time, place, actors, action, outcome, need deltas, emotion at time, salience}`. Salience = |reward prediction error| + emotional arousal + novelty + social significance. High fear/joy events get high salience (amygdala effect).
  2. *Semantic store:* compressed facts ("iron is at y≈16 near base", "Bob steals", "zombies spawn in that valley at night").
  3. *Procedural:* Jev's skill policy / confidence values and cached habits (state → skill).
- **Decision use:** before Jev chooses, retrieve the k most similar episodes (same place/entity/situation) and compute an episodic value per skill = salience-weighted average outcome. Blend: `Q = (1−β)·Q_instinct + β·Q_episodic`, with β high when the bot has little experience in this context (Gershman & Daw's sparse-data argument) and falling as habits form.
- **Forgetting:** strength `s = s0 · exp(−t/τ)` with τ growing each time a memory is retrieved or rehearsed (spacing effect), and τ larger for salient memories. Drop or summarise memories below a threshold. This keeps the store small and makes bots plausibly forget trivia but remember the creeper ambush.
- **"Sleep" consolidation (cheap and very on-theme for Minecraft beds):** when a bot sleeps, run an LLM pass over the day's high-salience episodes to (a) write semantic facts, (b) update relationship scores, (c) adjust skill priors/habits (replay: re-run outcomes through the value update), (d) prune low-salience episodes. Sleep deprivation can then have a mechanical cost: no consolidation, rising stress.

### Gaps
- Specific numbers from Gershman & Daw, Ebbinghaus replications, sleep-replay studies and Generative Agents ablations were not verified this session; the report writer should cite them as background or verify separately.

---

## 5. Valuation: common currency, loss aversion, risk, discounting, effort

### Takeaway
The brain appears to convert very different options into one subjective value signal (ventromedial PFC/orbitofrontal cortex), which justifies a single utility number per option in an agent. Loss aversion (≈2:1), risk attitude, hyperbolic discounting and effort cost are each one or two parameters, cheap to add and directly tied to personality.

### Cited Findings
- Loss aversion: a meta-analysis of 607 estimates from 150 articles (1992–2017) found a mean loss-aversion coefficient λ = 1.955, 95% interval 1.820–2.102; few study design features explained the variation. (Losses weigh roughly twice as much as equal gains.) **[verified]** — [Brown, Imai, Vieider & Camerer 2024, Journal of Economic Literature 62(2):485-516](https://econpapers.repec.org/RePEc:aea:jeclit:v:62:y:2024:i:2:p:485-516)
- Extraversion is associated with ventromedial prefrontal cortex volume (DeYoung's reward-sensitivity account), linking valuation hardware to personality. **[verified]** — [DeYoung 2015, Cybernetic Big Five Theory](https://library.scottbarrykaufman.com/uploads/2014/08/DeYoung-2014-CB5T-JRP.pdf)
- Background **[not re-read]**, no source fetched this session: Rangel, Camerer & Montague 2008 (Nat Rev Neurosci) frame choice as representation → valuation → action selection → outcome evaluation → learning; Padoa-Schioppa & Assad (2006) found OFC neurons encoding the value of offered and chosen goods independent of their type ("common currency"); hyperbolic discounting `V = A/(1 + kD)` fits human and animal choice better than exponential and explains preference reversals; effort is discounted like delay and involves anterior cingulate cortex and dopamine.

### Inferences
- **Per-option utility (one number into Jev or as a re-ranker of Jev's top-k):**
  `V = Σ need-utility gains − λ·(expected losses) − c_effort·effort − c_risk·variance`, then discounted by delay: `V / (1 + k·delay)`.
- **Cheapest, highest-impact parameters (add first):**
  - `λ` loss aversion, default ≈2.0 (data-grounded), spread ~1.5–3 across bots.
  - `k` hyperbolic discount rate (controls patience: farm vs forage, build vs loot). Tie to conscientiousness (low k) and sadness state (higher k).
  - `ρ` risk attitude (penalty on variance, e.g., caving at night, PvP). Tie to neuroticism (more averse) and anger state (less averse).
  - `c_effort` effort cost (tie to energy need and sadness).
  - Softmax temperature `τ` for choice randomness / exploration (tie to openness).
- These are all one-line multipliers, and they make personality *visible* in behaviour without the LLM.

### Gaps
- Rangel/Padoa-Schioppa primary texts and specific discount-rate distributions in humans were not fetched; no numbers given here for k.

---

## 6. Personality neuroscience: traits as decision parameters; stable traits + changing states

### Takeaway
DeYoung's Cybernetic Big Five Theory treats each trait as a stable *parameter* of goal-pursuit machinery, which maps almost one-to-one onto agent variables: Extraversion = reward sensitivity, Neuroticism = threat sensitivity, Conscientiousness = protecting long-term goals, Agreeableness = cooperation, Openness = exploration. Traits set the *average*; moment-to-moment behaviour varies around it (Fleeson's "density distributions").

### Cited Findings
All **[verified]** — [DeYoung 2015, Cybernetic Big Five Theory (J. Research in Personality)](https://library.scottbarrykaufman.com/uploads/2014/08/DeYoung-2014-CB5T-JRP.pdf); see also [UMN record](https://experts.umn.edu/en/publications/cybernetic-big-five-theory/)
- Traits are relatively stable parameters of evolved cybernetic (goal-seeking) mechanisms; "characteristic adaptations" are goals, interpretations and strategies tied to a person's circumstances, lasting at least weeks.
- Following Fleeson, traits are density distributions of states: stable averages, large day-to-day variation.
- Two metatraits: **Stability** (protects goals and strategies from disruption by impulses; Neuroticism loads negatively) and **Plasticity** (exploration, new goals and strategies).
- **Extraversion** = reward sensitivity and behavioural exploration; maps to Gray's Behavioural Activation System (BAS). Aspects: *Assertiveness* (incentive "wanting", linked to dopamine) and *Enthusiasm* (consummatory "liking", linked to opioids). Associated with vmPFC volume and moderates the effects of dopamine manipulations.
- **Neuroticism** = sensitivity to threat, punishment and uncertainty. Aspects: *Volatility* (active defence, fight-flight-freeze system, FFFS) and *Withdrawal* (passive avoidance, anxiety, depression; Behavioural Inhibition System, BIS). This is the revised Reinforcement Sensitivity Theory (Gray & McNaughton; Corr) mapping.
- **Openness/Intellect** = cognitive exploration (Intellect: abstract/semantic information; Openness: perceptual information, implicit learning; linked to default network).
- **Conscientiousness** = protecting non-immediate or abstract goals from disruption (Industriousness: prioritise long-term goals; Orderliness: follow rules, avoid disorder).
- **Agreeableness** = altruism, cooperation, coordinating goals with others (Compassion: concern for others; Politeness: suppress aggressive or norm-violating impulses).
- Heritability ≈ 40–60% (adult self-report) and 60–80% (multi-rater), so environment matters substantially.

### Inferences
- **Trait → parameter map (each bot sampled from a distribution, e.g., z-scores ~ N(0,1)):**

| Trait / aspect | Agent parameter(s) |
|---|---|
| Extraversion – Assertiveness | gain on reward/need-gain terms ("wanting"), approach bias, social-need decay rate up |
| Extraversion – Enthusiasm | size of joy spike on reward ("liking"), joy baseline |
| Neuroticism – Volatility | fear/anger gain from threat appraisal, stress rise rate, interrupt threshold lower |
| Neuroticism – Withdrawal | risk aversion ρ up, loss aversion λ up, avoidance of unknown places, slow stress recovery |
| Conscientiousness | lower discount k, longer allostatic horizon, plan persistence (penalty for abandoning LLM goals), tidiness/building norms |
| Agreeableness | weight on others' welfare in utility, forgiveness rate (trust repair), lower aggression |
| Openness/Intellect | softmax temperature / novelty bonus, curiosity need, willingness to try untested skills |

- **Traits + states:** `effective_param = trait_baseline + state_offset(emotion, stress, needs) + noise`. Example: a calm low-neuroticism bot still flees at 2 hearts; a high-neuroticism bot flees at 6 hearts and avoids that cave for days. The Fleeson view means you should *want* within-bot variability, not fixed behaviour.
- **Characteristic adaptations** (weeks-long): store in the LLM layer as personal goals, grudges, routines ("I always mine on the east side", "I avoid Steve"). Traits stay fixed; adaptations change through reflection.
- Use the trait values in the LLM system prompt too, so the neocortex's plans agree with the instinct layer's biases.

### Gaps
- Effect sizes linking traits to specific lab decision parameters (e.g., neuroticism ↔ loss aversion, conscientiousness ↔ discount rate) were not extracted; these links are reported in the literature but are generally small (correlations typically well under 0.3 in the researcher's knowledge, **unverified**). Treat the mapping as a design choice inspired by theory, not a measured formula.
- Corr's RST writings not fetched directly; RST mapping here comes via DeYoung.

---

## 7. Social decision making: theory of mind, trust, reciprocity, reputation, conformity

### Takeaway
Little was verified this session for this question. Believable social behaviour in multi-agent societies is usually produced by a few cheap mechanisms: per-relationship trust/affinity scores updated by reciprocity, gossip that spreads reputation, a social need, and simple norm-following; theory of mind can be delegated to the LLM layer.

### Cited Findings
- DeYoung's account places cooperation and coordination of goals with others in Agreeableness (Compassion and Politeness), giving a trait handle for social behaviour. **[verified]** — [DeYoung 2015](https://library.scottbarrykaufman.com/uploads/2014/08/DeYoung-2014-CB5T-JRP.pdf)
- The Sims uses a "social" motive satisfied by interacting with others, and hard-coded situations to make Sims follow social norms; traits like "Romantic" bias social action choice. **[verified]** — [AI in The Sims summary](https://wiki.riteme.site/wiki/User:ElijahPepe/Artificial_intelligence_in_The_Sims)
- Background **[not re-read]**, no source fetched: theory of mind engages temporoparietal junction (TPJ) and medial PFC; in trust games people reciprocate and punish unfairness at a cost to themselves (ultimatum game offers below ~20–30% are commonly rejected); reputation and indirect reciprocity (Nowak & Sigmund) sustain cooperation in populations; social reward engages the same striatal valuation circuitry as material reward; conformity (Asch) shows people follow group judgments even when wrong. Park et al. 2023 "Generative Agents" showed 25 LLM agents spontaneously spreading information and coordinating a party from memory + reflection + planning.

### Inferences
- **Minimal social kit per bot:** `relationship[other] = {trust, liking, familiarity, debt}`; update trust with a simple reciprocity rule (tit-for-tat with forgiveness: cooperate first, mirror defections, forgive with probability set by Agreeableness).
- **Reputation:** gossip = sharing semantic facts about third parties during "talk" actions; weight incoming gossip by trust in the speaker. Creates emergent outcasts and alliances.
- **Fairness / punishment:** a negative emotion (anger) when another agent takes an unfair share, with willingness to pay a cost to punish scaled by trait.
- **Conformity:** add a utility bonus for doing what nearby trusted bots are doing (scaled by low Openness / high Agreeableness); gives herding and shared routines.
- **Theory of mind:** let the LLM neocortex keep short models of others ("Alex wants diamonds, is afraid of the nether") built during sleep consolidation; the fast layer only reads trust/liking numbers.

### Gaps
- This question was the least covered due to the tool-call budget: no primary sources on TPJ/mPFC, trust games, ultimatum offers, reputation models or Generative Agents were fetched. The report writer should mark section 7 background as unverified or source it separately.

---

## Cross-cutting: what evidence says actually changes behaviour (for prioritising the build)

### Takeaway
The best-supported, highest-leverage additions are: (1) needs with nonlinear urgency curves (decades of Sims practice); (2) a stress variable that hands control from deliberation to habit/reflex (Schwabe & Wolf; Arnsten); (3) loss aversion ≈2 and risk/discount parameters (meta-analytic λ); (4) trait-to-parameter mapping (CB5T); (5) salience-weighted episodic memory with sleep consolidation. Somatic-marker style "gut feelings" are worth building as a cached valence tag, but should not be presented as settled neuroscience.

### Cited Findings
- Over-strong reward advertisements cause addictive loops (Joy Booth) — [AI in The Sims summary](https://wiki.riteme.site/wiki/User:ElijahPepe/Artificial_intelligence_in_The_Sims); Sterling links reduced variety of small pleasures to addiction — [Sterling 2012](https://www.qigonginstitute.org/abstract-print/16743).
- Stress → habit and PFC → amygdala shift — [Schwabe & Wolf 2011](https://pubmed.ncbi.nlm.nih.gov/21219935/); [Arnsten 2009](https://www.nature.com/nrn/journal/v10/n6/pdf/nrn2648.pdf).
- λ ≈ 1.96 — [Brown et al. 2024](https://econpapers.repec.org/RePEc:aea:jeclit:v:62:y:2024:i:2:p:485-516).
- SMH contested — [Dunn et al. 2006](https://www.mrc-cbu.cam.ac.uk/personal/tim.dalgleish/dunnsmhreview.pdf).

### Inferences
- Suggested order for Familiar: needs + allostatic forecast → emotion vector with appraisal rules and interrupts → stress-based layer arbitration → trait parameters → episodic memory + sleep consolidation → social relationships and gossip.
- Testing: run populations of bots with sampled traits and check that trait differences show up in logged behaviour (e.g., high-neuroticism bots flee earlier, high-conscientiousness bots stockpile more). This is the agent version of "what actually changes behaviour".

### Gaps
- No published evaluation was found (or searched) showing which of these mechanisms players perceive as most "believable" in game NPCs; that would need a user study.
