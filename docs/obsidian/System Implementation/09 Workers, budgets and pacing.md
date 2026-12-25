---
tags:
  - familiar/implementation
---

# Workers, budgets and pacing

[[Start Here]] · System Implementation 9/9 · [[Familiar Atlas.canvas|Visual atlas]]

![One worker message, three provider calls](Figures/familiar-I9.svg)

> [!question]- Can three prompts share one provider charge here?
> Each dispatch still spends its own permit and sends its own HTTP request. The worker can group the transport message.

## Follow one provider request

[The launcher](../../../scripts/live.mjs) coordinates the optional shared workers. A character builds its own request. [Transport](../../../apps/run-bot/src/shared-transport.ts) identifies the request and its return path. [Budgeting](../../../apps/run-bot/src/request-budget.ts) controls grants. [The pool](../../../apps/run-bot/src/inference-pool.ts) can send compatible jobs in one message to [a worker](../../../apps/run-bot/src/inference-worker.ts).

Each dispatched item still makes an independent provider request. A shared worker groups dispatch overhead. It keeps each character's prompt and response separate. Time spent waiting consumes part of the original deadline.

## Read the four Task 30 configurations

| Configuration | What changes |
| --- | --- |
| Direct | Individual clients send requests |
| Shared 12 ms | Shared dispatch with a longer wait for compatible work |
| Shared 2 ms | Shorter wait with fewer opportunities to group jobs |
| Paced 2 ms | Same short wait plus slower decisions for eligible groups |

[The group clock](../../../apps/run-bot/src/group-clock.ts) uses `localPace` and `changedWhileSlow` to respond to nearby players, urgency and changes in the character's state. Ongoing skills and monitoring continue between decisions. Counting only decisions misses that cost.

## Reproduce the analysis without spending

Open the [run table](../../../docs/population.csv) and [character table](../../../docs/population-bots.csv). Within each stage, population, seed and layout, compare direct with both workers, then compare pacing with the 2 ms worker. Check observation volume, CPU, response deadlines and forced stops alongside provider usage.

[Budget rules](../../../docs/shared-budgets.md) · [Worker isolation](../../../docs/shared-inference.md) · [Group timing](../../../docs/group-pacing.md)

---

**Same topic** · [[09 Why crowds are expensive]] · [[09 The 50-character limit]]
