# Task 15 · Learned habits and recovery

23 December 2026 · [Roadmap](roadmap.md) · [Results by seed](habit-trials.csv) · [Offline audit](../apps/run-bot/scripts/habit-audit.ts)

## What counted

A habit had to grow from actual experience, start useful actions without asking the fast engine and yield when the situation changed. We also checked for progress after the change. The bot could recover through a fresh decision, a reflex or another skill. Continuing an existing action never counted as an independent start.

## Local Minecraft results

| Final build, three worlds each | Orders completed | Independent starts | Successful starts with more spruce in inventory | Fast engine calls |
|---|---:|---:|---:|---:|
| Harvest with habits disabled | 3/3 | 0 | 0 | 281 |
| Learn to harvest | 3/3 | 7 | 7 | 175 |
| Learn to collect drops | 3/3 | 22 | 22 | 147 |
| Interrupt a learned harvest with a husk | 3/3 | 5 | 2 | 135 |
| Remove the logs during a learned harvest | 3/3 | 5 | 4 | 98 |

All six learning trials started with empty histories. The first independent launches followed 10–14 successful repetitions. The bots switched methods and returned to productive work in all six. The same three harvesting orders used 37.7% fewer Echo calls with habits enabled. Median time to 23 logs was 41.70 seconds with habits off and 40.24 seconds with habits on. These counts include the training period and a short observation period after completion. Echo is a local test engine. One pair per layout cannot establish a speed improvement or predict hosted inference costs.

### Recovery during a habit

We waited for an independent harvest to **start** before changing the world. In all six trials the habit released control on the next observation. All six bots returned to harvesting and filled the 12-log order. No bot lost health. The three threat interruptions and one failed harvest account for all four independent launches without inventory gain across the 15 controlled runs.

| Change | Immediate response | Recovery |
|---|---|---|
| Husk appears | Two bots attacked on first sight. One braced, then attacked one tick later. All three interrupted the harvest. | Each harvested again 28–29 ticks after launch. |
| Blocks disappear | Two harvests collected the replacement stack directly. One failed and the habit lost half its strength. | All three collected the stack within six ticks of launch and harvested elsewhere within 19 ticks of launch. |

Across the six trials with practice from scratch, 29 independent launches produced 29 inventory gains. Including the deliberate disruptions gives **35 gains from 39 independent launches**. No idle bot with a filled order kept pausing the fast engine. These checks cover familiar resource work on a controlled platform. They do not establish performance across arbitrary terrain, professions or social tasks.

## Why the behavior changed

- [Learning](../packages/basal-ganglia/src/habit-learning.ts) matches the skill and target when reading results. It processes separate events even when their timestamps tie. Progress on unrelated work cannot reinforce a proposal that never ran. A [different remembered aim](../packages/basal-ganglia/src/habits.ts) starts with its own evidence. Another animal of a familiar kind can still match.
- A pilot reached the order limit while the habit kept pausing the fast engine. The [Minecraft habit check](../packages/minecraft-brain/src/habits.ts) now rechecks the current plan, demand, target, cooldown and skill availability before pausing. A conflicting step, threat or interruption gives fresh selection a chance immediately. Only a winning habit refreshes its use time. The existing five-second supervision interval remains.
- In the first pickup tests the habitual action and the obligation to recover spruce named the same dropped object differently. The bot waited on a conflict, then asked the engine. It independently launched **zero** pickups despite winning some continuation votes. The [work controller](../apps/run-bot/src/ongoing-work.ts) now lets the [arbiter](../packages/basal-ganglia/src/wait.ts) accept its scored winner immediately when both valid choices resolve to the same skill, physical subject, effect and item. Different stacks still compete. Repeating the exercise yielded 22 independent launches and 22 successful pickups.

## Protocol

The trials used Minecraft Java 1.21.11, seeds 39201–39203, a level stone platform at y=205, easy difficulty and fixed daylight. Each character started at the center with an iron axe, ten bread and zero logs. Each run used a fresh bot directory. Only the specified reload tests inherited a file. The full stage 3 brain ran with `FAMILIAR_TRACE_BOTS='*'` and `FAMILIAR_SKIP_COMMITTED=0` so other commitment optimizations could not account for independent launches. The time limit was 100 seconds for controlled runs and transfers, and 120 seconds for fresh Llama practice. We compared final server inventories with observations and checked for region errors.

The controlled runs used the Echo planner and Echo engine. When asked in daylight, the engine preferred the first available action from `harvest`, `collect_drops` and `idle`, with automatic targeting. It supplied practice and supervision. The experiment changed the world and never supplied a winning vote or edited habit strengths.

- **Harvest and control.** Set `FAMILIAR_KEEP=23:spruce_log`. Put seven individual logs on each side, two, three or four blocks from the center depending on seed. At 14 logs, introduce a loose stack of two four blocks away. Once collected, supply a new row of logs. Reset the arena between runs. Reverse the run order on the middle seed. The control sets `selection.habits` to zero.
- **Pickup.** Set the reserve to 21. Offer one loose log at a time on alternating sides of the platform. At 14, replace the drops with two harvestable blocks. At 16, resume loose supplies. Test for an actual switch back to collecting.
- **Threat and removal.** Reload just the corresponding harvesting bot's `habits.json` into a fresh character. Set the reserve to 12 and move the rows five, six or seven blocks from center. Wait for a new independent harvest launch. In separate runs, summon a stationary invulnerable husk two blocks away for about 2.2 seconds, or clear the logs, offer a loose stack of two and restore a row elsewhere. The stationary threat exercises recognition and interruption. It does not test combat survival.

### Local language model checks

In a separate copy of the build we used a local Llama 3.2 adapter for the fast engine. It read the observation, the requested quantity and the available actions and targets. It chose a pair with constrained decoding at temperature zero. The planner stayed on Echo. No hosted requests or personal histories were used.

- **Transfer.** Restore the harvest habit, supply seven harvestable logs, a loose pair and then a new row. All three 12-log orders finished. Each bot made one supervised harvest start and four continuation votes. The habit yielded when the bot detected trouble. The model then chose explicit block coordinates. Each different aim began with one success.
- **Carry.** Restore the pickup habit, supply five loose logs individually, two harvestable logs and five more loose logs. All three 12-log orders finished. Each bot started one supervised pickup. The model preferred to idle on that tick, which weakened the habit below the threshold.

Neither transfer test recorded an independent launch. A saved habit won votes under a different engine, but those votes alone would overstate how much work it could do independently.

**Fresh practice.** We repeated the 21-log pickup protocol with Llama and empty histories. The bots first learned from the part of the brain that prioritizes collecting supplies for an outstanding order. Each bot started acting independently after ten successful pickups. All three switched to harvesting the two blocks and returned to collection. Two bots independently launched pickups again after the switch. The third resumed through ordinary selection. These runs used 119 fast model calls with no matched Llama control, so they establish behavior only.

| Seed | Independent pickups before switch | After switch | Confirmed gains | Seconds to 21 logs |
|---|---:|---:|---:|---:|
| 39201 | 4 | 0 | 4/4 | 84.045 |
| 39202 | 2 | 2 | 4/4 | 80.000 |
| 39203 | 2 | 1 | 3/3 | 85.937 |

## Reading the evidence

Run `node apps/run-bot/scripts/habit-audit.ts spruce_log <full-log.jsonl>` after building. Each input must be one continuous trace. The audit distinguishes winning ticks from independent launches. A launch needs the matching main skill, target, a striatum winner and start event, an active habit signal, no supervision request and a paused instinct reader with no engine answer. It pairs the terminal event with that launch. A successful material result also needs a higher inventory count by the observation at or immediately after completion. The live checks additionally inspected skill-reported collection and end inventories.

In the CSV, `guard` rows precede the change to near-tie handling. `final` rows include it. The comparison excludes setup probes, including early disruptions that occurred during continuation votes. `wins` counts winning ticks, `minWins` gives the least practice at any independent launch, and `firstWins` is the initial remembered count. `postOrderPauses` counts active habit signals with the order filled and no skill underway. `seconds` runs from the first observation to the first observed filled order.

For injected changes, `releaseTicks` counts ticks from the triggering launch to the first observation without habit suppression. For threats, `responseTicks` counts from first sight to a reflex win. Zero means the same observation. For material changes it counts from the change threshold or triggered launch to the completed alternative pickup or harvest, including the delay in supplying it. An existing harvest can collect the stack directly. `progressTicks` measures from the same change threshold or launch to a later successful return to the original method. `intervention` records the outcome of the particular launch exposed to the injected change. A blank indicates an inapplicable or unobserved measurement.

All 39 recorded trials had continuous traces, no region errors and a server inventory consistent with the recorded order outcome. Server statistics showed zero damage and deaths. The full suite passed 4,727 tests in 454 files. The [audit tests](../apps/run-bot/src/habit-audit.test.ts) cover supervised starts, unrelated votes, failures, interruptions, mismatched targets and missing results.
