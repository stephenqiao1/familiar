---
tags:
  - familiar/implementation
---

# From a gesture to a kept promise

[[Start Here]] · System Implementation 6/9 · [[Familiar Atlas.canvas|Visual atlas]]

![A throw is only the start of a handoff](Figures/familiar-I6.svg)

> [!question]- What should a duplicate pickup notification do?
> It cannot settle an already closed promise again. Validate both the recipient and the still-live obligation.

## Trace the recipient, item and obligation together

[The social reader](../../../packages/region-tpj/src/tpj-region.ts) integrates attention cues. It can recognize a successful concurrent look by target and time. That lets the character finish acknowledging a gesture without treating the look as progress on a harvest. A later gesture can warrant a new look.

For a **tracked promise**, follow these transitions.

| Transition | Evidence to inspect |
| --- | --- |
| Promise is pending | Partner, topic, identity and expiry in the bond store |
| Delivery competes with work | [`followUp`](../../../packages/minecraft-brain/src/work.ts) and [ongoing work](../../../apps/run-bot/src/ongoing-work.ts) |
| Item is offered | [Social skill](../../../packages/minecraft/src/skills/social.ts) and the tracked gift in transit |
| Recipient collects it | [Runner callback](../../../apps/run-bot/src/loop-mode.ts) and [`confirmGift`](../../../packages/minecraft-brain/src/tpj.ts) |
| Obligation settles | Matching live debt closes once and the shared act receives credit |

While the item is in transit, [material demand](../../../packages/minecraft-brain/src/demand.ts) avoids requesting another copy for that debt. The collector also avoids chasing its own outgoing gift. Untracked voluntary offers have different rules.

**Trace exercise.** Compare a late pickup, a pickup by a bystander and a duplicate confirmation. Check the recipient inventory as an independent witness, then check whether the same promise was credited twice.

[Experience corrections](../../../docs/experience-trials.md) · [Order interruption trials](../../../docs/order-comparison.md) · [[03 How demand becomes work]]

---

**Same topic** · [[06 Shared attention and trust]] · [[06 When cooperation is only apparent]]

**Next in System Implementation** · [[07 Staged and emergent communities]]
