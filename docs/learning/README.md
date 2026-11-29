# Learning notes

The background documents written while building Familiar: what each part of the brain does, and how the code compares. They explain the "why" behind `docs/brain.md` and `docs/findings.md`.

These are snapshots. Each "For Familiar" table was checked against the code on the day it was written, and the code has moved on since.

## The system at a glance

![Familiar system diagram](system-diagram.svg)

Drawn in mid-November 2026, before the thalamus, amygdala, cerebellum, neocortex, insula and cingulate work. `docs/brain.md` is the current description.

## Brain regions

One page for each part, in the order the parts were built. Each has a location figure, diagrams, a comparison with the code, and how solid the science is.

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

The diagrams are pictures taken from the original document, so they do not change with light or dark mode.

## Dopamine and serotonin in the code

[dopamine-and-serotonin.html](dopamine-and-serotonin.html) is an interactive page with two tabs: how dopamine works in the code, and how serotonin does and where the two meet. GitHub shows it as source, so download it and open it in a browser.

## Research reports

| Report | What it covers |
|---|---|
| [Brain inspired decision architecture](research/brain-inspired-decision-architecture.md) | How brains split up deciding, and what that suggests for an agent |
| [Familiar architecture build plan](research/familiar-architecture-build-plan.md) | Earlier agents, Minecraft bot tooling, the Jev model, cost and speed |
| [Neuromodulators and human behaviour](research/neuromodulators-and-human-behaviour.md) | Dopamine, serotonin, noradrenaline, acetylcholine and how they interact |

The notes each report was written from are in [research/notes](research/notes).

## Prompts

[prompts/prefrontal-cortex.md](prompts/prefrontal-cortex.md) is the prompt for the next stage of the planner. The prompts for the earlier parts were not kept; what they led to is in the commit history and `docs/findings.md`.

## Sources

Each page lists its sources at the bottom. The brain-region pages were written from textbook knowledge with sources matched by title, not from a full research pass. The research reports were written from the sources they cite.
