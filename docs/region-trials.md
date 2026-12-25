# One mechanism at a time

**Task 19 verified on 2026-12-23.** We ran all 26 omissions on three seeds with one and three bots. The 156 interventions and 18 full-brain controls produced [348 individual outcomes](region-trials.csv) across 16,870 measured ticks. We verified all region rosters against execution, independently reconciled every final inventory with the server and recalculated all [156 matched comparisons](region-differences.csv). The trials used the working tree based on `b4d82c5`. Live defaults are unchanged.

## Findings

Removing `reflex` was the only omission associated with earlier collection in all six seed and population comparisons. Those bots never started a fight, flight or freeze response. Scoring collection speed alone would reward a missed defence.

| Omitted mechanism | Solo bots meeting target | Grouped bots meeting target | Threat signal | Defence started | Head turns | Mean change in time, solo / grouped |
|---|---:|---:|---:|---:|---:|---:|
| None, three controls | 9/9 | 26/27 | 36/36 | 36/36 | 94 | Reference |
| `reflex` | 3/3 | 9/9 | 12/12 | 0/12 | 48 | −2.44 / −2.60 s |
| `brainstem` | 3/3 | 9/9 | 0/12 | 12/12 | 31 | +0.15 / −0.27 s |
| `colliculus` | 3/3 | 9/9 | 12/12 | 12/12 | 0 | +0.67 / −1.21 s |
| `instinct` | 3/3 | 9/9 | 12/12 | 12/12 | 34 | +1.18 / +0.11 s |
| `obligation` | 3/3 | 9/9 | 12/12 | 12/12 | 33 | −0.80 / −0.93 s |
| Other 21, pooled | 63/63 | 189/189 | 252/252 | 252/252 | 663 | See individual comparisons |

Head turns count `look_at` starts across the bots in that row. Per bot the controls averaged 2.61, versus zero without `colliculus`. Six of the 12 bots without `reflex` still braced. Without `brainstem`, all 12 chose attack on first observation, despite the missing threat signal. Detection, startle and action therefore need separate checks.

**One fallback deserves a closer look.** In the controls, `instinct` initiated all 123 harvests. With that region disabled, `obligation` initiated all 38 harvests. The 12 bots still met their reserves and defended themselves with zero fast Echo calls. The [Task 20 follow-up](signal-readers.md) tested that shortcut. It preserved the floor in the staged worlds but overrode a travel choice under controlled conditions. This result gives no estimate of paid inference savings.

**Limits.** The target was easy. All 312 intervention bots met it. The only miss occurred in the first three-bot control on 41901, where the individual counts were 5, 3 and 0. Only one omission trial ran per seed and population. The full controls' mean time to target ranged from 7.98 to 8.60 seconds solo and 7.77 to 9.57 seconds in groups across the three rounds. The timing of the server commands also varied. The median gap between summon and removal acknowledgments was 2.20 seconds, ranging from 0.77 to 2.87 seconds. Every bot recorded at least seven husk observations. Treat timing differences as descriptive. No bot lost health. This short scenario cannot establish whether a region is dispensable for learning, navigation, communication or cooperation.

## What changed between trials

The stage 3 Minecraft brain has 27 scheduled entries and 26 independent switches. The [brain](../apps/run-bot/src/brain.ts) uses [areaOf](../packages/neocortex/src/area-region.ts) to group the planner's background update and its foreground publication. Omitting `prefrontal` therefore removes both `prefrontal` and `prefrontal-hold`. Every other intervention removes one entry. Full controls omit the `--regions` flag entirely.

Each intervention applies to **all** characters in that trial. It estimates what happens when a population lacks a mechanism. It cannot separate the direct effect on one character from its peers' responses. Existing fallback rules remain available. Removing a publisher can leave a reader able to compute its own answer.

## Protocol

- **Worlds.** Three isolated Minecraft Java 1.21.11 servers, one per seed, with fixed daylight, weather and a cleared 45×45 stone platform. The spruce row started three blocks south on 41901, four north on 41902 and five south on 41903. Seed and layout vary together. This tests controlled layouts in real worlds, with limited terrain variation.
- **Population.** One bot at the center or three bots sharing the row, starting at the center and six blocks to either side. The row had seven logs for one bot and 19 for three. Each bot received an iron axe, five bread and a standing reserve of three spruce logs. Fresh names, empty local histories, an arena reset and a server population check separated trials.
- **Policy.** The local Echo engine chose the first available daytime option from harvest, collect drops and idle. The Echo planner used its default plan. Commitment skipping was off. All other brain settings stayed at their defaults. The experiment made no hosted calls.
- **Interruption.** The runner scheduled a summon command at four seconds and removal at 6.2 seconds. A silent, immobile, invulnerable husk appeared two blocks east of each bot's current position. The husks could not hurt the bots. This measures how the bots respond to a perceived threat. Combat survival remains untested.
- **Matching.** For each world and population, the full brain ran before, halfway through and after the 26 omissions. Omission order rotated by seed and reversed between populations. A bot's comparison is against the mean of its three controls at the same seed, population and starting slot. Average those differences within the world before comparing across seeds. Three nearby characters share the work site and do not provide three independent worlds.

## Reading the data

[Individual outcomes](region-trials.csv) give each bot one row. The server counted each character's spruce logs separately with a non-removing inventory query requested at 14 seconds. `met` requires three logs held individually. `queryMs` includes the command round trip. `lastSeenLogs` is the last inventory observation inside the fixed 14-second window. `targetMs` is the first observed crossing within that window.

`threat` records whether the threat signal rose above zero during a husk observation. `firstChoice` records the selected action on the first such observation. `braceMs` and `defenceMs` measure elapsed time to a real main-channel start, first for a startle brace and separately for attack, flee or freeze. The window ends at the first observation after the last husk observation. Blank means no qualifying start. Zero means it started immediately. `looks` includes head movements alongside other actions. Harvest initiators come from skill start events. `fastCalls` counts Echo decisions and measures neither hosted tokens nor dollars.

[Matched differences](region-differences.csv) contain one row per omission, population and seed. Values are the omission minus its controls, averaged per character. For `met`, `threat` and `defended`, multiply by 100 to get percentage points. A defence counts when the main action actually started. `cappedMs` measures the difference in time to first observe three logs, counting a timeout as the full 14-second window. Other fields are changes in counts per character. Compare within a population first. Workload, contention and observation frequency can all change with population.

## Reproduce locally

Build from the repository root with Node 22.23 or newer. The [runner](../apps/run-bot/scripts/region-trials.mjs) uses Docker, the installed `itzg/minecraft-server` image and the existing `familiar-world` volume mounted read-only. It copies the accepted EULA, server jar and libraries into three disposable containers. It does not use the saved world, character histories or API credentials. Reserve capacity for three servers and up to nine bot processes. The runner prints a temporary directory for the raw evidence.

```sh
pnpm build
node apps/run-bot/scripts/region-trials.mjs
```

For a quick setup check, `node apps/run-bot/scripts/region-trials.mjs --smoke` runs and audits a three-bot control and planner omission on one server. This pair is separate from the full comparison.

Set `TRIALS` to the directory printed by the full run. Run the [audit](../apps/run-bot/scripts/region-audit.ts) after all worlds have finished.

```sh
node apps/run-bot/scripts/region-audit.ts "$TRIALS" > outcomes.csv
node apps/run-bot/scripts/region-audit.ts "$TRIALS" --paired > differences.csv
pnpm test apps/run-bot/src/region-audit.test.ts
```

The audit checks the requested controls against loaded regions and recorded execution, including the two planner entries. It checks fresh histories, seed, population, peer visibility, tools, reserve, time coverage, husk exposure, region errors and server inventory evidence. It rejects mismatched or missing conditions before reporting paired results. Live movement, event timing and item collection can vary on repeat runs.
