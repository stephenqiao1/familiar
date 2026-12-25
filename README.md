# Familiar

[Roadmap and progress tracker](docs/roadmap.md) · [Model shortlist](docs/model-shortlist.md) · [Brain architecture](docs/brain.md) · [Simulation findings](docs/findings.md)

## Setup

```sh
pnpm install
```

The default live hybrid needs only `OPENAI_API_KEY` in `.env`. Jev and Claude use their own keys when selected.

```env
OPENAI_API_KEY=...
# Optional for --engine jev
# TYPESAFE_API_KEY=...
# Optional for --planner claude
# ANTHROPIC_API_KEY=...
```

## All-in-One (Docker + Broadcast + Alpha & Beta)

```sh
pnpm live
pnpm live -- --reset
```

`pnpm live` defaults to **local reactions and GPT-6 Luna planning**. The bot handles emergencies and ongoing work locally. The planner runs in the background on events and periodic checks. This path makes no Jev calls. See [hybrid routing](docs/hybrid-routing.md) and [the gameplay comparison](docs/gameplay.md).

Use `pnpm live -- --planner-budget 10:5:1` to cap the default planner at ten requests across the launch, five per bot and one in flight. To use the Jev fast engine as well, run `pnpm live -- --engine jev --fast-budget 200:100:2 --planner-budget 10:5:1`. This allows 200 Jev calls and ten planner calls across the launch, with half available to each bot. At most two fast calls and one planner call can run at once. Both limits are optional. See [shared budgets and burst tests](docs/shared-budgets.md).

Add `--shared-inference` to share the OpenAI worker and, when selected, the Jev worker across bots. Set parallelism above one to allow batching. Each bot still sends its own provider request and spends one permit per grant. See [worker isolation and trial results](docs/shared-inference.md).

Add `--group-pacing` to slow decisions for distant and idle groups. A visitor, danger or a near deadline restores normal timing. The safety monitor and ongoing skills keep running. See [group timing and verification](docs/group-pacing.md).

## Docker (Server + Camera)

```sh
pnpm docker:up
pnpm docker:reset
pnpm docker:status
pnpm docker:stop
pnpm docker:stop -- --all
```

## Broadcast (`http://localhost:4321`)

```sh
pnpm broadcast
```

## Bots

Set a character's [traits](docs/character-traits.md) by name in [bots.json](bots.json). For example, `"Alpha": { "traits": { "bravery": 0.8, "patience": 0.6 } }` makes Alpha tolerate closer threats and start a little more patient. Existing region settings still work and override matching trait values.

```sh
pnpm start -- --host localhost --port 25565 --name Alpha --engine local --planner openai
pnpm start -- --host localhost --port 25565 --name Beta  --engine jev --planner claude
```

## Keeping resources during staged runs

Set `FAMILIAR_KEEP=8:log` to give each staged bot a standing inventory reserve. This accepts one positive count and an item or family. For example, `8:oak_log` requires oak while `8:log` counts mixed species. Omit the setting to run without a reserve.

Use `FAMILIAR_ORDER=12:log` for a one-time stock target. It expires when the bot first holds twelve logs. With both settings, spending back to nine leaves the eight-log reserve satisfied.

The planner proposes an outcome. [Local checks](packages/minecraft-brain/src/demand.ts) determine the materials for the next known recipe or building frame and outstanding deliveries. With nine logs held and eight reserved, a chest requiring two logs justifies gathering one. A planner request for twelve alone adds no demand. [Controlled world checks](docs/work-trials.md#resource-demand-checks) cover cancellation, pickup and replenishment.

The reserve lasts for the session across plan changes. Crafting, tinkering, staged construction and common inventory transfers check it locally. A starving bot may still eat. The planner receives the current shortfall, and automatic harvesting considers it when choosing a resource. The reserve cannot prevent losses from death or outside actions.

## Performance and replay

For [matched Minecraft trials](docs/region-trials.md), the bot's `--regions` flag lists the mechanisms to keep. Omit the flag for a full control. The comparison script tests one omission at a time in solo and three-bot worlds using local Echo decisions.

Run `pnpm benchmark` offline. It compares two histories over identical decisions, checks behaviour after reload and times memory queries. Supply one or more JSONL files from the same session to include observed latency, skill outcomes, provider usage and bytes per bot-hour.

```sh
pnpm benchmark
pnpm benchmark logs/alpha-2026-12-14T13-39-50.466Z.jsonl
```

The benchmark groups planner usage under `byMenu` for first, unchanged (`stable`), changed and unclassified (`other`) ability lists. A batch may include retries. A batch with reads means the provider reported cached tokens on at least one call. Older full logs use the recorded ability list when available.

Remote action requests keep immediate hazards, visible targets and short social observations. Learned routines with the same success condition normally contribute two alternatives plus any running, planned or prepared skills. Failure or a stuck step reopens the search. The action question has a 255-option limit. Local simulation and diagnostics retain the full state.

A quiet approach to a specific block can omit the fast decision when the motor proposal confirms the planned action. Other regions still run. Two experimental checks extend this to named searches (`FAMILIAR_SEARCH_DECISIONS`) and harvesting or pickup (`FAMILIAR_MATERIAL_DECISIONS`). Each defaults to `shadow`, which records eligibility while keeping the call. Use `skip` to omit eligible calls or `off` to disable that extension. `FAMILIAR_SKIP_COMMITTED=0` disables all three checks.

The experimental checks accept either a matching plan and motor vote or a live action serving verified, unmet demand. The initiating region does not matter. The bot must make progress toward the same waypoint, block or drop, or be digging within the expected duration. A sighting during search, a competing priority, changed demand or inventory, speech, a sound, a nearby player, danger or an unexplained change restores the call. A confirmed block change is expected only for that specific event. The bot checks in at least every two seconds while using either extension. Both modes check eligibility after local votes and before fast inference. The [matched comparison](docs/commitment-validation.md) recorded bypasses during harvesting and pickup only.

After building, run `node apps/run-bot/scripts/commitment-audit.ts <full-log.jsonl>` separately for each mode. During named searches, `searchCandidates / searchCalls` gives the share of traced fast calls eligible in shadow mode. `searchSwitches` counts changed actions on those calls. `searchCandidatesWithoutCall` counts matches that already avoided inference, for example when only rest was available. In skip mode, `searchSkips / searchTicks` gives the share of search ticks bypassing the fast region. Use provider counts to compare actual requests. `committedSkips` also includes other skills. The `harvest` and `collect_drops` sections report the same measures separately. Their `skips` counts exclude calls already bypassed by the original position check. The `commitment` counts group calls by the first failed check or the evidence that qualified a shadow candidate. Older logs lack this field. Use `withoutGoal`, `matchingStep` and `matchingMotorAndStep` to diagnose how often recorded calls have plan support. Goals are logged at the end of the tick and can change during a decision.

For one continuous material order per trace, run `node apps/run-bot/scripts/order-audit.ts 12:spruce_log <full-log.jsonl>`. It measures delivery proposals, resumed inventory gains, immediate harvest restarts and failed replacements through completion or the last observation. Confirm actual receipts from pickup events and inventories as in the [longer order trials](docs/order-comparison.md).

Run `node apps/run-bot/scripts/habit-audit.ts spruce_log <full-log.jsonl>` to count independent habit starts, outcomes and subsequent inventory gains. The [habit trials](docs/habit-trials.md) explain the difference between winning a vote and starting useful work without an engine call.

Normal runs write compact logs. Set `FAMILIAR_TRACE_BOTS=Alpha,Beta` before launching to retain full traces for those bots, or use `FAMILIAR_TRACE_BOTS='*'` for all bots. Manual sessions and the live neuro check keep full traces. Replay commands require full logs. Compact logs still include world state and can contain chat.

`pnpm live` records the revision, track, requested population, configured models and initial history counts. The world seed is known only when supplied for a new world. Each bot samples its own cumulative CPU time and peak memory every 30 seconds. Missing data from older runs stays unknown.

Remote clients pause independently per bot after a failure. Credit and authentication failures pause for five minutes. Other failures start at two seconds and double up to one minute. One recovery request is allowed at a time. Local regions keep running.

## Test

```sh
pnpm lint
pnpm test
```
