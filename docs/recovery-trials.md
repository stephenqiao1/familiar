# Finishing a partially filled order

22 December 2026 · [Roadmap](roadmap.md) · [Original trials](material-trials.md) · [16 local checks](recovery-trials.csv)

**Recommendation** — When a character needs one more log, let it finish a safe, worthwhile pickup before searching for another tree. Verify the result in inventory. Reconsider when the drop disappears, another source becomes cheaper, the need changes or something more urgent intervenes.

## Why the bots walked away

A hard-to-reach drop was one possible explanation. The earlier logs also showed the bot choosing to leave after its own local checks had proposed collection.

| Seed | Evidence from the unfinished order |
|---|---|
| 32904 | At 15.0–16.9 seconds a continuing search beat five proposals to collect spruce. |
| 32905 | At 14.8–15.7 seconds the search won three more times. In both worlds, the recorded bonus for sticking with the search decided the first conflict. |
| 32907 | At 17.9 and 19.2 seconds a movement cue interrupted collection to approach a spruce block. The bot already had two logs. |
| 32910 | At 13.2 seconds a cue interrupted harvest to walk toward the same tree. At 14.1 seconds it beat a pickup proposal. |

A proposal indicates a perceived item and a plausible place to stand. The old traces lack the drop positions and complete terrain needed to prove that every route would succeed.

## Research and design

- [Voyager](https://arxiv.org/abs/2305.16291) uses Minecraft execution feedback and verification to improve skills. [Inner Monologue](https://arxiv.org/abs/2207.05608) investigates how observed success and scene changes help embodied agents recover. Familiar can check the remaining quantity directly in inventory without another model call.
- [SayCan](https://arxiv.org/abs/2204.01691) combines task relevance with the agent's ability to execute a skill. Familiar already compares the effort of collecting a drop with harvesting a replacement. The missing step was carrying that decision through action selection.
- [Nav2 contextual recovery](https://docs.nav2.org/jazzy/getting_started/nav2_behavior_trees/detailed_behavior_tree_walkthrough/detailed_behavior_tree_walkthrough/) tries a local remedy before broader replanning. Familiar retains its existing 3.5-second budget per item, one correction, inventory check and five-second cooldown for an unchanged missed stack. These limits come from Familiar.
- [τ-bench](https://arxiv.org/abs/2406.12045) evaluates final state and repeated reliability. Here the outcome is the server inventory after each attempt. A successful movement alone does not fill an order.

The [follow-up policy](../packages/minecraft-brain/src/work.ts) now supports an ongoing targeted pickup while the same item still wins the local comparison. In [selection](../apps/run-bot/src/brain.ts), a surviving pickup proposal reduces the competing search, approach or harvest score to zero for the same needed material. Unrelated work, urgent reactions and social actions remain eligible. An advancing planned harvest can ignore a redundant cue for a visible matching block on firm ground near a distant cliff. Immediate hazards still release that protection. There is no new planner, retry loop or model prompt.

## Checks and limitations

**Offline replay.** Across all 20 prior runs, 74 ticks included an explicit pickup proposal from the local demand policy. With recorded proposals held fixed, the previous selector chose pickup on 27 ticks and the updated selector on 69. The 42 changes came from 25 movement choices, ten searches and seven ticks without a selected skill. All eight search conflicts on 32904 and 32905 switched to pickup. Repeated ticks represent overlapping opportunities. The baseline replay matched the recorded main action and target on 66/74 ticks. It used the recorded stay bonus, a fresh scorebook and no live world checks. This replay tests selection in isolation.

**Local Minecraft Java 1.21.11.** Both builds started with three logs and a four-log requirement. The previous build ran first on 32904 and 32910. The updated build ran first on 32905 and 32907. The tests used scripted competitors and the real inventory, movement, pickup, local demand and selection code. No paid services were used.

| Check | Previous | Updated |
|---|---:|---:|
| Natural terrain, chose pickup when offered | 0/3 | 3/3 |
| Natural terrain, held four logs afterward | 1/4 | 4/4 |
| Platform with repeated competing cues, held four logs afterward | 0/4 | 4/4 |
| Server inventory agreed with client | 8/8 | 8/8 |

On regenerated terrain at the original trunk sites, a loose log was placed 3–4 blocks away. One decision pitted pickup against a continuing search with a 0.145 persistence bonus. The selected skill ran for up to five seconds. The previous bot walked over the item while searching on 32904. Neither build offered pickup on 32907, where the updated bot happened to collect the log while searching. Only the three deliberate pickups count as evidence of the new choice.

The platform check started collection five blocks from the log. Every 180 ms, a movement cue and harvest proposal for a second spruce source eight blocks in the opposite direction competed with collection. The harness interrupted the skill if another action won. The old selector chose movement on the first vote in all four runs. The updated selector continued on all 16 votes. These four repeats used the same layout. Every local check began and ended at 20 HP. A final speech and displacement safeguard for renewing pickups was added after the world checks and tested locally in code.

**Next test.** Run paired autonomous orders with both inference guards in shadow mode. Include a blocked drop, another player taking the item, an expired order and a safely reachable alternative. Record inventory gains, time and model usage from first partial pickup to completion or deadline. The local results establish neither autonomous completion rates nor cost savings.
