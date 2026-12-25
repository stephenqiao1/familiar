# M2 · Planner compatibility on 24 December 2026

M2 checks whether the replacement works through Familiar's existing planner interface. Model selection, long-term behaviour and multi-bot throughput belong to M3–M5.

## Configuration and failure handling

- The [live hybrid](hybrid-routing.md) defaults to GPT-6 Luna. An explicit client model wins, followed by `FAMILIAR_OPENAI_MODEL`, a non-Claude `FAMILIAR_PLANNER_MODEL`, then Luna. Historical comparisons explicitly pin GPT-4.1 mini until its [14 January 2027 shutdown](https://developers.openai.com/api/docs/deprecations).
- [OpenAIPlanner](../packages/engine-openai/src/openai-planner.ts) defaults Luna to `none` for the short planning budget. `FAMILIAR_OPENAI_EFFORT` also accepts `low`, `medium`, `high` and `xhigh`. A request for `max` sends `xhigh` directly. GPT-4.1 mini omits the field. The [Chat Completions reference](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) distinguishes the endpoint's supported settings from those of Responses.
- The application validates each OpenAI result against the exact strict schema it sent, including the current ability list. The [planning region](../packages/region-prefrontal/src/prefrontal-region.ts) may send a poor plan back once with feedback. If the correction fails, the first valid plan survives. A failed first call leaves the current goal intact. [Provider backoff](../apps/run-bot/src/provider-backoff.ts) pauses requests after outages and admits one recovery probe. No new transport retries or automatic provider switches were added.
- [ClaudePlanner](../packages/engine-claude/src/claude-planner.ts) uses low effort by default, accepts [model-supported effort levels](https://platform.claude.com/docs/en/build-with-claude/effort) for planning and keeps short reviews and naming at low effort. Both tested Sonnet versions request [server fallback](https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback/server-side-fallback). Haiku omits it. When fallback occurs, the adapter uses the [per-attempt usage](https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback/server-side-fallback/pricing), applies [refusal billing](https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback/pricing) and labels mixed-model batches `mixed`.

## Accounting

Standard USD per million text tokens. Each request is priced separately, including cache traffic in the length threshold. [Luna rates](https://developers.openai.com/api/docs/models/gpt-6-luna), [GPT-4.1 mini rates](https://developers.openai.com/api/docs/models/gpt-4.1-mini) and [Claude rates](https://platform.claude.com/docs/en/about-claude/pricing) were checked on the test date.

| Model and total prompt size | Ordinary input | Cache read | Default cache write | Output |
|---|---:|---:|---:|---:|
| GPT-4.1 mini | 0.40 | 0.10 | Included in ordinary input | 1.60 |
| Luna through 272,000 | 0.10 | 0.01 | 0.125 | 0.50 |
| Luna above 272,000 | 0.20 | 0.02 | 0.25 | 0.75 |
| Haiku 5.5 through 100,000 | 0.10 | 0.01 | 0.125 | 0.50 |
| Haiku 5.5 above 100,000 | 0.50 | 0.05 | 0.625 | 2.50 |
| Sonnet 5.5 and 5.6 | 2.00 | 0.10 | 2.50 | 10.00 |

OpenAI prompt totals include reads and writes. Subtract both to find ordinary input. Completion totals already include reasoning. Claude reports ordinary input separately and specifies any one-hour writes, priced at twice the input rate. Costs are estimates from reported usage. A request without a receipt remains visible in the trial ledger. The checks do not reconcile provider invoices or enterprise discounts.

## Controlled local checks

- Type checks and 4,973 tests passed. [OpenAI cases](../packages/engine-openai/src/openai-planner.test.ts) cover schema structure, invalid output, truncation, refusals, selection precedence and price boundaries. [Claude cases](../packages/engine-claude/src/claude-planner.test.ts) include fallback iterations, refusal categories and write lifetimes. Long requests and Claude fallback were simulated.
- [Integration tests](../apps/run-bot/src/planner-compatibility.test.ts) exercise the real Luna client with scripted transport and the planning region. They cover a corrected answer, an invented skill on retry, single-drain accounting, HTTP 429 then 503, recovery, missing credentials and cancellation. All 24 [prompt pairs](../apps/run-bot/scripts/planner-cache.ts) retained matching schemas.
- [Scripted Echo](planner-local.csv) reached eight spruce logs from seven in all three disposable Minecraft worlds. Minimum health was 20 with no deaths or region errors. This stage checks the world setup and success measurement. A separate [scripted two-bot server](../apps/run-bot/scripts/inference-trials.mjs) also passed. Both bots held eight logs at full health with zero region errors or cross-bot privacy markers.

## Synthetic paid checks

[Probe ledger](planner-probes.csv) includes every attempt. Both OpenAI models passed a full plan with all extensions, a feedback prompt, review, routine naming and explanation. The test required a collection step from a fixed set of abilities. Haiku 5.5 and Sonnet 5.5 and 5.6 passed the same plan case at low effort. All 18 successful responses matched independently calculated token buckets and cost, and each drained once.

One of 16 OpenAI attempts returned HTTP 400 for raw `max`. After the fix, all five supported Luna effort levels had live successes and the `max` request sent as `xhigh` passed. Three Anthropic requests were made. Reported synthetic spend was $0.004313860 for OpenAI and $0.027783300 for Anthropic. No trial memories or player histories were used in these probes.

## Paid autonomous comparison

The [runner](../apps/run-bot/scripts/planner-trials.mjs) pairs Jev with each planner on seeds 43201–43203. Each session uses a fresh bot directory, daylight, full health, an iron axe, seven spruce logs and an eight-log reserve. Visible logs are two, three or four blocks ahead. Reset the arena and inventory between arms and reverse the order on the middle seed. Each session has a 90-second hard limit, 240 Jev attempts and eight OpenAI attempts. The outcome is measured 24 seconds after startup. The task is deliberately small and the reserve controller can succeed before a plan lands.

The [first panel](planner-first.csv) failed its accounting check. On seed 43202 the baseline stopped during its sixth request. Five provider responses arrived, four reached the completed plan traces and one attempt had no receipt. The rerun keeps the same inventory deadline and allows up to 15 seconds for pending calls and their traces to settle within the original limits. All charges with receipts are included. The `extra` column counts attempts started after the outcome measurement.

The [retest](planner-retest.csv) reconciled all receipts and traces. Every bot reached at least eight logs and kept full health. There were no deaths, region errors or failed retries. Both arms used Jev 1.14.0.

| Planner | Goals | Median time to eight | Plans | Retries | Planner calls | Jev calls | Planner USD | Combined USD |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `gpt-4.1-mini` | 3/3 | 3.559 s | 5 | 5 | 10 | 128 | 0.008712000 | 0.015711216 |
| `gpt-6-luna` | 3/3 | 3.466 s | 6 | 5 | 11 | 122 | 0.002244665 | 0.009168365 |

Luna's estimated planner spend was 74.2% lower and combined spend was 41.6% lower across these three pairs. The total includes two Jev attempts that started after the inventory check on the baseline run of seed 43203. Excluding their $0.000095886 reduces the combined difference to 41.3%. Cache reuse and the number of plans vary between sessions. All six bots reached the target before the first plan appeared in the trace. Luna ended with ten logs on seed 43201. Each of the other five sessions ended with eight. The task cannot establish better planning or sustained savings. Use held-out cases that depend on planner decisions in M3.

The retest includes 11 completed planning batches and 10 corrective requests. Every skill named in the accepted steps and conditional actions was available. The local quality check still flagged three revised baseline plans and one revised Luna plan. A valid response can still propose an unhelpful action.

The two paid panels used 12 single-bot sessions. Across both panels and all synthetic probes the receipts imply **$0.085424** in total, excluding the interrupted request with no receipt. The failed panel is excluded from the percentage comparison. The tables contain only aggregate trial results and probe metadata.

## Reproduction

The [probe runner](../apps/run-bot/scripts/planner-probes.mjs) and Minecraft runner refresh the selected [model metadata](model-shortlist.md) before paid comparisons. Run from the repository root with the disposable world setup available. The two commands with `--paid` consume provider credits. The fixed probe panel now uses 15 OpenAI and three Anthropic requests. One Minecraft panel runs six single-bot sessions. The last command rechecks the saved session directory offline.

```sh
pnpm lint
pnpm test --maxWorkers=2
pnpm models:check
node --experimental-strip-types apps/run-bot/scripts/planner-cache.ts
node --experimental-strip-types apps/run-bot/scripts/planner-trials.mjs
node --experimental-strip-types apps/run-bot/scripts/planner-probes.mjs --paid
node --experimental-strip-types apps/run-bot/scripts/planner-trials.mjs --paid
node --experimental-strip-types apps/run-bot/scripts/planner-trials.mjs --audit "$TRIAL_DIRECTORY"
```
