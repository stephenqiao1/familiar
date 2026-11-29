# Brain-inspired decision architectures for AI and robots (as of Nov 2026), with lessons for a reflex / instinct / LLM "neocortex" stack

Note on sourcing: items marked [verified] were fetched and read in this session. Items marked [known, not re-fetched] are standard, widely cited facts from the original papers. The canonical URL is given, but the page was not opened this session (some fetches were blocked by the allowlist). The report writer should treat [known] items as reliable but lower confidence on exact numbers.

## Classic cognitive architectures: ACT-R, Soar, LIDA, CLARION, Sigma. Brain mapping, design rules, and evidence

### Takeaway
The classic architectures agree on a few design rules: specialised modules feeding one serial "bottleneck" that picks one action per cycle (ACT-R's procedural module/basal ganglia, LIDA's conscious broadcast), with slow deliberation turned into fast rules through practice (Soar chunking, ACT-R production compilation). The best evidence is for ACT-R, whose modules predict fMRI time-courses in specific regions, and for LIDA cycle timing roughly matching reaction-time data. Even LIDA's timing was fitted rather than independently predicted.

### Cited Findings
- ACT-R: modules (visual, manual, declarative, procedural, goal, imaginal) are reached only through "buffers". Buffers were added in ACT-R 5.0 specifically so modules could map onto brain systems. Productions are described as information flowing from cortical buffers to the basal ganglia and back to cortex. Only one production fires at a time [verified] — [Wikipedia: ACT-R](https://en.wikipedia.org/wiki/ACT-R)
- ACT-R was extended to predict the shape and time-course of the BOLD (fMRI) response in motor cortex, left prefrontal cortex, anterior cingulate and basal ganglia. Models predicted prefrontal/parietal activity in retrieval, ACC activity for control, and practice-related changes [verified] — [Wikipedia: ACT-R](https://en.wikipedia.org/wiki/ACT-R)
- ACT-R region mapping (retrieval to lateral prefrontal, imaginal to parietal, goal to anterior cingulate, procedural to caudate/basal ganglia) and the ~50 ms production-firing time forming a serial bottleneck [known, not re-fetched; fetch blocked] — [Anderson 2008, "A central circuit of the mind"](https://sites.uw.edu/ccdl/files//2013/12/Anderson_A-central_2008.pdf); [Anderson 2007 book, Oxford UP](https://global.oup.com/academic/product/how-can-the-human-mind-occur-in-the-physical-universe-9780195324259)
- LIDA (based on Baars' Global Workspace Theory): cycle = perceive, understand (incl. conscious broadcast), act. Timings: perception 80-100 ms, conscious broadcast 200-280 ms after stimulus, action selection 60-110 ms, full cycle 260-390 ms. Only one conscious content per cycle. Cycles can cascade/overlap as long as the conscious broadcast stays serial; components otherwise run asynchronously [verified] — [Madl, Baars & Franklin 2011, PLoS ONE](https://pmc.ncbi.nlm.nih.gov/articles/PMC3081809/)
- LIDA timing validation is weak: the authors call the figures "working estimates" from very simple tasks. Their reaction-time agent averaged 283 ms vs ~200 ms for humans (about 40% slower), and timing parameters were tuned to fit the data, so the matches are consistency checks rather than independent confirmation [verified] — [Madl et al. 2011](https://pmc.ncbi.nlm.nih.gov/articles/PMC3081809/)
- Soar: when no rule clearly decides the next step (an "impasse"), Soar creates a substate and deliberates. Chunking then compiles the result into a new rule so the same situation is handled reactively next time. This is the classic "deliberation becomes reflex" mechanism [known, not re-fetched] — [Soar (Wikipedia mirror)](https://static.hlt.bme.hu/semantics/external/pages/SOAR/en.wikipedia.org/wiki/Soar_(cognitive_architecture).html); [Laird 2012, The Soar Cognitive Architecture, MIT Press](https://mitpress.mit.edu/9780262122962/the-soar-cognitive-architecture/)
- CLARION has two levels: a bottom implicit level (subsymbolic, neural-network, learned by reinforcement) and a top explicit level (symbolic rules). Rules can be pulled "bottom-up" from implicit learning [known, not re-fetched] — [Kotseruba & Tsotsos 2020 survey](https://link.springer.com/article/10.1007/s10462-018-9646-y)
- Kotseruba & Tsotsos surveyed roughly 84 architectures over 40 years. They found few comparable benchmarks across them and most evaluation done on each architecture's own demo tasks [known, not re-fetched] — [Kotseruba & Tsotsos 2020](https://link.springer.com/article/10.1007/s10462-018-9646-y)

### Inferences
- Stephen's "instinct" layer most closely matches ACT-R's procedural module/basal ganglia role: a fast selector that picks one action from candidates each tick. It is not "limbic" in a meaningful sense. The limbic analogy fits better as a source of drives and values (hunger, danger, reward) that bias the selector.
- Soar chunking suggests a concrete feature: when the LLM layer solves a situation, write the solution back as a reflex rule or Jev prompt/example so the slow layer is called less over time.
- A ~50 ms reflex tick and a ~250-400 ms "deliberate selection" tick are biologically sensible target rates for a Minecraft bot (20 game ticks/s = 50 ms per tick).

### Gaps
- Sigma (Rosenbloom) details not researched this session.
- Couldn't fetch Anderson 2007/2008 directly to confirm exact region labels and the 50 ms value in-session.

## Robotics: subsumption, three-layer architectures, basal ganglia robot controllers, Spaun / Nengo

### Takeaway
Robotics settled on layering by time scale (reactive controller, sequencer, deliberator: Gat's three-layer/"3T" pattern) after pure subsumption struggled to scale to complex goals. The basal ganglia "GPR" model is the most direct brain-to-robot transfer of an action selector. It gave smooth behaviour switching on real robots and became the action selector inside Spaun. Its own authors say it is "useful, not right."

### Cited Findings
- Brooks' subsumption (1986): layered behaviours where higher layers suppress/inhibit lower ones, no central world model ("the world is its own best model") [known, not re-fetched] — [Brooks 1986, IEEE J. Robotics & Automation](https://people.csail.mit.edu/brooks/papers/AIM-864.pdf); [Brooks 1991 "Intelligence without representation"](https://people.csail.mit.edu/brooks/papers/representation.pdf)
- Gat's three-layer architecture: Controller (reactive feedback loops, no internal state), Sequencer (picks which behaviour runs, keeps state about the past), Deliberator (slow planning, state about the future). Key rule: the deliberator advises the sequencer and never directly drives actuators; layers are separated by how time-critical and how stateful they are [known, not re-fetched] — [Gat 1998, "On three-layer architectures"](https://www.cs.uml.edu/~holly/91.549/readings/gat98on.pdf)
- GPR basal ganglia model (Gurney, Prescott, Redgrave): each "channel" is an action with a salience. Output nuclei constantly inhibit all actions; the winner is selected by *disinhibition* (releasing its target from inhibition). Competition is resolved by focused striatal inhibition vs diffuse subthalamic excitation. Switching happens when a more salient action appears. A feedback loop keeps the selector working as the number of actions grows. Dopamine (D1/D2) modulates selection [verified] — [Gurney et al. look-back, arXiv 2104.14364](https://arxiv.org/pdf/2104.14364)
- On a mobile robot (Prescott et al. 2006), "smooth behavioral sequences naturally emerge from the changing saliences of each action". The robot also exposed gaps in understanding of action selection. Other groups used the model for robot foraging, survival tasks, and as the "Actor" in actor-critic RL (Psikharpax) [verified] — [arXiv 2104.14364](https://arxiv.org/pdf/2104.14364); [Prescott et al. 2006, Neural Networks (preprint)](https://eprints.whiterose.ac.uk/107037/1/Prescott%20Neural%20Networks%202006%20Preprint1.pdf)
- The GPR authors' own lessons: the model "was flawed from the start" and should be judged by usefulness, not correctness. Striatal internal wiring was not needed for selection, so parts of the real circuit went unexplained. The model was revised repeatedly ("Ship of Theseus") [verified] — [arXiv 2104.14364](https://arxiv.org/pdf/2104.14364)
- Spaun (Eliasmith et al. 2012, Science): ~2.5 million spiking neurons organised into subsystems resembling prefrontal cortex, basal ganglia and thalamus. It has a virtual eye for input and an arm that writes digits for output. It does a series of different tasks (memory, copying, counting, number-sequence puzzles). The basal ganglia "controls the flow of information through cortex." It was hard-wired and could not learn new tasks at the time [verified] — [Popular Science 2012](https://www.popsci.com/science/article/2012-11/meet-spaun-first-computer-model-complex-brain-behavior/); [Eliasmith et al. 2012 PDF](https://compneuro.uwaterloo.ca/files/publications/eliasmith.2012.pdf)
- Spaun uses a version of the GPR basal ganglia model as its action selector. Adding plasticity on cortex-to-striatum connections was essential so it could relearn action associations per task [verified] — [arXiv 2104.14364](https://arxiv.org/pdf/2104.14364)
- Spaun performed 8 tasks and its simulation ran far slower than real time (about 2.5 hours of compute per 1 s of simulated time) [known, not re-fetched; popular-press figure] — [Eliasmith et al. 2012](https://compneuro.uwaterloo.ca/files/publications/eliasmith.2012.pdf); a later Spaun 2.0 (2015-2018) extended it to ~6.6M neurons and more tasks — [Spaun 2015 doc](https://compneuro.uwaterloo.ca/files/spaun-2015.pdf)

### Inferences
- Gat's rule "the deliberator advises, never drives motors" maps directly onto Stephen's design: the LLM should set goals/priorities for the instinct layer, not issue raw movement commands.
- A GPR-style selector is a cheap, explainable alternative or complement to Jev: each candidate action gets a salience score (from reflexes, drives, and LLM-set goals); the highest wins, with hysteresis to stop dithering. That gives a fallback if Jev latency or outages occur.
- Spaun shows a brain-faithful build is expensive and slow; the useful takeaway is the selector-routes-information pattern, not the neurons.

### Gaps
- No quantitative switching/dithering numbers from the Prescott robot were retrieved.
- Nengo (Spaun's software framework) not researched in detail beyond its role in Spaun.

## Modern brain-inspired LLM agents: PIANO, MAP, CoALA, Generative Agents, Talker-Reasoner, LeCun's proposal, Thousand Brains, Hassabis 2017; games 2025-2026

### Takeaway
The working systems with measured results (MAP, PIANO, Voyager, Generative Agents) all borrow brain *roles* (conflict monitor, planner, a bottlenecked controller that broadcasts, memory with reflection), not brain anatomy. The clearest lessons for Familiar come from Project Sid: run modules concurrently, use small non-LLM networks for fast reflexes, and have one bottlenecked controller broadcast decisions so speech and actions stay consistent. LeCun's architecture and Thousand Brains are mostly proposals without game-agent results.

### Cited Findings
- MAP (Webb et al., Microsoft Research; published in Nature Communications): planning by interacting specialised LLM modules modelled on processes linked to prefrontal cortex: conflict monitoring, state prediction, state evaluation, task decomposition, task coordination. Tested on graph traversal, Tower of Hanoi, PlanBench, StrategyQA. "Significant improvements" over standard LLM methods and agentic baselines, works with smaller/cheaper LLMs, transfers better across tasks [verified; exact numbers not on page] — [Microsoft Research](https://www.microsoft.com/en-us/research/?p=1152346); [arXiv 2310.00194](https://arxiv.org/abs/2310.00194v3)
- MAP brain mapping per the arXiv version: Task Decomposer ~ anterior prefrontal, Actor ~ dorsolateral PFC, Monitor ~ anterior cingulate (conflict monitoring), Predictor and Evaluator ~ orbitofrontal cortex, Orchestrator ~ anterior PFC [known, not re-fetched] — [ar5iv 2310.00194](https://ar5iv.labs.arxiv.org/html/2310.00194)
- Project Sid / PIANO (Altera, arXiv 2411.00114), in Minecraft: ~10 modules run concurrently (memory, action awareness, goal generation, social awareness, talking, skill execution), reading/writing a shared Agent State. Fast reflex modules use small non-LLM neural networks; goal generation is slow deliberation. A Cognitive Controller reads a bottlenecked subset of state and broadcasts decisions to the other modules (especially talking) for coherence. The authors cite a brain-inspired role for bottlenecked broadcasting decision-makers [verified] — [Project Sid, ar5iv](https://ar5iv.labs.arxiv.org/html/2411.00114)
- PIANO results: 25 agents averaged 17 unique items in 30 min (top agents 30-40). Removing Action Awareness (checking whether actions actually succeeded) reduced progression. In 4-hour, 49-agent runs, unique items saturated near ~320 (about 1/3 of items). Social-perception accuracy correlation 0.65-0.91 with social modules vs 0.59-0.73 ablated. Roles (farmer, miner, guard...) persisted only with social modules. Up to 500 agents ran; >1,000 overwhelmed the server [verified] — [Project Sid](https://ar5iv.labs.arxiv.org/html/2411.00114)
- PIANO stated limitations: no vision/spatial reasoning (hurts navigation and building); no robust innate drives (survival, curiosity); item progression only worked with GPT-4o, not older models; no quantitative coherence metric reported [verified] — [Project Sid](https://ar5iv.labs.arxiv.org/html/2411.00114)
- Talker-Reasoner (Google DeepMind 2024): Talker = System 1 (fast, talks/acts), Reasoner = System 2 (plans, uses tools, updates beliefs). They communicate through memory: Reasoner writes a belief state; Talker reads the latest one and by default does not wait, so it may act on stale beliefs. Failure mode seen: "snap judgements" when users asked for multi-step plans before the Reasoner had updated; fix was making the Talker wait during planning. Evaluation was qualitative only (sleep coaching agent) [verified] — [arXiv 2410.08328](https://arxiv.org/pdf/2410.08328)
- CoALA (Sumers, Yao, Narasimhan, Griffiths 2023): a framework (not a system) that organises language agents like classic cognitive architectures. It has working memory plus long-term episodic, semantic and procedural memory; an action space split into external (grounding) and internal (retrieval, reasoning, learning) actions; and a decision cycle of propose, evaluate, select [known, not re-fetched] — [arXiv 2309.02427](https://arxiv.org/abs/2309.02427)
- Generative Agents (Park et al. 2023): memory stream scored by recency, importance and relevance; periodic "reflection" that summarises memories into higher-level insights; planning. Ablations showed each of observation, planning and reflection contributed to believability [known, not re-fetched] — [arXiv 2304.03442](https://arxiv.org/abs/2304.03442)
- Voyager (Wang et al. 2023), Minecraft: automatic curriculum (LLM proposes next tasks to maximise exploration), skill library of executable code, iterative prompting with environment feedback and self-verification. Reported ~3.3x more unique items and up to 15.3x faster tech-tree milestones than prior SOTA [known, not re-fetched; fetch blocked] — [arXiv 2305.16291](https://arxiv.org/abs/2305.16291)
- Other Minecraft agents in 2025 using cognitive-theory framing: M2PA (multi-memory planning agent "inspired by cognitive theory", ACL Findings 2025), MINDSTORES (memory-informed decision synthesis), and Optimus-3 (dual-router mixture-of-experts with "dual-granularity" reasoning) [verified as existing via search titles only; results not read] — [M2PA](https://preview.aclanthology.org/new-sigs/2025.findings-acl.1191/); [MINDSTORES arXiv 2501.19318](https://arxiv.org/html/2501.19318v4); [Optimus-3 arXiv 2506.10357](https://arxiv.org/pdf/2506.10357)
- LeCun 2022 "A Path Towards Autonomous Machine Intelligence" (proposal): modules = configurator, perception, world model, cost (intrinsic cost that is hard-wired, like the amygdala, plus trainable critic), short-term memory, actor. "Mode 1" is reactive (perception to action directly, no planning); "Mode 2" plans using the world model to minimise cost; repeated Mode-2 behaviour can be distilled into Mode-1 policies. It is a position paper, not a working agent [known, not re-fetched] — [LeCun 2022, OpenReview](https://openreview.net/pdf?id=BZ5a1r-kVsf)
- Hassabis, Kumaran, Summerfield & Botvinick 2017 (Neuron): argue neuroscience is useful as a source of algorithm ideas and as validation, citing experience replay (hippocampus), attention, episodic control, working memory, continual learning. They frame neuroscience as inspiration rather than a strict blueprint [known, not re-fetched] — [Neuron 2017](https://www.cell.com/neuron/fulltext/S0896-6273(17)30509-3)
- Thousand Brains (Numenta, Hawkins): many cortical-column-like "learning modules", each with its own model of objects in reference frames, that vote to reach consensus. Numenta open-sourced the "Monty" implementation (Thousand Brains Project, 2024-2025); results are on object recognition/sensorimotor tasks, not game agents [known, not re-fetched] — [Thousand Brains Project](https://thousandbrains.org/)

### Inferences
- PIANO is the closest prior art to Familiar (Minecraft, fast non-LLM reflexes plus slow LLM goal setting). Stephen should read it in full. Its "Action Awareness" finding (check that actions actually worked, compare expected vs observed) is a cheap, proven win.
- Talker-Reasoner's stale-belief problem will appear in Familiar: Jev acts on goals the LLM set seconds ago. Design rule: version the goal/belief state, and mark certain situations (e.g., multi-step building, trading) as "wait for neocortex."
- The convergent pattern across LeCun (Mode 1/2), Soar (chunking), Talker-Reasoner and PIANO is: fast policy by default; slow planner when needed; slow results distilled into the fast path.

### Gaps
- Found no 2026 paper specifically on brain-inspired game agents with strong measured results; searches surfaced mostly 2024-2025 Minecraft work. Recent work may exist but was not found within the tool budget.
- No public info retrieved on TypeSafe's Jev model (not searched; outside scope).
- Exact MAP numbers not retrieved.

## Active inference / predictive processing as agent design

### Takeaway
In practice, active inference means: the agent keeps a generative model, chooses actions that minimise *expected free energy* (a mix of reaching preferred outcomes and reducing uncertainty), and treats prediction errors as signals to act or update. As of mid-2025 the strongest claim is a VERSES AI preprint saying it scaled to the Habitat robot manipulation benchmark "for the first time". So most prior work was small-scale, and evidence beyond that is thin.

### Cited Findings
- Pezzato, Çatal, Van de Maele, Pitliya, Verbelen (VERSES AI, arXiv 2507.17338, July 2025): hierarchical active inference. A high-level model picks discrete skills and a whole-body active inference controller executes them. No offline training, online adaptation and failure recovery. Tested on three long-horizon Habitat mobile-manipulation tasks, claiming to beat "state-of-the-art baselines" and "demonstrating for the first time that active inference can scale to the complexity of modern robotics benchmarks" [verified, abstract only; numbers and baseline identities not retrieved] — [arXiv 2507.17338](https://arxiv.org/abs/2507.17338)
- The "first time" claim implies earlier active inference robotics was limited to simpler setups; a survey (Lanillos et al. 2021) lists challenges including scaling generative models and learning them from data [known, not re-fetched] — [Active Inference in Robotics and Artificial Agents: Survey and Challenges](https://ml.paperswithcode.com/paper/active-inference-in-robotics-and-artificial)

### Inferences
- The practical, cheap version for Familiar: use prediction error as an attention/escalation signal. If the reflex/instinct layers' expected outcome (block breaks, mob stays away, path stays clear) differs a lot from what happens, escalate to the LLM. This matches PIANO's Action Awareness gains without adopting full free-energy math.
- VERSES is a company commercialising active inference, so its "first time"/beats-SOTA claims should be read as vendor claims until independently reproduced.

### Gaps
- No independently replicated active-inference results in complex video games were found.

## Intrinsic motivation and curiosity: dopamine/novelty mapping and usefulness for open-ended agents

### Takeaway
Curiosity signals (prediction error as in ICM, count-based novelty, learning progress as in Oudeyer's work) clearly help RL agents explore when rewards are rare. In LLM-era open-ended agents the "curiosity" role is usually played by an LLM judging what is interesting or what to try next (Voyager's curriculum, OMNI/OMNI-EPIC). Project Sid explicitly lists the lack of innate drives like curiosity and survival as a limitation.

### Cited Findings
- Pathak et al. 2017 ICM: intrinsic reward = error of a learned forward model predicting the next state's features (in a learned feature space that ignores things the agent can't affect). It enabled exploration in VizDoom and Super Mario Bros with sparse or no extrinsic reward [known, not re-fetched] — [arXiv 1705.05363](https://arxiv.org/abs/1705.05363)
- Oudeyer & Kaplan: intrinsic motivation typologies; "learning progress" (improvement in prediction) as a drive that avoids getting stuck on unlearnable noise, linked to dopamine novelty/reward-prediction signals [known, not re-fetched] — [Oudeyer & Kaplan 2007, Frontiers in Neurorobotics](https://www.frontiersin.org/articles/10.3389/neuro.12.006.2007/full)
- OMNI-EPIC (Faldor, Zhang, Cully, Clune; ICLR 2025): uses foundation models as a "model of human notions of interestingness" to pick what tasks are worth doing next, and writes new environments in code, aiming at endless open-ended task generation [verified as published at ICLR 2025 via search listing; details known, not re-fetched] — [ICLR 2025 listing](https://mlanthology.org/iclr/2025/faldor2025iclr-omniepic); [arXiv 2405.15568](https://arxiv.org/html/2405.15568v3)
- Project Sid lists "no robust innate drives such as survival, curiosity, or community" as a key limitation [verified] — [Project Sid](https://ar5iv.labs.arxiv.org/html/2411.00114)
- Voyager's automatic curriculum (LLM proposes the next task to maximise exploration) is credited with its gains over baselines [known, not re-fetched] — [arXiv 2305.16291](https://arxiv.org/abs/2305.16291)

### Inferences
- For Familiar the "limbic" layer is better thought of as a drive system: a few numeric needs (hunger, safety, tool durability, novelty/learning progress) whose levels set saliences for the selector and prompt the LLM. This addresses the exact gap PIANO named.
- Pure prediction-error curiosity has a known "noisy TV" problem (agents fixate on unpredictable noise); learning-progress or count-based novelty is safer for a Minecraft world with random mobs/weather.

### Gaps
- Empowerment and count-based methods (Bellemare 2016) not looked up this session.
- No direct measurement found of curiosity drives improving LLM-based Minecraft agents specifically.

## Critiques: where the brain analogy breaks, and inspiration vs blueprint

### Takeaway
The brain is not a clean three-layer stack: basal ganglia loops connect with all of cortex, cortex itself does fast automatic processing, and skills move from deliberate to automatic within the same circuits. Builders of brain models (GPR authors) judge them by usefulness, not faithfulness. Successful LLM agents copy functional roles and timing ideas, not anatomy.

### Cited Findings
- GPR authors: their basal ganglia model was "flawed from the start", is valued for usefulness rather than being "right", and left parts of the real circuit unexplained [verified] — [arXiv 2104.14364](https://arxiv.org/pdf/2104.14364)
- ACT-R models "productions" as cortex to basal ganglia to cortex loops, i.e., the selector sits *inside* a loop with cortex rather than as a separate lower layer [verified] — [Wikipedia: ACT-R](https://en.wikipedia.org/wiki/ACT-R)
- Spaun was hard-wired and could not learn new tasks, a reminder that brain-faithful structure did not by itself provide brain-like adaptability [verified] — [Popular Science](https://www.popsci.com/science/article/2012-11/meet-spaun-first-computer-model-complex-brain-behavior/)
- Talker-Reasoner shows that splitting "fast vs slow" creates new failure modes (stale beliefs, snap judgements) not present in either half alone [verified] — [arXiv 2410.08328](https://arxiv.org/pdf/2410.08328)
- Lake, Ullman, Tenenbaum & Gershman 2017 ("Building machines that learn and think like people") argue for borrowing cognitive ingredients (intuitive physics/psychology, compositionality, learning-to-learn) rather than neural details; Marcus has repeatedly argued LLMs lack reliable reasoning and world models, so calling an LLM a "neocortex" overstates it [known, not re-fetched] — [Lake et al. 2017, BBS](https://arxiv.org/abs/1604.00289); [Marcus 2020, "The Next Decade in AI"](https://arxiv.org/abs/2002.06177)
- Hassabis et al. 2017 frame neuroscience as a source of inspiration and validation, not a blueprint to copy [known, not re-fetched] — [Neuron 2017](https://www.cell.com/neuron/fulltext/S0896-6273(17)30509-3)

### Inferences
- Specific ways Stephen's naming may mislead:
  1. "Brainstem = rules" is fine, but in brains reflexes are *modulated* top-down (you can suppress flinching). Give the higher layers a way to inhibit/override reflexes (as in subsumption and GPR disinhibition), not only the other way round.
  2. "Instinct = basal ganglia/limbic" mixes two roles: *selection* (basal ganglia) and *drives/values* (limbic/hypothalamus). Splitting them makes the design clearer and easier to test.
  3. "Neocortex = LLM" hides that cortex is also where fast perception and practised skills live. Practised behaviours should migrate *down* (chunking/distillation into rules or Jev examples), as in Soar and LeCun's Mode 2 to Mode 1.
  4. Brains use one shared state plus a serial bottleneck (LIDA broadcast, ACT-R one production per cycle, PIANO controller). Without a single place that resolves conflicts, three layers can issue contradictory actions.
- Practical checklist for Familiar drawn from the above: (a) run layers at different rates (reflex every tick ~50 ms; selector ~200-400 ms; LLM every few seconds or on events); (b) LLM sets goals/saliences, never drives motors directly (Gat); (c) one arbiter with hysteresis picks the action (GPR); (d) check results against predictions and escalate on surprise (Action Awareness, active inference); (e) cache LLM solutions back into fast layers (Soar chunking); (f) add explicit drives (PIANO's named gap); (g) measure: ablate each layer like PIANO did to show each one earns its place.

### Gaps
- No direct quotes retrieved from Brooks, Laird or Anderson on "inspiration vs blueprint"; the stance is inferred from the GPR authors' look-back and Hassabis et al.
- No 2025-2026 critique pieces specifically on "LLM as neocortex" found within budget.
