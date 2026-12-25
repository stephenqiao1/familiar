# Task 29 · Communities across three Minecraft days

**Verified on 2026-12-24 for three accelerated days with scheduled contact.** All three paid learning groups passed their greeting to a newcomer and used it again at reunion. No control converged. The characters made a few contributions to the shared site, but none developed a repeated work role. They had about a minute of real decision time per Minecraft day on a supplied, peaceful plot. These results leave voluntary settlement formation and long-term cooperation open.

## Final comparison

Each row covers three independent worlds and 27 character-days. All four rows had full health, zero deaths, zero damage and zero region errors. Every character spoke and understood a greeting on each day and saw both peers within five blocks in all 22 one-second meeting samples. The server completed 24,238–25,002 solar ticks per scripted day and 24,237–24,440 per paid day.

| Stage and arm | Established words | Words surviving | Bot ticks | Jev / OpenAI attempts | Missing planner reports | Estimated USD |
|---|---:|---:|---:|---:|---:|---:|
| Scripted Echo, learning | 3/3 | 3/3 | 3,583 | 0 / 0 | 0 | 0 |
| Scripted Echo, personal | 0/3 | — | 3,594 | 0 / 0 | 0 | 0 |
| Paid, learning | 3/3 | 3/3 | 4,697 | 4,636 / 198 | 4 | 0.59468 |
| Paid, personal | 0/3 | — | 4,685 | 4,644 / 200 | 4 | 0.59614 |

The final paid panel used Jev 1.14.0 and GPT-4.1 mini (2025-04-14). The cost difference was under a quarter of a percent, too small to infer savings. No character-day exceeded 198 Jev or 10 OpenAI attempts. Across the [first comparison](#why-the-first-round-failed), [interrupted comparison](#interrupted-comparison-with-walls) and final comparison, 15 paid communities used 22,266 Jev and 925 OpenAI attempts. Reported usage cost an estimated **$2.77713**, excluding 31 missing OpenAI reports.

In the final panel all 108 client inventories matched the closing server snapshots. All 60 returns to the server preserved the prior inventory, including Wren's return after a day away. All 26 personal files per character-day were written at shutdown and parsed successfully. In the paid panel 29 of 54 processes still needed forced termination after saving. Scripted Echo needed none.

## What survived

In both stages, three groups that could adopt a peer's word kept three different greetings across two changes in membership. Finch joined with an empty vocabulary and heard the word before saying it. On the next day, after Lark left, Finch used it again and the two reunited founders exchanged it directly. All nine final participants in each learning arm recalled the form from their own save when tested alone with a silent stranger.

| World | Scripted Echo word | Finch delay | Paid word | Finch delay | Wren spoke before hearing it again, paid |
|---|---|---:|---|---:|---|
| 42901 | mividu | 2,507 ms | suteki | 588 ms | Yes |
| 42902 | konavu | 1,008 ms | tuloga | 575 ms | No |
| 42903 | komino | 10 ms | venadi | 1,238 ms | No |

Delays run from the first observed comprehension to the first completed use. They depend on the timing of the decision loop. In each stage just one returning Wren spoke the original word before hearing it again. The strongest result is transmission across membership changes. The others may have benefited from a reminder. The premise of a greeting, the use of an addressee and the meetings are built in.

## Activity after release

| Measure | Scripted Echo, both arms | Paid learning | Paid personal |
|---|---:|---:|---:|
| Confirmed units tossed to a peer | 6 | 0 | 0 |
| Blocks mined / items crafted | 0 / 0 | 5 / 0 | 0 / 0 |
| Items used on the site / storage moves | 0 / 0 | 4 / 2 | 3 / 6 |
| People with repeated roles | 0 | 0 | 0 |
| Samples within four blocks of center | 1,932 / 1,932 | 641 / 945 | 564 / 945 |
| Night samples within four blocks | 1,490 / 1,490 | 496 / 747 | 425 / 741 |
| Returns after a sustained trip | 0 | 1 | 0 |

**Cooperation and specialization.** Echo's six emerald transfers validate the detector. Paid characters completed no deliberate drop actions. Two paid character-days contained a heard request, so these trials give little information about responses to need. Four paid characters had a majority work category on one day. None repeated it on a second day. No community met the division-of-labor check.

One chain of events on paid learning seed 42902 connected the work of two characters. During day two Finch mined three oak logs. Lark collected two before anyone else mined oak and placed both. On day three, with Lark absent, the morning survey found two new oak blocks. This shows that the products of one character's work can survive another's departure. It does not establish a plan to cooperate. The handoff count excludes harvested drops.

**Resource distribution.** Each cell below combines the six communities in one stage. Carried stock is the sum over the 18 active characters. Inequality is the mean of the six within-community Gini coefficients. Each active character kept two food items in every final observation. Food inequality was zero.

| Day | Echo carried units | Echo mean Gini | Paid carried units | Paid mean Gini |
|---|---:|---:|---:|---:|
| 1 | 108 | 0.074 | 99 | 0.050 |
| 2 | 104 | 0.051 | 101 | 0.062 |
| 3 | 106 | 0.062 | 94 | 0.076 |

The original apples and planks remained in all six paid chests. Three also held deposits by day three, totaling 14 spruce logs and one emerald. Minecraft recorded 1,423 chest openings, while only eight `move_item` actions changed stock. Check whether the bot keeps reopening an unchanged container before increasing the population.

**Settlement continuity.** The supplied chest and workbench remained on all three mornings in every world. Paid characters spent 63.8% of free samples near the center and returned once after moving away. The only day-one alteration still in the same form on both following mornings was a stripped oak log in the 42902 control. The meeting point was assigned. Occupancy, modified blocks and stored goods alone cannot establish that characters independently chose a home.

The [community table](community-trials.csv) follows each word, repeated roles and lasting changes. The [daily table](community-days.csv) records exchanges, carried supplies, chest contents, inherited blocks, safety, inference and cost. The [individual table](community-members.csv) shows each active character's balance, work, exposure to peers and time near the center.

## What was tested

The [experiment](../apps/run-bot/scripts/community-trials.mjs) follows four characters in one persistent server per community. Three are present each day. Starting on day two, one person changes at each meeting.

| Day | Active members | What the meeting tests |
|---|---|---|
| 1 | Pip, Lark, Wren | Can three strangers agree on a greeting? |
| 2 | Pip, Lark, Finch | With Wren absent, do the residents preserve the word? Does newcomer Finch hear and use it? |
| 3 | Pip, Wren, Finch | With Lark absent, does Finch carry the word forward? Do Wren and Pip exchange it after a day apart? |

The two arms use the [Task 28](contact-trials.md) speech system. Both recognize greetings. In the social arm the speaker can use an observed form. In the personal arm the speaker uses its own invention, sampled afresh per process. The control tests the effect of adopting words. It cannot measure the durability of private inventions. Each daily process receives only that character's prior emergent save. The server retains inventories and the plot between days. No local words, role labels, commitments or solutions are supplied.

Three independent seed pairs (42901–42903) per stage have matched plots. Every plot starts with the same stock, crafting table and chest. Timber, clay and pumpkin patches rotate across seeds. The experiment uses a controlled site and peaceful weather and difficulty. The characters use the primitive-only emergent track. In scripted Echo checks, Pip selects a drop when possible while others can collect. The paid bots decide autonomously. Each entrant gets one emerald, two bread, two spruce logs and an iron axe once. The chest starts with six apples and six oak planks.

Each session begins with a scheduled reunion in a three-block-wide area. After 22 seconds of running the clock, the temporary walls come down and the characters can roam the 25-block-wide plot. No player is steered after admission. An accelerated server targets 400 ticks per second, with AI processing in wall time. Solar time pauses between sessions. No day is added by command. The [audit](../apps/run-bot/scripts/community-audit.mjs) checks both day and night observations, at least 24,000 ticks of solar time, a matching increase in server age, at least 24,000 player ticks per character and continuity into the next session. Each cycle offers much less thinking time than a normal 20-minute day. This measures behavior under acceleration.

## Reading the measurements

- **Cooperation.** A material handoff requires a completed drop action, one donor, a net loss after self-pickups, a matching gain by another player and confirming server counters. The recipient must show that gain between the start of the toss and three seconds after its completion. The [scorer](../apps/run-bot/scripts/community-evidence.ts) excludes plausible environmental, crafting or storage sources. Splitting a transfer across several pickups can therefore undercount it. The audit records matching item requests heard before the toss separately. Neither proximity nor a transfer alone proves helpful intent.
- **Specialization.** The daily work profile counts blocks mined, items crafted, items consumed by placement or use on a target with matching server use counters, and storage moves with an inventory change. A majority category needs at least two total outcomes that day. A repeated role requires the same majority on two days with no conflicting daily majority. Days without enough work are inconclusive. Division of labor requires at least two distinct repeated roles in a group.
- **Resource distribution.** The server supplies the closing inventories. The audit records chest contents and the absent member's last holdings separately. Gini uses active carried unit counts including initial supplies. Zero means equal counts. The food measure uses each character's last observation of edible items. Counts give no exchange value to an item. Changes to the roster can change the totals even when nobody gains or loses anything.
- **Settlement continuity.** The analysis excludes the meeting and the first three seconds after release. It samples at most once per second. The core lies within four horizontal blocks of the meeting point. A return requires two observations at least seven blocks away before re-entry. A stationary participant contributes occupancy only. Using an item need not result in a lasting structure. The plot survey before each meeting checks inherited fixtures and changed or added blocks up to five blocks above the floor. An addition is persistent if absent or different on morning one and present in the same location and form on mornings two and three.
- **Cultural persistence.** A founding form must pass the [original convergence check](contact-trials.md#passing-rule). Both residents must use it during the absence. Finch must hear and understand it before first using it, retain it in a private reload probe and speak it on day three. The column `adoptionMs` measures the time from the first recorded comprehension to the first use. Simultaneous events cannot establish that order. Wren and Pip must each address the other using that word and hear it back. The three final individual probes must recover it. The audit separately records whether Wren used it before hearing it again. Reload probes complement the live exchanges.

## Evidence requirements

The primary question is what happened. Low or zero observed cooperation and specialization remain valid results when the opportunities and measurement checks pass. Each stage requires a complete paired panel, full health, no deaths or region errors, at least 15 one-second observations of both peers within five blocks per participant during meetings and actual greeting production and reception by every participant each day. At least two learning communities must establish different words. No control may establish a common form. Each established form must reach the newcomer for the transmission test to be informative.

## Why the first round failed

The original meeting used Minecraft's world border. On 42901, the day-two control traces show Lark and Finch outside it before release. Rapid border damage killed each three times. The next meeting on that seed had four more deaths, only ten close samples for one participant and only two speakers. Another death occurred on 42902. The server recorded 11 deaths and 220 health points lost across the controls. The learning groups passed the language check, but the paired comparison failed. The rerun used fresh communities for both arms. [Temporary barriers](../apps/run-bot/scripts/community-trials.mjs) occupy only air, come down after the meeting and leave player blocks intact. The bots and the passing requirements stayed the same.

| First round | Word survived | Controls converged | Bot ticks | Jev / OpenAI attempts | Unreported planner calls | Estimated USD | Deaths | Region errors |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Scripted Echo | 3/3 | 0/3 | 7,163 | 0 / 0 | 0 | 0 | 0 | 0 |
| Paid | 3/3 | 0/3 | 8,784 | 8,712 / 344 | 16 | 1.077942 | 11 | 0 |

In the first paid round, 34 processes required cleanup after saving. On 42903 day three, the control Finch reported one fewer spruce log than the server. The audit keeps the conflicting observation and uses the server balance.

## Interrupted comparison with walls

Scripted Echo passed all six communities with the new walls. All three words survived, no controls converged and all six scripted transfers were confirmed in 7,196 ticks at $0. All 54 character-days stayed at full health with no deaths or region errors.

Three [paid sessions](community-interruptions.csv) then ended with Minecraft's flight kick. Wren on 42901 day one played 9,180 ticks, Lark on 42903 day two played 9,041 and Pip on 42903 day three played 8,440. All three fell short of 24,000. The comparison stopped after the three learning communities, before launching paid controls. No results from these worlds enter the final comparison. The 27 paid sessions used 4,274 Jev and 183 OpenAI attempts in 4,314 ticks, an estimated $0.50836 excluding seven missing planner reports. Health stayed full with no deaths or region errors. Nineteen processes needed cleanup after saving.

At 400 server ticks per second, a normal client jump can span enough server ticks to trigger the airborne timeout. The final disposable servers use `allow-flight=true` to disable that check. A local survival test with ten jump inputs recorded 15 server jumps and ended on the ground with full health. At the start and end of each measured day the audit checks that no character has flight, invulnerability or instant building enabled.

## Reproduction

Use Node 22, the repository dependencies, the local Minecraft server image and its read-only `familiar-world` snapshot. The [world runner](../apps/run-bot/scripts/staged-world.mjs) copies the server software to fresh disposable worlds. No existing player files enter the experiment.

```sh
pnpm lint
pnpm test --maxWorkers=2
node --experimental-strip-types apps/run-bot/scripts/community-trials.mjs --local
node --experimental-strip-types apps/run-bot/scripts/community-audit.mjs <trial-directory>
```

Use the directory printed by the launcher. For a separately authorized paid run, replace `--local` with `--paid`. Each full launch runs six communities, 54 character-days. The [meter](../apps/run-bot/scripts/experience-meter.mjs) caps each paid character-day at 210 seconds, 550 Jev and 32 OpenAI attempts including retries. The [historical rates](../apps/run-bot/scripts/staged-bot.mjs) per million tokens are $0.042 for Jev input and $0.40, $0.10 and $1.60 for OpenAI uncached input, cached input and output. Estimates cover reported usage for the whole experiment. Missing calls have unknown cost.

The audit writes `communities.csv`, `days.csv` and `members.csv` in that directory before applying the final gates. The published tables concatenate full panels with one header. Filter by `allowFlight=true` for the final protocol, then by `stage`, `seed` and `arm`. Earlier rows record the enclosure and the previous server setting. Blank persistence fields mean no qualifying founding word. A forced exit means a process was still alive 12 seconds after shutdown was requested. The audit checks that save files were rewritten at shutdown and parse correctly, then checks each returning character's vocabulary size and probes its own saved lexicon.
