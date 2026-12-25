---
tags:
  - familiar/limitations
---

# What the model benchmarks prove

[[Start Here]] · Limitations 8/9 · [[Familiar Atlas.canvas|Visual atlas]]

![The smaller prompt had more uncached input](Figures/familiar-L8.svg)

> [!question]- Why can two layouts have an equal cache hit count and different costs?
> The amount reused per hit varies. Compare cached, uncached and output token counts at the tested rates.

## Three numbers that answer different questions

| Finding | What was measured |
| --- | --- |
| 67/70 | Correct immediate decisions in the [one-time final evaluation](../../../docs/gameplay.md) across five held-out worlds |
| $0.0524 per bot-hour | Six bot-minutes of matched hybrid gameplay cost an estimated $0.00524, extrapolated to one hour |
| 25.46% lower fast cost | [Ten paired spruce orders](../../../docs/commitment-validation.md) with the optional fast path, measured through completion or deadline |

The hybrid gameplay sample used 23 planner requests across 792 ticks. The fixed evaluation asked for an immediate skill and target. The live planner works in the background. Neither number predicts the cost of a town negotiating trade all day.

All 28 experimental bypasses in the spruce comparison were harvest or pickup. Named search contributed zero. Do not apply that reduction to the live default, which already runs without Jev.

## Why a smaller prompt can cost more

In an [older matched cache comparison](../../../docs/planner-cache.md), both layouts got cache reads on 18 of 24 requests. The smaller layout reduced the cached share from 68.2% to 48.5% and cost 15.4% more. Compare billed token categories and latency on matched requests.

**For the next evaluation.** Keep new independent worlds separate from development. The [frozen set](../../../docs/decision-set.md) used 42 development, 56 comparison and 70 final decisions. Replaying the exposed final cases checks regression. Reserve fresh cases for a new generalization claim.

[Candidate shortlist](../../../docs/model-shortlist.md) · [Model comparison](../../../docs/model-comparison.md) · [[03 Why extra harvesting persists]]

---

**Same topic** · [[08 When thinking is worth the cost]] · [[08 Local control and background planning]]

**Next in Limitations** · [[09 The 50-character limit]]
