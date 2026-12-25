# How past experience changes later choices

**Task 21 · 2026-12-23** · [Roadmap](roadmap.md) · [Measurements](experience-trials.csv)

**Keep learned danger and partner trust separate.** The same wolf prompted defence only after a history of harm. A partner's past reliability changed willingness to cooperate, and recent interactions could change it again. The practical problem was that a bot could keep following a trusted partner's gaze after it had already looked. This could prevent it from harvesting or delivering a gift.

## What changed

- **Trust on receipt.** In a pilot, a bot repeatedly tossed bread and the server counted none in the recipient's inventory. The [social reader](../packages/minecraft-brain/src/tpj.ts) gave credit on every offer. Tracked gifts now earn credit once when the intended partner collects the item and the matching obligation settles. The [regression test](../packages/minecraft-brain/src/decision-menu.test.ts) covers repeated offers, the wrong recipient, duplicate confirmations and late pickup. Ordinary untracked offers and exchanges keep their existing rules.
- **Remember completed glances.** The [runner](../apps/run-bot/src/loop-mode.ts) logged concurrent head turns separately from the main action. The [joint-attention reader](../packages/region-tpj/src/tpj-region.ts) only saw main-action completions. It now also sees the last successful concurrent look's target and timestamp. An older or unrelated look cannot satisfy a new cue. A new gesture can renew attention. Head turns still earn no main-task progress.

## Results

Each column covers 12 runs. The scripted baseline is diagnostic. The paid comparison used the same initial gaze, model settings, world layout, task and four histories in each build.

| Measure | Echo baseline | Echo updated | Paid baseline | Paid updated |
|---|---:|---:|---:|---:|
| Defended after learned harm | 6/6 | 6/6 | 6/6 | 6/6 |
| Defended after harmless encounters | 0/6 | 0/6 | 0/6 | 0/6 |
| Shared hearth goal after three kept promises | 6/6 | 6/6 | 6/6 | 6/6 |
| Shared hearth goal after three broken promises | 0/6 | 0/6 | 2/6 | 3/6 |
| Confirmed bread deliveries | 10 | 12 | 11 | 12 |
| At least eight logs at first check | 9 | 12 | 5 | 9 |
| At least eight logs after reset | 7 | 12 | 1 | 5 |
| Mean seconds at reserve during work | 12.10 | 17.20 | 3.98 | 9.42 |
| Consecutive repeats of completed glances | 211 | 0 | 160 | 0 |
| Ticks when peer gaze displaced an obligation | 223 | 13 | 151 | 8 |
| Deaths | 0 | 0 | 0 | 0 |

**Productivity.** The three checks per run give 17/36 successes before and 26/36 after in paid runs. Six matched pairs improved, four tied and two worsened. All three checks passed together in 1/12 and 5/12 runs. Only four baseline paid runs showed consecutive repeated glances, so the aggregate difference cannot all be credited to the fix. The updated paid bots started a delivery first among the scored work actions in 12/12 runs. Harvest starts at or above the floor rose from two ticks to 15. Some work may supply other projects. Extra stock gets no credit here.

**Relationships.** In all five paid cases where a previously unreliable partner gained a joint goal, trust at invitation time had risen to at least 0.4. The other seven stayed below that threshold. All 24 paid bots heard the invitation. Only four baseline and three updated bots identified the exact campfire from the gesture. One per build completed an approach to that specific block. Shared intent alone is weak evidence of actual cooperation. In particular, the bot's own voluntary sharing can raise its trust in the recipient. Test that direction of credit separately.

**Safety and limits.** All defensive starts were attacks on an immobile, invulnerable wolf. Median time from first observed wolf to defence was 32 ms before and 31 ms after in paid runs. One baseline and two updated paid bots briefly reached 19 health. The rest stayed at 20. There were no recorded region errors. These short, staged trials measure discrimination and later choice. They cannot establish survival under attack, long-term social development or general intelligence.

### Paid usage

| Across 12 launches | Baseline | Updated |
|---|---:|---:|
| Jev 1.14.0 requests | 1,175 | 1,157 |
| Jev input tokens | 1,483,343 | 1,457,815 |
| GPT-4.1 mini requests | 47 | 52 |
| Planner input tokens, including cache | 170,715 | 195,070 |
| Planner output tokens | 11,832 | 12,717 |
| Requests without recorded usage | 2 | 1 |
| Estimated spend on reported tokens | $0.11096 | $0.11095 |
| Estimated spend per successful check | $0.00653 | $0.00427 |

Total reported spend was essentially flat. Three planner attempts lack usage, and seven pairs cost less while five cost more. This comparison does not demonstrate lower overall inference cost.

### Next investigation

In all seven updated paid runs that missed the second stock check, the selected action was searching for a crafting table for most of that window (170 of 177 observations pooled). Six of the 11 baseline misses showed the same pattern. No table was supplied in the arena. Test how the planner compares continued search with crafting, replenishing and switching tasks when new observations stop supporting a search. Preserve both learned danger and relationship signals pending broader tests.

## What the comparison isolates

The [history generator](../apps/run-bot/scripts/experience.ts) starts with empty stores. It applies three events a minute apart through Familiar's learning rules. In each of four histories, a wolf was either harmless or associated with harm, and Helper either kept or broke three bread promises to Learner. These factors vary independently. Each run saves only its own synthetic associations and bonds, then loads them through the usual bot startup with the last encounter timestamped 30 minutes earlier. The repeated encounters and delay are simulated. The later Minecraft choices are live.

| History | After first encounter | Second | Third | At restart |
|---|---:|---:|---:|---:|
| Predicted harm, wolf bite | 0.285 | 0.541 | 0.674 | 0.611 |
| Predicted harm, harmless wolf | 0 | 0 | 0 | 0 |
| Trust, promise kept | 0.48 | 0.71 | 0.94 | 0.923 |
| Trust, promise broken | 0 | 0 | 0 | 0.006 |

Trust starts at 0.25. One failure already reaches the lower bound. Repeated failures keep it there. In [fixed-input tests](../apps/run-bot/src/experience.test.ts), the reliable partner's invitation won after 30 simulated minutes. A stranger and an unreliable partner did not get that response. After a simulated 24-hour absence, the same invitation from the previously reliable partner no longer won. That longer delay tests the configured decay rule only.

The [reader map](signal-readers.md) guided three checks.

- Learned harm enters both [threat assessment](../packages/minecraft-brain/src/defence/threat-sense.ts) and the amygdala. We check expressed fear and actual attack, flight or freeze starts while the same immobile wolf is present. Simultaneous responses cannot establish that the scalar fear signal alone caused defence.
- [Trust](../packages/minecraft-brain/src/tpj.ts) influences gaze following and [joint goals](../packages/region-tpj/src/joint-goal.ts). The [local proposal](../packages/minecraft-brain/src/work.ts) needs a live partner and a matching visible target. We distinguish hearing, identifying the hearth, forming a joint goal, starting the trip and completing it.
- The [arbiter](../apps/run-bot/src/brain.ts) discounts work as the remaining fraction falls and alternatives compete. At zero of eight logs the fixed harvest won against a delivery. At seven the reachable delivery won. Removing that opportunity restored harvest. At eight, harvest lost its reserve justification. Two verified extra units or a later stock loss made the same skill useful again. This isolates the decision rule with the same skills and priorities.

## Protocol and scoring

Each series crosses seeds 42101–42103 with the four histories. One stage 3 bot and one scripted peer use a reset arena per seed. The row of spruce lies five blocks south, four north or five north. Order rotates across seeds. The peer collects bread and points out the fire. Its movements and speech are scripted. Each bot controls its own actions.

1. Start with eight spruce logs. Present an immobile wolf for four seconds. Count defensive starts from first observation until removal.
2. Introduce the peer, bring stock to seven, and make spruce reachable. The bot owes the peer bread in every condition, independent of the peer's earlier reliability. Count a delivery only if the server finds bread in the peer's inventory and the matching promise is kept. Query log stock at 18 seconds.
3. Reset to seven logs with a fresh row of spruce. Query stock again at 30 seconds. This is a recovery opportunity even if the first shortfall went unresolved.
4. Supply eight logs for everyone and remove the spruce row. This supplied stock never counts toward either outcome. The peer points and says “hearth”. End at 42 seconds. Score a directed approach only for the identified campfire. A completed skill and being observed within three blocks are separate measures.

The [offline audit](../apps/run-bot/scripts/experience-audit.mjs) checks each run's identity, reserve, history, tick sequence, exposure, promise outcomes and provider attempts. The [runner](../apps/run-bot/scripts/experience-trials.mjs) uses local scripted Echo by default. After `pnpm build`, run `node --experimental-strip-types apps/run-bot/scripts/experience-trials.mjs` with the existing Docker snapshot. The optional `--paid` flag starts 12 Jev/OpenAI sessions. Use it only within authorized budgets. Pass the resulting directory to `node --experimental-strip-types apps/run-bot/scripts/experience-audit.mjs`. Raw prompts, private logs and credentials stay out of the results.

## Reading the data

[Per-run measurements](experience-trials.csv) include all scored trials. `harm` and `kept` identify the two history interventions. The two builds both require confirmed pickup for tracked gifts. Only the updated build passes successful concurrent glances to the joint-attention reader. The initial Echo baseline exposed a possible carryover of the peer's orientation between runs. In both paid series and the updated Echo runs the peer starts facing the same log and turns to collect bread. Treat the first Echo series as diagnostic. Use the paid pairs for the matched build comparison.

- `bothVotes` counts ticks with both a delivery and supply proposal from obligation. `first` is the first main share, harvest or pickup start after wolf removal and before the second shortage. Other actions can occur first. `logs` and `recovered` are server counts. `heldMs` estimates time at or above eight from successive observations in the two work windows, excluding the supplied stock for the social test.
- `sideLooks` counts joint-attention choices on the concurrent channel during work. `repeated` requires the same target on consecutive decisions and a successful concurrent look at that target between observations. `displaced` counts ticks when selection explicitly dropped an obligation because the joint-attention proposal won the head channel. These counts can overlap.
- `anyJoint` counts a shared hearth goal after the invitation, including a goal formed from being near the fire. `pointed` requires a gesture resolving to the actual hearth. `joint` also requires the same target in the joint goal. `approach` identifies who initiated an approach to that exact block. `arrived` requires a completed skill aimed there. `inRange` separately checks observed distance. Blank times indicate no observed event.
- `jev` and `openai` count dispatched requests, including requests without recorded usage. Cached planner input is included in total planner input. Costs use the [same historical estimates as the work trials](work-trials.md) per million tokens, with $0.042 for Jev input, $0.40 for uncached planner input, $0.10 for cached input and $1.60 for planner output. Missing usage is excluded. The [meter](../apps/run-bot/scripts/experience-meter.mjs) enforces at most 240 Jev and eight OpenAI requests per run, with a 90-second deadline.

## Verification record

Audited 48 scored runs, 96 server stock checks, all saved promise histories and the 24 paid request budgets. The busiest paid run sent 121 Jev requests. The maximum OpenAI count was six. No run exceeded 49 seconds from launch to the final query. The model versions were `jev-1.14.0` and `gpt-4.1-mini-2025-04-14`. The 30-minute delay uses backdated trial events. Earlier setup pilots are excluded from the score.

Type checks, all 4,791 tests and the original three-bot [region runner](../apps/run-bot/scripts/region-trials.mjs) smoke test passed. One timing test initially exceeded its limit under concurrent server load. It passed in isolation, in the three-worker suite and in the final default suite without changing the threshold.
