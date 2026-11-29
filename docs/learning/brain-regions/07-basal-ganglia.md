# Basal ganglia

The basal ganglia decide which action goes ahead. Many parts of the brain ask to act at the same moment. The basal ganglia hold them all back and let one through. They also learn, from dopamine, which actions are worth letting through. In Familiar the arbiter stands in for them.

## At a glance

![Front view of the brain showing the caudate, putamen and globus pallidus deep in each half](images/07-basal-ganglia-01.png)

- **What they are:** a group of connected cell clusters deep under the cortex, on both sides.
- **Place:** wrapped around the thalamus, in the middle of each half of the brain.
- **Age:** very old. The lamprey, a jawless fish whose line split from ours over 500 million years ago, has the same parts wired the same way.
- **Job in one line:** choose one action, hold back the rest, and learn from the result.
- **What they do not do:** they do not come up with actions or carry them out. They give permission.

## The basic idea: a brake that lets go

![the basic job · 3 requests, 1 released](images/07-basal-ganglia-02.png)

*the basic job · 3 requests, 1 released*

- **The brake is on by default.** The output cells fire all the time and hold down the thalamus and brainstem. With nothing chosen, nothing moves.
- **Choosing means letting go.** To allow an action, the basal ganglia briefly stop braking that one channel. This is called disinhibition (removing a block).
- **Why a central chooser:** if every part of the brain fought every other part directly, adding a new behaviour would mean rewiring all of them. With one chooser, each part only has to make its request.
- **Requests carry a strength.** Each one arrives with how much its sender wants it. The basal ganglia compare these, tilted by what has been learned.

## The parts

| Part | Role | What it does |
| --- | --- | --- |
| Striatum (caudate, putamen, nucleus accumbens) | Input | Takes requests from the whole cortex. Holds the learned go and no-go cells. |
| Globus pallidus, inner part | Output | The brake itself, for the body |
| Substantia nigra, reticular part | Output | The brake for the eyes and head. It holds down the superior colliculus. |
| Globus pallidus, outer part | Middle | A relay inside the no-go route |
| Subthalamic nucleus | Middle | Pushes the brake harder. The only part that excites instead of quietening. |
| Substantia nigra, compact part | Teacher | Makes dopamine and sends it to the striatum |

## Three routes

![the three routes · go, no-go, wait](images/07-basal-ganglia-03.png)

*the three routes · go, no-go, wait*

| Route | Says | Effect | Speed |
| --- | --- | --- | --- |
| Direct | Go | Lifts the brake on the chosen action | Medium |
| Indirect | No-go | Tightens the brake on competing actions | Slowest |
| Hyperdirect | Wait | Tightens the brake on everything at once | Fastest |

- **Go and no-go work together.** The chosen action gets a focused release while its rivals get extra braking. The result is one clear winner.
- **Wait buys time.** When two requests are close in strength, the cortex signals conflict to the subthalamic nucleus. It raises the brake on everything for a moment, so the choice is made on better evidence. People with that nucleus disrupted choose faster and make more mistakes on hard choices.
- **Wait also stops.** The same route cancels an action that has been started and should not finish.

## How dopamine teaches it

![how dopamine teaches · burst and dip](images/07-basal-ganglia-04.png)

*how dopamine teaches · burst and dip*

- **Go cells and no-go cells listen to dopamine in opposite ways.** A burst strengthens the go cells that were just active and weakens the no-go cells. A dip does the reverse.
- **So each action ends up with two learned numbers:** how strongly its go cells fire (what it has gained you) and how strongly its no-go cells fire (what it has cost you).
- **The dopamine level right now also tilts the choice.** High dopamine makes go cells louder, so benefits count for more. Low dopamine makes no-go cells louder, so costs count for more.
- **Familiar already copies this.** The scorebook keeps a benefit and a cost for each skill, and the dopamine level weighs one against the other. The model is called OpAL.
- **Actor and critic.** The lower part of the striatum (nucleus accumbens) learns how good a situation is. The upper part learns what to do in it. The first is called the critic and the second the actor.

## Not only movement

The same circuit is repeated side by side, each copy looping through its own part of the cortex.

| Loop | Runs through | Chooses |
| --- | --- | --- |
| Movement | Putamen | Which movement to make, and well-worn habits |
| Eyes | Caudate and the reticular part of the substantia nigra | Where to look next |
| Thinking | Caudate | Which goal or rule to follow, and what to hold in mind |
| Motivation | Nucleus accumbens | What is worth the effort at all |

- **Each loop has its own brake.** You can decide where to look without deciding what to do with your hands.
- **Gating memory.** The thinking loop decides when the prefrontal cortex should take in something new and when it should hold on to what it has.

## Habits and sequences

![from goal to habit](images/07-basal-ganglia-05.png)

*from goal to habit*

- **New things run through the goal loop.** It is slow and flexible. If the reward stops being worth having, behaviour changes at once.
- **Repeated things move to the habit loop.** It is fast and cheap. It fires on the situation alone, without checking whether the outcome is still wanted.
- **The test for a habit:** make the reward worthless (feed the animal until full) and see whether it still does the action. A habit carries on.
- **Chunking.** A practised sequence, such as tying a shoelace, becomes one unit. Cells in the striatum fire at the start and the end of the whole sequence and stay quiet in between.
- **Vigour.** The dopamine level also sets how fast and how hard an action is carried out, not only which one is chosen.

## When it goes wrong

| Condition | What is damaged | What happens |
| --- | --- | --- |
| Parkinson's disease | The dopamine cells die | Too much brake: slow, small movements that are hard to start |
| Huntington's disease | No-go cells in the striatum die first | Too little brake: movements that cannot be held back |
| Damage to the subthalamic nucleus | The cell group that pushes the brake | Sudden flinging movements of one side |
| Tics and Tourette's | Small patches of the striatum release at the wrong time | Brief movements or sounds the person did not choose |
| Obsessive-compulsive disorder | A thinking loop gets stuck | The same thought or act wins again and again |
| Addiction | The motivation loop and then the habit loop | Wanting takes over, and use carries on after it stops being enjoyed |

In Parkinson's, an electrode placed in the subthalamic nucleus can ease the brake and bring movement back.

## For Familiar

The arbiter (`packages/arbiter/src/value-weighted.ts`) does the choosing. The learning half lives in dopamine's scorebook. This is as of the colliculus commit.

| Basal ganglia | In Familiar | Status |
| --- | --- | --- |
| Many requests, one winner | Every region sends proposals with an urgency. The arbiter picks one. | Built |
| Brake on by default | Nothing runs unless a proposal wins | Built |
| Go: learned benefit | The scorebook's benefit for each skill | Built, in dopamine |
| No-go: learned cost | The scorebook's cost for each skill | Built, in dopamine |
| Dopamine level tilts the two | Value = 2 × level × benefit minus 2 × (1 minus level) × cost | Built |
| Learning from surprise | The scorebook moves when a skill ends | Built |
| Staying with the current action | A stay bonus for the running skill | Built, from serotonin |
| Holding back risky actions | Risky skills are scaled down when patient | Built, from serotonin |
| Life-saving actions skip the contest | Urgency 1 always wins | Built |
| Vigour | Dopamine raises movement speed a little | Built |
| Wait when the choice is close | Two proposals a hundredth apart are decided at once | Missing |
| Stopping an action under way | A reflex can take over, but nothing weighs whether to cancel | Partly built |
| Habits | Jev is asked again every tick, however routine the situation | Missing |
| Sequences as one unit | A skill is one step. The planner's steps are text for Jev. | Missing |
| A separate brake for the eyes | Looks run beside a skill when the head is free. Otherwise they compete with whole-body actions. | Partly built |
| One place for the rules of who wins | The stay bonus, the risky brake, the body's urge and the loosening by needs are added in different files | Missing |

![the arbiter in Familiar · what feeds it and what is missing](images/07-basal-ganglia-06.png)

*the arbiter in Familiar · what feeds it and what is missing*

The findings file lists this as its first design problem: one urgency number decides everything, and the rules for who wins are spread about. A soft reflex can lose to Jev by a hundredth.

What a fuller basal ganglia would give the project:

- **One stated rule for who wins.** Every bonus and brake would be gathered in the chooser, where it can be read and changed in one place.
- **Waiting when it is close.** A near tie would hold for a moment, or favour the faster layer, instead of flipping on a hundredth.
- **Habits.** A choice that has gone the same way many times in the same situation could be made without asking Jev. That would be faster and cheaper, and true to the brain.
- **Separate channels.** The head, the body and the goal could each have their own contest, so a look never has to beat a walk.

## How solid is this

- **Well established:** the anatomy, the brake-and-release mechanism, the direct and indirect routes, dopamine's opposite effects on them, and the picture of Parkinson's and Huntington's.
- **Well supported:** action selection as the main job, the hyperdirect route as a wait signal, and the move from goal loop to habit loop.
- **Simplified here:** go and no-go cells are often active together during a movement, so the clean split in the diagrams is a first sketch. The loops also share more with each other than the table suggests.
- **Still argued about:** whether the basal ganglia choose actions or mostly set their vigour, and how much choosing happens in the cortex first.
- **Not a research pass:** this tab is written from standard textbook knowledge and the general references below.

## Sources

- [Redgrave, Prescott and Gurney, The basal ganglia: a vertebrate solution to the selection problem? (Neuroscience, 1999)](https://eprints.whiterose.ac.uk/107033/)
- [Making decisions in the dark basement of the brain: a look back at the GPR model of action selection and the basal ganglia](https://arxiv.org/pdf/2104.14364)
- [The Basal Ganglia Downstream Control of Action: An Evolutionarily Conserved Strategy](https://pubmed.ncbi.nlm.nih.gov/37563813/)
- [Functional neuroanatomy of the basal ganglia](https://pubmed.ncbi.nlm.nih.gov/23071379/)
- [Neuroanatomy, Basal Ganglia (StatPearls)](https://www.statpearls.com/ArticleLibrary/viewarticle/18155)
