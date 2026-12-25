---
tags:
  - familiar/limitations
---

# When a signal can be removed

[[Start Here]] · Limitations 2/9 · [[Familiar Atlas.canvas|Visual atlas]]

![One shortage can lead to two choices](Figures/familiar-L2.svg)

> [!question]- Why keep both paths if each can gather wood?
> They respond to different evidence. The shortage stayed fixed while the preferred action changed.

## Similar outputs can conceal different jobs

With a log shortage, both the local obligation controller and the optional fast engine can propose harvesting. It is tempting to remove one.

In the [scripted signal audit](../../../docs/signal-readers.md), 1,176 ticks were below the floor. Both proposed something on 127 ticks. None of those proposals matched exactly on skill **and** target. An unspecified harvest might still resolve to the same tree, so comparing strings alone cannot settle the question.

The decisive check held the shortage constant and changed the fast preference to travel. Suppressing that decision changed the winner from travel to harvest. Sharing the read-only inputs preserved both choices. Removing a decision path changed behaviour.

## A practical removal test

1. Find every reader of the signal, including memory updates and planner wake conditions.
2. Construct two observations that differ only in that signal. Check the proposal, destination, winner and subsequent behaviour.
3. Measure the time or tokens saved by dropping it. Repeat on matched worlds with competing goals before changing a default.

**Boundary.** [Cue omission tests](../../../docs/cue-ablation.md) can show that a model used a cue in a particular request. They do not measure how often that cue matters in free play. A missing effect is weak evidence when the test rarely triggers the mechanism.

See [[01 What a faster harvest can hide]] for the difference between detection and response.

---

**Same topic** · [[02 Attention and urgency]] · [[02 Signals and region scheduling]]

**Next in Limitations** · [[03 Why extra harvesting persists]]
