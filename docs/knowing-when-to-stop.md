# When should a character stop and do something else?

21 December 2026 · [Roadmap](roadmap.md) · [Original experiment](commitment-trials.md) · Research and offline analysis only

**Recommendation.** Keep the obligation to maintain eight logs. Once the bot has eight, collecting another earns zero credit toward that obligation. A building project, promise or other need can still make the next log valuable. At the next safe decision point, compare work against those remaining needs. Give the model a decision only if local evidence leaves a meaningful choice unresolved.

## Why the bot kept chopping

I rechecked the three updated runs from the [matched trials](commitment-trials.csv). Of 100 starts of the supplied timber routine, 92 occurred with at least eight logs already in inventory. They fall into five groups.

| State logged on the start tick | Forest | Plains | Slope | What to test |
|---|---:|---:|---:|---|
| All steps of the recorded plan had ended | 2 | 8 | 25 | Does selection still favour the old activity while the next plan is pending? |
| Both quantities in the oak and spruce condition were met | 0 | 0 | 28 | Recheck with the parser fix already in the working tree. |
| The timber step required sticks, sometimes also planks | 18 | 0 | 0 | Can this routine itself produce the requested outcome? |
| The step still required more birch logs | 0 | 5 | 0 | Does a generic timber routine actually advance the species target? |
| Another step was active | 5 | 0 | 1 | Inspect prerequisites and independent motives before suppressing these. |

The fast model won all 35 starts with an exhausted plan. In 31 of those cases the same plan and completed step count were already present on the preceding tick. The local motor region won all 18 starts with stick requirements. **Changing only the model prompt would leave both the local validation problem and the old parser problem unresolved.**

The routine performs two log harvests. It has no crafting step. In a direct check of [routineProblem](../packages/minecraft-brain/src/conditions.ts) on both the trial build and current build, a routine promising two logs with `nearest:log` passed a request for eight sticks. Replacing its targets with `nearest:oak_log` caused rejection. The concrete log check misses the family name. Compound requirements bypass this check too. Harvesting may supply a prerequisite for crafting. Only treat it as that prerequisite when more input is actually needed.

**Counting method.** Select main-channel `started` events for `gather_timber` within each 600-second window. Count mixed logs with [carriedFamilyCount](../packages/minecraft/src/resources.ts). Inspect the [logged goal](../packages/core/src/brain-loop.ts), its active step, winner and inventory. For the compound group, 23 steps named the routine and five named harvest. Both quantities held under the corrected parser. The earlier 628 figure counts repeated observations, while 28 counts starts. Logged goals reflect the end of the decision tick. These associations cannot establish motive or predict what a different decision would have caused. No category is a count of proven waste.

## What to borrow from research

| Evidence | Application to Familiar |
|---|---|
| In a human experiment, people reduced choices leading to a food they had just eaten to satiety more than choices leading to another food. [Valentin, Dickinson and O’Doherty, 2007](https://pmc.ncbi.nlm.nih.gov/articles/PMC6672546/) | Revalue the outcome as needs change. Preserve the learned ability to harvest so it can be used again. |
| In two human foraging experiments, people adjusted when they left a resource patch as the returns available elsewhere changed. [Constantino and Daw, 2015](https://www.princeton.edu/~ndaw/cd15.pdf) | Compare the next useful gain with the best feasible alternative, including travel and switching time. In Minecraft a forest may remain plentiful while the value of extra wood falls. |
| The expected value of control theory weighs potential payoff against the cost of mental effort. [Shenhav, Botvinick and Cohen, 2013](https://www.princeton.edu/~ashenhav/Publications_Presentations_files/Neuron%202013%20Shenhav.pdf) | Use a costly decision when better reasoning could change an important outcome. The analogy needs independent validation for LLM calls. |
| [Jadex maintenance goals](https://www.activecomponents.org/download/docs/releases/jadex-3.0.69/jadex-mkdocs/guides/bdiv3/07%20Goals/) can stay idle while their condition holds and resume on violation. | Monitor a reserve cheaply while other actions run. Use the same threshold to start and finish replenishment unless repeated threshold crossings justify a buffer. |
| In Minecraft, [Voyager](https://voyager.minedojo.org/) separates task verification from choosing the next challenge. [WISE, 2026](https://arxiv.org/abs/2606.12852) reprioritizes tasks when relevant opportunities appear. | Verify observable outcomes locally. Let existing commitments and newly available opportunities compete when work ends. Voyager's exploration objective differs from a society simulation. |
| In Crafter, [Learning When to Plan](https://arxiv.org/abs/2509.03581) found benefits from training agents to vary planning effort. [Lefebvre and Durand, 2026](https://proceedings.mlr.press/v306/lefebvre26a.html) analyze the tradeoff between deliberation cost and errors during prolonged commitment. | Separate the frequency of expensive reasoning from observation and safety checks. Neither study establishes safe skip rates for Familiar. |
| In a retrieval experiment, agents often identified useless results but kept requesting them. An enforced stopping rule changed behaviour. [Judged Useless, Queried Anyway, 2026](https://arxiv.org/abs/2610.06191) | Connect verified success or failed progress to action eligibility. The paper's specific retry count has no demonstrated relevance to Minecraft. |

## A minimal change to test

1. **Verify the outcome.** Use the existing [motor completion check](../packages/region-motor/src/motor-area.ts) and [resource names](../packages/minecraft/src/resources.ts) for both planning and execution. A completed list of steps with a still-unmet goal calls for recovery. An unreadable condition remains unknown.
2. **Remove only the satisfied reason.** For a minimum, compute `shortfall = max(0, required − available)`. The benefit of an action toward this minimum is the decrease in shortfall. Keep the [reserve](../packages/minecraft/src/reserve.ts) active. If a known recipe will consume two logs and the bot has nine with eight reserved, it needs just one more. A free-standing proposal for a higher quota needs evidence of another use.
3. **Redirect at a safe boundary.** Before the next routine start or chain step, retire support from finished work. Reuse the [goal stack](../packages/core/src/workspace.ts), [needs](../packages/minecraft-brain/src/needs.ts), promises and existing selection process. Prefer a feasible pending task. Rest or exploration remains possible when nothing is pressing. Urgent danger still interrupts immediately.
4. **Ask only when needed.** Reuse the [planner wake conditions](../apps/run-bot/src/brain.ts) for ambiguity, new instructions, conflicting priorities or failed progress. A goal ending should allow the next useful action without requiring a new model request every tick. Record which need or commitment justified a repeat.

## Why only nine calls were skipped

The [fast decision guard](../apps/run-bot/src/commitment.ts) covers planned approaches to specific positions using `go_to` or `harvest`. Of 4,200 actual fast calls in the updated runs, 3,897 were outside even this first action and position requirement. This includes 1,186 during timber routines and 968 during searches. The [audit](../apps/run-bot/scripts/commitment-audit.ts) found 2,178 apparent continuations, yet 81 had a recorded switch. The nine actual skips are separate from calls made.

**Test named search first in shadow mode.** I screened the 968 search calls using consecutive observations with the same named target, no main skill event on the preceding tick, a matching prior planned step, 0.2–8 blocks of movement, stable inventory and food, no health loss, and quiet safety readings including prior interruption signals. Of 152 matches, one switched to returning home through the motor region. Four had a changed goal or step by tick end. Of the 152, 147 concerned chests. These observations came from just 11 distinct plan steps. Moving can mean walking in circles, and [fast model answers](../packages/region-instinct/src/instinct-region.ts) also influence other signals. This screen identifies cases to test, with no demonstrated savings.

## Verification order

1. Replay the same proposed actions against the corrected parser. Then add the routine outcome check and retirement of completed work separately. Record the reason for each changed choice.
2. Test a character with eight logs and an outstanding delivery. Measure time to the first useful action and delivery completion. Repeat with seven logs, a known recipe needing surplus, a competing urgent need, and no pending task. Check that replenishment resumes after a loss.
3. Keep calls enabled while recording which would be omitted. Inject a message, danger, a blocked route, a goal change and a newly visible target. Check responses and downstream signals. Require actual search progress and current local support before any live omission.
4. Compare repeated matched worlds on useful tasks completed per bot-hour, time at reserve, response delays, deaths, requests and cost per completed task. Separate task selection changes from inference changes. Avoid rewarding excess inventory or idle time.
