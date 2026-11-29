# Action Selection, Habits, and Habit vs Goal-Directed Arbitration in the Brain (as of Nov 2026)

Scope note: written for the "Familiar" Minecraft agent design (Jev "instinct" skill picker giving probabilities and confidence, rule-based "Arbiter" with inertia/dwell time, LLM "neocortex" setting goals every 30-60 s). Sources marked [fetched] were read in this session. Sources marked [not fetched] are the canonical paper links; their claims reflect the well-established literature but were not re-verified in this session, so the report writer should word them carefully.

## 1. The basal ganglia as an action-selection device (disinhibition, go / no-go / hyperdirect, winner-take-all, avoiding dithering)

### Takeaway
The basal ganglia (BG) act as a central "switchboard" that keeps every possible action on hold by default (constant inhibition) and releases only the winner. Persistence (hysteresis) comes from a positive feedback loop through thalamus and cortex that boosts whichever action is currently running, so a rival must be clearly stronger to take over; the subthalamic "hyperdirect" pathway adds a global "wait" signal when options are close.

### Cited Findings
- Redgrave, Prescott & Gurney (1999, Neuroscience) frame the BG as "a vertebrate solution to the selection problem": many brain systems compete for the same body, and a central selector is cheaper than every system negotiating with every other system. [Paper record](https://eprints.whiterose.ac.uk/107033/) [not fetched; full PDF was blocked]
- Mechanism (as summarized by the same group in 2024): selection works by removing constant ("tonic") inhibition from the chosen action while keeping rival actions inhibited. Input "salience" (urgency/strength of each action's bid) is the common currency for comparing options. — [Prescott et al. 2024, Biomimetics 9(3):139](https://eprints.whiterose.ac.uk/210158/1/biomimetics-09-00139-v2.pdf) [fetched]
- Go pathway: striatal D1 neurons project directly to the output nuclei (GPi/SNr) and suppress them, which releases the chosen action. No-go pathway: D2 neurons go through GPe and STN; net effect is to increase output inhibition (suppress actions). STN gives diffuse (broad) excitation of the outputs; GPe tunes the contrast between focused "release this one" and broad "hold everything". — [Prescott et al. 2024](https://eprints.whiterose.ac.uk/210158/1/biomimetics-09-00139-v2.pdf) [fetched]
- Four requirements a good selector must meet (Prescott/Gurney/Redgrave): pick the most salient option, express only one program at a time, switch cleanly, and keep the current action going through hysteresis. — [Prescott et al. 2024](https://eprints.whiterose.ac.uk/210158/1/biomimetics-09-00139-v2.pdf) [fetched]
- Hysteresis number: in the non-embodied model, a challenger sometimes needed up to 176% of the incumbent's salience to win. Hysteresis peaked at intermediate dopamine levels and fell at both extremes. — [Prescott et al. 2024](https://eprints.whiterose.ac.uk/210158/1/biomimetics-09-00139-v2.pdf) [fetched]
- Persistence comes from the BG-thalamo-cortical loop: the positive feedback loop reinforces the salience of the currently selected action. A separate "control" circuit (BGII in the GPR model) is needed to stop that feedback from locking the agent into one action forever. — [Girard et al., robot survival task](https://eprints.whiterose.ac.uk/107036/1/Girard_et_al.pdf) [fetched]
- Hyperdirect pathway / "hold your horses": Frank (2006, Neural Networks) modelled cortex -> STN as a global, temporary "NoGo" signal that rises when several actions are similarly attractive (high conflict), buying time so the better option can win. — [ModelDB entry for Frank 2006 model](https://modeldb.science/97972) [not fetched]
- Clinical test: Frank et al. (2007, Science) found that Parkinson's patients with STN deep brain stimulation responded impulsively fast on high-conflict choices (they lost the "slow down when unsure" effect), while medication affected learning but not this. — [ScienceDaily 2007 coverage](https://sciencedaily.com/releases/2007/10/071025143321.htm) [not fetched]

### Inferences
- The BG design is "default deny": every skill is suppressed unless released. For Familiar, the Arbiter should treat "keep doing current skill" as the default and require a challenger to beat the incumbent by a margin (the 176% figure suggests margins can be large, i.e. a multiplicative bonus of roughly 1.2x to 1.8x on the incumbent, tunable).
- Hysteresis should be a boost on the running skill's score (positive feedback), not only a fixed dwell timer. A dwell timer blocks everything, including emergencies; a score bonus lets a truly urgent rival (e.g., flee at low health) still win.
- The hyperdirect "hold your horses" idea maps onto: when Jev's top two probabilities are close (low margin/high conflict), raise the switching threshold or briefly keep the current skill instead of jumping.
- The need for a "control" circuit means the persistence bonus must decay or be capped, or the agent will never switch (e.g., mining forever while starving).

### Gaps
- Could not fetch the original 1999 paper (PMC/hosting blocked), so exact firing-rate numbers for GPi/SNr were not verified. Commonly quoted tonic rates are tens of Hz, but not verified here.
- Did not fetch Frank 2006 full text; the quantitative effect sizes of the DBS study are not included.

## 2. Dopamine: reward prediction error, vigor, and newer views (distributional RL, action prediction errors, novelty)

### Takeaway
Classic view: dopamine bursts signal "better than expected" and dips signal "worse than expected" (reward prediction error, RPE), which teaches the go/no-go pathways which actions pay off. Newer work (2020-2025) adds that different dopamine neurons encode a whole distribution of possible rewards, and that a separate dopamine signal in the tail of the striatum teaches "repeat what you did" regardless of reward, which looks like the substrate of habits.

### Cited Findings
- Schultz, Dayan & Montague (1997, Science 275:1593): dopamine neurons fire to unexpected rewards; after learning, the response moves to the predictive cue; if a predicted reward is omitted, firing dips at the expected time. This matches the temporal-difference (TD) error of reinforcement learning. — [Science DOI 10.1126/science.275.5306.1593](https://www.science.org/doi/10.1126/science.275.5306.1593) [not fetched]
- Tonic dopamine level shapes how selective the BG is: raising it increases D1 (go), reduces D2 (no-go), lowers output inhibition, and makes selection "promiscuous" (several channels partly released). In the Khepera robot, low dopamine gave slowed or absent movement and premature stopping; high dopamine gave distortion, failed grasps and frequent switching. Integrated foraging plus avoidance was reliable only at a middle band (λ about 0.20-0.28, tested range 0.03-0.46, 116 trials). — [Prescott et al. 2024](https://eprints.whiterose.ac.uk/210158/1/biomimetics-09-00139-v2.pdf) [fetched]
- At high dopamine (λ 0.40-0.43) the standard model averaged about 21 behaviour bouts per sequence vs about 9 with a winner-take-all filter, i.e. leakage from losing actions causes dithering. — [Prescott et al. 2024](https://eprints.whiterose.ac.uk/210158/1/biomimetics-09-00139-v2.pdf) [fetched]
- Distributional RL (Dabney et al., 2020, Nature): individual dopamine neurons differ in how strongly they react to positive vs negative surprises ("optimistic" vs "pessimistic" cells), so together they encode the full distribution of possible rewards, not just the average, as in distributional RL algorithms from AI. — [Uchida lab publication page](https://uchidalab.hsites.harvard.edu/publications/distributional-code-value-dopamine-based-reinforcement-learning) [not fetched]
- Action prediction error (Greenstreet ... Stephenson-Jones, Nature 643:1333-1342, July 2025): movement-related dopamine in the tail of the striatum carries a "value-free" teaching signal that reinforces repeated stimulus-action pairs regardless of reward. APE alone cannot drive reward-guided learning but, combined with RPE circuitry, stabilises learned associations. — [IDEAS/RePEc abstract](https://ideas.repec.org/a/nat/nature/v643y2025i8074d10.1038_s41586-025-09008-9.html) [fetched]
- In that study, mice with tail-of-striatum lesions learned normally up to about 60-70% performance, then improved only linearly while controls jumped to expert level; silencing the region in expert mice severely disrupted performance. Interpretation by the authors: RPE drives early value learning, then control hands over to APE to store the stable habit. — [ScienceDaily, May 2025](https://www.sciencedaily.com/releases/2025/05/250514111059.htm) [fetched]

### Inferences
- Two training signals for the skill picker: (a) "did this skill pay off?" (RPE-like, e.g., health/food/ore gained vs expected) and (b) "how often did I pick this skill in this situation?" (APE-like frequency count). A habit prior can be just a context-conditioned frequency table that blends into Jev's probabilities, independent of reward.
- A global "dopamine" knob that scales how selective the Arbiter is (softmax temperature or how much non-winners leak) gives a sensible mood control: too low = lethargic, too high = jittery switching. Tune for the middle band.
- Distributional value suggests keeping a spread, not just a mean, for skill outcomes (e.g., "mining at night: usually fine, sometimes death"), so a risk-averse arbiter can avoid skills with bad tails.

### Gaps
- Did not retrieve 2022-2026 work on dopamine and novelty/salience (e.g., tail-of-striatum threat/novelty signals) or the ANCCR "retrospective causal" challenge to RPE (Jeong et al. 2022); flag as an open debate not covered here.
- Tonic dopamine and vigor (Niv et al. 2007, opportunity cost of time) not fetched.

## 3. Habit vs goal-directed control and how the brain arbitrates

### Takeaway
Leading models say the brain runs a fast "cached" habit system and a slow "planning" system in parallel, and gives control to whichever is more reliable right now (Daw 2005; Lee 2014), or whichever gives the best accuracy per unit of time (Keramati 2011). But clean, overtraining-induced habits are hard to reproduce in healthy humans, so "habit" in people is less tidy than in rats.

### Cited Findings
- Animal basis: in rats, extended training makes lever-pressing persist even after the food reward is devalued (made unwanted), which is the operational test of habit (Dickinson's devaluation logic). — [de Wit et al. 2018, background](https://pmc.ncbi.nlm.nih.gov/articles/PMC6033090/) [fetched]
- Daw, Niv & Dayan (2005, Nature Neuroscience): two controllers, a prefrontal "tree search" (model-based) and a dorsolateral striatal "cache" (model-free). Each keeps an uncertainty (posterior variance) on its value estimates; behaviour follows whichever controller is more certain, then a softmax picks the action. — [Daw et al. 2005 PDF](https://sites.socsci.uci.edu/~lpearl/courses/readings/DawEtAl2005.pdf) [fetched]
- Why habits win with practice (Daw 2005): planning accumulates "computational noise" with each search step, while the cache just recalls values. Early on, planning is more certain because new experience updates all values immediately; after much training, the cache becomes more certain for actions far from the reward (e.g., the lever press), but planning stays in charge for actions close to reward. With two actions and two outcomes, experience is spread thinner, planning keeps its edge, and behaviour stays goal-directed. — [Daw et al. 2005 PDF](https://sites.socsci.uci.edu/~lpearl/courses/readings/DawEtAl2005.pdf) [fetched]
- The 2005 model reproduces qualitative patterns only and assumes the two systems are strictly separate. — [Daw et al. 2005 PDF](https://sites.socsci.uci.edu/~lpearl/courses/readings/DawEtAl2005.pdf) [fetched]
- Lee, Shimojo & O'Doherty (2014, Neuron): an arbitrator allocates control by the reliability of each system's predictions; inferior lateral prefrontal and frontopolar cortex encode both reliability signals and their comparison; their connectivity with model-free valuation areas drops as model-based control increases, suggesting arbitration works by turning down the habit system's influence. — [Caltech record](https://authors.library.caltech.edu/43734) [fetched]
- Controversy: de Wit et al. (2018, J Exp Psych: General) ran five attempts (n = 43 to 74 each) to induce habits in healthy humans by extended training (e.g., 32 vs 160 repetitions; 1 vs 3 days), including two replications of Tricomi et al. (2009). All five failed: people still reduced responding for devalued outcomes, and Bayes factors were anecdotal to moderately in favour of no effect. The authors suggest devaluation may be insensitive to training length in humans, and that "habit" findings in compulsive disorders may reflect weak goal-directed control rather than strong habits. — [de Wit et al. 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6033090/) [fetched]

### Inferences
- Familiar's split (Jev instinct + LLM neocortex) mirrors cache vs tree search. Arbitration rule to copy: trust Jev when its recent predictions have been reliable in this kind of situation (low recent "surprise" between expected and actual skill outcome); escalate to the LLM (or a faster LLM call than the 30-60 s cycle) when reliability drops, the situation is novel, or stakes are high.
- Keramati's rule gives a simple cost test: call the LLM only if (expected improvement in decision) > (cost of waiting x current value of time). In combat, waiting is expensive, so use instinct; when safe and idle, thinking is cheap.
- Lee 2014 suggests the planner should modulate the habit system (bias Jev's options or the Arbiter's weights) rather than replace it outright. This matches the LLM "setting goals" that then reshape instinct scores.
- Given de Wit 2018, do not rely on "overtraining automatically makes a habit" as a design principle; make habit strength an explicit, tunable variable.

### Gaps
- No fetched source for dorsolateral (habit) vs dorsomedial (goal-directed) striatum lesion results (Yin & Knowlton 2004-2006); widely cited but not verified here.
- Keramati, Dezfouli & Piray 2011 (PLoS Comput Biol, "speed/accuracy trade-off": deliberate only when the expected gain in choice quality beats the cost of time, valued at the average reward rate) is described from prior knowledge only; no source was retrieved, so treat as unverified. Dolan & Dayan 2013 (Neuron) also not fetched.
- No 2022-2026 review on arbitration fetched; the field's current consensus beyond these models is not verified here.

## 4. Evidence accumulation: drift diffusion, race models, urgency, confidence

### Takeaway
Decisions are modelled as noisy evidence piling up until it hits a threshold; a higher threshold means slower but more accurate choices. An "urgency" signal that grows with time (equivalent to a lowering threshold) would make the system commit when time runs out, but how often the brain really uses collapsing thresholds is disputed.

### Cited Findings
- Hawkins, Forstmann, Wagenmakers, Ratcliff & Brown (2015, J Neurosci 35:2476): across human and monkey data in three paradigms, model comparison overall favoured the standard fixed-threshold diffusion model over collapsing thresholds/urgency; which one wins depends on the procedure (e.g., amount of practice). They caution that some earlier evidence for collapsing bounds is doubtful. — [PubMed 25673842](https://pubmed.ncbi.nlm.nih.gov/25673842/) [fetched]
- Urgency-gating (Cisek, Thura and colleagues) proposes evidence is low-pass filtered and multiplied by a rising urgency signal, so the agent commits sooner as time passes. — [Urgency gating review (Bohrium listing)](https://www.bohrium.com/paper-details/decision-making-by-urgency-gating-theory-and-experimental-support/813280021530542081-8768) [not fetched]
- The STN "hold your horses" signal is in effect a temporary raise of the decision threshold when options conflict (links Section 1 to this one). — [ModelDB Frank 2006](https://modeldb.science/97972) [not fetched]

### Inferences
- Concrete Arbiter rule: switch to the challenger skill when (challenger score − incumbent score) accumulated over a few ticks exceeds a threshold; lower the threshold as (a) the incumbent's dwell time grows or (b) danger rises; raise it when the top-two margin is small (conflict). This replaces a hard dwell timer with "commit when confident enough, or when time runs out".
- Accumulating over ticks also smooths noisy per-tick probabilities from Jev, which is how the brain avoids reacting to single noisy samples.
- Confidence can be read as the distance of the accumulated evidence from the threshold; Jev's confidence output can set the starting point or speed of accumulation.

### Gaps
- Did not fetch Gold & Shadlen 2007 or Ratcliff diffusion primers; no numbers for LIP ramping or typical drift/threshold parameters.
- Did not verify the Kiani & Shadlen 2009 confidence-from-accumulator results.

## 5. Exploration vs exploitation, boredom and novelty

### Takeaway
Humans explore in two ways: "directed" (seek options you know least about, an information bonus) and "random" (add noise to choices), and both increase when there is more future time to benefit from what is learned (Wilson et al. 2014).

### Cited Findings
- Wilson, Geana, White, Ludvig & Cohen (2014, J Exp Psych: General), "Humans use directed and random exploration to solve the explore-exploit dilemma": using a "horizon task" (a short vs long series of future choices), people showed both an information bonus for less-known options and more choice noise when the horizon was longer. — [Princeton record](https://collaborate.princeton.edu/en/publications/humans-use-directed-and-random-exploration-to-solve-the-explore-e/) [not fetched]

### Inferences
- For Familiar: add a small bonus to skills (or locations) not tried recently in this context (directed exploration), and add softmax noise that grows when the agent is safe and has time (random exploration). Shrink both when in danger or when the LLM goal has a deadline.
- "Boredom" can be modelled as a slowly rising penalty on the current skill's score when its reward rate falls below the agent's average, which also pairs with the persistence-decay from Section 1.

### Gaps
- Exact effect sizes (horizon 1 vs 6 information-bonus values) not retrieved.
- No fetched source on boredom/novelty-driven switching in humans or on dopamine novelty signals.

## 6. Response inhibition and stopping

### Takeaway
Stopping an ongoing action is modelled as a race between a "go" process and a "stop" process; the fast global brake is thought to run through the hyperdirect cortex-to-STN route. Details were not verified in this session.

### Cited Findings
- STN provides diffuse excitation of BG outputs, i.e. a broad "suppress everything" lever, which is the anatomical basis for a global brake. — [Prescott et al. 2024](https://eprints.whiterose.ac.uk/210158/1/biomimetics-09-00139-v2.pdf) [fetched]
- Hyperdirect cortex -> STN as a global NoGo when conflict or caution is needed. — [ModelDB Frank 2006](https://modeldb.science/97972) [not fetched]

### Inferences
- Give the Arbiter an "interrupt" channel that bypasses dwell time and persistence: a hard stop on the current skill (e.g., lava ahead, health below X), followed by a fresh selection. Keep it separate from normal scoring, the way the brain keeps a dedicated fast brake.

### Gaps
- No fetched source on the stop-signal task, stop-signal reaction time (often reported around 200-250 ms, unverified here), Logan & Cowan race model, or right inferior frontal cortex (Aron, Robbins & Poldrack). The report writer should treat these as unverified.

## 7. Basal-ganglia models copied into robots and AI

### Takeaway
The Gurney-Prescott-Redgrave (GPR) BG model has been run on real robots; compared with plain winner-take-all, it gives longer, steadier behaviour bouts, avoids oscillation between close options, and kept a survival robot better charged.

### Cited Findings
- Girard et al.: a Lego Mindstorms robot had to survive by balancing two resources using actions like ReloadOnDark, ReloadOnBright, Wander, AvoidObstacles (later Groom and Rest). GPR (9 runs) vs WTA (10 runs): all survived over an hour; median resource levels were similar, but GPR kept stored energy above 95% of max about 25% of the time vs under 13% for WTA, with longer bouts and fewer switches. — [Girard et al.](https://eprints.whiterose.ac.uk/107036/1/Girard_et_al.pdf) [fetched]
- When two actions (ingest vs groom) had close saliences, WTA inevitably oscillated (dithered); GPR could be tuned to persist or to switch fast. In an energy-saving test (GPR 5 runs, WTA 6), GPR's Rest bouts were much longer and it reached higher median stored energy (0.937 vs 0.81) while extracting less. GPR also showed "priming": salience of an approaching option rose early, so it responded faster on arrival. — [Girard et al.](https://eprints.whiterose.ac.uk/107036/1/Girard_et_al.pdf) [fetched]
- Prescott et al. (2006) embedded the extended BG model (with thalamic feedback) in a Khepera robot doing rat-like foraging; five action subsystems (cylinder-seek, wall-seek, wall-follow, cylinder-pickup, cylinder-deposit) driven by fear and hunger motivations. Robot behaviour was better than the disembodied analysis predicted, because the robot's own actions shape its later inputs. Residual activity in losers can disrupt the winner, so a WTA gate on the output helps. — [Prescott et al. 2024](https://eprints.whiterose.ac.uk/210158/1/biomimetics-09-00139-v2.pdf) [fetched]

### Inferences
- These robot tasks are nearly identical to Familiar's miner (eat/rest/mine/flee driven by hunger and fear). A minimal copy: per-skill salience = Jev probability x motivation weight; add an incumbent bonus (thalamic feedback) that decays; require a margin to switch; take a hard argmax at the output so only one skill runs (avoid leakage).
- The GPR results suggest measuring Arbiter quality not just by survival but by bout length, switch rate, and how often resources sit near full.

### Gaps
- Did not find game-industry (commercial game AI) uses of BG-style selectors; utility AI with hysteresis is the closest practice but was not researched here.
- No 2022-2026 BG-inspired robotics beyond the 2024 Prescott paper was retrieved.
