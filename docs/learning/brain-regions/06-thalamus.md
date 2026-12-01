# Thalamus

The thalamus sits between the subcortical brain and the cortex. Nearly everything the cortex learns about the world, and much of what one cortical area tells another, passes through it—and the thalamus decides how much of each message gets through. In Familiar this gateway is the `thalamus` region (`@familiar/region-thalamus`, configured under `thalamus` in `bots.json`), which builds separate size-budgeted views (`ws.view("instinct")` and `ws.view("prefrontal")`) each tick while subcortical regions read `ws.state`.

## At a glance

![Side view of the brain showing the thalamus in the centre, on top of the brainstem](images/06-thalamus-01.png)

- **Place and structure:** paired egg-shaped clusters (~3 cm) atop the brainstem containing ~50 nuclei, each wired to a matching cortical region.
- **Job in one line:** an active, modulator-steered gate and switchboard to and between cortical areas—not a passive relay.
- **Why it matters for Familiar:** deciding models have finite context and attention; the thalamus compresses world state by channel priority, arousal, focus, and cortical requests while letting sudden unattended arrivals break through as wake-up bursts.

## Active gateway: drivers and modulators

![the gateway · what passes through and what does not](images/06-thalamus-02.png)

*the gateway · what passes through and what does not*

Every sense except olfaction—plus basal-ganglia and cerebellar motor signals—stops in the thalamus before reaching cortex, while ~10× as many corticothalamic fibres feed back down to tell the thalamus what the cortex expects and wants in detail.

![one relay cell · 1 driver, 3 kinds of modulator](images/06-thalamus-03.png)

*one relay cell · 1 driver, 3 kinds of modulator*

- **Drivers carry the content:** few, strong inputs (only ~5–10% of synapses on a visual relay cell come from the retina, or from layer-5 cortex in higher-order nuclei).
- **Modulators control gain and mode:** the remaining ~90–95% of synapses—from cortex, brainstem arousal nuclei, and inhibitory gates—turn messages up or down without inventing content.

| Division | Driven by | Core role |
| --- | --- | --- |
| First-order relays | Senses & subcortical motor loops | Carry external sensory and motor news into individual cortical areas (e.g., LGN, MGN, VP, VA/VL). |
| Higher-order relays | Cortex itself | Coordinate cortical areas: **pulvinar** aligns visual attention; **mediodorsal** sustains prefrontal working-memory rules without storing their content. |
| Intralaminar / midline | Brainstem arousal | Broadcast global wakefulness across cortex. |
| Thalamic reticular nucleus | Cortex & relay collaterals | Thin inhibitory shell wrapping the thalamus (distinct from the brainstem reticular formation) that selectively quiets unattended channels. |

## The searchlight gate, burst mode, and loops

![the gate · 3 channels, 1 open](images/06-thalamus-04.png)

*the gate · 3 channels, 1 open*

- **Channel searchlight:** prefrontal and attentional signals steer the inhibitory reticular shell so attended channels pass full detail while turned-down channels are held back.
- **Steady (tonic) vs burst firing:** brainstem acetylcholine and noradrenaline push awake, attended relay cells into **steady mode** (faithful detail). Drowsy or unattended channels sit hyperpolarised in **burst mode**: quiet until a fresh change triggers a sharp **wake-up burst** that alerts cortex and switches the channel to steady detail. Falling asleep closes the gate across channels.

![three loops through the thalamus](images/06-thalamus-05.png)

*three loops through the thalamus*

- **Three cortico-thalamic loops:** (1) **cortex–thalamus–cortex** switchable routing, (2) **basal-ganglia** disinhibition granting action permission, and (3) **cerebellar** forward timing and motor corrections.

## For Familiar

In Familiar, `@familiar/region-thalamus` (`createThalamusRegion` in `packages/region-thalamus/src/thalamus-region.ts`) sits between `ws.state` (`NEARBY_CAP = 32` per list for layer-0 regions) and `DECIDERS = ["instinct", "prefrontal"]`. Running at layer `0` (`everyMs: 0`, `THALAMUS_LIMIT_MS = 2 ms`) right after `prefrontal-hold` and before `sensory` and `instinct` in `apps/run-bot/src/brain.ts`, it writes `ws.setView(reader, view)` without calling a model or altering world values. Minecraft channel splitting and line-of-sight filtering live in `packages/minecraft-brain/src/thalamus.ts`, `thalamus-channels.ts`, and `field-of-view.ts`, configured under `thalamus` in `bots.json` (`ThalamusSettings`). Left out via `--regions`, `ws.view(reader)` returns `ws.state`; with `thalamus.gate: 0`, `nearest` trims lists to `attentionBudget().nearby`. See [How the Brain Works](../../brain.md).

![the thalamus region in Familiar · 1 input, 3 modulators, 2 outputs](images/06-thalamus-06.png)

*the thalamus region in Familiar · 1 input, 3 modulators, 2 outputs*

| Mechanism | In Familiar |
| --- | --- |
| Per-reader views (`ws.view`) | Builds `instinct` (`1,500` JSON chars default) and `prefrontal` (`4,000` chars default, `DEFAULT_LIMIT = 4000`), passes unbudgeted `known` state (`whole: ["sensory"]`) to `sensory`, and skips assembly (`null`) when `upper_paused` (asleep) or `planner_offline` holds. |
| 7 channels & 3 item forms | `splitState` (`thalamus-channels.ts`, caching JSON sizes across 8 states via `createSizes`) keeps body/time/inventory/`defence` fixed and splits percepts into `threats` (`0.45`), `players` (`0.35`), `changes` (`0.35`), `things` (`0.3`), `hazards` (`0.3`), `sounds` (`0.3`), and `creatures` (`0.25`). Items receive `"full"`, `"brief"` (`id`, `type`, `dist`, `bearing`, plus mob `hostile`/`reachable`), or `"counted"` form, reporting `told: { heldBack, new }`. |
| Line-of-sight pre-filter | `createFieldOfView` (`field-of-view.ts`, `thalamus.fieldOfView`, `1` default) restricts `known` to items seen (`±110°` FOV with unobstructed line of sight), heard, or within `2` blocks, retaining recently seen items for `10 s` as `lastSeen: { msAgo, at }`. |
| Drivers + modulators (`priorityOf`) | `priorityOf` (`priority.ts`, `WEIGHTS`) adds to channel `base`: `attended` (`+0.5 × spotlight`), active skill `target` (`+0.5 × spotlight`, excluding `look_at`), `threat` (`+0.35`/`+0.6 × threats`), amygdala `feared` (`+0.6`), cortical `asked` (`+0.3 × detail`), dopamine `wanted` (`+0.3 × wants` from `ws.wants`), `watched` (`+0.25` from `ws.goal.watchFor` and `ws.frontopolar.watchFor`), `fresh` (`+0.2` for new/changed items, sounds `<= 700 ms`, or `sensory` `unexpected`), `near` (up to `+0.15` within 16 blocks), and colliculus `usedTo` (down to `−0.25` from `ws.damped`). |
| Reticular channel gate & cortical `ask` | `openedBy` (`gate.ts`, `thalamus.gate`) opens a channel only when an item is `attended`, skill `target`, `threat >= 1`, `wanted > 0`, `watched`, or `asked`; closed channels allow `"brief"` or `"counted"`, never `"full"`. `createAsks` (`asks.ts`, `thalamus.detail`) keeps up to `5` `ws.cortex[reader].ask` / `ws.goal.detail` targets open, dropping unmatched asks after `60 s`. |
| Arousal, focus, & control budgets | `limitFor` and `mostItems` (`budget.ts`, `thalamus.size`) cut limits to `1/3` when drowsy (`arousal <= 0.3`), restore full size from `0.5`, and cap non-`must` items to `3` when over-aroused (`arousal > 0.9`); cingulate `ws.trouble.control` (`cingulate.readers.view`) enlarges `instinct`'s limit up to `+30%`. `fullShare` (`0.5 + shape × (focus − 0.5)`) splits `"full"` vs `"brief"` room; `must` items (`attended`, `target`, `threat >= 2`, `vital` hazards `<= 3` blocks) always pass and `floor` (`threat >= 1`) never drops below `"brief"` (`fill.ts`). |
| Burst pass-through (`BURST_SIGNAL`) | `createBursts` (`burst.ts`, `thalamus.burst`, `60 s` `QUIET_MS` cooldown) promotes `fresh` news in closed channels to `"brief"` (`makeRoom` demoting the lowest non-`must` `"full"` item if full) and records `told.new`. When `orienting >= 0.6` (`STRONG_BURST`), sets `BURST_SIGNAL` (`"burst" = 1`) to lift `reticular` rate-gating on deciders. |
| Body & social view dressing | `dress` runs `withFeeling` (`insula.ts`, attaching `self.feels` across the 6 feelings `hungry`, `hurting`, `sick`, `short of breath`, `afraid`, `tense` and stripping restated numbers when `insula.tell = 1`) and `withSocial` (`tpj.ts`, attaching `data.social` `{ line, sharedTarget?, jointGoal?, heard? }` from `@familiar/region-tpj`, `bonds.json`, and `lexicon.json`). Action permission, motor prediction, and goal maintenance run in `@familiar/basal-ganglia`, `@familiar/region-cerebellum`, and `prefrontal-hold`. |

Verified via `pnpm thalamus-check`, `pnpm replay-views`, and `pnpm brain-report`.

## Sources

- [Sherman, The thalamus is more than just a relay (Current Opinion in Neurobiology, 2007)](https://confluence.cornell.edu/download/attachments/89461995/Sherman%202007,%20Thalamus%20is%20more%20than%20just%20a%20relay.pdf)
- [Halassa and Kastner, Thalamic functions in distributed cognitive control (Nature Neuroscience, 2017)](https://collaborate.princeton.edu/en/publications/thalamic-functions-in-distributed-cognitive-control/)
- [Varela, Thalamic neuromodulation and its implications for executive networks (Frontiers in Neural Circuits, 2014)](https://www.frontiersin.org/articles/10.3389/fncir.2014.00069/full)
