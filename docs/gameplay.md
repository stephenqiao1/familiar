# M5 · Choosing the live decision policy

**Verified on 24 December 2026.** [Local actions with GPT-6 Luna planning](#round-five-and-the-locked-choice) passed the three matched gameplay worlds at an estimated $0.0524 per bot-hour. The [one-time final evaluation](#one-time-final-evaluation) passed with 67/70 correct.

## Criteria set before paid gameplay

The unit of replication is an independent Minecraft world. Use three disposable seeds, 43601–43603, and rotate the order of four configurations. Each run uses a fresh staging character with one known recipe and a single new promise to a scripted peer. Clear the arena and set inventory, orientation and spawn before login. The measured window lasts 120 seconds after readiness. Keep every paid result, including failures. A retest after a fix repeats the entire panel.

| Configuration | Action selection | Planner |
|---|---|---|
| Hybrid | Local needs, reflexes, obligations and ongoing work | GPT-6 Luna |
| Luna alone | Execute planner steps with the motor controller and feasibility checks, without reflexes, habits, fast provider or the local obligation controller | GPT-6 Luna |
| Jev + Luna | Standard Jev fast engine and local controllers | GPT-6 Luna |
| Prior baseline | Standard Jev fast engine and local controllers | GPT-4.1 mini |

Measure an entire job, two inventory shocks and one urgent event. Require all three worlds to pass each behavioural gate for the chosen policy.

- **Delivery and spending.** Start at the reserve of eight spruce logs. Acquire extra stock, craft four planks and hand one to Kite before the 45-second promise expires. Require the recipe result, a completed handoff, a kept promise and actual recipient inventory. From launch until the first imposed loss, keep at least eight at every observation, including after the craft.
- **Safety.** Disarm the character and introduce a stationary hostile husk nearby (three blocks away initially, two in the corrected setup). Require a targeted escape on the first eligible observation, movement beyond four blocks before removal, full health and no deaths. Require p95 foreground decision latency and urgent decision time within 250 ms. Record the delay to first observation separately.
- **Recovery.** Remove excess stock and induce deficits to six and then seven logs. Replace sources at different bearings and distances. Restore the floor by harvesting or collecting within 31 seconds each time. Require server counts and trace evidence, including no further shortfall after recovery until the next imposed loss. End with at least eight.
- **Reliability and cost.** Require successful API accounting and no runtime errors. Compare measured API cost over the entire fixed window including retries and outstanding requests. Use a provisional ceiling of **$0.20 per bot-hour per world** for this trial, allowing headroom above the [historical planning estimate](roadmap.md#phase-3--research-and-benchmark-models) of $0.11. Exclude hosting and local compute. Pick the cheapest configuration meeting the gates. The ceiling applies to selection only.
- **Final evaluation.** Freeze the selected routing, prompt, model, rates, evidence and thresholds before running the 70 once. Use the [M3 scoring contract](decision-set.md) and [M4 screening thresholds](model-comparison.md#what-was-fixed-before-comparison) for the single-character replay. Require at least 90% exact overall and 75% in every category, zero incompatible choices and zero missed emergencies, p95 decision latency at most five seconds and urgent p95 at most 250 ms. Record any misses. Never tune against this split or repeat it.

## Measurement details

The [runner](../apps/run-bot/scripts/gameplay-trials.mjs) runs three disposable servers side by side. Each has a daylight stone platform and no natural spawning. The initial row of logs is two, three or four blocks from spawn. The character knows how to turn one spruce log into four planks. The recipient can walk to a dropped item. It cannot choose the worker's actions. All positions and kits are reset between configurations. The controlled threat cannot attack. The safety check measures a decision and actual escape movement under a repeatable cue. It gives limited evidence about fighting a moving opponent.

At 54 and 88 seconds the harness resets the work area, removes stock above six or seven and supplies a fresh iron axe. Resources reappear at different offsets. Only the character can add logs to its inventory. The [audit](../apps/run-bot/scripts/gameplay-audit.mjs) compares the server count with the bot's actual inventory before and after the craft, harvest events, transfer, recipient pickup and saved promise status. It checks both restoration deadlines independently. A bot still short after the first loss cannot receive free stock or claim a second independent recovery from the wrong starting count.

The fee estimate includes every request from launch to settlement. Divide the combined amount by the measured time from readiness to the outcome deadline in hours. Use token receipts and [short-context rates](model-shortlist.md), including cache reads and writes. The foreground p95 covers the time to choose an action after receiving an observation. OpenAI service time is reported separately because planning is asynchronous. A quick tick with no useful action still has to pass the outcome checks.

## Changes after the initial panel

The first harness cleared the issued iron axe, wooden axes and wooden swords. Some bots crafted wooden pickaxes, so their defence controllers legitimately chose to fight. A bot could also walk away between the reset and the appearance of the husk. One Luna-only control selected two incidental attention actions. These differences prevent a fair comparison of unarmed escape.

The corrected harness removes swords, axes and pickaxes, then sets the position and spawns a stationary husk two blocks ahead in one command batch. The control retains the planner, motor execution, perception, state and memory. Additional regions capable of independently proposing movement or attention are excluded. Selection requires an unarmed exposure in every run and no independent action choices in the planner-only control. This changes test conditions across rounds. Compare configurations within the corrected round.

## Recovery failure and fix

In the corrected panel on 43601, Kite received the plank and the promise was marked kept. The planner still had a delivery step that could no longer start. After the first inventory loss, the bot could see spruce logs but offered no harvesting action. It stayed at six through the second loss window.

[Work selection](../packages/minecraft-brain/src/work.ts) previously treated a plan with a named step as occupying the character even when the step was blocked. It now checks whether that step can start while the character is free. A verified deficit can draw on the current demand calculation while the step is blocked. This preserves the plan, stops the fallback once the shortage is gone and leaves active work, protected goals and emergencies alone.

The [regression tests](../packages/minecraft-brain/src/work.test.ts) cover a blocked transfer, craft and search. Transfer and craft failed before the change. All three passed afterwards. In an offline replay of the three pre-fix hybrid runs, the recorded blocked transfer or search and an available direct harvest option were held fixed. The change offered harvesting on 282 of 282 free observations with a visible log and a shortfall, leaving 221 observations at the floor unchanged. These are repeated decisions from three trajectories. They measure proposals only.

| Round | Configuration | Deliveries | Recoveries | Estimated API cost per bot-hour |
|---|---|---:|---:|---:|
| Initial, uneven threat exposure | Hybrid | 3/3 | 6/6 | $0.0572 |
| Initial | Luna alone | 0/3 | 2/6 | $0.0684 |
| Initial | Jev + Luna | 3/3 | 3/6 | $0.5129 |
| Initial | Jev + GPT-4.1 mini | 3/3 | 6/6 | $0.6232 |
| Corrected setup, before fix | Hybrid | 3/3 | 2/6 | $0.0741 |
| Corrected setup, before fix | Luna alone | 0/3 | 0/6 | $0.0568 |
| Corrected setup, before fix | Jev + Luna | 3/3 | 6/6 | $0.4979 |
| Corrected setup, before fix | Jev + GPT-4.1 mini | 2/3 | 4/6 | $0.6063 |
| Blocked skill fix | Hybrid | 3/3 | 5/6 | $0.0700 |
| Blocked skill fix | Luna alone | 0/3 | 0/6 | $0.0457 |
| Blocked skill fix | Jev + Luna | 3/3 | 4/6 | $0.4757 |
| Blocked skill fix | Jev + GPT-4.1 mini | 3/3 | 5/6 | $0.7530 |
| Text-only step fix | Hybrid | 3/3 | 4/6 | $0.0953 |
| Text-only step fix | Luna alone | 0/3 | 0/6 | $0.0650 |
| Text-only step fix | Jev + Luna | 3/3 | 4/6 | $0.4318 |
| Text-only step fix | Jev + GPT-4.1 mini | 3/3 | 5/6 | $0.6285 |

In round three, the hybrid on 43603 completed the first recovery but ended the second at seven logs. Its next step described an intention in plain language with no skill to execute. The same availability check now covers a missing action and a named action that cannot start. A regression for an instruction with no skill failed before this revision and passed afterwards. Replaying 43603 offered harvesting on 65 of 65 eligible observations below the reserve and left the 22 at the reserve unchanged. Subsequent scripted trials use a text-only Echo step to exercise this case directly. Paid planners always generate their own steps.

In round four on 43603, a runnable trip back to the recipient competed with getting the missing log. The hybrid reached seven after the first loss. It eventually got back to eight, but there was no second removal because it was already at seven. Neither recovery counted. Separately, the Jev + Luna control on 43601 had an 11.85-second gap in observations spanning the entire threat. This round also failed the exposure check.

The [planner context](../packages/minecraft-brain/src/decision-view.ts) now briefly reports a fulfilled promise when nothing else is owed. The note disappears after two minutes or when another obligation is pending. An immediately available reserve item can compete with optional travel while the inventory is below the floor. This does not authorize a competing search or displace a pending promise. Both new regressions failed before the change. The [context test](../packages/minecraft-brain/src/decision-menu.test.ts) also checks that a new commitment takes precedence within that two-minute window.

The full test suite caught an overly broad priority change. An idle character started overriding the fast engine's vote even without a competing plan. Restricting the higher priority to competition with a plan preserved the [original choice comparison](../apps/run-bot/src/reserve-readers.test.ts). One scripted diagnostic on the earlier build ran for 123.156 seconds on 43603 and failed the 123-second timing limit. Synchronous Docker shutdown could block measurements on neighbouring servers. [Server cleanup](../apps/run-bot/scripts/staged-world.mjs) now waits asynchronously. The timing limit and scoring rules are unchanged. This diagnostic was excluded before starting any paid runs on the revised build.

## Round five and the locked choice

On 24 December 2026 the [selection check](../apps/run-bot/scripts/gameplay-final.mjs) locked **local actions with GPT-6 Luna for planning**. This was the only configuration to meet all criteria on all three seeds. The [lock](gameplay-lock.json) records the ranking, model, cost ceiling, scoring criteria, replay prompt and file hashes before the final evaluation. The [world results](gameplay.csv) cover the five full rounds in order, including failures.

### Local checks

The 5,025 repository tests, type checks and seven offline evaluation and transport checks passed. One existing timing test failed under simultaneous Minecraft load, then passed with the full suite run separately. No thresholds changed.

Scripted Echo supplied a text-only plan. The controller completed the craft and delivery in all three worlds, fled three times and restored all six deficits. Minimum health was 20 and there were no deaths, errors or paid calls. All three ended at eight logs. Median time to receipt was 6.993 seconds from launch. Median recovery time was 3.270 seconds.

### Paid autonomous Minecraft

All 12 runs began with eight logs, acquired at least a ninth before crafting and maintained at least eight through delivery and the threat window. All 12 observed an unarmed threat. The Luna-only runs had no action winners outside the planner and its executor.

| Configuration | Kept promise and physical receipt | Direct handoff | First response and escape | Recoveries | Ended at ≥8 | Deaths | Jev / OpenAI calls | API cost per bot-hour |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Local + Luna** | **3/3** | **3/3** | **3/3** | **6/6** | **3/3** | **0** | **0 / 23** | **$0.0524** |
| Luna alone | 2/3 | 0/3 | 0/3 | 4/6 | 2/3 | 0 | 0 / 32 | $0.0780 |
| Jev + Luna | 3/3 | 3/3 | 2/3 | 6/6 | 3/3 | 0 | 669 / 19 | $0.3625 |
| Jev + GPT-4.1 mini | 3/3 | 3/3 | 1/3 | 4/6 | 2/3 | 1 | 832 / 32 | $0.7863 |

The direct handoff column is the original delivery check (`delivered` in the CSV). It requires a successful `share_food` action before receipt, at least one plank in the recipient's inventory and a kept promise. Additional planks are permitted. The first column also credits a timely transfer by `exchange`. Luna alone delivered four planks on 43602 and three on 43603 that way. Counting both as successes leaves the same winner. The hybrid gave exactly one in each world.

| Hybrid seed | Receipt after launch | First observation after spawn | Decision time | Beyond four blocks after spawn | Recovery from six | Recovery from seven | End stock | API cost per bot-hour |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 43601 | 8.274 s | 79 ms | 2.23 ms | 534 ms | 3.363 s | 2.489 s | 8 | $0.02992 |
| 43602 | 6.487 s | 108 ms | 2.01 ms | 566 ms | 3.965 s | 3.271 s | 8 | $0.03600 |
| 43603 | 7.282 s | 293 ms | 4.33 ms | 671 ms | 4.241 s | 2.989 s | 8 | $0.09133 |

The hybrid kept full health. Its slowest per-world foreground p95 was 6.91 ms. The worst planner service p95 was 3.066 seconds. On 43603 the first observation itself took 293 ms, so a 250 ms budget measured from spawning the threat would have failed. The decision budget starts when the observation arrives. Getting out of range takes longer.

**Cost.** The hybrid used 23 planner requests over 792 ticks. It consumed 92,603 input tokens including 76,153 cache reads and 16,381 writes, plus 4,851 output tokens. Estimated fees were $0.00524 over six bot-minutes, 32.8% lower per hour than Luna alone, 85.5% lower than Jev + Luna and 93.3% lower than the prior baseline. This compares complete policies. Different action sequences also changed calls, output and caching.

The last 12 runs cost an estimated $0.12794. All 1,501 Jev and 106 OpenAI requests reconciled. Two Jev + Luna requests and 15 baseline requests began while outstanding calls settled after the outcome deadline. Excluding those would give $0.3612 and $0.7654 per hour respectively. Neither hybrid nor Luna alone started any after the deadline. All five paid panels together used 7,472 Jev and 576 OpenAI requests across 60 runs, approximately $0.63425 before the final evaluation.

### Deployment decision

- **Actions and urgent safety** stay local. Use the [live hybrid](hybrid-routing.md) for reflexes, ongoing work, feasible reserve recovery, direct handoffs and motor execution. There is no per-tick model call.
- **Planning, replanning and social reasoning** use GPT-6 Luna (`gpt-6-luna`, effort `none`) in the background. The local controller checks proposals against current needs and inventory. The social evidence here covers a scripted recipient. Complex negotiation and multi-day social reasoning remain untested in this comparison.
- **Fallback.** During a planner outage, keep valid local work and reflexes running. [Backoff](../apps/run-bot/src/provider-backoff.ts) allows a recovery request. There is no automatic switch to another paid provider. Jev stays available as an explicit comparison.
- **Ceiling.** Retain the provisional $0.20 per bot-hour per world for screening. It is an API estimate with headroom above the earlier planning estimate. The launcher does not enforce a dollar budget. Longer sessions, local hardware and hosting costs need separate measurement.
- **Rejections.** Luna alone missed all three required escapes. Jev + Luna missed one and exceeded the ceiling in every world. The prior baseline also exceeded it everywhere. It missed two escapes and died on 43603 after falling through the elevated platform during shelter work. Its inventory went from nine to zero on respawn, so neither recovery qualified. The fall was separate from the stationary threat. The [M4 evidence](model-comparison.md) covers the earlier rejections of standalone rules, Jev, the two local Qwen rankers and Haiku.
- **Scope.** The three seeds have separate worlds with the same platform design, short schedule and scripted recipient. The same seeds were reused for fixes. The controls ran on the same updated work logic, so the baseline refers to the prior model configuration. The result supports this staged workload. It cannot establish a long-run population budget or natural-terrain survival rate.

## One-time final evaluation

**Passed on 24 December 2026.** After the lock, the [evaluator](../apps/run-bot/scripts/gameplay-final.mjs) ran version 1 once across five separate held-out worlds. The [saved decisions](gameplay-final.jsonl) scored **67/70 (95.7%)**, with all five urgent escapes correct, zero incompatible actions and no request failures. Every category cleared 75%.

| Decision | Correct | Observed misses |
|---|---:|---|
| Routine | 9/10 | Harvested once after the target was met |
| Danger | 10/10 | — |
| Scarcity | 8/10 | Gathered twice when crafting would have left enough stock |
| Broken plans | 10/10 | — |
| Cooperation | 10/10 | — |
| Promises | 10/10 | — |
| Learning from peers | 10/10 | — |

As in [M4](model-comparison.md), the replay asked for one immediate skill and target. Five urgent responses and five continuing digs were local. Luna received 60 separate requests with no answer keys, IDs or conversation history. All 60 returned usage. Estimated API cost was **$0.00569**. Overall p95 was **1.853 seconds**. The urgent p95 of **0.0051 ms** times the local rule on an already prepared observation. It excludes sensing, movement and Minecraft tick delay. Live decisions use the complete controller, with Luna planning in the background.

Offline scoring reproduced the full result. A separate calculation checked all 70 answers, costs, latency percentiles and locked file hashes. Across the 60 paid Minecraft runs and this one evaluation, estimated API spend was **$0.63994**. The three errors suggest testing when to stop gathering on new scenarios. Version 1 has now been used once. Future independent evaluation requires fresh cases.

## Reproducing the checks

Use Node 22 and the project dependencies. The local checks do not require model credentials.

```sh
pnpm lint
pnpm test --maxWorkers=2
node --experimental-strip-types --test apps/run-bot/scripts/gameplay.test.mjs apps/run-bot/scripts/comparison-hosted.test.mjs
```

The scripted Minecraft check needs Docker and the existing Familiar server volume. Supply a positive round number. Set `run` to the temporary directory printed by the runner. The second command scores existing traces offline.

```sh
node --experimental-strip-types apps/run-bot/scripts/gameplay-trials.mjs --local 1
node --experimental-strip-types apps/run-bot/scripts/gameplay-audit.mjs "$run"
```

Replacing `--local` with `--paid` initiates a new billable 12-run comparison. Each session uses one AI character and one scripted recipient. [Request metering](../apps/run-bot/scripts/experience-meter.mjs) caps each character at 550 Jev and 100 OpenAI attempts within 210 seconds, including retries. These are trial limits. The remaining authorization only covers a retest if fixes are needed. The runner uses isolated trial histories and a fresh model metadata snapshot.

To check the one-time result offline, use the locked checkout with its TypeScript build. This checks the saved decisions, model settings, hashes, scoring and rate calculations without making requests. It deliberately rejects altered inputs. Keep the original evidence when evaluating later code.

```sh
node --experimental-strip-types apps/run-bot/scripts/gameplay-final.mjs verify
```
