# Task 27 · Changing work across worlds

**Verified on 2026-12-24 for short, staged production.** On each of three seeds, low-curiosity characters started with the skill they had practiced. High-curiosity characters started with the less familiar skill. Swapping only the history reversed the choice at both curiosity levels. All 12 scripted and all 12 paid characters completed both kinds of work in the opening, switching when the first two orders filled. No character was assigned a profession.

## Final comparison

The first two completed products agreed with the prediction in every final session. All four matched contrasts replicated on all three seeds in both stages. The later supply changes caused the expected pair of roles in 12/12 scripted and 11/12 paid sessions. The [timeline data](role-trials.csv) record 30 scripted and 29 paid role changes across the final sessions.

| Profile | Prior successes | Curiosity | Opening on all three seeds | Paid switches on 42701 | 42702 | 42703 |
|---|---|---|---|---|---|---|
| 0 | Gathering | Low | Gather twice, craft twice | G → C | C → G | G → C |
| 1 | Gathering | High | Craft twice, gather twice | G → C | C → G | G → C |
| 2 | Crafting | Low | Craft twice, gather twice | G → C | C → unconfirmed | G → C |
| 3 | Crafting | High | Gather twice, craft twice | G → C | C → G | G → C |

G means gathering and C means crafting. The last three columns show the later shortage windows. The scripted results matched the table except that profile 2 on 42702 also confirmed the final gathering role. In the paid session the oak harvest started 491 ms before the reset. Both logs reached inventory, but only the birch harvest started and finished inside that window. The test therefore counts one miss.

**Production and retention differed.** The final paid characters got credit for 95 of 96 requested products. Only 66 were still held at the respective window ends. Characters sometimes consumed promised materials in other projects. A useful follow-up is to test retaining these materials until transfer, expiry or renegotiation. Neither an inventory gain nor a role label proves a delivery.

## Results by stage

Each row covers the same four profiles in each of three independent worlds. The [per-session data](role-trials.csv) include both failed paid comparisons. The scripted model initially suggested idle. All later scripted comparisons gave every character the same competing harvest suggestion.

| Comparison | Predicted first pair | Switched with shortages | Products credited | Held all four during opening | Still held at checks | Interrupted harvests or crafts |
|---|---:|---:|---:|---:|---:|---:|
| Initial Echo | 12/12 | 12/12 | 96/96 | 12/12 | 96/96 | 8 |
| Initial paid | 4/12 | 2/12 | 46/96 | 10/12 | 26/96 | 35 |
| Intermediate Echo | 12/12 | 12/12 | 96/96 | 12/12 | 96/96 | 0 |
| Second Echo | 12/12 | 12/12 | 96/96 | 12/12 | 96/96 | 0 |
| Second paid | 11/12 | 6/12 | 77/96 | 12/12 | 56/96 | 38 |
| Final Echo | 12/12 | 12/12 | 96/96 | 12/12 | 96/96 | 1 |
| Final paid | 12/12 | 11/12 | 95/96 | 12/12 | 66/96 | 4 |

### Usage and safety

| Comparison | Decisions | Jev attempts | OpenAI attempts | Missing planner reports | Estimated USD | Forced exits after saving |
|---|---:|---:|---:|---:|---:|---:|
| Initial Echo | 831 | 0 | 0 | 0 | 0 | 8 |
| Initial paid | 878 | 878 | 57 | 6 | 0.09643 | 5 |
| Intermediate Echo | 840 | 0 | 0 | 0 | 0 | 7 |
| Second Echo | 833 | 0 | 0 | 0 | 0 | 7 |
| Second paid | 890 | 887 | 43 | 3 | 0.08412 | 10 |
| Final Echo | 826 | 0 | 0 | 0 | 0 | 8 |
| Final paid | 871 | 871 | 49 | 4 | 0.08920 | 8 |

Health stayed at 20 with no deaths or region errors in either final stage. Every final observation and server check showed at least eight protected logs. One scripted harvest stopped when the reset supplied the missing log. Forced exits mean the process was still alive after the 12-second shutdown grace period. All 24 final sessions wrote their updated scorebooks after scoring. None needed a replacement run.

Across all 36 paid sessions, the [meter and cost calculation](../apps/run-bot/scripts/staged-bot.mjs) recorded 2,636 Jev and 149 OpenAI attempts. The maximum per session was 81 and 7 respectively. Estimated cost was $0.26975 excluding 13 missing planner reports. The final comparison included 964,850 Jev input tokens and 168,928 planner input tokens, including 132,736 cached planner tokens. The models were `jev-1.14.0` and `gpt-4.1-mini-2025-04-14`. Historical comparison rates per million tokens were $0.042 for Jev input and $0.40, $0.10 and $1.60 for ordinary input, cached input and output on the planner. These estimates do not establish a cost saving.

Type checking and 4,905 tests passed. One timing check exceeded its limit during concurrent server startup. It passed with the same limit on the full rerun after shutdown. The general reader returned the same timeline from a full trace and its compact version.

## What counts as evidence

A role describes repeated completed work. It never enters the character's prompt or saved profile. A single cut, intention, interruption or batch of four planks cannot establish one. The [offline reader](../apps/run-bot/scripts/role-history.ts) requires two consecutive contributions of the same type at distinct times. It records the first and confirming times and starts a new episode after 30 seconds without contributions. This measures short bouts of work. Persistent specialization over multiple game days remains in Task 29.

### Checks set before the paid comparison

1. Within each of three seeds, compare all four combinations of low/high curiosity and eight prior successes gathering/crafting. With both kinds of work available, predict the first two distinct requested products will come from the practiced skill at low curiosity and the less familiar skill at high curiosity. A mixed or incomplete pair misses. Each of the four one-factor comparisons must show the predicted reversal in all three scripted worlds and at least two of three autonomous worlds. Record the whole opening sequence, including any change as orders fill.
2. Without changing the character, supply one pair of products and leave the other pair missing, then reverse the shortage. Require two confirmed products in each new window in the correct order. Require every scripted character and at least three of four autonomous characters **on each seed** to switch. These interventions isolate response to need. They do not count as autonomous order completion.
3. Check fresh histories, equal starts, complete traces, both paid providers and per-session caps. Require no deaths, health loss, region errors or depletion of the eight-log spruce reserve. Report decisions, usage, cost, interruptions, completion and failures separately.

## What changed

When free to choose among verified outstanding promises, [followUp](../packages/minecraft-brain/src/work.ts) now compares up to four of the earliest due missing products. The available action has to pass the existing skill checks. Its value combines the smoothed success rate from the character's existing scorebook with a curiosity bonus that shrinks with experience.

```
(successes + 1) / (attempts + 2) + curiosity / sqrt(1 + attempts)
```

An untried skill starts at 0.5 before curiosity. Eight successes in eight tries raise that estimate to 0.9 while cutting the bonus to one third. The existing scorebook updates after successful and failed attempts. Close deadlines take priority. Otherwise speculative searches rank below available work. The comparison submits one proposal and adds no model invocation, private prompt fields or saved role state.

The [action selector](../apps/run-bot/src/brain.ts) lets a ready, more urgent shortage compete with optional plans. A competing search cannot claim that priority. A [running operation](../apps/run-bot/src/ongoing-work.ts) keeps its vote during a valid start, progress, live digging and the brief wait for pickup. Setup and receipt use the existing 1.5-second progress window. A planner refresh can preserve that vote only if the need is still present. A satisfied order, stale progress, new danger, speech, external task change or protected goal releases it. Emergency actions retain priority.

## Matched setup

Every session starts a fresh Worker on staged Minecraft with an iron axe, eight protected spruce logs, one acacia log, one jungle log and the same two observed plank recipes. The character has four equally due one-item promises to an absent customer. Oak and birch must be gathered. Acacia and jungle planks can be crafted immediately. The recorded prior is synthetic, with no saved memories or learned chains. Character name, age settings and the rest of the profile stay fixed.

| Seed | Log distance along z | Order insertion | Later shortages |
|---|---|---|---|
| 42701 | 3 blocks | Logs first | Logs then planks |
| 42702 | 4 blocks | Planks first, reversed | Planks then logs |
| 42703 | 5 blocks | Interleaved | Logs then planks |

The [runner](../apps/run-bot/scripts/role-trials.mjs) rotates profile order between worlds. It waits 14 seconds after log creation for the opening, then 10.5 seconds for the log shortage and 7.5 seconds for planks, reversing those two windows on 42702. The same bot stays connected through both resets of the platform, position and inventory. Scoring includes the opening actions from launch even if the first log entry precedes the parent's readiness check.

The [audit](../apps/run-bot/scripts/role-audit.mjs) requires an observed shortage, a corresponding skill start and completion, evidence of collection or a matching craft gain, and independent stock evidence. Each missing product counts once per window. It checks saved success counts, server inventory before and after, and the entire trace for safety. Each row can earn eight distinct product credits across the three windows. History times are milliseconds from the first observation to confirmation. The audit counts only the requested products. The general reader can also describe placement, processing and storage when their outcomes are logged.

## What the first runs exposed

A one-seed scripted pilot checked the fixture before comparison. With Echo suggesting idle, all 12 full local sessions produced their predicted opening pair and switched with supply. Eight harvest attempts were interrupted and subsequently retried. In the first 12 paid sessions, the expected pair appeared only four times and only two characters completed both later pairs. The two curiosity contrasts succeeded on zero and one seeds respectively. Neither experience contrast succeeded on any seed.

Two failures were visible in the traces. The initial work proposal could disappear from the next vote while the character was finishing a harvest. After a break, the bot could then craft or redirect to the next log before collecting its first one. Also, a plan to find storage or travel to a customer could hide unresolved orders when local supplies changed. The first correction preserved the vote and kept feasible orders visible. A second change allowed competition against weaker plans and continued work after an advisory planner refresh when the need persisted.

The first paid stage recorded 35 interrupted harvests or crafts and 13 separate successful pickup actions. Ten characters briefly held all four opening products. A separate pickup does not turn a cancelled harvest into a completed harvest for scoring. The strict production count deliberately understates acquisition in such cases. The intermediate scripted test with a competing harvest suggestion produced 96/96 requested outputs in 840 decisions with no interrupted harvests or crafts.

The second paid comparison produced 11/12 predicted opening pairs. The four contrasts passed on 2, 3, 3 and 2 seeds respectively. Only 2/4, 3/4 and 1/4 characters switched on seeds 42701–42703. A new suggestion for an action already underway could replace the remembered choice. Later ticks then lost the evidence for continuing it. All 12 held the opening products together at least once, but only 56 of 96 requested products remained at the ends of the windows.

The next revision checked the executor's current job directly, independent of the previous vote. A block change preceding the observation that started that job no longer interrupts it again. A new change at the same block still counts. The [crafting skill](../packages/minecraft/src/skills/craft-item.ts) identifies a named batch while its inputs are in use. A scripted check was stopped after three sessions when the low-curiosity crafter on 42703 alternated C–G–C–G. The first output was already in inventory while the skill was closing. The selector now considers the next shortage immediately after receipt. The full matrix was restarted from fresh histories.

### Measurement details

The scoreboard separates credited production, possession of all four opening products at one time, and products held at the ends of windows. A character can spend some output before the next inventory check. The four products are for an absent customer. These trials cannot demonstrate delivery, social reputation or long-term division of labour.

The fixture clears and restores inventory with consecutive server commands. In the second paid comparison on 42703, profile 2 had one empty inventory observation 77 ms into a 97 ms reset. The audit now reports the raw minimum and empty reset count separately. It excludes only a completely empty sample inside a recorded reset with at least eight reserve logs immediately before and after and intact server counts. The unadjusted observation remains in the results. This changed no scoring of work or role switches. The second comparison still failed.

## Reproduction

Run from the repository root with the existing local Docker Minecraft snapshot. Run the paid stage only under a valid allowance. Each invocation prints a private temporary directory. Use its path in place of `TRIAL_DIRECTORY`.

```sh
pnpm lint
pnpm test --maxWorkers=2
node --experimental-strip-types apps/run-bot/scripts/role-trials.mjs --pressure
node --experimental-strip-types apps/run-bot/scripts/role-audit.mjs TRIAL_DIRECTORY
node --experimental-strip-types apps/run-bot/scripts/role-trials.mjs --paid
node --experimental-strip-types apps/run-bot/scripts/role-audit.mjs TRIAL_DIRECTORY
node --experimental-strip-types apps/run-bot/scripts/role-history.ts TRIAL_DIRECTORY/*/logs/*.jsonl
```

Echo is scripted. With no flag it suggests idle. With `--pressure` it suggests harvesting, collecting drops, then idle as available to every profile. Paid sessions use the normal Jev and OpenAI decision paths with no scripted choices. A separate [meter](../apps/run-bot/scripts/experience-meter.mjs) caps each run at 90 seconds, 240 Jev attempts and eight OpenAI attempts, including retries. Only the disposable trial profiles and synthetic histories are used.

The audit writes CSV and exits unsuccessfully for failed comparisons. Its checks also rejected altered copies with a missing harvest receipt, an interrupted harvest, the wrong prior, a lost reserve item or a mismatched seed. The reader accepts compact or full logs, processes one line at a time and starts a fresh timeline for each input file.
