# Cerebellum

The cerebellum makes actions smooth, accurate and well timed. For every command the brain sends, it predicts what should happen, compares that with what did happen, and corrects the next attempt. It learns from mistakes, not from rewards. Familiar has no cerebellum yet, but the code already has hooks waiting for one.

## At a glance

![Side view of the brain showing the cerebellum at the back, behind the brainstem and under the cortex](images/09-cerebellum-01.png)

- **Name:** it means "little brain".
- **Place:** at the back of the head, under the cortex and behind the brainstem.
- **Size:** about a tenth of the brain's volume, yet it holds around four fifths of its nerve cells: roughly 69 billion of 86 billion.
- **Age:** old. Fish have one.
- **Job in one line:** predict the result of each action, and fix the difference.
- **What it does not do:** it does not start movements or choose them. Damage to it does not paralyse. It makes a person clumsy.

## The basic idea: predict, compare, correct

![the basic loop · predict, compare, correct](images/09-cerebellum-02.png)

*the basic loop · predict, compare, correct*

- **The senses are too slow to steer by.** Feeling where your arm is takes about a tenth of a second to reach the brain. A fast movement is over by then.
- **So the brain predicts.** Each time a command goes out, a copy goes to the cerebellum. It works out what should happen, ahead of the senses.
- **Then it compares.** When the senses do report, any difference is an error.
- **Then it corrects.** The error adjusts the movement in progress where there is time, and changes the prediction for next time.
- **You cannot tickle yourself** for this reason. The cerebellum predicts the feeling of your own touch and cancels it. Someone else's touch is not predicted, so it gets through.

## The circuit

![the circuit · 4 stages and a teacher](images/09-cerebellum-03.png)

*the circuit · 4 stages and a teacher*

- **Mossy fibres bring the situation:** where the body is, what is being sensed, and a copy of the command.
- **Granule cells split it up.** There are tens of billions of them. They turn a few broad signals into a huge number of fine combinations, so that any particular situation has its own pattern.
- **Purkinje cells weigh the pattern.** Each one listens to about 200,000 inputs and decides the output. They are the only way out of the cerebellar surface, and they work by quietening the deep nuclei.
- **The climbing fibre is the teacher.** Each Purkinje cell has exactly one. It fires about once a second, and more when there is a mistake. When it fires, the inputs that were active at that moment are weakened.
- **So the cell learns:** in this exact situation, do less of what I just did. Over many tries the error shrinks.
- **The circuit is the same everywhere.** What a patch of cerebellum does depends only on what it is wired to. That is why the same structure can tune an eye movement, a step or a sentence.

## Three ways of learning

![three ways of learning](images/09-cerebellum-04.png)

*three ways of learning*

- **Error tells you more than reward.** A reward says only "good" or "bad". An error says how far off you were and in which direction, so each try can be corrected exactly.
- **The cerebellum needs a teacher signal.** It can only learn where there is something to compare against, such as where the hand ended up against where it was meant to go.
- **The basal ganglia choose what to do. The cerebellum tunes how it is done.**

## What it learns

### Calibration

![adapting to shifted vision · error over throws](images/09-cerebellum-05.png)

*adapting to shifted vision · error over throws*

- **Shifted vision.** Put on glasses that shift everything sideways and your throws miss. Within twenty or so throws you are back on target. Take them off and you miss the other way for a while.
- **Keeping the eyes steady.** When the head turns, the eyes turn the opposite way by the same amount so the world stays still. New glasses change how much is needed, and the cerebellum retunes it over days.
- **Eye jumps.** If the target is moved while the eyes are in flight, the eyes soon start landing where it will be.

### Timing

- **The eyeblink experiment.** A tone sounds, and half a second later a puff of air hits the eye. After many pairings the eye closes just before the puff. Change the gap and the blink moves with it. This learning needs the cerebellum.
- **It is precise to hundredths of a second.** This is what lets you clap in time or catch a ball.

### Coordination

- **Many joints, one smooth movement.** Reaching for a cup moves the shoulder, elbow and wrist. Each one's motion throws the others off. The cerebellum predicts those effects and cancels them.
- **Bracing in advance.** Before you lift your arm, your leg and back muscles tighten to keep you balanced. The cerebellum times that.
- **Grip.** When you lift something, your grip tightens exactly as the load arrives, not after.

### Making skills automatic

- **A new skill needs attention.** The cortex steers every step.
- **A practised one runs on predictions.** As the cerebellum's model gets good, the cortex is freed for other things.

## The parts

| Part | Wired to | Tunes | Age |
| --- | --- | --- | --- |
| The small lobe at the base | The balance organs of the inner ear | Balance and steady eyes | Oldest |
| The middle strip and the zones beside it | The spinal cord | Posture, walking, and correcting a limb while it moves | Old |
| The large outer halves | The cortex, by way of the thalamus | Planning and timing of skilled movement, and thinking | Newest, and by far the largest in people |

The output always leaves through the deep nuclei, a few clusters of cells buried in the middle.

## Not only movement

- **The outer halves connect to the thinking parts of the cortex,** not only the movement parts.
- **Damage there causes subtle problems** with planning, finding words, and keeping feelings in proportion. One name for this is dysmetria of thought: thoughts that overshoot or undershoot, as movements do.
- **The likely reason:** the same circuit predicts the next step of a mental routine, such as the next word in a sentence, and flags when it goes wrong.
- **This is still being worked out,** and is less settled than its part in movement.

## When it goes wrong

| Sign | What it looks like |
| --- | --- |
| Unsteady walking | A wide, lurching walk |
| Missing the target | A finger overshoots or stops short when reaching |
| Shaking that grows near the target | The hand trembles more the closer it gets |
| Broken-up movement | A smooth action falls apart into separate jerky steps |
| Poor timing | Trouble with fast alternating movements, such as tapping |
| Slurred speech | Uneven loudness and rhythm |

- **Alcohol affects the cerebellum early.** That is what roadside tests check: walking a line, touching the nose.
- **A few people are born with almost no cerebellum.** They walk and talk, late and clumsily. This shows it refines what other parts do and is not needed to do them at all.

## For Familiar

Nothing in the project is called a cerebellum. This is as of the amygdala commit.

| Cerebellum | In Familiar | Status |
| --- | --- | --- |
| A record of what each command expected | Every primitive and every journey records whether it went as expected (`asExpected`) and whether it ran late | Recorded, with no reader |
| Predicting the result of a command | Each primitive has a fixed expectation written by hand | Partly built |
| Learning from how far off it was | Dopamine learns whether a skill was good or bad. Nothing learns how far a movement missed, or which way. | Missing |
| Calibrating to the world | Posture learns which surfaces are slippery, slow or loose from what happens to the body | Built, for surfaces only |
| Learning how long things take | Time limits and give-up clocks are fixed numbers | Missing |
| Correcting a movement in progress | Walking feels for a stumble and recovers by fixed rules | Built, as rules |
| Bracing in advance | Stance and edge rules act before a risky move | Built, as rules |
| Cancelling what the bot caused itself | Self-caused changes are marked, so startle, the colliculus and the amygdala ignore them | Built elsewhere |
| Saying when a prediction failed | Focus rises when dopamine's surprise at the end of a skill is large. Nothing reports a single movement going wrong. | Partly built |
| Predicting the next step of a routine | The striatum's habits repeat a choice. Nothing predicts what comes next. | Missing |

The code has two comments marked `HOOK(prediction-checker)`, one in the primitives and one in the walking controller. Both say the result is only recorded, and that a later region will read it.

![proposed cerebellum in Familiar · 2 inputs, 3 outputs](images/09-cerebellum-06.png)

*proposed cerebellum in Familiar · 2 inputs, 3 outputs*

What building it would give the project:

- **Learned predictions in place of fixed ones.** How far a step carries, how long a block takes to break, how long a journey should take, each learned for the bot's own body and tools.
- **Learning from the size of a miss.** A journey that took twice as long as predicted teaches more than one that was slightly late, and teaches in the right direction.
- **Honest time limits.** A skill would be given up on when it has run well past its own learned time, not past a fixed number.
- **A fast warning.** When a single movement does not do what it should, focus and alarm hear about it at once, not at the end of the skill.
- **A step toward learning skills like a baby.** A bot that learns what its own movements do is the base for one that works out new skills by trying.

## How solid is this

- **Well established:** the circuit, the climbing fibre as a teacher, learning by weakening active inputs, and the cerebellum's part in calibration, timing and coordination.
- **Well supported:** prediction of the results of one's own commands, and cancelling self-caused sensations.
- **Simplified here:** learning also happens in the deep nuclei and at other connections, and climbing fibres carry more than plain error. Some recent work finds reward signals there too.
- **Still argued about:** what exactly it contributes to thinking and feeling.
- **Not a research pass:** this tab is written from standard textbook knowledge and the general references below. The cell counts are estimates.

## Sources

- [50 years since the Marr, Ito, and Albus models of the cerebellum](https://arxiv.org/pdf/2003.05647)
- [Prediction signals in the cerebellum: Beyond supervised motor learning (eLife)](https://elifesciences.org/articles/54073)
- [Error detection and representation in the olivo-cerebellar system (Frontiers in Neural Circuits)](https://doi.org/10.3389%2ffncir.2013.00001)
- [The cerebellum and cognition](https://pubmed.ncbi.nlm.nih.gov/29997061/)
