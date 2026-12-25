---
tags:
  - familiar/limitations
---

# What a faster harvest can hide

[[Start Here]] · Limitations 1/9 · [[Familiar Atlas.canvas|Visual atlas]]

![Faster gathering hid a missed defence](Figures/familiar-L1.svg)

> [!question]- Which metric alone would hide this failure?
> Both collection speed and threat detection would miss it. Check the first protective action and the resulting safety.

## A productivity metric can reward a broken character

In the [scripted region study](../../../docs/region-trials.md), removing the reflex mechanism sped up collection in all six matched seed and population comparisons. The obvious optimization would be dangerous.

| Observation | Full controls | Reflex omitted |
| --- | --- | --- |
| Threat signal recorded | 36/36 | 12/12 |
| Defence started | 36/36 | 0/12 |

The warning still appeared. The characters kept working through it. A test checking only inventory or only threat detection would pass the broken version. These counts come from different numbers of control and omission runs. The scripted Echo engine makes this a controlled comparison.

## How to judge a simplification

Hold the threat, start position and task constant. Record when danger became observable, when the response began, whether the character reached safety and whether interrupted work resumed. Compare time to finish among policies that meet the safety requirements. Keep timeouts in the completion count.

**Open question.** Can a cheaper controller preserve all four transitions when danger arrives during a slow decision? See [[09 The 50-character limit]] for why real elapsed time matters.

[Matched differences](../../../docs/region-differences.csv) · [Behaviour tests](../../../docs/behaviour-trials.md)

---

**Same topic** · [[01 One body and many motives]] · [[01 From observation to action]]

**Next in Limitations** · [[02 When a signal can be removed]]
