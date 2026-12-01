# Cingulate cortex and insula

The insula turns internal bodily readings into a felt state; the anterior cingulate detects conflict, error or slow progress and weighs whether extra effort is worth its cost. Together they form the salience network, switching between inward rest and focused control. In Familiar they are the game-free `insula` (`@familiar/region-insula`) and `cingulate` (`@familiar/region-cingulate`) regions, writing `ws.feeling` and `ws.trouble` every tick.

## At a glance

![Two views of the brain: the anterior and posterior cingulate on the inner face, and the insula folded inside each side](images/11-cingulate-cortex-and-insula-01.png)

- **Anatomy:** the cingulate ("belt") wraps the corpus callosum on the medial wall; the insula ("island") lies folded inside the lateral groove, sitting cytoarchitecturally between three-layered and six-layered cortex.
- **Anterior vs posterior:** dorsal anterior cingulate (`dACC`) monitors trouble and allocates effort; posterior cingulate (`PCC`) anchors default-mode quiet rest and memory replay.
- **Core question:** how am I doing right now, and is more effort worth spending?

## Interoception, control value and salience switching

![the two together · body, feeling, verdict, response](images/11-cingulate-cortex-and-insula-02.png)

### The insula: interoception and bodily feelings

![the insula from back to front · 3 stages](images/11-cingulate-cortex-and-insula-03.png)

- **Posterior-to-anterior integration (Craig, 2009).** Visceral readings (breathing, hunger, tissue damage, gut state, taste and disgust) ascend via the brainstem and thalamus to a raw map in posterior insula, integrate with sensory context and amygdala salience in mid-insula, and form conscious bodily feelings in anterior insula.
- **Predictive gut unease.** The insula predicts expected bodily states and flags unexplained physiological shifts, risk and uncertainty before deliberate thought identifies the cause.

### Anterior cingulate: expected value of control

![the cingulate's decision · 4 signs of trouble, 3 answers](images/11-cingulate-cortex-and-insula-04.png)

- **Expected value of control (Shenhav, Botvinick and Cohen, 2013).** Dorsal ACC responds to response conflict, errors, aversive cost and reward dips—weighing expected payoff and success likelihood against control cost to recruit prefrontal top-down control, locus coeruleus noradrenaline and basal-ganglia conflict pauses, or else abandon an unrewarding task (rats with ACC lesions forego barrier-climbing for low-effort food).
- **Patch leaving and volatility.** Dorsal ACC compares ongoing return against background reward to trigger foraging switches, and tracks surprise rate (volatility) so learning speeds up in changing worlds and slows in stable ones.

### Posterior cingulate and the salience switch

![the salience network as a switch](images/11-cingulate-cortex-and-insula-05.png)

- **Default mode vs task control (Menon and Uddin, 2010).** Posterior cingulate is active during quiet rest and episodic replay and quiets during focused tasks. When anterior insula detects a salient internal or external event, it leads dACC in suppressing inward rest and engaging prefrontal control.

## For Familiar

Both regions run every tick at `layer: 0` (`everyMs: 0`) with zero model calls in `apps/run-bot/src/brain.ts` (see [../../brain.md](../../brain.md); verified via `pnpm monitor-check` and `INSULA` / `CINGULATE` in `pnpm brain-report`).

### Insula (`@familiar/region-insula`)

`createInsulaRegion` (`insula-region.ts`, paired with `playerInsula` in `packages/minecraft-brain/src/insula.ts` and `insula` in `bots.json` via `DEFAULT_INSULA = { feeling: 1, uneasy: 1, mood: 1, tell: 0.5 }` / `NO_INSULA`) runs after the medulla, hypothalamus, reticular formation, dopamine and amygdala and before `oxytocin`, `tpj`, `prefrontal-hold` and the thalamus, restating existing signals into `ws.feeling` (`{ feelings, comfort, mood, uneasy, line }`):

| Mechanism | In Familiar | Built in |
| --- | --- | --- |
| Six interoceptive feelings | `FEELINGS` (`FEELING_WORDS`): `hungry` (medulla `hunger` or `1 - food / 20`), `hurting` (`max(hurt ?? 1 - health / 20, 0.5 * sore)` from analgesia-dulled `hurt` and withdrawal `sore`), `sick` (medulla `sick`), `short of breath` (medulla `air` or `1 - air / 20`), `afraid` (amygdala `fear`), and `tense` (`max(stress, (arousal - 0.7) / 0.3)` above `TENSE_FROM = 0.7`), with hysteresis (`FELT_AT = 0.25`, `GONE_UNDER = 0.15`) | `felt.ts`, `packages/minecraft-brain/src/insula.ts` |
| Comfort & mood | `comfort = 1 - worst - 0.25 * sum(rest)` (`0..1`); `mood` (`-1..1`) averages recentred `comfort` and `seq`-stamped `ws.surprises.reward` over `MOOD_FADE_MS = 300_000` (5 min) | `felt.ts`, `mood.ts` |
| Gut `uneasy` | Tracks `playerBody` (`health`, `food`, `breath` in `0..1`) over `WINDOW_MS = 30 s` vs `DRIFT_MS = 5 min`; shifts `> 0.08` (`MARGIN`, `+0.2` `SPAN`) raise `uneasy` unless `playerExplains` matches a cause (seen hit `<= 3 s` outside `UNSEEN_DAMAGE`, fall/fire/lava/burial, drowning, starving, `poison`/`wither`, healing, `hunger`/`saturation`, `<= 5 s` `eat`/`consume`, or water/air recovery; `CAUSE_LINGERS_MS = 2 s`) | `unease.ts`, `packages/minecraft-brain/src/insula.ts` |
| `feelingLine` & `withFeeling` | Formats degrees (`a little` `< 0.45`, `very` `>= 0.7`, `"at ease"`, `"in low/good spirits"` past `±0.3`) onto `self.feels` (`"Feels: ..."`): `told` sends numbers at `tell = 0`, both at `0.5`, or line alone at `1` (stripping `RESTATED = ["health", "food", "air", "healing"]` and `describeDrives(ws.needs)`) | `line.ts`, `settings.ts`, `insula.ts`, `situation.ts` |
| Bad taste & disgust | Innate `medulla.innateBadFoods`, `createGut` (`data/<bot>/bad-foods.json`) and learned `food:` cues in `data/<bot>/associations.json` (`amygdala.readers.foods`) | `packages/minecraft/src/gut.ts`, `@familiar/region-amygdala` |

### Anterior and posterior cingulate (`@familiar/region-cingulate`)

`createCingulateRegion` (`cingulate-region.ts`, paired with `playerCingulate`, `troubleSources`, `troubleNote` and `createCallCounter` in `packages/minecraft-brain/src/cingulate.ts`) runs after the cerebellum, insula, sensory and motor areas and before `frontopolar` and `instinct`. Configured under `cingulate` in `bots.json` (`gather`, `control`, `leave`, `changeable`, `mood`, `inward`, `callBudget = 200`, `readers`; `DEFAULT_CINGULATE`, `SHADOW_CINGULATE`, `NO_CINGULATE`), it writes `ws.trouble` (`{ level, events, control, verdict, leave, changeable, inward? }`) and `INWARD_SIGNAL` (`"inward"`):

| Mechanism | In Familiar | Built in |
| --- | --- | --- |
| Trouble deduplication | Gathers 10 signs (`conflict`, `mismatch`, `unexpected`, `stuck step`, `bad surprise`, fresh jumps in medulla `HURT_SIGNAL` via `min(1, freshHurt * exp(-dt / 3.3) + jump * 3)`, `uneasy`, `replan`, `stuck`, `slow progress`) with hysteresis (`UP_AT = 0.1`, `GONE_UNDER = 0.05`); merges signs within `SAME_EVENT_MS = 1 s` sharing `about` into one `TroubleEvent` (`1 - Π(1 - strength)`) | `trouble.ts`, `packages/minecraft-brain/src/cingulate.ts` |
| Control value & verdict | `control = cingulate.control * clamp(trouble * stake * chance - cost)`. `stake` = max of weighted `ws.needs`, `ws.goal.priority`, scorebook expected value (damped up to `20%` by negative `mood`). `chance` = `0.3 + 0.7 * max(conflict, unknown < 5 runs, unfamiliar)` (`0.2x` under hard reflex or `urge >= 0.5`). `cost` = `0.6 * (calls / budget)^3 + 0.2 * max(0, 1 - 2 * arousal) + 0.2 * max(0, (stress - 0.5) * 2)` (`1` per `decide`, `PLAN_COSTS = 15` per `plan`/`review` over 60 s). `verdictOf`: `"carry on"` when budget is spent, `"try harder"` at `control >= 0.5`, `"leave it"` at `leave >= 0.8` or `trouble >= 0.4` with `control < 0.1` for `15 s` | `control.ts`, `packages/minecraft-brain/src/cingulate.ts` |
| Patch leaving & volatility | `leave`: body-using skill pay (`max(0, reward) + 0.5 * steps + 0.02 * ground`/min after `20 s`, excluding sleep and `idle`) vs 10-min background, rising over `60 s` below `-30%`. `changeable`: `2 min` vs `30 min` surprise jumps (`>= 0.1`) across `outcome`, `movement`, `scene` and `ws.surprises.harm` above `1.5x` usual `+ 0.2/min` | `leave.ts`, `changeable.ts` |
| Inward rest & switch | `INWARD_SIGNAL = 1` (`ws.trouble.inward = since`) while reticular `quiet` holds, `trouble < 0.1` and `verdict === "carry on"`, clearing the tick trouble rises; drives hippocampal replay (`alarm < 0.2`) and once-per-spell `planner.review` (`REVIEW_EVERY_MS = 10 min`) of `data/<bot>/notes.json` using `20 min` memories and `ws.feeling.line` | `inward.ts`, `apps/run-bot/src/brain.ts` |

![a monitor in Familiar · 5 alarms in, 3 decisions out](images/11-cingulate-cortex-and-insula-06.png)

### Downstream readers (`cingulate.readers`)

Consumers scale `ws.trouble` by `0..1` in `cingulate.readers` (`SHADOW_CINGULATE` traces `would` with `inward: 0` and `readers: 0`; survival reflexes and alarm interrupts never wait on the cingulate):

- **`planner`**: wakes `prefrontal` on `"try harder"` with `readers.planner * control > 0.7` (`WAKE_ABOVE`, `5 s` gap) via `troubleNote`; non-`"replan"` trouble `>= 0.4` below that bar rides on the next scheduled plan (`told`, `30 s` window).
- **`gate`, `view`, `focus`, `alarm`**: `gate` opens reticular `upper_rate` at `>= 0.5`; `view` grows `instinct`'s thalamic view by `1 + 0.3 * readers.view * control`; `focus` feeds `readers.focus * control` to acetylcholine; `alarm` adds `0.2 * readers.alarm * control` to noradrenaline.
- **`patience`, `habit`, `learning`**: `patience` (`createPersistence`) scales `stayBonus` by `1 - leave`, `giveUpMs` by `1 - 0.5 * leave`, and ends `>= 15 s` streaks on `"leave it"`; `habit` yields striatum habits at `readers.habit * trouble.level >= 0.3`; `learning` scales dopamine, cerebellum and amygdala rates by `1 + readers.learning * (0.5 + changeable - 1)`.

## How solid is this

- **Well established:** posterior-to-anterior insula interoception (Craig, 2009), expected value of control, patch-leaving and volatility tracking in dACC (Shenhav et al., 2013), and salience-network switching between default-mode rest and task control (Menon and Uddin, 2010). `## For Familiar` describes software engineering mappings rather than literal neural equations.

## Sources

- [Shenhav, Botvinick and Cohen, The expected value of control: an integrative theory of anterior cingulate cortex function (2013)](https://collaborate.princeton.edu/en/publications/the-expected-value-of-control-an-integrative-theory-of-anterior-c/)
- [Menon and Uddin, Saliency, switching, attention and control: a network model of insula function (2010)](https://pmc.ncbi.nlm.nih.gov/articles/PMC2899886)
- [Craig, How do you feel now? The anterior insula and human awareness (Nature Reviews Neuroscience, 2009)](https://doi.org/10.1038/nrn2555)
