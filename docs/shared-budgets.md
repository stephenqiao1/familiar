# Shared model request budgets

Task 18 was verified locally on 2026-12-23. The [live launcher](../scripts/live.mjs) can limit the number of requests across its bots, with separate pools for Jev and the planner. Leaving a flag out keeps that pool unlimited. Echo uses neither pool.

```sh
pnpm live -- --engine jev --bots Alpha,Beta,Gamma,Delta --fast-budget 400:100:2 --planner-budget 20:5:1
```

This example allows up to 400 fast requests, 100 per bot and two in flight. The OpenAI or Claude planner has 20 requests, five per bot and one in flight. Each flag takes `TOTAL[:PER_BOT[:PARALLEL]]`. The per-bot ceiling defaults to the total and parallelism defaults to one. A total of zero blocks every request in that pool.

- The [scheduler](../apps/run-bot/src/request-budget.ts) rotates among bots with queued requests and serves each bot's oldest request first. Idle bots do not reserve capacity. A bot can use free slots before others join. For equal shares despite staggered startup, set the per-bot limit to the total divided by the number of bots.
- The launcher's counter advances when it grants permission. Cancellation while queued costs nothing. A granted request stays counted on error, timeout or disconnect, even if it failed before reaching the provider. The provider deadline continues while queued. The slot stays occupied until the response body arrives or the request ends.
- Requests for permission contain only the pool, operation and request ID. By default each bot keeps its own model client and prompts. With [shared inference](shared-inference.md), the launcher routes private payloads separately from scheduler messages. On loss of the launcher further budgeted requests fail closed. Local actions can continue when a pool runs out.
- On shutdown the launcher prints one `[budget]` report per configured pool. Denials count requests refused by the launcher. Further decisions suppressed by the bot's local cooldown never enter the queue. Compact logs carry the returned Jev model and token counts in `instinct.trace.engineUsage`, separate from planner usage.
- Limits reset with each launch. They do not cover separate launchers, standalone bots or other programs using the same API keys. Token counts, prices, provider rate limits and response times can vary even at a fixed number of requests.

## Reproduce the burst check

```sh
pnpm build
node apps/run-bot/scripts/budget-burst.mjs
pnpm test apps/run-bot/src/request-budget.test.ts apps/run-bot/src/provider-backoff.test.ts
```

The [burst check](../apps/run-bot/scripts/budget-burst.mjs) starts four Node processes and a loopback HTTP server. In each pool one process submits 100 requests and three submit ten each. Each cancels its second request. The server holds the first response until all queues are loaded, returns one HTTP 503 per pool and delays the final bytes of each response. Each bot's ceiling equals the whole pool, so that ceiling cannot force an equal split.

| Pool | Offered | Cancelled while queued | Denied | Received by server | Calls by bot | Peak in flight |
|---|---:|---:|---:|---:|---|---:|
| Fast | 130 | 4 | 102 | 24 | 6, 6, 6, 6 | 1 |
| Planner | 130 | 4 | 114 | 12 | 3, 3, 3, 3 | 1 |

All three repeats matched these counts. Every four consecutive requests in each pool included all four bots. Within each bot the server saw FIFO order with the cancelled ID absent. Each error consumed one permit. No extra requests arrived after exhaustion. [Unit tests](../apps/run-bot/src/request-budget.test.ts) also exercise two simultaneous slots, joining mid-turn, disconnects, duplicate releases, zero limits and shutdown.

## Minecraft checks

Two staged runs used four bot processes on an isolated Minecraft 1.21.11 server. A local transport returned synthetic Jev and OpenAI responses. The table compares the launcher reports with independent start and finish records at that transport. Both runs used `--planner-budget 4:1:1`.

| Fast limit | Fast calls in launch order | Planner calls | Grants matched transport | Peak per pool |
|---|---|---|---:|---:|
| `40:12:1` | 12, 10, 9, 9 | 1, 1, 1, 1 | 44/44 | 1 |
| `40:10:1` | 10, 10, 10, 10 | 1, 1, 1, 1 | 44/44 | 1 |

The first run revealed that compact logs omitted fast usage. After the logging fix the second run recorded all 40 fast and four planner responses, including each bot's first. All four bots continued ticking after their last call. A separate local probe with a zero fast budget and one planner permit blocked Jev and counted one failed request for each planner adapter tested separately. A later fix for bots joining mid-turn was checked by unit test and the repeated bursts.

These checks establish local request accounting and access under contention. No paid calls were made. They do not measure hosted savings, task quality or provider-side throttling. [Previous hosted runs](resource-verification.md#autonomous-comparison) tested individual limits.
