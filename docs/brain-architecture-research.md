# Brain Architecture Research

Foundational design rationale for structuring Familiar as independent brain regions communicating solely through one shared `Workspace` and competing through one central `Arbiter`. For the complete live system, see [brain.md](brain.md) and [findings.md](findings.md).

## 1. Core Principles from Neuroscience and Cognitive Architecture

1. **Multi-speed parallel layers (Brooks 1986).** Fast protective controllers run beneath slower deliberative ones and override them immediately in emergencies, matching spinal/brainstem reflexes (every tick) → fast tactical choice (`instinct`) → background deliberation (`prefrontal`).
2. **One shared workspace (Baars 1988; Dehaene & Changeux).** Brain regions do not import or call each other directly; they read from and publish signals, goals, and views to one shared blackboard (`Workspace`).
3. **Central action selection (Redgrave, Prescott & Gurney 1999).** Multiple regions propose candidate actions simultaneously (`{ action, urgency, reason }`); a single basal-ganglia selector (`Arbiter`) picks the winning action per body channel and inhibits rivals.
4. **Top-down prefrontal bias rather than motor micromanagement (Miller & Cohen 2001).** Prefrontal cortex maintains goals, constraints, and armed cues (`ws.goal`, `ws.goals`) that bias lower regions rather than issuing tick-by-tick movements.
5. **Modular cognitive architectures (Anderson 2007 ACT-R; Franklin et al. LIDA).** Independent modules with typed workspace buffers plus a basal-ganglia-style bottleneck allow regions to be added, tuned, or lesioned in isolation.

## 2. Live Implementation in Familiar

Every shared contract lives in `packages/contracts/src/brain.ts` (`Region`, `Proposal`, `Workspace`, `Arbiter`, `Goal`), executed by the game-agnostic tick loop in `@familiar/core` and wired in a single region list in `apps/run-bot/src/brain.ts`:

```
Workspace (state · views · goal & goals · signals · wants · damped · surprises · attended · needs · place · feeling · trouble · frontopolar · social · cortex · recentEvents)
   ▲ read/write                   ▲ read/write                 ▲ read/write
Layer 0 (every tick, code)     Layer 1 (every tick)         Layer 2 (15 s background)
 reflex · cerebellum · medulla  motor · frontopolar          prefrontal-hold (tick)
 hypothalamus · brainstem       instinct (Jev)               prefrontal (ClaudePlanner)
 reticular · colliculus
 neuromodulators (5) · memory
 amygdala · insula · tpj
 thalamus · sensory · striatum
 cingulate
   │ proposals                    │ proposals                  │ sets ws.goal / ws.goals
   ▼                              ▼                            ▼
Basal ganglia (@familiar/basal-ganglia): body & head channels, Go/No-Go/Gate terms, near-tie wait
   ▼
Skill executor (@familiar/core) → @familiar/minecraft skills, primitives & locomotion
```

- **Strict body vs. brain boundary:** `@familiar/minecraft` owns only the Mineflayer body, state encoder, primitives (`doSpeak`, movement, block/container actions), locomotion, and skills (`speak`, `gather_at_hearth`, `share_food`, combat, travel, storage), importing only `@familiar/contracts`. All game-free brain logic lives in `@familiar/region-*`, `@familiar/neocortex`, `@familiar/basal-ganglia`, `@familiar/neuromodulators`, and `@familiar/memory`; `@familiar/minecraft-brain` holds every translator (`player*`) between them.
- **Single-list wiring & lesion studies:** `createBrain` in `apps/run-bot/src/brain.ts` registers every region in execution order. Passing `--regions` runs live ablation experiments without touching region code, and `@familiar/core` logs per-tick proposals, signals, traces, and arbitration winners to JSONL.

## References

- Brooks, R. (1986). *A robust layered control system for a mobile robot.*
- Baars, B. (1988). *A Cognitive Theory of Consciousness*; Dehaene & Changeux, Global Neuronal Workspace.
- Redgrave, P., Prescott, T. J., & Gurney, K. (1999). *The basal ganglia: a vertebrate solution to the selection problem?*
- Miller, E. K., & Cohen, J. D. (2001). *An integrative theory of prefrontal cortex function.*
- Anderson, J. R. (2007). *How Can the Human Mind Occur in the Physical Universe?* (ACT-R).
- Franklin, S., et al. (2011). *LIDA cognitive architecture.*
