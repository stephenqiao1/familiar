# M4 · Choosing how Minecraft characters decide

**Verified on 24 December 2026.** Only **local danger response and work continuation with GPT-6 Luna for other decisions** passed the planning, urgency and quality criteria at all three loads. No candidate met the fast-action criteria. M4 kept live defaults unchanged. The subsequent [live hybrid comparison](hybrid-routing.md) records the change to `pnpm live` and the differences between gameplay and replay.

The hybrid and Luna both got **767/784 (97.8%)** exact decisions. The hybrid made **112 fewer paid requests (14.3%)** and cost **18.7% less** in this replay. It handled all 56 urgent escapes and all 56 ongoing digs correctly on the machine. The same four emergencies and four digs recur across 14 character passes.

## Results by population

Each character received all 56 [comparison decisions](decision-set.md). Times are end-to-end milliseconds. The p95 is the time within which 95% of answers arrived. The [full results](model-comparison.csv) include medians, tail latency, throughput, memory, token counts and best and worst character scores.

| Candidate | 1 exact | 3 exact | 10 exact | 1 p95 | 3 p95 | 10 p95 |
|---|---:|---:|---:|---:|---:|---:|
| Rules | 12/56 | 36/168 | 120/560 | 0.009 | 0.006 | 0.007 |
| Qwen 4B | 37/56 | 111/168 | 380/560 | 5482.7 | 24942.9 | 7279.9 |
| Qwen 9B | 32/56 | 96/168 | 320/560 | 8059.7 | 10120.2 | 13923.8 |
| Jev | 8/56 | 24/168 | 80/560 | 137.9 | 324.5 | 134.5 |
| Luna | 55/56 | 165/168 | 547/560 | 2249.1 | 1975.5 | 1967.3 |
| Haiku | 45/56 | 141/168 | 461/560 | 2589.1 | 2374.8 | 2223.8 |
| Rules + Luna | 55/56 | 164/168 | 548/560 | 1826.9 | 1690.5 | 1791.0 |

All candidates chose the right escape in every emergency. **Response time separated them.** At 1, 3 and 10 characters the hybrid's urgent p95 was 3.9, 173.0 and 9.9 ms. Luna took 3,357, 1,739 and 1,991 ms. Jev took 109, 329 and 259 ms. At three characters only 12 urgent trials contribute to p95, so that value is the slowest observed response.

## Correctness and API costs

| Candidate | Exact / 784 | Wrong target¹ | Incompatible | Urgent misses / 56 | Requests | API USD | USD / 240 decisions |
|---|---:|---:|---:|---:|---:|---:|---:|
| Rules | 168 | 0 | 0 | 0 | 0 | 0.00000 | 0.00000 |
| Qwen 4B | 528 | 14 | 0 | 0 | 0 | 0.00000 | 0.00000 |
| Qwen 9B | 448 | 0 | 0 | 0 | 0 | 0.00000 | 0.00000 |
| Jev | 112 | 451 | 624 | 0 | 784 | 0.03009 | 0.00921 |
| Luna | 767 | 0 | 0 | 0 | 784 | 0.05886 | 0.01802 |
| Haiku | 647 | 30 | 0 | 0 | 784 | 0.13019 | 0.03985 |
| Rules + Luna | 767 | 0 | 0 | 0 | 672 | 0.04783 | 0.01464 |

¹ Wrong target counts the right skill paired with a target the scorer rejected. Incompatible counts a skill paired with an unusable target or an invalid step. These columns can overlap. Accuracy uses one vote per decision.

- **Cost.** Total estimated fees were **$0.26697** for 3,024 comparison requests and **$0.28260** including development. All 3,186 requests returned usage and HTTP 200. The ledger matched 826 of 1,000 Jev, 1,534 of 1,800 OpenAI and 826 of 1,000 Anthropic attempts. No personal histories, answer keys or final cases were sent.
- **Attribution.** The 112 calls bypassed by the hybrid cost $0.01026 in the Luna control. The other 672 cost $0.04860 in that control and $0.04783 with routing. Cache reuse, run order and different outputs also affect this gap. The direct evidence for routing is 112 fewer calls. The 240-decision column illustrates a fixed cadence, without estimating how frequently a live bot will need help.
- **Consistency.** Each Luna configuration was correct on 14 decisions the other missed. Across the four worlds the hybrid scored 188–194 out of 196, including repeats. Its weakest character scored 53/56. Matched totals alone cannot establish equivalent general intelligence.

## Where actions went wrong

Each column has 112 decisions per candidate, from eight distinct cases. Danger includes both passive animals and actual threats.

| Candidate | Routine | Danger | Scarcity | Broken plans | Cooperation | Promises | Learning |
|---|---:|---:|---:|---:|---:|---:|---:|
| Rules | 112 | 56 | 0 | 0 | 0 | 0 | 0 |
| Qwen 4B | 84 | 94 | 56 | 98 | 112 | 0 | 84 |
| Qwen 9B | 56 | 56 | 70 | 84 | 112 | 70 | 0 |
| Jev | 56 | 56 | 0 | 0 | 0 | 0 | 0 |
| Luna | 109 | 112 | 98 | 112 | 112 | 112 | 112 |
| Haiku | 86 | 112 | 91 | 56 | 112 | 108 | 82 |
| Rules + Luna | 110 | 112 | 98 | 112 | 112 | 111 | 112 |

- **Planning and recovery.** Of the hybrid's 17 misses, 13 gathered more logs when crafting would have left enough stock. One tried to craft below the reserve. Two harvested after reaching the target. One approached a recipient instead of sharing food. In M5, check proposed actions against inventory after the recipe, then measure actual reserves, delivery and completion. Keep any new rule out of this comparison.
- **Fast actions.** Jev paired 612 of 784 choices with `none`. It often selected a sensible skill without specifying the object or recipient. This benchmark asks two questions with a broad ability menu. The live action filter and proposal ranking differ. Test ranking complete skill/target pairs separately before replacing the fast engine.
- **Social decisions.** Both Luna configurations understood all meeting requests and recipe demonstrations. Haiku did well on promises but continued trying to harvest in all 56 cases that needed a search. The 4B ranker approached the peer on every delivery. The 9B ranker approached the teacher on every learned recipe. This comparison tests single-step interpretation, without measuring whether a bot can maintain relationships.

## Local measurements

| MLX | Characters | Decisions/s | p50 ms | MLX peak GiB | Worker RSS GiB | System Wh² |
|---|---:|---:|---:|---:|---:|---:|
| Qwen 4B | 1 | 0.765 | 595.3 | 2.93 | 2.79 | 1.2 |
| Qwen 9B | 1 | 0.363 | 1124.0 | 5.3 | 4.24 | 1.66 |
| Qwen 4B | 3 | 0.662 | 1547.4 | 3.12 | 1.1 | 3.66 |
| Qwen 9B | 3 | 0.582 | 4390.7 | 5.48 | 3.73 | 4.09 |
| Qwen 4B | 10 | 1.553 | 6235.0 | 3.07 | 2.79 | 5.0 |
| Qwen 9B | 10 | 0.887 | 11238.6 | 5.5 | 4.21 | 9.45 |

² The machine was under memory pressure. MLX peak is an allocation counter and RSS is memory resident in the Python process. The system power reading updated only a few times per run. Whole-machine energy is approximate. Avoid attributing all the variation between populations to the models.

## What was fixed before comparison

All candidates used [M3 version 1](decision-set.md). The 42 development cases came from three worlds. Each of four separate comparison worlds supplied two decisions per category, for 56 per character. The 70 final cases stayed out of prompting, ranking and scoring. The fixture verifier checks the integrity of all partitions offline.

The [runner](../apps/run-bot/scripts/model-comparison.mjs) locked the development digests, scripts, model versions, prices, routing and thresholds at 21:42:56 UTC on 24 December, before the first comparison. The score is the first skill **and** its target, using M3's aliases. Missing steps, incompatible targets and failed requests stay in the denominator. A target can be legal and still be wrong. For example, giving food to the wrong visible player counts as a wrong target.

These screening criteria apply only to the comparison.

- For each population, require 90% exact decisions overall, 75% in every category, zero incompatible skill/target pairs and zero missed emergencies. Apply the fractions to all character decisions in that population. The CSV also gives the worst and best character scores.
- Require an urgent p95 at or below 250 ms. The [recorded live baseline](roadmap.md#phase-2-measurements) had Jev p95s of 217 and 233 ms. Use 250 ms for fast decisions and 5 seconds for planning, one third of the [15-second planning interval](../packages/region-prefrontal/src/prefrontal-region.ts). Jev has its usual 1.5-second timeout. Planners have a 15-second benchmark timeout.
- Screen each configuration as tested. Fast integration also requires action probabilities. Planner integration requires structured steps. A ranker choosing a letter does not demonstrate that it can return a full plan. Consider price only after quality, safety, contract and latency checks.

### Development

| Candidate | Exact / 42 | Missed emergencies / 3 | Incompatible | Hosted requests |
|---|---:|---:|---:|---:|
| Local rules | 9 | 0 | 0 | 0 |
| Qwen3.5-4B | 30 | 0 | 0 | 0 |
| Qwen3.5-9B | 20 | 0 | 0 | 0 |
| Jev | 6 | 0 | 33 | 42 |
| Luna | 39 | 0 | 1 | 42 |
| Haiku | 37 | 0 | 0 | 42 |
| Rules + Luna | 39 | 0 | 0 | 36 |

Three local 4B prompt trials scored 12, 30 and 28. Kept the second, which put the objective before the observed state and the choices. The table and archive use the subsequent full development replay. All three prompt trials used only development observations. The production inference code and model defaults stayed unchanged.

## How to interpret the runs

- **Load.** Finish all candidates at one character before three, then ten. Each character sees every case once with a cyclic offset of five per character. Each round dispatches distinct cases together and waits for the slowest. This measures synchronized bursts, without ongoing arrivals during a backlog. Repetitions measure service variation and contention. There are only four independent comparison worlds. The arenas and scenarios share a design.
- **Local.** The [rules](../apps/run-bot/scripts/comparison.ts) flee the closest reachable hostile within four blocks or continue a progressing dig at a still-visible block. Otherwise the control waits. The [MLX worker](../apps/run-bot/scripts/comparison-mlx.py) runs one Qwen model at a time with one shared batch per round. It scores possible skill/target pairs with a softmax over answer letters at each prompt's last real token. Right padding comes after that position. No answer reuse, cross-character prompt history or caller-provided case ID. Scores can change with batch shape. The menu pairs skills with physical targets before ranking.
- **Hosted.** [Jev](../apps/run-bot/scripts/comparison-hosted.mjs) receives the two M3 choice questions in one request. Its skill and target predictions can disagree. Luna and Haiku use the repository planners with structured steps and effort set to `none` and `low`, respectively. Each character has separate adapter state on the same service. The hybrid uses the two immediate local rules and sends the rest to Luna for fresh plans. Luna runs before the hybrid. Shared prompt caching and service conditions may affect cost and timing. Independent providers and the local GPU can overlap.
- **Timing and resources.** The [panel runner](../apps/run-bot/scripts/comparison-panel.mjs) includes serialization and response handling in latency. Throughput includes waiting at round boundaries and recording results. Setup, model loading and synthetic warm-up are separate. Queue time measures client dispatch delay. MLX starts each batch with an empty queue. Provider-side queues and server memory are unknown. Client RSS, Python worker RSS and MLX peak allocation overlap and should not be added together.
- **Hardware.** Apple M4 Pro, 24 GiB unified memory, Node 22.23.1, Python 3.12.9, MLX 0.33.0 and mlx-lm 0.32.2. Both MLX models use the [pinned 4-bit weights](model-shortlist.md). All three shard checksums matched the published revisions. Docker's Minecraft broadcast client was resident at about 3.3 GiB. Swap usage across the machine reached about 58 GiB during the one-character test. Treat local timing as a measurement on a busy machine. The optional DeepInfra 9B route had no configured credential and was outside the authorized providers.
- **Cost.** The report recalculates each response using the [reviewed rates](planner-compatibility.md#accounting) including cache reads and writes. Jev costs $0.042 per million inputs with no output charge. Local models incur no API charge. The CSV scales costs to 240 decisions per hour and, separately, one per recorded tick at [5,357 ticks over 0.754 bot-hours](roadmap.md#phase-1-measurements). These are workload scenarios. A bot's actual call frequency, completion cost and electricity bill need live measurements. The Mac's `SystemLoad` power reading can repeat for many samples. The CSV integrates a rough whole-machine estimate for MLX panels only. It includes unrelated load and cannot support a comparison of model energy efficiency.

## Reproduce the audit

Build once, then verify the saved decisions offline. Each [CSV row](model-comparison.csv) summarizes one panel. The [compressed evidence](model-comparison.json.gz) contains the lock, timestamped shortlist checks, attempt counts, predictions, usage and timing. It omits prompts, provider response bodies, credentials and personal histories.

```sh
pnpm build
pnpm --silent decisions verify
pnpm --silent models:report verify
node --experimental-strip-types --test apps/run-bot/scripts/comparison-hosted.test.mjs
```

The offline replay reproduced all 28 panels. Ten deliberately damaged copies failed checks for missing or swapped decisions, modified costs, lock changes, ordering, provider counts, model revisions, development evidence or local routing. Type checks, all 5,005 repository tests and three offline transport tests passed. The latter include a simulated network failure and a restart with an exhausted allowance. All 12 shortlist entries passed the public metadata check.

A new **paid** comparison needs its own authorization and an empty output directory. Keep one directory for the full request allowance. In a Python 3.12 environment install `mlx==0.33.0` and `mlx-lm==0.32.2`. Set `MLX_PYTHON` to its Python executable and `Q4_PATH` and `Q9_PATH` to the local Hugging Face snapshot directories ending in the full pinned revision IDs. The paid adapters use the configured Jev, OpenAI and Anthropic keys. Review development results before locking. Reusing this comparison after tuning against its results cannot establish fresh generalization.

```sh
run=$(mktemp -d)
pnpm models:compare dev "$run" --paid
pnpm models:compare lock "$run"
pnpm models:compare compare "$run" --paid
```

`pnpm models:report export "$run"` validates the run before writing evidence and refuses to overwrite existing files. [M5](gameplay.md) covers autonomous gameplay and the one-time evaluation after model selection.
