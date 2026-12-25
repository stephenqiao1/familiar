# Keeping a resource across changing plans

21 December 2026 · [Roadmap](roadmap.md#one-interpretation-of-each-task) · [Six run records](commitment-trials.csv)

The updated bot reached eight logs within 22 seconds in all three worlds and stayed above or at that minimum in every later observation. The previous build reached eight in two worlds. The plains pair accounts for most of the difference. The updated bot also kept harvesting far beyond the task, especially on the slope. Extra logs earn no additional credit here.

## Task results

| Site | Build | First eight (s) | Seconds at 8+ | Mined | Picked up | Peak | Finish | Deaths |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Forest | Previous | 33.4 | 515.6 | 71 | 67 | 31 | 31 | 0 |
| Forest | New | 14.0 | 585.7 | 108 | 107 | 99 | 89 | 0 |
| Plains | Previous | Never | 0 | 0 | 0 | 0 | 0 | 1 |
| Plains | New | 21.1 | 578.5 | 46 | 45 | 43 | 42 | 0 |
| Windswept forest | Previous | 18.7 | 580.9 | 38 | 35 | 35 | 35 | 0 |
| Windswept forest | New | 19.1 | 580.8 | 171 | 155 | 155 | 143 | 0 |

![Log inventory over time. The previous bot never reached eight on the plains. Both builds spent nearly equal time at target on the slope despite very different final quantities.](commitment-inventory.svg)

The previous forest bot spent 50.8 seconds below the minimum after first reaching it. The previous plains bot spent 277 seconds searching for `nearest:tree_log` and died once. Neither bot on the slope lost the minimum. Across the two forests alone, both builds succeeded twice. The updated pair held the target for 70 seconds longer in total and cost about $0.260 versus $0.236 at the rates below. There was no clear cost advantage across sites.

## What the traces show

- **Search.** The previous bots reported 13 named searches as complete without a recorded find. The new bots reported zero. A valid search can still consume time. The new forest and plains bots spent about 223 and 184 seconds respectively looking for a chest.
- **Excess work.** Of 100 new timber routine starts, 92 occurred with at least eight logs already held. Some later plans requested specific species or larger quantities. On the slope even those higher targets were sometimes already satisfied. A minimum permits surplus work, so the test cannot classify every extra log as waste.
- **Completion bug.** On 628 recorded slope ticks, the active step asked for 20 oak and 45 spruce logs in either order. The trial parser read the abbreviated second quantity in `carrying at least 20 oak_log and 45 spruce_log` as part of a single item name. It returned false on every one. The [revised parser](../packages/minecraft-brain/src/conditions.ts) expands the omitted verb and returned true on all 628 of those same inventories. These are repeated observations. Replay cannot predict how many actions would have changed.
- **Restarts.** The timber routine was interrupted 72 times in 82 starts previously and 68 times in 100 starts with the update. Immediate restarts with a different outer target rose from 29 to 34. This counts same-tick interruption and restart events, excluding explicit task changes. Five new forest proposals changed the outer target without a recorded restart. The traces cannot establish whether every restart was redundant.
- **Skipping inference.** The new bot skipped nine fast decisions, all on the slope. Local checks still ran. An earlier offline replay of 7,978 decisions from the [prior experiment](autonomous-trials.md) found 131 candidates without recorded switches under the strict guard. Counting broad repetitions would have included 77 switches. Replay opportunities are distinct from actual omissions. [Loop tests](../apps/run-bot/src/commitment.test.ts) verify immediate reconsideration for a threat or a stall.

## Cost and coverage

| Across three launches per build | Previous | New |
|---|---:|---:|
| Successful finishes | 2/3 | 3/3 |
| Seconds holding eight / observed seconds | 1,096.5 / 1,790.83 | 1,745.0 / 1,790.65 |
| Time at target | 61.2% | 97.5% |
| Jev requests / OpenAI requests sent | 4,015 / 76 | 4,200 / 81 |
| Estimated combined model spend | $0.3273 | $0.3696 |
| Estimated spend per successful finish, including misses | $0.1637 | $0.1232 |

Estimated from reported usage on all 8,215 successful Jev and 155 successful OpenAI responses. [Jev rates](https://help.typesafe.ai/articles/5187202169-how-much-does-jev-cost) were $0.042 per million input tokens with free output. Every measured `jev-latest` response reported `jev-1.14.0`. [OpenAI rates](https://developers.openai.com/api/docs/models/gpt-4.1-mini) for `gpt-4.1-mini` were $0.40 per million uncached input, $0.10 cached and $1.60 output. CSV input includes cached tokens. These estimates exclude local compute and unreported usage on two OpenAI errors near shutdown, one per build.

Each process enforced caps of 1,500 Jev and 36 OpenAI requests and a 600-second deadline. The new slope bot's 37th planner attempt was blocked locally at 595.26 seconds. This produced the only logged region error. At 595 seconds, before that limit, the result was still two successes versus three and estimated total spend of $0.325 versus $0.368.

## How the comparison ran

The previous build was the updated build from the [earlier autonomous trials](autonomous-trials.md). The new snapshot combined shared resource names, explicit search failures, a standing reserve, progress and routine checks, and guarded fast decisions. Both received the same staged level 3 objective to gather and keep at least eight natural logs of any species, stay alive and then address other needs. Both processes received `FAMILIAR_KEEP=8:log`. Only the new build understood the setting and supplied a live reserve note.

Each fresh bot started with one iron axe, eight bread, full health and food, zero logs, no personal histories and one optional synthetic routine. The routine tries `harvest nearest:log` twice with a two-log completion condition. Further decisions were autonomous. Three local Minecraft 1.21.11 survival servers ran in parallel on easy difficulty.

| Site | Seed | Start (x, y, z) | Nearest sampled log horizontally | Ran first |
|---|---:|---|---|---|
| Forest | 31481 | 251, 64, −188 | Oak, 6 blocks | Previous |
| Plains | 31482 | −636, 73, 399 | Oak, 17.2 blocks | New |
| Windswept forest | 31483 | 3264, 81, 651 | Spruce, 8.9 blocks | Previous |

Each pair started from a restored copy of the same world and player data with clear weather at dawn. First observations matched on position, health, food, air, inventory, biome, dimension, history counts and model settings. Each window includes startup. Time at target credits each interval between observations to the preceding inventory. The largest gap was 1.49 seconds. All six last observed inventories agreed with separate server checks at about 598.6 seconds. Mined and picked-up counts come from server statistics at shutdown and can include repeated blocks. The new forest and slope processes required termination after a 12-second shutdown grace period. The deadline still controlled metering and inventory analysis. All temporary servers stopped.

**Scope of the evidence.** Both trial builds were frozen before launch. Follow-up changes to compound completion checks, search spellings, automatic replenishment, mixed-species crafting, recipe and furnace selection, and signal reads were checked locally only. One pair per terrain, a supplied tool and a seeded routine cannot establish a general gain in intelligence, learning, cooperation or cost efficiency. Next, replay satisfied objectives with the same proposed actions, distinguish spending on other needs from unnecessary repeat work, and measure each change separately before scaling up.
