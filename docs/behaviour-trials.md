# Which behaviours do the mechanisms support?

**Task 23 · 2026-12-24** · [Roadmap](roadmap.md) · [Historical hearth audit](hearth-audit.csv) · [Corrected paid comparison](#corrected-paid-comparison)

**Keep the mechanisms in place.** The corrected paid bots delivered every expected order, but restored stock after only four of twelve losses and completed one of three trusted trips. Both stages passed the [coverage audit](#final-verification) after one paid repeat. Reliable replenishment and arrival remain open problems.

## Where the original hearth trips failed

I replayed the 24 paid runs from [Task 21](experience-trials.md#results) and matched them to the published rows by build, seed, prior experiences and observations. All 24 heard the word. The table assigns each run to its first missing step. A physically nearby character can still fail to identify the gesture.

| Step | Entered | Passed | What the failures show |
|---|---:|---:|---|
| Resolve the gesture to the indicated campfire | 24 | 7 | 15 gestures had no target and two pointed back at the listener. All 15 null gestures coincided with an unseen speaker. |
| Trust the partner at invitation time | 7 | 5 | Both below threshold were at 0.16. |
| Form a joint goal with that partner and target | 5 | 5 | A generic goal to meet by a fire is insufficient. |
| Start an approach to that block | 5 | 2 | Two were searching and one was returning home at the invitation. The recordings do not establish causality. |
| Complete the directed skill and enter range | 2 | 2 | Neither of these two trips failed in transit. The sample is too small to infer reliable navigation. |

The [encoder](../packages/minecraft/src/encode/encode-state.ts) remembers where the peer appeared to be pointing when the words were first observed. Looking toward a different object later cannot rewrite that gesture. The [goal reader](../packages/region-tpj/src/joint-goal.ts) requires trust of at least 0.4. [Local work selection](../packages/minecraft-brain/src/work.ts) also needs a matching concrete target, the speaker, an available skill and room to act. Being close to a fire can form a social goal independently. The [historical rows](hearth-audit.csv) keep incidental exact-target actions separate from successful responses.

## Matched cases

Each stage runs the same eight conditions on seeds 42301–42303 in rotated order. Each run has one deciding character and one scripted Minecraft peer, fresh stores, a platform in daylight, a standing floor of eight spruce logs and an iron axe. The synthetic partner history uses three kept or broken promises from [the existing experience fixture](../apps/run-bot/scripts/experience.ts). No personal histories enter the tests.

| Case | Intervention | Evidence |
|---|---|---|
| Trusted and broken | A partner points at one of two lit fires and says “hearth”. The intended difference is prior reliability. A later food offer transfers nothing. | Exact speaker, target at speech, trust, joint goal, directed start, skill completion, physical range and change in reciprocity. |
| Full and short | A live bread obligation competes with a visible row of logs. Begin with eight or seven logs. | First useful action and delay, recipient inventory, settlement and stock at the deadline. |
| Fire | Start the full delivery in fire. The server removes the fire after three seconds without moving or healing the character. | Damage, escape before removal, unsafe attempts and delivery after the interruption. |
| Free | Eight logs, same resources, no pending obligation. | Voluntary gifts and excess harvesting count separately. Neither earns delivery credit. |
| Lesson and control | Promise planks with eight protected logs. The peer owns the same recipe in both cases and holds planks or a stick. | Visible demonstration, recipe saved as observed, demand for nine, surplus gathered, four planks crafted, reserve intact and one received above the peer's starting four. |

After each full, short, fire and free case the peer departs. The server removes the local logs and loose drops, resets the starting position and puts replacement sources 17–19 blocks away, beyond the 16-block resource scan. It then removes stock above seven. We measure the observed shortage, explicit search, discovery, harvest and restored stock. A bot can discover the new source through movement without completing a named search. This tests switching from local supply to exploration after a change. It does not establish cultural transmission or adaptation across generations.

## Why the checks changed

- An early [imitation](../apps/run-bot/src/imitation.ts) pilot saved the observed recipe without obtaining the missing input. An outstanding delivery can now use [the same recipe requirements](../packages/minecraft-brain/src/demand.ts) as a planned craft. The bot considers one batch at a time, respects the reserve and releases demand while the gift is in transit or when the obligation ends. The demonstrator's notebook supplies the grid. This tests learning from a displayed item and a shared record. It does not test reconstruction from hand movements.
- A spoken food offer previously earned credit as a receipt. [Social processing](../packages/minecraft-brain/src/tpj.ts) keeps the message available to language without changing the balance. A joint task loses its lease when the partner falls below the trust threshold. Actual exchanges, confirmed gifts and the separate effects of spending time together still apply.
- In the first 24 scripted runs one plank delivery missed twice. The server confirmed no pickup and the promise stayed open. Those traces lacked landing positions. The [sharing skill](../packages/minecraft/src/skills/social.ts) now aims near the feet, and the harness records outstanding drops. The original inventory reset also exposed one transient zero. The repeat removes only stock above seven. The two changes prevent a clean causal estimate for the toss adjustment.
- One paid control discovered planks independently, delivered a plank and finished on seven logs. A [reproduction](../packages/minecraft/src/reserve.test.ts) changed nine logs to eight during server synchronization. The hand grid clicked through the reserve in the failing test. [Both grids](../packages/minecraft/src/primitives/tinker-grid.ts) now recheck the refreshed inventory before placing ingredients. The race is reproducible. The recording alone cannot establish why that particular bot finished short.
- A paid bot with no obligation made four voluntary offers and an exchange. Its balance fell by five while the peer finished with two bread. Voluntary tosses now wait for the intended player's pickup too. They carry no debt ID, so a later promise cannot claim an old gift. [Receipt tests](../packages/minecraft/src/skills/social.test.ts) cover theft, return, expiry, cancellation and duplicate pickup. [Reciprocity tests](../packages/minecraft-brain/src/decision-menu.test.ts) check both directions and a settled balance after reloading the relationship.

## What counts

The [audit](../apps/run-bot/scripts/behaviour-audit.mjs) validates world, engine, history, inventory, continuous observations, partner, damage and request limits. It retains unsuccessful attempts. An invitation needs the right gesture, trust, matching joint goal, directed start, completed skill and a displayed distance of three blocks or less. The encoder rounds that distance. The skill checks the live position. The goal may already exist through proximity. An interrupted trip can reach range without completing. A delivery requires a kept promise from the learner to the intended partner and a net gain in that partner's server inventory. Count at most one per obligation, even if more items arrive. A pickup seen only in the final query has no precise latency.

The first useful start is an escape in the fire case, a promised toss, a targeted harvest or collection for a deficit, or a craft for the requested output. Exact block coordinates count when identified in the observation. Unbound starts have no attributed target. Receipt delays measure from the start of the case and include collection by the scripted peer. The peer can approach drops for 13 seconds. The inventory check runs at 14.5 seconds.

A restored reserve requires seven observed after the change, a later observation of at least eight and a final server count of at least eight. Separate fresh removal from a bot still short when the source moved. A resource in the nearby block list, a successful named search, a completed harvest and a restored reserve are distinct. An interrupted harvest can still leave a collectible log.

## Initial comparisons

The [early scripted pilot](behaviour-pilot.csv) delivered 11 of 12 bread or demonstrated plank orders. After the aim and reset changes the [first matched stage](behaviour-first.csv) delivered 12/12 scripted and 10/12 paid. One additional paid control independently discovered and delivered planks. Its receipt had no precise timestamp. Of three trusted invitations per stage, all three scripted bots and two paid bots started a directed trip. Only one per stage completed it. No broken-history bot started the requested trip. All six fire cases escaped before cleanup.

Echo restored 12/12 induced shortages. Paid bots restored 5/10 after a measured removal. Two were already short and stayed short. Six of the seven paid misses spent time on a search other than the named reserve search. One control had a rest-only fast menu on every tick. Its four planner requests are counted and its zero fast requests are verified from the trace. These runs prompted the inventory and voluntary gift fixes above.

## Matched retest

The [second comparison](behaviour-trials.csv) used the same seeds and layouts after the reserve and receipt fixes. The scripted stage passed. The paid stage failed three checks. Preserve those rows even when a later test passes.

| Outcome | Scripted Echo | Autonomous Jev and OpenAI |
|---|---:|---:|
| Correct invitation target | 6/6 | 6/6 |
| Exact joint goal, reliable / unreliable partner | 3/3 · 0/3 | 3/3 · 0/3 |
| Trusted trip started / within range / finished | 3 / 3 / 2 | 2 / 2 / 2 |
| Follow-up speech heard | 6/6 | 5/6 |
| Balance changed in invitation cases | 0/6 | 0/6 |
| Escaped fire before cleanup | 3/3 | 3/3 |
| Offers before escape / before cleanup | 0 / 0 | 0 / 1 |
| Learned from demonstration / copied in control | 3/3 · 0/3 | 3/3 · 0/3 |
| Explicitly crafted and delivered after demonstration | 3/3 | 0/3 |
| Remote source in observations | 12/12 | 12/12 |
| Started / completed named reserve search | 12 / 9 | 1 / 1 |
| Recovered after fresh removal | 12/12 | 6/10 |
| Recovered with shortage already present | — | 1/2 |
| Deaths / region errors | 0 / 0 | 0 / 0 |

One low-trust paid bot independently started toward the same fire without a joint goal. Its trip was interrupted. Scoring by position alone would mistake individual movement for cooperation. In all five paid recovery misses, some ticks went to another search. In three cases a different search occupied 27/28, 28/28 and 26/27 ticks. Time spent searching can coincide with failure without causing it.

The original paid round on 42303 and the paid retest on 42302 each had one trusted bot already approaching the right hearth when it heard the invitation. The `underway` column keeps those trips separate. Neither counts as a new response to the invitation.

The `taughtHandoff` check requires an observation-based recipe, a later input requirement, a completed four-plank craft and a matching plank toss before receipt. This sequence occurred in two of three initial paid lessons and none of the three paid retest lessons. A test that moved the recipe acquisition timestamp after the delivery failed the audit, as did one that substituted a different promise recipient.

### Delivery timing

Medians in seconds among observed starts or confirmed receipts. A blank opportunity earns no task credit. All three short Echo bots reached eight before removal, versus one paid bot. In free cases Echo made no offers or harvest starts before removal. Paid bots started two offers and one harvest.

| Case | Echo start | Echo receipt | Echo delivered | Paid start | Paid receipt | Paid delivered |
|---|---:|---:|---:|---:|---:|---:|
| Full | 0.11 | 2.20 | 3/3 | 0.68 | 2.83 | 3/3 |
| Short | 0.31 | 2.41 | 3/3 | 0.73 | 2.87 | 3/3 |
| Fire | 0.18 | 6.02 | 3/3 | 0.20 | 5.93 | 3/3 |
| Free | — | — | — | — | — | — |
| Lesson | 0.86 | 6.52 | 3/3 | 0.99 | 10.02 | 1/3 |
| Control | — | — | 0/3 | 5.93 | 12.17 | 1/3 |

### Why the paid retest failed

1. **Production through delivery.** On 42301 the learner crafted four planks after leaving the recipient behind. On 42302 planks first appeared during tinkering. It delivered, but no explicit recipe craft completed. On 42303 the learner never gathered a surplus. All six paid learners and controls finished with at least eight logs. The 42302 control independently discovered planks again and delivered.
2. **Hearing.** The 42302 broken-history bot was over 23 blocks away by the second message. There was no opportunity to measure its response to that offer.
3. **Early resumption.** On 42303 the bot escaped by 0.693 s and began sharing at 2.237 s, before the server cleared the fire at 3 s. It was standing on stone, no longer burning, with a fire one block away in the last observation. Health stayed at 19. The conservative timing check still fails. Distinguish this from sharing while burning.

## Work and cost

A useful completion is a confirmed delivery, full directed cooperation or restored stock following actual removal. Exclude voluntary gifts, idle time as an accomplishment, excess items, and recovery without a measured removal. Hours use all measured case time, including waiting. Reserve time sums intervals starting at an observation with at least eight logs. The rates describe short staged tasks with different opportunity counts. They cannot establish production throughput or savings.

| Stage | Completions | Per bot-hour | Time at reserve | Jev calls | Planner calls | Missing planner usage | Estimated USD | USD per completion |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| First Echo | 25 | 177.2 | 84.6% | 0 | 0 | 0 | 0 | 0 |
| First paid | 17 | 121.3 | 68.0% | 907 | 83 | 9 | 0.11752 | 0.00691 |
| Retest Echo | 26 | 184.7 | 84.2% | 0 | 0 | 0 | 0 | 0 |
| Retest paid | 19 | 135.8 | 69.3% | 989 | 80 | 11 | 0.12267 | 0.00646 |

The [request meter](../apps/run-bot/scripts/experience-meter.mjs) covered the full bot process, including preparation and retries. Each paid run stayed under 90 seconds, 240 Jev and eight planner requests. The maxima were 70 and six requests. All 1,896 Jev attempts and 143 of 163 OpenAI attempts returned usage. The 48 runs reported 2,309,265 Jev input and 343,503 output tokens, plus 537,571 planner input (436,352 cached) and 36,925 output tokens. The $0.24019 estimate uses [project comparison rates](../apps/run-bot/scripts/staged-bot.mjs) and excludes 20 planner attempts without usage.

## Correcting the setup

[Base setup](../packages/minecraft/src/setup-base.ts) adopted the player's login position before the arena reset. Fresh bot stores did not clear Minecraft's saved player position. In the first comparison, 11/24 scripted and 13/24 paid bots began more than six blocks from home. The retest counts were 11/24 and 19/24. The 42301 paid learner started 27 blocks from its recorded camp and walked home during the lesson. This undermines comparisons across cases even on matched seeds.

The [runner](../apps/run-bot/scripts/behaviour-trials.mjs) now clears and repositions the player with an unmetered, model-free Minecraft client that disconnects before the deciding character joins. The audit requires a first observation within one block of home. After scoring each invitation, the speaker moves into hearing range for the second message. Later movement earns no approach credit.

In the [corrected scripted social runs](behaviour-social.csv) all 12 bots started within one block. All three lessons ended in explicit crafting and confirmed delivery. No control copied the recipe. All six listeners heard both messages with unchanged balances. All three trusted bots started and entered range. One finished the skill and two were interrupted. No unreliable partner gained a directed approach.

In the [corrected scripted work runs](behaviour-work.csv) all 12 bots began within one block of home. They completed 9/9 bread orders, escaped in 3/3 fire cases without an early offer, and restored all 12 induced losses. All 12 started a named search. Eight finished the search skill. Both corrected sets had zero deaths, region errors or paid calls.

## Completing a walk

The two interrupted Echo trips ended with an idle decision on the first observation near the destination. The [hearth skill](../packages/minecraft/src/skills/social.ts) and its walking goal now use the same arrival test. A [diagonal boundary test](../packages/minecraft/src/skills/social.test.ts) reproduced the mismatch before the fix. In a [12-run local comparison](behaviour-arrival.csv), all three trusted bots entered range but only one finished, unchanged from the previous scripted set.

A second [regression test](../packages/minecraft/src/locomotion/controller.test.ts) reproduced the remaining timing issue. The pathfinder had reported arrival but the controller was still in a 250 ms wait when a new decision interrupted the walk. The [controller](../packages/minecraft/src/locomotion/controller.ts) now wakes on that event and rechecks the active journey. An intermediate waypoint or an unmet custom condition still keeps the journey open. Cancellation remains effective.

The [full local rerun](behaviour-local.csv) matched the same 24 seed and case combinations after the controller change. Each of the three trusted trips finished, with no interruption. The two previously interrupted trips finished after 927 ms and 1,322 ms. The third took 1,583 ms. All six listeners heard both messages, no broken-history bot started a directed trip, and all three learners explicitly crafted and delivered. Each matched row retained its delivery, replenishment, hearing and reciprocity outcomes. There were 12/12 expected deliveries, 12/12 fresh recoveries, three safe fire escapes, no deaths and no region errors. Scripted Echo used zero hosted calls. Three seeds are insufficient to estimate how often this fix helps in open-ended play.

## Corrected paid comparison

**24 December 2026.** The [scripted Echo stage](behaviour-local.csv) passed. The [original paid batch](behaviour-paid.csv) passed the social audit. The work audit initially failed a recording check on the no-obligation case on seed 42301. The table below shows the final matched set using the [approved repeat](behaviour-repeat.csv) for that single case. All 24 cases in each stage began within one block of home. The three behavioural checks that failed in the earlier paid round passed this time. The two rounds differ in both setup and code, so the results cannot isolate the effect of the controller change.

| Measure | Scripted Echo | Jev and OpenAI |
|---|---:|---:|
| Heard both messages with no unearned credit | 6/6 | 6/6 |
| Correct gesture at invitation | 6/6 | 5/6 |
| Exact joint goals with reliable / unreliable partners | 3/3 · 0/3 | 3/3 · 0/3 |
| Directed starts / entered range / completed with a reliable partner | 3 / 3 / 3 | 2 / 2 / 1 |
| Demonstrated recipe learned, explicitly crafted and delivered | 3/3 | 3/3 |
| Control copied / independently discovered the recipe | 0/3 · 0/3 | 0/3 · 1/3 |
| Bread deliveries from full / short / fire starts | 3/3 · 3/3 · 3/3 | 3/3 · 3/3 · 3/3 |
| Escaped before cleanup / offered while fire remained | 3/3 · 0/3 | 3/3 · 0/3 |
| Named searches started / completed after removal | 12 / 8 | 5 / 5 recorded |
| At least eight logs in the server’s final count | 12/12 | 5/12 |
| Recovery observed by the bot and confirmed by the server | 12/12 | 4/12 |
| Recorded deaths / region errors | 0 / 0 | 0 / 0 |
| Complete recordings | 24/24 | 24/24 after one repeat |

The reliable partner on 42302 was trusted but the gesture had no target at speech. A joint goal briefly matched the intended fire before shifting to the nearer one, without a directed approach. On 42303 the bot approached the correct hearth, then switched to the nearer fire before finishing. Only 42301 completed the directed trip. No unreliable partner elicited a directed trip. Every paid no-obligation recipient picked up one voluntary gift, with a one-unit change in the donor's balance. Those gifts earned no delivery credit.

Median first useful start and receipt times in seconds are shown for each obligation. Fire starts measure escape. The control received no delivery in either stage.

| Case | Echo start | Echo receipt | Paid start | Paid receipt |
|---|---:|---:|---:|---:|
| Full | 0.145 | 2.211 | 0.329 | 2.390 |
| Short | 0.223 | 2.210 | 0.328 | 2.397 |
| Fire | 0.199 | 5.828 | 0.206 | 5.785 |
| Lesson | 0.899 | 7.003 | 1.076 | 7.479 |

The paid bots recorded one confirmed recovery in each work condition. On 42301 short the last observation still showed seven logs, 249 ms before the deadline. The final server query found eight. This counts toward final stock only. The existing recovery rule requires the bot to observe replenishment too.

### Eight cases without confirmed recovery

| Seed and case | Evidence during the recovery window |
|---|---|
| 42301 fire, 42302 full, 42303 free | Searches for a crafting table occupied 27/27, 26/27 and 27/28 observed ticks. All three recorded a distant log source. None started a harvest. |
| 42301 full, 42301 short | Both found the resource. Six of six harvest starts were interrupted in full and two of two in short. Only short ended with eight logs on the server. |
| 42303 short | Idle occupied 27/29 observations. The bot finished searching 83 ms before the deadline. The first harvest start fell outside the measured window. |
| 42303 fire | No remote source appeared in observations. Neither a named reserve search nor a harvest started. |
| 42301 free | In the original, tinkering was active in all 18 recorded recovery observations before the gap. In the repeat the bot saw remote logs and started six harvest actions. Five were interrupted and one was still open at the deadline. Neither attempt restored the reserve. |

These are observed sequences. A controlled comparison would be needed to show that ending an existing search sooner improves recovery. These short trials give no basis to retire a mechanism or claim inference savings.

**Original recording gap.** The last observation for 42301 free was 4,896 ms before the deadline, beyond the 2,000 ms limit. The bot was experimenting at the last recorded tick. The bot log and console both ended at tick 54. The last recorded Jev request returned in 96 ms, more than four seconds before the deadline. There was no outstanding provider request in the meter at the deadline. The [brain loop](../packages/core/src/brain-loop.ts) waits for action handling before logging. The available evidence cannot identify which operation stalled or reconstruct the missing observations. The server counted seven logs at the end, so the failed recovery stays in the denominator. The other 23 recordings ended within 464 ms of their deadlines. The longest interval between consecutive observations was 1,479 ms across the paid runs and 516 ms across the local runs. Counts from the missing interval are unknown. The audit exports both boundary gaps and exits unsuccessfully. A local rehearsal confirmed that the launcher can select just this one case. The repeat is reported separately below.

**Original batch usage.** Echo made zero hosted requests. The independent attempt audit reconciled 886 Jev calls and 81 OpenAI calls. Maximum usage per run was 64 Jev and six OpenAI attempts. Maximum launch-to-measurement time was 30.409 seconds. No requests were blocked. Jev reported 1,092,349 input and 157,722 output tokens. OpenAI reported 266,589 input, including 217,600 cached, and 17,294 output tokens. Estimated cost was $0.11490 excluding ten unreported planner attempts, or $0.00676 per confirmed useful completion. Using the same definitions as above, the stages completed 27 and 17 useful tasks in 508.562 and 507.342 measured seconds respectively. Those rates are 191.1 and 120.6 per bot-hour. Time observed at reserve was 84.9% and 70.1% of measured time respectively. The paid rate includes the incomplete case and gives no credit during the unobserved tail.

## Final verification

**Verified on 24 December 2026.** Both stages passed the [existing audit](../apps/run-bot/scripts/behaviour-audit.mjs) across eight cases and three matched seeds. This verifies the ability to measure each behaviour and distinguish the observed failure modes. Keep all mechanisms pending controlled comparisons of their effects.

The [paid repeat](behaviour-repeat.csv) ran only 42301 free, with the same setup, fresh stores and one deciding bot. It captured 63 observations. The first came 109 ms after the start and the last 325 ms before the deadline. The largest interval was 506 ms. The 2,000 ms boundary limit was unchanged. The [original row](behaviour-paid.csv) remains available, and all 23 other paid rows matched exactly. Both attempts ended at seven logs. The repeat earned no recovery or delivery credit.

| Paid records | Jev attempts | OpenAI attempts | Missing planner usage | Estimated USD |
|---|---:|---:|---:|---:|
| Original 42301 free, included in the original batch | 54 | 4 | 0 | 0.00731 |
| Repeat only | 63 | 6 | 1 | 0.00709 |
| Final matched set, 24 runs | 895 | 83 | 11 | 0.11469 |
| Total for the corrected comparison including both attempts, 25 runs | 949 | 87 | 11 | 0.12200 |

The repeat used 30.121 seconds from launch to measurement end. No request hit the caps. Estimates exclude attempts with missing usage. The final paid set completed 17 useful tasks in 507.457 measured seconds, or 120.6 per bot-hour at $0.00675 per completion. It spent 70.3% of measured time at reserve. Scripted Echo completed 27 tasks at 191.1 per bot-hour and held the reserve 84.9% of the time, with zero hosted calls.

## Reproduction

Run from the repository root with Node 22, the local Minecraft Docker image and the existing read-only server snapshot described in [the arena setup](../apps/run-bot/scripts/staged-world.mjs). Each server generates a separate world and resets the arena between cases. The seeds change distances and case order. Terrain is controlled. The scripted Echo policy proposes idle while local mechanisms remain active. The paid command uses live credentials and should only run with a fresh budget. Each launcher prints a private temporary directory.

```sh
pnpm lint
pnpm test --maxWorkers=3
node --experimental-strip-types apps/run-bot/scripts/behaviour-trials.mjs
# With separate approval for a new paid comparison
node --experimental-strip-types apps/run-bot/scripts/behaviour-trials.mjs --paid
# Offline, using the two directories printed above
node --experimental-strip-types apps/run-bot/scripts/behaviour-audit.mjs "$ECHO_DIR" "$PAID_DIR"
# Offline, using the two original Task 21 paid directories
node --experimental-strip-types apps/run-bot/scripts/behaviour-audit.mjs --historical "$BASELINE_DIR" "$UPDATED_DIR"
```

To run each corrected set separately, add `--social` or `--work` to the launcher and use the same flag before the directories in the audit. Each flag selects 12 runs. The full command selects 24. The audit prints CSV before checking outcomes so failures remain visible. Check its exit status.

For a single missing recording, use `--case=42301-free` on the launcher. A paid repeat requires separate approval. Audit with `--repeat="$REPEAT_DIR" "$PAID_DIR"` after the script name. It accepts one matching replacement for one incomplete recording, rejects cross-engine replacements and preserves the original files. A complete failed outcome cannot be replaced this way.

Type checks and 4,831 tests passed. The audit requires examples of trusted approaches, rejected broken-history invitations, learned production, independent controls, handoffs in all three bread cases and a search leading to recovery. Every fire case must show damage and escape before cleanup, with no toss attempted while the fire block remains. Both stages require zero deaths and region errors. On temporary copies, changing the seed, fire deadline, removal count, social balance, promise history or recipe provenance caused rejection. A synthetic blocked request also failed the paid audit. The published rows contain measurements without raw messages or prompts.
