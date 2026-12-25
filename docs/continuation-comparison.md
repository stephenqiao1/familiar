# When to continue working

22 December 2026 · [Roadmap](roadmap.md) · [Per-run measurements](continuation-comparison.csv) · [Previous experiment](recovery-comparison.md)

**Both builds completed every order. The first implementation used more tokens and interrupted more work.** Two follow-up changes passed controlled Minecraft checks. Their effect on autonomous performance remains unknown.

## Autonomous comparison

| Through four spruce logs or 90 seconds | Previous build | First implementation |
|---|---:|---:|
| Orders confirmed by the server | 10/10 | 10/10 |
| Median time | 16.18 s | 16.47 s |
| Mean time | 16.67 s | 17.60 s |
| Slowest run | 28.85 s | 23.73 s |
| Main actions started | 98 | 105 |
| Failed or interrupted attempts with no spruce gain | 56 | 64 |
| Immediate harvest restarts on a different target without gain | 46 | 48 |
| Jev requests | 303 | 329 |
| Jev input / output tokens | 369,496 / 54,237 | 399,416 / 58,017 |
| OpenAI requests | 20 | 21 |
| OpenAI reported tokens | 79,098 | 79,396 |
| Combined reported tokens | 502,831 | 536,829 |
| Estimated Jev input cost at the [previous trial rate](search-trials.md) | $0.0155 | $0.0168 |
| Damage / deaths | 0 / 0 | 0 / 0 |

The update finished faster in five pairs and used fewer tokens in two. Aggregate time increased 5.6%, no-gain attempts 14.3% and reported tokens 6.8%. Omitting any one pair leaves all three increases positive. One updated planner response on seed 33805 lacks usage. The aggregate token counts include cached tokens once and exclude missing usage. They do not measure the combined bill.

The two experimental inference guards stayed in shadow mode. Search candidates numbered 12 → 11 and material candidates 5 → 6 before completion. These represent opportunities to omit decisions. No calls were skipped by either experimental guard. The existing guard for planned approaches to coordinates stayed enabled in both groups.

### Task 13 offline replay

On 22 December 2026, matched each of the updated build’s 329 scored Jev request starts to the interval between successive tick timestamps. Every interval with a traced engine call contained exactly one request. Joining by request number reproduced each seed’s reported input total. All 17 marked opportunities kept the same main action in the original run. Fifteen occurred on seed 33806 and two on 33810. Eight worlds had none.

| Opportunities on the recorded routes | Calls | Input tokens | Share of 399,416 |
|---|---:|---:|---:|
| Search | 11 | 13,213 | 3.31% |
| Harvest and collection | 6 | 7,518 | 1.88% |
| Combined | 17 | 20,731 | 5.19% |
| Combined after the two-second check-in | 15 | 18,382 | 4.60% |

For the last row, replay calls in order within each run. Keep all unmarked calls. Omit a marked call only if less than two seconds have passed since the last retained fast decision, using the [loop’s state timestamps](../apps/run-bot/src/loop-mode.ts). A skipped call cannot restart the clock. Two calls therefore stay in the sequence.

This estimate holds routes, eligibility markers and later request sizes fixed. It measures potential direct savings on these traces at a constant input price. Live decisions could change later work and costs in either direction. The final follow-up fixes still need their own traces.

### Why the last log still mattered

On seed 33802 the updated bot held three logs at 12.32 s. At 16.29 s a movement cue beat two proposals to continue the named harvest. The bot walked toward the upper block, then chose another walk while standing underneath it. It resumed harvesting at 21.71 s and finished at 23.73 s. The paired baseline finished in 16.54 s. It went directly from zero observed logs to four, so it has no measured partial interval.

Several interrupted cuts also coincided with an observation that the just-mined block changed. The controller treated any sudden change as grounds to release protection. The observations identify plausible explanations for specific switches. They cannot attribute the aggregate difference to one cause.

## Controlled checks and follow-up

- **Original upper log.** On a restored copy of 33802, remove the three lower blocks and other staged trunk. Put the bot directly underneath the remaining log with three spruce logs. Minecraft allowed digging. The previous named resolver declined, the coordinate resolver accepted and acquisition offered nothing. The shared resolver selected the same block both ways. The first probe reported interruption before the falling item entered inventory. With a bounded wait the skill reported one collected and inventory reached four.
- **Walking versus working.** After the hosted trials, discount a walk when an equally or more urgent feasible operation can already act there. On copies of 33801–33803, prepare a clear, level approach two blocks from a single log three blocks up. Offer a movement cue at 0.6 and a harvest at 0.8. Execute the winner once. The hosted update walked 3/3 times and retained three logs. The final build harvested 3/3 times and reached four. A separate full-urgency movement proposal won in both versions on all three sites.
- **Continuous harvesting.** Only confirmed changes at the same coordinates count as expected for 1.5 seconds. A partial pickup refreshes the search allowance while keeping the active need. On a level test area on 33802, inject a change observation and offer the next block after each of the first three breaks. The final version rejected 9/9 redundant restarts across three repeats, versus 0/9 in the hosted update. These were probes of the gate. The skill continued regardless, collecting four logs in all six repeats. One earlier development probe collected only three. Pickup reliability remains open.
- **Search.** Replaying the earlier 33802 trace with the recorded inventory and skill timestamps triggered deferral 30.45 seconds into the 47.7-second attempt. This tests the stopping decision only. It cannot tell us what the bot would have achieved after switching.
- **Delivery and building.** In a two-client local check the recipient moved from ten to seven blocks away. A duplicate walk was suppressed. Cancelling the promise released protection with both inventories unchanged. After reinstating the promise and moving within range, the recipient picked up one bread and the sender retained seven. A separate shelter run placed eight blocks, recorded eight progress events and reached full cover. These were scripted skill checks.

## What ran

Ten newly generated worlds used the [same seed panel and four-log task](recovery-comparison.md#protocol-and-limits) as the preceding experiment. Seeds 33801–33810 spanned five biomes. Each pair used the same saved initial world, clear dawn, easy difficulty, an iron axe, eight bread and no prior history. Two or three four-block trunks were placed on natural terrain, the nearest 10.4–12.1 horizontal blocks away. Five sites also had two loose logs. Five pairs ran the previous build first. Up to three worlds ran concurrently. The two builds were frozen before launch. No follow-up change entered the hosted runs.

The deadline ran from process launch to first observed completion or 90 seconds. All 20 final inventory readings matched server checks. Count main actions started before the cutoff. A no-gain attempt is a harvest, pickup, targeted walk or search ending in failure or interruption with no observed spruce increase from launch through the first observation at or after its end. This can include useful intermediate work. Exclude side actions, unfinished attempts and pre-launch rejections. One updated action was rejected before starting. The CSV records it separately. A retarget is an immediate harvest restart with a different target in the same event batch. The first observation with one to three logs starts the partial interval.

Count API requests by start time before the cutoff. Usage was available for 672 of 673 scored requests. Including completion detection and shutdown, transport recorded 652 Jev and 52 OpenAI requests, at most 60 and three per run. Ten planner requests ended with transport errors, including the one scored request with missing usage. No retries beyond the 20 runs. Each pair samples only one trajectory per build. Testing the final version requires fresh autonomous runs, particularly where the first source is exhausted and a competing task is available.
