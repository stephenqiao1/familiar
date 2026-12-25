# From resource search to pickup

22 December 2026 · [Roadmap](roadmap.md) · [Per-run measurements](exploration-trials.csv) · [Earlier ten pairs](search-validation.md)

**Keep named search skipping opt-in.** The updated bots found spruce in all eight hosted runs. One still failed to collect the full order. Aggregate fast cost was lower with skipping, but the two biggest reductions came from seeds with zero named search bypasses.

## Implementation

- [Route selection](../packages/minecraft-brain/src/map-routes.ts) compares remembered patches with unexplored directions. The patch score uses fading counts, travel distance, remembered harm and connectivity. The new ground score uses distance from visited or feared cells divided by travel effort. Both use a bounded [terrain survey](../packages/minecraft/src/exploration.ts) of the visible approach. Swimming, slopes and hazards cost more. Matching timber or foliage increases expected timber availability. These are heuristics. The bot does not know the test placements.
- [Spatial memory](../packages/minecraft-brain/src/place.ts) retains a position for each observed stationary kind in a cell. A successful search can record the actual block between regular snapshots. Existing saves without coordinates still use the observer's position. Searches respect species, dimension, fading and home range. The last eight unsuccessful destinations are avoided for up to a minute unless a new matching discovery clears the miss.
- [Search movement](../packages/minecraft/src/skills/look-for.ts) now handles both arrival and discovery. The locomotion callback replaces the normal range check, so the previous bot could stand at an empty waypoint until its 40-second timeout. A new-ground walk now finishes within six horizontal blocks even if elevation changes. On the first leg it checks for newly visible, costly terrain after moving eight blocks.
- [Selection](../apps/run-bot/src/brain.ts) protects a progressing, planned and still needed named harvest against incidental movement cues. [Follow-up](../packages/minecraft-brain/src/work.ts) can propose harvesting a sought material or collecting an existing matching drop. [Targeted pickup](../packages/minecraft/src/skills/collect-drops.ts) requires a matching inventory increase. A disappearing entity alone cannot satisfy it.

## Hosted comparison

Each seed supplied one snapshot for all three launches. The baseline used the prior controller with search skipping in shadow mode. The updated modes used the same compiled changes and differed only in the named search setting. Baseline ran first. Updated modes alternated order across seeds. All modes kept the separate position guard. Three seeds revisit earlier problem cases and 31810 is new. Only one launch per mode per seed was run.

Minecraft Java 1.21.11, easy difficulty, clear dawn, stage 3, one fresh bot with an iron axe and eight bread. The bot chose its own route to acquire four spruce logs on natural terrain with placed trunks outside initial perception. Each launch stopped at four logs or 120 seconds, capped at 320 Jev and 10 OpenAI requests. Personal histories were excluded.

| Measure | Baseline | Updated shadow | Updated skip |
|---|---:|---:|---:|
| Completed orders | 3/4 | 3/4 | 4/4 |
| Logs in inventory | 12 | 14 | 16 |
| Median seconds among completions | 23.62 | 29.12 | 23.25 |
| Median seconds including timeouts | 38.74 | 39.82 | 23.25 |
| Ticks in water / scored ticks | 245/462 | 49/484 | 170/411 |
| Damage / deaths | 0 / 0 | 1 HP / 0 | 0 / 0 |
| Fast requests before cutoff | 444 | 480 | 330 |
| Reported Jev input tokens | 569,398 | 714,789 | 437,057 |
| Estimated fast cost | $0.02391 | $0.03002 | $0.01836 |
| Named search candidates or bypasses | 75 | 19 | 56 |
| Other committed skips | 15 | 0 | 21 |

All 12 server inventories matched the traces. All scored Jev calls supplied usage. At the [previous trial rate](search-trials.md) of $0.042 per million input tokens, updated shadow cost 25.5% more than baseline. Skip cost 38.9% less than updated shadow. The updated shadow arm changed no main action on its 19 candidate calls.

**Attribution matters.** Of the 56 named bypasses, 54 occurred on the savanna and two in the birch forest. On those two seeds combined, skip used 298,813 tokens against 144,524 in updated shadow. The desert and stony shore runs produced the aggregate savings with zero named bypasses. These small, divergent journeys cannot establish a repeatable saving from the guard.

**Discovery and collection.** In all eight updated runs a targeted harvest started within 1.3 seconds of the first completed spruce search. Seven orders reached four logs. On the stony shore the baseline never found spruce. Updated shadow found it at 21.6 seconds, mined four logs and picked up two. It subsequently returned toward the depleted trunk. The final revision removes exact mined positions from nearby observing cells while retaining other sightings. That cleanup was added after the hosted comparison.

**Measurement details.** CSV times start at launch. `found` is the first successful named spruce search event. It can be blank if a bot obtains wood without one. `aim` is the first harvest start explicitly targeting spruce or a position observed as spruce. `pickup` is the first inventory gain. `fast`, `tokens` and `fastUSD` cover requests started strictly before the first four-log observation or deadline, including time spent on unsuccessful searches. `allFast`, `allFastIn`, `planner` and `allUSD` include shutdown and final inventory checks. Five planner attempts had no usage report and one Jev attempt was blocked locally at the deadline. Full-process dollars omit unreported usage. Search ticks and bypasses were cross-checked with the [audit](../apps/run-bot/scripts/commitment-audit.ts).

## Final local checks

After adding mined-position cleanup, a local Echo controller requested spruce search and harvest on fresh copies of the same four worlds for 45 seconds each. These checks used scripted decisions and no hosted inference. Each bot retained 20 HP.

| Seed | Terrain | Mined | Picked up | Final server inventory |
|---|---|---:|---:|---:|
| 31703 | Desert | 4 | 4 | 4 |
| 31704 | Savanna | 4 | 4 | 4 |
| 31707 | Stony shore | 0 | 0 | 0 |
| 31810 | Birch forest | 3 | 2 | 2 |

The birch forest bot's last trace showed zero logs while a harvest was in progress at shutdown. The saved Minecraft player inventory and server pickup counter both showed two. The shore bot recorded spruce positions without mining a block. These short checks leave approach and pickup reliability open. [Map tests](../packages/minecraft-brain/src/place.test.ts) check that mining a block retires its precise position while other observed blocks remain available.
