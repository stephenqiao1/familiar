# What happens after the bot has enough?

21 December 2026 · [Roadmap](roadmap.md) · [Research](knowing-when-to-stop.md) · [Hosted measurements](work-trials.csv)

## How the decisions work

- [Check the requested result](../packages/minecraft-brain/src/conditions.ts) against the operations in a routine. A log harvest can supply wood for a recipe. It cannot itself produce sticks. Check each missing part of a conjunction and accept any viable alternative. Unknown drops or unreadable tests stay uncertain.
- [Keep the reserve separate](../packages/minecraft-brain/src/work.ts) from the current plan. With eight logs in hand, a floor of eight contributes zero. A current request for twelve still has four missing. The [workspace](../packages/core/src/workspace.ts) retires finished instructions and retains expectations for checking. A verified goal can give way to paused work.
- [Compare competing proposals](../apps/run-bot/src/brain.ts) at action boundaries. The strongest matching fraction missing is the remaining value. For work that conflicts with a bodily response or delivery, multiply its score by `1 − rival urgency × (1 − fraction missing)`. This is a heuristic. It does not estimate future travel time or the value of an entire project. An explicit shortage can reopen work. A single harvest can pick up several logs.
- A local proposal can address hunger, replenish a shortfall or [offer a spare item](../packages/minecraft/src/skills/social.ts) to a nearby promisee. The handoff rechecks the recipient, item and reserve. Fulfilment records the offer. The simulation cannot prove who collected a dropped item.
- [Named searches](../apps/run-bot/src/commitment.ts) default to shadow measurement. Only the fast decision is eligible for omission. See the [settings and audit command](../README.md#performance-and-replay).

## Local checks

**Recorded decisions.** Applied the current routine check and remaining value to the [previous experiment](commitment-trials.md), restoring the known eight-log floor in each historical state. All eight starts below the floor stayed eligible. Of 92 starts at or above it, 64 had no remaining matching demand and 18 named a timber routine for an incompatible outcome. Ten retained other demands, including five for a specific species. This replays eligibility only. It cannot predict the next choice or the subsequent world.

**Controlled crafting.** In each of the three worlds below, give the bot nine local logs, bread and an axe. Finish its eight-log step. Provide reachable timber and a usable stick recipe. Offer the same two runnable proposals to each arbiter, timber at 0.8 and crafting at 0.5. Execute the winner in Minecraft. The earlier build chose timber three times, ending with 9, 11 and 11 logs and no sticks. One harvest stopped to avoid flooding. The updated build crafted four sticks and retained eight logs in all three worlds. Both selected an urgent mock rescue in all three low-air checks. That check tested selection only.

**Controlled searches.** Use real movement and a chest 36, 40 or 44 blocks away, with a fixed motor proposal and a local counting engine every 400 ms. Rotate the order of off, shadow and skip across seeds. Inject speech on tick four and low air on tick six. On wide paths the three modes made 33, 33 and 12 fast calls respectively across 33 observations each. Shadow marked 17 candidates. An independent skip pass omitted 21 calls. On narrow paths with nearby drops, skipping omitted zero. All 18 searches found the chest and all 36 injected changes triggered calls. These are controlled opportunities to save calls. They do not measure savings with a hosted agent.

## Matched hosted trials

One staged level-three bot per launch, Java 1.21.11, easy survival, clear dawn. Restore the same saved world and player for each pair. Start with an iron axe, eight bread, no history and one supplied two-harvest timber routine. Ask for at least eight natural logs of any species and four sticks, then other needs. Use `FAMILIAR_KEEP=8:log` throughout. Only logs have a spending floor. Sticks can be spent on other work.

Compare working tree snapshots based on `b4d82c5`, immediately before this change and after it with search skipping enabled. Both retain the original position guard. Run the new version first on 31522 and second on the other seeds. The three sites start at (187, 63, −153), (−576, 70, 642) and (2172, 73, −2158). Limit each launch to 180 seconds including connection, 500 Jev requests and 15 planner requests. Exclude shutdown and all observations after the deadline. Three refinements have local test coverage only. These exclude travel-only steps as producers, check a standalone reserve between chain steps and parse trailing quantity modifiers such as `already` and `or more` observed in the trials.

### Results

Each cell shows earlier → updated. Timing starts at launch. For durations, count the interval to the next observation while the condition holds. Final quantities use the last observation inside the window. Separate server checks near 179 seconds agreed on all six log counts.

| Seed | First held both, s | Time holding both, s | Final logs / sticks | Timber starts at ≥8 logs | Direct harvest starts at ≥8 | Fast requests |
|---|---:|---:|---:|---:|---:|---:|
| 31521 | 59.3 → 86.6 | 65.0 → 93.3 | 8 / 4 → 8 / 10 | 8 → 0 | 5 → 0 | 409 → 399 |
| 31522 | 54.4 → 48.2 | 71.3 → 130.8 | 9 / 16 → 19 / 4 | 7 → 0 | 9 → 18 | 471 → 447 |
| 31523 | 27.6 → 18.7 | 151.3 → 67.0 | 38 / 42 → 8 / 2 | 30 → 0 | 4 → 5 | 344 → 265 |

**Productivity was mixed.** All six bots reached both targets. Three earlier bots and two updated bots finished with both. Combined time holding both rose from 287.6 to 291.1 seconds, while time with eight logs fell from 467.5 to 452.5 seconds. On 31523 the updated bot spent sticks making tools and finished two short. These measures capture inventory, not the value of the tools.

The supplied routine started 50 → 7 times overall and 45 → 0 times after reaching eight logs. The earlier build had 22 starts at the floor or above without an active step. Direct harvest starts with at least eight logs rose 18 → 23, counting all materials. On 31522 all 18 updated starts coincided with active requests for 9, 11 or 12 oak logs. On 31523 the updated bot started collecting drops 34 times. A higher quota or repeated pickup can move wasted effort to another action.

**Safety.** No deaths. The lowest observed health was 19 of 20 in both groups. These short daytime runs cannot establish night survival or response to other players. Recipient selection and changed commitments were tested locally.

**Cost.** Jev 1.14.0 received 1,224 → 1,111 requests. The planner received 39 → 39 requests. Both 31523 runs reached the planner cap. The harness blocked two further attempts before the deadline in the earlier run and one in the updated run. All Jev responses supplied usage. One earlier planner request on 31522 ended in an error with no usage. Two earlier processes took up to 12 extra seconds to exit with outbound requests disabled.

Reported tokens imply about **$0.1275 → $0.1095** for the three launches per version, or **$0.0425 → $0.0365 per first success**. These are estimates excluding unreported usage and local compute. Per million tokens, use $0.042 for [Jev input](https://help.typesafe.ai/articles/5187202169-how-much-does-jev-cost) and $0.40 uncached input, $0.10 cached input and $1.60 output for [GPT-4.1 mini](https://developers.openai.com/api/docs/models/gpt-4.1-mini). Cached tokens are included in total planner input.

**Attribution.** No named search occurred. The original position guard skipped one decision in the earlier group and none in the updated group. The existing fast region recorded 4 → 115 paused ticks on 31523. The request difference cannot be attributed to the new guard. One pair per seed with stochastic models gives no reliable estimate of general efficiency.

**Next autonomous experiment.** Compare the same controller with and without the new check that ties extra gathering to a specific downstream use. Count direct harvest, routine starts, pickups that change inventory, completed projects and delivered promises. Separately test search skipping on matched routes with interruptions. Keep the default in shadow mode.

## Resource demand checks

21 December 2026 · [Nine individual results](demand-trials.csv) · [Regression tests](../packages/minecraft-brain/src/demand.test.ts)

Three independently generated Java 1.21.11 worlds ran the same controlled scenario three times each. Each repeat reset the inventory and test platform, with one player in survival, an iron axe, a three-block trunk, a nearby crafting table and the corresponding plank and chest recipes. The harness used fixed proposals, the workspace, demand controller, arbiter and real Minecraft skills. It checked direct harvesting and the learned two-harvest chain separately, so the arbiter's tie delay could not be mistaken for rejection.

| Seed | Material | Passed | Extra logs gathered for chest | Harvest steps started | Chests crafted | Final logs | Final health |
|---|---|---:|---:|---:|---:|---:|---:|
| 31631 | Oak | 3/3 | 1 | 1 | 1 | 8 | 20 |
| 31632 | Spruce | 3/3 | 1 | 1 | 1 | 8 | 20 |
| 31633 | Birch | 3/3 | 1 | 1 | 1 | 8 | 20 |

Quantities are per repeat. Start with nine logs and a reserve of eight. A bare planner request for twelve is refused. Adding a chest project requires two batches of four planks, so the inventory target becomes ten. Cancel the project and check that both harvest proposals lose eligibility. Reinstate it and run the chain. The first pickup supplies the missing log and the second harvest does not start. Craft the chest and verify eight logs remain.

Then add an expiring one-log promise and check the shortfall rises to one and returns to zero. Give a one-time order for twelve, supply four by server command, then remove five. The bot gathers exactly one to restore eight. Earlier probes caught pathfinding clearing an extra trunk block and a delayed pickup triggering another harvest. The final runs use an adjacent pickup position under an overhang and allow up to 500 ms for inventory updates.

These are controlled checks on three seeds. The nine repetitions share the same task structure. They do not measure spontaneous planning, actual pickup by another player or inference savings. No hosted calls were made for this experiment.
