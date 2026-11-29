# Reflexes, Reaction Timing and Dual-Process Theory: How the Nervous System Layers Fast and Slow Control

Note on sourcing: items in "Cited Findings" were checked against a fetched source this session. Several standard textbook values (e.g. M1 stretch reflex ~25-50 ms, saccade latency ~200 ms, Hick's slope) could not be fetched (PMC, Wikipedia and some Nature pages were blocked or behind captchas). They are listed under "Gaps" as "commonly cited, not verified this session" so the report writer can decide whether to use them with hedging.

## 1. The layered motor hierarchy: spinal, brainstem, cerebellum, cortex, and how higher levels modulate lower ones

### Takeaway
The "reflex" layer is not a fixed, separate module. Even the fastest responses come in stages: a spinal response at about 20-50 ms that ignores goals, then a long-latency response that passes through motor cortex (goal-dependent activity in monkey M1 at about 40 ms, in muscles at about 70 ms), and only after that voluntary reaction (150-250 ms or more). Higher levels do not wait for lower ones to fail. They keep re-tuning the gain and direction of the fast loops depending on the current goal. The cerebellum acts mainly as a predictor (forward model), not as a layer that makes decisions.

### Cited Findings
- The short-latency (R1/M1) stretch response "occurs so quickly that it must reflect spinal processing". The long-latency (R2/R3) response happens "faster than typical measures of voluntary reaction time". — [Pruszynski 2014, Front. Integr. Neurosci. 8:72](https://www.frontiersin.org/journals/integrative-neuroscience/articles/10.3389/fnint.2014.00072/full)
- Monkey M1 timing after a mechanical perturbation: an initial M1 response at about 20 ms that is not sensitive to the instructed target; a second, goal-dependent M1 component at about 40 ms; goal-dependent arm muscle activity from about 70 ms. M1 tells torque from motion at 40-50 ms, about 20 ms before the muscles respond appropriately. Cerebellar interpositus neurons respond at about 20 ms. — [Pruszynski 2014](https://www.frontiersin.org/journals/integrative-neuroscience/articles/10.3389/fnint.2014.00072/full)
- Evidence that the long-latency response is "transcortical" (it loops through M1): corticomotoneuron post-spike facilitation is fast enough; Klippel-Feil patients show unilateral short-latency but bilateral long-latency responses; the long-latency response interacts supra-linearly with TMS over M1, while the short-latency response does not. — [Pruszynski 2014](https://www.frontiersin.org/journals/integrative-neuroscience/articles/10.3389/fnint.2014.00072/full)
- Long-latency responses change with the subject's intent (Rothwell et al. 1980), and M1 neurons respond differently to "pull" vs "push" instructions (Evarts & Tanji 1976). Shemmell et al. 2009: disrupting M1 with TMS did not change instruction-related long-latency activity but did affect environment-related activity, so more than one pathway is involved. — [Pruszynski 2014](https://www.frontiersin.org/journals/integrative-neuroscience/articles/10.3389/fnint.2014.00072/full); see also "The long-latency reflex is composed of at least two functionally independent processes" ([J Neurophysiol, doi 10.1152/jn.01052.2010](https://next.sciencegate.app/document/10.1152/jn.01052.2010))
- "Short-latency spinal reflexes respond solely to the muscle stretch", while "long-latency reflexes take into account the physical dynamics of the limb" and are "often much larger in amplitude". — [Wolpert, Diedrichsen & Flanagan-era review, Harvard Motor Lab, Annual Review of Neuroscience 2010 (unformatted)](https://groups.seas.harvard.edu/motorlab/Reprints/annualrev10_unformatted.pdf)
- Optimal feedback control frames the fast feedback loops as a "feedback control law" tuned to "achieve the greatest amount of reward ... at the least amount of effort". In this view reflex gains are set by the current task, not fixed. — [Annual Review 2010 (Harvard)](https://groups.seas.harvard.edu/motorlab/Reprints/annualrev10_unformatted.pdf)
- The cerebellum "may be a forward model" that "uses efferent copy" to correct movements in progress. Cerebellar TMS makes the hand-state estimate "stale", reflecting "a position some 130 ms ago". Cerebellar cortical damage causes a "profound loss" of fast adaptation, while slow adaptation is less affected. — [Annual Review 2010 (Harvard)](https://groups.seas.harvard.edu/motorlab/Reprints/annualrev10_unformatted.pdf)
- Brainstem startle and StartReact: a loud acoustic stimulus can trigger a prepared voluntary movement at very short latency through reticulospinal pathways. The size of this effect is used to estimate reticulospinal drive, which is larger for shoulder than for finger movements. — [Sci. Rep. 2023, "Startle-triggered responses indicate reticulospinal drive is larger for voluntary shoulder versus finger movements"](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10121700/); [Fujita Health Univ. entry, "The existence of the StartReact effect implies reticulospinal, not corticospinal..."](https://pure.fujita-hu.ac.jp/en/publications/the-existence-of-the-startreact-effect-implies-reticulospinal-not/) (exact latencies not retrieved, see Gaps)

### Inferences
- StartReact matters for the design. The brainstem does not just run fixed reflexes. It can release a response that the cortex prepared earlier. Agent equivalent: the slow layer can "arm" the reflex layer with a prepared response, such as "if a creeper appears, sprint left", which the fast layer then fires without consulting anything else.
- Jackson's hierarchy (higher levels inhibit and refine lower, older levels; damage releases lower behaviour) still describes the release and inhibition idea well. It is wrong in two ways. It treats layers as strictly stacked, whereas in reality cortex sits inside the fast loop at about 40-70 ms. And it treats lower layers as fixed, whereas their gains are set by task.
- Brooks' subsumption (1986) gets several things right: layered, each layer able to run alone, higher layers suppress or inhibit lower outputs, no central world model needed for reflexes. The brain differs in four ways. Higher levels continuously set the parameters of lower ones (gain, which reflex is active). Information flows upward as predictions and errors. There are shared state estimates from forward models. And the "layers" overlap in time instead of having clean boundaries.
- For Familiar: the reflex module should take its parameters from upper layers. Example: "the safety rules for this context are X, thresholds are Y", set by the LLM or by Jev, rather than being one fixed rule set. The "instinct" layer (Jev) maps well onto the long-latency, goal-aware loop: fast, but already aware of the current goal.

### Gaps
- Commonly cited human values, not verified this session: monosynaptic stretch reflex (M1) about 25-50 ms in arm muscles (longer in the legs); long-latency M2/M3 about 50-100 ms; voluntary response from about 100-150 ms. Pruszynski & Scott 2012 (Exp Brain Res, "Optimal feedback control and the long-latency stretch response") is the standard citation but was not retrieved.
- Withdrawal (flexor) reflex timing and crossed extension were not retrieved.
- Acoustic startle onset (blink EMG commonly cited at about 30-50 ms) and the StartReact reaction time (commonly cited as under 100 ms, against about 150+ ms for normal voluntary RT) were not verified. The PMC and Nature pages were blocked.
- Primary sources for Jackson's hierarchy (Croonian lectures 1884) and Brooks 1986 (IEEE J. Robotics & Automation, "A robust layered control system for a mobile robot") were not fetched. The comparison above is my analysis.

## 2. Typical human reaction times and what "human-like" delay looks like

### Takeaway
Visual simple reaction time in a large modern sample is about 213 ms after correcting for hardware delays (231 ms raw). Only about 130 ms of that is detection, and the rest is motor initiation. Choice reaction time adds time roughly in proportion to the log of the number of options (Hick-Hyman law). A game agent reacting to an expected cue in about 200-250 ms, to a choice in about 300-500 ms, and replanning over seconds is human-like.

### Cited Findings
- Mean visual simple reaction time (SRT) was 231 ms raw, 213 ms after hardware correction. SRT rises about 0.55 ms per year of age. Sex and education had no effect. Stimulus detection time (SRT minus movement initiation time from finger tapping) averaged 131 ms and did not change with age, so age-related slowing is mainly motor. Galton reported visual SRTs below 190 ms in young subjects. — [Woods et al. 2015, "Factors influencing the latency of simple reaction time", Front. Hum. Neurosci. 9:131](https://public-pages-files-2025.frontiersin.org/journals/human-neuroscience/articles/10.3389/fnhum.2015.00131/text)
- A typical saccade "takes less than 80 ms to complete and moves the eyes at more than 400 deg/s" (this is movement duration, not latency). — [Annual Review 2010 (Harvard)](https://groups.seas.harvard.edu/motorlab/Reprints/annualrev10_unformatted.pdf)
- Neural axons "move information slower than the speed of sound" and "neural computations often require tens of milliseconds". This is why prediction is needed. — [Annual Review 2010 (Harvard)](https://groups.seas.harvard.edu/motorlab/Reprints/annualrev10_unformatted.pdf)

### Inferences
- A suggested human-like latency budget for Familiar:
  - Hard reflex (lava edge, falling): about 50-150 ms. Faster than voluntary RT is still plausible, because humans have spinal and brainstem reflexes, but a player's in-game "reflexes" are really voluntary keypresses, so about 200 ms is the realistic floor for a human player.
  - Simple expected cue: about 200-250 ms.
  - Choice among a few skills: about 300-500 ms. Jev's 100-400 ms fits well here.
  - Deliberation: seconds. The LLM at 30-60 s is much slower than human "System 2" episodes, which typically take about 1-10 s.
- Adding random jitter (RT distributions are right-skewed) will look more human than a fixed delay.

### Gaps
- Commonly cited, not verified this session: auditory simple RT is about 140-160 ms, faster than visual at about 180-220 ms. The Hick-Hyman law, RT = a + b·log2(n+1), has slopes of roughly 100-200 ms per bit that shrink with practice and high stimulus-response compatibility. Saccade latency is about 200 ms, and "express saccades" about 80-120 ms (Fischer & Boch 1983). The Wikipedia Hick's law page was blocked.
- No good source was found for the time to recognise a threat in a complex scene. Ultra-rapid categorisation (Thorpe et al. 1996: about 150 ms ERP difference for animal vs non-animal) is the usual reference but was not verified.

## 3. Fast threat pathways: LeDoux's low road vs high road, superior colliculus, startle and defensive responses

### Takeaway
The rat "low road" (auditory thalamus → amygdala) is anatomically real. In humans, intracranial recordings show amygdala responses to fearful faces before about 100 ms, driven by coarse (low spatial frequency) information, which is consistent with a subcortical route via the pulvinar. However, the pathway itself is inferred, not directly observed, and Pessoa & Adolphs (2010) argued for "many roads": fast cortical routes can also be quick enough. The popular claim that the amygdala causes fear before you know it oversimplifies. LeDoux himself now separates threat detection and defensive circuits from the conscious feeling of fear.

### Cited Findings
- Rodent low road: a direct projection from auditory thalamus to amygdala carrying "crude, fast, sensory information", in contrast to the "high road" from cortex (LeDoux et al. 1985; mapped in LeDoux, Farb & Ruggiero 1990). Lateral amygdala lesions disrupted tone-evoked conditioning. LeDoux later replaced "fear conditioning" with "threat conditioning". — [Cerebral Cortex 2025, 35(1):3](https://academic.oup.com/cercor/article/35/1/3/7817846)
- Human intracranial recordings: amygdala responded "before 100 ms" (the paper reports about 74 ms) to the low spatial frequency content of fearful faces. Later responses followed in both amygdala and visual cortex. The fast response did not appear for complex unpleasant scenes. The authors interpret this as a magnocellular thalamus (pulvinar) → amygdala route, but the route is inferred from timing. — [Méndez-Bértolo et al. 2016, Nature Neuroscience, doi 10.1038/nn.4324, via ScienceDaily](https://www.sciencedaily.com/releases/2016/06/160615095132.htm); [PubMed 27294508](https://pubmed.ncbi.nlm.nih.gov/27294508/)
- Pessoa & Adolphs 2010 (Nat. Rev. Neurosci.) proposed moving "from a 'low road' to 'many roads'" with a cortex-centred "multiple-waves" model. De Gelder, van Honk & Tamietto replied that this oversimplifies and that there is a functional subcortical visual pathway to the amygdala in humans (e.g. blindsight evidence). — [de Gelder et al. 2011 correspondence, Nat. Rev. Neurosci.](https://www.nature.com/articles/nrn2920-c1); [Pessoa & Adolphs 2010, PMC](https://pmc.ncbi.nlm.nih.gov/articles/3025529/)
- LeDoux's later position: "the feeling of fear is not the detection of threat". — [summary page](https://v2.seba.health/library/the-body/ledoux-anxious/) (secondary source; LeDoux 2015 "Anxious" and LeDoux & Pine 2016 are the primary sources)

### Inferences
- The robust lesson for design is not anatomy but staging. A coarse, fast, low-detail detector fires first and biases action. Detailed processing arrives later and can confirm or cancel. This "multiple waves" pattern holds under both the LeDoux and Pessoa views.
- For Familiar: the reflex layer should use cheap, coarse features (hostile mob within N blocks, health dropping fast, falling). Its output should be revisable: the instinct or LLM layer can cancel a flee when context shows the threat is harmless.
- Defensive behaviour depends on threat distance and imminence (freeze when the threat is distant or undetected, flight as it approaches, fight on contact; the "predatory imminence" idea of Fanselow). This maps neatly onto distance-based reflex rules, but it was not verified this session (see Gaps).

### Gaps
- No fetched source covered the superior colliculus → pulvinar → amygdala route in detail, or the startle/freeze/flight/fight sequence (Fanselow & Lester predatory imminence; Mobbs et al. 2007 Science on human threat-imminence shift from vmPFC to periaqueductal gray). These are well-known, but not verified here.
- The 2016 study's exact latency (74 ms) comes from my recollection of the paper. The fetched press release says only "before 100 ms".

## 4. Dual-process theory: System 1/2, Type 1/2, and the critiques

### Takeaway
Evans & Stanovich (2013) define Type 1 by autonomy (it runs when its triggers appear, without needing working memory) and Type 2 by working memory and "decoupling" (hypothetical thinking). Speed is only a typical correlate. Their preferred architecture is "default-interventionist": Type 1 produces a default and Type 2 sometimes overrides it. Melnikoff & Bargh (2018) argue that the features people bundle together (unconscious, efficient, unintentional, uncontrollable vs the opposites) do not actually co-occur, so the two-type typology should be abandoned. Neuroscience points to many interacting controllers along graded dimensions, not two boxes. A 3-layer design is a reasonable engineering simplification, provided the layers can override and tune each other and the boundaries are not treated as natural kinds.

### Cited Findings
- Type 1: "the defining characteristic of Type 1 processes is their autonomy". Speed, being associative, and low working-memory load are correlates. Type 2: "the key feature of Type 2 processing is the ability to sustain the decoupling of secondary representations". It "requires extremely limited and precious working memory resources". — [Evans & Stanovich 2013, Perspect. Psychol. Sci. 8(3)](https://library.scottbarrykaufman.com/uploads/2014/04/dual-process-theory-Evans_Stanovich_PoPS13.pdf)
- Default-interventionist model: "Fast Type 1 processing generates intuitive default responses" that Type 2 may or may not override. Override happens when difficulty, novelty and motivation recruit working memory. They reject parallel-competitive models because "the fast horse must wait for the slow horse to arrive". — [Evans & Stanovich 2013](https://library.scottbarrykaufman.com/uploads/2014/04/dual-process-theory-Evans_Stanovich_PoPS13.pdf)
- On continua: "Unlike types, modes can vary continuously". Thinking dispositions vary in degree, while the type distinction is discrete. On Kruglanski & Gigerenzer's single-process, rule-based critique: "no dual-process theorist has ever claimed that Type 1 processing is noncomputational", and rule-based modelling of both does not show they share one mechanism. — [Evans & Stanovich 2013](https://library.scottbarrykaufman.com/uploads/2014/04/dual-process-theory-Evans_Stanovich_PoPS13.pdf)
- Melnikoff & Bargh, "The Mythical Number Two", Trends Cogn. Sci. 22:280-293 (2018): the typology assumes consciousness, efficiency, intentionality and controllability correlate into two clusters. They argue these have never been shown to correlate and that the typology should be abandoned. — [Melnikoff & Bargh 2018 reply "The Insidious Number Two", TICS 22(8):668-669](https://cse.buffalo.edu/~rapaport/575/The-Insidious-Number-Two_2018_Trends-in-Cognitive-Sciences.pdf)
- Pennycook, De Neys, Evans, Stanovich & Thompson replied that alignment is not required and a single defining feature (autonomy) is enough. Melnikoff & Bargh answered that a single feature uncorrelated with anything else cannot generate predictions, and that the defenders' own writing assumes the bundle. They do not propose a replacement framework. — [same TICS exchange](https://cse.buffalo.edu/~rapaport/575/The-Insidious-Number-Two_2018_Trends-in-Cognitive-Sciences.pdf)
- Habit (dorsolateral striatum) and goal-directed (dorsomedial striatum/PFC) control "likely develop in parallel and can varyingly compete or cooperate for control over actions". Inactivating the DLS after a habit is established can restore goal-directed responding. — [Lipton, Gonzales & Citri 2019, Front. Syst. Neurosci. 13](https://www.frontiersin.org/article/10.3389/fnsys.2019.00028/full)

### Inferences
- Kahneman's System 1/2 is a useful metaphor. Kahneman himself called the systems "fictitious characters". It is not an anatomical claim. The strongest data-backed version for agents is default-interventionist: the fast layer always proposes, and the slow layer intervenes selectively.
- The brain shows at least: spinal and brainstem reflexes, cerebellar prediction, habitual (DLS) and goal-directed (DMS/PFC) controllers, plus Pavlovian and threat circuits, all running in parallel with arbitration. "Three layers" is a fair compression if each layer runs continuously at its own rate, rather than being called only on failure.
- Use of confidence: in the reinforcement-learning literature (Daw, Niv & Dayan 2005), arbitration between habitual and goal-directed control is driven by each controller's uncertainty. This is a direct model for using Jev's confidence scores to decide when to escalate to the LLM. Not fetched this session, flagged as a well-known reference.
- Melnikoff & Bargh's point applies to the agent: speed, autonomy and "consciousness" (logged reasoning) need not go together. The Jev layer can be fast and still goal-sensitive. The LLM layer can be slow and still produce habitual (cached) answers.

### Gaps
- Gigerenzer's ecological-rationality critique (heuristics are not errors; Kruglanski & Gigerenzer 2011 Psych Review "Intuitive and deliberate judgments are based on common principles") is only covered indirectly via Evans & Stanovich's response.
- Kahneman 2011 and Daw, Niv & Dayan 2005 (Nat. Neurosci.) were not fetched.

## 5. Interruptibility: how salient events interrupt deliberate action and how the task resumes

### Takeaway
Herbert Simon (1967) described exactly this architecture. There is a serial "goal" processor with a parallel "noticing" process that monitors for urgent needs and can interrupt the current program. Emotion is the interrupt signal. The interrupted program is then either abandoned or resumed. This is the cleanest classic blueprint for wiring a reflex/instinct layer to a slow planner.

### Cited Findings
- "The central nervous system is a serial information processor that must serve an organism endowed with multiple needs". It needs a goal-terminating mechanism (subgoals end through satisficing, impatience, or discouragement) and an interruption mechanism with "the properties usually ascribed to emotion". — [Simon 1967, Psychological Review 74(1):29-39](https://cs.uwaterloo.ca/%7Ejhoey/teaching/cs886-affect/papers/Simon1967.pdf)
- A noticing process runs continuously, in parallel with the main program, to detect when the program must be interrupted. Interrupt sources: uncertain environmental events (sudden, intense, "loud" stimuli), physiological needs (hunger, thirst), and memory associations (anxiety). — [Simon 1967](https://cs.uwaterloo.ca/%7Ejhoey/teaching/cs886-affect/papers/Simon1967.pdf)
- "The environment places important, and sometimes severe, real-time demands upon the system." Interrupted programs "may simply be abandoned, or they may be resumed" after the need is met. — [Simon 1967](https://cs.uwaterloo.ca/%7Ejhoey/teaching/cs886-affect/papers/Simon1967.pdf)
- Later work treats emotion's architectural role in cognitive systems along the same lines. — [USC ICT, "The Architectural Role of Emotion in Cognitive Systems"](https://ict.usc.edu/pubs/The_Architectural_Role_of_Emotion_in_Cognitive_Systems.pdf)

### Inferences
- For Familiar:
  - The reflex and instinct layers act as Simon's noticing process. They run all the time and can pre-empt the plan.
  - The LLM plan should be stored as a resumable goal stack, so that after an interrupt such as fleeing a creeper the agent either resumes ("go back to mining") or abandons and re-plans, depending on how much the world changed.
  - Hunger and health act as "physiological" interrupts with thresholds, not only as external threats.
- Keep a short "why I was interrupted" record so the LLM can update the plan, e.g. avoid that cave. This mirrors emotion biasing later deliberation.

### Gaps
- Orienting response (Sokolov 1963), attentional capture literature (Theeuwes; Yantis & Jonides), and the cost of resuming a task after an interruption (Altmann & Trafton 2002 "memory for goals"; resumption lag of a few seconds) were not fetched. They would add numbers for resumption costs.

## 6. Efference copy and forward models: predicting your own actions to react faster and detect surprises

### Takeaway
The brain sends a copy of each motor command (efference copy) to a forward model that predicts the sensory result. This compensates for feedback delays of tens to about 100+ ms, allows self-caused input to be cancelled, and turns "surprise" (prediction minus actual) into an immediate error signal. The cerebellum is the leading candidate site.

### Cited Findings
- "Predicting the consequences of a motor command is called a forward model." "Corollary discharge encodes a copy of the motor command (so-called efference copy)." — [Annual Review 2010 (Harvard)](https://groups.seas.harvard.edu/motorlab/Reprints/annualrev10_unformatted.pdf)
- Forward models can "eliminate" instabilities caused by feedback delays (Miall & Wolpert 1996). Combining prediction with sensation lets the brain "sense the world better than is possible from sensory feedback alone". — [Annual Review 2010](https://groups.seas.harvard.edu/motorlab/Reprints/annualrev10_unformatted.pdf)
- The brain "predicts the background image shift that should take place on the retina as you move your eyes". A patient (R.W.) unable to predict the sensory result of his eye movements experienced vertigo (Haarmeier et al. 1997). — [Annual Review 2010](https://groups.seas.harvard.edu/motorlab/Reprints/annualrev10_unformatted.pdf)
- Disrupting the cerebellum with TMS leaves the hand-position estimate about 130 ms out of date. This fits the idea that the cerebellum supplies a predictive "motion update" combined with delayed feedback. — [Annual Review 2010](https://groups.seas.harvard.edu/motorlab/Reprints/annualrev10_unformatted.pdf)

### Inferences
- For Familiar: each skill (e.g. "mine block", "walk to X", "place bridge") should publish an expected outcome when it starts: expected inventory change, position after N ticks, block state. A cheap monitor compares expected and actual each tick. A large mismatch is the "surprise" signal that triggers the reflex, instinct or LLM escalation. This is self-failure detection without needing the LLM to watch.
- The size of the mismatch can grade escalation: small leads to local correction in the skill, medium to a Jev re-pick, large or persistent to an LLM re-plan. This mirrors the brain's fast correction for small errors vs slower adaptation.
- Prediction also covers latency. Since Jev takes 100-400 ms, the reflex layer can act on the predicted state (where the agent will be when the decision lands), not the stale one.

### Gaps
- Wolpert & Kawato 1998 (MOSAIC, paired forward-inverse models with "responsibility" signals for picking among controllers) was not fetched. It is directly relevant as a model of choosing among skills by which predictor fits best.
- Blakemore, Wolpert & Frith on self-tickling (cancelling self-generated sensation) were not fetched.

## 7. Practice turns slow into fast: skill acquisition, automatisation, and transfer of control

### Takeaway
With repetition, control of an action shifts from goal-directed circuits (PFC/dorsomedial striatum) to habitual ones (dorsolateral striatum). Habit neurons mark the start and end of whole action sequences ("task-bracketing", the neural signature of chunking). The two systems stay in parallel: the habit system can be switched off and goal-directed control comes back. This supports "distilling" LLM decisions into Jev, with one caution: habits become insensitive to changes in outcome value, so the cache needs a way to be invalidated.

### Cited Findings
- Control shifts "from the dorsomedial striatum to dorsolateral striatum as behavioral automaticity becomes more ingrained". A key transition is "the relative quieting of activity in DMS, coincident with generally elevated activity in DLS". Habit formation needs over-training, i.e. many more trials. — [Lipton, Gonzales & Citri 2019, Front. Syst. Neurosci.](https://www.frontiersin.org/article/10.3389/fnsys.2019.00028/full)
- "Highly-active DLS neurons have been reported to fire at the initiation and termination of the behavioral routine". This bracketing strengthens with over-training. — [Lipton et al. 2019](https://www.frontiersin.org/article/10.3389/fnsys.2019.00028/full)
- DLS and DMS have opposing roles in learning skilled action sequences in rats. — [Opposing roles of the dorsolateral and dorsomedial striatum..., PMC8916752](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8916752/)
- Visuomotor adaptation to a 45° rotation takes about 80 trials to reach errors within 5°. Fast and slow adaptation processes exist in parallel, with the fast one depending on the cerebellum. — [Annual Review 2010](https://groups.seas.harvard.edu/motorlab/Reprints/annualrev10_unformatted.pdf)

### Inferences
- Caching analogy:
  - The LLM is the goal-directed system: flexible, costly, sensitive to goal value.
  - Jev, trained on LLM decisions, is the habit system: fast and cheap, but stale when goals or the world change (in animals, the "outcome devaluation" test).
  - Keep the LLM's ability to override, and track when the cached policy's predictions start failing (forward-model surprise). That signals the habit no longer fits.
- Chunking suggests distilling whole skill sequences into single macro-skills (e.g. "strip-mine 20 blocks"), with clear start and end markers. This mirrors task-bracketing.
- Distillation needs many examples. Habits need over-training, so a newly cached skill should be trusted, through confidence thresholds, only after repeated consistent outcomes.

### Gaps
- Fitts & Posner 1967 stages (cognitive → associative → autonomous), Anderson's ACT-R knowledge compilation (declarative → procedural, which is the closest formal analogue to caching LLM decisions), Logan's 1988 instance theory of automatisation (automaticity = retrieval of past instances, a memory-lookup model that maps directly onto a decision cache), Newell & Rosenbloom's power law of practice, and outcome devaluation tests (Adams & Dickinson 1981) were not fetched. They are standard references and should be cited by the report writer only with hedging, or after verification.
