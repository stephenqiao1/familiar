# Track 2: Open-Ended Emergence (`@familiar/track-emergent`)

This track is reserved for **pure, non-scripted civilizational emergence** on frozen *Homo sapiens* brain + body hardware.

## Strict Architectural Rules (Enforced by `emergent.test.ts` & `module-rule.test.ts`)

1. **Zero Imports from `@familiar/track-staged`**: `tracks/emergent/` and `packages/*` never import stage definitions, stage skills, or staged economic rules.
2. **Zero Authored Cultural Macro-Skills**: Hand-coded cultural routines (`tinker`, `smelt`, `craft_item`, `build_shelter`, `set_trap`, `fish`, `inscribe`, `exchange`, `deposit_items`, `take_items`, `forage`, `harvest`, `share_food`, `gather_at_hearth`, `attack`) are **excluded**. Agents receive ONLY:
   - Doorway motor `primitives` (`break_block`, `place_block`, `use_on`, `open`, `move_item`, `close`, `craft`, `drop_item`, `equip`, `hit`, `look_at`, `turn`, `step`, `jump`, `sneak`, `pick_up`),
   - Spinal/brainstem `reflexOnly` survival reflexes, and
   - Irreducible bodily instincts (`go_to`, `idle`, `eat`, `consume`, `flee`, `sleep`, `collect_drops`, `speak`).
3. **Zero Prescribed Cultural Conventions**: Agents perceive `moonPhase` (`0..7`), sign text, weather, and terrain as raw sensory observations, with `stagedLunarFusion: false` (no built-in preference for full-moon gatherings or preset trade valuations).
4. **Zero Scripted Act Calls**: Open-world runs (`scripts/open-world-sandbox.ts`) only spawn autonomous `run-bot` processes and never invoke `skill.run(...)` externally.

## Personal experience and contact words

Emergent runs and single-skill checks read and write `data/.emergent/<name>/`. The staged and legacy paths under `data/<name>/` stay intact. Older histories there may contain staged knowledge, so there is no automatic migration. Use separate working directories or fresh names for independent communities.

A character can invent a greeting sound and learn alternatives from nearby speech. A new encounter gives it a chance to use the preferred form through ordinary speech selection. No word is assigned to a group. `FAMILIAR_PRIVATE_WORDS=1` selects the [Task 28 comparison control](../../docs/contact-trials.md), which keeps the speaker's own sound. Meeting times and locations remain open research questions.

## Future Research Roadmap (After `tracks/staged` Is Built)

1. **World Causal Transition Learning**: Learn `(primitive, heldItem, targetBlock/Entity) -> delayed state transition` (e.g. `use_on` hoe + dirt near water -> hydrated farmland; seeds + farmland -> ripe crop; wheat + two cows -> calf).
2. **Relational Primitive Chunking**: Upgrade `region-motor` / `LearnedSkill` from flat step lists to parameterized spatial schemas that can be transmitted via TPJ mirror observation and displaced language.
3. **Intrinsic Epistemic Curiosity**: Information-gain dopamine bonus for testing novel `(item, block/grid)` combinations without pre-authored `tinker` grid templates.
4. **Schelling Convention Emergence**: Let separated bands converge on shared temporal/spatial meeting points (`fullmoon` vs `newmoon` vs landmarks) purely through linguistic proposals and prediction-error reinforcement.

## Commands

```bash
# Inspect the pure frozen-hardware emergent repertoire
pnpm emergent skills

# Run a single emergent primitive-only agent
pnpm emergent -- --engine jev --planner claude --name Origin

# Launch an unscripted multi-agent open-world sandbox
pnpm emergent:sandbox -- --bots Origin,Kin --minutes 15
```
