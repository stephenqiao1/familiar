# Autonomous gathering across three Minecraft worlds

**21 December 2026 · [Roadmap](roadmap.md) · [Six runs in CSV](autonomous-trials.csv)**

The earlier build finished alive with at least eight logs in **3 of 3 worlds**. The updated build did so in **1 of 3**. It kept fewer logs in every pair. The advantage seen in [scripted harvest tests](action-commitment.md#controlled-minecraft-tests) did not carry over to this task.

One pair per site gives us failures to reproduce. It cannot establish a change in general intelligence, long-term productivity or the effect of any single code change. This task tested finding, collecting and keeping resources with a supplied tool and routine. It did not test learning from scratch or cooperation.

## What the bots accomplished

| Site | Build | First held 8 | Seconds holding 8+ | Mined | Picked up | Peak | Finish |
|---|---|---:|---:|---:|---:|---:|---:|
| Forest | Earlier | 41 s | 559 | 55 | 50 | 50 | **50** |
| Forest | Updated | 519 s | 81 | 40 | 34 | 34 | **34** |
| Plains | Earlier | 25 s | 308 observed | 69 | 61 | 44 | **8** |
| Plains | Updated | 27 s | 18 | 33 | 33 | 8 | 4 |
| Windswept forest | Earlier | 223 s | 376 | 20 | 20 | 20 | **20** |
| Windswept forest | Updated | Never | 0 | 6 | 4 | 4 | 4 |

![Inventory in each pair. The updated forest bot recovered late, the updated plains bot spent its reserve, and the updated slope bot peaked at four.](autonomous-inventory.svg)

**Missing decisions on the plains.** The earlier bot stopped logging decisions at 508 seconds during construction and needed forced termination after the shutdown grace period. The cause is unresolved. Direct server checks at 546 and 599.8 seconds both showed eight logs. The gap contributes no time to the observed duration. Using only the first 500 seconds of all six runs, the earlier bots held 81 logs in total and met the target in all three worlds. The updated bots held 11 and met it in none. Excluding the plains pair entirely also leaves the earlier build ahead on final inventory in both forests.

## What to investigate first

1. **Make a named search require a match.** While below eight logs, updated bots spent 638 seconds searching for `tree_log` across the two forests. Earlier bots spent 48 seconds on `tree_log` or `iron_log`. An offline check of both builds with an empty world stub and the 1.21.11 registry reproduced the problem. [Search](../packages/minecraft/src/skills/look-for.ts) treats those unrecognized names as open exploration and can report completion after walking 25 blocks without finding anything. The same check with `log` and `oak_log` correctly failed. Normalize clear [family aliases](../packages/minecraft/src/resolve-target.ts), return ambiguous names for replanning and retain intentional exploration. This failure existed in both builds. The time difference alone cannot tell us why they chose different searches.
2. **Keep a requested reserve.** In the plains, the updated bot picked up 33 logs, used one directly and crafted 112 planks, accounting for another 28 logs. It never recovered the reserve. The earlier bot picked up 61, used 53 directly and regained the target about 175 seconds after dropping below it. Test whether optional crafting and building respect the reserve, with exceptions for urgent needs. Investigate the construction stall separately.
3. **Replay interruptions before extending commitment.** The earlier bot interrupted 52 of 63 timber routines and the updated bot interrupted 40 of 43. Of these, 28 and 22 respectively restarted on the same tick with a different outer target, excluding events marked as task changes. [Action identity](../packages/contracts/src/action.ts) checks that target while the [routine](../packages/core/src/chain.ts) uses its own step targets. Check whether the effective action would change. Neither build recorded a harvest interrupted by a walk to the identical explicit block in this sample.

Test these cases locally first. Then repeat with fresh seeds and multiple runs per site, varying one change at a time. Keep live inference enabled until stalled searches and urgent interruptions can be distinguished reliably.

## Productivity and model cost

| Across three 10-minute windows | Earlier | Updated |
|---|---:|---:|
| Deaths | 0 | 0 |
| Logs mined / picked up / retained | 144 / 131 / 78 | 79 / 71 / 42 |
| Jev / OpenAI requests sent | 3,918 / 59 | 4,062 / 67 |
| OpenAI cost from reported usage | $0.0729 | $0.0873 |
| Estimated combined model cost | $0.307 | $0.332 |
| Estimated cost per successful finish, including failed runs | $0.102 | $0.332 |
| Estimated cost per retained log | $0.0039 | $0.0079 |

The earlier plains stall reduced its opportunities to make calls. Over the common first 500 seconds per run, the earlier build cost about $0.272 and the updated build $0.266. That small difference is sensitive to estimation. The stronger result here is how much useful work each build finished for similar spending.

## What changed between runs

The earlier build was the working copy saved immediately before the [commitment changes](action-commitment.md#implemented-behaviour). The updated build included those changes together. Both used Phase 2 prompts, the swimming fix, staged level 3, `jev-latest` for choices and `gpt-4.1-mini` for planning. Neither skipped model calls during committed work. This compares the whole change set. It cannot isolate one fix or tell us how either build compares with the original prompts.

Each temporary build added the same planner note.

> Your objective today is to gather at least 8 tree logs from natural trees, of any species, and keep at least 8 logs in your inventory. Stay alive. After reaching the target, keep the logs and attend to your other needs.

Each bot started with an iron axe, eight bread, full health and food, zero logs and no personal history. Both had one optional synthetic routine, `gather_timber`, which calls `harvest nearest:log` twice and checks for two logs. All decisions were autonomous. No trees or supply chests were added.

| Minecraft 1.21.11 site | Seed | Start (x, y, z) | Closest sampled log, horizontal distance | First build |
|---|---:|---|---|---|
| Forest | 31471 | −70, 64, 232 | Oak, 6 blocks | Earlier |
| Plains | 31472 | 29, 63, −41 | Acacia, 17 blocks | Updated |
| Windswept forest | 31473 | −89, 86, 132 | Spruce, 8 blocks | Earlier |

Three local servers ran in parallel on easy difficulty. For each second run we restored the original world and player files, set clear weather and reset the clock to dawn. First observations matched within pairs on position, inventory, health, food, air, dimension, biome, history counts and model settings. The server identified the slope as windswept forest. Both bots reported snowy taiga there. Build order was split 2–1. Model choices and subsequent world events could differ.

Each launch had 600 seconds including startup. The first and last recorded states span about 597 seconds. Time at or above eight credits each interval to its preceding inventory state. The finish uses the last state within the deadline. Server counters independently measure logs broken, picked up and used. A mined block can be left behind or mined again after placement. These counters do not identify unique natural blocks.

## Cost accounting

Each process enforced the 600-second cutoff and ceilings of 1,500 Jev and 36 OpenAI requests. The [run table](autonomous-trials.csv) separates attempts, successful responses and usage reports. Dollar figures cover model usage only, excluding local compute, electricity and any unreported usage on errors.

- The [OpenAI rates](https://developers.openai.com/api/docs/models/gpt-4.1-mini) were $0.40 per million ordinary input tokens, $0.10 cached and $1.60 output. Cached input is included in total input in the CSV.
- The [Jev standard rate](https://help.typesafe.ai/articles/5187202169-how-much-does-jev-cost) was $0.042 per million input tokens with free output. The second wave reported `jev-1.14.0`. We assumed the same rate for the first wave, which recorded the alias and uncompressed request sizes but missed Jev usage. The second wave also read usage from a copy of each response.
- We estimated input for 4,027 first-wave Jev successes using 0.4341 tokens per uncompressed JSON byte across 3,952 second-wave reports. Predicting each measured site from the other two gave errors from −3.2% to +3.8%. Substituting the lowest and highest measured ratios gives $0.303–0.311 earlier and $0.330–0.334 updated. This sensitivity check cannot rule out systematic differences between waves.
- No request count ceiling was reached. Four attempts after the time cutoff were blocked locally. The earlier build had one Jev HTTP 502 on the slope and one OpenAI error at forest shutdown without usage. The temporary servers and bots were stopped. Production behaviour and personal histories were unchanged.
