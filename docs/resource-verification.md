# Task 17 · Resource recovery and project outcomes

23 December 2026. The Minecraft checks below verify recovery, receipt and construction progress in specific situations. The broader productivity result is mixed. A character can reach an inventory target and later spend the supplies or lose them on death.

Earlier checks covered [project demand](work-trials.md#resource-demand-checks), [terrain and memory](exploration-trials.md), [recovery versus replacement](pickup-trials.md), [material timeouts](material-trials.md#where-time-went), [local recovery](recovery-trials.md), [autonomous recovery](recovery-comparison.md), [retargeting](continuation-comparison.md) and [species priority](commitment-validation.md).

## Recovery on seed 38208

Recreated the [long-order site](order-comparison.md) in a disposable Java 1.21.11 world. Start at the depleted southern tree near (−3296, 67, −3893), with an iron axe, eight bread and four of twelve spruce logs. Remove that four-block trunk and clear loose items. The other four trunks remain. Check the first observation for zero spruce blocks, then measure from that observation to the first inventory with twelve. Verify the ending count on the server.

| Controller | Logs at start → end | Seconds to 12 | Minimum health |
|---|---:|---:|---:|
| Earlier local policy, idle engine | 4 → 4 | None in 13.5 s of observations | 20 |
| Final local policy, idle engine | 4 → 12 | 16.4 | 20 |
| Local Llama 3.2, first final run | 4 → 12 | 17.9 | 20 |
| Local Llama 3.2, second final run | 4 → 12 | 18.5 | 20 |

The idle engine always proposes rest. The Llama adapter chose from the live menus using the compact observation and an order to keep twelve spruce logs. Both used the local planner and a verified stock target. No routes or pickup decisions were supplied. These are repetitions at one site. They do not reproduce the original hosted planner or its delivery trigger. A separate fresh start from the centre collected all twelve in 21.1 seconds during route testing.

- [Acquisition](../packages/minecraft/src/skills/harvest.ts) tries a reachable pickup or replacement first. With no local supply, only known direct sources compatible with the carried tool qualify for [follow-up search](../packages/minecraft-brain/src/work.ts). The normal route, safety and search budget checks still apply.
- Early attempts got eight and walked away from the patch. [Route ranking](../packages/minecraft-brain/src/map-routes.ts) now considers the trip back to camp and the last matching harvest for at most a minute within two sight radii. A competing return trip repeatedly interrupted one 60-second local model run at eight. New searches wait for active work to finish. A moving search for the same outstanding request receives the ordinary active-work weight.
- One replay stopped at seven while standing on the last visible log. [Search](../packages/minecraft/src/skills/look-for.ts) now allows movement off a needed supporting block before attempting to harvest it. In an isolated test the bot started directly on a spruce log above solid stone, stepped clear, mined it and collected it with full health.

## Two real clients on seed 39403

Used a flat stone platform at y=205 with a fresh stage 3 bot and a controlled Mineflayer partner. Trust was preset. The idle control supplied no gathering decisions. These are controlled interactions, including scripted partner actions, rather than two independently planning citizens.

| Situation | What the server and trace showed |
|---|---|
| Glass around a dropped spruce log | The bot harvested a separate trunk nine blocks away. The enclosed drop remained. |
| Partner took the drop | The bot began collection. The partner moved onto the item before the bot arrived. The partner kept one and the bot harvested another. |
| Drop four blocks below a cliff | The bot deferred at the edge. The fixture restored a safe lip at tick 5. At tick 6 the bot started harvesting on the safe side, kept one and left the low drop alone. |
| One reserved log and one promised log | The bot gathered two and resumed delivery. Server inventories showed one each and the commitment was saved as kept. |
| Partner pointed to an oak log with a lit fire also present | The local Llama bot harvested the indicated log and carried one oak. The partner repeated the invitation once when the gesture was missed. |
| Partner invited the bot to the fire with oak also present | The local Llama bot finished the exact hearth action at (0, 206, 8). Server position was about (0.5, 206, 5.3), within three blocks. |

All six checks retained 20 health. The last two also passed with the idle engine. Earlier unobserved gestures sometimes left the bot waiting. A new request with a visible gesture can resolve the ambiguity. No credit is given for looking at a block, for a vanished item or for a throw alone.

[Perception](../packages/minecraft/src/encode/encode-state.ts) keeps the pointing target from the original observation. [Joint work](../packages/minecraft-brain/src/work.ts) requires a present partner, a grounded target and a compatible runnable skill. [Continuation](../apps/run-bot/src/ongoing-work.ts) protects the short gap between a confirmed break and pickup from rest and repeated glances. A new warning can still interrupt. The original donor tried to pick up its own throw. [Gift tracking](../packages/minecraft/src/skills/social.ts) now excludes that drop and pauses the associated demand until receipt, theft or timeout. The recipient ran the pickup skill in the successful handoff.

## Plains construction on seed 31472

Recreated the [plains stall](autonomous-trials.md) near (29, 63, −38). The older builder placed nothing for 38 seconds and logged a placement after cancellation. With water in the first foundation cell at (31, 62, −36), instrumentation showed a 150-second dig estimate. This reproduces a cause of the stall. The historical trace did not identify the block being dug.

[Construction](../tracks/staged/src/stages/stage3-neolithic/architecture.ts) displaces water directly, checks diggability and successful clearance, limits excavation time and respects cancellation through aiming. In the final wet check it placed eight blocks in 14.8 seconds and the server confirmed an acacia log at the water cell. The dry check placed eight. With eight logs reserved and sixteen planks supplied it placed sixteen and retained all eight logs. These are completed construction passes. The eight-block pass still had 137 missing placements in the building plan.

## Autonomous comparison

The [per-run results](resource-verification.csv) include both [historical series](work-trials.md#results) and six new runs. Three matched seeds, the same launch sites, iron axe, eight bread, learned timber routine, eight-log reserve and order for eight logs plus four sticks. Fresh histories, one bot, 180 seconds from launch. Repeats started from saved world copies. The new trials used Jev and OpenAI with the earlier search settings. Every run stayed within the approved limits of 500 Jev and 15 OpenAI calls. Across six runs, 2,546 Jev and 53 OpenAI calls succeeded. The repeat on 31521 reached the Jev cap and two further attempts were blocked locally.

| Three runs per series | Ever held both | Held both at deadline | Combined seconds holding both | Pickup starts | Gain / no gain / unknown | Finished plans | Deaths |
|---|---:|---:|---:|---:|---:|---:|---:|
| Historical before | 3/3 | 3/3 | 287.6 | 8 | 4 / 4 / 0 | 13 | 0 |
| Historical after | 3/3 | 2/3 | 291.1 | 40 | 8 / 32 / 0 | 16 | 0 |
| Revised | 3/3 | 2/3 | 354.3 | 17 | 7 / 10 / 0 | 4 | 1 |
| Repeat | 3/3 | 2/3 | 290.6 | 24 | 13 / 10 / 1 | 5 | 0 |

Run `node apps/run-bot/scripts/project-audit.ts <run-directory> ...` locally with each launch timestamp in seconds in `start` and one trace in `logs/`. The [reader](../apps/run-bot/scripts/project-audit.ts) reproduced all six historical first-hit times, holding times and final counts. The CSV also includes series names, metered network requests and server deaths. Private traces and prompts stay local.

- A pickup is a main collect_drops start paired with its terminal event. Compare inventory immediately before launch to the first observation at or after termination within the deadline. Any increase counts, including incidental gains. No observed increase is a proxy for fruitless work. One attempt lacked an ending sample. Internal harvesting pickups are excluded.
- A finished plan is one distinct nonempty prefrontal plan whose step counter reached the end. This is a process measure. The concrete project was holding the two requested quantities. Other output is tracked separately. Three new runs crafted tables according to the server and one crafted three wooden tools. The CSV lists selected products observed in inventory, which can miss items placed immediately. No single-bot delivery was observed.
- All six new bots reached both targets. On 31523 a creeper killed one bot after success. The repeat spent sticks on tools and finished one short. It also started 49 direct harvest actions at or above the log floor, frequently alternating with idle. Their target was omitted. The traces cannot establish which block each restart intended.
- Of ten recorded planner refusals for no outstanding requirements, only one was followed within the trial by a new nonempty plan. That plan included a torch, with no verified torch output. Several refusals can occur in the same stalled interval. Finding useful new work after a refusal remains a separate planning problem.
- Both new series recorded ten pickups without an observed gain versus 32 in the prior updated series and four in the original. The repeat added a longer delay for repeated failures on the same stationary item. The final support-block, handoff and moving-search refinements were tested locally after the hosted runs. This sample cannot isolate their effects or establish higher overall productivity or lower inference cost.
