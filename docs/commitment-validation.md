# When can a character safely keep working?

22 December 2026 · [Task 13](roadmap.md) · [Matched runs](commitment-validation.csv) · [Pilots](commitment-pilots.csv) · [Interruptions](commitment-interruptions.csv)

**The opt-in guard passed the agreed checks for short spruce orders.** Both extensions still default to shadow mode. Harvesting and pickup accounted for every autonomous bypass. Testing named search separately requires worlds where a resource must first be found.

## Ten fresh matched pairs

| Check | Shadow | Skip | Result |
|---|---:|---:|---|
| Actual experimental bypasses | 0 | 28 in 7 worlds | 25 harvest, 3 pickup |
| Fast requests through completion or deadline | 318 | 235 | Usage reported for all 553 |
| Fast input tokens | 386,280 | 287,950 | 98,330 fewer |
| Estimated fast cost | $0.01622376 | $0.01209390 | 25.46% lower, required ≥5% lower |
| Server-confirmed orders | 10/10 | 10/10 | No loss |
| Median successful time | 14.8725 s | 14.648 s | 1.51% faster, allowed ≤5% slower |
| Damage and deaths | 0 | 0 | No regression observed |
| Missed scripted critical events | 0/9 | 0/9 | All 18 triggered calls |

Eight pairs cost less and eight finished faster in skip mode. Leaving any single pair out still meets the performance thresholds, with savings ranging from 17.79% to 29.45%. On 36106 the first qualifying shadow observation showed four logs and the server check showed five after another pickup. The other 19 counts matched exactly.

**How much can we attribute to skipping?** The 23 eligible shadow calls contained 24,469 input tokens, 6.33% of that arm's total. This estimates the direct opportunity if the routes stayed fixed. Actual routes diverged. Seed 36105 alone accounts for 41,998 of the 98,330 fewer tokens with only two bypasses. Three seeds had no bypasses at all. The observed 25.46% applies to the whole comparison. Longer tasks, social play and independent search savings remain uncertain.

## What the bot reconsidered

In shadow mode 23 of 318 calls qualified through verified demand, including 20 during harvesting and three during pickup. The selected action continued on 22. On seed 36110, tick 7, the bot replaced a nearest-spruce harvest with a coordinate harvest that failed to start. No safety signal accompanied that switch. In skip mode all 28 bypasses continued the action and transport records showed zero fast requests during those intervals. Neither arm used the older planned walk bypass.

| Most frequent reasons to keep a shadow call | Calls |
|---|---:|
| No supported live operation | 87 |
| New movement or operation without enough evidence | 59 |
| No measurable progress | 31 |
| Sound heard | 25 |
| Action just changed | 20 |
| Danger | 17 |
| Interruption signal | 12 |

A separate screen flagged 171 shadow and 140 skip observations with sensory or safety signals. None qualified or bypassed inference. These are repeated observations and include ordinary sounds.

Six local two-client Minecraft sequences covered named search, harvest and pickup in both modes. A quiet step qualified in every sequence. An approaching player, a call for help and a new delivery commitment each triggered inference. The helper received bread in all six sequences. The checks used real perception and execution with a local counting engine, a scripted reply and an injected promise. They test responsiveness to events, leaving autonomous social judgment unmeasured.

## How the guard changed

The [brain loop](../packages/core/src/brain-loop.ts) now evaluates both modes after the local votes and before fast inference. Previously a short dig could finish while the model was responding and disappear from the shadow count. Shadow still calls the reader and uses its answer.

[Movement](../apps/run-bot/src/commitment.ts) toward a new destination must first establish progress. A cut started between observations can qualify within an already observed harvest. The same executor must still be digging the resolved block within the expected duration, with an outstanding requirement verified twice. Inventory changes, an expired goal, competing work, danger, speech, nearby players, sounds and the two-second check-in retain the call.

The [work controller](../apps/run-bot/src/ongoing-work.ts) distinguishes an optional stock limit from an actual order. When an operation on a different species competes with a feasible source for the requested species, prefer the requested one. Check progress again if the body moved while waiting for a model. A [goal without actionable steps](../packages/minecraft-brain/src/work.ts) no longer suppresses a verified material request.

## Pilot evidence

Local Llama 3.2 pilots used four test worlds, a fixed general intention and a temporary local adapter. A new leg blocked 39 of 59 decisions in the first pass. One later forest run spent 90 seconds without completing the order after gathering oak instead of spruce. The final local pilot completed all four orders. These development runs, idle Echo checks and the hosted pilots are excluded from the matched comparison.

Four [hosted shadow pilots](commitment-pilots.csv) on seeds 36101–36104 completed all orders. Of 112 scored calls, 17 qualified, representing 18,705 of 132,328 input tokens. The most frequent reasons to keep a call were no supported leg (30), a new leg (22) and an interruption signal (20). One eligible action changed. On 36103 the bot heard a creature and switched from spruce harvesting to attacking a rabbit. The final comparison adds a sound veto in both arms.

## Protocol

Use fresh Minecraft Java 1.21.11 snapshots, clear dawn, easy difficulty, full health and hunger, an iron axe, eight bread and no starting logs. On each site place three four-block spruce trunks, replacing one with two loose logs on alternating sites. The stage 3 character receives the same four-spruce-log community order and reserve in every run. Its choices are autonomous. Restore the whole saved world before each launch and compare file hashes, spawn positions and starting inventories. Use fresh histories and the same frozen build for both modes.

Five pairs start in each mode, with up to three independent worlds running concurrently. Only the named-search and material decision modes change together. The original planned position check remains available in both arms. The clock starts at bot process launch. Stop scoring at the first observation with four spruce logs or 90 seconds. Check the inventory separately on the server. Count every request that starts before that cutoff, including failed orders. The [previous trial rate](search-trials.md) for Jev 1.14.0 is $0.042 per million input tokens. This estimates fast cost, excluding the GPT-4.1 mini planner, local compute and shutdown traffic.

The [audit](../apps/run-bot/scripts/commitment-audit.ts) counts candidates only on actual calls and counts experimental bypasses separately from planned walks. Match requests to ticks using transport timestamps. Compare the selected action against the running skill and target using the executor's rule. An unspecified target on the same skill continues that skill. Screen candidate and bypass observations for threats, safety changes, player arrivals, speech, new sounds and unrecognized changes. Check model traffic independently on each bypass.

Seeds 36105–36114 cover seven biomes. Nine sites used natural ground and 36106 used a raised platform. The nearest placed trunk was 11–12 horizontal blocks away. All 24 hosted launches including pilots stayed within 90 seconds, 240 Jev requests and eight OpenAI requests each. They used 689 Jev and 54 OpenAI requests including traffic after the scoring cutoff. One scored planner request in each matched arm lacked usage, so combined model cost is unknown.

## Checking the numbers

Group the matched CSV by mode. Sum `fastIn` and multiply by 0.042 / 1,000,000. Compare the sums across arms and take the median of `seconds` over completed orders per arm. Pair by `seed` and `snapshot` (first 16 characters of the saved-world SHA-256 digest). The `order` column indicates which run went first. The `server` count is independent of the first observed `logs` count.

Each `reason_` column counts the recorded outcome on a scored fast call. These sum to `fast`. The skill columns split eligible shadow calls or actual skip bypasses by operation. The `changed` count covers those decisions only. The `allFast` and `allPlanner` columns include shutdown traffic for checking the request limits. Raw observations and histories stay local.
