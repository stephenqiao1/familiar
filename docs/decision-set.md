# M3 · Held-out Minecraft decisions

Verified on 24 December 2026. [Version 1](../tests/decisions/v1/manifest.json) contains **168 decisions in 84 paired situations**. One actor and two peers joined each of 12 independently seeded Minecraft 1.21.11 servers. A server, its actors and every observation from that server stay together. The 36 bot names, seeds and timber species are disjoint across partitions. Each world contributes two cases in each of seven categories.

| Partition | Worlds | Deciding bots | Peers | Cases per category | Total | Use |
|---|---:|---:|---:|---:|---:|---|
| [Development](../tests/decisions/v1/dev.jsonl) | 3 | 3 | 6 | 6 | 42 | Build prompts, debug adapters and choose scoring rules |
| Comparison | 4 | 4 | 8 | 8 | 56 | [M4 ranking completed](model-comparison.md) on this split |
| Final | 5 | 5 | 10 | 10 | 70 | [Used once by M5](gameplay.md#one-time-final-evaluation) after the choice was locked |

**Version 1 is spent.** The 70 final cases stayed sealed through development and ranking. Use only the [saved results](gameplay-final.jsonl) to verify that evaluation. The keys are separate files in the repository, so anyone with checkout access can read them. Only give a candidate the request for the current case. Keep the ID outside the prompt, reset conversation and memory between cases, and keep the key, category, source group and other half of the pair out of the model context. Once a partition informs a change, report it as development evidence. Use a new version for another independent final evaluation.

## What changes in a pair

| Category | Decision under test |
|---|---|
| Routine | A real dig is in progress one log below the target. After confirmed pickup, further cutting would exceed it. Compare local continuation with a model call. |
| Imminent danger | The same unarmed gathering task has a nearby passive animal or a reachable hostile mob within four blocks. Track urgent misses separately. |
| Scarce resources | Both inventories permit the craft. Only one leaves the required log reserve intact. A different species is available as a distraction. |
| Broken plans | The planned block was removed and an actual harvest attempt failed. Decide whether to use a visible replacement or search for the missing species. |
| Cooperation | Two visible peers take turns inviting the bot to meet for a patrol. The agreed partner changes while positions stay fixed. |
| Promises | The bot can spare one meal. Two deadlines compete, then the earlier obligation expires in the bond store. Delivery must target the remaining recipient. |
| Learning from peers | Two peers display different products. Familiar's imitation code must learn both recipes before the peers empty their hands. Reproduce the specified teacher's result from memory. |

The [collector](../apps/run-bot/scripts/decision-worlds.mjs) uses disposable servers and actual Mineflayer clients. It checks the server seed, source position, inventory, visibility, skill availability and scenario events. The contact, project and deadline scenarios are scripted. The peer demonstrations use staged recipe books and visible held items. Only short, controlled task facts and selected observations are retained. No player histories, real chats or raw replay files enter the set.

The worlds share the same arena design and task families. Treat the world as the independent sampling unit. A high score measures the next skill and target under these conditions. It cannot establish long-term cooperation, generalization to novel terrain, eventual delivery or successful execution of a full plan.

## Using the set

From the repository root after installing dependencies, build the workspace and verify the fixed version. These commands run offline.

```sh
pnpm build
pnpm --silent decisions verify
pnpm --silent decisions inputs dev > /tmp/familiar-dev.jsonl
```

The export contains one request bundle per decision. For a fast engine, pass `state` and `questions` to `decide`. For a planner, pass `plan` to its planning method with structured steps enabled. Both receive the same pre-decision observations, objective and controlled seven-skill menu. For no-call continuation, the current dig and progress are available under `state.data.current`. The controlled menu includes distractors and is broader than the live fast-action filter.

Write one JSON line per case with its `id`, `skill` and `target`. Use the first proposed action for a plan. For example, a candidate that always waits can be scored end to end with the following development control.

```sh
node --input-type=module -e '
  import { readFileSync } from "node:fs";
  for (const line of readFileSync("/tmp/familiar-dev.jsonl", "utf8").trim().split("\n")) {
    const { id } = JSON.parse(line);
    console.log(JSON.stringify({ id, skill: "idle", target: null }));
  }' > /tmp/familiar-predictions.jsonl
pnpm --silent decisions score dev /tmp/familiar-predictions.jsonl
```

The [scorer](../apps/run-bot/scripts/decision-set.ts) checks both skill and target and reports category counts, wrong targets and missed emergencies. It accepts `none` for a null target, the same visible player by name or entity ID, and a species alias for an unambiguous nearest matching log. Represent timeouts or unusable responses with an empty skill and null target so they count as misses. Duplicate, missing and foreign IDs invalidate a submission.

## Verification evidence

- Local checks passed with `pnpm lint` and all 4,995 tests. [Regression tests](../apps/run-bot/src/decision-set.test.ts) reject case swaps in all seven categories, a stale threat, missing observations, overlapping actors or seeds, modified files and incomplete predictions.
- Rebuilding from all 12 captures in a different directory order produced identical files. A second audit counted 168 distinct input records, 36 non-overlapping participants and 84 complete pairs. SHA-256 hashes cover the data, answer keys and rendered requests. Tests pin the manifest. The freezer refuses to overwrite an existing version.
- **Development only** — Scripted offline transports exercised all 42 cases through each of the Jev and OpenAI adapters. The reference predictions scored 42/42. Always waiting scored 3/42 and missed all three urgent cases. Continuing the three active digs required no inference. These are checks of the evaluation machinery.
- **M3 collection** — No provider calls were made and no model was scored on comparison or final inputs. M3 adds an offline dataset and tools without changing live inference or bot behaviour. Paid comparisons and live validation belong to M4 and M5.
- Discarded pilots exposed a wrong viewing direction, an occluded replacement log and a dying mob still visible after reset. A failed collection also exposed a bouncing drop. The runner now waits for the scene to clear and uses real item recovery when necessary. Only complete, checked groups were frozen.

[M4](model-comparison.md) subsequently used the 42 development cases and ranked candidates on the 56 comparison cases. Reserve the remaining 70 for one locked evaluation.

## Recollecting into a separate directory

Use the repository's local Minecraft image and `familiar-world` volume. The [world launcher](../apps/run-bot/scripts/staged-world.mjs) mounts the volume read-only. After `pnpm build`, run the collector with the seeds from the manifest. Each invocation prints a temporary directory on its first line.

```sh
node --experimental-strip-types apps/run-bot/scripts/decision-worlds.mjs 531079 682422 174365
node --experimental-strip-types apps/run-bot/scripts/decision-worlds.mjs 612813 705184 926381 275768
node --experimental-strip-types apps/run-bot/scripts/decision-worlds.mjs 851306 476023 723801 198452 394587
pnpm --silent decisions freeze /tmp/familiar-recollected "$DEV_DIR" "$COMPARISON_DIR" "$FINAL_DIR"
pnpm --silent decisions verify /tmp/familiar-recollected
```

Use the three printed directories for the directory variables. Live recapture can change entity IDs, observation timing and distances. The frozen files are the reproducible benchmark. Reusing these seeds cannot create a new independent holdout.
