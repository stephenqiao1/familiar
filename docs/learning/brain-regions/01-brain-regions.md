# Brain Regions for Familiar

Nov 11, 2026 · @Stephen Qiao

A reference of the brain's main regions, what each does in decision-making, and which part of a Familiar bot could model it.

## At a glance

The brain splits decision-making into five jobs, each running at its own speed. Every region below becomes one module in a Familiar bot. The MVP already covers six of them.

![brain regions grouped by job · 15 regions, 5 groups](images/01-brain-regions-01.png)

*brain regions grouped by job · 15 regions, 5 groups*

Read each row as one job. The top runs slowest and plans; the bottom runs every tick and acts. The middle rows choose, feel and sense in between. "Cortex fast guess" is not a single brain region: it stands for the cortex's quick sense of which actions fit, which is the role Jev plays.

## Spinal cord and brainstem

The oldest, fastest layer. It keeps the body alive and reacts before the rest of the brain has finished noticing.

![Side view of the brain with the brainstem and superior colliculus highlighted](images/01-brain-regions-02.png)

**Spinal cord**

- Runs reflexes without the brain: pull your hand off a hot stove, catch yourself when you stumble.
- Fastest stretch reflex is about 20 ms (measured in monkeys). It ignores goals.
- A second, goal-aware wave about 40 to 70 ms later comes back down from motor cortex. So even reflexes get tuned from above.

**Brainstem** (medulla, pons, midbrain)

- Runs breathing, heart rate, balance and the startle response.
- **Superior colliculus** (in the midbrain): a fast, rough detector that turns your eyes and head toward sudden movement.
- **Periaqueductal gray**: triggers freeze, flight or fight.
- Home of most of the brain's "global dial" chemicals (see Neuromodulator systems).

**For Familiar:** the reflex layer.

- *Hard reflexes*: lava, drowning, falling. Never overruled.
- *Soft reflexes*: flee, duck, turn toward a sound. Their thresholds are set by layers above, so a brave bot and a timid bot react differently to the same zombie.
- A fast "something moved" detector that wakes the bot up before the slower layers have looked properly.

## Cerebellum

The "little brain" at the back. It predicts what your own movements will do and corrects them when reality doesn't match.

![Side view of the brain with the cerebellum highlighted at the lower back](images/01-brain-regions-03.png)

- Holds a **forward model**: given the command "reach for the cup", it predicts where the hand will end up, before it gets there.
- Compares that prediction with what actually happens. The mismatch is a **prediction error**, used to fix the movement mid-way and to learn.
- Handles timing and smoothness. Damage makes movements clumsy and badly timed, not absent.
- Disrupting it leaves the brain's estimate of hand position about 130 ms out of date.

**For Familiar:** a *prediction checker* module, which Familiar doesn't have yet.

- Each skill states what it expects ("after 3 s I'll be 2 blocks closer", "the block will break").
- Every tick, compare expected with actual.
- Small error: the skill fixes it itself. Medium: Jev re-picks. Large or repeated: wake the planner.
- This is the clean fix for loops like the flee/attack flip-flop, where the bot never noticed its attack wasn't working.

## Thalamus and hypothalamus

Two small regions in the middle of the brain. One controls what information gets through; the other controls what the body needs.

![Side and front views of the brain with the thalamus and hypothalamus highlighted in the centre](images/01-brain-regions-04.png)

**Thalamus: the gatekeeper**

- Almost every sense (except smell) passes through it on the way to the cortex.
- It decides how strongly each signal gets through, based on attention and alertness. It's also the exit gate the basal ganglia open to release an action.
- Cortex and thalamus talk in a constant loop. Some inputs carry the actual content ("drivers"); others only turn the volume up or down ("modulators").

**Hypothalamus: the needs controller**

- Tracks hunger, thirst, temperature, tiredness and stress hormones.
- Turns those into *drives*: urges that push behaviour toward food, rest or safety.
- Works mostly by **prediction**, not just reaction: the body gets ready for needs before they become urgent (called *allostasis*).

**For Familiar:**

- *Thalamus* → an **attention filter** in the state encoder. It decides which nearby things are worth sending to Jev and the planner. Most of the 2 KB state limit is spent here.
- *Hypothalamus* → a **drives module**. It keeps hunger, fatigue, safety and (later) social need as numbers from 0 to 1, forecasts them ahead ("food will run out by nightfall"), and passes urgency weights to the Arbiter.

## Limbic system

A ring of regions that gives experiences emotional weight and turns them into memories. "Limbic system" is a loose grouping, not one region.

![Three brain views highlighting the cingulate cortex, amygdala, hippocampus and insula](images/01-brain-regions-05.png)

**Amygdala: threat and importance detector**

- Flags things as dangerous or important, fast. It responds to fearful faces in under 100 ms.
- Raises alertness and makes memories of scary events stronger.
- Contested: the idea of a clean "fast fear shortcut" from the eyes straight to the amygdala is proven in rats but only partly in humans.

**Hippocampus: memory of events and places**

- Records *episodes*: what happened, where and when.
- Builds a map of space. Some cells fire only in a specific place.
- During sleep it replays the day's events, which moves important ones into long-term memory and lets the rest fade.
- It also "replays forward" to imagine routes before taking them.

**Anterior cingulate cortex (ACC): the conflict monitor**

- Notices when two responses compete or when something is going wrong.
- Decides whether effortful thinking is worth the cost. If so, it calls in the prefrontal cortex.

**Insula: the body-feeling sensor**

- Senses the body's inner state (heartbeat, gut, pain, disgust) and turns it into feelings.

**For Familiar:**

- *Amygdala* → an **emotion/threat module**: a few numbers (fear, anger, calm) set by simple rules. Strong fear works as an interrupt that pauses the plan.
- *Hippocampus* → **episodic memory + world map**. An event log weighted by how surprising or emotional each event was, and known places. Use the Minecraft bed as "sleep": run a consolidation pass that keeps important memories and drops the rest.
- *ACC* → an **escalation monitor**. When Jev's top choices stay tied, confidence stays low, or the prediction checker keeps firing, it wakes the planner, with a cooldown.
- *Insula* → part of the drives module. It reads health, hunger and damage as "how the body feels".

## Basal ganglia

A group of deep nuclei that pick **one** action out of many and learn which actions pay off. This is the brain's action selector.

![Front and top views of the brain with the caudate, putamen, globus pallidus and thalamus highlighted](images/01-brain-regions-06.png)

**How selection works**

- Every possible action is **held back by default**.
- The basal ganglia release only the winner, by lifting the brake on it (*disinhibition*).
- **"Go" pathway** (direct): pushes an action forward.
- **"No-go" pathway** (indirect): holds competing actions back.
- **Emergency brake** (hyperdirect, through the subthalamic nucleus): when two options are close, it pauses everything for a moment so the brain doesn't commit too early. Researchers nicknamed it "hold your horses".
- **Persistence**: a feedback loop boosts whichever action is already running. In one model, a rival needed up to 1.76x the current action's strength to take over. Without this, actions flip-flop.

**How habits form**

- The *striatum* (the input part) learns from dopamine which actions led to good outcomes.
- With lots of practice, control shifts from a "thinking" area to a "habit" area. Habits are fast but keep running even when the reward is gone.
- Who's in charge, habit or thinking? Whichever is more reliable right now. Thinking wins early; habit wins after lots of practice.
- Caution: clean "overtraining creates a habit" results come mainly from rats. Five human attempts to repeat them failed.

**For Familiar:** this is the **Arbiter**, not Jev.

- Jev proposes options with probabilities, like the cortex sending candidate actions to the striatum.
- The Arbiter holds every skill back by default, releases one, gives the running skill a bonus, and requires a clear margin to switch.
- Add a "hold" rule: when Jev's top two choices are within a small margin, wait one more tick before switching.
- Add a habit score: "how often did I succeed with this skill in this kind of situation". Use it alongside Jev's answer, and favour it more as it proves reliable.

## Neuromodulator systems

A few small clusters of cells, mostly in the brainstem, that spray chemicals across huge areas of the brain. They don't carry specific messages. They turn global dials that change how every other region behaves.

![Side view of the brain marking where dopamine, serotonin, noradrenaline and acetylcholine are made](images/01-brain-regions-07.png)

| Chemical | Made in | Rough job (simplified) | Dial it turns |
| --- | --- | --- | --- |
| Dopamine | VTA and substantia nigra (midbrain) | "Better or worse than expected?" Also energy and urgency | How fast to learn; how eager to act |
| Noradrenaline | Locus coeruleus (brainstem) | Alertness, surprise, "reset and look around" | Focus vs scanning; panic at high levels |
| Serotonin | Raphe nuclei (brainstem) | Patience, waiting for later rewards, handling bad outcomes | How far ahead to value rewards |
| Acetylcholine | Basal forebrain | Attention and expected uncertainty | Trust new senses vs old beliefs |

One influential theory (Doya 2002) maps them onto learning-system settings: dopamine = reward error, serotonin = how much to value the future, noradrenaline = how random to be, acetylcholine = learning speed. It's a useful framing, but the real chemistry is messier, and each chemical does several jobs.

Stress follows an inverted U: a little noradrenaline sharpens thinking, too much hurts the prefrontal cortex and hands control to habits and the amygdala.

**For Familiar:** a small **global dials** object every module can read.

- *dopamine*: last outcome vs expectation. Drives habit learning and "eagerness".
- *arousal* (noradrenaline): rises with threats and surprise. High arousal shortens the tick interval, narrows attention and, at extremes, hands control to reflexes and the Arbiter only, without waiting for the planner.
- *patience* (serotonin): how much future rewards count, so it trades off "keep going now" against "go home before dark".
- *focus* (acetylcholine): how much to trust new observations vs memory.
- Personality can set each dial's resting level, so bots differ in temperament.

## Cerebral cortex

The wrinkled outer layer, split into four lobes. It isn't only "slow thinking": much of it handles fast senses and movement.

![Outer and inner views of the left half of the brain with the four lobes and insula coloured](images/01-brain-regions-08.png)

![The same two views with the key frontal areas, motor cortex and Wernicke's area coloured](images/01-brain-regions-09.png)

### Frontal lobe

**Prefrontal cortex (PFC)**: the front, behind the forehead. Holds goals and steers other regions by *biasing* them rather than commanding them directly. Its main parts:

| Part | Job | Familiar module |
| --- | --- | --- |
| Dorsolateral PFC | Working memory (about 4 items) and planning | **Planner** (the LLM): goal + 3 to 5 sub-goals |
| Frontopolar cortex | The longest-range goals, juggling a main goal while doing a side task | Planner: long-term goal stack |
| Ventromedial PFC / orbitofrontal cortex | Puts a value on options in one "common currency", weighs gains vs losses | **Valuation**: combines Jev's probabilities, drives and personality into one score per skill |
| Inferior frontal cortex | Stopping an action already under way | Arbiter: the interrupt/cancel path |

**Motor and premotor cortex**: plan and send movement commands; prepare actions in advance. → The **skills** and the skill executor.

**Broca's area** (left frontal): producing speech. → Planner's chat output.

### Parietal lobe

Combines senses into a map of where things are relative to your body; directs attention in space; tracks your own body position. → The **state encoder**'s spatial part: distances, directions, line of sight, "what's within reach".

### Temporal lobe

Recognises objects and faces, understands language (**Wernicke's area**), stores facts (*semantic memory*). Contains the hippocampus on its inner side. → **Perception labels** ("that's a tree", "that's a zombie"), a **facts store** ("crops need water nearby"), and the planner's reading of chat.

### Occipital lobe

Vision. Edges, colours, motion, then passed forward to recognise objects and locations. → Mostly unneeded: Mineflayer hands the bot labelled blocks and entities, so Familiar skips vision. Add a raycast "can I see it?" check in its place.

## How the regions connect

The brain isn't a chain of command. A fast loop senses and acts every moment, and slower regions tune it by sending signals down, up and sideways.

![how the regions connect · 1 fast loop, 3 slower loops](images/01-brain-regions-10.png)

*how the regions connect · 1 fast loop, 3 slower loops*

The four main loops:

1. **Fast loop** (thalamus → cortex → basal ganglia → thalamus → motor). Senses come in, candidate actions are proposed, one is released, the body acts. In Familiar: encoder → Jev → Arbiter → skills.
2. **Prediction loop** (motor → cerebellum). Every action carries a prediction of its result; mismatches become *prediction errors* that flow **up** and trigger correction or rethinking.
3. **Control loop** (anterior cingulate ↔ prefrontal). When something goes wrong or choices are too close to call, the cingulate calls in the prefrontal cortex. The prefrontal cortex then sends **down** standing goals and *bias* (which options to favour), never direct commands.
4. **Body loop** (hypothalamus, amygdala → neuromodulators). Needs and emotions turn the global dials, which change how every other region behaves: more urgent, more cautious, more patient.

Reflexes sit beside all of this and can override the fast loop at any moment, but their thresholds come from the dials and the planner above.

## Evolutionary order

The regions in the order they first appeared, oldest first. Dates are rough: they come from comparing living animals (for example lampreys, a jawless fish whose ancestors split off about 560 million years ago) and are debated by tens of millions of years.

| # | Region | First appears in | Roughly when | Notes |
| --- | --- | --- | --- | --- |
| 1 | Neuromodulator chemicals (dopamine, serotonin, noradrenaline) | Invertebrates (worms, insects) | 600+ million years ago | Older than brains themselves; even worms use dopamine to signal food |
| 2 | Spinal cord and brainstem | First vertebrates (jawless fish) | \~550 million years ago | Reflexes, breathing, startle |
| 3 | Hypothalamus | First vertebrates | \~550 million years ago | Hunger, temperature, hormones |
| 4 | Superior colliculus (optic tectum) | First vertebrates | \~550 million years ago | The main "see it, turn to it" brain of fish and frogs |
| 5 | Thalamus | First vertebrates | \~550 million years ago | Relay to the forebrain |
| 6 | Basal ganglia | First vertebrates | \~550 million years ago | Lampreys already have the same action-selection circuit as humans |
| 7 | Early hippocampus and amygdala | Early fish (simple versions in the forebrain) | \~500 to 450 million years ago | Spatial memory and threat learning; much expanded later |
| 8 | Cerebellum | Jawed fish | \~450 million years ago | Lampreys have little or none |
| 9 | Six-layered neocortex (parietal, temporal, occipital, motor) | First mammals | \~200 million years ago | Reptiles have a simpler three-layer cortex; birds evolved a different but powerful version |
| 10 | Cingulate cortex and insula as we know them | Mammals, expanded in primates | \~200 to 50 million years ago | Special large neurons for fast signalling appear in great apes, whales and elephants |
| 11 | Prefrontal cortex (granular, planning parts) | Primates | \~65 to 55 million years ago | Rodents have only simpler frontal areas |
| 12 | Frontopolar cortex, greatly enlarged | Great apes, then humans | Last \~15 million years | The front-most planning area; largest in humans |
| 13 | Language areas (Broca's and Wernicke's) | Human lineage | Last \~2 million years (very debated) | Built by reworking older cortex, not a new part |

**A common myth to avoid:** the "triune brain" idea that we have a reptile brain, then a mammal limbic brain, then a human neocortex stacked on top. Biologists rejected it decades ago. Older parts kept evolving alongside newer ones, and fish already have versions of most regions. So the order above is when each region *first appeared*, not a set of separate brains.

**For Familiar:** the order is a nice guide for building. Each step worked on its own before the next was added: reflexes and drives first, then a selector, then prediction, then the cortex and planning. That's close to the build order at the end of this doc.

## Mapping table

Every region above as a Familiar module, what it reads, what it sends, and whether it exists yet. Phase: **Now** = the MVP has it, **Next** = add soon, **Later** = society stage.

| Brain region | Familiar module | Reads | Sends | Phase |
| --- | --- | --- | --- | --- |
| Spinal cord, brainstem | Reflexes (hard + soft) | Raw world, global dials | Override actions | Now |
| Superior colliculus | Salience detector | New entities, sounds, damage | "Look here" + early tick trigger | Next |
| Thalamus | Attention filter (in encoder) | Raw world, current goal | Trimmed state | Now (basic) |
| Hypothalamus, insula | Drives | Health, hunger, time, inventory | Need levels + forecasts | Next |
| Amygdala | Emotion / threat | Threats, damage, surprises | Fear/anger/calm, interrupts | Next |
| Neuromodulators | Global dials | Outcomes, surprise, threat | Dopamine, arousal, patience, focus | Next |
| Cerebellum | Prediction checker | Skill expectations vs actual | Prediction errors | Next |
| Basal ganglia | Arbiter | Jev options, values, rules | The one released action | Now |
| Striatum learning | Habit store | Action outcomes, dopamine | Habit score per skill/situation | Later |
| Orbitofrontal / vmPFC | Valuation | Jev, drives, personality | One score per skill | Next |
| Jev (fast cortex-to-striatum guess) | Instinct | Trimmed state, questions | Options + confidence | Now |
| Anterior cingulate | Escalation monitor | Confidence, ties, prediction errors | "Wake the planner" | Next |
| Dorsolateral + frontopolar PFC | Planner (LLM) | Goals, memory, summary state | Standing goal + sub-goals, skill weights | Next |
| Inferior frontal cortex | Stop path in Arbiter | Interrupts | Cancel current skill | Now |
| Motor / premotor cortex | Skills + executor | Released action | Game commands, expectations | Now |
| Parietal lobe | Spatial encoder | Positions, blocks | Distances, reach, line of sight | Now |
| Temporal lobe | Perception labels + facts store | Entities, chat, experience | Labels, facts | Later |
| Hippocampus | Episodic memory + map, sleep consolidation | Events, places, emotion tags | Recalled memories, known places | Later |
| Broca / Wernicke | Planner's chat in/out | Chat messages | Replies | Later |
| Occipital lobe | (skipped: Mineflayer gives labels) | n/a | n/a | Skip |

Note: Jev doesn't map neatly to one region. It's best seen as the cortex's fast guess about which actions fit the situation, handed to the basal ganglia (the Arbiter) to choose from.

## Suggested build order

Build the regions with the strongest evidence and the biggest payoff for any kind of player first.

1. **Cerebellum → prediction checker.** Each skill states what it expects; mismatches escalate. Fixes most stuck and flip-flop loops.
2. **Hypothalamus → drives**, with forecasting. The bot stocks up and heads home before it's urgent.
3. **Basal ganglia upgrade to the Arbiter**: hold-back-by-default, the "hold your horses" pause on close calls, persistence bonus.
4. **Neuromodulators → global dials**, starting with arousal (threat and surprise) and dopamine (outcome vs expectation).
5. **Anterior cingulate → escalation monitor**, then the **prefrontal planner** with a standing goal and sub-goals.
6. **Amygdala → emotion module**, with personality setting the dials' resting levels.
7. **Hippocampus → episodic memory and map**, with bed-time consolidation.
8. **Striatum → habit store**, learned from the decision logs.

To test that each region is worth keeping, switch it off and compare runs (an *ablation*). Survival, goals completed, deaths, stuck events and flip-flops are the measures.

## Sources

Findings here come from the two earlier research reports in this project (*Brain inspired decision architecture* and *Familiar architecture build plan*). Key papers behind them:

- [Miller & Cohen 2001, An integrative theory of prefrontal cortex function](https://ekmillerlab.mit.edu/wp-content/uploads/2013/03/Miller-Cohen-2001.pdf)
- [Daw, Niv & Dayan 2005, Uncertainty-based competition between prefrontal and dorsolateral striatal systems](https://sites.socsci.uci.edu/~lpearl/courses/readings/DawEtAl2005.pdf)
- [Sterling 2012, Allostasis: a model of predictive regulation](https://pubmed.ncbi.nlm.nih.gov/21684297/)
- [Arnsten 2009, Stress signalling pathways that impair prefrontal cortex](https://www.nature.com/nrn/journal/v10/n6/pdf/nrn2648.pdf)
- [Pruszynski et al., long-latency stretch response and goal-dependent reflexes](https://www.frontiersin.org/journals/integrative-neuroscience/articles/10.3389/fnint.2014.00072/full)
- Redgrave, Prescott & Gurney 1999, The basal ganglia: a vertebrate solution to the selection problem? (Neuroscience)
- Doya 2002, Metalearning and neuromodulation (Neural Networks)

Evolutionary dates are approximate and from general background rather than this project's research; key references to check: Grillner & Robertson 2016, *The basal ganglia over 500 million years* (Current Biology), and Cesario, Johnson & Eisthen 2020, *Your brain is not an onion with a tiny reptile inside* (Current Directions in Psychological Science).
