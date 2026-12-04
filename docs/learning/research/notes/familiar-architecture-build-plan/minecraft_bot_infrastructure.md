# Minecraft Java Edition Bot Infrastructure

Familiar runs embodied autonomous agents as real headless players on an unmodified Minecraft Java Edition `1.21.11` server. Every bot connects over the standard protocol via `mineflayer` and `mineflayer-pathfinder`, perceives only vanilla-accessible world and body state through `@familiar/minecraft`, acts exclusively through stoppable body primitives and a single locomotion controller, and is verified against authoritative server state over RCON.

---

## 1. Mineflayer 1.21.11 & `mineflayer-pathfinder` Realities

`@familiar/minecraft` pins its runtime dependencies to a minimal, auditable surface on Node `>=22`:
- `mineflayer` (`^4.39.0`) for headless Java Edition protocol connection, entity/chunk tracking, inventory/container windows, crafting, digging, block placement, and physics ticks (`connect.ts` launches `mineflayer.createBot({ host, port, username, hideErrors: true })`).
- `mineflayer-pathfinder` (`^2.4.5`) solely as the low-level A* walking rhythm under Familiar's own locomotion controller.
- `vec3` (`^0.1.10`) for 3D block and entity geometry.

Familiar deliberately avoids unmaintained or opaque wrapper plugins (`mineflayer-collectblock`, `mineflayer-pvp`, `mineflayer-auto-eat`, `mineflayer-tool`, `mineflayer-armor-manager`, `mineflayer-statemachine`) so that every movement, tool switch, meal, and combat swing passes through the brain's own arbitration and body-safety checks.

### Protocol & Packet Fixes Verified on 1.21.11

On Minecraft `1.21.11`, several Mineflayer fields misreport server state. `@familiar/minecraft` isolates direct packet and entity-metadata readers so the rest of the codebase receives accurate physical readings:
- **Breath, fire, freezing & respawn cleanup (`body.ts`)**: `bot.oxygenLevel` updates from *any* entity's air metadata, so `airOf` reads `bot.entity.metadata[1]` directly (`300` ticks = `20` air). `isBurning` reads bit `1` of `metadata[0]`, `freezingOf` reads `metadata[7]` (`140` powder-snow ticks), and `effectsOf` maps active status-effect IDs. Because respawn packets omit default metadata, `resetBody` clears fire, air, freeze ticks, and status effects on `death` and `spawn`.
- **Damage sources, explosions & knockback (`body-events.ts`)**: `rememberDamageTypes` reads `registry_data` at login so `damage_event` packets resolve exact damage kinds (`cactus`, `hot_floor`, `fall`, `mob_attack`) and attacker IDs (`sourceCauseId - 1`). Explosions come from `explosion` packets. On `1.21.11`, Mineflayer divides `entity_velocity` by the legacy `8000` scale, zeroing knockback; `trackBodyEvents` restores the raw velocity vector and detects uncommanded ground shoves (`pushed` when moved `>= 0.5` blocks in `300 ms`).
- **Projectiles, sound bearings & earshot speech (`senses.ts`)**: Because `1.21.11` mismaps sound names and divides projectile `spawn_entity` velocities by `8000`, `trackSenses` ignores sound names and instead reads `sound_effect` coordinates (`x/8, y/8, z/8`), `explosion` centers, `lightning_bolt` spawns, `entityHurt` positions, `blockUpdate` door/gate swings within `8` blocks, and raw `spawn_entity` velocities (`headingFor` passing within `2.5` blocks). Every `5` physics ticks (`250 ms`), it samples entities within `32` blocks for ego-decoupled `closing` and `speed`, and filters `chat` strictly by physical earshot (`EARSHOT_BLOCKS = 24`, kept `12 s`, max `80` chars).
- **`2x2` inventory craft `stateId` sync & client-side emitted block light (`primitives/craft.ts`, `encode/bearing.ts`)**: On `1.21.9+` / `1.21.11`, Mineflayer confirms `3x3` crafting-table clicks via `_syncWindow` before closing the table but leaves the final put-away click on `2x2` player-inventory crafts unconfirmed, causing consecutive `2x2` crafts (`oak_log -> oak_planks -> stick -> crafting_table`) to desync `stateId`; `doCraft` explicitly calls `bot._syncWindow?.(bot.inventory)` after `2x2` crafts. Similarly, because `1.21+` servers do not send `update_light` packets for single-block `block_change` placements (`torch`, `campfire`, `lantern`, lit `furnace`), `blockLightAt` combines chunk light with nearby unoccluded light emitters so `night_light` responds immediately when a torch or campfire is placed.

### Event-Loop Blocking & Pathfinder Constraints

`mineflayer-pathfinder` runs A* search synchronously on the Node thread for up to `tickTimeout` (`40–50 ms` per tick, `thinkTimeout` `5000 ms`), and its built-in door handling (`canOpenDoors`) is documented upstream as unreliable. Running dozens of active pathfinding bots inside one Node event loop serializes their A* slices and starves `physicsTick` updates. Familiar therefore runs one Node process per bot (`apps/run-bot`), keeps `canOpenDoors` off, and handles doors explicitly inside its own locomotion controller.

---

## 2. Embodiment Boundary & Vanilla-Accessible State Encoding

Architectural separation between body and brain is enforced at test time by `apps/run-bot/src/module-rule.test.ts`:
- `@familiar/minecraft` is purely the Minecraft body and world (`embodimentRuleViolations`), importing only `@familiar/contracts` and never any brain region or translator package.
- `@familiar/minecraft-brain` holds all Minecraft-to-brain translators (reflex and medulla rules, homeostatic needs, amygdala/cerebellum/insula/cingulate/frontopolar/TPJ adapters, thalamus channels, and condition vocabulary).
- All 24 other `@familiar/*` packages are game-agnostic (`moduleRuleViolations`), and no brain region imports another brain region (`regionRuleViolations`)—regions communicate solely through `Workspace`.

### `encodeState` (`SCHEMA_VERSION = 19`)

Each tick (`500 ms` normal cadence, accelerating down to `150 ms` under high noradrenaline alarm), `encodeState` (`packages/minecraft/src/encode/encode-state.ts`) snapshots up to `NEARBY_CAP = 32` nearest items per category into a compact `MinecraftStateData` object containing only vanilla-observable facts:
- **`time`**: `isNight`, `lightLevel` (brighter of `blockLight` and night-dimmed `skyLight`), `nightProgress` (`0` at tick `12,500` dusk to `1` at `23,500` dawn), `dayTick`, and `blockLight`.
- **`self`**: whole-block `position`, `dimension`, `health`, `food`, `saturation`, `air`, active `effects`, `freezing`, `heldItem`, `bestWeapon`, `inventory`, `inventoryFullPct`, safe `foodItems` vs learned/innate `badFoodItems`, `distanceToBase`, `biome`, `skyLight`, `enclosed` (roof + 3 walls within `6` blocks), `asleep`, `deaths`, `onFire`, `inLava`, `inWater`, `falling`, `support` (`solid`, `loose`, `slippery`, `slow`, `liquid`, `climbing`, `riding`, `none`, plus nearby `edges`), `velocity`, mid-air `landing` forecast, `displaced`, `balance`, `gaze` (`id`, `yaw`, `pitch`), `locomotion` status, `lastHurt`, `touching`, `inBlock`, `pushed`, `motion`, `sinceSleepMinutes`, and `healing`.
- **`nearby`**: `hazards` (lava, fire, `>=3`-block drops within `8` blocks, and learned hurtful blocks within `3`), `mobs` (`hostile`, `reachable`, plus `Sighted` `bearing`, `seen` within `±110°` horizontal FOV + `clearLine` raycast, `closing`, `speed`, `elevation`, `light`, `lastSeen`), `blocks` (`scanUsefulBlocks`: priority chests, lit campfires/hearths, `crafting_table`/`furnace`/`smoker`/`blast_furnace` workstations, deduplicated `*_bed` blocks, exposed ores, ripe crops, and bells, plus quota-capped accessible lower tree logs `<= 3` and pickaxe-harvestable exposed stone/cobblestone/gravel `<= 2` within `16` blocks so abundant terrain never crowds out camp blocks), `players` within `24` blocks (`name`, `heldItem`, and raycast `lookingAt` target), recent `spoken` utterances paired with speaker `pointingAt` gaze, `sudden` visual transients (`appeared`, `started_moving`, `changed`, `looming`), and `heard` sounds.

Downstream subcortical regions consume these vanilla readings cleanly without fabricated survival meters:
- **`medulla`** (`@familiar/region-brainstem`, `@familiar/minecraft-brain/src/medulla.ts`) shares only the 4 vanilla-accessible vital signals—`air`, `hunger`, `hurt` (missing health scaled by `1 - analgesia`), and `sick` (harmful status effects)—plus `urge` (strongest active soft upkeep rule among `need_air`, `eat_to_heal`, `cure`, and `eat_when_starving`).
- **`hypothalamus`** (`@familiar/minecraft-brain/src/needs.ts`) evaluates 7 innate `playerNeeds` (`food_bar`, `health`, `danger`, `night_light`, `tools`, `food_stock`, `torches`), `bodyNeeds` (`illness` from `sick`), and `socialNeeds` (`affiliation` over dusk/nightfall when `bonds.json` is active).
- **`reticular`** (`@familiar/region-brainstem/src/arousal.ts`, `reticular-region.ts`) computes `sleepy` from dusk/nightfall (`0.68 * nightness`, damped by threat and slow stress) and `wakeDrive` from `alarm`, `threat`, `startle`, acute `hurt` drops, and `urge`, gating cortical call rates via `upper_rate` and `upper_paused`.
- **`insula`** (`@familiar/region-insula`, `@familiar/minecraft-brain/src/insula.ts`) translates body and affective signals into 6 named feelings (`hungry`, `hurting`, `sick`, `short of breath`, `afraid`, `tense`) with hysteresis (`0.25` on, `0.15` off), `comfort`, `mood`, and unexplained `uneasy` shifts.
- **`thalamus`** (`@familiar/region-thalamus`) filters the 32-cap state into character-budgeted views for `instinct` (`1,500` chars) and `prefrontal` (`4,000` chars), attaching `insula` feeling lines (`tell = 1` strips redundant raw `health`, `food`, `air`, `healing`) and `tpj` `ws.social` summaries.

---

## 3. Stoppable Primitives & Single Body Doorway

`doorwayViolations` and `travelViolations` verify that no skill outside `packages/minecraft/src/primitives/` and `packages/minecraft/src/locomotion/` ever calls `bot.dig`, `bot.placeBlock`, `bot.setControlState`, or `bot.pathfinder` directly.

### The 19 Body Primitives

`primitives` (`packages/minecraft/src/primitives/index.ts`) exposes 19 atomic, `AbortSignal`-cancellable actions partitioned across three body channels so `@familiar/basal-ganglia` can run non-conflicting actions concurrently (such as a `head` glance alongside a `legs` walk when `--same-time` or `selection.channels` is active):
- **`head`**: `look_at`, `turn` (plus `doSpeak` in `primitives/speak.ts` for grounded world chat).
- **`legs`**: `step`, `step_toward`, `jump`, `sneak`, `brace`, `pick_up`.
- **`hands`**: `equip` (plus `doEquipSlot` for armor/off-hand slots), `drop_item`, `use_item`, `use_on`, `hit`, `break_block`, `place_block`, `open` (plus `doOpenFurnace` / `doPutFurnaceInput` / `doPutFurnaceFuel` / `doTakeFurnaceOutput` in `primitives/furnace.ts`), `move_item`, `close`, `craft`.

Before acting, primitives consult `postureCheck` (refusing unsafe digs under falling blocks, liquid release, or balance-losing ledges) and apply temporary stance guards (sneaking at edges). Every primitive execution—whether invoked standalone or inside a composite skill—is wrapped by `watched()` (`primitives/watch.ts`), which snapshots local state before and `100 ms` after completion, checks outcome expectations (`learnedCheck` from the cerebellum or static `SPECS`), and appends a `MovementNote` (`movements.ts`) read each tick by `@familiar/region-cerebellum`.

### Composite & Learned Skills

Built on top of primitives and locomotion, `minecraftSkills` (`packages/minecraft/src/skills/index.ts`) registers:
- **19 menu skills** selectable by deciders:
  - **Core & camp navigation (`10`)**: `go_to`, `return_to_base`, `idle`, `eat`, `consume`, `flee`, `attack` (with automatic post-combat loot pickup), `sleep`, `deposit_items`, and `take_items`.
  - **Embodied Survival progression (`6`)**: `harvest` (tool-tier-gated mining/chopping with vertical trunk follow-through, farmland seed replanting, and multi-drop sweep), `collect_drops` (sweeps visible ground items), `craft_item` (multi-ply `log -> planks -> stick -> crafting_table` conversion, camp table spatial memory, and auto-picked Wood/Stone/Iron tool, torch, shield, armor, and workstation progression), `place_fixture` (places carried campfires, beds, chests, furnaces, and night/underground torches while adopting `base.camp`/`bed`/`chest` and persisting `data/<bot>/base.json`), `smelt` (batch smelting in furnaces/smokers/blast furnaces and raw-meat cooking on lit campfires), and `equip_gear` (equips strictly stronger armor tiers and off-hand `shield`).
  - **Social & language (`3`)**: `gather_at_hearth` (dusk/night or peer hearth gathering), `share_food`, and `speak`.
- **12 reflex-only skills** (`reflexOnly: true`): `escape_hazard`, `surface`, `withdraw`, `dig_out`, `recoil`, `steady`, `air_steer`, `flinch`, `freeze`, `hold_still`, `take_cover`, and `recuperate`.
- **Data-only learned chains** (`data/<bot>/learned-skills.json`): motor sequences that repeatedly satisfy a step's `doneWhen` (`chains.json`, 3 completions) are named once by the prefrontal planner and executed as JSON primitive chains via `createChainSkill` (`CHAIN_RUN` resolves `nearest:<kind>` per step; `tidyBody` closes open containers and stops locomotion on exit), retiring automatically if they fail repeatedly.

---

## 4. Locomotion Controller

`createLocomotion` (`packages/minecraft/src/locomotion/controller.ts`) is the sole component that drives travel (`goTo`, `follow`, `awayFrom`, `stop`, `pause`, `setDrive`, `avoid`, `avoidArea`, `setHeadOverride`):
- **Patterns & neuromodulatory gaits**: Continuously switches among `walk` (A* pathfinding), `swim` (water steering), and `dash` (straight-line emergency sprint) at `250 ms` (`walk`) or `100 ms` (`steer`) polling. `Drive` (`speed`, `caution` in `[0, 1]`) is updated every tick from alarm, dopamine, acetylcholine focus, and drowsiness (`locomotion` settings in `bots.json`), selecting `walk`, `jog`, or `sprint` (`canSprint` requires `food > 6`).
- **Two `Movements` rule sets (`locomotion/rules.ts`)**: Both `normal` and `careful` disable `allowParkour`, protect base blocks and all `*_door` blocks in `blocksCantBreak` (doors along a route are detected by `findDoorWay` and traversed cleanly via `passDoor`), enforce `postureCheck` via `exclusionAreasBreak`/`Place`, and weight `exclusionAreasStep` against `avoid` marks (`+60`) and innate/learned hurtful blocks (`+200` on/in, `+40` adjacent). `careful` activates automatically when `caution > 0.6` or within `16` blocks of `home`, disabling digging, `1x1` towers, and scaffolding so bots never tear up their camp.
- **Local stumble recovery, map waypoints & cerebellar pace**: Every `250 ms`, `createStuckSense` checks physical progress scaled by `@familiar/region-cerebellum`'s surface-specific `LearnedPace` (`behind` measured in standard-deviation spreads). Stumbles trigger up to 3 local recoveries before marking the block avoided for `5` minutes; `pause(ms)` freezes movement keys immediately during a startle `flinch` and resumes the route afterward; and `@familiar/memory` supplies `RouteHint` (`via` waypoints and `avoid` danger radii) for out-of-sight destinations.

---

## 5. Server Setup, Scaling & RCON Test/Spectator Harness

### Offline-Mode Server & Process Isolation

Familiar runs against a local Dockerized `itzg/minecraft-server` (`VERSION=1.21.11`, `ONLINE_MODE=false`, `EULA=TRUE`, Java 21; container `familiar-mc` or `familiar-m6`) on localhost. Self-hosted `online-mode=false` avoids Microsoft account bottlenecks and automation restrictions while allowing unlimited named bots (`--name Ada`, `--name Player`). Because Minecraft's main tick loop is single-threaded (`50 ms` for `20 TPS`), server work scales with distinct loaded chunk regions (`simulation-distance²`); a campfire band clustered around a shared hearth keeps one region loaded cheaply, while each bot runs in its own Node process with atomic `.tmp`-then-`rename` saves (`SAVE_LEARNING_MS = 30_000`) in `data/<bot>/` and per-tick JSONL logs in `logs/`.

### RCON Sky-Plaza & Dual-Bot Observer Harness

Live integration and lesion suites (`apps/run-bot/scripts/live.ts`, `primitive-check/world.ts`) drive the `1.21.11` server deterministically via `docker exec <MC_CONTAINER> rcon-cli`:
- **Isolated sky plaza (`buildPlaza` / `freshPlaza`)**: Force-loads chunks `39..81, 35..45`, disables random mob spawns, and builds a walled stone-and-glass arena at `x: 40..80, z: 36..44, y: 150` to stage and reset hazards, chests, darkness, and threats cleanly.
- **Authoritative server & observer checks**: `world.ts` asserts server NBT (`data get entity`, `data get block`, `clear <bot> <item> 0`) and pairs `Tester` with a second Mineflayer bot (`Observer` in `gamemode spectator` at `y + 6`) to verify external block changes, item drops, hurts, and positions across all `*-check` suites (`reflex-check`, `medulla-check`, `arousal-check`, `defence-check`, `posture-check`, `locomotion-check`, `skill-check`, `dopamine-check`, `thalamus-check`, `amygdala-check`, `cerebellum-check`, `monitor-check`, `cortex-check`, `neuro-check`).
- **Offline replay & live A/B recording**: `replay-needs`, `replay-views`, `replay-selection`, `replay-cortex`, and `brain-report` verify saved `.jsonl` logs offline. `pnpm demo` and `pnpm region-demo` (`apps/run-bot/scripts/region-demo.ts`) stage 14 paired Lesion-OFF vs Intact-ON brain-region A/B scenes in 1st-person AI POV or spectator camera with Bossbar/Scoreboard neural HUDs and optional `ffmpeg` `.mp4` capture (`--record`, `--headless`).
