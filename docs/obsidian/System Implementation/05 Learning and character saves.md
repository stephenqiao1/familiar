---
tags:
  - familiar/implementation
---

# Learning and character saves

[[Start Here]] · System Implementation 5/9 · [[Familiar Atlas.canvas|Visual atlas]]

![Follow the recipe through a restart](Figures/familiar-I5.svg)

> [!question]- Where is the evidence for imitation rather than rediscovery?
> Check the observed source in the learner’s recipe book, then confirm that it survived a restart without the teacher.

## What persists between sessions?

Start at [the character store](../../../apps/run-bot/src/memory-store.ts). The loader and saver pairs show what can be carried across a restart. A value in the current workspace alone does not establish that it survives.

| Inspect | Question it answers |
| --- | --- |
| `loadMap` and `loadMemories` | Which locations and experiences can the character recall? |
| `loadHabits` and `loadChains` | Which choices and sequences have become familiar? |
| `loadKnownRecipes` and `loadKnownTransforms` | Which production methods are available? |
| `loadBonds` and `loadLexicon` | Which relationships and word associations persist? |

[Character configuration](../../../apps/run-bot/src/bot-config.ts) expands traits at startup. Specific region settings take precedence over overlapping trait values. Curiosity adjusts the novelty bonus. The code need not add a character description to every model request.

## Trace a learned recipe

In [`createImitation`](../../../apps/run-bot/src/imitation.ts), a visible demonstration can lead to reading the peer's saved recipe. The learner records its own copy with `learnedBy: "observed"`. The [recipe book](../../../packages/minecraft/src/recipe-book.ts) and [learned skills](../../../apps/run-bot/src/learned-skills.ts) represent different kinds of knowledge. A recipe records a transformation. A routine can contain multiple steps.

**Audit.** Follow one learner through first sight, save, restart without the teacher, fresh order and confirmed delivery. Verify which directory was loaded using [[07 Staged and emergent communities]].

[Trait mappings](../../../docs/character-traits.md) · [Independent habit starts](../../../docs/habit-trials.md)

---

**Same topic** · [[05 Memory, habits and temperament]] · [[05 What counts as learning]]

**Next in System Implementation** · [[06 From a gesture to a kept promise]]
