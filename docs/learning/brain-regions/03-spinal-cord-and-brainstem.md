# Spinal cord and brainstem

Nov 14, 2026 · @Stephen Qiao

The oldest, fastest layer of the nervous system: how it keeps the body alive and reacts before slower circuits finish noticing, and how Familiar implements it.

## At a glance

A deliberate visual reaction takes ~213 ms ([Woods et al. 2015](https://public-pages-files-2025.frontiersin.org/journals/human-neuroscience/articles/10.3389/fnhum.2015.00131/text)), too slow for hazards already touching the body. The spinal cord and brainstem run vital upkeep, balance, walking rhythm, startle, orienting and immediate defence on millisecond loops—not as a sealed machine, but with gains and triggers continuously tuned from above.

![Side view of the brain with the midbrain, pons, medulla and superior colliculus highlighted, and the cerebellum shown for reference](images/03-spinal-cord-and-brainstem-01.png)

The spinal cord continues downward from the medulla below the diagram.

| Part | Main biological role | Timescale |
| --- | --- | --- |
| Spinal cord | Stretch and withdrawal reflexes; central pattern generators for walking | ~20–70 ms |
| Medulla | Continuous vital upkeep (breathing, circulation, protective clearance) | Continuous |
| Pons | Cortex–cerebellum relay; sleep/wake transitions; locus coeruleus alarm; startle | Tens of ms |
| Midbrain | Superior/inferior colliculus orienting; PAG freeze/flight/fight and analgesia | Tens of ms |
| Reticular formation | Continuous wakefulness, sleep gating, muscle tone and posture | Seconds to hours |

## Spinal cord and brainstem circuits

### Spinal reflexes and walking rhythm

- **Coordinated local reflexes:** the monosynaptic **stretch reflex** resists sudden perturbations to keep posture upright; **pain withdrawal** pulls a limb back before pain is consciously felt; **crossed-extensor** support and **reciprocal inhibition** stiffen the opposite limb and relax antagonists so reflexes stabilise the body rather than fighting themselves.
- **Staged timing:** in monkeys, a sudden arm push triggers a task-blind spinal response at ~20 ms, followed by a goal-aware transcortical wave through motor cortex at ~40–70 ms ([Pruszynski 2014](https://www.frontiersin.org/journals/integrative-neuroscience/articles/10.3389/fnint.2014.00072/full)).
- **Central pattern generators (CPGs):** spinal circuits generate the alternating rhythm of locomotion locally. Higher areas send compact commands ("go", "faster", "turn", "stop") while foot sensation adjusts each step.

### Brainstem systems

- **Medulla (vital upkeep):** continuously regulates breathing and internal homeostasis; voluntary goals can hold an urge briefly, after which automatic upkeep takes back control.
- **Reticular formation and pons (arousal and posture):** maintain continuous wakefulness vs sleep, house neuromodulatory nuclei, and adjust background postural tone ahead of movement so reaching or stepping does not tip the body over ([Shadmehr, Smith & Krakauer 2010](https://groups.seas.harvard.edu/motorlab/Reprints/annualrev10_unformatted.pdf)).
- **Startle and StartReact:** sudden intense stimuli trigger an immediate protective flinch or full-body brace, and can release a movement already prepared by cortex (**StartReact**) far faster than deliberate initiation.
- **Colliculus and PAG (orienting and defence):** the **superior and inferior colliculi** map where sudden sights and sounds appear, turning eyes and head before object recognition. The **periaqueductal gray (PAG)** selects freeze, flight or fight according to threat proximity and escape routes while engaging emergency **analgesia** so pain does not block escape.

### Top-down tuning from higher brain areas

Higher circuits do not micromanage muscles; they tune lower loops:

1. **Adjustable gain and context:** task goals scale or reverse reflex strength within 40–70 ms, and descending inhibition holds unwanted reflexes back until needed.
2. **Pre-loaded triggers:** cortex can arm a ready-made `if–then` action for the brainstem to fire on sight or startle.
3. **Short commands down:** deliberation picks targets and steps while spinal/brainstem controllers handle gait, balance and footwork.

## For Familiar

Familiar splits this layer between the physical Minecraft body in `@familiar/minecraft`, game-free layer-0 regions in `@familiar/region-reflex` and `@familiar/region-brainstem` (`everyMs: 0`, zero model calls), and translators in `@familiar/minecraft-brain` (see [How the Brain Works](../../brain.md)).

| Biological system | Familiar module & `bots.json` | Live behaviour in code |
| --- | --- | --- |
| Spinal motor doorway | **Primitives** (`@familiar/minecraft/src/primitives/`) | 19 `primitive: true` actions across `head` (`look_at`, `turn`), `legs` (`step`, `step_toward`, `jump`, `sneak`, `brace`, `pick_up`) and `hands` (`equip`, `drop_item`, `use_item`, `use_on`, `hit`, `break_block`, `place_block`, `open`, `move_item`, `close`, `craft`), plus `doSpeak` (`speak.ts`). Enforces one body doorway and records before/after `changes` snapshots for `@familiar/region-cerebellum`. |
| Central pattern generators | **Locomotion** (`@familiar/minecraft/src/locomotion/`, `locomotion.ts`; `locomotion`) | Single travel controller (`goTo`, `follow`, `awayFrom`, `avoid`, `pause`, `stop`, `setDrive`) switching `walk`, `swim` and `dash`, setting gaits and caution from `alarm`, `dopamine`, `hunger`, `focus`, `wary`, `unsteady` and `arousal`, opening doors, and running 3-step stuck recovery. |
| Stretch, withdrawal & survival reflexes | **`reflex` region** (`@familiar/region-reflex`, `reflexes.ts`, `protective-reflexes.ts`; `reflexes`, `data/<bot>/hurts.json`) | Publishes `reflex` (`1` on hard fire). Hard rules (`urgency = 1`): `in_lava_or_fire` (`escape_hazard`), `drowning` (`surface` at air ≤ 6), `last_stand` (`flee` at health ≤ 6 with hostile ≤ 4 blocks unless cornered), `cornered_fight` (`attack`), `pain_withdrawal` (`withdraw`), `buried` (`dig_out`), `about_to_touch` (`recoil`, 1 block or 2 while `sore`), and `falling_right` (`air_steer`). Soft rules: `defence_fight`, `defence_flee`, `defence_freeze`, `recuperate`, `hold_ground` (`steady`, `0.8` or `0.9` while `sore`), and `edge_guard` (`steady` before ≥ 3-block drops, `0.6`). |
| Medulla (vital upkeep) | **`medulla` region** (`medulla-region.ts`, `medulla.ts`; `medulla`, `data/<bot>/bad-foods.json`) | Runs every tick including sleep. Shares **only** the four vanilla-accessible vital signals—`air`, `hunger`, `hurt` (`1 - health`, dulled by `1 - analgesia` on the shared signal) and `sick` (harmful status effects)—plus `urge`. Fires soft upkeep urges: `need_air` (`surface` at air 12..7, `0.3..0.9`), `eat_to_heal` (`eat` `level:18`, `0.5`), `cure` (`consume` `item:milk_bucket`, `0.7`), and `eat_when_starving` (`eat` at food ≤ 6, `0.9`, waking a starving sleeper). |
| Vestibular & posture control | **Posture** (`@familiar/minecraft/src/posture/`, `posture.ts`; `posture`, `data/<bot>/surfaces.json`) | Tracks `self.support`, `self.balance`, `self.landing` and `self.displaced`; runs `postureCheck` before risky block/step edits; holds edge `sneak` stance; steers falls (`falling_right`); shares `unsteady` (`1 - balance`); and learns `loose`, `slippery` and `slow` surfaces. |
| Startle, gains & StartReact | **`brainstem` region** (`brainstem-region.ts`, `startle.ts`, `gain.ts`; `brainstem`) | Computes `createReflexGain` (`0.3..1.5`). Judges sudden detectors (`hostile_up_close`, `hurt_unseen`, `unexpected_damage`, `loud_nearby`, `looming`) by `intensity × potentiation × (1 - warning) × (1 - habituated) × brainstem.startle` (with self-caused suppression and `arousalStartle`) to propose `flinch` (`0.25..0.6`, urgency `0.9`, ~150 ms pause) or `brace` (`> 0.6`, urgency `1`, 250–500 ms). Fires `onStartle` `ifThen` rules at `1` and sight `ifThen` rules at `0.95`, sharing `startle`, `startle_from_<cause>`, `loaded_response`, `stuck`, `sore` and `unsteady`. |
| PAG defence circuits | **Defence** (`defence.ts`, `defence/`; `defence`, `data/<bot>/threats.json`) | Sizes threats (`possible`, `seen`, `coming`, `on_it` via time-sliced `canReach`/`escapable` routes, learned `danger`/`beatable`, and `bravery`/`desperate`-scaled `flightDistance`) to choose `wary`, `avoid`, `freeze` (`defence_freeze`), `flee` (`defence_flee` or overhead `take_cover`) or `fight` (`defence_fight` / `cornered_fight`), plus `analgesia` (up to `0.7`) and post-combat `recuperate` (`recovering`), sharing `threat`, `wary`, `analgesia` and `recovering`. |
| Reticular formation | **`reticular` region** (`arousal.ts`, `reticular-region.ts`, `reticular.ts`, `bedtime.ts`; `arousal`, `data/<bot>/body.json`) | Tracks continuous `arousal` (`asleep`, `drowsy`, `awake`, `alert`, `over-aroused`) from `wakeDrive` (`alarm`, `threat`, `startle`, acute `hurt` health drops, `urge`, `orienting`, demanding work) against `sleepDrive` (`sleepy = 0.68 × nightness` over dusk/night, `0` by day or when `threat >= 0.8`, damped by `stress`). Manages flip-flop `sleep` proposals, sleep `depth` (`0.9` → `0.4`), `sleptAtAge` (`body.json`), and `createRateGate`, sharing `arousal`, `sleepy`, `depth`, `upper_rate`, `upper_paused`, `quiet` and `frazzled`. |
| Superior & inferior colliculus | **`colliculus` region** (`colliculus-region.ts`, `colliculus.ts`; `colliculus`) | Scores seen, heard and felt percepts on a 2D angle/elevation map with habituation (`ws.damped`), sets `ws.attended` (with sky/ground `lean`), shares `orienting` and `looming`, and proposes `look_at` on the `head` channel (see [Superior colliculus](./05-superior-colliculus.md)). |

### Control rules and downstream consumers

- **Tunable soft gains vs hard overrides:** hard rules (`kind: "hard"`) always emit `urgency = 1` (`settledEarly` in `@familiar/basal-ganglia`, ignoring `ws.goal.holdBack`). Soft reflexes scale by `(0.6 + 0.8 × max(alarm, threat)) × braveryFactor × holdBackFactor` (clamped `0.3..1.5`, capped at `SOFT_CAP = 0.95`); medulla urges take `holdBack` (`0.3×` at full hold-back) without `alarm` or `bravery`.
- **Prepared `ifThen` responses and learned routines:** goals arm `ifThen` triggers (`3 s` cooldown), kept active across non-protected detours by `@familiar/region-frontopolar` (`prospective.ts`). Above hand-written primitives and reflexes, `@familiar/region-motor` (`chunks.ts`) chunks repeated non-reflex step chains into `data/<bot>/learned-skills.json` (`@familiar/core/src/chain.ts`).
- **Downstream signal readers:** medulla `air`, `hunger`, `hurt`, `sick` and `urge` feed `@familiar/region-hypothalamus` (`illness`, `stress`), `@familiar/region-insula` (its six named feelings: `hungry`, `hurting`, `sick`, `short of breath`, `afraid`, `tense`), `@familiar/region-cingulate` (fresh `hurt` jumps as `"being hurt"` and `urge >= 0.5`), and `basal-ganglia` (`urgeLoosensStay`), while `reticular` `quiet` gates wakeful memory consolidation (`@familiar/memory`) and `frazzled` narrows instinct/planner complexity.

## Sources

- [Pruszynski 2014, Fast and goal-dependent responses to a push on the arm](https://www.frontiersin.org/journals/integrative-neuroscience/articles/10.3389/fnint.2014.00072/full)
- [Woods et al. 2015, Factors influencing the latency of simple reaction time](https://public-pages-files-2025.frontiersin.org/journals/human-neuroscience/articles/10.3389/fnhum.2015.00131/text)
- [Shadmehr, Smith & Krakauer 2010, Error correction, sensory prediction, and adaptation in motor control](https://groups.seas.harvard.edu/motorlab/Reprints/annualrev10_unformatted.pdf)
- Diagram drawn from the MNI152 template and Harvard-Oxford atlas (midbrain, pons and medulla borders approximate).
