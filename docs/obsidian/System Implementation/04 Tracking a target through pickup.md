---
tags:
  - familiar/implementation
---

# Tracking a target through pickup

[[Start Here]] · System Implementation 4/9 · [[Familiar Atlas.canvas|Visual atlas]]

![The block can vanish before the job is done](Figures/familiar-I4.svg)

> [!question]- A tree breaks and one log is still missing. What is the next comparison?
> Compare a safe pickup with another source using travel effort and useful units. Recheck inventory before acting again.

## Follow a spruce log

1. [Exploration](../../../packages/minecraft/src/exploration.ts) exposes `surveyApproach`. [Search](../../../packages/minecraft/src/skills/look-for.ts) and [map memory](../../../packages/memory/src/map.ts) help find a candidate. A remembered location can be stale.
2. [Ongoing work](../../../apps/run-bot/src/ongoing-work.ts) compares the subject and effect of work with current demand. A generic resource name and specific block can refer to the same live target. Check the actual target again before treating a new request as a continuation.
3. [Harvest](../../../packages/minecraft/src/skills/harvest.ts) distinguishes breaking the block from receiving its output. Inspect `replacement` to see when another source can beat a pickup.
4. [Collection](../../../packages/minecraft/src/skills/collect-drops.ts) uses `bestRecovery`. It skips gifts in transit, evaluates terrain for at most twelve eligible nearby candidates, rejects bad footing and limits useful units to the outstanding shortage.

```text
pickup effort per useful unit = (1 + travelEffort) / useful units
```

That score ranks candidates. Its units are heuristic. It does not predict exact travel time.

## Two decisions that look similar

Whether to **continue a skill** belongs to the work controller. Whether to **omit a fast model call** requires additional checks in [commitment](../../../apps/run-bot/src/commitment.ts). A bot can keep digging even when the model was called. See [[08 Local control and background planning]].

**Trace exercise.** Compare a removed block, a moving drop and a confirmed inventory gain. Only the last establishes that a stock order has advanced. Inspect `SEARCH_MS` and `PAUSE_MS` for the separate search budget.

[Exploration trials](../../../docs/exploration-trials.md) · [Progress and replacement](../../../docs/continuation-comparison.md)

---

**Same topic** · [[04 Persistence and opportunity cost]] · [[04 Where recovery breaks down]]

**Next in System Implementation** · [[05 Learning and character saves]]
