# Why few fast decisions qualify for skipping

22 December 2026 · [Task 13](roadmap.md) · [Per-world counts](skip-blockers.csv) · [Trial design](continuation-comparison.md)

**The largest gap is between work the bot can start and work the guard recognizes as committed.** A reserve or order can drive gathering independently of a plan. The [motor area](../packages/region-motor/src/motor-area.ts) issues no proposal without a goal. In the recorded builds the [skip check](../apps/run-bot/src/commitment.ts) required both a matching plan step and a supporting motor proposal, even on a quiet, productive approach.

## Recorded conditions

The updated build made 329 scored fast calls. Of those, 286 occurred during harvesting, collection or named search. The other 43 included 21 without an active skill and 13 during separate targeted walks. Search had 11 marked calls out of 18, harvesting six out of 249 and collection zero out of 19. Harvesting accounts for most of the missed coverage.

| Observed condition | Harvest | Collection | Search | Total out of 286 |
|---|---:|---:|---:|---:|
| No motor proposal for the running skill | 184 | 19 | 1 | 204 (71.3%) |
| No goal recorded | 166 | 4 | 0 | 170 (59.4%) |
| Sudden event | 120 | 3 | 2 | 125 (43.7%) |
| New attempt or changed skill or target since previous observation | 78 | 8 | 4 | 90 (31.5%) |
| Hazard or unsafe physical state | 47 | 3 | 1 | 51 (17.8%) |
| Active reconsideration signal | 41 | 3 | 1 | 45 (15.7%) |
| Inventory changed | 18 | 3 | 3 | 24 (8.4%) |
| Competing protective, obligation or full-urgency proposal | 17 | 3 | 3 | 23 (8.0%) |

Counts overlap. All 170 calls without a goal also lacked motor support and showed an unmet spruce order. The previous build exhibited the same pattern on 171 of 254 relevant calls. Of the updated build's 204 calls without same-skill support, the motor area proposed nothing on 183 and proposed another skill on 21. On 15 of 19 collection calls, the plan still specified harvesting. The other four had no plan.

Of 125 sudden-event readings, 124 included a changed block. On 44 calls the changed block matched the current harvest coordinates. This does not identify who changed the block. The [continuation controller](../apps/run-bot/src/ongoing-work.ts) now recognizes its own confirmed changes, while the earlier inference guard woke on any sudden event. Preserve unrelated changes, danger, speech and obligations.

## Narrow opportunity to test

Removing the plan checks indiscriminately would be risky. On 55 of the 170 no-goal calls, the selected main action changed skill or specified a different target. An unmet spruce order alone also cannot establish that a particular cut serves it.

1. On 57 calls, missing goal and motor support were the only observed issues in the screen below.
2. Of those, 33 named spruce directly or targeted coordinates where spruce was visible. Fourteen targeted visible spruce by position and also passed the [position progress check](../packages/minecraft-brain/src/progress.ts). All 14 kept their action. Eight occurred on one seed, 33809.
3. Those 14 calls used 16,723 input tokens. Applying the [two-second check-in](continuation-comparison.md#task-13-offline-replay) to the existing markers plus those 14 hypothetical candidates retains one of the 14. Potential omissions rise from 15 to 28 calls, or from 18,382 to 33,901 of 399,416 input tokens (4.60% to 8.49%). On the previous build, nine comparable approaches kept their action. Its estimated share rises from 5.38% to 7.99%.

These are fixed-route estimates. The recorded model still influenced the actions. No live savings or safe omissions were established. The check-in only removed two of the 17 existing markers on the updated routes. **Test verified, goal-free approaches in shadow mode first.** Require a live matching target, unresolved demand, local evidence of progress and no competing priority. Record the actual reason for each refusal before considering a change to the check-in.

## Audit boundaries

Matched all 632 scored Jev requests in both builds to the tick interval containing each request start. Checked one engine marker per request and reproduced each run's input total. Only ticks before the first completed inventory enter these counts. The hosted builds preceded the final local fixes.

For each call, compare current and preceding observations, the last main skill start, goal and step timing, skill and target, foreground motor proposals, competing votes, signals, hazards, sudden events, players, speech, movement, vitals, inventory, held item, demand, check-in time, recorded pending events and region errors. Different target strings for the same skill are inconclusive because live aliases can match. The motor row only counts cases with no same-skill vote. A change of main action uses the [executor's matching rule](../packages/contracts/src/action.ts).

This screen identifies observed conditions, not the first runtime veto. Goal and signal snapshots are taken at tick end. The [loop](../apps/run-bot/src/loop-mode.ts) also checks live leg identity, age, progress, pending promises and target validity. In these earlier runs the [shadow evaluation](../packages/core/src/brain-loop.ts) ran after the model response, when short actions could already have ended. The [live comparison](commitment-validation.md) evaluates both modes before inference. Six unmarked calls had no visible blocker in the screen. Live-only checks may also have excluded calls with visible blockers.

## Verified intent implementation

The [controller](../apps/run-bot/src/ongoing-work.ts) now checks the resource and physical subject resolved at launch against the live operation. A real requirement must still be short in the observation and when local votes return. The implicit wood gathering limit alone is insufficient. A generic log search cannot prove it will serve a specific species order. The [decision guard](../apps/run-bot/src/commitment.ts) accepts this evidence without a planner or motor proposal. A conflicting step or competing motor vote still wakes the model.

An approaching bot must gain ground toward the same live destination. A dig must still target the intended block within its expected duration. The guard recognizes an expected block change only when the executor confirmed it and the sensed event is still the same. New changes at the same coordinates, unrelated surprises, nearby players, danger, speech and pending deliveries keep the call. The two-second check-in and both shadow defaults remain in place.

### Local checks

| Check | Result |
|---|---|
| Previously selected approaches with recorded states and local votes | All 14 updated and nine earlier approaches qualified with a recent check-in. Simulating the check-in across each sequence left 13 and eight additional candidates respectively. |
| Four separate interruptions per approach | All 92 checks rejected omission when the leg ended, a delivery was pending, demand expired or the inventory filled. |
| Local Minecraft, seeds 33802 and 33803 | Four of four scripted harvests finished with two spruce logs each. Both coordinate and named targets qualified without plan or motor support. All eight confirmed breaks matched sensed events. All four stale decisions failed after completion. |
| Competing delivery vote, seed 33803 | Injecting an obligation proposal into each of 64 qualifying local checks rejected all 64. Removing the proposal restored eligibility. |
| Trace accounting | Nine calls with injected reason labels produced the expected three groups of three. |

The replay used the observed spruce block as the resolved subject and a live-leg stand-in. It reused the observed inventory and demand for the final check. This reproduces the fixed-route estimates above. The data cannot establish live timing, safety or savings.

The Minecraft probes used the real executor, senses, demand calculation and movement on identical flat platforms in peaceful worlds. They sampled every 200 ms and simulated a recent request, without a model or autonomous choice of objective. The second seed also exercised the final live inventory recheck. These checks verify the execution path and cannot estimate how often autonomous play will qualify. Both temporary servers stopped.

### Reading the next trial

The [audit](../apps/run-bot/scripts/commitment-audit.ts) groups fast calls by `trace.commitment`. Each trace records one outcome. For instance, `no-intent` indicates insufficient evidence, `no-progress` indicates a stalled approach and `leg-ended` indicates that the operation changed or stopped before the final check. `planned` and `demand` identify the supporting evidence. `demand-shadow` records an extra match when an explicit approach lacked a motor vote. `not-evaluated` means the loop did not reach the final vote check. Use the existing candidate and skip markers to count actual outcomes. Compare shadow matches against the chosen action before testing opt-in skipping.
