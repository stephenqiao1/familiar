# Dopamine and how it drives human behaviour (as of November 2026)

Reader's key for labels used throughout:
- **[WELL ESTABLISHED]** = replicated many times, textbook-level.
- **[DEBATED]** = real data, but scientists disagree on what it means.
- **[MYTH]** = pop-science claim that the evidence does not support.
- **(not re-fetched)** = the source page was blocked by a bot check during this session, so the statement comes from the researcher's background knowledge of that well-known paper, not from reading it today. The report writer should treat these numbers as "very likely right, but not verified this session".

One-line summary for the whole topic: dopamine is not a "pleasure chemical". The best-supported picture is that it is (1) a teaching signal that says "that went better or worse than expected" and (2) a motivation signal that says "it is worth spending energy, attention or time right now". Which of these is the "real" job is still argued about in 2026.

---

## 1. Anatomy: where dopamine is made, where it goes, and the receptors

### Takeaway
A tiny number of cells (a few hundred thousand, out of ~86 billion neurons) in two midbrain clusters, the substantia nigra pars compacta (SNc) and the ventral tegmental area (VTA), broadcast dopamine to huge areas of the brain. In the striatum, dopamine pushes two opposing cell groups in opposite directions: D1 "go" cells get boosted, D2 "no-go" cells get quieted.

### Cited Findings
- **[WELL ESTABLISHED] Cell counts (bilateral, TH-positive neurons).** Human adult SNc: about 200,000 to 420,000; human VTA: about 60,000 to 65,000. Monkey SNc: ~120,000 to 270,000, VTA ~110,000. Rat SNc ~21,000 to 25,000, VTA ~20,000 to 40,000. Mouse ~8,000 to 12,000 in each. Counts vary between studies partly because of different counting methods. — [Björklund & Dunnett-style review, Front. Neuroanat. 2014 (PMC4266033)](https://pmc.ncbi.nlm.nih.gov/articles/PMC4266033)
- **[WELL ESTABLISHED] Where the two clusters project.** SNc mostly goes to the dorsal striatum (some to ventral striatum and cortex). VTA mostly goes to ventral striatum (nucleus accumbens) and cortex, a minority to amygdala, sparse to hippocampus. Each cluster receives overlapping but distinct inputs. — [PMC4266033](https://pmc.ncbi.nlm.nih.gov/articles/PMC4266033)
- **[DEBATED / estimate] Giant axons.** SNc dopamine neurons are estimated to have much larger axon trees and more synapses than VTA neurons, but the review notes this rests largely on computational reasoning, not direct measurement. — [PMC4266033](https://pmc.ncbi.nlm.nih.gov/articles/PMC4266033)
- **[WELL ESTABLISHED] The four classic pathways.**
  - Mesolimbic: VTA to nucleus accumbens and other forebrain areas; motivation, emotion, reward.
  - Mesocortical: VTA to prefrontal cortex; cognition, executive function, affect.
  - Nigrostriatal: SNc to caudate and putamen (dorsal striatum); purposeful movement; holds about 80% of the brain's dopamine. Blocking it with antipsychotics causes Parkinson-like movement side effects.
  - Tuberoinfundibular: hypothalamus (arcuate and periventricular nuclei) to the pituitary portal blood; dopamine here constantly holds prolactin release down, so D2 blockers raise prolactin.
  — [Psychopharmacology Institute, "The four dopamine pathways"](https://psychopharmacologyinstitute.com/publication/the-four-dopamine-pathways-relevant-to-antipsychotics-pharmacology-2096/)
- **[WELL ESTABLISHED] Two receptor families.** D1-like (D1, D5) couple to Gs/olf and raise cAMP (activate PKA). D2-like (D2, D3, D4) couple to Gi/o and lower cAMP. D1-like are mainly postsynaptic. D2-like are postsynaptic and also sit on the dopamine neurons themselves as "autoreceptors" (a self-brake). D3 binds agonists with higher affinity than other D2-like receptors. — [Dopamine receptor review (PMC4711768)](https://pmc.ncbi.nlm.nih.gov/articles/PMC4711768)
- **[WELL ESTABLISHED] Direct vs indirect pathway.** D1 receptors sit on striatal medium spiny neurons that project straight to the output nuclei (internal globus pallidus / substantia nigra reticulata): the direct pathway. D2 receptors sit on neurons projecting to the external globus pallidus: the indirect pathway. The two receptor types are mostly on separate cells. — [PMC4711768](https://pmc.ncbi.nlm.nih.gov/articles/PMC4711768)
- **[WELL ESTABLISHED as a model, simplified] "Go" vs "No-Go".** In Frank's computational framing, direct-pathway (D1) cells are "Go" cells that promote the action, indirect-pathway (D2) cells are "NoGo" cells that suppress it. Dopamine excites/strengthens Go and inhibits/weakens NoGo. — [Collins & Frank 2014, OpAL (Psychological Review)](https://ski.clps.brown.edu/papers/CollinsFrank_OpAL_psyrev.pdf)
- **[WELL ESTABLISHED] D2 receptors are higher affinity,** so they are occupied nearly all the time by background dopamine. This means the D2 system is well placed to notice brief pauses (dips) in dopamine, while D1 is better placed to notice bursts. — [Berke 2018, Nat. Neurosci. (PMC6358212)](https://pmc.ncbi.nlm.nih.gov/articles/PMC6358212)
- **[WELL ESTABLISHED] Regional job split in striatum (Berke's summary).** Dorsolateral striatum (motor): dopamine makes moving more likely or faster. Dorsomedial striatum (cognitive): dopamine helps decide if mental effort (attention, working memory) is worth it. Nucleus accumbens (motivational): dopamine signals whether long, effortful work is worth the time. — [Berke 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6358212)
- **[WELL ESTABLISHED] Release is shaped locally.** Dopamine release at the terminals is "rapidly and locally sculpted by receptors on dopamine terminals", partly independent of what the cell bodies are firing. Striatal cholinergic interneurons (via nicotinic receptors) can trigger or gate release; these interneurons pause for ~150 ms during dopamine bursts, possibly opening a "learning window". — [Berke 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6358212)

### Inferences
- Human total is roughly 260,000 to 485,000 midbrain dopamine neurons if you add the SNc and VTA ranges above (my arithmetic from the cited ranges; the often-quoted "about 400,000 to 600,000" figure fits the upper end). That is roughly 0.0005% of the brain's neurons, which is why "global dial" is a fair first approximation.
- But it is not one dial. It is at least three or four regional dials (motor striatum, cognitive striatum, accumbens, prefrontal cortex, plus the tail of striatum, see section 2), each with partly different signals. For Familiar, a small vector of dopamine values (one per brain module) is more faithful than a single scalar.
- The "go / no-go" picture is a useful simplification. Real direct and indirect pathway cells are often co-active during movement, so treat it as an engineering model rather than literal anatomy.

### Gaps
- No measured human figures were retrieved for axon arbor size or synapse number per dopamine neuron (often quoted from rat work as hundreds of thousands of release sites per SNc neuron; not verified here).
- D2 receptor occupancy thresholds for antipsychotic effect vs side effects (commonly quoted ~65% and ~80%) were not found in the fetched source.
- Did not retrieve a source on minor dopamine cell groups (retrorubral field A8, hypothalamic A11 to A14, retina, olfactory bulb).

---

## 2. What dopamine signals: reward prediction error and the newer findings

### Takeaway
The classic and still-central finding is that dopamine neurons fire a brief burst when things turn out better than expected, pause when worse, and do nothing when exactly as expected (reward prediction error, RPE). Since about 2013 the picture has widened: dopamine also ramps up as a goal approaches, tracks movement and novelty, differs between cell groups, and one group carries a value-free "action prediction error". The field in 2024 to 2026 is split between "extend RPE" and "replace RPE".

### Cited Findings

**The classic finding**
- **[WELL ESTABLISHED]** Schultz, Dayan & Montague 1997 ("A neural substrate of prediction and reward"): monkey dopamine neurons at first fired after unexpected juice. After training with a light that predicted juice, they fired at the light and not at the juice. If the predicted juice was withheld, firing dipped at the moment it should have arrived. Independently replicated in rodents. — [The Transmitter, "Reconstructing dopamine's link to reward" (Sept 2024)](https://www.thetransmitter.org/dopamine/reconstructing-dopamines-link-to-reward/)
- **[WELL ESTABLISHED]** The matching maths is temporal-difference (TD) learning: error = reward now + value of next moment minus value of this moment (δ = r + V(t+1) − V(t)). TD built on the 1972 Rescorla-Wagner model and was used in 1992 to teach a computer backgammon. — [The Transmitter (Uchida, Sept 2024)](https://www.thetransmitter.org/dopamine/does-a-new-theory-of-dopamine-replace-the-classic-model/); [The Transmitter (Askham, Sept 2024)](https://www.thetransmitter.org/dopamine/reconstructing-dopamines-link-to-reward/)
- **[WELL ESTABLISHED]** Size scales with surprise: when cues predict reward with 10% or 90% probability, omitting the more likely reward gives a bigger dip. — [The Transmitter (Uchida)](https://www.thetransmitter.org/dopamine/does-a-new-theory-of-dopamine-replace-the-classic-model/)
- **[WELL ESTABLISHED]** Firing rates: background ("tonic") firing is about 5 Hz ("a few spikes per second"); bursts exceed 30 Hz. — [Volkow et al. 2009, Neuropharmacology](https://tauruspet.med.yale.edu/staff/edm42/courses/ENAS_880/papers/wendol-lecture/Volkow%20et%20al_2009_Imag%20DA_Neuropharm_56_3-8-published.pdf); [Berke 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6358212)
- **[WELL ESTABLISHED] (not re-fetched)** Schultz's 2016 review describes the burst as starting roughly 70 to 100 ms after the event and lasting under about 200 ms, with a two-part shape: a first, fast part that reacts to anything salient or novel, then a second part that carries the actual value/RPE. — [Schultz 2016, Dialogues Clin. Neurosci. (PMC4826767)](https://pmc.ncbi.nlm.nih.gov/articles/PMC4826767)

**Distributional RL (Dabney et al. 2020, Nature)**
- **[DEBATED, strong data]** Different dopamine neurons are "optimistic" or "pessimistic". Standard RPE predicts all cells flip from dip to burst at the same reward size (the average). Instead, with seven reward sizes (0.1 to 20 μL), cells flipped anywhere from between the two smallest to between the two largest. For a 5 μL reward, 13 of 40 cells went up and 10 of 40 went down. — [Dabney et al. 2020 (PMC7476215)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7476215)
- Mechanism: each cell weights good news and bad news differently (α+ vs α−). Asymmetry index τ = α+/(α+ + α−), mean 0.48 across cells with significant spread. Optimistic cells amplify positive errors, pessimistic cells amplify negative errors. Together the population encodes the whole spread of possible rewards, not just the average, and the true reward distribution could be decoded from the cells. — [Dabney et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7476215)
- The same idea roughly doubled performance of deep RL agents on Atari-57 in the cited AI work. — [Dabney et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7476215)

**Ramps**
- **[DEBATED]** A 2013 paper reported dopamine release slowly "ramping" up as rats approach a reward. Later work argued ramps reflect value (how close/good the goal is) rather than error; Gershman showed an adjusted RPE model can produce ramps too. — [The Transmitter (Askham)](https://www.thetransmitter.org/dopamine/reconstructing-dopamines-link-to-reward/)
- **[DEBATED]** Berke: accumbens dopamine "correlated strongly with instantaneous state value" (expected future reward, discounted by how long it will take). Ramps last seconds only because the behaviour does; there was "no evidence for an inherently-slow dopamine signal". He argues some "RPE-like" release results may be an artefact of subtracting a baseline from a value signal. — [Berke 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6358212)
- **[DEBATED]** In virtual-reality "teleport" experiments (Uchida lab, Cell 2020), jumping a mouse toward the reward gave a brief dopamine increase and jumping it away gave a decrease: a "rate of change of value" signal, which is what TD error predicts. — [The Transmitter (Uchida)](https://www.thetransmitter.org/dopamine/does-a-new-theory-of-dopamine-replace-the-classic-model/)

**Movement, vigor and tonic dopamine**
- **[DEBATED as theory, influential]** Niv, Daw, Joel & Dayan 2007: tonic dopamine (probably in nucleus accumbens) reports the long-run average reward rate. That rate is the "opportunity cost of time": when rewards are plentiful, being slow is expensive, so the animal should act faster. This gives a principled reason why more dopamine means more vigorous responding. — [Niv et al. 2007, Psychopharmacology (abstract page)](https://www.princeton.edu/~yael/Psychopharm2006.htm)
- **[DEBATED]** Berke's challenge: the tonic firing of dopamine cells does not actually change with motivation; fast release changes do. Optogenetic dopamine effects on behaviour appear within "a couple hundred milliseconds". — [Berke 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6358212)
- **[WELL ESTABLISHED data]** Striatal dopamine fluctuates with spontaneous movements (Datta lab 2022), and is released even when mice sit still, with reward-related signal riding on noisy background (Tritsch lab 2023). — [The Transmitter (Askham)](https://www.thetransmitter.org/dopamine/reconstructing-dopamines-link-to-reward/)

**Wanting vs liking (Berridge & Robinson)**
- **[WELL ESTABLISHED]** Dopamine drives "wanting" (the pull toward a reward, triggered by cues) and not "liking" (the pleasure of having it). Dopamine antagonists, dopamine depletion, and amphetamine in accumbens did not change sucrose taste-reactivity (the standard facial measure of pleasure in rats). Blocking dopamine receptors does not consistently reduce drug euphoria in people. — [Salamone & Correa 2012, Neuron (PMC4450094)](https://pmc.ncbi.nlm.nih.gov/articles/PMC4450094); [Salamone Q&A, UConn Today](https://today.uconn.edu/?p=157670)
- **[WELL ESTABLISHED] (not re-fetched)** Berridge & Robinson 2016: rats with near-total dopamine loss still show normal "liking" faces to sugar; mice with extra dopamine "want" more but do not "like" more; pleasure itself depends on small opioid/endocannabinoid "hedonic hotspots". — [Berridge & Robinson 2016, American Psychologist (PMC5171207)](https://pmc.ncbi.nlm.nih.gov/articles/PMC5171207)

**Novelty, salience, aversive events**
- **[WELL ESTABLISHED data, DEBATED meaning]** Dopamine also responds to negative events such as foot shocks, and novel stimuli gave the highest levels in a 2022 study (Calipari lab), suggesting a novelty/salience component. — [The Transmitter (Askham)](https://www.thetransmitter.org/dopamine/reconstructing-dopamines-link-to-reward/)
- **[WELL ESTABLISHED]** Stress and aversive conditions activate dopamine; accumbens dopamine loss impairs shock avoidance; antagonists disrupt fear conditioning and place aversion. So "reward system" is a misleading name. — [Salamone & Correa 2012](https://pmc.ncbi.nlm.nih.gov/articles/PMC4450094); [Salamone Q&A](https://today.uconn.edu/?p=157670)
- **[WELL ESTABLISHED]** Tail-of-striatum dopamine neurons respond to threats, not reward, and help mice avoid threatening stimuli (2018 study). — [The Transmitter (Askham)](https://www.thetransmitter.org/dopamine/reconstructing-dopamines-link-to-reward/)

**Heterogeneity (2019 to 2026)**
- **[WELL ESTABLISHED]** Not all dopamine neurons report RPE. In mice running a virtual maze (Engelhard, Witten, Daw et al. 2019), individual VTA neurons responded to visual cues, movement, position and task variables that the classic model cannot explain. — [The Transmitter (Askham)](https://www.thetransmitter.org/dopamine/reconstructing-dopamines-link-to-reward/)
- **[DEBATED]** 2024 revised model (Daw, Witten and colleagues; "feature-specific prediction error"): each dopamine cell sees only a "narrow window on the world" (a few features), and the whole population adds up to a full RPE. Dudman objects that it fits only qualitatively. — [The Transmitter (Askham)](https://www.thetransmitter.org/dopamine/reconstructing-dopamines-link-to-reward/)
- **[WELL ESTABLISHED]** SNc cells lean toward alerting/movement responses and project more to dorsolateral striatum; VTA cells projecting to accumbens respond more to reward. — [Berke 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6358212)

**Action prediction error (Greenstreet et al. 2025, Nature)**
- **[NEW, single lab, mice; treat as promising not settled]** "Dopaminergic action prediction errors serve as a value-free teaching signal", Nature, 14 May 2025 (Sainsbury Wellcome Centre, UCL; co-first authors Greenstreet, Martinez Vergara, Johansson; senior author Stephenson-Jones; modelling by Clopath). Dopamine in the tail of the striatum tracked movement, not reward. It signals an action prediction error (APE): "did I do the action I usually do here?", with no value attached. It strengthens whatever is done most often, which is a habit signal. — [Sainsbury Wellcome Centre news release](https://www.sainsburywellcome.org/research-news/scientists-discover-new-way-brain-learns)
- Evidence: RPE-type neurons project everywhere in striatum except the tail; movement-type neurons project everywhere except nucleus accumbens. Mice with tail-of-striatum lesions learned normally up to about 60 to 70% correct, then improved only slowly, while controls shot up to expert level. Silencing the tail in expert mice badly hurt performance. Interpretation: two parallel learners, a value-based one (RPE) and a frequency-based one (APE); once a habit forms the brain can run on the cheap default policy. — [Sainsbury Wellcome Centre](https://www.sainsburywellcome.org/research-news/scientists-discover-new-way-brain-learns)
- Authors' speculation: the SNc movement-coding neurons that die in Parkinson's may be the APE ones, which could explain why habitual movements (walking) fail while flexible ones are spared. — [Sainsbury Wellcome Centre](https://www.sainsburywellcome.org/research-news/scientists-discover-new-way-brain-learns)

**Retrospective causal learning (Jeong et al. 2022, Science; "ANCCR")**
- **[DEBATED]** ANCCR ("adjusted net contingency for causal relations", Namboodiri lab, UCSF) says dopamine does not signal forward-looking prediction error. Instead, when something meaningful happens (a reward), the brain looks backward to ask "what tends to come before this?", and dopamine marks events as meaningful causes. Across 11 experiments it predicted dopamine release better than a classic RPE model. Example: with repeated unexpected sugar rewards, classic RPE predicts the dopamine response shrinks; ANCCR predicts it grows; it grew. — [The Transmitter (Askham)](https://www.thetransmitter.org/dopamine/reconstructing-dopamines-link-to-reward/)
- **[DEBATED] Criticism (Uchida, Harvard, Sept 2024):** ANCCR did not reproduce the teleport results or the probability-scaled omission dips without "somewhat arbitrary and untested assumptions"; TD already has a backward view; only simple TD variants were tested, and TD models with better parameters explain some of Jeong's data (Qian et al. 2024). His verdict: ANCCR does not replace TD, but both will stay useful. Paton's unpublished work reportedly found most of Namboodiri's data fit RPE models. — [The Transmitter (Uchida)](https://www.thetransmitter.org/dopamine/does-a-new-theory-of-dopamine-replace-the-classic-model/); [The Transmitter (Askham)](https://www.thetransmitter.org/dopamine/reconstructing-dopamines-link-to-reward/)

**Other rival accounts and the state of the debate**
- **[DEBATED]** Coddington & Dudman (Janelia, 2018 and 2022): dopamine sets the rate of learning of a behavioural policy rather than reporting RPE; reward responses stay strong after learning, which the classic model does not predict. — [The Transmitter (Askham)](https://www.thetransmitter.org/dopamine/reconstructing-dopamines-link-to-reward/)
- **[DEBATED]** Songbirds (Goldberg lab): dopamine signals errors in the bird's own song performance (2016), and in 2023 responded to a female's call rather than to water. So the "reward" can be whatever the animal's current goal is. — [The Transmitter (Askham)](https://www.thetransmitter.org/dopamine/reconstructing-dopamines-link-to-reward/)
- **[State of play]** Namboodiri warns RPE is so flexible it "could literally fit everything". Daw says keep and extend RPE, though the classic version's simplicity now seems "ludicrous". Gershman would "completely drop" RPE given compelling evidence but says it is not there yet. Humphries: the field "felt like the story was finished" but "it's not". — [The Transmitter (Askham)](https://www.thetransmitter.org/dopamine/reconstructing-dopamines-link-to-reward/)
- **[Berke's synthesis]** Dopamine tells target circuits whether it is "worth expending a limited internal resource, such as energy, attention, or time". The same dopamine burst can mean "learn" or "go now" depending on the state of the receiving circuit. — [Berke 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6358212)

### Inferences
- Safe core for a model: RPE as a learning signal in the "accumbens/critic" module. This is the single most replicated result and nothing in the newer work removes it; the newer work adds signals around it.
- The newer findings line up neatly with separate modules: RPE (value learning) in a critic; APE (habit, frequency-based) in a separate "habit" learner; ramps/value as a moment-to-moment "how close am I to the goal" signal that drives vigor; novelty/salience as a fast first response that is value-blind.
- "Reward" is whatever the agent currently has as a goal (songbird result), so the reward function should come from the agent's drives, not a fixed list.

### Gaps
- Schultz 1997/2016 primary texts were blocked; exact burst latency/duration figures and the share of dopamine neurons that show RPE (often quoted as 70 to 80% in monkey recordings) are from memory and marked as such.
- Did not retrieve the Gershman, Datta et al. 2024 Nature Neuroscience perspective ("Explaining dopamine through prediction errors and beyond") directly, nor any 2025 to 2026 review beyond the Greenstreet paper; there may be newer rebuttals/replications of ANCCR and APE not captured here.
- No independent replication of the Greenstreet APE result was found in this session.

---

## 3. Behavioural effects

### Takeaway
Raising dopamine makes animals and people more willing to work, faster, more drawn to rewards and reward cues, and better at learning from good outcomes; lowering it makes them choose low-effort options, move slowly, and learn better from bad outcomes. In prefrontal cortex the effect on thinking is an inverted U: too little or too much both hurt.

### Cited Findings

**Motivation and effort (Salamone)**
- **[WELL ESTABLISHED]** Lever-vs-chow task: rats can press a lever for a preferred food or just eat free, boring chow. Normally they mostly press. Low doses of D1 or D2 blockers cut lever pressing and substantially increase chow eating. Total food intake and food preference are unchanged. So the animal is still hungry and still prefers the good food; it just will not pay the effort. Appetite suppressants and pre-feeding do not produce this pattern. — [Salamone & Correa 2012 (PMC4450094)](https://pmc.ncbi.nlm.nih.gov/articles/PMC4450094)
- **[WELL ESTABLISHED]** T-maze with barrier: one arm has 4 pellets behind a barrier, the other 2 pellets with no barrier. Accumbens dopamine depletion shifts choice to the easy arm. Remove the barrier and the dopamine-depleted rats pick the big reward as usual. If the other arm is empty they will still climb. — [Salamone & Correa 2012](https://pmc.ncbi.nlm.nih.gov/articles/PMC4450094)
- **[WELL ESTABLISHED]** Sensitivity is to work, not waiting: depleted rats were more sensitive to high lever-press ratios but not to time delays of 30 to 120 s. Easy schedules (one press per reward) were barely affected. Amphetamine biases toward high-effort, high-reward choices. — [Salamone & Correa 2012](https://pmc.ncbi.nlm.nih.gov/articles/PMC4450094)
- **[WELL ESTABLISHED]** Low accumbens dopamine reduces spontaneous and novelty-driven locomotion and rearing. Quote: "accumbens DA does not mediate primary food motivation or appetite". — [Salamone & Correa 2012](https://pmc.ncbi.nlm.nih.gov/articles/PMC4450094)
- Berke adds: with low accumbens dopamine, animals prepare for sleep instead of working. — [Berke 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6358212)

**Learning from rewards vs punishments (Frank 2004)**
- **[WELL ESTABLISHED] (not re-fetched; details from memory)** Frank, Seeberger & O'Reilly 2004 (Science, "By carrot or by stick"): Parkinson's patients did a probabilistic choice task (pairs rewarded about 80/20, 70/30, 60/40). Off medication (low dopamine) they were better at learning to avoid the bad option than at choosing the good one. On dopamine medication the pattern reversed: better at choosing the good option, worse at avoiding the bad one. Explanation: bursts teach "Go" via D1; dips teach "NoGo" via D2; medication fills in the dips so NoGo learning fails. — [Frank et al. 2004 as cited and modelled in Collins & Frank 2014](https://ski.clps.brown.edu/papers/CollinsFrank_OpAL_psyrev.pdf)
- **[WELL ESTABLISHED]** OpAL paper confirms the general account: medication-state asymmetries in learning from positive vs negative outcomes; high tonic dopamine can block D2 detection of dips, reducing sensitivity to negative prediction errors; low dopamine increases sensitivity to dips. — [Collins & Frank 2014](https://ski.clps.brown.edu/papers/CollinsFrank_OpAL_psyrev.pdf)

**Working memory and the inverted U (Cools & D'Esposito 2011)**
- **[WELL ESTABLISHED] (not re-fetched)** Prefrontal dopamine vs performance is an inverted U: there is an optimal middle level (mostly via D1 receptors), and both too little and too much impair working memory. The effect of a dopamine drug depends on your baseline: people with low baseline dopamine tend to improve, people with high baseline tend to get worse. Prefrontal D1 dopamine favours stability (holding a goal against distraction); striatal D2 dopamine favours flexibility (updating/switching). The two trade off. — [Cools & D'Esposito 2011, Biological Psychiatry (PMC3111448)](https://pmc.ncbi.nlm.nih.gov/articles/PMC3111448)
- **[WELL ESTABLISHED]** Berke's consistent framing: in dorsomedial striatum, dopamine helps decide whether cognitive effort (attention, working memory, model-based planning) is worth spending. — [Berke 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6358212)

**Exploration vs exploitation**
- **[DEBATED] (not re-fetched; details from memory)** Chakroun et al. 2020 (eLife), healthy volunteers on a 4-armed bandit under placebo, L-dopa and haloperidol: L-dopa reduced directed (uncertainty-seeking) exploration; no clear effect on random exploration. Other human and animal work points the other way or to different mechanisms (e.g. prefrontal COMT gene effects on directed exploration; striatal dopamine and random exploration). No consensus on sign. — [Chakroun et al. 2020, eLife](https://elifesciences.org/articles/51260)
- **[Model-based claim]** In OpAL, dopamine level at choice time rescales how much learned benefits (G) vs learned costs (N) count; this changes which options look worth it, not only how random choice is. — [Collins & Frank 2014](https://ski.clps.brown.edu/papers/CollinsFrank_OpAL_psyrev.pdf)

**Risk-taking and impulsivity**
- **[WELL ESTABLISHED clinically]** Dopamine agonist drugs cause gambling and other impulse-control disorders in a sizeable minority of Parkinson's patients (numbers in section 4). These patients show decisional impulsivity (steeper delay discounting, more risk-taking, jumping to conclusions) rather than motor impulsivity, bigger ventral striatal dopamine release to reward cues, and a shift toward learning more from gains than losses. — [Voon et al. 2017, Lancet Neurology (author manuscript)](https://www.repository.cam.ac.uk/bitstream/1810/263134/1/Voon_et-al-2017-The_Lancet_Neurology-AM.pdf)
- **[Theory]** Distributional coding gives a natural route to risk attitudes: an agent that listens more to its "optimistic" dopamine channels is risk-seeking, one that listens to "pessimistic" channels is risk-averse. The authors speculatively link asymmetric coding to mood disorders and addiction. — [Dabney et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7476215)

**Time perception**
- **[DEBATED]** Soares, Atallah & Paton 2016 (Science): mice judged whether the gap between two tones was short or long. Briefly activating midbrain dopamine neurons made them underestimate the interval (the internal clock ran slow); inhibiting made them overestimate. This is opposite to the older "dopamine speeds up the clock" idea from drug studies, where results were mixed (faster in some, slower or no effect in others). Fits everyday experience that time flies when things are unexpectedly good. — [ScienceDaily summary of Soares et al. 2016](https://www.sciencedaily.com/releases/2016/12/161208143354.htm)

### Inferences
- The effort results give a clean, modellable rule: dopamine does not change what the agent prefers, it changes the exchange rate between effort cost and reward benefit. Low dopamine means "same preferences, lower willingness to pay".
- Stability vs flexibility is a second dial-like effect: high "prefrontal" dopamine means the planner sticks to its current goal and resists distraction; high "striatal" dopamine means the gate opens more easily and the agent switches goals more readily.
- Exploration: do not hard-code "more dopamine = more exploration". The evidence on direction is mixed. A defensible design is novelty-triggered phasic dopamine giving an exploration bonus, and tonic dopamine controlling vigor and effort rather than randomness.

### Gaps
- Frank 2004 exact sample sizes and effect sizes not verified (source PDF not fetchable).
- Cools & D'Esposito and Chakroun full texts blocked; specifics (drug doses, n) not verified.
- No source retrieved on dopamine and risk preference in healthy humans beyond the Parkinson's ICD literature.
- Human time-perception data (e.g. in Parkinson's, or with stimulants) not retrieved; only the mouse study.

---

## 4. Clinical and drug evidence; pop-science myths

### Takeaway
The strongest causal evidence for what dopamine does in humans comes from disease and drugs: lose it and you get Parkinson's (slow, effortful, poor habit execution); push it up with agonists and about 1 in 6 patients develop gambling or other compulsions; addictive drugs produce fast, large surges that teach "wanting" without lasting "liking". "Dopamine detox" and "dopamine hit = pleasure" are marketing, not neuroscience.

### Cited Findings

**Parkinson's disease**
- **[WELL ESTABLISHED]** Caused by death of SNc dopamine neurons (the nigrostriatal pathway, which carries ~80% of brain dopamine); blocking the same pathway with antipsychotics produces Parkinson-like symptoms. — [Psychopharmacology Institute](https://psychopharmacologyinstitute.com/publication/the-four-dopamine-pathways-relevant-to-antipsychotics-pharmacology-2096/)
- **[WELL ESTABLISHED]** Off medication, patients learn better from negative outcomes; on medication, better from positive (section 3). — [Collins & Frank 2014](https://ski.clps.brown.edu/papers/CollinsFrank_OpAL_psyrev.pdf)
- **[Hypothesis, 2025]** The neurons lost may be the action-prediction-error (habit) ones, explaining why automatic movements like walking suffer most. — [Sainsbury Wellcome Centre](https://www.sainsburywellcome.org/research-news/scientists-discover-new-way-brain-learns)

**Dopamine agonist impulse-control disorders (ICDs)**
- **[WELL ESTABLISHED]** DOMINION study, 3,090 treated Parkinson's patients (US and Canada): 13.6% had at least one ICD. Compulsive buying 5.7%, gambling 5.0%, binge eating 4.3%, compulsive sexual behaviour 3.5%; 3.9% had two or more. — [Weintraub & Mamikonyan 2019, Am. J. Psychiatry](https://psychiatryonline.org/doi/10.1176/appi.ajp.2018.18040465); [Voon et al. 2017](https://www.repository.cam.ac.uk/bitstream/1810/263134/1/Voon_et-al-2017-The_Lancet_Neurology-AM.pdf)
- **[WELL ESTABLISHED]** 17.1% with a dopamine agonist vs 6.9% without; odds ratio 2.72 (95% CI 2.08 to 3.54). Pramipexole 17.7% vs ropinirole 15.5%. — [Voon et al. 2017](https://www.repository.cam.ac.uk/bitstream/1810/263134/1/Voon_et-al-2017-The_Lancet_Neurology-AM.pdf)
- **[WELL ESTABLISHED]** Over 4 years, 39% of agonist-treated patients who started without an ICD developed one (median onset 23 months). ICDs often improve when the agonist is reduced or stopped. — [Weintraub & Mamikonyan 2019](https://psychiatryonline.org/doi/10.1176/appi.ajp.2018.18040465)
- **[DEBATED mechanism]** "Overdose" idea: Parkinson's spares the ventral (reward) dopamine system, so a dose that fixes the motor system over-drives the reward system and squashes its dynamic range. Risk tracks how D3-selective the agonist is (D3 receptors are concentrated ventrally). Steady, long-acting delivery seems safer than pulses. — [Voon et al. 2017](https://www.repository.cam.ac.uk/bitstream/1810/263134/1/Voon_et-al-2017-The_Lancet_Neurology-AM.pdf)

**Schizophrenia and aberrant salience (Kapur 2003)**
- **[WELL ESTABLISHED as leading framework; details DEBATED] (not re-fetched)** Kapur 2003: dopamine's normal job is to stamp things as "important, pay attention" (motivational salience). In psychosis, dysregulated, context-inappropriate dopamine release stamps irrelevant things as important. Delusions are the person's attempt to explain why random things feel so significant; hallucinations are over-salient internal perceptions. Antipsychotics (D2 blockers) "dampen" salience rather than erase beliefs, which is why symptoms fade gradually and patients say things "bother them less". — [Kapur 2003, Am. J. Psychiatry (PubMed)](https://pubmed.ncbi.nlm.nih.gov/12505794/)
- **[WELL ESTABLISHED]** All antipsychotics reduce dopamine transmission; mesolimbic D2 blockade reduces positive symptoms; low mesocortical dopamine is proposed to underlie negative and cognitive symptoms. — [Psychopharmacology Institute](https://psychopharmacologyinstitute.com/publication/the-four-dopamine-pathways-relevant-to-antipsychotics-pharmacology-2096/)

**Addiction**
- **[WELL ESTABLISHED]** Addictive drugs raise striatal dopamine, and the size of the rise tracks the reported "high". Speed matters: IV methylphenidate (0.5 mg/kg) produces a high; oral methylphenidate (0.75 to 1 mg/kg) raises dopamine too but slowly and is not usually felt as rewarding. Fast routes (IV, smoking) are the addictive ones. — [Volkow et al. 2009](https://tauruspet.med.yale.edu/staff/edm42/courses/ENAS_880/papers/wendol-lecture/Volkow%20et%20al_2009_Imag%20DA_Neuropharm_56_3-8-published.pdf)
- **[WELL ESTABLISHED]** In addicted people, striatal D2 receptor availability is reduced (cocaine, heroin, alcohol, methamphetamine, nicotine), lasting months after detox, and drug-evoked dopamine release is at least 50% lower than in controls. Drug cues alone raise dorsal striatal dopamine and this tracks craving. Prefrontal regions (orbitofrontal, cingulate, dorsolateral) are under-active, linked to poor inhibitory control. — [Volkow et al. 2009](https://tauruspet.med.yale.edu/staff/edm42/courses/ENAS_880/papers/wendol-lecture/Volkow%20et%20al_2009_Imag%20DA_Neuropharm_56_3-8-published.pdf)
- **[WELL ESTABLISHED] (not re-fetched)** Incentive-sensitisation theory: repeated drug use makes the dopamine "wanting" system over-react to drug cues for a long time (years), while "liking" stays flat or falls. Hence craving without pleasure. — [Berridge & Robinson 2016 (PMC5171207)](https://pmc.ncbi.nlm.nih.gov/articles/PMC5171207)
- **[Inference from RPE theory, widely held]** A drug that chemically forces dopamine up produces a "better than expected" signal every single time, which normal rewards cannot do once they are predicted. So the value of drug-taking keeps being pushed up (see Inferences).

**ADHD and stimulants**
- **[WELL ESTABLISHED, partial sourcing]** Methylphenidate and amphetamine raise striatal dopamine; taken orally at clinical doses the rise is slow and not typically felt as a high. — [Volkow et al. 2009](https://tauruspet.med.yale.edu/staff/edm42/courses/ENAS_880/papers/wendol-lecture/Volkow%20et%20al_2009_Imag%20DA_Neuropharm_56_3-8-published.pdf)
- See Gaps: no dedicated ADHD source was retrieved.

**Pop-science claims**
- **[MYTH] "Dopamine is the pleasure chemical."** Salamone calls this internet and popular-press mythology. Blocking dopamine does not change how much food is enjoyed and does not consistently block drug euphoria. Dopamine is also released by stress and aversive events. — [Salamone Q&A, UConn Today](https://today.uconn.edu/?p=157670); [Salamone & Correa 2012](https://pmc.ncbi.nlm.nih.gov/articles/PMC4450094)
- **[MYTH] "Dopamine fasting / detox resets your dopamine."** Salamone: the label is "ludicrously oversimplified" and "the use of the term 'dopamine' is a marketing ploy"; you could as well call it "cortisol fasting". Taking breaks from stimulation may help people relax, but that is untested as a therapy and says nothing about dopamine levels: "Uncontrolled idiosyncratic application and individual self-reports are not the way to determine if it is effective." — [Salamone Q&A, UConn Today](https://today.uconn.edu/?p=157670)
- **[MYTH, with a grain of truth] "Every notification is a dopamine hit that depletes you."** True part: unpredictable rewards and reward cues do drive phasic dopamine and cue-triggered wanting (RPE and incentive salience, above). False part: there is no evidence that ordinary activities "drain" a dopamine tank that then needs refilling; dopamine neurons fire at about 5 Hz all the time, and the documented long-term receptor changes are from addictive drugs, not from phones. — [Volkow et al. 2009](https://tauruspet.med.yale.edu/staff/edm42/courses/ENAS_880/papers/wendol-lecture/Volkow%20et%20al_2009_Imag%20DA_Neuropharm_56_3-8-published.pdf); [Salamone Q&A](https://today.uconn.edu/?p=157670)
- **[MYTH] "Reward system" = only good things.** The term "serves to downplay its role in aversive motivation". — [Salamone & Correa 2012](https://pmc.ncbi.nlm.nih.gov/articles/PMC4450094)

### Inferences
- Too little dopamine (Parkinson's, antagonists): slow, low effort, picks easy options, weak habits, over-learns from punishment, apathy. Too much or badly timed (agonists, stimulants at high dose, psychosis): impulsive, risk-seeking, compulsive, under-learns from punishment, sees meaning in noise, distractible. These two columns are the best available "ground truth" for testing a dopamine dial in an agent.
- The addiction hijack in RPE terms: because the drug's dopamine surge is pharmacological, the error never goes to zero, so learned value grows without limit. An agent with a reward source that bypasses the critic's prediction would show the same runaway.
- The ICD "overdose" result shows why one global dial is risky: the right level for the motor loop was the wrong level for the reward loop.

### Gaps
- ADHD: no primary source retrieved. Commonly stated but unverified here: stimulants block the dopamine (and noradrenaline) transporter; low clinical doses mainly improve prefrontal function, consistent with the inverted U; the "ADHD = low dopamine" story is itself considered an oversimplification.
- Kapur 2003 and Berridge & Robinson 2016 pages were blocked; summaries are from background knowledge.
- No controlled trials of "dopamine fasting" were found; Salamone's Q&A date was not shown on the page (the trend dates from about 2019).
- Percentage size of D2 receptor reduction in addiction not given in the fetched source.

---

## 5. Timescales

### Takeaway
Dopamine works on three clocks: sub-second bursts and dips (teaching and "go now" signals), seconds-long ramps and minutes-long background levels (motivation/vigor), and weeks-to-months receptor changes (sensitisation, tolerance). Whether a truly separate slow "tonic" signal exists is itself debated.

### Cited Findings
- **[WELL ESTABLISHED] Phasic.** Baseline firing ~5 Hz; bursts >30 Hz. — [Volkow et al. 2009](https://tauruspet.med.yale.edu/staff/edm42/courses/ENAS_880/papers/wendol-lecture/Volkow%20et%20al_2009_Imag%20DA_Neuropharm_56_3-8-published.pdf). Bursts produce sub-second release transients; dopamine release tracked value on a ~100 ms timescale; optogenetic effects on behaviour appear within "a couple hundred milliseconds". — [Berke 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6358212)
- **[WELL ESTABLISHED] (not re-fetched)** Burst onset about 70 to 100 ms after the event, duration under ~200 ms; first component is salience/novelty, second is value. — [Schultz 2016 (PMC4826767)](https://pmc.ncbi.nlm.nih.gov/articles/PMC4826767)
- **[WELL ESTABLISHED]** Cholinergic interneuron pauses of ~150 ms line up with dopamine bursts and may mark when dopamine is allowed to drive learning. — [Berke 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6358212)
- **[DEBATED] Ramps (seconds).** Last as long as the approach behaviour lasts. — [Berke 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6358212)
- **[DEBATED] Tonic (minutes).** Niv et al.: tonic level = long-run average reward rate, sets vigor. — [Niv et al. 2007](https://www.princeton.edu/~yael/Psychopharm2006.htm). Berke: minute-scale changes seen with microdialysis (which averages over ~1 to many minutes) may just be the sum of fast events; tonic cell firing does not change with motivation; "no evidence for an inherently-slow dopamine signal". — [Berke 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6358212)
- **[WELL ESTABLISHED] Two postsynaptic effects with different speeds.** Dopamine changes excitability (fast; affects performance now) and plasticity (slow; affects learning for later). — [Berke 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6358212)
- **[WELL ESTABLISHED] Long-term (months+).** Reduced D2 receptor availability in addiction persists months after detox. — [Volkow et al. 2009](https://tauruspet.med.yale.edu/staff/edm42/courses/ENAS_880/papers/wendol-lecture/Volkow%20et%20al_2009_Imag%20DA_Neuropharm_56_3-8-published.pdf). ICDs on agonists emerge over months to years (median 23 months). — [Weintraub & Mamikonyan 2019](https://psychiatryonline.org/doi/10.1176/appi.ajp.2018.18040465)

### Inferences
- For an agent tick loop: phasic = an event-driven pulse lasting 1 to 2 ticks at ~100 to 200 ms resolution; "tonic" = a leaky running average of recent reward (time constant of tens of seconds to minutes); receptor adaptation = a very slow gain that drifts with chronic high or low levels (hours of game time).
- Because the slow level may just be the smoothed fast signal, one clean implementation is a single RPE/value stream plus low-pass filters at two or three time constants. This matches both Niv's and Berke's views well enough.

### Gaps
- No reuptake/clearance time constants (dopamine transporter kinetics; slower clearance in prefrontal cortex than striatum) were retrieved.
- No source retrieved for circadian or sleep-related dopamine changes.

---

## 6. How to model it in an agent (computational theories and design ideas)

### Takeaway
Three off-the-shelf pieces cover most of the biology: an actor-critic with a TD error (learning), OpAL's separate Go and NoGo weights whose balance is set by dopamine level (choice and learning asymmetry), and Niv's average-reward term (vigor). Newer results suggest optional add-ons: a distributional critic, a value-free habit learner, and a novelty pulse.

### Cited Findings
- **[WELL ESTABLISHED] TD error.** δ = r + V(next) − V(now). Positive δ = burst, negative δ = dip. — [The Transmitter (Uchida)](https://www.thetransmitter.org/dopamine/does-a-new-theory-of-dopamine-replace-the-classic-model/)
- **[Published model] OpAL (Opponent Actor Learning; Collins & Frank 2014), exact equations:**
  - Critic: δ(t) = r(t) − V(t); V(t+1) = V(t) + α_C · δ(t)
  - Go weights (D1, direct): G_a(t+1) = G_a(t) + α_G · G_a(t) · δ(t)
  - NoGo weights (D2, indirect): N_a(t+1) = N_a(t) + α_N · N_a(t) · (−δ(t))
  - Choice: Act_a = β_G · G_a − β_N · N_a; p(a) = softmax(Act)
  - The multiplication by the current weight (G_a or N_a) is a Hebbian term the authors found necessary to fit the data. Weights stay positive.
  — [Collins & Frank 2014](https://ski.clps.brown.edu/papers/CollinsFrank_OpAL_psyrev.pdf)
- **[Published model] How dopamine enters OpAL.** Two separate places: (a) during learning, via α_G and α_N (strong bursts raise learning from good outcomes; high tonic dopamine hides dips from D2 so learning from bad outcomes falls; low dopamine does the reverse); (b) at choice time, via β_G and β_N (high dopamine makes learned benefits count more and learned costs count less; low dopamine the reverse). The paper parameterises this roughly as β_G = β(1+ρ), β_N = β(1−ρ) with ρ the dopamine level (exact symbol garbled in extraction; form reconstructed). — [Collins & Frank 2014](https://ski.clps.brown.edu/papers/CollinsFrank_OpAL_psyrev.pdf)
- **[Published model] What OpAL reproduces.** Parkinson's on/off learning asymmetry; "choose the best" vs "avoid the worst" biases; effort-based choice (lever pressing, T-maze barrier) and its reduction under dopamine blockade; D2-blockade-induced aberrant learning on the rotarod. — [Collins & Frank 2014](https://ski.clps.brown.edu/papers/CollinsFrank_OpAL_psyrev.pdf)
- **[Published model] Vigor.** Extend RL so the agent chooses not just what to do but how fast. Acting faster costs more energy; acting slower delays all future reward. The price of delay is the average reward rate, carried by tonic dopamine. Result: optimal latency shrinks as average reward rate rises. — [Niv et al. 2007](https://www.princeton.edu/~yael/Psychopharm2006.htm)
- **[Published model] Distributional critic.** Many value channels, each with its own α+ and α−; τ = α+/(α+ + α−) sets how optimistic the channel is. — [Dabney et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7476215)
- **[New model] Dual learner.** RPE system learns values; APE system learns "what I usually do here" independent of value; together they gave faster expert-level learning than RPE alone in mice and in the Clopath model. — [Sainsbury Wellcome Centre](https://www.sainsburywellcome.org/research-news/scientists-discover-new-way-brain-learns)
- **[Design principle] Same signal, two uses.** Target circuits switch between using dopamine for learning and for immediate performance; dopamine signals whether to spend "energy, attention, or time". — [Berke 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6358212)

### Inferences (design ideas for Familiar; these are the researcher's suggestions, not published results)
Mapping to the user's modules (reflexes, instinct chooser, Arbiter ≈ basal ganglia, LLM planner ≈ prefrontal cortex, drives/emotions):

1. **Critic + phasic dopamine (learning signal).** Keep a cheap value estimate V(state). Each tick compute δ. Reward r should come from the drives (hunger falling, danger escaped, ore gained), so "reward" follows current goals. Emit `da_phasic = δ` as a short pulse.
2. **Arbiter as OpAL.** For each candidate action/skill keep G (learned benefit) and N (learned cost). Update with the OpAL rules above. Score = β_G·G − β_N·N, softmax to pick. This gives go vs no-go learning for free.
3. **Tonic dopamine dial `DA` in [0,1], default ~0.5.** Computed as a leaky average of recent reward (Niv), then nudged by drives (fatigue, hunger, safety) and optional "drug" overrides for experiments. Wire it to:
   - **Benefit/cost weighting:** β_G = β(1+k·(DA−0.5)), β_N = β(1−k·(DA−0.5)). High DA: pursues rich but costly options (deep mining trip). Low DA: takes the easy option (stay near base). This reproduces Salamone's effort result.
   - **Vigor:** action latency / sprinting / how often the instinct chooser is polled scales with DA. Low DA = slow, pauses, goes to bed.
   - **Learning asymmetry:** α_G rises and α_N falls with DA. High DA: learns from wins, ignores losses (overconfident, gambler). Low DA: learns from losses (cautious).
   - **Go threshold:** if no action's score clears a threshold, do nothing. Threshold falls as DA rises (Parkinson-like freezing at very low DA, impulsive acting at high DA).
4. **Planner (LLM) inverted U.** Mid DA: planner holds its current goal for a sensible time. Low DA: goal fades, drifts, low persistence. High DA: either over-rigid or, via the gating term, switches goals too readily/distractible. Implement as a "goal persistence" and "replan threshold" that peak at mid DA. Consider two dials (`DA_pfc` for stability, `DA_striatal` for gate-opening), since Cools & D'Esposito say they trade off.
5. **Novelty/salience pulse.** New block type, new mob, new biome: fire a brief value-blind positive pulse (Schultz's first component). Use it as an exploration bonus and to push the event into the planner's attention. Too much of it = "aberrant salience" (agent attaches importance to irrelevant things), a nice testable failure mode.
6. **Habit learner (APE), optional.** A second table counting "what I usually do in this state", updated without reference to reward. Mix its vote into the Arbiter more strongly as behaviour becomes well practised. This gives cheap, fast habits and frees the planner.
7. **Distributional critic, optional.** Several V channels with different τ. Risk attitude = which channels the Arbiter reads; can be tied to mood.
8. **Slow adaptation.** If DA stays high for a long time, slowly lower receptor gain (tolerance); if cues repeatedly precede big rewards, slowly raise cue-triggered "wanting" (sensitisation). Only add if modelling addiction-like behaviour is a goal.
9. **Sanity tests drawn from the literature.** (a) Lower DA: agent switches from high-effort/high-reward to low-effort option without changing its stated preference. (b) Low DA improves avoid-learning, high DA improves approach-learning (Frank 2004). (c) Raise average reward rate: latencies drop (Niv). (d) Clamp δ positive for one action: runaway preference (addiction). (e) Very high DA: more risky/impulsive picks (ICD pattern).
10. **Do not** wire DA to a "pleasure" or "happiness" readout. If the agent has a liking/hedonic signal, keep it separate (Berridge), so it can want without liking.

Caveat on exploration temperature: OpAL changes benefit/cost weighting, not randomness per se, and human drug data on dopamine and exploration are mixed. If a softmax temperature is tied to DA, label it as a modelling choice, not as established biology.

### Gaps
- Did not retrieve the newer OpAL* paper (Jaskir & Frank, eLife 2023, "On the normative advantages of dopamine and striatal opponency for learning and choice"), which makes the dopamine level adapt online to how rich the environment is; it is the natural next read for an adaptive DA dial. URL seen in search: https://elifesciences.org/articles/85107 (not read).
- Frank's full neural-network basal ganglia model (2005/2006) and prefrontal gating models (PBWM, O'Reilly & Frank 2006) were not retrieved.
- No source was found that validates any of these models inside an LLM-plus-controller game agent; the design ideas above are extrapolations.
- OpAL's reaction-time equation and the exact symbol/form of the dopamine-asymmetry parameter could not be extracted cleanly from the PDF.
