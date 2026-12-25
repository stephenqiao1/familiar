---
tags:
  - familiar/implementation
---

# Signals and region scheduling

[[Start Here]] · System Implementation 2/9 · [[Familiar Atlas.canvas|Visual atlas]]

![Which readers can sit out a turn?](Figures/familiar-I2.svg)

> [!question]- Is standing still enough to skip a reader?
> No. Time, hunger, deadlines and newly visible players can change even when position stays fixed.

## Trace an urgent change

Start with [body channels](../../../packages/minecraft-brain/src/body-channels.ts) and [needs](../../../packages/minecraft-brain/src/needs.ts). Distinguish a reading such as remaining air from a need such as safety and from a proposal such as surfacing. Inspect [reflexes](../../../packages/minecraft-brain/src/reflexes.ts) for the response and [brain assembly](../../../apps/run-bot/src/brain.ts) for the readers that receive the signals.

The [thalamus adapter](../../../packages/minecraft-brain/src/thalamus.ts) prepares views for decision makers. The [decision view](../../../packages/minecraft-brain/src/decision-view.ts) and [menu](../../../packages/minecraft-brain/src/decision-menu.ts) help keep the optional fast request small. Internal diagnostics can stay local. Local action mode omits the fast model view.

## When a reader can sleep

The [scheduler](../../../packages/core/src/brain-loop.ts) compares selected inputs at the reader's usual turn. After a successful turn with no proposals, unchanged inputs can allow a skip. A skip produces no fresh vote. A failed selector falls back to running the reader.

- Safety and vital readers run on every observation.
- A fading alarm or deadline can change while the character stands still. A position check alone would miss it.
- Input identity matters. Mutating the same object in place can conceal a change from `Object.is`.

**Trace check.** Search for `unchanged inputs` in the scheduler. Compare that path with [[08 Local control and background planning]], where a different decision determines whether a model request is needed.

[Scheduling contract and results](../../../docs/region-scheduling.md) · [Signal readers](../../../docs/signal-readers.md)

---

**Same topic** · [[02 Attention and urgency]] · [[02 When a signal can be removed]]

**Next in System Implementation** · [[03 How demand becomes work]]
