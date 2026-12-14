# Track 1: Hard-Determined Staging (`@familiar/track-staged`)

This track builds **explicit, deterministic civilizational stages** on top of Familiar's shared 26-region brain (`packages/region-*`, `basal-ganglia`, `neuromodulators`, `memory`, `neocortex`) and embodied Minecraft body (`packages/minecraft`).

Each stage explicitly defines its unlocked skills, stores, social/economic conventions, and end-to-end natural-world verification simulations so we can design, test, and demonstrate every civilizational milestone reliably before later researching pure open-ended emergence in `tracks/emergent/`.

## Directory Layout

- `src/stages/`
  - `stage-registry.ts` — Cumulative stage definitions (`skillsForStage(1 | 2 | 3)`, `createStagedLoopOverrides(stage)`).
  - `stage1-lower-paleolithic/` — Composite tool tinkering, fire kindling & thermal discovery, central-place chest foraging, hearth care & lean-to shelter (`build_shelter`).
  - `stage2-upper-paleolithic/` — Standoff ranged ballistics, amygdala-guided passive snares & fishing (`set_trap`, `fish`, `delayed-sites.ts`), sub-zero gear & watercraft, wooden sign exograms (`inscribe`), displaced language/promises/gossip, and full-moon fission–fusion barter (`exchange`, `economy.ts`).
  - `stage3-neolithic/` — Cut-and-fill pad grading (`grade_site`), multi-room masonry/timber houses & granaries (`construct_building`), irrigated crop cycles & composting (`cultivate`), fenced non-lethal livestock husbandry (`tend_herd`), seed/herd capital rationing, exogram property norms with restitution, and collective village defense (`maintain_village`).
- `src/cli.ts` — CLI runner (`pnpm staged --stage <1|2|3> ...`).
- `scripts/`
  - `shared/show.ts` — In-game spectator camera, pixel-fitted HUD, and MP4 recorder (`--demo`, `--record`).
  - `stage1/` — Stage 1 natural-world end-to-end simulation & targeted capability checks.
  - `stage2/` — Stage 2 natural-world end-to-end simulation (`7/7` milestones).
  - `stage3/` — Stage 3 natural-world end-to-end Neolithic village simulation (`5/5` pillars).

## Commands

```bash
# List all stages and their status
pnpm staged stages

# List cumulative skills unlocked at Stage 1, Stage 2, or Stage 3
pnpm staged --stage 1 skills
pnpm staged --stage 2 skills
pnpm staged --stage 3 skills

# Run a live autonomous bot locked to Stage 1, Stage 2, or Stage 3
pnpm staged --stage 1 -- --engine jev --planner claude --name Origin
pnpm staged --stage 2 -- --engine jev --planner claude --name Origin
pnpm staged --stage 3 -- --engine jev --planner claude --name Origin

# Run end-to-end natural-world Stage 1, Stage 2, or Stage 3 simulations (add --demo while in-game!)
pnpm staged:sim1
pnpm staged:sim2
pnpm staged:sim3
pnpm staged:sim3 -- --demo
```
