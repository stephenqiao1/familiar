# Task 13 rollout decision

22 December 2026 · [Roadmap](roadmap.md) · [Per-run measurements](search-validation.csv) · [Original three pairs](search-trials.md)

**Keep `FAMILIAR_SEARCH_DECISIONS=shadow` as the default.** The ten-pair comparison is complete. Skipping failed the cost, completion and speed criteria. The controlled multiplayer check passed. The opt-in setting remains available for experiments.

| Check | Normal | Skipping | Decision |
|---|---:|---:|---|
| At least 5% lower fast cost through four logs or the deadline | $0.05009 | $0.06793 | Failed, 35.6% higher |
| No loss of completion | 9/10 | 8/10 | Failed |
| At most 5% slower median among completions | 28.02 s | 41.52 s | Failed, 48.2% slower |
| Median with timeouts scored at 120 seconds | 29.06 s | 46.64 s | Same conclusion |
| Damage and deaths | 0 and 0 | 0 and 0 | No regression observed |
| Missed critical events in the two-client test | 0/9 | 0/9 | Passed in this scenario |

## Why the original forest run was slower

In the earlier seed 31603 trace, the normal bot first finished a spruce search at 33.7 s and reached four logs at 53.6 s. The other bot interrupted its first search at 23.0 s to steer through a fall. At 23.4 s it started a different route toward (−1714, 1030) instead of continuing north. Its first three bypasses occurred at 32.4, 33.4 and 33.9 s, after the routes diverged. It first found spruce at 65.7 s and held four logs at 90.3 s.

The search accounted for 32.0 of the 36.7 extra seconds. After finding spruce the bot spent time foraging, harvesting other blocks and searching again before it began the targeted harvest at 78.5 s. The post-sighting interval grew from 19.9 to 24.6 seconds. The traces establish the timing and route difference. They cannot establish what the same bot would have done with the three omitted calls.

## Ten fresh pairs

Seeds 31701–31710 each supplied two copies of a saved Minecraft Java 1.21.11 world. The experiment used plains, swamp, desert, savanna, birch forest and stony shore. Four-block spruce trunks were placed on available ground around spawn. The nearest placed trunk was 29.7–45.3 horizontal blocks away. An initial scan found no spruce within 20 blocks. Start at dawn on easy difficulty with clear weather, full health and hunger, eight bread, one iron axe and no logs. A fresh stage 3 character chooses its route and skills to obtain four spruce logs. The same reserve and stage instruction applied to both modes.

Alternate the first mode by seed, starting with shadow. Run at most three independent worlds at once. Measure from process launch to the first observation with four logs or 120 seconds. Include failed searches in costs. Server inventory checks agreed with all 20 final observations. The earlier trials do not enter these totals.

- Jev received 946 → 1,238 requests before the cutoff, with 1,192,527 → 1,617,330 reported input tokens. All scored calls supplied usage. Apply the [previous rate](search-trials.md) of $0.042 per million. Four of ten pairs used fewer tokens with skipping.
- The [audit](../apps/run-bot/scripts/commitment-audit.ts) found 83 candidates among 502 traced search calls in shadow mode and no changed main action on those candidates. Skipping bypassed 85 of 810 search ticks. The bot spent more ticks searching overall.
- In the desert on 31703, skipping took 85.9 s versus 30.1 s with **zero** bypasses. The bot found spruce early, returned toward base and searched again. On 31704 the skip run searched for 80 seconds without success and restarted. Both modes timed out on 31707. One pair per seed leaves considerable variation in route choice.
- Each launch was limited to 320 Jev and 10 OpenAI requests. The full transport totals include requests sent while the final inventory check was underway. All 2,206 sent Jev requests succeeded. One further attempt was blocked locally at the deadline. Of 57 planner requests, 49 supplied usage and eight ended in errors near shutdown. No capacity message appeared in the trial logs. Planner usage does not enter the fast-cost test.

The CSV uses `first` for the mode run first, `distance` for nearest placed trunk and `seconds` for elapsed time capped at 120 s. `fast`, `tokens` and `fastUSD` cover requests started strictly before the scoring cutoff. Search counts include the final observed tick. `allFast`, `allFastIn`, `planner` and `allUSD` cover the full process. Total estimated dollars omit unreported usage.

## Multiplayer check

On a separate flat platform in seed 31711, two actual Minecraft clients repeated the same scenario three times per mode. A local counting engine, fixed search motor vote and highest-urgency selection isolated the guard. After a quiet eligible tick, the helper appeared nearby, sent a food-help request over game chat and became the recipient of a test promise inserted into the bond store. The controller evaluated the real player and speech observations and the production delivery proposal.

All six repetitions recorded eligibility on tick 2, a fast decision for player arrival on tick 3, another for speech on tick 4 and a decision selecting the delivery on tick 5. The peer received the scripted acknowledgement. The share skill dropped bread and the recipient collected it in all six repetitions. A separate stationary pilot missed pickup. Each scored recipient needed the collection skill. The harness marked the promise fulfilled after inventory confirmation. This checks interruption and delivery mechanics under controlled conditions. It does not measure spontaneous interpretation of requests, independent effects of overlapping cues or autonomous promise formation.

## Offline follow-up on route choice · 22 December 2026

All three timeouts ended without a successful spruce search. Comparing recorded positions to the four blocks of each placed trunk gave the following minimum distances. The bot can detect a block within 16 blocks given a clear line of sight.

| Seed and mode | Ticks in water / scored ticks | Closest recorded distance to a placed trunk |
|---|---:|---:|
| 31704 skip | 165 / 263 (63%) | 21.0 blocks |
| 31707 shadow | 250 / 271 (92%) | 29.1 blocks |
| 31707 skip | 242 / 269 (90%) | 28.8 blocks |

No successful run spent more than 22% of its ticks in water. These are tick fractions, not elapsed time. Two failures share a seed, and the experiment placed spruce on land. This association warrants a test of route choice. It does not establish that swimming caused the failures.

When there is no remembered patch, [whereToLook](../packages/minecraft-brain/src/map-routes.ts) ranks destinations by distance from visited ground with a penalty for remembered harm. Test whether using observed terrain and estimated travel time to rank unexplored ground improves discovery. Keep crossings available and use only information the bot could observe. Start with the two timeout seeds and compare against successful routes before trying fresh seeds.

Separately, seven of the 17 successful launches recorded more than one completed spruce search. On 31703 the skip arm found spruce at 13.0 seconds and first held a log at 84.8 seconds, with zero bypasses. Track the delay from sighting to harvest and pickup. Check whether the last known target was still usable before treating a repeated search as wasted work.
