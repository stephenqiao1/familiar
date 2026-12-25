# Task 16 · Scheduling brain regions

23 December 2026 · [Roadmap](roadmap.md) · [Region order](brain.md) · [Live results](region-scheduling.csv)

## How a region gets a turn

The [brain loop](../packages/core/src/brain-loop.ts) checks each foreground region at its usual place in the tick. A selector can therefore see a signal that an earlier region just wrote. It never waits for all readers to finish before starting a full-urgency reflex. The existing significant-change monitor, minimum tick gap and rule against overlapping ticks still apply. A danger that first occurs during an in-flight tick can still wait for the next observation.

An optional [input selector](../packages/contracts/src/brain.ts) returns a short list of values. The scheduler compares each value with `Object.is`. Use scalars or identities that change when the input changes. An omitted selector or a null result means run now. This is also how a region stays active while an internal clock advances. Each bot keeps at most one input list per region. Restarting the loop clears those lists.

Only a successful foreground run with no proposals can make the next unchanged turn redundant. The first quiet observation after activity runs so stale output can clear. Standing workspace values retain their last publication time. A skipped turn offers no action and logs `trace.skipped = "unchanged inputs"`. A failed selector reports an error and runs the reader anyway. Failures, timeouts, proposals and commitment bypasses invalidate reuse. Background planning retains its own wake and heartbeat rules.

## Which inputs matter

| Regions | When work is necessary |
|---|---|
| `reflex`, `medulla`, `hypothalamus`, `brainstem`, `reticular` | Every observation, including sleep. Air, health, needs, posture, arousal and danger must reach later readers immediately. |
| `cerebellum`, `colliculus`, `thalamus` | Drain movement samples and read lag and fading mismatch, track fixation and scanning, and assemble current reader views. A static position alone cannot establish unchanged perception. |
| `acetylcholine`, `dopamine`, `noradrenaline`, `serotonin` | Update focus, learning, reward, novelty, alarm, search and patience from elapsed time, events and current signals. |
| `hippocampus`, `amygdala`, `insula` | Observe exposure, absence, consolidation, bodily prediction and mood. Elapsed time matters even in a stationary scene. |
| `cingulate`, `frontopolar`, `striatum` | Recheck conflict, deadlines, alternative goals, actual skill progress, habit supervision and interruption on every observation. |
| `obligation` | Recheck while food is low, there is a reserve or demand, or a potential recipient is nearby. |
| `oxytocin` | Integrate presence and new acts, and keep updating until fully at rest. While alone advance the time boundary so a new visitor gets no credit for the absence. |
| `language` | Speech, signs, players, vocabulary changes, goals, watch cues and fading inner speech. When alone the bot can rehearse without assembling a list of conversational referents. |
| `tpj` | Peers, utterances, comprehension published by language in the same tick, a joint goal or a change in hearth presence. |
| `prefrontal-hold` | Publish when the standing goal changes, including advancement, resumption and removal. |
| `sensory` | Run awake and clear surprise on entering a pause. Keep checking the pause so an urgent wake takes effect immediately. |
| `motor` | Active steps, changed goal or pause, and new skill events when learning chains. Object identity distinguishes separate events with the same timestamp. |
| `instinct`, `prefrontal` | Check the fast reader's pause, menu and provider gates at decision time. The planner responds to its existing wake conditions or a 330-second default heartbeat. Task 13 commitment bypasses remain opt-in. |

## Verification

The [loop tests](../packages/core/src/brain-loop.test.ts) check one-tick pulses, equal event timestamps, restart and bot isolation, failed selectors, failed runs, timeouts and non-reuse of votes. In the urgent-change test the first eligible poll at 700 ms starts surfacing while the slower reader finishes at 800 ms.

The [Minecraft brain comparison](../apps/run-bot/src/scheduling.test.ts) drives two loops with identical observations and fixed goal changes for 90 ticks at 500 ms intervals. One disables input selectors. We also ran the same comparison against a copy of the compiled pre-change loop and brain. All 90 ticks matched on proposals, selected action and winner, goals, signal sources and values, needs, attention, feelings, language, social state, bonds, cortical outputs and both decision views. Durations and publication timestamps were excluded. The test asserts actual low-air responses awake and asleep, step activation and removal, a sign reaching social processing immediately, a call for help, fading inner speech and waking the sensory area. Live tests below add the planner, movement, learned habits and real skill execution.

## Minecraft results

The local trials followed the [habit protocol](habit-trials.md#protocol) on three new Minecraft Java 1.21.11 seeds, 39301–39303. All used stage 3, Echo decisions and planning, fixed daylight, full traces, a 100-second limit and commitment skipping disabled. Each seed had a separate server. The test reset the arena and used a fresh character directory for each run. The 23-log trials started without experience. The 12-log disruption tests restored only the corresponding pilot's learned habits for a common starting point. No external models were called.

| 23-log comparison | Before | Final scheduler |
|---|---:|---:|
| Completed orders | 3/3 | 3/3 |
| Independent harvest starts with an inventory gain | 7/7 | 7/7 |
| Switched to loose supplies and resumed harvesting | 3/3 | 3/3 |
| Median completion time | 41.947 s | 40.901 s |
| Fast Echo calls | 175 | 178 |
| Foreground runs avoided / opportunities | 0 / 8,398 | 977 / 8,294 |

All ten final runs finished. Over 840 ticks the scheduler avoided **2,654 of 21,840 foreground runs (12.2%)**. The counts were 830 for social perception, 818 for standing planner feedback, 504 for bonding and 502 for motor processing. The other conditional readers stayed active during these orders. The 90-tick test also verified their idle paths. Each tick still checked safety. A skipped slot still incurs a selector and logging cost. These numbers measure work avoided. The small sample and differing tick counts cannot establish CPU, speed or model savings.

### Changes during an independent harvest

| Final build | Actual interventions | Released on next observation | Response and recovery |
|---|---:|---:|---|
| Stationary husk | 3 | 3/3 | Reflex selected attack on first sight in all three. Harvesting succeeded again within 26 ticks of launch. |
| Logs removed | 3 | 3/3 | Recovered the loose stack within seven ticks and harvested again within 22 ticks of launch. One original harvest failed. |

The [CSV](region-scheduling.csv) includes 11 before, nine pilot and ten final runs. The pilot preceded the idle motor and solo rehearsal refinements. Each of the 26 foreground regions had one log entry per tick. The seven columns after `skips` count unchanged-input skips by region. For interruptions we waited for an independent start before 11 logs. Three before runs and one final run did not trigger a change. They remain in the data with `exposed=0` and are excluded from intervention counts. We repeated each missed scenario once (`repeat=1`). The before build ultimately received two threat and three removal interventions. See the [habit audit definitions](habit-trials.md#reading-the-evidence) for timing and outcome columns.

The first setup attempt lacked the platform and three bots fell. We discarded that setup, recreated the servers and verified all 1,369 floor blocks on each before admitting the trial bots. In the 30 recorded runs, server inventories confirmed every order, traces had no region errors, and saved server statistics showed no damage or deaths. The stationary husk tests response timing only. The study did not measure survival in live combat or performance under multiplayer load.

Checks passed with `pnpm lint`, `pnpm exec vitest run` (4,737 checks across 456 files, including type tests) and `git diff --check`.
