# Learning notes

Background notes pairing the neuroscience and anthropology behind Familiar with **For Familiar** audits against the live codebase (`apps/run-bot/src/brain.ts`, `@familiar/*` packages, `@familiar/minecraft` vs `@familiar/minecraft-brain`, `Workspace` fields, `bots.json` settings, and `data/<bot>/*.json` stores). They explain the "why" behind [../brain.md](../brain.md) and [../findings.md](../findings.md), and can be browsed and searched offline via [../index.html](../index.html).

## The system at a glance

![Familiar system diagram](system-diagram.svg)

Complete 26-region overview diagram; see [../brain.md](../brain.md) for the full execution order and workspace contracts, or read the compiled PDF volumes ([../familiar-theoretical-foundations.pdf](../familiar-theoretical-foundations.pdf) and [../familiar-system-and-implementation.pdf](../familiar-system-and-implementation.pdf)).

## Brain regions

Fifteen chapters covering the regional overview, five neuromodulator modules (`dopamine`, `serotonin`, `noradrenaline`, `acetylcholine`, `oxytocin`), and every subcortical and cortical region through the frontopolar cortex, temporoparietal junction, and Broca–Wernicke language areas.

| # | Page |
|---|---|
| 1 | [Brain regions (overview)](brain-regions/01-brain-regions.md) |
| 2 | [Neuromodulators](brain-regions/02-neuromodulators.md) |
| 3 | [Spinal cord and brainstem](brain-regions/03-spinal-cord-and-brainstem.md) |
| 4 | [Hypothalamus](brain-regions/04-hypothalamus.md) |
| 5 | [Superior colliculus](brain-regions/05-superior-colliculus.md) |
| 6 | [Thalamus](brain-regions/06-thalamus.md) |
| 7 | [Basal ganglia](brain-regions/07-basal-ganglia.md) |
| 8 | [Early hippocampus and amygdala](brain-regions/08-early-hippocampus-and-amygdala.md) |
| 9 | [Cerebellum](brain-regions/09-cerebellum.md) |
| 10 | [Six-layered neocortex](brain-regions/10-six-layered-neocortex.md) |
| 11 | [Cingulate cortex and insula](brain-regions/11-cingulate-cortex-and-insula.md) |
| 12 | [Prefrontal cortex](brain-regions/12-prefrontal-cortex.md) |
| 13 | [Frontopolar cortex (greatly enlarged)](brain-regions/13-frontopolar-cortex.md) |
| 14 | [Temporoparietal junction and the social brain](brain-regions/14-temporoparietal-junction.md) |
| 15 | [Language areas (Broca's and Wernicke's)](brain-regions/15-language-areas.md) |

## Interactive visualiser

[dopamine-and-serotonin.html](dopamine-and-serotonin.html) is a standalone browser page showing how dopamine and serotonin update and interact in the code.

## Research reports

| Report | What it covers |
|---|---|
| [Brain inspired decision architecture](research/brain-inspired-decision-architecture.md) | Parallel brain controllers, arbitration, drives, forward models, and cortical hierarchy |
| [Familiar architecture build plan](research/familiar-architecture-build-plan.md) | Multi-clock loop design, Jev decision primitives, skill lifecycles, and scaling |
| [Neuromodulators and human behaviour](research/neuromodulators-and-human-behaviour.md) | Dopamine, serotonin, noradrenaline, acetylcholine, oxytocin, and homeostatic signals |
| [From fire to the Bronze Age](research/from-fire-to-civilization.md) | Cultural evolution, shared intentionality, grounded root language, and `@familiar/region-tpj` |

Working notes for the first three reports live in [research/notes](research/notes). Each page cites its primary sources at the bottom.
