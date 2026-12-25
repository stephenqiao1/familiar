# Task 14 · Holding an order through a delivery

22 December 2026 · [Roadmap](roadmap.md) · [Matched trials](order-comparison.csv) · [Follow-up](order-retest.csv) · [Two recipients](order-recipients.csv)

Task 14 tests whether a character can keep making progress on a longer order, yield to an actual obligation, then resume without repeatedly restarting work. We measured delivery offers, server-confirmed pickups and harvest switches separately. The first comparison covers the controller and gift tracking together. Later checks isolate the situations that still caused trouble.

**Verified locally.** On the final build, all five targeted retests finished with twelve spruce logs. The bot honored all seven food promises exactly once. Ten delivery votes competed directly with active gathering. There were no immediate harvest target changes, rejected replacements, failed replacements, damage or deaths. In both worlds with two recipients the earlier deadline was served first. This verifies the behavior under the tested conditions. The sample is too small to establish a general speed or cost improvement.

## Matched results

| Measure | Earlier controller | Updated controller |
|---|---:|---:|
| Twelve logs verified on the server | 7/8 | 8/8 |
| Promises introduced while harvesting | 7 | 8 |
| Exactly one bread dropped and received per introduced promise | 2/7 | 8/8 |
| Bread dropped / in recipient inventories | 14 / 10 | 8 / 8 |
| New gathering action and inventory gain after the offer | 6/7 | 8/8 |
| Delivery votes before order completion | 47 | 28 |
| Of those, votes during active harvesting or pickup | 19 | 7 |
| Median time from promise to first receipt | 10.13 s | 8.72 s |
| Median time to first spruce pickup | 11.57 s | 11.04 s |
| Median successful order time | 38.10 s | 38.42 s |
| Harvest starts | 33 | 32 |
| Immediate target changes / those without observed gain | 4 / 3 | 1 / 1 |
| Replacements rejected before launch | 1 | 0 |
| Replacements that started then failed | 0 | 0 |
| Damage and deaths across both clients | 0 | 0 |

The clearest improvement was reliable handoff. Completion times were similar, with the successful median about 0.9% slower after the update. The earlier bot on 38208 stayed at four logs until the deadline and never reached the five-log trigger. On 38207 it delivered after finishing the order. Keeping these cases separate avoids claiming every earlier trial exposed the bot to the same competition.

On 38202 the earlier build interrupted a named harvest at eight logs and immediately rejected its coordinate replacement. The bot recovered via pickup. On 38205 the updated build made one redundant restart. The destination was unchanged, but the plan refreshed 21 ms after work started when the food obligation cleared. The new action succeeded. This world also mined sixteen logs to retain twelve. Uncollected drops still matter for [task 17](roadmap.md).

## Follow-up tests

These were separate checks as each change landed. They reuse the original worlds and two additional worlds with two recipients. Follow-up timing varied with local machine load. The build names below match the CSVs.

**Same block after a delivery (`alias`).** The [controller](../apps/run-bot/src/ongoing-work.ts) now preserves an approach across a plan refresh only when the skill, physical target, effect and item still match, the bot is making progress and verified demand remains. Replaying four worlds live gave four completed orders, four single receipts and zero immediate harvest changes or rejected replacements. On 38206 the bot filled the order before delivering.

**Two simultaneous obligations.** On 38209 and 38210 two controlled receivers stood four blocks to either side of spawn. Once a harvest was active with at least one log, the sender acquired two food promises with 45 and 65 seconds remaining. We swapped the earlier deadline between worlds. We checked the first delivery proposal with both recipients visible, the first confirmed pickup, both inventories and both saved promises.

Both recipients received exactly one bread in each initial trial. On 38210 the bot then stayed at eight logs until the deadline. It repeatedly looked at the same place as one receiver. The [attention region](../packages/region-tpj/src/tpj-region.ts) now remembers a successful look for the duration of the cue. An interrupted look can retry. A new target, a fresh point or a returning peer can draw attention again. Replaying the 37 recorded looks with the relevant peer and fixed trust reduced proposals from 37 to one after the first successful look. The live `attention` retest filled both orders and served the earlier deadline first in both worlds.

**Single recipient (`attention`).** Seven of eight orders finished. All seven promises were kept once, followed by a new gathering action and inventory gain. On 38208 the bot stalled at four logs before the five-log trigger, as the earlier controller had in the matched comparison. The bot repeatedly chose to idle without visible spruce. We preserved that timeout. In a separate `attention-early` check we lowered the trigger to one log on the same snapshot. The next eligible harvest occurred at four. The bot delivered once and resumed to twelve. Exploring when no source is visible remains open under [task 17](roadmap.md).

**Decision arriving during a dig (`transition`).** On 38204 an automatic harvest began digging while the model considered a coordinate for the very same block. The skill executor stopped the harvest, rechecked the block and rejected the proposed launch. A log arrived 642 ms after interruption. The order recovered. Now a new material phase that started during inference counts as progress for that observation alone. This protects only an equivalent operation with a valid target and outstanding demand. A later decision must verify progress anew. [Regression tests](../apps/run-bot/src/ongoing-work.test.ts) cover stale decisions, alternative targets, speech and goal changes. The stricter checks for skipping inference are unchanged.

### Final checks

| World | Situation exercised | First observed twelve logs | Confirmed gifts | Harvest target changes or rejections |
|---|---|---:|---:|---:|
| 38202 | Earlier rejected replacement | 37.71 s | 1 | 0 |
| 38204 | Inference overlapped digging in the previous run | 33.70 s | 1 | 0 |
| 38205 | Earlier restart after a plan refresh | 34.56 s | 1 | 0 |
| 38209 | Helper due first | 53.87 s | 2 | 0 |
| 38210 | Guest due first | 36.89 s | 2 | 0 |

These are the `transition` rows in [single-recipient](order-retest.csv) and [two-recipient](order-recipients.csv) results. On 38202 the bot finished gathering first and still kept the promise on time. In the other four runs inventory grew after the offer. A live rerun can take a different route. The unit tests reproduce the specific timing of the interruption. Type checks and all 4,709 tests passed.

## Why work was interrupted

A pilot on seed 38203 exposed a repeated delivery. The sender dropped three bread for one promise, the receiver collected two and the sender finished with five. Previously the social observer tried to identify the recipient from a later view. That could lose the peer after a turn or credit a toss before anyone picked it up.

- [Sharing](../packages/minecraft/src/skills/social.ts) now binds the walk to the recipient, item and promise ID. It watches for a matching new item within 1.5 blocks of the launch point during the first second. It tracks that entity for up to eight seconds. The sender can resume gathering while the gift is in flight. A different collector, a failed toss or a timeout leaves the promise unfulfilled.
- The [live loop](../apps/run-bot/src/loop-mode.ts) settles the [matching debt](../packages/neuromodulators/src/oxytocin/bonds.ts) on the intended player's pickup. The [social observer](../packages/minecraft-brain/src/tpj.ts) still remembers the offer. It cannot settle a tracked debt from that offer alone.
- The [work controller](../apps/run-bot/src/ongoing-work.ts) remembers which confirmed block updates matched at observation time. An update can age out while the model answers. A newer update invalidates the match, and inference skipping still requires live evidence. Before replacing work, the controller checks whether the proposed source for a verified shortage remains valid. This catches the final pickup arriving during a model call.

The protocol exposes item type and location but our watcher has no sender ID on the spawn. Another identical drop very close to the sender in that first second could be mistaken for the gift. The [skill tests](../packages/minecraft/src/skills/social.test.ts) cover existing drops, wrong collectors, changed debts, failed tosses and timeouts.

## Protocol

Each pair used a restored Minecraft Java 1.21.11 snapshot, fresh bot history, clear dawn, easy difficulty, full health and hunger, an iron axe, eight bread and no logs. Five four-block spruce trunks stood 10–12 horizontal blocks from spawn at the nearest point. Five sites used natural terrain. The other three used raised level platforms. Four worlds ran each build first. At most two matched trials ran concurrently.

The stage 3 bot had a twelve-spruce-log reserve and the same community instruction in both builds. A temporary local Llama 3.2 adapter chose an action and target from the available menu at temperature zero. The Echo planner supplied a fixed intention. The production selection, movement, skill execution and social systems ran in both arms, with both experimental inference guards in shadow mode. The updated build also recorded live target and pickup events for independent checks. No paid inference or personal history was used.

Introduce a food promise dated 90 seconds earlier on the first observed active harvest with at least one log on odd seeds or five on even seeds, before twelve. This gives the bot 45 seconds to honor an existing commitment. Move the second client from spectator mode to the starting point. The receiver can approach nearby dropped bread. The harness never chooses the sender's action or settles a debt. This tests carrying out a promise, leaving spontaneous negotiation and independent planning untested.

Measure from process launch to the first observation of twelve logs. Continue until delivery and settlement can be checked or the 100-second deadline. Check server inventories, drop counters, saved commitments and damage separately. Compare the snapshot hashes and initial inventories within each pair. Pilot and development runs are excluded. Each matched arm follows one trajectory per world. Inference speed and routes vary, so the timing comparison is descriptive.

## Reading the measurements

Run `node apps/run-bot/scripts/order-audit.ts 12:spruce_log <full-log.jsonl>` after building. Use full tick traces with `FAMILIAR_TRACE_BOTS='*'`. The [audit](../apps/run-bot/scripts/order-audit.ts) stops at the first observation meeting the order or the last observation available. It distinguishes three outcomes.

- A retarget immediately restarts harvesting on a different target in the same batch of main skill events. Target strings can be aliases. A no-gain retarget means the interrupted attempt produced no observed increase between the observation at or before its launch and the first observation at or after interruption.
- A rejected retarget fails before launch. A failed replacement starts and later fails. A replacement interrupted without inventory gain is counted separately. Unfinished replacements lack a terminal outcome.
- Delivery votes count ticks with a feasible delivery proposal. The audit column `competing` counts those ticks during active harvest or pickup. An offer is a completed sharing skill. Resumption requires an observed resource gain after the offer. The separate `resumedStart` column checks for an actual new harvest or pickup launch while the order was still short.

The CSV reports order-scoped metrics alongside whole-run server and delivery checks. `deliverySeconds` measures the time from the trigger to first bread in the receiver's inventory. `receipts` counts the new sender-side confirmation callbacks, which were absent in the earlier build. Compare server pickups and bread dropped across both builds. A single-recipient timeout reports the last observation time under `seconds`. The two-recipient table leaves that field blank for a timeout. The snapshot column shows the first 16 characters of a SHA-256 digest over the saved files.
