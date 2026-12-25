# Live hybrid routing

**24 December 2026** — `pnpm live` now uses local action selection and GPT-6 Luna for background planning. The only required model credential for this configuration is `OPENAI_API_KEY`. The [per-run results](hybrid-routing.csv) cover a short reserve task. [M5 gameplay](gameplay.md) tests the longer sequence of crafting, delivery, escape and recovery.

## How it works

- The [launcher](../scripts/live.mjs) selects `--engine local --planner openai`. The [brain](../apps/run-bot/src/brain.ts) keeps reflexes, habits, obligations, learned routines and motor control. It omits the fast model and its observation view. With shared inference only the OpenAI worker is needed.
- Hard reflexes use the current observation before another planning request can start. For example, an unarmed character can [flee a reachable hostile](../packages/minecraft-brain/src/reflexes.ts) within four blocks. The defence controller still handles cornered and armed cases.
- The [execution loop](../apps/run-bot/src/loop-mode.ts) checks whether a live dig still serves outstanding demand, is progressing undisturbed and has no pending social obligation. Routine planner checks can wait during that work. An urgent event can still wake planning. Existing requests can finish in the background.
- The [planner](../packages/engine-openai/src/openai-planner.ts) uses `gpt-6-luna` with reasoning effort `none` by default. It can propose plans on events and periodic checks. Existing local checks still control feasibility and spending from reserves.

To use Jev for fast choices, run `pnpm live -- --engine jev`. The previous comparison setup also sets `FAMILIAR_OPENAI_MODEL=gpt-4.1-mini`. Explicit engine, planner and model settings retain precedence. The low-level `pnpm start` command still defaults to scripted Echo. Pass `--engine local --planner openai` to select the hybrid there.

The [M4 replay](model-comparison.md) routed individual choice questions. In Minecraft the planner gives the bot a plan and local controllers select actions over many ticks. The Jev + Luna control holds the planner model fixed while changing the fast engine. It does not ask Luna to rank every tick.

## What changed after the first comparison

All three hybrid runs opened by looking away from the wood. A background scan counted as a rival need and also received priority as a body request. Together those effects lowered the urgency of collecting the last log from 0.50 to about 0.32, below the glance at 0.35.

The [attention controller](../packages/region-brainstem/src/colliculus-region.ts) now marks only idle scans as incidental. They can still win a vote when the character is free. They no longer reduce the priority of other work. A look prompted by a real arrival still competes normally. The retest applied this change to all three configurations.

## Controlled local checks

With local control and a **scripted Echo planner**, each of the three worlds reached and kept eight spruce logs before and after the change. All three corrected runs started harvesting immediately. Median launch to first observation of eight logs fell from 4.592 to 3.059 seconds. Health stayed at 20 and there were no deaths, errors or paid requests.

In a separate controlled world on seed 43504, an unarmed bot with resistance saw a stationary husk three blocks away. It targeted the husk with `flee` on the first observation and all three ticks in range. This checks reaction selection only. Tests also covered air, fire, which threats qualify, interruptions and resuming planning. The repository passed type checking and 5,016 tests. A launcher smoke test checked the default, shared routing and an explicit Jev and mini override.

## Paid autonomous comparison

Each round rotated three configurations across Minecraft seeds 43501–43503. Every run used one staged character with a fresh history, seven spruce logs, an iron axe, a floor of eight and five available logs two to four blocks ahead. The arena was reset between configurations. The retest reused the seeds. Each run observed 24 seconds after readiness, compared with 10 seconds for scripted runs.

All 18 runs collected the missing log and kept at least eight on every subsequent observation and in the final server inventory. All maintained 20 health with no deaths or recorded errors. The arenas had daylight and no natural mob spawns.

| Round | Configuration | Median to eight | Jev calls | OpenAI calls | Est. fees for three runs | Scaled $/bot-hour |
|---|---|---:|---:|---:|---:|---:|
| Initial | Jev + GPT-4.1 mini | 3.144 s | 82 | 15 | $0.020650 | 0.991 |
| Initial | Jev + Luna | 3.248 s | 108 | 10 | $0.008352 | 0.401 |
| Initial | Local + Luna | 4.564 s | 0 | 9 | $0.001772 | 0.085 |
| Retest | Jev + GPT-4.1 mini | 3.355 s | 101 | 13 | $0.017407 | 0.836 |
| Retest | Jev + Luna | 3.642 s | 131 | 9 | $0.008388 | 0.403 |
| Retest | **Local + Luna** | **3.461 s** | **0** | **6** | **$0.001003** | **0.048** |

Time starts at bot launch and ends at the first observation of eight logs. Cost covers all requests, including corrections and three requests started while settling outstanding calls after the outcome deadline. The hourly figure scales each group's estimated fees by its combined launch-to-deadline time. These short, startup-heavy runs cannot predict a sustained hourly budget. Fees use [the recorded rates](model-shortlist.md) and reported token and cache usage. They exclude local compute and hosting.

- **Completion.** After the fix the hybrid opened with harvesting on every seed. Its median improved by 1.103 seconds. In the retest it finished 0.181 seconds ahead of Jev + Luna and 0.106 seconds behind Jev + mini by median. Three matched seeds give limited precision.
- **Cost.** All 422 Jev and 62 OpenAI calls reconciled to usage records. Estimated cost across both rounds was $0.05757. The hybrid retest cost 88.0% less than Jev + Luna. Jev accounted for $0.006825 of the $0.007385 difference. Planner frequency, outputs and cache traffic also varied. After a correction the local plan evaluator still flagged four plans with mini, two with Jev + Luna and zero with the hybrid in the retest.
- **What this verifies.** Local control restored the reserve before the first Luna plan arrived in every hybrid retest. Those plans arrived 6.425–6.899 seconds after launch, based on the earlier seven-log observation. Each bot began a single exploration action and held exactly eight logs through the deadline. This verifies the local response and reserve floor. It leaves open whether delayed plans reliably adapt to changed needs, whether exploration pays off, and how Luna handles deliveries, recovery and danger over longer sessions.

## Reproduction

After building with `pnpm lint`, run the [trial harness](../apps/run-bot/scripts/planner-trials.mjs) with Docker and the Familiar Minecraft server volume available. It creates disposable worlds. Set `run` to the temporary results directory printed on the first line. The audit reads its existing traces without calling a model.

```sh
node --experimental-strip-types apps/run-bot/scripts/planner-trials.mjs --hybrid
node --experimental-strip-types apps/run-bot/scripts/planner-trials.mjs --hybrid --audit "$run"
```

Adding `--paid` to the first command starts nine billable runs. Each is limited to 90 seconds, 240 Jev and eight OpenAI attempts. Both paid rounds used trial data only. These short trials did not use the [70 final cases](decision-set.md).
