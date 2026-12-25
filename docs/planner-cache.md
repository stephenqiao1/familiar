# Controlled planner comparison · 21 December 2026

**Phase 2 cost 15.4% more and had 29.0% higher median latency in this run.** Both layouts had cache reads on 18 of 24 requests. The important difference was how much of each request was cached. Earlier hits covered 2,944 or 3,072 tokens. Every Phase 2 hit covered 1,920.

All 48 requests completed on `gpt-4.1-mini-2025-04-14`. Combined estimated cost was **$0.0478400**. Phase 2 was cheaper in 5 of 24 pairs and faster in 5 of 24. This experiment changed no production settings.

| Measure | Earlier prompts | Phase 2 |
|---|---:|---:|
| Requests | 24 | 24 |
| Input tokens, including cached | 78,036 | 71,300 |
| Cached input tokens | 53,248 | 34,560 |
| Share of input cached | 68.2% | 48.5% |
| Uncached input tokens | 24,788 | 36,740 |
| Output tokens | 4,354 | 4,676 |
| Median latency | 2.962 s | 3.822 s |
| Mean latency | 3.172 s | 4.023 s |
| P95 latency | 4.389 s | 5.528 s |
| Estimated input cost | $0.0152400 | $0.0181520 |
| Estimated output cost | $0.0069664 | $0.0074816 |
| **Estimated total** | **$0.0222064** | **$0.0256336** |

## Why shorter requests cost more

With all input priced at the uncached rate, Phase 2's 6,736 fewer input tokens would save $0.0026944. The earlier cache discount was $0.0159744, compared with $0.0103680 for Phase 2. That $0.0056064 loss of discount outweighed the shorter input. The additional 322 output tokens cost $0.0005152. Together these changes added **$0.0034272**. Even with identical output lengths, the measured Phase 2 input cost was 19.1% higher.

## Menu changes and order

| Menu state | Layout | Reads / calls | Cached tokens | Median latency | Estimated total |
|---|---|---:|---:|---:|---:|
| First | Earlier | 0/1 | 0 | 3.750 s | $0.0015228 |
| First | Phase 2 | 0/1 | 0 | 4.315 s | $0.0014800 |
| Stable | Earlier | 12/14 | 35,456 | 2.789 s | $0.0115216 |
| Stable | Phase 2 | 11/14 | 21,120 | 3.871 s | $0.0146232 |
| Changed | Earlier | 6/9 | 17,792 | 3.271 s | $0.0091620 |
| Changed | Phase 2 | 7/9 | 13,440 | 3.556 s | $0.0095304 |

Stable menus accounted for $0.0031016 of the $0.0034272 gap. When the earlier planner went first, its 12 calls cost $0.0109960 versus $0.0128344 for Phase 2. When Phase 2 went first, the earlier planner cost $0.0112104 versus $0.0127992 for Phase 2. The earlier median latency was also lower in both order groups.

Keep the separation between agent observations and shared instructions. The next experiment should hold the role text and instruction length constant while changing only where the menu and needs appear. Start with stable menus. This run cannot identify why the provider reused exactly 1,920 tokens.

## How the pairs were matched

The [runner](../apps/run-bot/scripts/planner-cache.ts) gave each planner the same ordered set of 24 synthetic Minecraft observations. A bot with bread and varying log inventory was asked for one useful step toward four project logs. Position, hunger, time, light and visible blocks varied. Responses never fed into later requests. Both planners used the same 22 built-in skills, ordered list of learned routines, output schema, temperature zero, 2,500-token output limit and no retries. No history or messages from real bots were used.

The earlier version used [instructions from b4d82c5](../apps/run-bot/scripts/planner-cache-b4d82c5.json) and the legacy parser, which puts ability descriptions, including learned routines, into the system message. I checked all 24 serialized requests against the saved earlier OpenAI adapter offline. The current version separates the built-in reference from changing needs and learned routines. Both versions use the same description of the scene. This isolates the two planner prompt designs from changes in perception, menu selection and plan execution.

Each planner saw the following routine counts twice, first with oak logs and then with birch logs. Zero means no learned routines, one adds timber gathering, and two adds a meal routine.

`0 0 0 1 1 1 0 0 2 2 1 1`

Requests ran sequentially, one pair at a time. The planner going first alternated within each pass and reversed at matching positions in the second pass. Each went first 12 times. The first request per planner is separate. A changed menu can return to a previously seen schema. The provider cache was neither cleared nor manually primed. A hit means the API actually reported cached tokens. [Prompt caching depends on prefix reuse](https://developers.openai.com/api/docs/guides/prompt-caching), so the local eight-entry schema cache and provider cache measure different things.

## Reading the data

In the [CSV](planner-cache.csv), `input` includes `cached`. Latency runs from calling the planner to receiving and parsing the full answer, including network time. P95 uses the nearest rank. Estimated USD per request uses the [GPT-4.1 mini rates](https://developers.openai.com/api/docs/models/gpt-4.1-mini) of $0.40 per million uncached input tokens, $0.10 cached and $1.60 output. These estimates exclude unrelated services and account-specific billing adjustments.

`USD = (0.40 × (input − cached) + 0.10 × cached + 1.60 × output) / 1,000,000`

The run measures a short sequence on one model. Network variation, shared routing and generated answer length can affect latency. It does not measure plan quality, Minecraft outcomes or the isolated effect of moving any one instruction.

Run `pnpm lint` and `node apps/run-bot/scripts/planner-cache.ts` for offline validation. With an OpenAI key, adding `--live` sends up to 48 billable requests and prints CSV. Save new results separately.
