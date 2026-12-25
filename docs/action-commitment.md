# When should a bot interrupt its work?

**Implementation and controlled tests · 2026-12-21 · [Roadmap 09 and 14](roadmap.md)**

Keep a useful action running through its current step. Reconsider it when the situation changes. A bot now keeps harvesting when it spots the same block again. This decision runs locally. See the [controlled tests](#controlled-minecraft-tests) and [decision audit](#when-could-a-model-call-be-skipped).

## What happened in the daytime comparison

I matched starts with terminal skill events for each bot in the [two four-minute trials](roadmap.md#daytime-comparison). I checked the running target, winning proposal and candidates dropped during selection on the interruption tick. Each interruption counts once, even when several regions proposed the same skill.

| Observation | Earlier prompts | Phase 2 |
|---|---:|---:|
| Direct harvests interrupted / started | 9/17 | 40/52 |
| Of those interruptions, a sighting triggered a walk toward oak | 1 | 25 |
| Of those walks, the running harvest named the identical block position | 0 | 18 |
| Saved routines interrupted / started | 6/6 | 3/3 |
| Of those interruptions, a candidate for the routine lost the head to a glance after winning another channel | 3 | 3 |

**Duplicate movement.** [Harvest](../packages/minecraft/src/skills/harvest.ts) already approaches a block, checks it again, digs and collects drops. [Spotting a watched object](../packages/neuromodulators/src/acetylcholine/focus-region.ts) can independently request movement. In all 18 exact matches, a new `go_to` started. Sixteen switches happened on the next decision tick and 14 were Gamma's. Only explicit matching positions counted. A request for the nearest oak could resolve to a different tree. These are opportunities to test, not 18 proven recoverable harvests.

**Wrong routine.** Four of the nine starts came from one control plan. It selected `harvest_then_harvest_11` to get two oak logs. The saved steps targeted oak leaves and a grass block, with grass as the success test. Three switches sent the bot toward oak. Protecting that entire plan could prolong the mistake. Across all nine attempts, eight stopped on step one and one crafted a sword before the attack step was interrupted.

**A glance can cancel work.** [Selection](../packages/basal-ganglia/src/channels.ts) drops a candidate that wins only some of the body parts it needs and reruns the contests. In six cases a matching routine name lost the head to `look_at`. Five looks followed sounds and one followed a newly visible block. In three of those cases the main action became idle. Reading only the main winner hides the conflict. One of the six also involved the wrong routine above. A matching name alone does not prove the same target would have continued.

## What the offline experiment established

Direct [harvesting](../packages/minecraft/src/skills/harvest.ts), crafting and attacking set `demanding`. The [routine wrapper](../packages/core/src/chain.ts) combines body requirements and some flags but omits this one. The [gaze controller](../packages/minecraft-brain/src/colliculus.ts) therefore treats the bot as available for ordinary distractions. [Its existing rule](../packages/region-brainstem/src/colliculus-region.ts) still allows sufficiently strong contact and rapidly approaching objects through during demanding work.

I ran the gaze controller in isolation with default settings, primed its sound history with the preceding observation and supplied the recorded state and running action. For each of the six cases I compared the original wrapper with a copy marked demanding only if every step was demanding. All six qualified.

| Check | Original | With the flag |
|---|---:|---:|
| Reproduced the recorded look target | 6/6 | 0/6 |
| Proposed any look | 6/6 | 0/6 |

This isolates the gaze decision. It cannot predict the next winning action, later observations or completed tasks. The flag also affects [arousal](../packages/minecraft-brain/src/reticular.ts). Effects on sleep and wakefulness over full game days remain unmeasured. The experiment used no hosted inference and changed no runtime code.

## What other systems do

| Precedent | Lesson for Familiar |
|---|---|
| [Mineflayer CollectBlock](https://github.com/PrismarineJS/mineflayer-collectblock/blob/master/src/CollectBlock.ts#L15-L25) approaches a block and mines it within one operation. | Let the current harvest own the approach. Spotting the same block confirms the target. |
| [Baritone](https://baritone.leijurv.com/baritone/api/process/IBaritoneProcess.html) tells a process whether path execution can pause safely this tick. | Separate deciding to switch from when ordinary work can safely stop. Recheck between steps. |
| [Unreal behavior trees](https://dev.epicgames.com/documentation/en-us/unreal-engine/behavior-tree-node-reference-decorators?application_version=4.27) let a changing condition abort the current branch, lower-priority branches or both. | Give danger, failure and goal changes explicit authority to interrupt. Keep unrelated cues local. |
| [SayCan](https://say-can.github.io/) considers both usefulness to the instruction and feasibility in the current state. [Voyager](https://arxiv.org/abs/2305.16291) uses execution feedback and verification in Minecraft. | Check whether a saved routine can achieve the requested effect before starting it. Verify the outcome in the world. Use local checks where the evidence is explicit. |
| [Sutton, Precup and Singh, §4](https://all.cs.umass.edu/pubs/1999/sutton_ps_AI99.pdf#page=17) compare expected return from continuing and switching. [Harb et al.](https://cdn.aaai.org/ojs/11831/11831-13-15359-1-2-20201228.pdf) study a cost for switching. | Familiar already has [persistence and switching terms](../apps/run-bot/src/brain.ts). Their scores are heuristic. There is no evidence here for a universal duration or a larger bonus. |

## Implemented behaviour

- **Movement.** The [arbiter](../apps/run-bot/src/brain.ts) keeps the sighting signal and removes a duplicate walk proposed by attention, reward or instinct before the body parts are assigned. It requires a viable harvest at the identical explicit position. A new goal or step, stale progress, displacement, a stuck path, a decision to leave or a full-urgency request releases the restriction. A different block remains eligible. Automatic and nearest targets lack a reliable identity at selection time.
- **Routine selection.** [Step validation](../packages/minecraft-brain/src/conditions.ts) compares simple inventory conditions with the saved outcome and named harvesting or crafting steps. It rejects clear contradictions such as targeting leaves and grass for an oak log. The check also applies to the [action menu](../packages/minecraft-brain/src/decision-menu.ts), active motor step and final vote. The planner can reconsider an incompatible step without dropping the requested outcome. Uncertain drops, intermediate products, compatible item families and incremental gains remain eligible. Compound conditions and free text are outside this check.
- **Concentration.** [Learned chains](../packages/core/src/chain.ts) inherit `demanding` only when every step requires it. Mixed chains keep their existing behaviour. [The live loop](../apps/run-bot/src/loop-mode.ts) rechecks the original goal and step between actions. If the step has finished or the task changed, the remaining steps are interrupted. The executor still checks the next action's preconditions. Automatic resumption after an interruption remains open.
- **Progress and interruption.** For a positioned harvest, [progress](../packages/minecraft-brain/src/progress.ts) means a new closest approach, a successful dig or a higher count of the observed block item. Pacing and unrelated rewards no longer renew that attempt. [Harvest](../packages/minecraft/src/skills/harvest.ts) cancels its approach if the block changes type and checks the live block again before digging. An urgent replacement can start even when the previous action times out on the same tick.

## Controlled Minecraft tests

The control was a copy of the working build immediately before these changes, including the swimming correction. Each pair used one freshly generated local Minecraft 1.21.11 world. Both builds ran in succession with a reset platform, inventory, bot connection and decision state. The updated build went first on even seeds. Tests used peaceful daytime, an iron axe, one bot and oak placed five, six or seven blocks away. There were no hosted calls, inherited histories or chest withdrawals.

| Case | Control | Updated |
|---|---:|---:|
| Completed a one-block harvest after a same-block cue | 0/6 | 6/6 |
| Completed a two-block learned routine after an ordinary sound | 0/6 | 6/6 |
| Logs in inventory across the two cases | 0 | 18 |
| Left a replacement birch block intact | 0/3 | 3/3 |

- **Seeds 4201, 4202 and 4203** tested movement and focus. **Seeds 6172, 6173 and 6174** repeated both after the progress and target-loss changes and added the replacement test. The final menu and alias checks were covered by automated tests.
- **Method.** Start work through the skill executor. After 160 ms give the arbiter a continuation at urgency 0.26 plus either a confirmed sighting from the focus controller or a synthetic sound from the gaze controller. Execute the winner and observe through completion. The control switched to walking or looking in every case. In the third case replace the target with birch during the approach. The control mined the birch. The updated bot reported a failed harvest and preserved the replacement.
- **Scope.** These are matched tests of specific interruptions with real movement, mining and pickups. The prepared terrain deliberately limits environmental variation. The scripted vote ends after one decision and gives the control no further attempt. The results cannot establish long-run yield, natural decision frequency, intelligence, safety or cost efficiency.

## When could a model call be skipped?

The [offline audit](../apps/run-bot/scripts/commitment-audit.ts) evaluates progressively stricter filters on full traces. A switch is a recorded main action that names a different skill or target. Each cell gives eligible decisions followed by observed switches.

| Cumulative filter | Earlier daytime prompts | Phase 2 daytime | Separate 14 December session |
|---|---:|---:|---:|
| Recorded engine decisions | 1,556 | 1,458 | 4,009 |
| Same ongoing travel, search or harvest and unchanged goal step | 1,201 / 40 | 879 / 50 | 3,103 / 57 |
| Closer to an explicit walk or harvest position | 114 / 4 | 150 / 14 | 200 / 21 |
| Stable inventory and no selected hazard, message or interruption signals | 84 / 3 | 97 / 3 | 49 / 3 |
| The active plan requests that exact action | 26 / 0 | 27 / 1 | 40 / 0 |
| Motor proposes it and no layer-zero proposal competes | 25 / 0 | 20 / 0 | 31 / 0 |

The one switch at the planned-action filter was a local movement cue to a different destination. The strictest filter identified **76 of 7,023 decisions (1.08%)** with zero observed switches. This is a retrospective count. Signals and proposals in the final trace may be unavailable when a live request starts. Model answers also update other signals. Omitting a call can change later decisions even when the recorded winner continued.

**Decision.** Leave inference scheduling unchanged. If revisited, first record eligibility at request time, then compare actual skips against normal decisions on separate seeds. Keep reflexes running every tick and measure response to damage, low air, new messages and goal changes. Count task failures and total provider cost alongside saved calls.

Run the audit after `pnpm build` with one or more full log paths, for example `node apps/run-bot/scripts/commitment-audit.ts logs/*-2026-12-14T13-39*.jsonl`. Compact traces omit required information.
