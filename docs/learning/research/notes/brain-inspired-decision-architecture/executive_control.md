# Executive Function and Hierarchical Control in the Brain: Lessons for a Slow Planner Guiding a Fast Chooser

Scope note: Research done 9 Nov 2026. Sources marked (fetched) were read this session. Sources marked (canonical, not re-read) are standard citations for well-established findings. Their text could not be retrieved this session (PMC captcha or tool budget), so the writer should treat the detail as standard textbook content rather than freshly verified. Design lessons are written for the "Familiar" stack: LLM "neocortex" (every 30-60 s), Jev "instinct" chooser (100-400 ms), and rule-based reflexes.

## 1. Miller & Cohen 2001: PFC as a source of bias signals

### Takeaway
The best-established model of PFC says it does not do the task itself. It holds a pattern of "what matters right now" (goals and rules) and sends bias signals that tip competition in the faster sensory and motor pathways. In this model the input-to-output path "does not run through" the PFC. That maps directly onto an LLM that publishes goals and weights for Jev rather than picking actions.

### Cited Findings
- Abstract: "cognitive control stems from the active maintenance of patterns of activity in the prefrontal cortex" that represent goals and the means to achieve them, and these "provide bias signals to other brain structures" — [Miller & Cohen 2001 (fetched)](https://ekmillerlab.mit.edu/wp-content/uploads/2013/03/Miller-Cohen-2001.pdf)
- "the role of the PFC is modulatory rather than transmissive"; "the pathway from input to output does not 'run through' the PFC" — [Miller & Cohen 2001 (fetched)](https://ekmillerlab.mit.edu/wp-content/uploads/2013/03/Miller-Cohen-2001.pdf)
- Metaphor: PFC is "like ... a switch operator in a system of railroad tracks". The trains (the processing) run on their own, and PFC sets which tracks are open — [Miller & Cohen 2001 (fetched)](https://ekmillerlab.mit.edu/wp-content/uploads/2013/03/Miller-Cohen-2001.pdf)
- PFC patterns "can be thought of as a map" of which input-output routes are needed. PFC must keep this up "in the face of interference" and "selectively maintains task-relevant information" — [Miller & Cohen 2001 (fetched)](https://ekmillerlab.mit.edu/wp-content/uploads/2013/03/Miller-Cohen-2001.pdf)
- Updating is gated: dopamine release may "'gate' access to the PFC by modulating the influence of its afferent connections". The PFC goal state is stable by default and is overwritten only when a gating signal (for example an unexpected reward or event) says to update — [Miller & Cohen 2001 (fetched)](https://ekmillerlab.mit.edu/wp-content/uploads/2013/03/Miller-Cohen-2001.pdf)
- Paper: Annual Review of Neuroscience 24:167-202 — [PubMed 11283309](https://pubmed.ncbi.nlm.nih.gov/11283309/)

### Inferences
- Design lesson: the LLM should output a compact, persistent control state (current goal, sub-goal, skill priors or weights, constraints such as "avoid caves" or "stay near Anna") that Jev reads on every tick. It should not output action sequences. Jev keeps the real input-to-action path, so the agent still acts sensibly if the LLM is slow or down.
- Design lesson: "maintain by default, update on gate". The control state should persist across LLM calls. A new LLM output replaces it only when there is a reason, such as a sub-goal finished or failed, a surprise event, or a player utterance. This matches dopamine gating and stops the goal from thrashing between calls.
- Bias, not override: weights should shift Jev's skill probabilities rather than hard-mask them, so reflexes and Jev can still respond to immediate threats. That mirrors bias signals tipping a competition rather than dictating its result.

### Gaps
- Miller & Cohen give no quantitative "bias strength". How strongly to weight LLM priors against Jev's own scores is an empirical tuning question.

## 2. Hierarchical organisation of frontal cortex (Koechlin, Badre, Botvinick HRL)

### Takeaway
Frontal cortex is broadly organised front-to-back. Rostral (front) regions handle more abstract or temporally distant context, and caudal (back) regions handle concrete stimulus-response mapping. Models usually propose about 3-4 levels. The strict-hierarchy version is contested: some data show even simple tasks recruit anterior regions, which suggests a graded and integrated frontoparietal system. Hierarchical RL ("options") is the computational analogue.

### Cited Findings
- Koechlin's Information Cascade model: the gradient is set by the type of information. Caudal regions handle the current stimulus, more rostral regions handle context, then instructions given further back in time (episodic control), and frontopolar cortex holds information not currently needed (branching) — [summary in PMC3888372 (fetched)](https://pmc.ncbi.nlm.nih.gov/articles/PMC3888372); original [Koechlin, Ody & Kouneiher 2003, Science](https://doi.org/10.1126/science.1088545) (canonical, not re-read)
- Badre & D'Esposito Rule Abstraction model: a caudal-to-rostral gradient representing "increasingly more abstract action goals/motor acts", with four levels: dorsal premotor (PMd), then pre-PMd, then inferior frontal sulcus, then anterior PFC. Each added rule layer is predicted to recruit a more anterior region — [PMC3888372 (fetched)](https://pmc.ncbi.nlm.nih.gov/articles/PMC3888372); original review [Badre & D'Esposito 2009, Nat Rev Neurosci](https://doi.org/10.1038/nrn2667) (canonical, not re-read)
- Contested: a test of both models found "neither predicts the observed activity". Simple difficulty manipulations reached very anterior DLPFC, so hierarchical rules or temporally distant cues "are not necessary to recruit even very anterior regions". The authors argue for "an integrated frontoparietal system" over a strict hierarchy. Small sample (n = 13) — [PMC3888372 (fetched)](https://pmc.ncbi.nlm.nih.gov/articles/PMC3888372)
- Timescale link: the cascade model ties anterior activity to behaviour that depends on events further back in time — [PMC3888372 (fetched)](https://pmc.ncbi.nlm.nih.gov/articles/PMC3888372)
- Hierarchical RL / options: Botvinick, Niv & Barto proposed that the brain uses temporally extended "options" (sub-routines with their own start conditions, policies and termination conditions), with DLPFC holding the active option and pseudo-reward signals for finishing sub-goals — [Botvinick, Niv & Barto 2009, Cognition](https://doi.org/10.1016/j.cognition.2008.08.011) (canonical, not re-read)

### Inferences
- Familiar's 3 layers (LLM 30-60 s, Jev 0.1-0.4 s, reflex at tick rate) match the 3-4 level brain models well. The brain's levels differ by abstraction and by how far back in time the relevant context lies, and each level is about one order of magnitude slower. The LLM-to-Jev jump (about 100x) is large. An intermediate "sub-goal/option" level, kept as LLM-written state that Jev or simple code tracks, may fill the gap that rostral PFC to premotor fills in the brain.
- The options framework gives a clean interface: the LLM picks an option (for example "gather 10 oak logs") with an explicit termination condition and a pseudo-reward. Jev runs it. Option termination (success, failure or timeout) is the natural trigger to call the LLM again.
- Because the strict hierarchy is contested, don't overfit to a fixed level count. The robust lesson is "abstract and long-horizon on top, concrete and immediate below".

### Gaps
- Precise timescales per frontal level are not given in these sources. No source here gives seconds-per-level numbers.

## 3. Working memory limits and the global workspace

### Takeaway
Conscious working memory holds about 4 chunks (Cowan). Global workspace theories propose a bottleneck that broadcasts one content to all specialist modules, which keeps behaviour coherent. The 2025 adversarial collaboration with IIT challenged key predictions of both theories, so treat the workspace as a useful design metaphor, not settled neuroscience.

### Cited Findings
- Cowan argues working-memory capacity is about 4 chunks (roughly 3-5) when rehearsal and chunking are controlled — [Cowan 2001, BBS](https://doi.org/10.1017/S0140525X01003922) (canonical, not re-read)
- Adversarial test of Global Neuronal Workspace theory (GNWT) vs Integrated Information Theory (IIT): 256 participants (120 fMRI, 102 MEG, 34 intracranial EEG) — [Cogitate Consortium 2025, Nature (fetched)](https://pmc.ncbi.nlm.nih.gov/articles/PMC12137136)
- GNWT failures: "general lack of ignition at stimulus offset". None of 655 prefrontal iEEG electrodes showed the predicted pattern. There was only "limited representation of certain conscious dimensions in the prefrontal cortex": category was decodable, but identity and orientation largely were not — [Cogitate 2025 (fetched)](https://pmc.ncbi.nlm.nih.gov/articles/PMC12137136)
- IIT failures: "a lack of sustained synchronization within the posterior cortex contradicts the claim" about network connectivity. Some IIT predictions held (sustained, content-specific posterior activity) — [Cogitate 2025 (fetched)](https://pmc.ncbi.nlm.nih.gov/articles/PMC12137136)
- Overall: results "align with some predictions of IIT and GNWT, while substantially challenging key tenets of both theories". No winner was declared — [Cogitate 2025 (fetched)](https://pmc.ncbi.nlm.nih.gov/articles/PMC12137136); also [PubMed 40307561](https://pubmed.ncbi.nlm.nih.gov/40307561/)

### Inferences
- Design lesson: keep the LLM's "active goal stack" handed to Jev small, about 3-5 items (current goal, sub-goal, 1-2 constraints, social commitment). A small, prioritised state is easier for Jev to condition on and for the LLM to keep consistent.
- One shared "intention" object that both the speech output and the action layer read is the engineering version of a global broadcast. It prevents the classic agent failure of saying one thing and doing another. Whether or not GNWT is right about consciousness, the broadcast pattern solves a real coordination problem.
- Note that the Cogitate results concern consciousness, not executive control. They do not undercut using a broadcast blackboard as an architecture.

### Gaps
- No source here quantifies how broadcasting relates to speech-action consistency in humans. That inference is architectural, not empirical.

## 4. Planning, mental simulation and how much to think

### Takeaway
Humans plan with model-based tree search that is heavily pruned and shallow: about 4-6 steps in a hard game, growing with expertise. Large early losses cause whole branches to be cut. Hippocampal replay plays out candidate routes before movement. Resource-rational theory says the brain spends thinking only when its expected benefit beats its cost.

### Cited Findings
- van Opheusden et al. 2023 (Nature): four-in-a-row on a 4x9 board (about 1.2 x 10^16 non-terminal states). Best-first heuristic search model with 10 parameters: value function over 5 board features, pruning threshold, stopping probability, value noise, lapse rate, and feature-drop (attention) rate — [lab PDF (fetched)](https://www.cns.nyu.edu/malab/static/files/publications/2023_Opheusden,Kuperwajs,Galbiati,BnayaLi,Ma.pdf); [PubMed 37258667](https://www.pubmed.gov/37258667/)
- Fitted planning depth (length of the principal line the model "thinks ahead") is 4 to 6 for individual players. Depth rises with practice in lab (n = 30, five sessions) and in 10.87 million mobile games from 1.23 million users — [van Opheusden 2023 (fetched)](https://www.cns.nyu.edu/malab/static/files/publications/2023_Opheusden,Kuperwajs,Galbiati,BnayaLi,Ma.pdf)
- Depth correlates with Elo at rho = 0.62. Feature-drop (inattention) correlates at rho = -0.73. Heuristic quality correlates weakly, rho = 0.11. Of a 90-Elo gain over five sessions, 36 came from deeper planning and 46 from better attention. More time raised depth (beta = 0.042 per second) but did not significantly raise strength (p = 0.21) — [van Opheusden 2023 (fetched)](https://www.cns.nyu.edu/malab/static/files/publications/2023_Opheusden,Kuperwajs,Galbiati,BnayaLi,Ma.pdf)
- The model predicts out-of-sample human moves with 40.8% accuracy — [van Opheusden 2023 (fetched)](https://www.cns.nyu.edu/malab/static/files/publications/2023_Opheusden,Kuperwajs,Galbiati,BnayaLi,Ma.pdf)
- Huys et al. 2012 "Bonsai trees": in a multi-step maze-money task (n = 46), people pruned any plan whose first step had a large loss, even when that plan was best overall. The amount of pruning tracked subclinical depressive symptoms — [EurekAlert / UCL (fetched)](https://www.eurekalert.org/news-releases/817243); paper [PLoS Comput Biol](https://doi.org/10.1371/journal.pcbi.1002410)
- Hippocampal place-cell sequences before movement depict future paths to remembered goals in rats ([Pfeiffer & Foster 2013, Nature](https://doi.org/10.1038/nature12112)). "Preplay" sequences can occur before an environment is first explored ([Dragoi & Tonegawa 2011, Nature](https://doi.org/10.1038/nature09633)) (both canonical, not re-read; preplay is debated)
- Resource-rational analysis: cognition is modelled as optimal use of limited computational resources, trading decision quality against the cost of computation (rational metareasoning) — [Lieder & Griffiths 2020, BBS](https://cocosci.princeton.edu/papers/liederresource.pdf) (search result; not re-read)

### Inferences
- Design lesson: the LLM's plans should be short (about 3-6 steps or sub-goals) and revisable. Humans don't plan deeply, and the gain from expertise came as much from attending to the right features as from planning deeper. Give the LLM good, filtered state summaries (attention) before asking for longer plans.
- More thinking time did not reliably improve play. Calling the LLM more often or giving it bigger reasoning budgets may yield diminishing returns. Spend compute when the stakes or uncertainty are high (see section 5).
- Bonsai-style pruning is a cheap heuristic worth copying, with a caveat: discard plans whose first step is dangerous (reflex or Jev risk estimate). But an "evaluate the whole path" check is needed for goals that require short-term pain, such as crossing lava to reach a base. Otherwise you inherit the human bias.
- Replay suggests a "simulate before commit" step: let the LLM or a cheap world model roll out a route or plan offline, between ticks, before handing it to Jev.

### Gaps
- No reliable human data found on planning horizon in open-world, sandbox-style games like Minecraft. Lieder & Griffiths and the replay papers were not re-read in full this session.

## 5. Cognitive control, conflict monitoring and when to call in effort

### Takeaway
The anterior cingulate cortex (dACC) is thought to monitor for conflict and errors and to decide whether effortful control is worth it. The Expected Value of Control (EVC) theory says control is recruited when its expected payoff minus its effort cost is positive. This is a near-direct recipe for "when should Jev escalate to the LLM".

### Cited Findings
- Conflict monitoring theory: dACC detects conflict (several responses competing at once) and signals the need for more control, which then increases top-down bias on the next trials — [Botvinick et al. 2001, Psychological Review](https://doi.org/10.1037/0033-295X.108.3.624) (canonical, not re-read)
- EVC theory: dACC integrates expected payoffs of control and its cost to decide whether, where and how much control to allocate. Control signals have an identity (what to attend to or do) and an intensity (how strongly). Formally EVC(signal, state) = sum over outcomes of P(outcome | signal, state) x Value(outcome), minus Cost(signal) — [Shenhav, Botvinick & Cohen 2013, Neuron](https://pmc.ncbi.nlm.nih.gov/articles/PMC3767969) (page captcha-blocked this session; content from canonical knowledge of the paper); [Princeton record](https://collaborate.princeton.edu/en/publications/the-expected-value-of-control-an-integrative-theory-of-anterior-c/)

### Inferences
- Escalation triggers for Jev-to-LLM, mapped from conflict and EVC:
  1. Conflict: Jev's top skills are near-tied (low margin or high entropy) for several ticks.
  2. Error or surprise: skill failed, health dropped unexpectedly, or a sub-goal's termination condition fired.
  3. Value at stake: a high-value event happened (player spoke, rare item seen, danger nearby).
  4. Cost: LLM latency and cost are high, so only escalate when expected gain clearly exceeds them. Use a threshold or cooldown.
- The output of an escalation should be a control signal with an identity (which goal or skill to favour) and an intensity (how strong the bias). This could be a weight vector plus a strength scalar.
- Conflict theory predicts that after conflict, control stays high for a while. A short "heightened LLM attention" window after an escalation (a faster call cadence) mirrors this.

### Gaps
- EVC is a normative theory. Exact cost functions in humans are not well pinned down, and debates continue about whether dACC encodes "value of control" or simpler signals such as surprise or difficulty.

## 6. Metacognition and confidence

### Takeaway
The brain computes a confidence signal about its own decisions, linked to anterior and lateral PFC. People use it to decide whether to gather more information, deliberate longer, or ask for help. The agent equivalent is calibrated confidence from Jev and from the LLM, used to route decisions.

### Cited Findings
- Fleming and Dolan's review describes metacognition as monitoring one's own cognition, with confidence signals in rostrolateral/anterior PFC, and dissociable from task performance itself — [Fleming & Dolan 2012, Phil Trans R Soc B](https://doi.org/10.1098/rstb.2011.0417) (canonical, not re-read)
- Confidence is used to control behaviour: lower confidence leads to more information-seeking, changes of mind, and offloading or help-seeking — [Fleming 2024, Annual Review of Psychology, "Metacognition and confidence: a review and synthesis"](https://doi.org/10.1146/annurev-psych-022423-032425) (canonical, not re-read)

### Inferences
- Design lesson: make Jev output a confidence (for example top-1 probability or ensemble disagreement) and treat persistent low confidence as an escalation trigger, alongside conflict from section 5.
- Make the LLM rate its own confidence in its plan. When low, it should choose information-gathering actions (look around, ask a player) rather than committing to a long plan.
- Metacognition is dissociable from task skill in humans. Expect LLM self-confidence to be miscalibrated, and calibrate it against logged outcomes.

### Gaps
- No numbers fetched this session on metacognitive accuracy (for example meta-d'). Fleming reviews were not re-read.

## 7. Goal maintenance, task switching, goal neglect and prospective memory

### Takeaway
Goals decay or get ignored unless actively maintained. "Goal neglect" means knowing a rule but not acting on it, and it rises under load and with weak PFC function. Switching tasks costs time even with warning. Prospective memory (remembering to do something later) works either by effortful monitoring or by cue-triggered spontaneous retrieval.

### Cited Findings
- Goal neglect: people can state a task rule but fail to act on it. This is linked to frontal function and fluid intelligence and gets worse with complex instructions — [Duncan et al. 1996, Cognitive Psychology](https://doi.org/10.1006/cogp.1996.0008) (canonical, not re-read)
- Task-switch costs: switching tasks slows responses and raises errors. The cost shrinks with preparation time but a "residual" cost remains even with ample time — [Monsell 2003, Trends Cogn Sci](https://doi.org/10.1016/S1364-6613(03)00028-7) (canonical, not re-read)
- Prospective memory multiprocess view: intentions are carried out either by strategic monitoring (costly) or by spontaneous retrieval when a matching cue appears (cheap) — [McDaniel & Einstein 2000, Applied Cognitive Psychology](https://doi.org/10.1002/acp.775) (canonical, not re-read)
- Executive functions are usually split into three core skills: inhibition, working memory and cognitive flexibility, with planning and reasoning built on them — [Diamond 2013, Annual Review of Psychology](https://doi.org/10.1146/annurev-psych-113011-143750) (canonical, not re-read)

### Inferences
- Design lesson: long goals must be stored outside the LLM's transient context, in a persistent goal stack that is re-injected into every LLM call and every Jev tick. Otherwise you get agent "goal neglect".
- Prospective memory as cue-triggered intentions: let the LLM write "when X, do Y" triggers (for example "when night falls, return to base"; "when Anna logs in, greet her") that cheap code checks every tick. That is spontaneous retrieval, not costly monitoring by the LLM.
- Switch costs: frequent goal changes from the LLM will cost efficiency. Use hysteresis and minimum commitment times before Jev's goal weights change. Pre-announce the next goal (preparation) to reduce disruption.

### Gaps
- Quantitative switch-cost and goal-neglect figures were not retrieved this session.

## 8. Inner speech as a tool for planning and self-control

### Takeaway
Vygotsky argued that private speech becomes inner speech and serves as a tool for self-regulation. Experiments show that blocking inner speech (articulatory suppression) impairs task switching, especially without external cues. That supports "thinking in words" as a useful control medium, which an LLM does natively.

### Cited Findings
- The Alderson-Day & Fernyhough review covers inner speech's development (Vygotsky's internalisation of private speech), its functions in self-regulation, planning and task switching, and its "condensed" vs "expanded" forms — [Alderson-Day & Fernyhough 2015, Psychological Bulletin](https://pmc.ncbi.nlm.nih.gov/articles/PMC4538954) (page captcha-blocked; canonical content)
- Articulatory suppression increases task-switch costs when task cues are absent or weak, which implicates inner verbal self-cueing — [Emerson & Miyake 2003, J Memory & Language](https://doi.org/10.1016/S0749-596X(02)00511-9) (canonical, not re-read)

### Inferences
- An LLM that writes a short inner monologue ("I'm low on food, finish logs then hunt") is a reasonable analogue of inner speech. The useful part for control is the condensed, self-cueing summary of the current goal. That summary, not the full reasoning trace, is what should go into the shared intention state.
- Inner speech helps most when external cues are weak. A Minecraft agent with few environmental reminders benefits most from explicit verbal self-cues stored in its goal state.

### Gaps
- Exact effect sizes for articulatory suppression and planning tasks (for example Tower of London) were not retrieved. Whether verbal reasoning in LLMs plays the same role as human inner speech is analogy, not evidence.
