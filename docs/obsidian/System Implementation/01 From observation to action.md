---
tags:
  - familiar/implementation
---

# From observation to action

[[Start Here]] · System Implementation 1/9 · [[Familiar Atlas.canvas|Visual atlas]]

![A decision closes the loop through the world](Figures/familiar-I1.svg)

> [!question]- If a harvest won selection, did inventory rise?
> The winner only identifies the choice. Inspect the execution event and the next inventory observation.

A **tick** here is one decision cycle of a character. Minecraft's server, movement and network calls each have their own timing.

> [!example]- Trace the loop as a flowchart
> ```mermaid
> flowchart TD
>   A[Minecraft observation] --> B[Character workspace]
>   B --> C[Local readers and action proposals]
>   B --> D[Background planner when awake]
>   D --> E[Goal and steps]
>   E --> C
>   C --> F[Select main and compatible side actions]
>   F --> G[Skill executor and movement]
>   G --> A
> ```

## Follow one tick in the checkout

1. [Runner](../../../apps/run-bot/src/loop-mode.ts) connects observations, the running skill and skill events. [Brain assembly](../../../apps/run-bot/src/brain.ts) wires up the available regions and their settings.
2. [Workspace](../../../packages/core/src/workspace.ts) holds the character's shared state. In the [brain loop](../../../packages/core/src/brain-loop.ts), foreground readers run in order. A later reader can see an earlier publication on the same tick. The planner has its own schedule.
3. [Selection](../../../packages/basal-ganglia/src/choose.ts) separates competing actions. [Scoring](../../../packages/basal-ganglia/src/score.ts) accounts for support and suppression. A full-urgency reflex has a fast path.
4. [Execution](../../../packages/core/src/skill-executor.ts) manages the running action. Keeping a dig going may require no fresh start. A head turn can finish alongside the main action.

## Try the scoring rule

For ordinary competing proposals, add the supporting terms to urgency, then multiply by the inhibitory factors. With illustrative values, a harvest scores `(0.5 + 0.3) × 0.5 = 0.4`. A delivery scoring `(0.4 + 0.1) × 1 = 0.5` can now outrank it. Trace the actual terms before attributing a switch to the planner.

**Debugging exercise.** For a stalled harvest, find the observed stock, active goal, proposed actions, winner, skill event and next inventory in order. The first missing transition tells you whether to inspect [[03 How demand becomes work]], [[04 Tracking a target through pickup]] or the skill itself.

[Full execution diagram](../../../docs/brain.md) · [Interfaces](../../../packages/contracts/src/brain.ts)

---

**Same topic** · [[01 One body and many motives]] · [[01 What a faster harvest can hide]]

**Next in System Implementation** · [[02 Signals and region scheduling]]
