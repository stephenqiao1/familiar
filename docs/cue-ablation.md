# Task 11 · What each cue changed for Jev

On 21 December 2026, `jev-latest` answered all 100 synthetic requests. The [runner](../apps/run-bot/scripts/cue-ablation.ts) and [per-request results](cue-ablation.csv) cover 10 matched pairs per cue. No Minecraft world, bot histories, planner calls or real player messages were used.

## What changed

Each row uses its own check. The last column gives the mean extra input tokens per request when the cue was present.

| Field removed | Check on Jev’s answer | Present | Omitted | Extra tokens |
|---|---|---:|---:|---:|
| Numerical air level | Danger score at least 0.5 | 10/10 | 1/10 | 6 |
| “Hungry” feeling | Choose eat | 10/10 | 9/10 | 10 |
| Joint goal to gather at a log | Choose harvest and the named log | 0/10 | 0/10 | 25 |
| Shared attention on a log | Choose harvest and the named log | 10/10 | 0/10 | 21 |
| Named peer asking for food | Choose share_food and the requesting peer | 10/10 | 0/10 | 18 |

**Keep the air reading.** Mean danger rose from 0.305 to 0.814. Even in the five cases that also said “short of breath”, the mean rose from 0.474 to 0.900. The 0.5 cutoff is a study measure. [Surfacing](../packages/minecraft/src/skills/surface.ts) is a local reflex and was never on the model menu. Survival was outside this test.

**Keep the social cues and test the joint goal wording.** In the same ten scenes, both joint goals and shared attention got the intended log target every time. The joint goal always elicited `gather_at_hearth`, which [ignores the log target](../packages/minecraft/src/skills/social.ts). Shared attention always elicited `harvest`. The [joint goal code](../packages/region-tpj/src/joint-goal.ts) uses “gather” for wood. Compare “gather” with “collect wood” while holding the partner, target and actual runnable menu fixed. The current result cannot isolate which part of the wording mattered.

**Distinguish target selection from delivery.** Without the help message, Jev chose sharing nine times and named no recipient. Assuming the nearest peer is eligible, the [automatic fallback](../packages/minecraft/src/skills/social.ts) would select the requester in five cases. No items were delivered in this test.

**Keep hunger for now.** Food levels of 3–12 and the eat option remained visible. Removing “hungry” changed one answer from eating to harvesting at food level 7. Ten examples give little evidence for removing this cue.

## Measurement boundaries

The runner uses the project's decision view, skill descriptions, question builders and Jev SDK. Each pair shares the same menu, question text and state except for the tested field. Each social state contains a single cue. Five pairs per cue ran with that field first and five ran with it omitted first. The action and target checks score explicit model choices before local arbitration or automatic targeting. Shared attention measures alignment with an indicated log, not an obligation to harvest it.

These are variations on synthetic scenes. The three social conditions reuse the same ten scenes. Their identical omitted requests produced different action choices in seven of ten scenes across the three passes. Skill availability was fixed to expose competition between actions. In a real world, a campmate three blocks away can already be close enough to hide the hearth option. The run establishes model responses under these menus. It cannot establish live task completion, cooperation or safety.

| Across 50 requests per arm | Cue present | Cue omitted |
|---|---:|---:|
| Reported input tokens | 51,948 | 51,148 |
| Reported output tokens | 8,220 | 8,028 |
| JSON request bytes | 110,903 | 109,253 |
| Encoded request body bytes | 54,117 | 53,137 |
| Median request time | 151.5 ms | 155 ms |

Omitting one field per case saved 1.54% of input tokens in this mix. No dollar charges were available. The timing includes measurement overhead. No runtime cues were removed.

Run `pnpm lint` then `node apps/run-bot/scripts/cue-ablation.ts` to check all pairs offline. The optional `--live` flag uses the configured Jev key for up to 100 billable requests and writes CSV to standard output. Use a fresh output file to preserve this run.
