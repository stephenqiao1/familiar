# Which signals can Familiar share?

**Task 20 · 2026-12-23.** Keep both action proposals. A reserve shortfall tells the character that gathering would help. It cannot tell us whether the character would choose to gather. Share the read-only workspace maps that feed those choices. This is the only runtime change.

## Why the two harvest paths stay separate

In the [Task 19 full controls](region-trials.md#findings), 1,176 of 1,792 measured bot ticks were below the three-log floor. Echo answered on all 1,176. Both regions proposed an action on just 127 of those ticks (10.8%). Comparing the requested skill **and target** before arbitration gave zero exact matches.

| Ticks | Local obligation | Fast instinct | Main winner |
|---:|---|---|---|
| 123 | Harvest `nearest:spruce_log` | Harvest, no target specified | Instinct 123 |
| 4 | Collect `item:spruce_log` | Harvest, no target specified | Obligation 2, none 2 |

Two requests could still resolve to the same block. The decisive test was to hold the shortfall fixed and change the fast preference to travel. Suppressing the fast decision changed the winner from `go_to` to `harvest`, even without an emergency or a competing local vote. A successful inventory check would miss that difference.

| Path | Information used | Who acts on it |
|---|---|---|
| [Obligation](../packages/minecraft-brain/src/work.ts) | `followUp` checks safety, active work, inventory, demand and promises. It can offer a named pickup, harvest, search or delivery. It normally stands down during harvesting. | The [arbiter](../apps/run-bot/src/brain.ts) compares this proposal with competing work. A previous obligation cannot stand in for a fresh vote. |
| [Instinct](../packages/minecraft-brain/src/instinct.ts) | A filtered view, available skills, needs and plan context inform the [fast decision](../packages/region-instinct/src/instinct-region.ts). | The arbiter applies remaining work and competition checks to both paths. Instinct also faces restraint from the plan and work already in hand. |

## Reader map

The [full trace summary](signal-readers.csv) covers 66 published signals and 12 workspace fields across the 12 shared-map bots. It records 214 distinct connections to reader views. The table highlights differences that would be lost by folding related signals into one score.

| Publisher and output | Observed readers | Why the distinction matters |
|---|---|---|
| Colliculus `@attended`, updated with harm by amygdala | Amygdala, brainstem, colliculus, instinct, language, oxytocin, reflex, thalamus, TPJ | Identifies the object and its bearing. `orienting` conveys strength to acetylcholine, dopamine, reticular, striatum and thalamus. |
| Acetylcholine `focus` | Hippocampus, run-bot, thalamus | Controls attention and encoding. The colliculus also supplies per-object `@damped` weights to thalamus for familiar stimuli. |
| Dopamine `@wants` and `want` | Colliculus, frontopolar and thalamus read the map. The arbiter reads the scalar. | Which kinds to notice and how strongly to hold back a competing decision are separate inputs. |
| Amygdala `fear`, `appeal`, `matters` | Fear reaches hypothalamus, insula and noradrenaline. Appeal reaches acetylcholine. Hippocampus reads importance. | A learned association can evoke fear with no immediate threat. A useful cue can matter without being frightening. |
| Brainstem `threat` and reflex `reflex` | Threat reaches arbiter, reticular and striatum. Reflex activity reaches brainstem, cingulate, colliculus, reticular and run-bot. | A nearby hostile can trigger defence without learned fear. [Removing reflexes](region-trials.md#findings) left the threat signal intact and eliminated defensive starts. |
| Noradrenaline `alarm`, hypothalamus `stress`, insula `@feeling` | Alarm reaches brainstem, colliculus, hippocampus, hypothalamus, reflex, reticular and run-bot. Stress reaches cingulate, insula, reticular and serotonin. Cingulate and thalamus read feeling. | Alerting, pressure from needs and the combined bodily description have different consumers. |
| Noradrenaline `search`, `search_switching`, `interrupt` | Instinct reads search. The arbiter reads switching. Both, striatum and run-bot read interrupt. | Changing what to consider differs from loosening the preference to stay with ongoing work. |
| Arbiter `conflict`, cingulate `@trouble`, TPJ `@social` | Cingulate reads conflict. Both voters and the arbiter read trouble. Language, obligation, run-bot and thalamus read the social state. | Difficulty can make the bot leave stalled work. A promise can give it a different task. |

The [test tracer](../apps/run-bot/scripts/trace-readers.ts) wraps a store before creating the loop. It counts key lookups by the source on the snapshot and by the reader's workspace name. A reader can be a shared caller such as `run-bot`. The `@` rows count direct property accesses, including checks for absence. A read does not establish that the value changed an action. Signal counts exclude missing keys, direct logger copies and reads outside the workspace views.

Fourteen published signals had no observed reads. For example, [commitment](../apps/run-bot/src/commitment.ts) checks `cue` conditionally, the planner can read `rethink`, and [habit selection](../packages/minecraft-brain/src/habits.ts) can fall back to `deliberate`. Diagnostic scripts also inspect logged values. Removing the `in_danger` and `return_to_base` questions would change the model request. These trials do not justify deleting them.

## Controlled checks

The [workspace](../packages/core/src/workspace.ts) now creates a shallow frozen signal map on the first read after any publication, including an equal value from another writer. Older snapshots retain their entries. Each bot owns its maps. The per-kind wants and habituation maps are clamped and frozen when replaced. Logging still gets separate shallow copies.

- [Workspace tests](../packages/core/src/workspace.test.ts) check identity, isolation, clamping and same-tick updates.
- [Scheduled comparison](../apps/run-bot/src/scheduling.test.ts) matched the copy-per-read reference on 90 consecutive ticks, including proposals, winners, concurrent actions, attention, feeling, needs, speech, social state and both decision views.
- [Reserve comparison](../apps/run-bot/src/reserve-readers.test.ts) matched the reference with and without tracing on eight fixed steps. They covered a shortfall, travel preference, protected goal, low air, learned fear of a non-hostile wolf, an unfamiliar hostile husk, sufficient stock and a promise with a food plea. The bot surfaced on low air. The local vote yielded to the protected goal, danger and sufficient stock, and proposed sharing food when due.

Run `pnpm test packages/core/src/workspace.test.ts apps/run-bot/src/scheduling.test.ts apps/run-bot/src/reserve-readers.test.ts` to repeat these comparisons.

## Live cross-check

A temporary instrumented version of the [region trials](../apps/run-bot/scripts/region-trials.mjs) rotated three variants across seeds 41901–41903 with one and three bots, one run per combination. All 18 runs used the full stage 3 brain, empty histories, local Echo, nearby spruce and a temporary immobile husk. The prior arm loaded the previous compiled workspace. The experimental local arm used shared maps and suppressed instinct for a sole targeted reserve harvest while below the floor, with no protected goal, desperation, speech, hostile or equally urgent competing proposal. This bypass is confined to experiments.

| Variant | Ticks | Fast calls | Bypasses | Harvest starts by instinct / obligation | Met floor | Started defence |
|---|---:|---:|---:|---:|---:|---:|
| Prior | 592 | 575 | 0 | 40 / 0 | 12/12 | 12/12 |
| Shared maps | 586 | 565 | 0 | 41 / 0 | 12/12 | 12/12 |
| Local experiment | 598 | 526 | 59 | 1 / 38 | 12/12 | 12/12 |

[Per-run counts](signal-trials.csv) use the 14-second trial window for behaviour. All 36 final inventories matched the server, each with three logs. Every bot saw a husk, started attack, flight or freeze while it was present, and stayed at full health. No region errors or missing ticks were found.

The two allocation columns cover each bot's entire instrumented lifetime, including startup and shutdown. In the prior arm, 71,503 signal map reads produced 71,503 maps. In the shared arm, 70,018 reads used 12,177 distinct maps. The same reads under copy-per-read would have required **57,841 more copies**, a reduction of **82.6%**. This measures map creation only. Different live clocks and tick counts prevent treating the call differences as savings. No paid inference, CPU speedup, long-term learning or survival under damage was measured.
