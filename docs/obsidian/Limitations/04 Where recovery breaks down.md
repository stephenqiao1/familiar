---
tags:
  - familiar/limitations
---

# Where recovery breaks down

[[Start Here]] · Limitations 4/9 · [[Familiar Atlas.canvas|Visual atlas]]

![Two missing logs, several explanations](Figures/familiar-L4.svg)

> [!question]- Can we say the original missing logs fell in water?
> Only the local replay located a log there. The original run recorded two missing items without their final positions.

## A plausible explanation is still a hypothesis

In a [hosted shore run](../../../docs/pickup-trials.md), four spruce logs were mined, two were collected and the character fell into water. The trace did not record where the other two landed.

A local reproduction on seed 31707 located one log about six blocks below the trunk in water. Another landed uphill. In a different low-ceiling test the character acquired the item and still waited out a 3.5-second walk allowance.

These observations identify two different problems. An item may be hard to reach, or the controller may be slow to notice that the job is done. They cannot reconstruct the exact fate of the original pair.

## What could still fail?

Nearby ground checks cannot guarantee a complete path. A bounded candidate list can overlook a better distant stack. A different character may take the drop before arrival. A budget prevents an endless search but may give up just before discovery.

**Proposed comparison.** Hold the shortage and tool fixed. Vary drop height, escape route, stack size and replacement distance. Include a case where a peer picks up the stack mid-walk. Score inventory by deadline, time spent after pickup, repeated routes, damage and cases where neither option succeeded.

The [order recovery study](../../../docs/resource-verification.md) shows that recovery is possible on a particular depleted site. [[03 Why extra harvesting persists]] explains why recovery alone cannot settle whether the character should have started gathering.

---

**Same topic** · [[04 Persistence and opportunity cost]] · [[04 Tracking a target through pickup]]

**Next in Limitations** · [[05 What counts as learning]]
