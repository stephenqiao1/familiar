# Frontopolar cortex (greatly enlarged)

The frontopolar cortex (Brodmann area 10, or rostrolateral prefrontal cortex) sits at the front tip of the hemispheres. Enlarged disproportionately in hominins, it tracks *what is not being done right now*: a primary goal suspended during a detour, a deferred intention waiting for its cue, and the unchosen alternative that might beat the ongoing course. In Familiar these jobs run in the every-tick `frontopolar` region (`@familiar/region-frontopolar`, writing `ws.frontopolar`) alongside `prefrontal` and `basal-ganglia` controls (`cortex.stack`, `cortex.worth`, `cortex.check`, `cortex.veto`).

## At a glance

![The areas of the frontal lobe, with the frontopolar cortex in gold at the very front tip](images/12-prefrontal-cortex-01.png)

- **Scale & wiring (Semendeferi et al., 2001):** the largest cytoarchitectonic area of the human prefrontal cortex—roughly twice the relative share seen in chimpanzees—with low cell-body density and wide dendritic arbors specialised for integrating signals exclusively from higher association areas (dorsolateral and orbitofrontal PFC, cingulate, temporal cortex and hippocampus).
- **Medial vs lateral split (Neubert et al., 2014):** medial BA10 shares connectivity with macaque cortex and default-mode/hippocampal hubs, whereas lateral BA10 has no macaque counterpart and links dorsolateral prefrontal, parietal and premotor control networks.
- **Evolutionary pressure:** foraging, tool-making and camp life split goals into nested detours across space and time—fetching a hammer stone without losing the nut-tree, making one tool to shape another, or pausing a trek to tend fire without restarting from scratch.

## Cognitive branching and prospective memory

![cognitive branching · pause the main goal, finish a detour, resume](images/13-frontopolar-cortex-01.svg)

- **Cognitive branching (Koechlin et al., 1999; Koechlin, Ody and Kouneiher, 2003).** Working memory alone gets overwritten by a detour, and task-switching forgets the prior task. At the apex of the frontal cascade—above premotor stimulus control, posterior contextual rules and mid-dorsolateral episodic rules—area 10 holds a pending primary goal in a protected waiting state while caudal areas execute a sub-task, then restores the exact step left, subject to a strict capacity of one or two suspended branches.
- **Prospective memory and self-managed structure (Burgess, Dumontheil and Gilbert, 2007).** Area 10 regulates the gateway between attending to the outside scene and checking internal deferred intentions ("when X appears, do Y"). Without external framing, loss of area 10 spares single-task rule following while causing task-capture on detours and missed prospective cues in open-ended multi-goal life.

## Counterfactual alternatives and reliability arbitration

![watching the road not taken · stay the course or switch](images/13-frontopolar-cortex-02.svg)

| Computation | Medial vs lateral role | Functional payoff |
| --- | --- | --- |
| Counterfactual evaluation & directed exploration | Ventromedial/medial PFC tracks ongoing value; lateral BA10 tracks the best *unchosen* option and uncertainty upside (Daw et al., 2006; Boorman et al., 2009) | Switches plans when an alternative pulls ahead instead of exploring at random |
| Habit vs deliberation arbitration | Lateral prefrontal and frontopolar cortex track prediction reliability of model-free habits vs model-based planning (Lee, Shimojo and O'Doherty, 2014) | Runs cheap habits when reliable and suppresses them when step-by-step deliberation is more trustworthy |
| Relational integration | Lateral BA10 combines separate step relations (local cost + downstream hazard) | Vets multi-step plans before committing to step one |

## For Familiar

Familiar splits frontopolar control between planner-time goal stacking, valuation and vetting (`cortex.stack`, `cortex.worth`, `cortex.check`, `cortex.veto` in [12-prefrontal-cortex.md](12-prefrontal-cortex.md)) and the every-tick, model-free `frontopolar` region (`createFrontopolarRegion` in `@familiar/region-frontopolar`, `layer: 1`, `everyMs: 0`, paired with `playerFrontopolar` in `packages/minecraft-brain/src/frontopolar.ts` and wired in `apps/run-bot/src/brain.ts`). Each tick `frontopolar` writes `ws.frontopolar` (`{ overrun, satisfiedAside, watchFor, cue, explore, note, deliberate, reliability }`) and shares `EXPLORE_SIGNAL` (`"explore"`) and `DELIBERATE_SIGNAL` (`"deliberate"`), configured under `frontopolar` in `bots.json` (`DEFAULT_FRONTOPOLAR`: `branch`, `prospective`, `alternative`, `arbitrate`, and `readers: { stack, planner, colliculus, loaded, habit, search }` at `1`; `SHADOW_FRONTOPOLAR` traces with `readers: 0`; `NO_FRONTOPOLAR` disables all modules; see [../../brain.md](../../brain.md) and `FRONTOPOLAR` in `pnpm brain-report`).

![the frontopolar extensions in Familiar](images/13-frontopolar-cortex-03.svg)

| Frontopolar mechanism | In Familiar | Built in |
| --- | --- | --- |
| Cognitive branching & `setAside` context | `createGoalStack` (`packages/basal-ganglia/src/goal-channel.ts`, `cortex.stack`) holds up to `STACK_DEPTH = 3` goals on `ws.goals` for `ASIDE_MOST_MS = 10 min`, preserving `steps`, `stepsDone` and `holdBack` under forced `RETREAT_GOAL`s or `under: true` detours. `createPrefrontalRegion` populates `PlanRequest.setAside` (`"<text> (step k of n)"`, rendered as `"Set aside: ..."` by `planPrompt` in `@familiar/engine-claude`) so the planner can keep detouring (`under: true`) or resume | `packages/basal-ganglia/src/goal-channel.ts`, `prefrontal-region.ts`, `claude-planner.ts` |
| Relational vetting, learned worth & `veto` | `checkPlan` (`check.ts`, `cortex.check`) combines `data/<bot>/steps.json`, scorebook streaks, amygdala harm, first-step `giveUpWhen` and `mapRoutes.wayTo` route danger to reject a poor plan once (`sentBackNote`); `worthLines` (`worth.ts`, `cortex.worth`) summarises scorebook, `associations.json`, `models.json` and `steps.json`; `held-back` (`cortex.veto`, `MOST_VETOES = 2` in `selection-inputs.ts`) damps matching `instinct`, `striatum` and `motor` candidates, easing by `1 - desperate` | `packages/region-prefrontal/src/{check,worth}.ts`, `packages/basal-ganglia/src/terms/held-back.ts`, `selection-inputs.ts` |
| Prospective memory (`prospective.ts`) | `createProspective` (`frontopolar.prospective`, `readers.colliculus`, `readers.loaded`) keeps up to `MAX_PROSPECTIVE_WATCH = 4` `watchFor` kinds and non-startle `ifThen` rules from set-aside goals armed during non-protected detours (`PROSPECTIVE_URGENCY = 0.72` capped at `0.9`, `PROSPECTIVE_HOLD_MS = 8 s`, `PROSPECTIVE_GAP_MS = 5 s`, waking `prefrontal` at `PROSPECTIVE_WAKE = 0.6`; silent during protected retreats or sleep) | `packages/region-frontopolar/src/prospective.ts`, `frontopolar-region.ts` |
| Branch timekeeping (`branch.ts`) | `readBranches` (`frontopolar.branch`, `readers.stack`) drops non-protected set-aside goals whose `doneWhen` or steps finished while paused (`ws.dropAside`), and past `DETOUR_BUDGET_MS` (`90 s * (0.5 + standing.priority) / max(0.25, waiting.priority)`) ramps `overrun` over `OVERRUN_RAMP_MS = 60 s`, waking the planner at `OVERRUN_WAKE = 0.6` and clearing stalled detours at `readers.stack * overrun >= 1` (`ws.clearGoal`) | `packages/region-frontopolar/src/branch.ts`, `frontopolar-region.ts` |
| Habit vs plan reliability (`arbitrate.ts`) | `createArbitrator` (`frontopolar.arbitrate`, `readers.habit`) + `createPlayerStriatum` (`habits.ts`) track `plan` vs `habit` reliability (`RESTING_RELIABILITY = 0.6`, `STEP_ALPHA = 0.28`, `3 min` drift) from step progress, `stuckStep`, striatum outcomes (`bad_surprise > 0.2` or `mismatch >= LARGE_MISMATCH`), supervision `habitWrongCount` and sensory/motor surprise, sharing `deliberate` so striatum habits yield at `readers.habit * deliberate >= 0.55` (`DELIBERATE_YIELDS_AT`) | `packages/region-frontopolar/src/arbitrate.ts`, `packages/minecraft-brain/src/habits.ts` |
| Counterfactual alternatives (`alternative.ts`) | `createAlternative` (`frontopolar.alternative`, `readers.planner`, `readers.search`, `FRONTOPOLAR_WAKE_GAP_MS = 10 s`) waits `EXPLORE_AFTER_MS = 12 s`, then compares `ongoing` (`goal.priority + 0.2 * learned`) against resumable paused goals and runnable scorebook skills (`runs >= 3`, `expected > 0.15`, `ADVANTAGE_MARGIN = 0.2`, `EXPLORE_TAU_MS = 5 s`), feeding `explore` into noradrenaline `searchInputs` and waking the planner at `EXPLORE_WAKE = 0.65` | `packages/region-frontopolar/src/alternative.ts`, `packages/minecraft-brain/src/frontopolar.ts` |

While `frontopolar` coordinates nested goals *within* one mind (`ws.goals`, `ws.frontopolar`), [14-temporoparietal-junction.md](14-temporoparietal-junction.md) (`@familiar/region-tpj`, `ws.social`, `@familiar/neuromodulators` `oxytocin` + `synchrony` + `bonds.json`) coordinates intentions *between* campmates via joint attention, grounded root-word speech (`lexicon.json`) and dyadic `jointGoal` commitments. Live boundaries: `vetoOf` scopes up to `2` vetoes by skill name and target kind (`of`), and `playerFrontopolar.alternatives` scores counterfactuals one step deep rather than running multi-step tree rollouts.

## How solid is this

- **Well established:** human BA10 enlargement and low neuronal density (Semendeferi et al., 2001), absence of a macaque lateral-pole homologue (Neubert et al., 2014), cognitive branching (Koechlin et al., 1999, 2003), counterfactual exploration in lateral BA10 (Daw et al., 2006; Boorman et al., 2009), prospective-memory gateway control (Burgess et al., 2007), and model-based/model-free reliability arbitration (Lee et al., 2014).
- **Engineering mappings, not biological claims:** everything in `## For Familiar` describes Familiar's software implementation.

## Sources

- [Semendeferi, Armstrong, Schleicher, Zilles and Van Hoesen, Prefrontal cortex in humans and apes: a comparative study of area 10 (2001)](https://pubmed.ncbi.nlm.nih.gov/11241188/)
- [Koechlin, Basso, Pietrini, Panzeri and Grafman, The role of the anterior prefrontal cortex in human cognition (1999)](https://pubmed.ncbi.nlm.nih.gov/10335843/)
- [Koechlin, Ody and Kouneiher, The architecture of cognitive control in the human prefrontal cortex (2003)](https://pubmed.ncbi.nlm.nih.gov/14615530/)
- [Burgess, Dumontheil and Gilbert, The gateway hypothesis of rostral prefrontal cortex (area 10) function (2007)](https://pubmed.ncbi.nlm.nih.gov/17548231/)
- [Daw, O'Doherty, Dayan, Seymour and Dolan, Cortical substrates for exploratory decisions in humans (2006)](https://pubmed.ncbi.nlm.nih.gov/16778890/)
- [Boorman, Behrens, Woolrich and Rushworth, How green is the grass on the other side? Frontopolar cortex and the evidence in favor of alternative courses of action (2009)](https://pubmed.ncbi.nlm.nih.gov/19524529/)
- [Neubert, Mars, Thomas, Sallet and Rushworth, Comparison of human ventral frontal cortex areas for cognitive control and language with areas in monkey frontal cortex (2014)](https://pubmed.ncbi.nlm.nih.gov/24485097/)
- [Lee, Shimojo and O'Doherty, Neural computations underlying arbitration between model-based and model-free learning (2014)](https://pubmed.ncbi.nlm.nih.gov/24529981/)
