# Superior colliculus

The superior colliculus finds the most striking event around the body and turns the eyes and head toward it before the cortex has identified what it is. In Familiar this job runs in the `colliculus` region (`@familiar/region-brainstem`) and its Minecraft translators (`packages/minecraft-brain/src/colliculus.ts`, `colliculus-percepts.ts`, `glance.ts`).

## At a glance

![Side view of the brain showing the superior colliculus on the back of the brainstem, with the inferior colliculus just below](images/05-superior-colliculus-01.png)

- **Place and age:** paired bumps on the dorsal midbrain just above the auditory inferior colliculi; homologous to the vertebrate optic tectum, retaining rapid spatial orienting after mammalian cortex took over fine recognition.
- **Job in one line:** map where sudden sight, sound, or touch occurred, pick one winner, and turn gaze toward it in ~100 ms.
- **Why it matters for Familiar:** it drives physical-salience gaze shifts (`look_at`), tags what is `attended` for thalamic spotlighting and joint attention, postures early sky/ground defence leans, and fires the fast `orienting` alert to dopamine, acetylcholine, and arousal.

## Spatial map and layered stack

![the basic job · 4 steps](images/05-superior-colliculus-02.png)

*the basic job · 4 steps*

The colliculus answers **where, not what**, initiating the **orienting response** (eyes, head, body) so sharp central vision and slower recognition land on the event.

![the three layers · 3 inputs, 2 outputs](images/05-superior-colliculus-03.png)

*the three layers · 3 inputs, 2 outputs*

- **Aligned sheets:** **upper layers** receive fast retinal and visual-cortex inputs sensitive to sudden appearance and motion; **middle layers** align hearing (via inferior colliculus), touch, and cortical search priorities; **deep layers** sit directly beneath matching sensory coordinates to command gaze and neck movement.

![the map · a spot in view matches a spot on the map](images/05-superior-colliculus-04.png)

*the map · a spot in view matches a spot on the map*

- **Vector jumps and fixation:** each side maps the opposite hemifield with central magnification, encoding the **saccade** vector needed to centre a target via population voting, while rostral fixation neurons hold gaze steady until released.

## Inputs, outputs, and target selection

![inputs and outputs · 3 in, 3 out](images/05-superior-colliculus-05.png)

*inputs and outputs · 3 in, 3 out*

Retinal, auditory, somatosensory, cortical, basal-ganglia (SNr tonic brake), and brainstem arousal inputs converge here. Outputs drive brainstem/spinal gaze and head turns, bias PAG defence circuits, notify the thalamus and cortex, and send a ~100 ms short-latency alerting burst to midbrain **dopamine** neurons before object identity is known.

![choosing a target · priority, one winner, brake](images/05-superior-colliculus-06.png)

*choosing a target · priority, one winner, brake*

- **Salience + priority -> winner-take-all:** physical **salience** (sudden, moving, looming, loud, close, touching) combines with top-down **priority** (watched or wanted targets); local excitation and distant inhibition pick a single winner once the basal-ganglia fixation brake lifts.
- **Exploration & habituation:** **inhibition of return** briefly suppresses the spot just inspected, and **habituation** damps repeated harmless events until something changes.
- **Upper vs lower visual field:** in rodents and other vertebrates, **looming** (rapidly expanding overhead shapes) drives immediate escape/cover, small overhead sweepers trigger freezing, and small lower-field ground motion invites approach.

## For Familiar

The layer-0 `colliculus` region (`colliculus-region.ts`, `salience.ts`, `darkness.ts`, `field.ts`, `priority.ts`, `fixation.ts`, `lean.ts`, `orienting.ts`, `worth.ts`, `habituation.ts`, `colliculus-settings.ts` in `@familiar/region-brainstem`, `2 ms` budget) is wired through `packages/minecraft-brain/src/colliculus.ts`, `colliculus-percepts.ts`, and `glance.ts`, and configured under `colliculus` in `bots.json` (see [How the Brain Works](../../brain.md) and [Spinal cord and brainstem](./03-spinal-cord-and-brainstem.md)).

| Mechanism | In Familiar |
| --- | --- |
| Unified 2D spatial map | `perceptsOf` (`colliculus-percepts.ts`) places seen entities/blocks, sudden changes/projectiles (`nearby.sudden`), heard sounds (`nearby.heard`, including unseen-hostile `presence`), and fresh hurt/push (`self.lastHurt <= 700 ms`, `self.pushed`) onto one map with `bearing`, horizontal `angle`, vertical `elevation`, and `jumpTo` gaze deltas (`field.ts`, `colliculus.elevation`). |
| Physical-only salience | `partsOf` (`salience.ts`) and `featuresOf` weight six physical features (`suddenness` 0.5, `motion` 0.3 with `0.6×` central scaling within `±30°`, `looming` 1, `nearness` 0.25 within 16 blocks, `loudness` 0.6, `touch` 3), dimmed in low light for sight (`darkness.ts`). Entity `kind` and `hostile` never enter salience. |
| Goal & want priority | `boostOf` (`priority.ts`, `colliculus.topDown`, `colliculus.wants`) adds up to `+0.4` (`WATCH_BOOST`) for kinds in `ws.goal.watchFor`, prospective `ws.frontopolar.watchFor` (`frontopolar.readers.colliculus`), or dopamine's `ws.wants`, never letting `wanted` outrank pressing `touch` or `looming >= 0.5`. |
| Alertness & sleep gating | Base `colliculus.threshold` (`0.45`, floor `0.05`) shifts by `−0.25 × alarm − 0.2 × (arousal − 0.5) − 0.1 × wary` and `+0.3` during `demanding` skills; `reflex`/`demanding` skills admit only pressing `touch` or `looming >= 0.5`, and while `asleep` only `touch` or `loudness >= 0.5` can win. |
| Fixation brake & `head` channel | `brakeOf` (`fixation.ts`, `colliculus.fixation`) adds up to `+0.3` (`+0.4` cap with `demanding`) while gazing at the active skill's target. `@familiar/basal-ganglia` (`body-channels.ts`, `selection.channels`) runs `head` separately—shared with `@familiar/region-tpj` gaze-following—so `look_at` (`urgency 0.35..0.7`) runs alongside head-free body skills (`go_to`, `return_to_base`, `gather_at_hearth`, `flee`, `eat`, `idle`) with walk keys remapped by gaze. |
| Spotlight (`ws.attended`) | Holds one winner for 1–2 s (3 s for `approach`, max one new look per `1,000 ms`) via `ws.setAttended`. Read by `@familiar/region-thalamus` (`+0.5` spotlight) and by `@familiar/region-tpj` / `playerOxytocinMoment` (`bonds.json`, `lexicon.json`) for joint attention and campmate synchrony. |
| Inhibition of return & habituation (`ws.damped`) | Blocks non-pressing re-wins for `3 s` (`NO_RETURN_MS`). `createHabituation` (`habituation.ts`) damps unrewarded winners (`0.8×` per repeat to `0.1`, `60 s` recovery, restored on `fresh` change) by `"thing <id>"` and 8-block `"<kind> at <place>"`, publishing `ws.damped` to `thalamus`. `whyWorth` (`worth.ts`, `2 s` window) prevents/restores damping when damage, reward, a targeted skill, a `>= 0.1` need shift, or a defence mode change follows. |
| Sky/ground fields & leans | `fieldOf` (`field.ts`) splits `upper` (`> +20°`), `lower` (`< −20°`), and `level`; `leanOf` (`lean.ts`, `colliculus.fields`) sets `avoid` (overhead `looming >= 0.5` -> `defence_flee` `take_cover`, with `leanFromState` catching tick-1 dives), `freeze` (overhead crossing `>= 1` block/s, `closing <= 0.5` -> `hold_still`), or `approach` (non-upper `<= 1`-block ground motion `0.2..2` blocks/s within 6 blocks, safe). |
| `looming`, `orienting`, & 2D scan | Shares `looming` (`0..1`) and `orienting` (`orienting.ts`, `500 ms` decay, suppressed for self-caused `own` actions), driving acetylcholine `focus`, dopamine `eventLearning`, `reticular` novelty, and thalamic `burst` (`orienting >= 0.6`). When quiet and not moving, `createScan` (`glance.ts`, every `4 s / scanning`) glances toward the stalest of 8 compass sectors, pitching every 4th glance to sky or ceiling/floor when `elevation > 0`. |

Familiar simplifies mammalian biology in two places: sight and sound share spatial habituation cells without nonlinear superadditive fusion, and `fixation.ts` + the `head` channel replace per-coordinate tonic SNr inhibition. Verified via `pnpm colliculus-check` and `pnpm brain-report`.

## Sources

- [Basso and May, Circuits for Action and Cognition: A View from the Superior Colliculus (Annual Review of Vision Science, 2017)](https://pmc.ncbi.nlm.nih.gov/articles/PMC5752317)
- [Isa and colleagues, The tectum/superior colliculus as the vertebrate solution for spatial sensory integration and action (Current Biology, 2021)](https://repository.kulib.kyoto-u.ac.jp/dspace/bitstream/2433/276957/1/j.cub.2021.04.001.pdf)
- [Ito and Feldheim, The Mouse Superior Colliculus (Frontiers in Neural Circuits, 2018)](https://www.frontiersin.org/articles/10.3389/fncir.2018.00010/full)
- [Wheatcroft, Saleem and Solomon, Functional Organisation of the Mouse Superior Colliculus (Frontiers in Neural Circuits, 2022)](https://www.frontiersin.org/articles/10.3389/fncir.2022.792959)
