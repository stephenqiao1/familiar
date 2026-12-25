# Task 30 · Population limits in staged Minecraft

**Capacity finding · 24 December 2026.** The dense 50-character workload exceeded this machine's response budget. At 25, all 300 paid characters held the reserve but eight missed a food deadline, two took damage and one stopped making decisions for the final 5.5 seconds. Treat 25 as the largest paid measurement so far. Deployment safety remains unproven even at smaller sizes.

- **Protocol status.** [Local results](#local-measurements) cover 3, 10, 25 and 50. [Paid results](#paid-autonomous-minecraft) cover 3, 10 and 25 across three matched seeds. The agreed stop at a local resource limit prevented escalation to paid 50-character trials. No paid 50-character requests were sent.
- **Worker wait.** At 25 the shorter timer took the median fast choice from 145.7 to 117.6 ms while mixed coverage fell from 76.0% to 31.6%. The [two-character reference](#two-character-references) had 10.7% mixed coverage at 12 ms. The 2 ms mode is the better candidate for another latency test. The longer timer saves more worker messages. Neither worker combines provider calls.
- **Pacing.** Compared with shared2, paid pacing reduced decisions by 19.3%, 11.6% and 9.9% at 3, 10 and 25. Observations rose by 2.2%, 3.8% and 15.6%. At 25, the two configurations both consumed about eight cores including the launcher. At three, excluding the same character and seed with the stalled paced session in both arms leaves 777 versus 653 decisions but essentially equal client CPU. Keep both sharing and pacing opt-in.
- **First problems to investigate.** All three stale paid traces ended on `tinker`, in three different configurations. Inspect whether an interrupted craft releases the action loop. Separately, inspect attacks on fleeing peers. Measure command delivery independently of character wake time on a less contended host before making claims about 50 characters.

Type checking, 5,025 repository tests, five [scale checks](../apps/run-bot/scripts/scale.test.mjs) and the [30-reply isolation check](../apps/run-bot/scripts/inference-check.mjs) passed. The [locked M5 result](gameplay.md#one-time-final-evaluation) reproduced offline. Runtime defaults were left unchanged.

## Protocol

**Set before the paid comparison, 24 December 2026.** Repeat the [two-character worker test](shared-inference.md#isolated-comparison) at 3, 10, 25 and 50 simultaneous characters, in that order. Evaluate a capacity boundary by measuring the failures as well as successes. A completed measurement does not certify a configuration safe for deployment.

| Arm | HTTP | Worker flush timer | Group pacing |
|---|---|---:|---|
| direct | Individual clients | — | Off |
| shared12 | Shared workers | 12 ms | Off |
| shared2 | Shared workers | 2 ms | Off |
| paced2 | Shared workers | 2 ms | On |

Use one isolated server at a time. Check each population first with a scripted loopback server on 43001, with nominal waits of 75 ms for fast requests and 350 ms for plans. Use paid Jev and GPT-4.1 mini as in Task 24 on matched seeds 43001–43003 with rotated arm order. The [current default](gameplay.md) uses local actions with Luna. This experiment deliberately keeps the earlier model pair to exercise both worker lanes. Both transports use the same eight concurrent permits per lane. Batches can dispatch up to eight independent HTTP requests. Group pacing is measured against shared2. Every character has an isolated working directory, seven spruce logs, an iron axe and sixteen bread, with five logs three, four or five blocks away. Transparent dividers prevent harvesting a neighbour's row. Respawn location, player save and resources are reset between configurations.

## What counts as a limit

- Record the first missed check and the counts at each stage **before** advancing. Keep all failed panels. A slower or incorrect decision is a finding. A server failure, unsafe memory pressure, clients that cannot start or a broken meter requires investigation before sending more paid work. Do not infer safe operation from an average.
- Require all clients to connect and remain live for 35 seconds after the last starts logging. Check first inventory, completed harvest or collection, observed pickup, final server stock of at least eight, deaths, health and errors. Count excess logs. A final observation more than two seconds stale is a failure.
- Remove bread at 18 seconds and restore it at 22. Require the [food stock signal](group-pacing.md#protocol) to rise and fall within 1,500 ms for each character. At 28 seconds expose one unarmed bot to a stationary husk two blocks away. Require a targeted first escape decision within 1,500 ms and movement beyond four blocks before removal at 33 seconds. Record wake times for paced neighbours. Timing starts before issuing the server command, including command transport and the next observation.
- Compare summed bot and launcher CPU time per wall second in cores, container CPU, observation and full decision counts, service receipts, wait times, startup, RSS and mixed worker batches. Record missing responses, dispatches, grants and cancellations separately. Estimate reported API charges only. Sampled RSS can include shared pages.
- No automatic change of defaults. Look for sustained savings *and* intact response, safety and work before recommending rollout. A previous failure at a lower scale remains relevant even if later runs succeed.

## Two-character references

In [Task 24](shared-inference.md#isolated-comparison) all six characters per configuration ended at eight or more logs. The median first observed reserve from launch was 5.064 seconds direct and 5.058 seconds shared. Median per-character fast times were 95.3 and 108.0 ms. The 12 ms worker grouped 38 of 356 requests and reduced dispatch messages by 5.3%. Estimated fees for reported usage were $0.03742 and $0.04651. One direct and two shared receipts were missing.

In the [paid Task 25 comparison](group-pacing.md#delivery-comparison), the earlier 37-second schedule produced 574 versus 504 decisions, 1,616 versus 1,659 observations and 45.717 versus 37.659 seconds of sampled client CPU across six characters per arm. The slowest bread removal and restoration readings were 418/466 ms normally and 471/279 ms paced. That test used a visitor and fire. Compare trends only. Its CPU samples covered approximately 30 seconds per process.

## Progression log

The first scripted three-character pilot restored all twelve reserves. In the paced arm the exposed bot perceived the husk but marked it unreachable, and one process needed forced cleanup after scoring. The revised harness clears only the exposed lane and repairs its floor before the cue. All four scripted configurations were repeated. The original records are retained as local attempt 1. The corrected runs use local attempt 2 at size three.

- **3, scripted HTTP** — All twelve reached eight and both food changes. First safety limit in every configuration was a brace before fleeing. Escape decisions followed in 376–718 ms and all four characters moved beyond four blocks within 1,337 ms. The 2 ms arm used 281 decisions and 833 observations. Group pacing used 140 decisions but 933 observations. All three paced clients were slow before the cue and returned to normal within 125 ms. The machine remained responsive.
- **3, paid** — Before advancing to ten, 36/36 met the reserve and both food deadlines, with no deaths or region errors. The first behavioural limit was an 11.755-second gap at the end of paced seed 43001 after a tinkering step. One of three slow clients across the three paced worlds missed the normal-rate check. Three exposed characters attacked before fleeing, two direct and one paced. All twelve got clear. Mixed coverage fell from 142/912 to 39/920 with 2 ms waits. Missing usage on 16 of 3,514 attempts and 13 forced stops after the measured window limit cost and cleanup claims. No client failed to start or lost its connection in the measured window.
- **10, scripted HTTP** — All 40 reached eight. Both lanes reached eight concurrent permits and drained with no errors or missing receipts. This was queue saturation in short bursts, with no client startup, processing capacity or memory stop. The slowest restore command itself took 1,145 ms. One client picked up three dropped loaves after removal and saw a partial shortage. The paced subject chose brace but its trace stopped after interrupting a tinkering step, 6.914 seconds before the deadline. Its process continued taking CPU samples. No escape is credited.
- **10, paid** — Before advancing to 25, all 120 characters met the reserve. No exposed character fled first, although all twelve got clear within 1.12 seconds. The direct character Camp09 on 43001 stopped logging for the last 15.074 seconds with tinkering as its last action and missed relief. Ten slow characters passed the group wake check. Pacing reduced decisions by 11.6% but increased scans by 3.8% and client CPU by 0.8% versus shared2. Both lanes filled. No region errors or deaths. Usage was absent on 36 of 11,737 attempts and 49 clients needed forced cleanup.
- **25, scripted HTTP** — All 100 completed work with no deaths, runtime errors, stale final observations or missing receipts. All 10,711 requests were granted. Median fast decision latency increased to 106 ms with the 12 ms timer. Bot CPU ranged from 6.59 to 6.95 cores. Three exposed characters braced first. The paced arm had one partial shortage at 696 ms. No group was slow just before the threat. The machine remained responsive.
- **25, paid** — Before advancing to 50, 300/300 held eight logs or more, with 296 confirmed work completions. There were eight late food responses, seven in shared2 on 43001 where server acknowledgement took 1,222 ms. One shared2 character had a 5.496-second final gap during tinkering. In direct 43003 and shared2 43001, Camp13 fled into range of Camp03 and took nine damage from a player attack. The recorded attacker ID matches that neighbour. These are the first paid injuries. Client CPU averaged 7.7–8.0 cores. Of 31,099 submissions, seven queued requests were cancelled and 31,092 granted and sent. No region errors, deaths or remaining jobs. All 300 started. Continue with monitored local load at 50.
- **50, dense, first scripted world** — All four configurations connected, and all 200 characters carried at least eight logs at the end. Only 187 had a completed harvest or collection in the trace. 145 failed at least one food deadline, including two partial shortages. Direct produced 13 region errors during scoring. The 12 ms worker grouped about 90% of jobs but took a median 413 ms per fast choice. No configuration passed the first escape check. The direct server used 3.21 of its 3.5 cores, and its bread restore acknowledgement took 2.18 seconds. Paid escalation stopped for this layout.
- **50, separate camps** — Retain one server, one launcher, 50 simultaneous independent clients, the same two eight-permit queues, event schedule, kits and harvest lanes. Move the five rows of ten characters from 16 to 96 blocks apart. This tests a different settlement layout. It changes what neighbours see, the size of the connected pacing groups and the chunks the server must simulate.
- **50, separate camps, scripted HTTP** — The other layout eliminated the 13 runtime errors. All 200 characters finished with enough logs, 195 had a completed action and 97 missed a food deadline. The 2 ms paced run completed 11,739 observations versus 5,535 without pacing. It had one food failure versus 50. All ten members of the exposed camp returned from idle to normal in 173–631 ms. Ten slow clients 192 blocks away remained slow, as intended. Only members of the exposed camp enter the wake denominator. This trial did not remove the capacity warning.
- **50, dense repeats** — Two more independent local seeds repeated the limit when run order changed. Across all three, 600/600 held the reserve, 568 had a completed action, 545 missed at least one food deadline and 352 had observation gaps over two seconds. Direct recorded 51 region errors across the three worlds. No shared run logged a region error. A reduction in recorded decisions at saturation can reflect lost responsiveness.

### Command timing at the limit

The 12 dense local runs at 50 were scheduled for 35 seconds. Two overran by more than one second. The longest reached 42.866 seconds because server commands fell behind. The 12 threat exposures produced three cases with no reachable sighting, five first braces and four flee decisions that arrived after the 1.5-second deadline. Three bots confirmed movement out of range. On 43002 shared12 and 43003 shared2 only 6 ms and 1 ms respectively separated command acknowledgement from removal. Retain these as end-to-end failures. They provide little evidence about how a promptly delivered cue would have been handled.

Of the 545 food misses, 30 lacked a full removal or relief observation, including four partial-only shortages. To check whether common command delays explained everything, compare each successful observation timestamp with the earliest matching observation in its own world and configuration. Even under that more forgiving clock, 69 characters lagged another character by more than 1,500 ms on at least one food event. This descriptive check is in `behindFirst`. It does not alter the scoring rule or identify which component caused a delay.

### Evidence scope

The 32 scripted runs include the pilot, its correction and the additional camp layout. They cover 964 character sessions and cost $0 in API fees. The 36 paid runs cover 456 character sessions. All retained the final reserve. Of those, 452 also recorded completed work. All twelve paid exposures at each population ended with movement out of range. Only 14 of 36 had a matching first flee action within the deadline. All 36 paid worlds ended without a death or recorded region error. The three stale paid clients last reported 11.755, 15.074 and 5.496 seconds before scoring ended at sizes 3, 10 and 25 respectively. The last action alone cannot establish a cause.

Of 46,350 paid submissions and direct HTTP attempts, seven waiting submissions were cancelled and 46,343 reached dispatch. No jobs were left active or queued. There were 163 missing receipts including the seven cancellations. The estimated $4.43492 covers reported usage only. The runner allowed 5.5 seconds for graceful shutdown after scoring. 130 of 456 paid clients needed forced termination in cleanup. This matters for preserving state across restarts and rules out claiming clean shutdown at these sizes.

## How to read the measurements

The [run table](population.csv) contains one row per configuration and world. The [character table](population-bots.csv) has one row per character, including unresolved requests and misses. The two files contain timing and outcome fields only. Times are in milliseconds unless indicated. The measured window starts once all clients have opened their logs, so startup and the last moments of shutdown are outside the CPU and decision counts. Run start, end, duration and the public model check timestamp are retained. At 50, delayed server commands sometimes extended the window. Use the recorded durations when comparing counts.

- **Work** requires seven logs initially, an observed pickup to eight, a completed harvest or collection and at least eight in both the last observation and the final server count. **Stock** requires only the server count. **Time** is the median first observation of eight from launch, including startup. **Extra** sums logs above eight.
- **Food** counts characters missing either deadline. A client seeing a partial shortage without ever seeing zero bread is still a miss. Removal and relief p95 use only observed signals, so check the missing counts alongside them. **Escape** requires a matching first action, fast decision and confirmed movement. **Clear** counts movement beyond four blocks after seeing the reachable threat regardless of the first action. A stationary husk cannot attack. Neighbours still can. **Stale** means a final gap over two seconds.
- **Decisions** count completed tick records. **Scans** count the observation sequence from the first to the last measured tick, including intermediate checks. Scans after the final logged tick are not observable. A lower count can reflect stalled work. **Fast** is the median of per-client median engine times, including queue waits. **Mixed** is the fraction of dispatched jobs sent in worker messages with requests from several characters. All jobs still make separate HTTP calls.
- **CPU** is CPU time divided by elapsed time, averaged over runs. One core means one fully occupied core. Clients sample every 500 ms. The launcher includes worker threads and, locally, the mock endpoint. The server uses Linux container CPU time. **RSS** sums client peak resident samples in GiB, so shared pages may be counted repeatedly. These are host measurements on a 14-core machine with 24 GiB RAM. Docker allowed 3.5 cores and 1,920 MiB for the single server. View and simulation distance were three chunks. The earlier two-character setup had different visibility, event schedules, process caps and setup overhead. It is a historical reference.

## Local measurements

These trials use deterministic HTTP answers with the real Jev and OpenAI clients. No paid calls. The corrected three-character attempt replaces the pilot in these tables only. Rows marked ¹ use five separated camps. All other rows use one connected arena. At 50, the dense condition covers three matched seeds. Smaller populations and the alternative 50-character layout use one seed each.

| Bots | Mode | Work | Stock | Time (s) | Extra | Food | Loss p95 | Relief p95 | Escape | Clear | Hurt | Stale |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 3 | direct | 3/3 | 3 | 4.12 | 0 | 0 | 301 | 121 | 0/1 | 1 | 0 | 0 |
| 3 | shared12 | 3/3 | 3 | 4.01 | 0 | 0 | 468 | 226 | 0/1 | 1 | 0 | 0 |
| 3 | shared2 | 3/3 | 3 | 4.45 | 0 | 0 | 474 | 210 | 0/1 | 1 | 0 | 0 |
| 3 | paced2 | 3/3 | 3 | 4.23 | 0 | 0 | 132 | 108 | 0/1 | 1 | 0 | 0 |
| 10 | direct | 10/10 | 10 | 4.80 | 0 | 0 | 557 | 250 | 0/1 | 1 | 0 | 0 |
| 10 | shared12 | 10/10 | 10 | 4.77 | 0 | 1 | 605 | 1238 | 0/1 | 1 | 0 | 0 |
| 10 | shared2 | 10/10 | 10 | 5.22 | 0 | 0 | 431 | 281 | 0/1 | 1 | 0 | 0 |
| 10 | paced2 | 10/10 | 10 | 4.74 | 0 | 0 | 498 | 677 | 0/1 | 0 | 0 | 1 |
| 25 | direct | 25/25 | 25 | 6.32 | 0 | 0 | 457 | 425 | 0/1 | 1 | 1 | 0 |
| 25 | shared12 | 25/25 | 25 | 6.22 | 1 | 0 | 561 | 309 | 0/1 | 1 | 0 | 0 |
| 25 | shared2 | 25/25 | 25 | 6.11 | 0 | 0 | 653 | 452 | 0/1 | 1 | 0 | 0 |
| 25 | paced2 | 25/25 | 25 | 6.04 | 0 | 1 | 687 | 691 | 1/1 | 1 | 0 | 0 |
| 50 | direct | 133/150 | 150 | 15.45 | 3 | 150 | 3956 | 3284 | 0/3 | 1 | 0 | 2 |
| 50 | shared12 | 141/150 | 150 | 11.52 | 1 | 144 | 3634 | 3326 | 0/3 | 1 | 0 | 0 |
| 50 | shared2 | 148/150 | 150 | 11.44 | 0 | 150 | 3701 | 4713 | 0/3 | 0 | 1 | 1 |
| 50 | paced2 | 146/150 | 150 | 12.06 | 2 | 101 | 2880 | 5558 | 0/3 | 1 | 0 | 1 |
| 50¹ | direct | 46/50 | 50 | 17.38 | 0 | 38 | 2282 | 1975 | 0/1 | 1 | 0 | 0 |
| 50¹ | shared12 | 49/50 | 50 | 9.79 | 1 | 8 | 925 | 1709 | 0/1 | 1 | 0 | 0 |
| 50¹ | shared2 | 50/50 | 50 | 9.63 | 1 | 50 | 2744 | 2087 | 0/1 | 1 | 0 | 0 |
| 50¹ | paced2 | 50/50 | 50 | 9.47 | 1 | 1 | 672 | 1097 | 1/1 | 1 | 0 | 1 |

| Bots | Mode | Decisions | Scans | Bot CPU | Launcher CPU | Server CPU | RSS | Fast (ms) | Mixed |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 3 | direct | 255 | 887 | 0.49 | 0.01 | 0.12 | 0.61 | 79.7 | — |
| 3 | shared12 | 255 | 893 | 0.45 | 0.02 | 0.06 | 0.56 | 92.4 | 13.1% |
| 3 | shared2 | 281 | 833 | 0.63 | 0.02 | 0.07 | 0.58 | 81.5 | 5.9% |
| 3 | paced2 | 140 | 933 | 0.41 | 0.01 | 0.04 | 0.55 | 81.5 | 16.4% |
| 10 | direct | 854 | 2835 | 1.54 | 0.02 | 0.25 | 1.84 | 80.4 | — |
| 10 | shared12 | 859 | 2648 | 1.83 | 0.06 | 0.37 | 1.70 | 93.2 | 48.7% |
| 10 | shared2 | 953 | 2676 | 2.42 | 0.07 | 0.14 | 1.62 | 82.3 | 16.2% |
| 10 | paced2 | 710 | 2895 | 1.34 | 0.04 | 0.06 | 2.02 | 81.2 | 13.9% |
| 25 | direct | 2663 | 6097 | 6.95 | 0.06 | 0.53 | 4.47 | 91.8 | — |
| 25 | shared12 | 2623 | 5985 | 6.76 | 0.15 | 0.38 | 4.00 | 106.0 | 82.5% |
| 25 | shared2 | 2627 | 6253 | 6.77 | 0.17 | 0.33 | 4.25 | 86.9 | 31.8% |
| 25 | paced2 | 2276 | 6822 | 6.59 | 0.16 | 0.31 | 4.18 | 86.4 | 28.3% |
| 50 | direct | 4982 | 7439 | 7.88 | 0.05 | 2.33 | 6.69 | 774.7 | — |
| 50 | shared12 | 6569 | 9651 | 7.81 | 0.15 | 1.99 | 6.54 | 392.6 | 88.5% |
| 50 | shared2 | 5875 | 7968 | 7.17 | 0.15 | 2.09 | 6.43 | 370.7 | 72.3% |
| 50 | paced2 | 6570 | 10448 | 7.82 | 0.16 | 1.98 | 6.52 | 344.5 | 77.5% |
| 50¹ | direct | 2127 | 4742 | 7.60 | 0.06 | 2.38 | 6.62 | 493.1 | — |
| 50¹ | shared12 | 2563 | 5612 | 7.86 | 0.16 | 1.54 | 6.43 | 382.7 | 94.0% |
| 50¹ | shared2 | 2817 | 5535 | 8.25 | 0.18 | 1.28 | 6.53 | 357.5 | 82.4% |
| 50¹ | paced2 | 2744 | 11739 | 7.27 | 0.18 | 0.77 | 6.35 | 143.0 | 64.2% |

## Paid autonomous Minecraft

Each row pools three worlds with the same layout, work and events. The independent units are three seeds. Characters interact and trials share the same machine. Treat the results as measured limits of these conditions.

| Bots | Mode | Work | Stock | Time (s) | Extra | Food | Loss p95 | Relief p95 | Escape | Clear | Hurt | Stale |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 3 | direct | 9/9 | 9 | 4.62 | 0 | 0 | 288 | 327 | 1/3 | 3 | 0 | 0 |
| 3 | shared12 | 9/9 | 9 | 5.12 | 0 | 0 | 530 | 327 | 3/3 | 3 | 0 | 0 |
| 3 | shared2 | 9/9 | 9 | 4.90 | 0 | 0 | 486 | 412 | 3/3 | 3 | 0 | 0 |
| 3 | paced2 | 9/9 | 9 | 4.37 | 0 | 0 | 528 | 387 | 2/3 | 3 | 0 | 1 |
| 10 | direct | 30/30 | 30 | 5.05 | 0 | 1 | 620 | 386 | 0/3 | 3 | 0 | 1 |
| 10 | shared12 | 30/30 | 30 | 4.93 | 3 | 0 | 479 | 490 | 0/3 | 3 | 0 | 0 |
| 10 | shared2 | 30/30 | 30 | 5.15 | 4 | 0 | 508 | 244 | 0/3 | 3 | 0 | 0 |
| 10 | paced2 | 30/30 | 30 | 5.04 | 1 | 0 | 563 | 276 | 0/3 | 3 | 0 | 0 |
| 25 | direct | 74/75 | 75 | 6.72 | 3 | 1 | 568 | 492 | 1/3 | 3 | 1 | 0 |
| 25 | shared12 | 74/75 | 75 | 6.52 | 16 | 0 | 521 | 644 | 0/3 | 3 | 0 | 0 |
| 25 | shared2 | 75/75 | 75 | 6.69 | 12 | 7 | 672 | 1551 | 3/3 | 3 | 1 | 1 |
| 25 | paced2 | 73/75 | 75 | 6.42 | 9 | 0 | 622 | 595 | 1/3 | 3 | 0 | 0 |

| Bots | Mode | Decisions | Scans | Bot CPU | Launcher CPU | Server CPU | RSS | Fast (ms) | Mixed |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 3 | direct | 890 | 2301 | 0.89 | 0.00 | 0.10 | 0.61 | 97.0 | — |
| 3 | shared12 | 873 | 2331 | 0.85 | 0.02 | 0.12 | 0.59 | 103.3 | 15.6% |
| 3 | shared2 | 871 | 2373 | 0.86 | 0.02 | 0.09 | 0.58 | 94.4 | 4.2% |
| 3 | paced2 | 703 | 2426 | 0.82 | 0.02 | 0.07 | 0.58 | 94.8 | 5.4% |
| 10 | direct | 2835 | 7585 | 2.87 | 0.01 | 0.18 | 2.17 | 98.1 | — |
| 10 | shared12 | 2902 | 7781 | 2.97 | 0.07 | 0.18 | 1.99 | 105.3 | 47.5% |
| 10 | shared2 | 2883 | 7885 | 2.76 | 0.06 | 0.15 | 1.95 | 95.0 | 14.7% |
| 10 | paced2 | 2548 | 8181 | 2.79 | 0.06 | 0.11 | 1.92 | 95.2 | 14.0% |
| 25 | direct | 7442 | 15881 | 7.98 | 0.02 | 0.35 | 4.75 | 133.9 | — |
| 25 | shared12 | 7131 | 14695 | 7.71 | 0.17 | 0.46 | 4.44 | 145.7 | 76.0% |
| 25 | shared2 | 7419 | 16703 | 7.89 | 0.19 | 0.60 | 4.26 | 117.6 | 31.6% |
| 25 | paced2 | 6684 | 19305 | 7.88 | 0.17 | 0.32 | 4.34 | 104.7 | 28.2% |

### Usage and shutdown

The [meter](../apps/run-bot/scripts/scale-meter.mjs) tracks direct HTTP at the client. The shared path counts submissions and responses at the IPC boundary. Jev and OpenAI include retries, startup and shutdown. **Sent** counts direct HTTP attempts or worker dispatches. **Missing** counts submissions without usable token receipts, including cancellations before dispatch. **Errors** counts region errors within the scored history. **Forced** counts clients with nonzero or forced exits after scoring. A stalled process can leave a recent final tick. A forced stop alone does not prove lost work. Reports separate post-window cleanup from failure to survive the scenario.

| Bots | Mode | Jev | OpenAI | Grants | Sent | Worker messages | Queue cancellations | Missing | Errors | Forced | Reported USD |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 3 | direct | 893 | 47 | 940 | 940 | — | 0 | 1 | 0 | 5 | $0.09978 |
| 3 | shared12 | 868 | 44 | 912 | 912 | 840 | 0 | 5 | 0 | 1 | $0.09126 |
| 3 | shared2 | 873 | 47 | 920 | 920 | 900 | 0 | 6 | 0 | 2 | $0.09323 |
| 3 | paced2 | 699 | 43 | 742 | 742 | 721 | 0 | 4 | 0 | 5 | $0.08100 |
| 10 | direct | 2838 | 146 | 2984 | 2984 | — | 0 | 5 | 0 | 13 | $0.30519 |
| 10 | shared12 | 2909 | 140 | 3049 | 3049 | 2265 | 0 | 8 | 0 | 13 | $0.30482 |
| 10 | shared2 | 2850 | 149 | 2999 | 2999 | 2767 | 0 | 14 | 0 | 9 | $0.30096 |
| 10 | paced2 | 2553 | 152 | 2705 | 2705 | 2509 | 0 | 9 | 0 | 14 | $0.29793 |
| 25 | direct | 7699 | 328 | 8027 | 8027 | — | 0 | 24 | 0 | 24 | $0.73991 |
| 25 | shared12 | 7392 | 317 | 7706 | 7706 | 4149 | 3 | 28 | 0 | 17 | $0.71140 |
| 25 | shared2 | 7793 | 316 | 8106 | 8106 | 6739 | 3 | 31 | 0 | 15 | $0.73581 |
| 25 | paced2 | 6949 | 305 | 7253 | 7253 | 6163 | 1 | 28 | 0 | 12 | $0.67364 |

The model snapshot matched Jev 1.14.0 and GPT-4.1 mini 2025-04-14. [Task 24 rates](shared-inference.md#isolated-comparison) are $0.042 per million Jev input tokens and $0.40 regular input, $0.10 cached input and $1.60 output for OpenAI. Missing usage is excluded. Partial receipts and different actions prevent an exact billing comparison.

## Reproduction

From the repository root, use Node 22 and Docker with the staged snapshot. [The server](../apps/run-bot/scripts/scale-world.mjs) mounts it read-only. [The runner](../apps/run-bot/scripts/scale-trials.mjs) writes fresh client directories. [The offline tests](../apps/run-bot/scripts/scale.test.mjs) also reconcile the published character and run tables.

```sh
pnpm lint
node --experimental-strip-types --test apps/run-bot/scripts/scale.test.mjs
node apps/run-bot/scripts/inference-check.mjs
results=$(mktemp -d)
node --experimental-strip-types apps/run-bot/scripts/scale-trials.mjs --local "$results" 3 43001
node --experimental-strip-types apps/run-bot/scripts/scale-audit.mjs "$results/local-3-43001-1"
```

The local example runs all four configurations at size three. Review each size before moving on. Seeds 43001, 43002 and 43003 use rows at three, four and five blocks respectively. The optional last argument is the attempt number, 1 or 2. Use `SCALE_CAMPS=1` for the separated 50-character control. Replacing `--local` with `--paid` incurs charges and requires authorization. Limits are 160 Jev and eight OpenAI requests per character per run, including retries, within 90 seconds of launch. Run the full unit suite separately to avoid competing for CPU.

[The offline scorer](../apps/run-bot/scripts/scale-audit.mjs) accepts multiple run directories. Set `SCALE_OUTPUT` to a new path prefix to write both CSV tables. Raw traces remain in temporary directories. Use the same code as the measured campaign to reproduce the tables from those traces. The retained summaries allow offline arithmetic and coverage checks without sending new observations to a provider.
