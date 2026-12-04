# Familiar

Familiar is a generic AI player for Minecraft. Each bot has a brain built from separate parts (regions): **reflex**, **medulla**, **reticular**, **brainstem** and **colliculus** (wired-in reactions, vanilla body upkeep sharing `air`/`hunger`/`hurt`/`sick`/`urge`, dusk/nightfall sleep-wake arousal, startle/defence, and the fast spatial map that turns the head toward sights and sounds), **hypothalamus**, **neuromodulators** (**dopamine**, **serotonin**, **noradrenaline**, **acetylcholine** and **oxytocin**), **hippocampus**, **amygdala**, **insula**, **cingulate** and **cerebellum** (homeostatic needs including `illness` and dusk `affiliation`, five chemical dials, memory and map, learned fear/appeal, six named bodily feelings, cognitive control, and forward movement models), **thalamus** (the attention gateway), the neocortical ladder — **sensory**, **instinct** (the fast decision model Jev), **motor** and **prefrontal cortex** (an LLM that sets goals) — plus the **frontopolar cortex** (paused goal branches, prospective cues, unchosen alternatives, and habit-vs-plan reliability arbitration), the **language areas** (`language`: Wernicke comprehension, cross-situational `lexicon.json` grounding, Broca turn-taking speech, and silent `innerSpeech`), and the **temporoparietal junction** (`tpj`: nearby peers, joint attention, and dyadic `"we-goals"`). The parts share one workspace and the **basal ganglia** (with **striatum** habits) pick what to do. See [docs/brain.md](docs/brain.md). The background on all **15 brain-region chapters** is in [docs/learning](docs/learning/README.md).

It is a pnpm monorepo of 27 `@familiar/*` packages (plus `apps/run-bot`) that talk only through shared types in `@familiar/contracts`:
- **Minecraft body vs brain translators**: `@familiar/minecraft` is purely the Minecraft body and world (connection, state encoder, primitives, locomotion, posture, pain/gut/chest stores, and 19 menu skills including Survival progression skills `harvest`, `collect_drops`, `craft_item`, `place_fixture`, `smelt`, `equip_gear` and social skills `speak`, `gather_at_hearth`, `share_food`), importing only `@familiar/contracts`. `@familiar/minecraft-brain` holds every Minecraft-to-brain translator (reflex and medulla rules, needs, cues, conditions, situation text, thalamus channels, defence sizing-up, and per-region `player*` adapters).
- **Game-agnostic core, selection, neuromodulators & regions**: `@familiar/core`, `@familiar/basal-ganglia`, `@familiar/arbiter`, `@familiar/neuromodulators` (5 neuromodulator modules: `dopamine`, `serotonin`, `noradrenaline`, `acetylcholine`, `oxytocin`), `@familiar/memory`, `@familiar/neocortex`, `@familiar/region-reflex`, `@familiar/region-brainstem`, `@familiar/region-hypothalamus`, `@familiar/region-thalamus`, `@familiar/region-amygdala`, `@familiar/region-cerebellum`, `@familiar/region-insula`, `@familiar/region-cingulate`, `@familiar/region-sensory`, `@familiar/region-instinct`, `@familiar/region-motor`, `@familiar/region-prefrontal`, `@familiar/region-frontopolar`, `@familiar/region-language`, `@familiar/region-tpj`, and the model engines `@familiar/engine-jev`, `@familiar/engine-claude`, and `@familiar/engine-echo`.

## Requirements

Node 22+ and pnpm. Run `pnpm install` once.

## Start a local server

The bot joins without a Microsoft account, so the server must run with `online-mode=false`. Use a Minecraft version that Mineflayer supports (1.21.11 is a safe choice).

**With Docker** (accepts the [Minecraft EULA](https://aka.ms/MinecraftEULA) for you):

```sh
docker run -d --name familiar-mc -p 25565:25565 \
  -e EULA=TRUE -e ONLINE_MODE=false -e VERSION=1.21.11 \
  itzg/minecraft-server
```

**Without Docker** (needs Java 21+): download `server.jar` from <https://www.minecraft.net/download/server>, then:

```sh
java -jar server.jar nogui   # first run creates eula.txt and server.properties, then exits
# set eula=true in eula.txt, and online-mode=false in server.properties
java -Xmx2G -jar server.jar nogui
```

## Run the bot

```sh
pnpm start -- --host localhost --port 25565 --name Player
```

Add `--engine jev` to use Jev for instinct, `--planner claude` to use Claude for the prefrontal cortex (needs `ANTHROPIC_API_KEY` in `.env`), `--regions reflex,instinct` to run with only some regions, and `--primitives` to let Jev choose the body's built-in actions (`look_at`, `step_toward`, ...) as well as skills. `--same-time` lets a look run alongside a skill that leaves the head free. A bot's learned skills (chains of primitives, as data) are read from `data/<name>/learned-skills.json`.

Each bot's settings live in `bots.json`, keyed by its `--name` (any block or field left out takes its default; bad values fail fast at startup):
- **Chemical dials (5 neuromodulator modules in `@familiar/neuromodulators`)**: `personality` (dopamine: `restingDA`, `learningRate`, `noveltyBonus`, `wastedEffort`, `situationWorth`, `wanting`), `patience` (serotonin: `resting`, `timeConstantSeconds`, `persistence`, `horizon`, `brake`, `stress`), `noradrenaline` (`alarmGain`, `alarmDecaySeconds`, `searchResting`, `searchTimeConstantSeconds`, `inCharge`, `interrupt`, `focus`, `memoryTag`, `switching`, `widerOptions`, `tellPlanner`), `focus` (acetylcholine: `resting`, `timeConstantSeconds`, `trustHalfLifeMinutes`, `factSupport`, `sensesVsMemory`, `attention`, `memoryWrite`, `consolidation`, `cuePulse`, `surpriseLearning`, `orienting`, `eventLearning`), and `oxytocin` (`resting`, `strangerTrust`, `hearthRate`, `shareBoost`, `helpBoost`, `betrayalDrop`, `decayPerHour`, `timeConstantSeconds`, sharing `oxytocin` and `synchrony`).
- **Body, brainstem & subcortical regions**: `brainstem` (`bravery`, `gains`, `startle`, `loadedResponses`, `holdBack`, ...), `reflexes` (`innateHurts`, withdrawal/guard strengths), `medulla` (`innateBadFoods`, `needAir`, `eatToHeal`, `cure`, `starving`, `learnBadFoods`, `vitals` — sharing only the 4 vanilla-accessible vital signals `air`, `hunger`, `hurt` dulled by `1 - analgesia`, and `sick`, plus `urge`), `posture` (`innateLoose`, `check`, `stance`, `unsteady`, `righting`, `displaced`, `learnSurfaces`), `locomotion` (dial-to-gait strengths), `colliculus` (salience `weights`, `threshold`, gaze/fixation switches), `defence` (`innateThreats`, `innateNeverFight`, freeze/avoid/cornered/flight/reach switches), `arousal` (`resting`, `sleepPressure`, `bedtime`, `wakeThreshold`, `gate`, `frazzled`, ...; dusk/nightfall `sleepy` and acute `hurt` waking), `drives` (hypothalamus: `body` for `illness` from `sick`, dusk `affiliation` when `bonds.json` is active, `lookAhead`, `targets`, `learnTargets`, `clock`, `stress`, `desperate`, `unmet`, `tellPlanner`, `weights`), and `thalamus` (`fieldOfView`, `gate`, `spotlight`, `wants`, `threats`, `burst`, `shape`, `size`, `detail`, `limits`).
- **Memory, evaluation, selection, cortex & social brain**: `memory` (`halfLifeDays`, `map`, `order`, `replay`, `waypoints`), `amygdala` (`learn`, `surprise`, `safeHere`, `spread`, `signs`, `readers`), `cerebellum` (forward movement model learning and reader strengths), `insula` (`feeling`, `uneasy`, `mood`, `tell` — 6 named feelings `hungry`, `hurting`, `sick`, `short of breath`, `afraid`, `tense`; `tell = 1` strips `health`, `food`, `air`, `healing`), `cingulate` (`gather`, `control`, `leave`, `changeable`, `mood`, `inward`, `callBudget`, `readers` — reading fresh `hurt` jumps and low `arousal`), `selection` (basal ganglia terms, `channels`, `wait`, `habits`), `cortex` (`motor`, `conditions`, `holdBack`, `goalGate`, `sensory`, `notes`, `chunks`, `worth`, `check`, `stack`, `veto`, `situation`), `frontopolar` (`branch`, `prospective`, `alternative`, `arbitrate`, `readers`), and `tpj` (`enabled`, `jointAttention`, `jointGoals`, `utteranceWindowMs`, `jointGoalLeaseMs`, `readers`).

What each bot learns and remembers (`scorebook.json`, `novelty.json`, `chests.json`, `memories.json`, `map.json`, `targets.json`, `habits.json`, `associations.json`, `models.json`, `learned-skills.json`, `chains.json`, `steps.json`, `notes.json`, `hurts.json`, `bad-foods.json`, `surfaces.json`, `threats.json`, `body.json`, `bonds.json`, and `lexicon.json`) is kept in `data/<name>/`. To browse all brain documentation and diagrams offline, open [docs/index.html](docs/index.html) in a browser (`open docs/index.html`).

The bot joins as `Player` and prints one line per tick (tick, action, which region won and why, time to decide). Every tick is also appended to `logs/player-<timestamp>.jsonl`. Press Ctrl+C to stop; the bot logs out cleanly.

## Checking the brain

```sh
pnpm lint               # build and typecheck all packages, tests and scripts
pnpm test               # every automated test, including whole-brain behaviour and module-rule tests (no server needed)
pnpm neuro-check        # live scenes on the test server with Jev + Claude: calm, ambush, hunger, night, lava, drowning, ...
pnpm neuro-check ambush soak   # only some scenes
pnpm reflex-check       # live pass for withdrawal and stretch reflexes: cactus, magma, berry bush, buried, lava edge, shoved
pnpm medulla-check      # live pass for body upkeep: dive, held breath, eating to heal, starving, bad food, cure, hungry asleep
pnpm colliculus-check   # live pass for the colliculus: bang behind, glance while walking, fast vs near, habituation, arrow, field of view
pnpm startle-check      # live pass for startle: bang behind, anticipated bang, habituation, dark+hurt, self-caused, flinch, StartReact
pnpm arousal-check      # live pass for arousal: bedtime, staying up, deep/light sleep, hungry asleep, dawn, no bed, quiet rest, frazzled
pnpm defence-check      # live pass for defence: unnoticed threat, open-ground approach, cornered, armed, unreachable, shooter, recovery
pnpm posture-check      # live pass for balance: unsafe digs refused, sneaking at edges/bridges, air-steer, displacement, loose blocks
pnpm locomotion-check   # live pass for travel: three gaits, pond, pit, door, following, stopping, looking while walking
pnpm skill-check        # live pass for primitives: each run to completion and interrupted, checked against an observer
pnpm dopamine-check     # live pass for dopamine: reward prediction error, scorebook, novelty, wanting, wasted effort
pnpm serotonin-check    # live pass for serotonin: patience, persistence clock, planning horizon, harm brake
pnpm noradrenaline-check # live pass for noradrenaline: alarm, search, interrupt, planner offline, forced retreat
pnpm acetylcholine-check # live pass for acetylcholine: focus, chest trust decay, attention budget, cue pulse, consolidation
pnpm drives-check       # live pass for hypothalamus: unified needs, look-ahead, dusk clock, moving targets, slow stress
pnpm thalamus-check     # live pass for thalamus: budgeted views, spotlight, burst, detail asks, field of view
pnpm selection-check    # live pass for basal ganglia: body-first, head+body channels, near-tie wait, striatum habits
pnpm map-check          # live pass for hippocampus map: cells, areas, familiarity, replay, route hints
pnpm amygdala-check     # live pass for amygdala: cue learning, extinction ("safe here"), generalisation, dread
pnpm cerebellum-check   # live pass for cerebellum: learned movement duration/displacement, mismatch, pace, give-up clocks
pnpm monitor-check      # live pass for insula and cingulate: 6 body feelings, fresh hurt & gathered trouble, control verdicts, inward review
pnpm cortex-check       # live pass for neocortex & prefrontal: motor steps, sensory surprise, chunks, notes, worth, check, stack, veto
pnpm replay-needs       # replay recorded logs through hypothalamus + modulators to verify tick-for-tick parity
pnpm replay-views       # replay recorded logs through the thalamus gateway
pnpm replay-selection   # replay recorded logs comparing basal ganglia against the old arbiter
pnpm replay-cortex      # replay recorded logs comparing cortical ladder areas against plain regions
pnpm brain-report       # summarise a run's log across every region, dial, store, warning and error
```

## Watching the brain regions & limits live (and recording to MP4)

`pnpm region-demo` stages **15 live brain-region scenes** (covering Chapters 02–15 of the **15 brain-region chapters** in [docs/learning](docs/learning/README.md)) on the sky plaza—auto-moving your spectator camera, showing region title cards and real-time neural telemetry above your hotbar, and optionally recording your screen straight to `.mp4` via `ffmpeg`:

1. Ensure the local 1.21.11 server container is running (`docker start familiar-m6` or `familiar-mc`) and join `localhost:25565` in Minecraft Java Edition 1.21.11.
2. Run `pnpm region-demo` to list all 15 region scenes, `pnpm region-demo reflex colliculus frontopolar language` to watch selected regions, or record the entire showcase automatically:

```sh
pnpm region-demo all --no-pause --record logs/brain-regions-demo.mp4
```

`pnpm demo` shows the limits listed in [docs/findings.md](docs/findings.md) in the real game, in
your own Minecraft client:

1. Open Minecraft Java Edition 1.21.11 and join `localhost:25565` (Multiplayer, Direct Connection).
2. Run `pnpm demo` to list the demos, `pnpm demo follow door` to run some, or `pnpm demo all`.

Each demo makes you a spectator at a good camera spot, says on screen what to watch for, keeps a
live readout above your hotbar (gap, gait, health, what the bot is doing), and ends with the
measured result. You are put back as you were afterwards. Demos marked "uses Jev" run the whole
brain and vary from run to run; the runner keeps count of how often each has shown its limit
(`data/demo-tally.json`). `--viewer <name>` picks who to show it to; `--no-pause` skips the wait
between demos.

`neuro-check` uses a bot named `Tester` (its learning is kept apart in `data/Tester/`; the `brave`
and `timid` scenes use bots of those names) and the server container named in `MC_CONTAINER`
(default `familiar-m6`). Scenes that need lava, water or room to run build a walled stone plaza in
the sky (x 40 to 80, z 36 to 44, y 150) and clear it afterwards. Things noticed along the way are
in [docs/findings.md](docs/findings.md).

