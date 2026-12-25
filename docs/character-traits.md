# Character traits

**Task 22 · 2026-12-23** · [Roadmap](roadmap.md) · [Run measurements](trait-trials.csv)

Edit [bots.json](../bots.json) by Minecraft name. Include only differences from the defaults. For example, this character values discovery, tolerates closer threats and wakes easily.

```json
{
  "Scout": { "traits": { "curiosity": 0.9, "bravery": 0.8, "sleepDepth": 0.3 } }
}
```

The [loader](../apps/run-bot/src/bot-config.ts) expands traits once at startup. Each of the 25 settings groups has one entry for its defaults, validator and optional nested map. The brain receives the same settings as before. No trait text is added to prompts.

| Trait | Values and default | Effect |
|---|---|---|
| `bravery` | 0–1, default 0.5 | Higher values shorten the distance at which the character reacts and how far it retreats. |
| `patience` | 0.05–0.95, default 0.5 | Sets resting patience, which affects persistence and planning horizon. |
| `focus` | 0.05–0.95, default 0.5 | Sets resting vigilance and how readily the character relies on memories. |
| `curiosity` | 0–1, default 0.5 | Sets the reward for encountering a new kind of thing. The advanced field `personality.noveltyBonus` still accepts values above one. |
| `sleepDepth` | 0–1, default 0.5 | Higher values require a stronger signal to wake the character. |
| `hazardKnowledge` | `standard` (default) or `basic` | Basic starts with lava and both kinds of fire, empty bad-food and loose-surface lists. |
| `threatKnowledge` | `standard` (default) or `none` | None clears the initial threat and never-fight lists. Learning remains independent. |
| `reflectivePlanning` | Boolean, default false | Groups learned value, plan checking, goal stacking and detailed situation reports. Veto settings stay separate. |
| `adaptiveNeeds` | Boolean, default true | Switches the nine optional drive adjustments together, including anticipation, changing targets and stress. |

**Existing files still work.** Explicit region fields override individual trait values regardless of key order. For example, `"traits": { "reflectivePlanning": true }, "cortex": { "stack": 0 }` enables the other three features. Partial weights, limits, habits and reader maps retain unspecified defaults. Lists replace the whole list. The old names `brainstem.arousalGate` and `colliculus.fieldOfView` still warn and load. Unknown traits and invalid values report the bot name. Omitted settings follow the current defaults, so keep explicit overrides if an experiment must pin them.

## Compatibility and controlled checks

- Compared every named entry from the 25 revisions returned by `git log b4d82c5 -- bots.json` against the pre-change loader, using the same region packages in both builds. All 159 resolved objects and all 26 migration warnings matched. The eight compact profiles also matched their pre-change objects exactly. Counting each list as one value, the file went from 227 explicit settings to eight.
- [Regression tests](../apps/run-bot/src/bot-config.test.ts) check all eight names, pairwise differences and responses to fixed inputs. Wary keeps the defaults. Player reports target IDs, Naive lacks initial cactus knowledge, Blank lacks initial husk recognition, Sleeper sleeps through a moderate cue and Plain keeps a target of eight when a 1.5× adjustment would raise it to twelve. Brave and Timid differ at eight blocks and agree at two.
- The [Minecraft comparison](../apps/run-bot/scripts/trait-trials.mjs) used fresh histories and the same name, Probe, for both profiles. Each stage crossed two profiles with two formats on three independent seeds (42201–42203), rotating the order. Both formats used the updated loader. The old binary comparison was offline. Each seed had an identical platform and a different distance to the logs. A stationary husk faced the unarmed bot at eight blocks for 4.8 seconds, then a replacement at two for 3.3 seconds. Slowness reduced movement but allowed sprint jumps. After clearing the encounter and effect, the server removed one of eight logs and allowed 13 seconds to recover it.

## Results by stage

| Stage and format | Runs | Peak distance from first husk, Brave / Timid | Fled at two blocks | Recovered ≥8 logs | Median recovery | Deaths |
|---|---:|---|---:|---:|---:|---:|
| Scripted Echo, legacy | 6 | 8 / 19–20 | 6/6 | 6/6 | 2.61 s | 0 |
| Scripted Echo, traits | 6 | 8 / 20 | 6/6 | 6/6 | 2.67 s | 0 |
| Jev/OpenAI, legacy | 6 | 14–15 / 20 | 6/6 | 6/6 | 2.90 s | 0 |
| Jev/OpenAI, traits | 6 | 14 / 20 | 6/6 | 6/6 | 2.57 s | 0 |

**Local.** Once the husk noticed the bot at eight blocks, Brave stayed wary in all six encounters. Timid began fleeing by reflex in all six. Echo supplied idle decisions. The ordinary reflex and gathering systems remained active.

**Paid.** Both profiles began fleeing through the fast decision layer before the husk's gaze registered. All 12 paid `at8Noticed` cells are therefore blank. The local difference in the first action did not carry over. We examined peak separation after observing this. Timid went farther in all six same-seed, same-format comparisons. The [threat assessment](../packages/minecraft-brain/src/defence/threat-sense.ts) gave Brave a flight threshold of 6.56 blocks and Timid 9.44 in both formats. The [flee skill](../packages/minecraft/src/skills/flee.ts) initially aims for twice that distance. Peak distance is the largest sampled whole-block range during the first encounter.

All 24 runs kept full health and reported zero region errors. Recovery time starts at the first observation of seven logs and ends at the first observation of at least eight. The server confirmed final inventories. Two legacy and one compact paid run ended with nine logs. This controlled encounter tests a behaviour difference and resumption of work. The husk could not attack. Survival in combat, stable social roles and long-term productivity remain untested here.

| Paid format | Jev attempts | Jev input / output tokens | Planner attempts | Planner input / cached / output tokens | Unreported planner attempts | Estimated USD |
|---|---:|---:|---:|---:|---:|---:|
| Legacy | 408 | 450,280 / 54,996 | 23 | 83,637 / 71,040 / 5,698 | 1 | $0.04017 |
| Traits | 416 | 461,829 / 58,246 | 21 | 63,662 / 54,144 / 5,215 | 4 | $0.03696 |

The [meter](../apps/run-bot/scripts/experience-meter.mjs) counted retries. The [cost calculation](../apps/run-bot/scripts/staged-bot.mjs) uses the project's historical rates per million tokens of $0.042 for Jev input, $0.40 for ordinary planner input, $0.10 for cached input and $1.60 for planner output. Five planner attempts lacked usage and are excluded. These short runs cannot establish inference savings.

## Repeat the checks

Use Node 22 with pnpm and the project's Docker setup. The harness creates disposable servers from the Minecraft installation in the local `familiar-world` volume. Each stage prints its trial directory. The paid command sends trial data to Jev and OpenAI and uses configured credentials. Each of its 12 single-bot sessions is limited to 90 seconds, 240 Jev attempts and eight planner attempts.

```sh
pnpm lint
pnpm test --maxWorkers=3
node --experimental-strip-types apps/run-bot/scripts/trait-trials.mjs
# Paid stage
node --experimental-strip-types apps/run-bot/scripts/trait-trials.mjs --paid
# Replace the two paths with the directories printed above.
node --experimental-strip-types apps/run-bot/scripts/trait-audit.mjs /path/to/echo /path/to/paid
```
