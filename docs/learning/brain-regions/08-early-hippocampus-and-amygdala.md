# Early hippocampus and amygdala

The hippocampus and amygdala sit side by side deep in the temporal lobe. The hippocampus maps where things are and indexes what happened there; the amygdala learns what cues predict danger or reward. Both evolved over 400 million years ago—long before mammalian neocortex—and in Familiar they run side by side as `hippocampus` (`@familiar/memory`) and `amygdala` (`@familiar/region-amygdala`).

## Two neighbours, two questions

![Side view of the brain showing the amygdala just in front of the hippocampus, deep in the temporal lobe](images/08-early-hippocampus-and-amygdala-01.png)

![the two structures and what each tells the other](images/08-early-hippocampus-and-amygdala-02.png)

- **Different lessons from one moment.** After an attack in a clearing, the hippocampus records the place and sequence of events, while the amygdala links the attacker, sounds, and area to threat.
- **Selective retention.** Most experience fades quickly; moments that trigger amygdalar arousal and noradrenaline are stamped into lasting hippocampal memory.

![evolution · 4 stages](images/08-early-hippocampus-and-amygdala-03.png)

- **Ancient vertebrate split.** Early jawed fish already divided the forebrain pallium between a spatial-mapping zone and a threat-conditioning zone; damaging one impairs tank navigation while sparing fear learning, and vice versa. Birds that cache food enlarged the spatial region, while mammals rolled the hippocampus behind an entorhinal gateway and expanded the basolateral amygdala alongside neocortex.
- **Bidirectional loop.** Amygdala-to-hippocampus signals mark which moments deserve durable storage; hippocampus-to-amygdala context marks dangerous places and arbitrates whether a learned fear or a learned safety rule applies here; together they feed past events and their stakes into prefrontal planning.

## The hippocampus: cognitive maps, episodes, and replay

### Space and novel shortcuts

- **Place and grid cells.** Hippocampal place cells fire at specific locations, while entorhinal grid, head-direction, and boundary cells measure distance, bearing, and enclosures.
- **Maps beat fixed routes.** Basal-ganglia route habits fail when a path is blocked; a cognitive map learned purely by unrewarded exploration supports novel shortcuts and detours around hazards.

### One-shot events and novelty

![how an event is stored and recalled](images/08-early-hippocampus-and-amygdala-04.png)

- **Fast indexing, separation, and completion.** Whereas cortex learns statistics slowly across many trials, the hippocampus binds distributed sensory traces in one exposure, separates similar episodes with distinct tags, and completes a whole memory from a partial cue.
- **Novelty detection.** Comparing expected context against current sensory input flags mismatches and recruits dopamine to store new discoveries.

### Replay in three directions

- **Backward replay** immediately after a salient reward or harm credits the trail of places that led there.
- **Rest and sleep replay** compresses recent trajectories ~20× faster than waking travel, rehearsing links and gradually consolidating recurring patterns into semantic facts in cortex.
- **Forward replay** sweeps along candidate paths before a journey starts to preview hazards ahead.

## The amygdala: valence, context, and generalisation

![how the amygdala learns · 2 inputs, 3 outputs](images/08-early-hippocampus-and-amygdala-05.png)

- **Pavlovian threat and reward learning.** Sensory cues and bodily outcomes converge on the same neurons. One to three pairings suffice to link a neutral cue to threat, while parallel populations link cues to food, relief, or social value.
- **Fast and slow paths.** Coarse thalamic signals trigger rapid defensive readiness milliseconds before detailed cortical recognition confirms or cancels the alarm.
- **Coordinated outputs.** Amygdalar output drives brainstem PAG defence (freezing or flight), hypothalamic stress load, noradrenaline alarm, acetylcholine focus, thalamic sensory priority, basal-ganglia avoidance/approach, and hippocampal memory stamping.
- **Context-gated extinction.** Repeated harmless encounters do not erase stored fear. Instead, prefrontal-hippocampal circuits lay down a place-tied safety memory ("safe here"), so fear returns in a different area, as safety fades over time, or after fresh harm. Cues present when expected danger fails to arrive become conditioned safety signals.
- **Similarity generalisation.** Unfamiliar creatures inherit part of the valence learned for physically similar ones so dangerous relatives do not each require a fresh injury.

## For Familiar

Both regions run deterministically at `layer: 0` on every tick in `apps/run-bot/src/brain.ts`, making no model calls and proposing no actions directly: `hippocampus` (`@familiar/memory`, `memory` in `bots.json`) runs first so `ws.place` is current, and `amygdala` (`@familiar/region-amygdala`, `amygdala` in `bots.json`) runs immediately after (see [How the Brain Works](../../brain.md)).

![the two in Familiar · what is built and where the pieces sit](images/08-early-hippocampus-and-amygdala-06.png)

### Hippocampus (`@familiar/memory`)

`createMemory`, `createMemoryRegion`, `createMap`, and `createPlaceKeeper` persist episodes, semantic facts, and named places in `data/<bot>/memories.json` and a spatial graph in `data/<bot>/map.json`, wired by `packages/minecraft-brain/src/{memories,place,map-routes,surprise}.ts`.

| Mechanism | In Familiar |
| --- | --- |
| One-shot episodes & emotional tagging | `playerMemories` (`took_damage`, `close_call`, `died`, `notable_reward`, `first_sight`, `skill_failed`, `goal_done`, `learned_what_hurts`, `learned_bad_food`) plus `surpriseKept` (sensory `surprise >= 0.7`) start at `0.15 + 0.3 × focus` (needing `\|outcome.value\| >= 0.5` below `focus = 0.2`). Over `60 s` (`TAG_WINDOW_MS`), strength rises to `max(alarm, readers.memory × matters)` (cap `0.8`); half-life scales as `memory.halfLifeDays × max(1, strength / 0.3)^3` (default base 2 game days) |
| Cue recall & planner context | `recall` ranks by decayed strength, recency, proximity, and `involving` (`+0.05` boost); `memoryNotes` supplies recalled episodes, top 3 `Fact`s, and `knownPlaces` (`base chest`, `bed`, opened chests, and memories `>= 0.6`) to `prefrontal`; `notableMemories` feeds `cingulate` `inward` reviews; `feelingNear` marks `memory.nearby` within 24 blocks |
| Cognitive map, areas & scene expectations | `createCellReader` (`CELL_BLOCKS = 8`) tracks per-dimension cells, reachable `spot`s, visits, dwell time, sightings, quick crossings (`MapLink`), and day/night `looks`/`had` shares (read by `region-sensory`). `labelAreas` (`map-areas.ts`) groups cells sharing `open` (`skyLight >= 8` and unenclosed) vs `covered` settings without `door` (`<= 4` blocks) or steep `climb` (`>= 3` blocks) barriers into stable `a1`, `a2`, ... areas; `createPlaceKeeper` sets `ws.place` (`{ cell, area, familiarity }`) and `UNFAMILIAR_SIGNAL` (`"unfamiliar" = 1 − familiarity`) |
| Order, facts & rest consolidation | `generalise` forms `Fact`s at `factSupport` (default 3; `-0.2` per contradiction, dropped `< 0.2`). With `memory.order > 0`, opposite-sign repeats stay separate, memories within `2 min` chain via `previous`, and `sequence` (`leads-to.ts`) builds `"leads to"` `after` facts that expose `5 s` precursor `signs` to `amygdala` and `[sign, what]` pairs to `cerebellum` `timing`. Consolidates one phase per tick (`prune`, `merge`, `generalise`, `sequence`, `replay`, `60 s` between rounds) while `alarm < 0.2` and (`focus < 0.2` or `inward` / `quiet`) |
| Backward, rest & forward replay + shortcuts | `map-replay.ts` (`memory.replay`): `replayBackward` marks up to 8 trail cells (`0.7^back`) with `led.good`/`led.harm` after unmerged outcomes `\|value\| >= 0.2` (using pre-death spot on `atPlaceBefore`); `replayInOrder` rehearses walked links at rest (`+0.5 × replay`); `previewRoute` warns `prefrontal` (`wayTo`, `checkPlan`) when routes cross `FEARED_CELL` (`>= 0.5`). `routeThrough` (`+120 s × harm` penalty) and `createMapRoutes` (`memory.waypoints`) pass locomotion `via` waypoints (`>= 3` cells, `<= 1.5×` straight-line) and up to 8 `avoid` circles (`6`-block radius within `64` blocks) |

### Amygdala (`@familiar/region-amygdala`)

`createAmygdalaRegion` and `createAssociations` store graded cue associations in `data/<bot>/associations.json`, wired by `packages/minecraft-brain/src/{amygdala,player-amygdala,alike,amygdala-shadow}.ts`.

| Mechanism | In Familiar |
| --- | --- |
| Multi-modal cues (`CUE_READERS`) | Offers `kind:<mob>`, `kind:player:<name>`, `kind:<block>` in view or striking, `block:<name>` (`direct` contact or `apart` nearby hazard), `food:<name>` (`through: "gut"`, `60 s` linger), `area:<id>`, `time:<band>` (`day`/`dusk`/`night`/`dawn`), `sound:<type>`, and hippocampal `sign:<label>` (`amygdala.signs`) |
| Shared prediction-error learning | `learnOutcome` (`amygdala.learn`, `amygdala.surprise`, scaled by `cingulate` `rateScale`) compares `playerOutcomes`—`feltSize` health loss (`sqrt(lost / 20)`), death (`1`, `final`), gut sickness (`sicknessOf(effect) × 0.5`), and `rank <= 0` need drops `>= 0.1` (`food_bar`, `health`, `night_light`, `tools`, `food_stock`, `torches`, `illness`, `affiliation`, outside `5 s` post-death; ignoring `OWN_DOING`/self-caused hurts and single accidental player hits)—against summed `5 s` `presence` predictions, sparing familiar harmless cues (`met`, up to 20) |
| Context-gated extinction & safety cues | Stored `harm` (`[-0.5, 1]`) is never erased; `learnHarmless` (`20 s` full meeting) raises `safe[area]` so expressed harm is `harm × (1 − safeHere)` (other areas count `1/3`; `safe` halves in 3 game days, `sure` in 5; fresh harm scales local `safe` by `1 − rate × share`, logging fear return as `returned`). Unfeared cues present when other cues predict `>= 0.2` harm with none arriving move `< 0` as safety signals |
| Similarity generalisation (`spread`) | `startOf` and `createAlike` initialise newly met creatures with up to `0.5 × spread × alike` of the closest known kind across height, width, movement category, ranged `shoots`, and `hostile` flag, alongside `inbornFears` (`innateThreats`, `innateHurts`, `innateBadFoods`) |
| Signals & `amygdala.readers` (`0`–`1`) | Shares `FEAR_SIGNAL` (`"fear"`), `APPEAL_SIGNAL` (`"appeal"`), and `MATTERS_SIGNAL` (`"matters" = max(fear, appeal)`), stamps `ws.attended.harm` and `ws.setSurprise("harm", surprise)`, and exposes sure (`>= 0.5`) `kind`/`block`/`food` associations to `prefrontal` (`worthLines`, `checkPlan`). Nine `bots.json` `amygdala.readers` weights (`NO_READERS` runs shadow logging via `amygdala-shadow.ts`) drive: `defence` (danger blend + `>= 0.12` `KNOWN_HARM` threats, while `beatable`/`shoots`/`kills` stay in `threats.json`), `wary` (`dread` on feared `area`/`sign`), `alarm` (`0.5 × fear`), `memory` (`matters` stamp), `thalamus` (`+0.6 × readers.thalamus × harm` view priority), `stress` (`fear` in hypothalamic load), `focus` (`appeal` `"promising"`), `blocks` (`knowsHurt` `>= 0.12`, keeping `innateHurts` fixed and sparing base blocks), and `foods` (`knowsBadFood` `>= 0.12`) |

Hard life-saving reflexes (`in_lava_or_fire`, `drowning`, `last_stand`, `cornered_fight`, `pain_withdrawal`, `buried`, `about_to_touch`, `falling_right`) never read the amygdala. In `bots.json`, `memory` tunes `halfLifeDays`, `map`, `order`, `replay`, and `waypoints`, while `amygdala` tunes `learn`, `surprise`, `safeHere`, `spread`, `signs`, and the nine `readers` (`0`–`1`). Verified by `pnpm map-check`, `pnpm amygdala-check`, `pnpm shadow-check`, `pnpm brain-report`, and `pnpm shadow-report`.

## Sources

- [Broglio et al., Amygdala and Emotional Learning in Vertebrates](https://idus.us.es/xmlui/bitstream/11441/74648/3/Amygdala%20and%20Emotional%20Learning%20in%20Vertebrates.pdf)
- [Porter & Mueller (2020), The Everted Amygdala of Ray-Finned Fish (PubMed)](https://pubmed.ncbi.nlm.nih.gov/35760049/)
