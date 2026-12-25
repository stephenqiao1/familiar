# Autonomous recovery comparison

22 December 2026 · [Roadmap](roadmap.md) · [Per-run measurements](recovery-comparison.csv) · [Earlier controlled tests](recovery-trials.md)

**All 20 runs finished, but the update did not demonstrate an overall efficiency gain.** It finished sooner and used fewer reported tokens in six of ten pairs. The slower runs outweighed those gains. Both versions kept full health and recorded zero deaths.

| Measure | Previous | Updated | Change |
|---|---:|---:|---:|
| Orders filled | 10/10 | 10/10 | Same |
| Median completion | 16.19 s | 15.49 s | 4.3% faster |
| Mean completion | 17.42 s | 23.86 s | 36.9% slower |
| Main actions started | 89 | 106 | +19.1% |
| Failed or interrupted attempts with no spruce gain | 54 | 64 | +18.5% |
| Median reported tokens per order | 62,498 | 54,406 | −12.9% |
| Total reported tokens | 606,781 | 735,782 | +21.3% |
| Jev input tokens | 433,399 | 577,352 | +33.2% |
| Jev output tokens | 64,390 | 82,296 | +27.8% |
| OpenAI input and output tokens | 108,992 | 76,134 | −30.1% |

## What happened after the first pickup

| Measure | Previous | Updated |
|---|---:|---:|
| Median time to first partial inventory | 14.85 s | 12.98 s |
| Median time from partial inventory to completion | 1.31 s | 2.03 s |
| Aggregate seconds after partial pickup | 44.24 | 123.09 |
| Reported tokens before partial pickup | 429,210 | 360,231 |
| Reported tokens after partial pickup | 177,571 | 375,551 |
| Attempts started after partial pickup that ended without gain through failure or interruption | 13 | 15 |

On plains seed **33802** the updated bot interrupted a spruce harvest at 14.18 seconds to walk toward a block on the same trunk. At 14.45 seconds the remaining visible spruce block was three blocks above its feet. The bot held three logs by 14.9 seconds, spent 47.5 seconds in a continuous stretch of searching and eventually harvested that upper block by explicit position. It finished at 80.91 seconds versus 15.50 seconds previously. Neither run offered a targeted spruce pickup. The [named harvest resolver](../packages/minecraft/src/skills/harvest.ts) excludes logs more than two blocks above the feet. The trace cannot establish whether the bot could safely dig the upper block at the earlier position.

This pair added 200,503 reported tokens to the updated side, more than the overall difference of 129,001. Excluding this pair alone would change the comparison to 12.7% fewer tokens, 0.7% less aggregate time and 1.9% fewer no-gain attempts. All ten pairs remain in the primary result. No other single-pair omission reversed the direction of total token usage.

Across all pairs, the previous selector chose collection on three of six targeted pickup proposals. The updated selector chose it on 19 of 22. Twelve updated proposals occurred while collection was already running. Outside ongoing collection it chose pickup on eight of ten proposals. These are decisions, not distinct items. The updated group still recorded 47 interrupted harvest attempts immediately restarted at a different target without a recorded gain, versus 42 previously.

**Next experiment** — Recreate the final upper log on 33802 and vary reach, obstruction and footing. Compare the live block selected by a named harvest with the requested position before interrupting. Check whether the bot can continue the same task safely or needs a new approach. Measure the last log separately and retain the full ten-pair result as the baseline.

## Paired results

Each cell shows previous → updated. The no-gain count is a proxy for wasted actions. A useful approach or partially completed dig can end before the inventory changes.

| Seed | Biome | Seconds | No-gain attempts | Reported tokens |
|---|---|---:|---:|---:|
| 33801 | forest | 20.93 → 15.43 | 5 → 4 | 78,396 → 49,122 |
| 33802 | plains | 15.50 → 80.91 | 2 → 13 | 44,457 → 244,960 |
| 33803 | savanna | 18.12 → 14.50 | 4 → 7 | 67,078 → 49,677 |
| 33804 | savanna | 8.10 → 8.77 | 3 → 4 | 26,092 → 28,601 |
| 33805 | birch forest | 23.42 → 21.84 | 9 → 12 | 85,885 → 61,695 |
| 33806 | plains | 29.16 → 25.01 | 11 → 4 | 99,046 → 59,134 |
| 33807 | forest | 15.30 → 14.91 | 4 → 5 | 62,254 → 59,707 |
| 33808 | desert | 12.22 → 26.24 | 4 → 2 | 35,843 → 86,635 |
| 33809 | savanna | 14.61 → 15.52 | 3 → 7 | 44,989 → 46,650 |
| 33810 | birch forest | 16.89 → 15.47 | 9 → 6 | 62,741 → 49,601 |

## Protocol and limits

- Ten new Minecraft Java 1.21.11 seeds, five biomes, no platforms. Each pair started from copies of one saved world. Five pairs ran the previous build first. Up to three worlds ran concurrently. Hashes of 686 runtime JavaScript files differed only in the selector, the recovery policy and its export.
- Fresh stage 3 bots had an iron axe, eight bread, no starting logs and the same community order for four spruce logs. Each world had two or three placed four-block trunks with the nearest 9.5–12.1 horizontal blocks away. Five also had a loose stack of two. Easy difficulty, clear dawn, autonomous movement and action choices. Both experimental inference guards stayed in shadow mode.
- Each timer started at launch and ended at the first observation of four logs or 90 seconds. All 20 server checks confirmed completion. Nineteen counts matched exactly. The updated 33809 inventory rose from four to five in the 264 ms before the server check. Two preliminary baseline launcher attempts exited before bot startup or provider use. The corrected launcher used the original snapshots.
- Count main skill starts before the cutoff, excluding simultaneous side actions. For the no-gain measure, match each start of harvest, collection, movement to a target or search to a failure or interruption before cutoff. Count it if the spruce inventory never rose above the starting observation through the first observation at or after the end event. Exclude unfinished attempts. The first observation holding one to three logs begins the partial interval. Post-pickup action counts use start time.
- Count requests by start time. Jev 1.14.0 received 340 → 471 scored requests and GPT-4.1 mini received 27 → 20. Reported tokens combine inputs and outputs, with cached tokens included once. One Jev request in each group and one updated planner request lack usage. No usage was imputed. At the [earlier trial rate](search-trials.md), fast input cost rose from $0.0182 to $0.0242. Token counts alone do not establish the combined bill.
- Including requests sent while detecting completion, transport recorded 832 Jev and 49 OpenAI requests. The highest per-run counts were 166 and four, within limits of 240 and eight. No personal histories were loaded. One sample per build per seed leaves route choice, model responses and provider timing variable.

In the CSV, `order` records which build ran first, `loose` counts loose logs and `distance` measures the nearest placed trunk. `post` fields cover the partial interval. `noGain` uses the definition above. `offers` counts ticks with a targeted pickup proposal and `chosen` counts those that selected collection. `allFast` and `allPlanner` include the full process. Server mining counters cover the whole session.
