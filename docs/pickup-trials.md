# Recovering dropped resources

22 December 2026 · [Roadmap](roadmap.md) · [Local results](pickup-trials.csv) · [Earlier autonomous trials](exploration-trials.md)

## What happened

On the earlier hosted shore run, the bot mined four spruce logs, picked up two and fell into the water. That trace lacked the final positions of the drops. In a local reproduction on seed 31707, the server located a missing log in water at Y 60.3, about six blocks below the trunk base. Another landed on the uphill side. In a separate low-ceiling test the old bot acquired the item from beside it and still waited out its 3.5-second walk budget. These observations explain two ways collection can fail or waste time. They cannot establish exactly where the original two logs went.

## Changes

- [Harvest](../packages/minecraft/src/skills/harvest.ts) takes a short step to safe nearby footing before cutting a trunk at a steep edge when possible. It checks the live block and demand again. Timber results distinguish blocks cut from matching logs received. A short pickup on a requested harvest leaves work outstanding.
- [Pickup](../packages/minecraft/src/skills/collect-drops.ts) is shared by harvest and standalone collection. It aims at visible drops and checks the ground, headroom, hazards and whether a lower landing has a way out. Each approach stops on inventory gain, disappearance, movement to a new block or arrival. One correction shares the 3.5-second budget. A failed stationary item is deferred for five seconds. A moved item or a different stack remains eligible.
- [Locomotion](../packages/minecraft/src/locomotion/controller.ts) keeps these walks under the existing rules that forbid digging and building, including when a route fails. Safety interruptions remain available. No new model decision is required.

## Local Minecraft comparison

Minecraft Java 1.21.11, peaceful daylight, isolated servers, one player with an iron axe. A script invoked the actual skills directly, without a planner or fast model. The prior controller was the build from the final local checks in the [exploration report](exploration-trials.md#final-local-checks). Each attempt reset the inventory, player position, dropped items and test blocks. The surrounding world persisted. Item motion was random. Each skill had a 12-second deadline and a further 500 ms for inventory updates, included in the elapsed times.

### Natural terrain

The test placed four spruce logs vertically and started on nearby dry ground. The first trunk from each earlier placement was used. Coordinates below give the trunk base and player start block.

| Terrain | Seed | Trunk | Start | Attempts per build |
|---|---:|---|---|---:|
| Desert | 31703 | −2844, 75, 2211 | −2846, 75, 2213 | 3 |
| Stony shore | 31707 | 78, 66, −222 | 81, 66, −222 | 10 |
| Birch forest | 31810 | −665, 115, 66 | −662, 115, 67 | 3 |

The script picked up visible spruce drops first if available, otherwise harvested nearby spruce. It stopped at four logs, no eligible action or four skill calls. The first three attempts per build were grouped across seeds. After the first observed loss we extended the shore comparison with seven more attempts per build, alternating which build went first. This is a focused regression check. The ten shore attempts share a site, and the script bypasses discovery, long-distance approach and competing tasks.

| Measure | Prior | Updated |
|---|---:|---:|
| Four logs collected across all three sites | 10/16 | 15/16 |
| Logs in inventory | 56/64 | 63/64 |
| Shore orders filled | 4/10 | 9/10 |
| Shore logs in inventory | 32/40 | 39/40 |
| Median shore time, including incomplete attempts | 5.705 s | 4.188 s |
| Minimum health | 20 HP | 20 HP |

Both versions recovered all four logs on every desert and birch attempt. On shore attempt eight the updated bot collected three and correctly reported a shortfall. The missing item ended up six blocks below the base. The controlled test supplied a single trunk. The next autonomous test should check whether the bot switches to another source when the last drop is unsafe.

### Controlled obstacles

Each of the same three seeds also hosted a level platform. Each build started four blocks away and ran one skill per scenario. Both builds recovered all nine reachable single items across level ground, a one-block ledge and a low ceiling, and all 12 logs from three four-block trunks. Neither recovered an item from the four-block pit. Depending on its motion the item could disappear from view before the attempt began. No player entered the pit. Median time under the low ceiling fell from 4.003 to 1.278 seconds including the 500 ms observation delay.

[Skill tests](../packages/minecraft/src/skills/survival-skills.test.ts), [drop tests](../packages/minecraft/src/exploration.test.ts) and [movement tests](../packages/minecraft/src/locomotion/controller.test.ts) cover lost items, moving stacks, cancellation, safe footing, pickup beside a surviving trunk and failed paths.

## Offline inference check

I matched each of the 480 scored Jev requests in the [earlier updated shadow runs](exploration-trials.csv) to the tick containing its start time. Each matched one engine call, and the token totals matched every seed. The 19 search calls marked eligible used 22,763 of 714,789 input tokens, or **3.18%**. At the trial rate that is about $0.00096 of the $0.03002 fast cost if every eligible call vanished and everything else stayed identical. This falls below the 5% target on those fixed traces.

The 180 calls during harvest and 18 during standalone collection used 308,817 tokens together. That includes time spent approaching blocks. It is a workload measure. A saving would require identifying quiet, progressing intervals, preserving interruptions and testing against autonomous decisions. Search skipping remains opt-in. No new hosted calls were made.

## Recovery versus replacement · 22 December 2026

[Demand follow-up](../packages/minecraft-brain/src/work.ts) now compares [harvesting](../packages/minecraft/src/skills/harvest.ts) with [recovering a drop](../packages/minecraft/src/skills/collect-drops.ts) when both skills are available. It leaves an ongoing harvest or collection alone. A distant cliff no longer suppresses this comparison on stable ground. Immediate danger, an exposed edge and protected goals still take precedence. Explicit pickup commands remain available independently of the comparison.

The comparison uses local observations. It ranks up to 12 matching stacks with safe footing in the search area, accounts for terrain and elevation, and divides effort by the number of items still useful. It compares the best recovery with harvesting one unit from a visible, compatible source. The replacement estimate includes walking, tool use and extra effort near a cliff. The initial rule switches when recovery costs over 1.2 times the estimated replacement effort. This margin and the effort weights are heuristics. A failed pickup temporarily suppresses only the attempted landing. The same comparison can stop a requested timber harvest from chasing a costly drop.

The policy recognizes logs, selected ores, cobblestone and ripe crops. It does not assume that an unknown block yields a requested item or that an ingredient is a finished product. With no viable source it leaves the need open for other decisions.

### Controlled choice checks

[Per-case results](replacement-trials.csv) cover three isolated Minecraft Java 1.21.11 worlds in peaceful daylight. Each used a fresh inventory and an iron axe. A script supplied the shortage, encoded the real observation, ran the follow-up decision, executed its proposed skill and checked server inventory. Each seed used the same platform geometry. The nearby source was a four-block spruce trunk three blocks away.

| Situation | Choice | Cases |
|---|---|---:|
| One log two blocks away | Recover | 3/3 |
| One log nine blocks away | Cut one replacement | 3/3 |
| Four logs nine blocks away, four needed | Recover stack | 3/3 |
| Item in a four-block pit | Cut one replacement | 3/3 |
| Distant single log with no trunk | Recover | 3/3 |
| Only a pit item available | Defer | 3/3 |

On natural shore terrain in seed 31707, the player started with three logs toward an order of four. A loose log was placed at the previously observed underwater coordinates and a replacement block uphill at (78, 69, −223). From two stable starts the bot cut one replacement, reached four and proposed no further collection. From the exposed edge it deferred with three still held. Neither safe start required entering water.

All 17 executed cases filled the request and maintained 20 HP. Four cases deferred. The harness checked decisions and physical outcomes in isolation. It did not test arbitration against other goals, long-term resumption after a deferral or inference savings. No hosted calls were made.
