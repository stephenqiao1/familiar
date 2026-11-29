# Spinal cord and brainstem

Nov 14, 2026 · @Stephen Qiao

The oldest and fastest layer of the nervous system: what it does, how it works, and how to model it in a Familiar bot.

## At a glance

The spinal cord and brainstem keep the body alive and react before the rest of the brain has finished noticing. They run breathing, balance, posture, walking rhythm, startle and the first response to danger. They are not a fixed, separate machine: the higher brain keeps adjusting how strongly each reflex fires.

![Side view of the brain with the midbrain, pons, medulla and superior colliculus highlighted, and the cerebellum shown for reference](images/03-spinal-cord-and-brainstem-01.png)

The spinal cord continues downward from the medulla, below the bottom of the diagram.

| Part | Where | Main jobs | Speed |
| --- | --- | --- | --- |
| Spinal cord | Inside the backbone, from the base of the skull to the lower back | Fastest reflexes; the walking rhythm; the cable between brain and body | About 20 to 50 ms |
| Medulla | Bottom of the brainstem | Breathing, heartbeat, blood pressure, swallowing, coughing, vomiting | Continuous |
| Pons | Middle of the brainstem | Relay to the cerebellum; sleep and dreaming; startle; face and eye movement | Tens of ms |
| Midbrain | Top of the brainstem | Turning toward sights and sounds; freeze, flight or fight; pain control; makes dopamine | Tens of ms to 100 ms |
| Reticular formation | A net of cells running through all three | Keeps you awake and alert; sets muscle tone and posture | Seconds to hours |
| Cranial nerve nuclei | Dotted through the brainstem | Control of the eyes, face, jaw, tongue, throat; hearing and balance input | Fast |

## Spinal cord

**How it's wired**

- A cable about as thick as a finger, with 31 pairs of nerves branching off to the body.
- Sensation comes in at the back of the cord; movement commands go out at the front.
- The centre (grey matter) holds local circuits that can act on their own. The outside (white matter) carries long cables to and from the brain.

**The main reflexes**

- **Stretch reflex** (the knee-jerk): a muscle that is suddenly stretched pulls back. It keeps you upright without thinking. It is the fastest reflex because the sensing nerve connects straight to the muscle's nerve, with nothing in between.
- **Withdrawal reflex**: touch something painful and the limb pulls away before you feel the pain.
- **Crossed extensor reflex**: when one leg pulls away, the other stiffens to hold your weight. Reflexes are coordinated, not isolated twitches.
- **Reciprocal inhibition**: when one muscle contracts, its opposing muscle is told to relax, so they don't fight each other.

**Timing**

- In monkeys, the first response to a sudden push on the arm arrives at about 20 ms and ignores what the animal is trying to do. A second, goal-aware wave follows at about 40 ms in the motor cortex and about 70 ms in the muscles ([Pruszynski 2014](https://www.frontiersin.org/journals/integrative-neuroscience/articles/10.3389/fnint.2014.00072/full)).
- The usual human textbook figures (about 25 to 50 ms for the arm stretch reflex, longer for the legs) were not re-checked in this project's research.
- For comparison, a deliberate reaction to something seen takes about 213 ms ([Woods et al. 2015](https://public-pages-files-2025.frontiersin.org/journals/human-neuroscience/articles/10.3389/fnhum.2015.00131/text)).

**The built-in walking rhythm**

- The cord contains *central pattern generators*: circuits that produce the left-right, bend-straighten rhythm of walking by themselves.
- The brain doesn't send each step. It sends "go", "faster", "turn" or "stop", and the cord fills in the rhythm. Sensation from the feet adjusts each step.
- This is well established in animals (cats with the cord cut off from the brain can still step on a treadmill). In humans the evidence is indirect but points the same way.

**Why it matters**

- It shows the basic design rule of the whole nervous system: the lower level handles the details, and the higher level sends short commands and adjusts the settings.

## Brainstem, part by part

The brainstem is about the size of a thumb. Damage here is far more dangerous than the same amount of damage in the cortex, because it runs the functions you can't live without.

**Medulla (bottom): life support**

- Sets the rhythm of breathing and adjusts it to the level of carbon dioxide in the blood.
- Controls heart rate and blood pressure.
- Runs protective reflexes: swallowing, coughing, gagging, vomiting, sneezing.
- Most of the cables for voluntary movement cross sides here, which is why the left brain controls the right side of the body.

**Pons (middle): relay and state**

- A bridge carrying information between the cortex and the cerebellum.
- Helps switch between waking, deep sleep and dreaming (REM). During dreaming it also blocks movement so you don't act out dreams.
- Holds the locus coeruleus (noradrenaline, the alarm chemical) and part of the startle circuit.
- Controls chewing, facial expression and some eye movements.

**Midbrain (top): orient and defend**

- **Superior colliculus**: a map of the space around you. It turns the eyes and head toward something that suddenly appears or moves, before you've recognised what it is. In fish and frogs this is the main visual brain.
- **Inferior colliculus**: the same job for sound.
- **Periaqueductal gray (PAG)**: triggers defensive behaviour (freezing, fleeing, fighting) and can switch off pain during an emergency.
- **Substantia nigra and VTA**: where dopamine is made.
- Also controls most eye movements and the pupil's response to light.

## Systems that run through it

These cut across the three parts. Each is a complete loop from sensing to acting that works without the cortex.

**Arousal: awake or asleep**

- The reticular formation sends a constant "stay awake" signal up to the rest of the brain. Damage to it causes coma, even with an intact cortex.
- The neuromodulator clusters (noradrenaline, serotonin, dopamine, acetylcholine) sit in or beside it. See the Neuromodulators tab.

**Posture and muscle tone**

- Brainstem pathways keep a background level of tension in the muscles that hold you up against gravity, and adjust it before a movement so you don't fall over when you reach.

**Balance**

- The vestibular nuclei take input from the inner ear and correct posture within tens of milliseconds.
- The vestibulo-ocular reflex keeps your eyes fixed on a target while your head moves. It is among the fastest reflexes in the body (around 10 ms is the usual textbook figure, not re-checked here).

**Startle**

- A sudden loud sound triggers a whole-body flinch through a short pathway in the lower brainstem: blink, hunch, tense.
- A startle can also release a movement you had already prepared, much faster than you could start it deliberately. Researchers call this StartReact. So the brainstem can hold a ready-made response and fire it on a trigger.
- Commonly cited timings (blink starting at about 30 to 50 ms) were not verified in this project's research.

**Orienting**

- Something appears at the edge of vision, and the eyes and head turn to it automatically. The colliculus does this from a rough, fast picture: where and how sudden, not what.

**Defence**

- The PAG and nearby circuits choose a defence by how close the threat is: freeze when it is far or hasn't noticed you, flee when it approaches, fight when it's on top of you. This "threat distance" idea is widely used but its sources were not checked in this project's research.

**Body upkeep**

- Breathing, heartbeat, swallowing and similar functions run as rhythms that sensors adjust continuously. You can override breathing briefly, but the medulla takes it back.

## How the higher brain controls this layer

Reflexes are tuned from above, not fixed. This is the most important point for modelling.

- **Gain is adjustable.** The same push produces a stronger or weaker reflex depending on the task. If you've been told to resist, the second wave of the stretch reflex pushes back; if told to let go, it doesn't. That second wave runs through the motor cortex at about 40 to 70 ms.
- **Reflexes can be reversed or switched off.** The same touch on the foot makes the leg lift during the swing of a step and push down during the stance. Context decides.
- **Responses can be loaded in advance.** As with StartReact, the higher brain prepares an action and the brainstem fires it on a trigger.
- **Short commands, not details.** The cortex sends "walk faster" or "turn left", and the lower circuits work out the muscles.
- **The brakes are on by default.** A lot of the higher brain's influence is holding reflexes back. After damage higher up, reflexes become exaggerated, because the brake is gone.
- **The old picture is half right.** The idea of a strict stack, where each higher level controls the one below (Hughlings Jackson, 19th century), gets the braking right. It is wrong that the layers are separate: the cortex is inside the fast loop within 40 to 70 ms, and the lower layers' settings change with the task.

So the right picture is one loop running at several speeds, with every level adjusting the ones below it all the time.

## For Familiar

This layer is the bot's body: the things it can do without learning, and the reactions that keep it alive. These mappings are design proposals.

| Brain part | Familiar module | What it does in the bot |
| --- | --- | --- |
| Spinal motor circuits | **Primitives** | The built-in actions: move, look, jump, break, place, use, attack, pick up. The only actions that are hard-coded |
| Central pattern generators | **Movement controller** | Turns "go there" into steps, jumps and turns. The pathfinder plays this role: higher layers say where, it works out how |
| Stretch and withdrawal reflexes | **Hard reflexes** | Step back from lava or a drop, surface when drowning, stop walking into fire. Never overruled |
| Medulla (life support) | **Body upkeep** | Automatic survival basics: eat when starving and food is in hand, surface for air. Reports body state to the drives module |
| Vestibular and posture systems | **Stability checks** | Don't dig the block you're standing on; don't walk off an edge while doing something else |
| Superior and inferior colliculus | **Orienting** | Turn to face a sudden movement, sound or hit, and trigger an early decision tick. Works from "where and how sudden", before the bot knows what it is |
| Startle circuit | **Startle** | On a sudden nearby event: stop the current action for a moment, raise `alarm`, and fire any response the planner loaded in advance |
| PAG defence circuits | **Defence by distance** | Far or unnoticed: hold still or keep away. Approaching: retreat. On top of the bot: fight or break away |
| Reticular formation | **Arousal gate** | Awake, drowsy or asleep. Sets how often the bot's brain ticks and whether higher layers run at all |

**Rules to copy from the biology**

1. **Every reflex has a gain that higher layers set.** A brave bot and a timid bot share the same reflexes with different strengths. `alarm` raises the gains; the planner can lower one for a task ("I'm fighting on purpose, don't flee").
2. **Two classes.** Hard reflexes (lava, drowning, falling) can't be turned off. Soft reflexes (flinch, flee, turn to look) can be tuned, loaded in advance or suppressed.
3. **Short commands down, details filled in below.** Jev and the planner pick "go to X" or "break Y"; this layer handles the keypresses.
4. **Loaded responses.** Let the planner set "if a creeper appears, back away and raise the shield". The reflex layer fires it without waiting for the planner.
5. **It keeps running when the layers above stop.** If Jev or the planner is slow or offline, the bot still stays alive.

**Link to self-learned skills**

This is where the line sits between built-in and learned. The primitives and reflexes in this layer are the only things written by hand. Everything above them (gathering, building, crafting, trading) can in time be learned by the bot from combinations of primitives, the way a baby is born with reflexes and a stepping rhythm but learns everything else.

**Human-like timing**

- Hard reflexes: 50 to 150 ms.
- Reacting to something expected: 200 to 250 ms.
- Choosing among a few options: 300 to 500 ms, which is where Jev's response time sits.

## How solid is this

- **Checked against sources in this project's research:** the staged timing of the stretch response in monkeys (about 20, 40 and 70 ms), human simple reaction time (213 ms), and the point that reflexes are tuned by the task.
- **Standard textbook anatomy, not re-checked here:** the jobs of the medulla, pons and midbrain; the reflex types; central pattern generators; the arousal system; the 31 pairs of spinal nerves.
- **Commonly cited but not verified here:** human stretch reflex timing (25 to 50 ms), startle blink timing (30 to 50 ms), the 10 ms eye-stabilising reflex, StartReact timings, and the defence-by-distance model.
- **Design proposals, not findings:** everything in the "For Familiar" section.

A dedicated research pass would be needed to check the unverified figures above against sources.

**Sources**

- [Pruszynski 2014, fast and goal-dependent responses to a push on the arm](https://www.frontiersin.org/journals/integrative-neuroscience/articles/10.3389/fnint.2014.00072/full)
- [Woods et al. 2015, simple reaction time in a large sample](https://public-pages-files-2025.frontiersin.org/journals/human-neuroscience/articles/10.3389/fnhum.2015.00131/text)
- [Shadmehr, Smith & Krakauer 2010, error correction and prediction in movement](https://groups.seas.harvard.edu/motorlab/Reprints/annualrev10_unformatted.pdf)
- Diagram drawn from the MNI152 brain scan template and the Harvard-Oxford atlas. The borders between midbrain, pons and medulla are approximate.
