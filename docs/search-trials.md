# Should the bot skip fast decisions while exploring?

21–22 December 2026 · [Roadmap](roadmap.md) · [Hosted runs](search-trials.csv) · [Local runs](search-local.csv)

**Keep shadow mode as the default.** Both modes completed two of three orders. Reported cost fell 13.4% with skipping, entirely through lower planner spending. The fast model used 0.4% more input tokens, and the forest bot needed 36.7 seconds longer to collect the logs. One pair per seed cannot isolate the effect of the guard.

## Hosted results

| Measure across three 180-second runs per mode | Normal (shadow) | Skip |
|---|---:|---:|
| Named searches with any eligible decision / starts | 11 / 15 | 7 / 10 |
| Named search ticks | 610 | 908 |
| Eligible calls in shadow or fast decisions bypassed in skip | 111 | 95 |
| Spruce searches only, eligible or bypassed decisions | 41 | 49 |
| Orders held at finish | 2 / 3 | 2 / 3 |
| Spruce logs held | 8 | 8 |
| Total damage / deaths | 5 HP / 0 | 0 HP / 0 |
| Jev requests / reported input tokens | 1,134 / 1,335,661 | 1,106 / 1,341,055 |
| Planner requests | 27 | 19 |
| Jev cost | $0.05610 | $0.05632 |
| Planner cost | $0.03440 | $0.02207 |
| Estimated total / completed order | $0.09050 / $0.04525 | $0.07839 / $0.03919 |

| Site | Shadow candidates / traced search calls | Bypasses / search ticks in skip mode | Time to four logs, shadow → skip | Minimum health, shadow → skip | Estimated cost, shadow → skip |
|---|---:|---:|---|---:|---:|
| Plains | 72 / 154 | 47 / 274 | 17.8 → 17.2 s | 20 → 20 | $0.03017 → $0.02187 |
| Desert | 39 / 379 | 44 / 371 | Neither succeeded | 18 → 20 | $0.02516 → $0.01986 |
| Forest | 0 / 58 | 4 / 263 | 53.6 → 90.3 s | 19 → 20 | $0.03517 → $0.03665 |

**How often did the guard apply?** In shadow mode 111 of 591 traced search calls qualified (18.8%). No candidate produced a different main action. Three further matches already had rest-only menus. In skip mode the guard bypassed 95 of 908 named search ticks (10.5%), or 7.7% of all 1,233 ticks. Neither the 111 candidates nor the 95 bypasses triggered the safety screen. No other player was present.

**What was the bot looking for?** For spruce alone, 41 of 441 traced search calls qualified (9.3%) and 49 of 509 search ticks were bypassed (9.6%). Follow-up chest searches accounted for 70 shadow candidates and 46 bypasses. All 70 shadow chest candidates came from the plains bot after it met the quota. Counting every eligible tick as an independent trial would overstate the evidence.

**Where did the money go?** The 111 eligible shadow calls used 116,146 reported input tokens worth $0.00488, matched by request start time within each decision. Omitting every one at unchanged behaviour is an optimistic estimate. A two-second heartbeat still requires periodic decisions. Across the live arms, Jev requests fell by only 28 and the larger average request offset that change. The existing position guard also skipped 19 decisions in shadow runs and zero in skip runs. The eight fewer planner requests came entirely from the plains pair. Different paths and subsequent goals confound the comparison.

**Before follow-up work.** Count Jev requests started before the first observation with four logs, or the deadline for the desert. Requests fell from 597 to 583, while reported input rose 4.3% from 673,173 to 702,420 tokens ($0.02827 → $0.02950). Plains usage fell from 34,920 to 30,416 tokens and desert usage fell from 471,935 to 342,599. Forest usage rose from 166,318 to 329,405 as the bot took longer to finish. Each group lacks one usage report.

**Checks and limitations.** Each arm has one Jev timeout and one planner error without usage. Each blocked one further Jev attempt at shutdown. No run exhausted either request cap. Exclude two ticks starting after the deadline. All six server inventory checks agreed with the final observations. The [earlier injected interruptions](work-trials.md) complement this small single-player sample.

**Next test.** Repeat matched runs on fresh seeds with both short and long searches. Score the time and fast tokens up to the quota or deadline separately from follow-up work. Include another player and verify responses to interruptions. Reconsider the default if fast inference cost falls consistently while preserving completion, time to quota and safety.

## Experiment

Use the same working tree based on `b4d82c5`, staged level 3, one fresh character, a reserve of four spruce logs and an instruction to find and keep them. No other wood counts. The bot chooses its own route and can switch tasks. No waypoints, action votes or disruptions were injected. Both modes keep the position guard enabled. Only `FAMILIAR_SEARCH_DECISIONS` differs within a pair.

Each pair starts from copies of the same Minecraft Java 1.21.11 world, on easy difficulty at daybreak in clear weather. The bot starts with an iron axe, eight bread, full health and hunger, and no logs or personal history. Placed four-block spruce trunks supplement natural terrain. None are inside the 16-block detection radius. The local runs use both placements. The hosted comparison uses a short approach and two longer ones, chosen after the local runs.

| Seed | Spawn | Biome | Nearest far trunk | Added near ring | Hosted site | First mode |
|---|---|---|---:|---:|---|---|
| 31601 | 34, 64, −127 | Plains | 41.3 | 26 | Near | Shadow |
| 31602 | −769, 71, 4928 | Desert | 49.3 | 30 | Far | Skip |
| 31603 | −1760, 85, 1024 | Forest | 57.3 | 34 | Far | Shadow |

Distances are horizontal blocks. The near variants add twelve trunks at 30-degree intervals, rounded to block coordinates. Three worlds run concurrently. Each arm starts in a separate process. Elapsed time includes connection. Equal launch windows allow different tick counts, actions, model latency and provider cache reuse.

## Local checks

An offline Echo policy requests a named search for missing, unseen spruce and harvesting once visible. The fast policy prefers eating when hungry, then harvesting visible spruce while short, otherwise resting. The Minecraft controller handles movement, interruptions and inventory. No provider was called. These runs test the guard under real movement with a prescribed policy.

| Placement and duration per bot | Shadow candidates / search calls | Skip decisions / search ticks | Fast calls, shadow → skip | Successful inventories, shadow → skip |
|---|---:|---:|---:|---:|
| Far, 60 s | 51 / 342 | 50 / 308 | 378 → 322 | 0 → 0 |
| Near, 120 s | 3 / 253 | 4 / 155 | 749 → 746 | 1 → 2 |

The extra success was in the forest, where neither mode bypassed a decision. The server recorded one health point lost across the six shadow runs and two across the six skip runs, with no deaths. Changing both placement and duration prevents attributing differences between sets to distance alone.

## Hosted measurement method

Each 180-second launch uses Jev 1.14.0 for fast decisions and GPT-4.1 mini for planning. The harness caps requests at 500 and 15 respectively and blocks new requests at the deadline. No local Echo policy is loaded. The planner receives the outcome and chooses the skills. The earlier [six hosted runs](work-trials.md) contained no named searches. This experiment specifically encourages exploration and cannot estimate the frequency of search in ordinary play.

- **Search coverage.** Run the [audit](../apps/run-bot/scripts/commitment-audit.ts) on full traces for each arm. Count a search tick when the current skill is `look_for` with a `nearest:` target. Count starts separately. A long search can contribute many consecutive ticks. The shadow measure counts candidates on calls with an engine trace. The skip measure counts fast-region bypasses. A bypass can coincide with a menu that would have avoided a request anyway.
- **Productivity.** Check first observed time with four spruce logs and quantity still carried at the end. Check server inventory near 178.5 seconds and server mining and pickup counters after shutdown. A sighting alone does not count as success.
- **Safety.** Check minimum health, server damage and deaths. On candidate and bypass ticks, screen for low air, fire, lava, falling, critical health or hunger, displacement, stuck movement, nearby speech or players, sudden events, hazards, hostile mobs and changes in health, food, deaths or inventory. A clean sample cannot rule out missed events between observations or establish multiplayer safety.
- **Cost.** Use transport counts including failures. Apply the [same rates as the preceding experiment](work-trials.md) to reported tokens only. Per million tokens, Jev input costs $0.042 and planner uncached input, cached input and output cost $0.40, $0.10 and $1.60 respectively. These estimates exclude local compute and unreported usage. The total combines changes in behaviour, request size, cache reuse and planning frequency.

### Reading the CSV files

`eligibleRuns` counts named searches with at least one shadow candidate on a traced call or one bypass. `started` counts all named starts and `found` counts successful spruce search events. `opps` combines traced search calls and search bypasses. `cand` excludes `withoutCall`, which counts shadow matches lacking a traced call. `switch` counts changed main actions on traced candidates. `skip` counts search bypasses and `other` counts other committed skips. The `spruce` columns restrict the measures to the original target. `unsafe` counts flagged candidates or bypasses. `fast` counts logged engine decisions. `jev` and hosted `plans` count sent requests, including those without a usage report. Blocked attempts never reached a provider. `harvest` includes all harvest starts. Mining, pickup and inventory columns count spruce logs only. A blank `first4` means the quota was never observed.
