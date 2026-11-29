# Noradrenaline (norepinephrine) and acetylcholine: how each drives behaviour, and how to model each as a dial in an agent

Researcher notes, 11 November 2026.

Confidence tags used on every claim:
- **[WE]** = well established (textbook-level or replicated across many labs)
- **[D]** = debated, or a theory that is influential but not settled
- **[MYTH]** = common pop-science simplification that is wrong or misleading

Source access note for the report writer: several PubMed Central pages (Arnsten 2009, Joshi 2016 full text, Hasselmo 2006 PMC copy) returned a bot-check page and could not be read. Where that happened I used another copy (publisher abstract, a university-hosted PDF, or a later review that summarises the paper) and say so. Anything I could not source this session is listed under Gaps, not in Cited Findings.

---

## 1. Noradrenaline: where it is made, where it goes, receptors

### Takeaway
Noradrenaline for the whole forebrain comes from one tiny brainstem cluster, the locus coeruleus (LC, "blue spot"): tens of thousands of cells in a human, a few thousand in a rodent, sending branches to nearly everything from spinal cord to cortex. That "small source, huge reach" layout is why it behaves like a global dial; but newer work shows it is less uniform than the classic picture, with sub-groups of cells aimed at different targets.

### Cited Findings
- [WE] Human LC cell count: "22,000 to 51,000 total pigmented neurons" in adult human males (both sides together, per the cited anatomical counts). — [Wikipedia: Locus coeruleus](https://en.wikipedia.org/wiki/LC-NA_system)
- [WE] Rodent LC is "a mere 3,000 brain cells" and is "similarly diminutive in primates" relative to brain size. — [Poe et al. 2020, Nat Rev Neurosci](https://pmc.ncbi.nlm.nih.gov/articles/8991985)
- [WE] Targets: spinal cord, brainstem, cerebellum, hypothalamus, thalamus, hippocampus, amygdala, basal forebrain, whole cortex, tectum, and the ventral tegmental area (a dopamine source). — [Wikipedia: Locus coeruleus](https://en.wikipedia.org/wiki/LC-NA_system); similar list (olfactory bulb, frontal and visual cortex, thalamus, midbrain, cerebellum, spinal cord, caudate-putamen, motor cortex) in [Poe et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/8991985)
- [WE] Inputs that drive the LC: medial prefrontal cortex (steady excitatory input), nucleus paragigantocellularis, lateral hypothalamus (orexin, excitatory), plus amygdala, cingulate, cerebellum and raphe. — [Wikipedia: Locus coeruleus](https://en.wikipedia.org/wiki/LC-NA_system)
- [WE] Receptors: nine adrenergic subtypes in three families: alpha-1 (A, B, D), alpha-2 (A, B, C), beta (1, 2, 3). — [Poe et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/8991985)
- [WE] Firing-rate range is narrow: from "almost completely silent in REM sleep" up to "5-6 Hz in stress"; spontaneous firing in slice recordings 0.5-5 Hz. — [Poe et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/8991985)
- [D, newer view] The LC is modular, not one uniform broadcast. Cells projecting to anxiety/aversion circuits (anterior cingulate, amygdala) are separate from cells projecting to pain-control circuits (spinal cord); forebrain-projecting cells (amygdala, infralimbic prefrontal) are more excitable and fire faster than motor-cortex-projecting cells. — [Poe et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/8991985)
- [WE/D] LC terminals also release dopamine in thalamus and hippocampus, with separate effects on plasticity, learning and memory (the release itself is well shown in rodents; how much it matters in humans is open). — [Poe et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/8991985)
- [D] "GANE" model (glutamate amplifies noradrenergic effects): where local activity is already high, noradrenaline release is boosted into "hot spots", so strong/salient inputs get stronger and weak ones are suppressed. — described in [Poe et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/8991985)

### Inferences
- For Familiar: one scalar "NA dial" is a fair first approximation (small source, global reach), but the biology supports splitting it into two or three sub-dials if needed (e.g. a "threat/amygdala" channel and a "motor/readiness" channel) because LC sub-groups fire differently.
- The narrow firing range (roughly 0 to 6 Hz) suggests the dial should be a small bounded range with a clear "off" (REM-like) state, a low working level, and a stressed ceiling, not an unbounded number.
- GANE gives a concrete rule for a gain dial: multiply by current activation rather than adding a constant, so NA sharpens the winner instead of lifting everything equally.

### Gaps
- The 22,000-51,000 figure was read from Wikipedia quoting older anatomical counts; I did not open the primary counting study. Commonly quoted textbook figures are "about 50,000 total" or "about 15,000-25,000 per side"; treat the exact number as approximate.
- I did not find a sourced figure this session for how many synapses or how much cortex a single LC axon covers.
- Other noradrenaline cell groups (A1, A2, A5, A7 in the lower brainstem) exist and feed hypothalamus/autonomic centres; not sourced this session.

---

## 2. Noradrenaline theories: adaptive gain, network reset, unexpected uncertainty, inverted-U, pupil

### Takeaway
The four main theories agree more than they disagree: noradrenaline rises when the world stops matching the current plan, and its effect is to turn up responsiveness to incoming events and loosen the grip of the current task. Short bursts sharpen the current task; a sustained high level makes the animal distractible and exploratory. The pupil is a useful but imperfect window on this system.

### Cited Findings

**Adaptive gain theory (Aston-Jones & Cohen 2005)**
- [D, most influential theory] The LC adjusts the "gain" (responsiveness) of cortical processing according to how useful the current task is, which shifts the balance between exploiting a known reward and exploring for new ones. — summarised in [Gilzenrat, Nieuwenhuis, Jepma & Cohen 2010](https://pmc.ncbi.nlm.nih.gov/articles/PMC3403821); original paper record: [Aston-Jones & Cohen 2005, Annu Rev Neurosci](https://collaborate.princeton.edu/en/publications/an-integrative-theory-of-locus-coeruleus-norepinephrine-function-/)
- [D] Two modes. Phasic mode: low baseline firing plus brief bursts locked to task events; good, focused performance; exploitation. Tonic mode: raised baseline, weak bursts, more distractibility; disengagement and exploration. The authors note these may be two ends of one continuum, not two switch positions. — [Gilzenrat et al. 2010](https://pmc.ncbi.nlm.nih.gov/articles/PMC3403821)
- [D] The "is this task still worth it" signal is proposed to come from orbitofrontal cortex (reward) and anterior cingulate cortex (cost/conflict), both of which project to the LC. — [Gilzenrat et al. 2010](https://pmc.ncbi.nlm.nih.gov/articles/PMC3403821)
- [D] Link to Yerkes-Dodson: low tonic LC = drowsy, middle (phasic range) = best performance, high tonic = distractible. The theory re-reads the "bad" right side of the curve as useful: it is the brain letting go of a task that has stopped paying. The authors also note the Yerkes-Dodson law's own status is disputed. — [Gilzenrat et al. 2010](https://pmc.ncbi.nlm.nih.gov/articles/PMC3403821)
- [D, human pupil evidence] Oddball task (n=23): large vs small baseline pupil 5.1 vs 3.7 mm; false alarms 1.3% vs 0.3%; reaction-time spread 103 vs 93 ms; pupil response to targets 0.09 mm (large baseline) vs 0.41 mm (small baseline). I.e. big resting pupil goes with sloppier, more variable performance and weaker event responses, as the theory predicts. — [Gilzenrat et al. 2010](https://pmc.ncbi.nlm.nih.gov/articles/PMC3403821)
- [D] Diminishing-payoff task (n=31): people could "escape" a task that was getting harder and less rewarding; baseline pupil peaked on the trial where they quit; expected value explained r² = .48 of baseline pupil and r² = .73 of pupil dilation. — [Gilzenrat et al. 2010](https://pmc.ncbi.nlm.nih.gov/articles/PMC3403821)
- [Caveat from the authors] Effects were "generally modest", behavioural effects were weak or absent in two of the experiments, and the data do not directly show the pupil tracks LC. — [Gilzenrat et al. 2010](https://pmc.ncbi.nlm.nih.gov/articles/PMC3403821)

**Network reset (Bouret & Sara 2005) and LC under stress**
- [D] Paper record: "Network reset: a simplified overarching theory of locus coeruleus noradrenaline function" (Trends in Neurosciences 2005). — [Bouret & Sara 2005 record](https://www.scilit.net/publications/a5c56b43c04cda2d16d5190f1c0e9bb9)
- [WE] LC neurons burst to novelty. — [Poe et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/8991985)
- [WE in animals] Stress chemistry pushes the LC into the tonic mode: corticotropin-releasing factor (CRF) biases LC neurons toward high steady firing and reduces their responses to discrete events. — [Poe et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/8991985)

**Unexpected uncertainty (Yu & Dayan 2005)**
- [D] Noradrenaline reports "unexpected uncertainty": evidence that the whole current model of the situation is wrong (an unannounced change of rules), as opposed to ordinary known noise. — [Yu & Dayan 2005, Neuron](https://princetonuniversity.github.io/NEU-PSY-502/_static/pdf/Class%208/Yu2005.pdf)
- [D] Model rule: a context change is declared when NE > ACh / (0.5 + ACh). So the more ordinary noise is expected (high ACh), the more surprise it takes to trigger a "the world changed" call. — [Yu & Dayan 2005](https://princetonuniversity.github.io/NEU-PSY-502/_static/pdf/Class%208/Yu2005.pdf)
- [D] Predicted effect of low noradrenaline: over-confidence in the current model, perseveration, slow adaptation to change. Supporting animal data cited in the paper: boosting noradrenaline speeds up shifting attention to a newly relevant cue in rats. — [Yu & Dayan 2005](https://princetonuniversity.github.io/NEU-PSY-502/_static/pdf/Class%208/Yu2005.pdf)
- [Authors' own limits] The model ignores phasic (burst) noradrenaline, and the expected/unexpected line is blurry because surprises become expected with experience. Dayan & Yu covered bursts separately as "neural interrupts". — [Yu & Dayan 2005](https://princetonuniversity.github.io/NEU-PSY-502/_static/pdf/Class%208/Yu2005.pdf); [Dayan & Yu, "Norepinephrine and Neural Interrupts", NeurIPS 2005](https://proceedings.neurips.cc/paper/2005/hash/b2ea5e977c5fc1ccfa74171a9723dd61-Abstract.html)

**Pupil as LC readout**
- [WE in monkeys] Joshi et al. 2016: LC activity "reliably anticipates changes in pupil diameter", for both spontaneous fluctuations and event-driven changes, down to single spikes of single cells. — [Joshi et al. 2016, Neuron (abstract)](https://www.pubmed.gov/26711118/)
- [WE, important caveat] The same paper found similar pupil relationships in inferior colliculus, superior colliculus, and anterior and posterior cingulate cortex. The LC is not uniquely tied to the pupil, and the result shows timing, not proof of cause. — [Joshi et al. 2016](https://www.pubmed.gov/26711118/)
- [D] No direct anatomical pathway from LC to the pupil is known; a shared upstream driver (possibly nucleus paragigantocellularis) is proposed. — [Gilzenrat et al. 2010](https://pmc.ncbi.nlm.nih.gov/articles/PMC3403821)
- [D] A 2022 eLife paper is titled "Pupil diameter is not an accurate real-time readout of locus coeruleus activity" (title only; full text not accessible this session). — [eLife 70510](https://elifesciences.org/articles/70510/peer-reviews)
- [MYTH] "Pupil size = noradrenaline level." Better: pupil size (at constant light) is a general arousal readout to which the LC is one strong contributor among several.

### Inferences
- The three theories map onto three separate mechanisms in an agent, all fed by one variable:
  1. Tonic NA level (slow) = explore/exploit temperature and distractibility (adaptive gain).
  2. Phasic NA burst (fast) = interrupt + reset: drop the current plan/working set and re-evaluate (network reset / neural interrupt).
  3. What drives both = surprise that the current world-model cannot explain (unexpected uncertainty), plus falling payoff of the current task (utility).
- A clean trigger for tonic rise is "running average of task utility is falling" (Gilzenrat's escape experiment): reward per effort drops, NA climbs, the Arbiter becomes more willing to switch goals.
- The Yu & Dayan threshold is directly implementable: `if NA > ACh / (0.5 + ACh): declare context change`. It makes a noisy-but-familiar environment (high ACh) harder to "startle" than a normally reliable one.
- Because the inverted-U is itself disputed, implement it as a consequence (high gain makes the chooser react to everything, so focus drops) rather than hard-coding a bell curve on performance.

### Gaps
- Aston-Jones & Cohen 2005, Bouret & Sara 2005 and Sara 2009 were not read in full text (paywall/redirect). Their content above is via Gilzenrat 2010, Poe 2020 and Yu & Dayan. The specific Bouret & Sara claim (an LC burst at a surprising or behaviourally significant event interrupts ongoing network activity and helps the forebrain reconfigure for a new behaviour) is from my background knowledge and is not verified against the paper this session.
- The classic monkey numbers (tonic 1-3 Hz in the good-performance range, bursts of a few spikes around 100 ms after a target, burst tied more closely to the response than the stimulus) are from background knowledge; not sourced this session.
- Human pupil studies linking pupil to surprise/learning-rate (Nassar et al. 2012), to exploration (Jepma & Nieuwenhuis 2011) and to mental effort (Kahneman & Beatty 1966) are well known but were not retrieved this session; the report writer should treat them as unsourced leads.
- I could not read the eLife 2022 critique's numbers (how much pupil variance LC spiking explains).

---

## 3. Noradrenaline and behaviour: alertness, fight-or-flight, attention, emotional memory, stress on prefrontal cortex, sleep

### Takeaway
Noradrenaline is the brain's "something matters right now" chemical. It wakes the brain, sharpens responses to important input, stamps emotional events into memory, and at very high levels takes the slow, thoughtful prefrontal system offline in favour of fast habit and threat circuits. That last effect is the best-supported reason to make stress shift an agent's control from planner to reflex.

### Cited Findings

**Arousal and sleep**
- [WE] LC activity tracks arousal; it is nearly silent in REM sleep and falls silent in the seconds before non-REM sleep spindles; in non-REM it fires in time with slow-oscillation peaks. — [Poe et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/8991985)
- [D, hypothesis] An LC that stays too active during sleep is proposed to contribute to PTSD, insomnia and opiate withdrawal. — [Poe et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/8991985)

**Fight-or-flight and the body**
- [WE] Stress activates the LC, which raises noradrenaline release, affects prefrontal thinking, motivation (via nucleus accumbens) and the HPA (cortisol) axis, boosts sympathetic output and suppresses parasympathetic tone. — [Wikipedia: Locus coeruleus](https://en.wikipedia.org/wiki/LC-NA_system)
- [WE] In the body, sympathetic nerve endings mainly release noradrenaline onto organs (sweat glands are the exception: acetylcholine). — [Wikipedia: Acetylcholine](https://en.wikipedia.org/wiki/Acetylcholine)
- [WE] Adrenaline from the adrenal gland does not act on memory by entering the brain directly: it acts on beta receptors on the vagus nerve, which signals the brainstem (nucleus of the solitary tract), which in turn drives noradrenaline release in the brain. — [Cahill & McGaugh 1998, Trends Neurosci](https://personal.utdallas.edu/~tres/memory/emotional/mcgaugh.pdf)
- [WE] Stress response comes in waves: fast noradrenaline/adrenaline, then cortisol as the adrenocortical "second wave". — [Cahill & McGaugh 1998](https://personal.utdallas.edu/~tres/memory/emotional/mcgaugh.pdf)

**Emotional memory (McGaugh)**
- [WE] Adrenaline given just after training strengthens memory in a dose-dependent and time-dependent way (works only shortly after the event). — [Cahill & McGaugh 1998](https://personal.utdallas.edu/~tres/memory/emotional/mcgaugh.pdf)
- [WE] The key site is the basolateral amygdala: footshock releases noradrenaline there; beta-blockers infused into the amygdala block the memory boost; inactivating it after training causes amnesia. The amygdala does not store the memory, it modulates how strongly other regions store it. — [Cahill & McGaugh 1998](https://personal.utdallas.edu/~tres/memory/emotional/mcgaugh.pdf); full review record: [McGaugh 2004, Annu Rev Neurosci](https://www.citedrive.com/en/discovery/the-amygdala-modulates-the-consolidation-of-memories-of-emotionally-arousing-experiences/)
- [WE] In humans, beta-blockers block the effect of arousal (emotional or physical) on long-term declarative memory (Cahill et al. 1994). — [Cahill & McGaugh 1998](https://personal.utdallas.edu/~tres/memory/emotional/mcgaugh.pdf)
- [WE] Human imaging: right amygdala activity while watching emotional films correlated r = +0.93 with later recall; no correlation for neutral films (Cahill et al. 1996; small sample). — [Cahill & McGaugh 1998](https://personal.utdallas.edu/~tres/memory/emotional/mcgaugh.pdf)
- [WE] Cortisol follows an inverted-U for memory: low acute doses enhance consolidation, high sustained doses impair it; adrenaline and cortisol interact. — [Cahill & McGaugh 1998](https://personal.utdallas.edu/~tres/memory/emotional/mcgaugh.pdf)
- [D, genetics] A beta-2 receptor variant that prolongs noradrenaline binding is more common in people who develop PTSD. — [Poe et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/8991985)

**Stress and prefrontal cortex (Arnsten)**
- [WE in animals, D in detail] Inverted-U by receptor: moderate noradrenaline acts on high-affinity alpha-2 receptors in dorsolateral prefrontal cortex and gives the best working memory; higher levels engage lower-affinity alpha-1 and beta receptors, which impair prefrontal function while engaging posterior sensory-motor regions. — Arnsten's model as summarised in [Poe et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/8991985); same statement in [Wikipedia: Locus coeruleus](https://en.wikipedia.org/wiki/LC-NA_system)
- [WE in animals] Under stress, high noradrenaline and dopamine in prefrontal cortex "shut off neuron firing", partly by temporarily weakening synapses. Control shifts to older structures: basal ganglia (habits, cravings) and amygdala (threat responses, fear memories). — [Arnsten, Mazure & Sinha, Scientific American](https://www.scientificamerican.com/article/this-is-your-brain-in-meltdown/)
- [WE] The shutdown is reversible: enzymes clear the chemicals and prefrontal function returns; gene variants that weaken those enzymes raise vulnerability. — [Arnsten et al., Scientific American](https://www.scientificamerican.com/article/this-is-your-brain-in-meltdown/)
- [WE in animals] Chronic stress physically reshapes circuits: prefrontal dendrites shrink, amygdala dendrites grow; prefrontal dendrites can regrow when stress ends, possibly not after severe stress. — [Arnsten et al., Scientific American](https://www.scientificamerican.com/article/this-is-your-brain-in-meltdown/)
- [D] Not every lab agrees on "alpha-1 = bad": alpha-1 activation is also reported to promote both flexible and focused attention, and in slice work moderate noradrenaline acting on alpha-1 strengthened near-threshold responses while higher levels acting on alpha-2 degraded signals. — [Poe et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/8991985)
- Original paper record (not readable this session): [Arnsten 2009, Nat Rev Neurosci, "Stress signalling pathways that impair prefrontal cortex structure and function"](https://pmc.ncbi.nlm.nih.gov/articles/2907136/)

**Sex difference**
- [WE in rodents] Female LC neurons are more sensitive to the stress peptide CRF and less sensitive to the calming opioid enkephalin than male LC neurons. — [Poe et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/8991985)

### Inferences
- [MYTH] "Noradrenaline is the brain's adrenaline." They are related molecules, but adrenaline is mostly a hormone from the adrenal gland acting on the body, while brain noradrenaline is a locally released signal from the LC. The two rise together in an emergency and talk to each other through the vagus nerve, but they are separate systems. (Inference from the Cahill & McGaugh vagal-route finding.)
- [MYTH] "Stress chemicals make you dumb." More accurate: they move control from the slow flexible system to fast habitual/defensive ones, which is the right trade in real danger.
- Design consequence 1 (memory): store each episode with a "strength" multiplier set by NA level in the short window after the event, with an inverted-U (very high stress should not keep increasing strength). This gives an agent vivid memory for near-deaths and discoveries and faint memory for routine mining.
- Design consequence 2 (control hand-off): let NA level weight the Arbiter: low-moderate NA favours the LLM planner; high NA favours reflexes and the fast instinct chooser and shortens planning horizon. Recovery should take time (a decay constant), not be instant.
- Design consequence 3 (chronic stress): a slow integrator of NA over hours/days could lower the planner's baseline influence and raise threat sensitivity, mimicking the dendrite changes; recoverable with rest.

### Gaps
- Arnsten 2009 full text was blocked. The detailed mechanism (alpha-2A receptors closing HCN/potassium channels via lowered cAMP to strengthen prefrontal network connections; alpha-1 acting via calcium/protein kinase C) is from my background knowledge and not verified this session.
- No sourced numbers this session for how fast prefrontal function recovers after acute stress in humans.
- I did not retrieve human replication status for the beta-blocker emotional-memory effect; my understanding is that the encoding-time effect replicates reasonably but the clinical use (preventing PTSD with propranolol after trauma, or weakening old memories at "reconsolidation") has mixed results. Unsourced.

---

## 4. Noradrenaline: clinical and drug evidence

### Takeaway
Drug and disease evidence broadly supports the theories (alpha-2A stimulation helps prefrontal control; blocking beta receptors weakens emotional memory; LC is hit very early in Alzheimer's and Parkinson's), but the clinical results are messier than the tidy stories, especially for PTSD.

### Cited Findings
- [WE] Tau pathology appears in the LC before any other brain region in Alzheimer's disease; alpha-synuclein inclusions hit LC neurons early in Parkinson's; LC cell loss is "catastrophic" in late-stage AD and PD; outright LC cell loss is not part of normal ageing. — [Poe et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/8991985)
- [WE] "Up to 80% loss of locus coeruleus neurons in Alzheimer's disease." — [Wikipedia: Locus coeruleus](https://en.wikipedia.org/wiki/LC-NA_system)
- [D] Guanfacine (an alpha-2A stimulating blood-pressure drug) reduced some stress reactions, strengthened prefrontal networks and helped smokers resist smoking under stress (McKee et al. 2011). — [Arnsten et al., Scientific American](https://www.scientificamerican.com/article/this-is-your-brain-in-meltdown/)
- [D] Prazosin (alpha-1 blocker) blocks some of noradrenaline's harmful effects and appeared to reduce alcohol craving and intake. — [Arnsten et al., Scientific American](https://www.scientificamerican.com/article/this-is-your-brain-in-meltdown/)
- [D] Prazosin for PTSD nightmares: there is a systematic review/meta-analysis (2020) and a US military evidence brief; I could not read their results this session. — [Prazosin for PTSD meta-analysis record](https://pubmed.ncbi.nlm.nih.gov/32362287/); [PHCoE evidence brief](https://health.mil/Reference-Center/Publications/2021/04/26/PHCoE-Evidence-Brief-Prazosin-for-Posttraumatic-Stress-Disorder-Trauma-Related-Nightmares-508)
- [D, very small study] Post-mortem study of WWII veterans linked combat PTSD to fewer LC neurons on the right side (the cited study covered three veterans). — [Wikipedia: Locus coeruleus](https://en.wikipedia.org/wiki/LC-NA_system)
- [WE] Beta-blockers block arousal's boost to long-term memory in humans. — [Cahill & McGaugh 1998](https://personal.utdallas.edu/~tres/memory/emotional/mcgaugh.pdf)

### Inferences
- Early LC damage in Alzheimer's and Parkinson's is a natural "lesion experiment": patients show attention, arousal and sleep problems early, consistent with the LC's proposed job. Causality in humans is still inferred, not proven.
- For the agent: the drug evidence justifies two separate NA effects on the planner, one helpful at moderate level (alpha-2A-like: better focus and working memory) and one harmful at high level (alpha-1/beta-like: planner offline). One dial, two response curves.

### Gaps
- ADHD drugs: I could not retrieve a sourced statement this session. From background knowledge (unverified): atomoxetine blocks the noradrenaline transporter and raises both noradrenaline and dopamine in prefrontal cortex; guanfacine extended-release is an approved ADHD treatment acting on alpha-2A receptors; both have smaller average effects than stimulants in meta-analyses (e.g. Cortese et al. 2018, Lancet Psychiatry).
- Prazosin: from background knowledge (unverified), early small trials were positive for nightmares, but the large Raskind et al. 2018 NEJM trial in veterans (about 300 participants) found no benefit over placebo; meta-analyses still show a pooled benefit for nightmares. Mark as debated.
- Beta-blockers for performance anxiety (musicians, public speaking): widely used and believed to work mainly by blocking the body's symptoms (shaking, racing heart) rather than acting in the brain. Not sourced this session.

---

## 5. Acetylcholine: where it is made, where it goes, receptors, body roles

### Takeaway
Acetylcholine has three separate brain systems (basal forebrain to cortex/hippocampus/amygdala; brainstem to thalamus; local interneurons inside the striatum) plus two body jobs (making muscles contract and running "rest and digest"). It has two receptor families with very different speeds, so it can act both as a fast point-to-point signal and as a slow background dial.

### Cited Findings
- [WE] Most brain cholinergic neurons sit in four places: brainstem pedunculopontine and laterodorsal tegmental nuclei (PPN/LDT), some thalamic nuclei, striatal interneurons, and the basal forebrain. — [Ballinger et al. 2016, Neuron](https://pmc.ncbi.nlm.nih.gov/articles/PMC5036520)
- [WE] Basal forebrain groups: Ch1 medial septum, Ch2 vertical diagonal band, Ch3 horizontal diagonal band, Ch4 nucleus basalis of Meynert complex. Medial septum/diagonal band feed hippocampus, parahippocampus, olfactory bulb, midline cortex; nucleus basalis feeds most of the neocortex and the amygdala. Basolateral amygdala gets the densest cholinergic input of any structure except the striatum. — [Ballinger et al. 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5036520)
- [WE] Huge axons: one mouse basal forebrain cholinergic axon averages about 30 cm including all branches; estimates from human tissue suggest single axons over 100 m long. Up to 20% of nucleus basalis neurons project to three separate prefrontal regions. — [Ballinger et al. 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5036520)
- [WE] Striatal cholinergic interneurons are only about 1-2% of striatal neurons but supply most striatal acetylcholine. — [Zhang & Cragg 2017, Front Syst Neurosci](https://pmc.ncbi.nlm.nih.gov/articles/PMC5670143)
- [WE] Brainstem PPN/LDT project to brainstem and other targets (thalamus). — [Wikipedia: Acetylcholine](https://en.wikipedia.org/wiki/Acetylcholine)
- [WE] Nicotinic receptors are ion channels (fast; pass Na+, K+, Ca2+). Brain has twelve subunits (alpha2-10, beta2-4); the common types are alpha4beta2 (high affinity for acetylcholine/nicotine) and alpha7 (low affinity, high calcium entry). — [Ballinger et al. 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5036520); [Wikipedia: Acetylcholine](https://en.wikipedia.org/wiki/Acetylcholine)
- [WE] Muscarinic receptors are slower G-protein receptors, M1-M5. M1, M3, M5 (Gq) usually excite; M2, M4 (Gi/o) usually inhibit. M1 raises excitability of cortical neurons; M2 sits on nerve terminals and reduces release. — [Ballinger et al. 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5036520); [Wikipedia: Acetylcholine](https://en.wikipedia.org/wiki/Acetylcholine)
- [WE] Body role 1: motor neurons release acetylcholine at the neuromuscular junction onto nicotinic receptors; this is what makes skeletal muscle contract. — [Wikipedia: Acetylcholine](https://en.wikipedia.org/wiki/Acetylcholine)
- [WE] Body role 2: it is the transmitter at the first relay of both autonomic branches, and the final transmitter of the parasympathetic ("rest and digest") branch, acting on muscarinic receptors. — [Wikipedia: Acetylcholine](https://en.wikipedia.org/wiki/Acetylcholine)
- [WE] Made by choline acetyltransferase from choline + acetyl-CoA; destroyed rapidly in the synapse by acetylcholinesterase. — [Wikipedia: Acetylcholine](https://en.wikipedia.org/wiki/Acetylcholine)
- [WE] Toxins as proof of function: botulinum toxin blocks release (paralysis); nerve agents such as sarin block acetylcholinesterase (too much acetylcholine, convulsions, breathing failure); atropine and scopolamine block muscarinic receptors. — [Wikipedia: Acetylcholine](https://en.wikipedia.org/wiki/Acetylcholine)

### Inferences
- [MYTH] "Acetylcholine is the memory chemical." It is first of all the muscle and "rest and digest" chemical; in the brain it is better described as an attention-and-learning-mode signal than as memory itself.
- Unlike noradrenaline (one source), acetylcholine is three semi-independent systems. An agent should probably carry at least two cholinergic variables: a cortical one (attention / learning mode) and a striatal one (a gate inside the Arbiter).
- Opposite body roles are a handy mnemonic for the agent's "body": noradrenaline = sympathetic "go", acetylcholine = parasympathetic "rest and digest".

### Gaps
- No sourced human neuron count for the nucleus basalis this session (commonly quoted: roughly 200,000 cholinergic neurons per hemisphere; unverified).
- No sourced tonic firing rate for striatal cholinergic interneurons (commonly quoted 3-10 Hz, hence "tonically active neurons"; unverified).
- Picciotto, Higley & Mineur 2012 (Neuron) was not retrieved.

---

## 6. Acetylcholine theories: attention/signal-to-noise, expected uncertainty, encode-vs-recall switch, plasticity gate, cue detection, striatal pause

### Takeaway
The common thread: acetylcholine tells cortex to trust and learn from what the senses are delivering now, rather than what memory and expectation predict. High acetylcholine = outward-facing, input-driven, learning on. Low acetylcholine = inward-facing, memory-driven, replay and consolidation. In the striatum, a brief dip in acetylcholine marks the moment for dopamine to teach.

### Cited Findings

**Encoding vs consolidation switch (Hasselmo)**
- [D, well-supported theory] High acetylcholine (awake, active) favours encoding: it suppresses feedback connections so incoming (feedforward) input dominates. Low acetylcholine (slow-wave sleep, quiet rest) favours consolidation: feedback is released and the hippocampus can replay to cortex. — [Hasselmo 2006, Curr Opin Neurobiol](https://confluence.cornell.edu/download/attachments/89461995/Hasselmo%202006.pdf)
- [WE at cell level] Mechanism: nicotinic receptors boost incoming-input synapses (e.g. thalamus to cortex, entorhinal cortex to hippocampus CA3) but not feedback synapses; muscarinic receptors suppress release at recurrent/feedback synapses (strong in CA3 and CA1 recurrent layers, weak at input layers) while making the receiving cells more excitable. — [Hasselmo 2006](https://confluence.cornell.edu/download/attachments/89461995/Hasselmo%202006.pdf); abstract: "Acetylcholine has been shown to increase the strength of afferent input relative to feedback" — [PubMed 17011181](https://pubmed.ncbi.nlm.nih.gov/17011181/)
- [WE] Human drug evidence: scopolamine (muscarinic blocker) impairs encoding of new memories but not retrieval of old ones; nicotinic stimulation enhances encoding. — [Hasselmo 2006](https://confluence.cornell.edu/download/attachments/89461995/Hasselmo%202006.pdf)
- [D, key test of the theory] Raising acetylcholine during consolidation should hurt: physostigmine given after learning but before sleep impaired memory after sleep in humans; cholinergic drug into the septum after training impaired rats. — [Hasselmo 2006](https://confluence.cornell.edu/download/attachments/89461995/Hasselmo%202006.pdf)
- [WE] Acetylcholine enhances long-term potentiation (the synaptic basis of learning) in hippocampus, entorhinal and piriform cortex; scopolamine blocks the enhancement. — [Hasselmo 2006](https://confluence.cornell.edu/download/attachments/89461995/Hasselmo%202006.pdf)
- [WE] It promotes the theta rhythm; learning is better when stimuli arrive during theta. [D] Within each theta cycle, one phase is proposed for encoding (strong outside input) and the other for retrieval (strong CA3 recall). — [Hasselmo 2006](https://confluence.cornell.edu/download/attachments/89461995/Hasselmo%202006.pdf)
- [WE in slices] With cholinergic drive, entorhinal neurons keep firing "for many seconds or even minutes" after an input ends: a holding mechanism for new information (working memory for novel items). — [Hasselmo 2006](https://confluence.cornell.edu/download/attachments/89461995/Hasselmo%202006.pdf)
- [WE] Timing-sensitive plasticity: acetylcholine arriving 100 ms before a hippocampal input gave one form of strengthening (alpha7 nicotinic dependent); arriving 10 ms after gave another (muscarinic dependent). — [Ballinger et al. 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5036520)

**Expected uncertainty (Yu & Dayan 2005)**
- [D] Acetylcholine reports "expected uncertainty": how unreliable the current cues are known to be within a familiar situation. High acetylcholine = "my predictions here are shaky, lean on the raw senses". — [Yu & Dayan 2005](https://princetonuniversity.github.io/NEU-PSY-502/_static/pdf/Class%208/Yu2005.pdf)
- [D] Model: reliance on the cue/expectation is proportional to (1 - ACh)(1 - NE). In the Posner cueing task (fixed cue reliability), the cue benefit shrinks as acetylcholine rises; noradrenaline manipulations should not matter, matching experiments. — [Yu & Dayan 2005](https://princetonuniversity.github.io/NEU-PSY-502/_static/pdf/Class%208/Yu2005.pdf)
- [D] Predicted effect of low acetylcholine: the brain over-trusts its cues, so every exception looks like a major change; result is "hyperdistractibility" with noradrenaline firing false "world changed" alarms. — [Yu & Dayan 2005](https://princetonuniversity.github.io/NEU-PSY-502/_static/pdf/Class%208/Yu2005.pdf)

**Cue detection and attention (Sarter & Lustig)**
- [WE in rodents] Brief (sub-second to seconds) acetylcholine pulses in right prefrontal cortex happen when a cue is detected, not when it is missed, and not at reward. They occur mainly when detection requires switching from "monitoring" to "act on the cue" (after a long gap or a no-signal trial). — [Sarter & Lustig 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6609491)
- [WE, causal] Optogenetics in mice (Gritton et al. 2016): creating a pulse on a no-cue trial caused false alarms ("I saw it"); suppressing natural pulses reduced hits. — [Sarter & Lustig 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6609491); same result reported in [Ballinger et al. 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5036520)
- [WE] Removing cholinergic input to right frontal and parietal cortex lowered hit rates but left correct rejections mostly intact. — [Sarter & Lustig 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6609491)
- [D] A separate slow component (tens to hundreds of seconds) rises from rest to task and rises further when attention is challenged; proposed job: "stabilizing task-set and context representations", i.e. top-down effort that resists distraction. — [Sarter & Lustig 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6609491)
- [D, human genetics] People with a low-capacity choline transporter variant (I89V) failed to recruit right prefrontal cortex under attentional challenge, reported more everyday distractibility and were highly vulnerable to a salient video distractor. In Parkinson's, cortical cholinergic loss predicted distractor vulnerability rather than basic cue performance. — [Sarter & Lustig 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6609491)
- [WE] Receptor split: top-down attention relies especially on M1 and alpha7 receptors; alpha4-containing receptors serve both top-down and bottom-up attention. — [Ballinger et al. 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5036520)

**Striatal cholinergic pause and dopamine**
- [WE] Triggers: reward-predicting cues, rewards, reward prediction errors and aversive events. Classic monkey timing: brief excitation at about 60 ms, pause starting about 90 ms and lasting about 200 ms, then rebound. Pause is shorter after aversive than appetitive outcomes (78 vs 161 ms in one study). Often a slowing, not full silence. — [Zhang & Cragg 2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC5670143)
- [WE] The pause coincides in time with dopamine neuron bursts, and it is acquired with learning (it grows as a cue comes to predict reward). — [Zhang & Cragg 2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC5670143); temporal alignment across humans, monkeys and rodents noted in [Wikipedia: Acetylcholine](https://en.wikipedia.org/wiki/Acetylcholine)
- [WE] But it does not carry the same information as dopamine: dopamine firing scales up and down with prediction error; the pause does not scale, and can occur when reward probability is zero and dopamine cells are not activated. — [Zhang & Cragg 2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC5670143)
- [D] Function: the pause may open a time window of low acetylcholine in which dopamine can change synapses (a "learn now" gate). — [Zhang & Cragg 2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC5670143)
- [D] Mechanism unsettled: candidates are dopamine D2 inhibition, GABA input from the ventral tegmental area, a long after-hyperpolarisation following cortical/thalamic excitation, thalamic input, local GABA. No single one explains all features. — [Zhang & Cragg 2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC5670143)
- [D, recent] A 2023 Nature Communications paper, "Acetylcholine waves and dopamine release in the striatum", proposes that travelling waves of acetylcholine shape local dopamine release (title and press summary only; not read in full). — [Nature Communications 2023](https://www.nature.com/articles/s41467-023-42311-5.pdf); [Hebrew University summary](https://en.huji.ac.il/news/wave-theory-neurochemical-balance-brain)

### Inferences
- Hasselmo's switch is the single most directly implementable idea here: one variable sets the mixing weight between "what my sensors say" and "what my memory/world-model predicts", and the same variable gates whether writing new memories or replaying old ones is allowed. Awake-active = high (write, do not replay); idle/sleep = low (replay, consolidate, do not write).
- Yu & Dayan give the complementary rule for how to set that variable while awake: raise it when predictions have recently been unreliable in a known, steady way (e.g. at night, in caves, in fog, in an unfamiliar biome).
- Sarter's two components suggest two cholinergic signals in the agent: a slow "attentional effort" level (how hard to hold the task set against distractors) and a fast "cue detected, switch from scanning to acting" pulse. The optogenetic false-alarm result means the pulse is literally the "I detected it" signal, so mis-set gain yields hallucinated detections: a nice, realistic failure mode.
- Striatal pause as an Arbiter mechanism: when a salient event arrives, briefly freeze the Arbiter's ongoing selection (the pause) and allow the value/reward update (dopamine-like) to be applied in that window. It is a "salient event, learning window open" flag, distinct from the size and sign of the reward error.
- Interaction with the NA section: ACh and NA both reduce reliance on prior expectation, but ACh says "noise as usual, weigh senses more", NA says "the rules changed, throw the model out".

### Gaps
- Hasselmo 2006 does not discuss REM sleep. The standard account (acetylcholine high in REM, low in slow-wave sleep, noradrenaline and serotonin near zero in REM) is only partly sourced here (LC silence in REM from Poe 2020; "ACh promotes REM" from Wikipedia).
- "Acetylcholine improves cortical signal-to-noise" as a direct sensory-cortex finding (e.g. sharper tuning, decorrelated firing with basal forebrain stimulation; Goard & Dan 2009, Pinto et al. 2013) was not sourced this session.
- "Acetylcholine as learning rate" in the formal reinforcement-learning sense (Doya 2002 proposed this mapping) was not sourced; what is sourced is that it enhances synaptic plasticity and encoding.
- Recent 2022-2026 work on dopamine-acetylcholine interplay in striatum (e.g. findings that cholinergic interneurons can trigger dopamine release directly at axons, and studies arguing the two fluctuate in anti-phase partly independently) was not read; only the 2023 wave paper title was confirmed.

---

## 7. Acetylcholine and behaviour: sustained attention, memory, REM, nicotine, Alzheimer's, anticholinergic drugs

### Takeaway
Block acetylcholine and people cannot lay down new memories and become confused; lose the cells (Alzheimer's, Parkinson's dementia) and attention and memory fade; boost it and attention improves modestly. The drug evidence is strongest for attention and new learning, weaker for "boost acetylcholine = better memory overall".

### Cited Findings
- [WE] Acetylcholine supports arousal on waking, sustained attention, and learning and memory, and promotes REM sleep. — [Wikipedia: Acetylcholine](https://en.wikipedia.org/wiki/Acetylcholine)
- [WE] Scopolamine and diphenhydramine block muscarinic receptors (mainly M1 in brain) and can cause delirium, hallucinations and amnesia; scopolamine impairs learning new information. — [Wikipedia: Acetylcholine](https://en.wikipedia.org/wiki/Acetylcholine); [Hasselmo 2006](https://confluence.cornell.edu/download/attachments/89461995/Hasselmo%202006.pdf)
- [WE] Nicotine binds and activates nicotinic receptors, mimicking acetylcholine; its addictiveness comes from brain nicotinic receptors. Nicotinic stimulation enhances encoding. — [Wikipedia: Acetylcholine](https://en.wikipedia.org/wiki/Acetylcholine); [Hasselmo 2006](https://confluence.cornell.edu/download/attachments/89461995/Hasselmo%202006.pdf)
- [WE] Mice lacking the beta2 nicotinic subunit perform poorly on a standard sustained-attention task (5-choice serial reaction time). — [Ballinger et al. 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5036520)
- [WE] Basal forebrain shrinkage is already visible in mild cognitive impairment. In Parkinson's dementia, cholinergic neurons in the nucleus basalis are reduced by 60-65%; this degeneration appears in late but not early Parkinson's. — [Ballinger et al. 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5036520)
- [WE/D] Cholinesterase inhibitors (which slow acetylcholine breakdown) stabilised attention in Alzheimer's while memory kept declining; in a meta-analysis Parkinson's patients responded more than Alzheimer's patients. — [Ballinger et al. 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5036520)
- [D] Too much acetylcholine at the wrong time can hurt: excess may interfere with memory consolidation during sleep, and cholinesterase inhibitors may not help all cognitive symptoms. — [Wikipedia: Acetylcholine](https://en.wikipedia.org/wiki/Acetylcholine); consistent with the physostigmine-before-sleep result in [Hasselmo 2006](https://confluence.cornell.edu/download/attachments/89461995/Hasselmo%202006.pdf)
- [D, low-certainty evidence] Cochrane review (2021): 25 studies, 968,428 people aged 50+ without cognitive problems at baseline; long-term anticholinergic drug use may be linked to higher later dementia risk, with "potential to double" individual risk and more risk with more such drugs. Certainty rated low; association, not proven cause. — [Evidently Cochrane summary](https://evidentlycochrane.net/?p=18244)
- [D] Amyloid-beta interacts with alpha7 nicotinic receptors (activating at very low picomolar levels, blocking at nanomolar levels), one proposed link between Alzheimer's pathology and cholinergic failure. — [Ballinger et al. 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5036520)

### Inferences
- [MYTH] "Alzheimer's is an acetylcholine deficiency." The "cholinergic hypothesis" is partly right (the cells do die and it does matter for attention and memory), but replacing acetylcholine only modestly helps symptoms and does not slow the disease; cholinergic loss is one consequence among several.
- [MYTH] "More acetylcholine = smarter" (the nootropic/choline-supplement claim). The evidence says timing and level matter: high during learning helps, high during consolidation hurts, and the pulses must be tied to real cues.
- Anticholinergic delirium is a good picture of what "ACh dial at zero" looks like: awake but unable to take in new information, attention drifting, internally generated content mistaken for perception. In the agent: perception weight near zero, the world-model/LLM free-running on priors (confabulation).
- A sleep cycle for the agent falls out naturally: slow-wave phase = ACh low, NA low but pulsing: replay recent episodes into long-term memory/skills. REM-like phase = ACh high, NA zero: free recombination of memories without the "this matters, stamp it in" signal and without reset interrupts.

### Gaps
- No sourced effect size for cholinesterase inhibitors this session (commonly quoted: about 2-3 points on the 70-point ADAS-Cog scale over 6 months; unverified).
- No sourced percentage for nucleus basalis cell loss in Alzheimer's (older studies report very large losses in advanced cases; unverified).
- Nicotine's cognitive effect size in humans (meta-analyses report small improvements in attention and reaction time, e.g. Heishman et al. 2010) not retrieved.
- The detailed REM-generation circuit (PPN/LDT "REM-on" cells) has been revised in recent years toward glutamate/GABA cells in the pons doing most of the work with acetylcholine modulating; not sourced this session, flag as debated.

---

## 8. Timescales, and how the two interact with each other and with dopamine

### Takeaway
Both chemicals work on two clocks: sub-second pulses tied to events, and background levels that drift over seconds to minutes (and shift wholesale across sleep/wake states). They cooperate in pushing the brain to weigh fresh input over old expectations, but compete in deciding whether a surprise is "ordinary noise" or "the world changed". Each also gates when dopamine's teaching signal is allowed to stick.

### Cited Findings
- [WE] Noradrenaline, slow: LC firing ranges from near-silent (REM) to 5-6 Hz (stress) and tracks arousal state. Fast: bursts to novelty. Stress hormone CRF shifts it from burst mode to high steady mode. — [Poe et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/8991985)
- [WE] Acetylcholine, fast: release detectable within 100 ms of stimulation; about 10 ms from terminal activation to a nicotinic response; cue-related pulses begin 200-500 ms after a relevant stimulus and last several seconds. — [Ballinger et al. 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5036520)
- [WE/D] Acetylcholine, slow: a component lasting tens to hundreds of seconds that scales with task demand. — [Sarter & Lustig 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6609491)
- [WE] Striatal acetylcholine pause: about 200 ms, starting about 90 ms after the event. — [Zhang & Cragg 2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC5670143)
- [WE] Memory-strengthening window for adrenaline/noradrenaline: works only when delivered shortly after the event (minutes-scale in the animal work; exact window not quantified in the source). — [Cahill & McGaugh 1998](https://personal.utdallas.edu/~tres/memory/emotional/mcgaugh.pdf)
- [D] ACh x NA: synergistic within a moment (both reduce reliance on expectation: weight proportional to (1 - ACh)(1 - NE)); antagonistic across trials (higher ACh raises the bar noradrenaline must clear to call a context change: NE > ACh/(0.5 + ACh)). Depleting both is predicted to be less harmful than depleting one. — [Yu & Dayan 2005](https://princetonuniversity.github.io/NEU-PSY-502/_static/pdf/Class%208/Yu2005.pdf)
- [WE] NA x dopamine: the LC projects to the ventral tegmental area (dopamine source) and LC terminals themselves release dopamine in hippocampus and thalamus; under stress both noradrenaline and dopamine flood prefrontal cortex together and shut it down. — [Wikipedia: Locus coeruleus](https://en.wikipedia.org/wiki/LC-NA_system); [Poe et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/8991985); [Arnsten et al., Scientific American](https://www.scientificamerican.com/article/this-is-your-brain-in-meltdown/)
- [WE/D] ACh x dopamine: striatal cholinergic pauses line up in time with dopamine bursts but encode something different; dopamine (D2 receptors) is one candidate cause of the pause, especially for building it up during learning. — [Zhang & Cragg 2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC5670143)
- [WE] Sleep-state pattern: LC nearly silent in REM; acetylcholine promotes REM; low acetylcholine in slow-wave sleep supports consolidation. — [Poe et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/8991985); [Wikipedia: Acetylcholine](https://en.wikipedia.org/wiki/Acetylcholine); [Hasselmo 2006](https://confluence.cornell.edu/download/attachments/89461995/Hasselmo%202006.pdf)

### Inferences
Plain-language summary table (my synthesis of the cited findings):

| | Noradrenaline | Acetylcholine |
|---|---|---|
| One-line job | "Something matters / something changed: wake up and re-evaluate" | "Pay attention to what is in front of you and learn it" |
| Source | One tiny nucleus (LC), tens of thousands of cells, projects everywhere | Three systems: basal forebrain, brainstem, striatal interneurons |
| Fast signal | Burst at surprise/significant event: interrupt and reset | Pulse at cue detection: switch from scanning to acting; striatal pause: learning window |
| Slow signal | Arousal level; explore vs exploit; stress | Attentional effort; encode (high) vs recall/consolidate (low) |
| Too low | Drowsy, inattentive, stuck on old strategy | Cannot form new memories, confused, misses cues, over-trusts expectations |
| Too high | Jumpy, distractible, planner offline, habit/threat circuits in charge | Over-weights sensory noise; false detections; blocks consolidation if high at rest |
| Uncertainty type (Yu & Dayan) | Unexpected: "rules changed" | Expected: "known to be noisy here" |
| Body counterpart | Sympathetic "fight or flight" | Parasympathetic "rest and digest"; muscle contraction |
| With dopamine | Travels with it under stress; modulates what gets stored | Pause gates when dopamine can teach |

- The two dials are not opposites; they are two different answers to "why did my prediction fail?"

### Gaps
- No sourced decay time for a noradrenaline pulse in cortex (commonly described as seconds because it spreads by diffusion and is cleared by reuptake; unverified).
- How noradrenaline and acetylcholine interact directly in humans (drug-combination studies) was not retrieved; the interaction evidence here is a computational model plus animal data.

---

## 9. How to model each in an agent (design ideas for "Familiar")

### Takeaway
Model noradrenaline as one fast-and-slow variable that sets gain/arousal, the explore-exploit balance, an interrupt on big surprise, memory tagging strength, and how much the planner is trusted versus reflexes. Model acetylcholine as the weight on current senses versus stored expectations, the learning rate/"write-enable" for memory, an attention-effort level, and a brief learning-window gate inside the Arbiter. Everything in this section is my design inference from the cited science; none of it is an established result.

### Cited Findings
(The biological facts these designs rest on, restated with sources.)
- Tonic vs phasic LC modes map to exploration vs exploitation; mode set by task utility. — [Gilzenrat et al. 2010](https://pmc.ncbi.nlm.nih.gov/articles/PMC3403821)
- Context-change threshold NE > ACh/(0.5 + ACh); reliance on expectations proportional to (1 - ACh)(1 - NE). — [Yu & Dayan 2005](https://princetonuniversity.github.io/NEU-PSY-502/_static/pdf/Class%208/Yu2005.pdf)
- Moderate noradrenaline helps prefrontal function, high levels switch control to habit and threat systems; reversible. — [Poe et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/8991985); [Arnsten et al., Scientific American](https://www.scientificamerican.com/article/this-is-your-brain-in-meltdown/)
- Arousal chemicals shortly after an event strengthen its memory via the amygdala. — [Cahill & McGaugh 1998](https://personal.utdallas.edu/~tres/memory/emotional/mcgaugh.pdf)
- High acetylcholine = input dominates and encoding on; low = feedback dominates and consolidation on. — [Hasselmo 2006](https://confluence.cornell.edu/download/attachments/89461995/Hasselmo%202006.pdf)
- Fast acetylcholine pulse = cue detected and behaviour switches; slow level = effort against distraction; artificial pulses cause false alarms. — [Sarter & Lustig 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6609491)
- Striatal acetylcholine pause of about 200 ms coincides with dopamine signals and may open a plasticity window. — [Zhang & Cragg 2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC5670143)

### Inferences

**Noradrenaline dial (suggested: `NA_tonic` in 0..1, plus `NA_phasic` events)**
1. Inputs that raise it: (a) surprise the world-model cannot explain (prediction error well above the recent normal); (b) threat (damage taken, hostile mob near, low health, darkness with unknowns); (c) falling payoff of the current task (reward per minute dropping); (d) novelty (new biome/structure). Inputs that lower it: safety, predictability, time (decay over tens of seconds to minutes), sleep.
2. Gain: use `NA_tonic` as the inverse temperature/sharpness of the instinct chooser's and Arbiter's selection, multiplied by current activation (GANE-style: strong options get stronger, weak suppressed). Low NA = flat, sluggish choice; moderate = crisp; very high = hair-trigger to any salient input.
3. Explore/exploit: moderate tonic + clear phasic responses = stay on task. Rising tonic (because utility is falling or uncertainty is high) = raise switch probability, widen the set of goals considered, shorten commitment. This gives natural "give up on this dry mine and go look elsewhere" behaviour.
4. Reset/interrupt: if `NA > ACh / (0.5 + ACh)` (or simply surprise over a threshold), fire `NA_phasic`: abort the current plan step, clear short-term working set, force a re-plan with fresh perception, and temporarily increase learning rate for the world-model. Rate-limit it (a refractory period) so the agent cannot be reset continuously.
5. Planner vs reflex weighting (Arnsten): planner influence follows an inverted-U of NA: weak when drowsy, best at moderate, sharply reduced when very high (panic: reflexes and instinct chooser take over, LLM gets a shorter budget or is skipped). Add slow recovery.
6. Memory tagging (McGaugh): episode storage strength = base x f(NA in the minute after the event), with f saturating/inverting at extreme values. High-NA memories should be retrieved preferentially and decay slower.
7. Sleep: NA near zero in the REM-like phase; no resets and no strong tagging during it.
8. Failure modes worth keeping (they make the agent human-like): chronic high NA = jumpy, distractible, plan-hopping, over-remembering threats (PTSD-like); chronic low NA = inattentive, perseverating on a failing plan.

**Acetylcholine dials (suggested: cortical `ACh` level 0..1 + fast `ACh_cue` pulse; striatal `ACh_pause` flag)**
1. Senses-vs-memory weight (Hasselmo; Yu & Dayan): when fusing what is perceived with what the world-model/memory predicts, weight on prediction is proportional to (1 - ACh)(1 - NA). High ACh = believe the sensors, re-check the chest instead of assuming its contents. Low ACh = run on stored map and habits.
2. What raises it: known-unreliable conditions (night, caves, unfamiliar biome, recently wrong predictions that are noisy but not rule-breaking), novelty, task demand/attentional challenge, being awake and engaged. What lowers it: familiar routine, idle time, slow-wave-like sleep.
3. Learning rate / write-enable: new episodic memories and world-model updates are written at a rate scaled by ACh. At low ACh, switch to replay/consolidation: compress recent episodes into skills and summaries, and do not write new raw episodes. Do not consolidate while ACh is high (the physostigmine result).
4. Attention weighting: use the slow ACh level as "attentional effort": it boosts the weight of task-relevant percepts and suppresses distractors (opposite in flavour to NA, which makes everything salient louder). Make it costly (a fatigue budget) so sustained vigilance declines over time.
5. Cue pulse (Sarter): when a task-relevant cue is detected after a period of monitoring, emit `ACh_cue`: this is the trigger that hands control from "scan" to the cue-linked action. Detection threshold should fall as ACh rises, which means too much gives false alarms.
6. Striatal pause in the Arbiter: on any salient outcome/cue, set `ACh_pause` for a short window: hold the current selection, and only inside this window apply the dopamine-like value update to the options that were just active. Outside the window, reward signals do not change Arbiter weights. This separates "when to learn" (ACh pause) from "what and how much to learn" (dopamine).
7. Sleep cycle: slow-wave-like phase (ACh low, NA low): replay and consolidate. REM-like phase (ACh high, NA zero): generative recombination of memories for planning ideas, with no emotional tagging and no interrupts.
8. Failure modes: ACh too low = cannot learn new facts, misses cues, confabulates from priors (anticholinergic delirium); too high = swamped by sensory detail, false detections, poor consolidation.

**Interaction rules to implement together**
- Prediction failure, familiar noisy setting: raise ACh (lean on senses, learn incrementally).
- Prediction failure, large and unexplained: NA burst (reset, re-plan), then raised ACh for fast re-learning.
- High ACh makes NA resets harder to trigger (threshold rule), so an agent in a known-chaotic place (a mob-filled cave) does not reset at every surprise.
- NA burst should also trigger an ACh pause in the Arbiter, so the surprising outcome is the one that gets learned from.

**Honest limits on these designs**
- The theories are partly competing descriptions of the same data, and all rest mainly on rodent and monkey recordings plus human drug and pupil studies. Treat the mappings as useful engineering metaphors, not as the brain's verified algorithm.
- The LC is now known to be modular and acetylcholine is at least three systems, so "one global dial each" is a deliberate simplification.

### Gaps
- I found no published agent architecture this session that implements exactly this combination (searching for prior art in AI agents was outside the tool budget). Doya's 2002 "Metalearning and neuromodulation" (noradrenaline = exploration temperature, acetylcholine = learning rate, serotonin = discount factor, dopamine = reward error) is the classic prior mapping and would be worth citing, but was not retrieved.
- No quantitative parameter values (decay constants, thresholds) can be taken from the biology directly beyond the timescales in section 8; they will need tuning in the game.
