# Harvesting and collection decisions

22 December 2026 · [Roadmap](roadmap.md) · [Measurements for 20 launches](material-trials.csv) · [Earlier search trials](search-validation.md)

**Keep both experimental guards in shadow mode.** The material guard found zero eligible calls in ten autonomous shadow runs and bypassed zero in ten skip runs. The two groups followed different routes. These results give no evidence of savings from the guard.

| Through four spruce logs or 90 seconds | Shadow | Skip |
|---|---:|---:|
| Orders completed | 9/10 | 7/10 |
| Median time among successes | 12.86 s | 9.21 s |
| Median with timeouts at 90 s | 13.74 s | 15.13 s |
| Jev requests | 468 | 752 |
| Jev input tokens | 602,909 | 1,089,308 |
| Estimated fast cost | $0.02532 | $0.04575 |
| Damage / deaths | 0 / 0 | 0 / 0 |

The skip group cost 80.7% more and completed two fewer orders. It met the speed criterion among successes, with three timeouts excluded versus one. The rollout requires at least 5% lower fast cost, no loss of completions, at most 5% slower median successful time and no missed critical events. One run per mode per world cannot separate model and environment variability. Four pairs used fewer fast tokens in the skip group.

## Why so few opportunities qualified

The [guard](../apps/run-bot/src/commitment.ts) needs a matching active plan step and local motor proposal. It checks progress toward a live block or pickup position, or confirms that the bot is still digging the same block within the expected duration. A new leg, changed inventory or demand, safety event, nearby player, speech, pending obligation or two seconds since the last fast decision restores inference. The existing position check runs independently in both modes and took precedence on qualifying approaches.

| [Full trace audit](../apps/run-bot/scripts/commitment-audit.ts) | Fast calls | No recorded goal | Matching step | Matching step and motor | New candidates / skips |
|---|---:|---:|---:|---:|---:|
| Shadow harvest | 214 | 161 | 33 | 27 | 0 / 0 |
| Shadow collection | 29 | 13 | 0 | 0 | 0 / 0 |
| Skip harvest | 207 | 152 | 36 | 28 | 0 / 0 |
| Skip collection | 23 | 15 | 0 | 0 | 0 / 0 |

Of 243 shadow calls during these skills, 174 had no goal recorded at tick end. An inventory reserve can motivate work without an explicit plan. Only 27 calls had both a matching step and motor vote. End-of-tick records cannot identify every veto during a decision. Shadow checks liveness after the model returns, so short digs can finish before the check. Skip mode checks before calling the model. The older position check accounted for 11 omissions in shadow and eight in skip across all skills. Named search skipping remained in shadow throughout.

**Offline check of a looser rule.** In shadow logs, 39 calls occurred on consecutive quiet harvest ticks with no recorded goal, unchanged target, stable inventory and demand, and a spruce shortage. Two produced a different skill or explicit target. Requiring a visible spruce block at the exact target and a distance gain of 0.2–8 blocks left ten calls, zero switches and 11,223 input tokens, just 1.86% of scored fast tokens. This retrospective filter excluded prior main skill events, danger, social cues and bodily changes. It matched one Jev request between consecutive tick starts. It cannot establish how the next action would change after a bypass.

## Where time went

| Seed | Mode | First reached final count | Mined spruce | Picked up spruce | Held | Ticks moving to a target or searching in final 30 s |
|---|---|---:|---:|---:|---:|---:|
| 32904 | Skip | 15.0 s | 4 | 3 | 3 | 64/66 |
| 32905 | Skip | 14.8 s | 4 | 3 | 3 | 76/82 |
| 32907 | Shadow | 16.9 s | 8 | 2 | 2 | 65/66 |
| 32910 | Skip | 14.6 s | 3 | 3 | 3 | 57/65 |

The four timeouts accounted for 1,123,996 of 1,692,217 scored fast tokens (66.4%). The last column counts `go_to` and `look_for`. The first three had no visible spruce blocks in that window. The fourth still saw spruce on 25 ticks. Server counters include any loose logs collected, so they cannot identify an individual lost drop. Next, replay the first unsatisfied pickup in these worlds. Record whether the bot can still reach a dropped item or a known alternative and why it starts searching again. Compare completion and calls over the same remaining quota before broadening the guard.

## Controlled multiplayer checks

Two local Minecraft clients ran four sequences on a level platform, one per mode and skill. Each began with a quiet verified approach. Shadow recorded a candidate and skip omitted the fast decision in each skill. A nearby player appeared, called for food and became the recipient of an injected promise. All 12 event ticks invoked the local engine. The delivery won on the first tick after the promise in all four sequences. The peer heard the scripted reply and received bread each time, once automatically and three times using collection.

The harness used a fixed motor vote, a local counting engine and the production delivery proposal. It cleared the promise after confirming receipt. The player remained nearby during the later events. These trials verify interruption and transfer mechanics under overlapping cues. Independent event checks use [automated tests](../apps/run-bot/src/commitment.test.ts). Autonomous interpretation of speech and promise formation remain untested here.

## Protocol and accounting

- Minecraft Java 1.21.11, fresh seeds 32901–32910, two copies of each snapshot. Eight natural sites and two raised stone platforms spanned seven biomes. Each site had two or three placed four-block spruce trunks, the nearest 10–12.1 horizontal blocks away. Five sites also had two loose spruce logs. Clear dawn, easy difficulty, full health, eight bread, one iron axe and no starting logs.
- Each fresh stage 3 bot received the same community order and four-log spruce reserve. It chose its own actions. Five pairs began in each mode, with up to three worlds running concurrently. Only `FAMILIAR_MATERIAL_DECISIONS` varied between paired policies. No personal histories were loaded.
- Time starts at process launch. Score the first observation with at least four spruce logs or the deadline. All 20 server inventory checks agreed with the final scored count. Trace counts include the final tick. Cost includes Jev requests started strictly before the cutoff, including failures to finish the order. All scored requests reported usage. Apply the [previous trial rate](search-trials.md) of $0.042 per million input tokens for Jev 1.14.0.
- The entire processes sent 1,238 Jev and 58 OpenAI planner requests. The maximum per run was 217 and six, within caps of 240 and eight. All Jev requests succeeded. Eleven planner requests ended in errors without usage. Full-process cost estimates are incomplete. The planner was GPT-4.1 mini, estimated at $0.40 per million input tokens, $0.10 cached and $1.60 output.
- In the CSV, `order` gives launch order in each pair, `loose` is the initial loose quantity and `distance` is distance to the nearest placed trunk. `fast`, `tokens` and `fastUSD` use the scoring cutoff. `allFast`, `allFastIn`, `planner` and `allUSD` cover the full process and omit missing usage. `oldSkip` counts existing position omissions. Server mining and pickup counters cover the full run.
