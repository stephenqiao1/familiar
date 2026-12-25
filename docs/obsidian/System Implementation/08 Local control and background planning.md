---
tags:
  - familiar/implementation
---

# Local control and background planning

[[Start Here]] · System Implementation 8/9 · [[Familiar Atlas.canvas|Visual atlas]]

![Local action continues while a plan is pending](Figures/familiar-I8.svg)

> [!question]- If the planner has a slow reply, which path can still act?
> The local controller can respond to danger and continue valid work. A new plan is checked against current conditions.

## Trace the default live policy

[The launcher](../../../scripts/live.mjs) and [engine selection](../../../apps/run-bot/src/create-engine.ts) determine which paths exist. The documented `pnpm live` default uses **local action selection plus GPT-6 Luna planning**. Local here means code for needs, safety, obligations and ongoing work. The planner still uses a paid API.

- [Brain assembly](../../../apps/run-bot/src/brain.ts) wires planner wake conditions, trouble reports and checks on proposed abilities. Plans can arrive in the background while the local controller acts.
- [OpenAI planner](../../../packages/engine-openai/src/openai-planner.ts) supplies plans. [Provider backoff](../../../apps/run-bot/src/provider-backoff.ts) spaces recovery attempts after failures. Valid local work and reflexes can continue during an outage.
- Selecting `--engine jev` adds the remote fast decision path. Echo supplies scripted responses for controlled checks. Neither describes the default fast action path.

## Read skip counts correctly

[Commitment checks](../../../apps/run-bot/src/commitment.ts) can avoid a fast call during a verified quiet approach. Named searches and material work have separate experimental controls, `FAMILIAR_SEARCH_DECISIONS` and `FAMILIAR_MATERIAL_DECISIONS`.

| Setting | Meaning |
| --- | --- |
| `shadow` | Default for both extensions. Record eligibility and still ask |
| `skip` | Omit an eligible fast decision |
| `off` | Disable that extension |

Skipping a fast call, delaying a background plan and skipping an unchanged reader are three separate mechanisms. Check which engine is enabled before attributing savings.

[Routing decisions](../../../docs/hybrid-routing.md) · [Current defaults](../../../README.md) · [[02 Signals and region scheduling]]

---

**Same topic** · [[08 When thinking is worth the cost]] · [[08 What the model benchmarks prove]]

**Next in System Implementation** · [[09 Workers, budgets and pacing]]
