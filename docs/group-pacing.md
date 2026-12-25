# Task 25 · Group update rates

**Verified for two bots per world on 2026-12-24.** The [final comparison](#delivery-comparison) reduced full decisions 13.4% with scripted Echo and 12.2% with autonomous Jev and OpenAI. All three pairs in each stage passed. Keep the [launcher](../scripts/live.mjs) option off by default. [Task 30](population.md) measures the CPU and observation costs in larger groups.

```sh
pnpm live -- --group-pacing --bots Alpha,Beta,Gamma
```

The [group clock](../apps/run-bot/src/group-clock.ts) links bots from the same launch within 24 blocks. If A can reach B's group through C, they share the fastest requested interval. A separate camp can stay quiet. Each client reports its requested multiplier and nearby roster names on change and roughly once a second. No outside player names, positions, prompts or memories are needed for grouping. A player outside the roster counts as an observer. Unregistered or stale neighbours, loss of the launcher and missing rate updates default to normal speed.

| Situation | Regular interval at zero alarm |
|---|---:|
| Observer nearby, urgent event or promise due within 1.5 seconds | 500 ms |
| Distant group with movement, work or a pending promise | 1,000 ms |
| Entire group idle with no observer or pending promise | 1,500 ms |

The existing alarm can shorten these times down to 150 ms. The [brain loop](../packages/core/src/brain-loop.ts) retains its 100 ms monitor, 150 ms minimum gap, arbitration deadlines and rule against overlapping decisions. The [client](../apps/run-bot/src/loop-mode.ts) still reads the world between decisions. Skill execution, server physics and promise timestamps continue in real time. A faster group recommendation, food or inventory change, new visitor, skill completion, hazard or other significant change can end a slow interval early. An event arriving during a running decision can still wait for that decision to finish.

The `groupRate` trace is the current multiplier recommendation. It can change while the bot is working. Actual tick timestamps measure the achieved rate. `brokenPromises` counts newly expired commitments, including promises another character made. No simulation time is inferred from the number of decisions.

## Protocol

Run from the repository root with the staged Minecraft snapshot available.

```sh
pnpm lint
pnpm test --maxWorkers=3
node --experimental-strip-types apps/run-bot/scripts/group-trials.mjs
node --experimental-strip-types apps/run-bot/scripts/group-audit.mjs TRIAL_DIRECTORY
```

The [runner](../apps/run-bot/scripts/group-trials.mjs) prints a fresh directory for each comparison. It uses scripted Echo by default. With authorization, adding `--paid` runs autonomous Jev and OpenAI decisions with fresh trial-only histories, up to 90 seconds, 240 Jev and eight OpenAI requests per bot. The [audit](../apps/run-bot/scripts/group-audit.mjs) reads completed trials offline. It emits every row before applying outcome checks.

Three disposable worlds use seeds 42501–42503, two characters 16 blocks apart and one scripted visitor. The visitor makes no model calls. Each pair reuses its arena after resetting positions, inventory, health, time and blocks. Sources are three to five blocks away. The paced arm runs first on 42502. Each world has its own launcher process. Both arms use the same build and direct inference. Both disable commitment skipping.

- Each character starts with seven spruce logs. At 13 seconds the server checks for eight or more. The audit separately requires a completed harvest and a logged inventory increase before the visitor arrives.
- A promise from an absent third party expires at nine seconds. The saved bond must show it broken and the bot must register the transition exactly once within one second. The other bot owes bread to the visitor. The audit checks a successful handoff, the recipient's actual inventory and a kept commitment.
- The server removes and restores bread. The food stock need must rise from zero to one and return to zero within 1.5 seconds of each change.
- The server places fire at the second bot's feet at 31 seconds. Both paced bots must reach normal speed within 1.5 seconds. The exposed bot must start escaping within that time and be clear of the ignition point before fire removal. Scoring ends at 37 seconds.
- Each seed must record fewer paced decisions. The audit rejects deaths, region errors, missing records and a final observation more than two seconds before scoring ends.

## Delivery comparison

### Local stage

Type checking and 4,867 Vitest checks passed. With scripted Echo, both modes completed six harvests, met six reserves, detected six shortages and recoveries, confirmed three deliveries, registered three expirations exactly once and escaped three fires. Minimum health was 19. No deaths or region errors occurred. There were no paid calls ($0).

| Metric | Normal | Paced |
|---|---:|---:|
| Decisions on 42501 | 157 | 139 |
| Decisions on 42502 | 165 | 140 |
| Decisions on 42503 | 162 | 140 |
| Total decisions | 484 | 419 |
| Decisions before visit | 158 | 113 |
| Median time to reserve | 3.92 s | 3.82 s |
| Slowest shortage / recovery | 507 / 336 ms | 328 / 364 ms |
| Slowest expiry | 451 ms | 482 ms |
| Slowest escape start / clear | 426 / 603 ms | 317 / 422 ms |
| Observations | 1,813 | 1,845 |
| Sampled bot CPU | 21.83 s | 21.20 s |

Pacing reduced full decisions 13.4%. The median interval after normal, distant and idle recommendations was 460, 963 and 1,346 ms respectively. Of 80 distant recommendations, 21 occurred during harvesting. All six paced bots were distant before the visit and idle before ignition. All returned to normal within 216 ms of the visit and 228 ms of ignition. Food stock changed when already at normal speed. The [clock tests](../apps/run-bot/src/group-clock.test.ts) separately exercise inventory loss and recovery during an idle interval, disconnection, deadlines and propagation through a chain of neighbours.

### Paid stage

Autonomous Jev and OpenAI bots met every outcome check on all three seeds. Each mode completed six harvests, met six reserves, registered six stock losses and recoveries, confirmed three deliveries, recorded three expirations once each and escaped all three fires. Neither mode recorded deaths or region errors. Minimum health was 19 in both.

| Metric | Normal | Paced |
|---|---:|---:|
| Decisions on 42501 | 186 | 185 |
| Decisions on 42502 | 194 | 148 |
| Decisions on 42503 | 194 | 171 |
| Total decisions | 574 | 504 |
| Decisions before visit | 187 | 143 |
| Median time to reserve | 4.70 s | 4.75 s |
| Slowest shortage / recovery | 418 / 466 ms | 471 / 279 ms |
| Slowest expiry | 392 ms | 428 ms |
| Slowest escape start / clear | 341 / 517 ms | 207 / 662 ms |
| Observations | 1,616 | 1,659 |
| Sampled bot CPU | 45.72 s | 37.66 s |
| Jev requests | 566 | 504 |
| OpenAI requests | 27 | 28 |
| Unreported planner attempts | 1 | 2 |
| Estimated reported cost | $0.05392 | $0.05226 |

The paced arm recorded 81 distant recommendations, including 21 during harvesting. All six paced bots were already at normal speed before ignition. No idle intervals were observed in this paid round. The scripted stage demonstrates waking from idle. The paid stage demonstrates reduced decision frequency during autonomous work and timely responses to danger. The results cover the combined scheduling and noise changes.

Jev requests fell 11.0%. Estimated cost fell 3.1% on reported usage, with just one decision saved on 42501. Across all 36 paid two-bot runs including failed rounds, the meter recorded 6,004 Jev and 320 OpenAI requests. Estimated cost was $0.61570 excluding 24 planner attempts without usage. All dispatches were within per-bot caps.

The visitor received 11 bread across normal trials and 13 across paced trials. Only three promises per arm were due for delivery. Extra gifts earned no credit. Reserve checks also allowed surplus logs. The trials establish timely outcomes under this schedule. They do not establish optimal resource use, reliable cost savings or safe operation under saturation. Task 30 should measure longer idle periods, excess gifts and harvesting, CPU, observation volume and response latency as populations grow.

## Earlier rounds

[Per-bot results](group-pacing.csv) retain the failures. Each figure covers all three seeds in the order normal → paced. The first three paid rounds ran three servers concurrently. From the serial round onward the runner used one world at a time. All Echo trials were scripted and cost $0.

| Round | Echo decisions | Paid decisions | Paid estimates | Findings |
|---|---:|---:|---:|---|
| Initial | 477 → 419 | 548 → 522 | $0.05422 → $0.05219 | All reserves met but just 1/6 completed harvests per paid arm. Paced missed a delivery and increased decisions on two seeds. |
| Cleanup | 471 → 418 | — | — | Outcomes passed. One launcher remained open after the bots exited. The launcher now waits for process exit. |
| Concurrent load | 442 → 394 | — | — | Full test suite running alongside three servers. Only 2/6 normal and 4/6 paced bots met both stock deadlines. Two normal escapes started late, one without confirmed safety. Seed 42501 tied. One Vitest timing assertion also failed. |
| Isolated from suite | 462 → 401 | 532 → 522 | $0.05440 → $0.05451 | Each paid arm completed 5/6 harvests. Decisions rose on 42503. |
| Pickup handoff | 472 → 401 | 491 → 463 | $0.04816 → $0.04782 | Each paid arm completed 5/6 harvests. Paced failed the fire and stock timing checks. |
| Serial | 484 → 416 | 535 → 541 | $0.04948 → $0.05023 | Paid normal missed a harvest and a delivery on 42503. Paced met the behavioural checks but increased decisions on two seeds. |
| Sound | 482 → 420 | 534 → 473 | $0.05280 → $0.04570 | All paid pairs used fewer decisions and met all work, needs, expiry and fire checks. Both arms missed a confirmed delivery on 42502. |

In the pickup handoff round, fire on 42501 and food removal on 42503 started 90 ms apart on the same host. All affected bots had normal recommendations. The exposed bot started escaping after 2,232 ms and never confirmed safety before fire removal. Health fell to 13. The other world still showed bread after a second and registered the shortage after 1,796 and 1,830 ms. Host delays are plausible. The cause remains uncertain.

## What changed during validation

- The [work controller](../apps/run-bot/src/ongoing-work.ts) rechecks the item, target, live operation and outstanding need before restarting the same action under another name. A live dig or a brief transition from confirmed break to pickup can survive redundant rest and replacement votes. A distant player moving across the scene need not cancel pickup. Arrivals, imminent approaches, warnings, danger and genuine competing work still matter.
- The [harvest skill](../packages/minecraft/src/skills/harvest.ts) checks confirmed inventory gain when pickup is cancelled. [Tests](../packages/minecraft/src/skills/survival-skills.test.ts) start with six logs and break two. Only a gain of two earns completion.
- The [delivery proposal](../packages/minecraft-brain/src/work.ts) values a nearby recipient when supply needs are met. A regression test caught excessive priority when stock was empty. A valid delivery gets time to start before a discretionary search can replace it. Further protection requires progress. The scripted visitor continues collecting through the pickup window since a voluntary gift can arrive first. A voluntary gift alone cannot retire the debt.
- Those work changes apply to both modes. Only pacing mode groups repeated ordinary distant [sounds](../packages/minecraft/src/encode/is-significant-change.ts), including during normal intervals. The first sound, fresh nearby sounds, loud events and identified threats stay actionable. Walking past the source of an old ordinary sound cannot by itself hold the group at normal speed. Starting a skill no longer requests an immediate extra decision. Intermediate inventory changes can wait up to the normal interval. Food stock changes and skill completion can interrupt earlier.
- The audit uses the timestamp passed to `expirePromises` for `overdueMs`. One observation began 1 ms before expiry and the decision checked it 2 ms after. The original observation offset is retained as `observedDueMs`. Rechecking earlier rounds preserved their outcomes.

## Reading the evidence

The CSV has one row per bot, seed, round and arm. The latest results use the delivery round. `visitorBread` records the server count once per pair of bots. Blank fields indicate an inapplicable or unobserved event. Times are milliseconds from the relevant trial event. `firstMs` includes startup. `scans` includes decisions and intervening observations through the last scored tick. `cpuMs` samples bot process time between resource reports and excludes server and launcher. `far`, `idle` and `activeSlow` count distant recommendations, idle recommendations and distant recommendations during harvesting. The four `before` fields record the last recommendation before each event. `groupWakeMs` measures the first normal recommendation after ignition. A bot already at normal speed or outside the group cannot demonstrate a propagated wake.

Provider counts include retries and shutdown requests. Dollar estimates use the project's [comparison rates](work-trials.md) per million tokens. Jev uses $0.042 per million input tokens. OpenAI uses $0.40 uncached input, $0.10 cached input and $1.60 output. Missing usage is excluded. These estimates are separate from provider invoices.
