---
tags:
  - familiar/implementation
---

# How demand becomes work

[[Start Here]] · System Implementation 3/9 · [[Familiar Atlas.canvas|Visual atlas]]

![Why the character needs a ninth log](Figures/familiar-I3.svg)

> [!question]- Does picking up the ninth log settle Kite’s promise?
> It covers the input for one craft. Kite still needs to receive one plank to settle the promise.

## Follow the quantities

For one exact resource, [`materialTargets`](../../../packages/minecraft-brain/src/demand.ts) combines the reserve, outstanding uses and the one-time order. Holdings can overlap. Separate things to be spent add up.

```text
target  = max(reserve + planned consumption, active stock order)
missing = max(0, target − held)
```

The actual `requirement` function also handles families. A missing spruce log can help satisfy a general log minimum. It should not trigger a second trip for the same shortage. Without an explicit relevant target, wood has an ordinary provisioning rule that also accounts for planks.

| Point in the Kite example | Logs | Planks | Missing logs |
| --- | --- | --- | --- |
| One known craft needed above the reserve | 8 | 0 | 1 |
| After confirmed pickup | 9 | 0 | 0 |
| After converting one log | 8 | 4 | 0 |
| After transferring one plank | 8 | 3 | 0 |

## Where authority comes from

1. `createMaterialDemand` examines the next consuming step and outstanding commitments. It excludes gifts already in transit. A known batch can supply an unfilled delivery. Speculative samples and dusk preparation have bounded allowances.
2. [Conditions](../../../packages/minecraft-brain/src/conditions.ts) interpret `doneWhen`. `routineProblem` checks whether the operations can serve the missing output. A familiar skill name alone is weak evidence.
3. [Work selection](../../../packages/minecraft-brain/src/work.ts) uses `stockTargets`, `remainingWork` and `followUp`. The [reserve check](../../../packages/minecraft/src/reserve.ts) also constrains spending during execution.

**Check the boundary.** In staged runs `FAMILIAR_KEEP=8:log` accepts mixed logs. `FAMILIAR_ORDER=12:spruce_log` requires spruce for that order. Recompute after cancellation, expiry and receipt. See [[06 From a gesture to a kept promise]] for settlement.

[Worked checks](../../../docs/work-trials.md) · [Runtime settings](../../../README.md)

---

**Same topic** · [[03 Knowing when enough is enough]] · [[03 Why extra harvesting persists]]

**Next in System Implementation** · [[04 Tracking a target through pickup]]
