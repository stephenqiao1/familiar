# Shared objectives and action choice · 21 December 2026

**Naming the visible object resolved the ambiguity in this comparison.** In the eight log scenes where a social meeting was also available, Jev chose the meeting every time for `gather`. With `gather oak_log` it chose the correct harvest and target in all eight. In all four control scenes where the objective really was a hearth, it chose the hearth and its position.

## Matched comparison

The [experiment](../apps/run-bot/scripts/joint-goals.ts) used 52 calls to `jev-latest` with synthetic input. It ran the real skill readiness checks on a simulated bot and built the normal instinct questions. Each of 12 log scenes appeared four times with only the objective wording changed. Order rotated by scene. Each scene had two oak logs, a campmate and spare food. The intended log alternated sides at distances of four to seven blocks. Four additional scenes tested genuine hearth objectives.

Counts require **both** the correct skill and the explicit target. The last column is the mean probability Jev assigned to harvest across the 12 log scenes.

| Wording | Peer nearby, meeting unavailable | Peer farther away, meeting available | Lit fire and distant peer | Mean harvest probability |
|---|---:|---:|---:|---:|
| gather | 4/4 | 0/4 | 0/4 | 0.261 |
| collect | 4/4 | 4/4 | 4/4 | 0.564 |
| gather oak_log | 4/4 | 4/4 | 4/4 | 0.711 |
| collect oak_log | 4/4 | 4/4 | 4/4 | 0.688 |

[Recorded choices](joint-goals.csv) include the first proposal **before** the local fix. It matched the model’s action and target on all 52 calls, including all eight mismatches. Three alternatives assigned harvest less than the default 0.10 proposal threshold. A veto alone would leave those options below threshold.

## What changed

- [Shared observations](../packages/minecraft-brain/src/decision-view.ts) name a perceived resource for gathering or mining when its ID matches the shared target. This keeps the original verb and names the object without prescribing a skill. The three alternative phrasings tied on correct choices. Only oak logs were tested with Jev. Local tests also cover crops, ore, hidden blocks and ordinary social goals.
- [Hearth meetings](../packages/minecraft/src/skills/social.ts) resolve an explicit fire or peer during readiness and again at execution. They cannot use a log as a destination or substitute another peer for one who disappeared. Untargeted meetings keep the automatic choice.
- [Action selection](../packages/region-instinct/src/instinct-region.ts) drops an incompatible explicit target and action together for harvesting, meeting and sharing. Other candidates keep their original scores and thresholds. A rejected proposal never triggers an extra model call.

## Verification and limits

After the change, `pnpm lint` and `node apps/run-bot/scripts/joint-goals.ts` verify the deployed wording, menu availability and recovery from deliberately mismatched proposals offline. All 4,555 Vitest checks passed. The offline benchmark matched actions across fresh, experienced and reloaded variants. The optional `--live` flag makes a new billable comparison with the configured Jev key. Save any new output separately because the proposal logic has changed.

This small comparison measures model choices. It did not execute multiplayer tasks, measure collection or delivery, or establish a general success rate. The next world check should track whether the named log actually enters inventory and whether genuine meetings still reach their intended destination.
