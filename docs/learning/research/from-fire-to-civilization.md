# From Fire to the Bronze Age: Cultural Evolution and Familiar's Social Brain

Familiar models a complete *Homo sapiens* nervous system across 14 brain-region chapters and 5 neuromodulator modules—from spinal reflexes, vanilla medullary vitals (`air`, `hunger`, `hurt` dulled by `1 - analgesia`, `sick`, and `urge`), reticular arousal (`sleepy` rising to `0.68` over dusk/nightfall, `wakeDrive` triggered by acute `hurt` drops), colliculus orienting, hypothalamic allostasis, and five neuromodulators (`dopamine`, `serotonin`, `noradrenaline`, `acetylcholine`, `oxytocin`) through thalamic gating, basal-ganglia selection, hippocampal spatial-episodic memory, amygdala valuation, cerebellar forward models, six-layered neocortex, insular feeling (`hungry`, `hurting`, `sick`, `short of breath`, `afraid`, `tense`), cingulate control, prefrontal planning, frontopolar cortex (`BA10`), and the right temporoparietal junction (`rTPJ`, `@familiar/region-tpj`) ([../../brain.md](../../brain.md)). Yet spawning solitary bots without `bonds.json`, `oxytocin`, or `tpj` cannot produce shared language, cumulative tool traditions, or division of labor.

Evolutionary anthropology explains why: no solitary human invents metallurgy from scratch, and stranded individuals often fail to recreate basic Palaeolithic survival kit ([Henrich 2015](https://press.princeton.edu/books/hardcover/9780691166858/the-secret-of-our-success)) **[Established]**. Civilization emerged when five ratchets coupled multiple brains, caloric surpluses, and external artifacts into a **Collective Brain**: (1) bio-energetic and nighttime release via fire and cooking, (2) parochial neurochemical bonding and shared intentionality, (3) high-fidelity pedagogy and grounded compositional language, (4) extended material memory, and (5) norm governance, craft specialization, and inter-group trade.

**Evidence labels:** **[Established]** = broad empirical/formal consensus; **[Contested]** = active debate or failed replications treated as tunable hypotheses; **[Inference]** = Familiar's architectural mapping.

---

## 1. The Causal Ladder

```mermaid
flowchart TD
  E1["Era 1: Control of Fire & Cooking<br/>(Wrangham, Gowlett, Wiessner)<br/>Caloric surplus + safe lit night hearth"] --> E2["Era 2: Social Bonding & Shared Intentionality<br/>(Dunbar, Tomasello, Saxe)<br/>Oxytocin/endorphin trust + TPJ Theory of Mind + 'We-Goals'"]
  E2 --> E3["Era 3: Pedagogy, Language & The Cultural Ratchet<br/>(Csibra, Heyes, Steels, Kirby, Boyd & Richerson, Henrich)<br/>Simple-root lexicon + taught chains"]
  E3 --> E4["Era 4: Sedentism, Storage & Division of Labor<br/>(Smith, Ostrom, Childe)<br/>Shared granaries + striatal craft specialization + barter"]
  E4 --> E5["Era 5: Extended Mind & Material Symbols<br/>(Clark & Chalmers, Malafouris, Schmandt-Besserat)<br/>Boundary signs + debt tallies + externalized recipe books"]
  E5 --> E6["Era 6: Bronze-Age Civilization & Ultrasociety<br/>(Turchin, Scott, Earle)<br/>Distant Copper+Tin trade + written ledgers + institutions"]
```

---

## 2. The Seven Scientific Pillars

### Pillar 1 — Fire, Cooking, and the Nighttime Hearth
- **Cooking Hypothesis (Wrangham 2009; Fonseca-Azevedo & Herculano-Houzel 2012):** Great apes spend 4–7 hours daily chewing raw food **[Established]**. Externalizing digestion onto fire raised caloric yield to fund the primate neocortex (~20% of resting energy) while freeing daytime hours for toolmaking and exploration **[Established]** *(exact onset ~1.8 Ma vs. continuous hearths at 400–780 ka is **[Contested]**, [Gowlett 2016](https://royalsocietypublishing.org/doi/10.1098/rstb.2015.0164))*.
- **Firelight Hypothesis (Wiessner 2014; Dunbar 2014):** Among Ju/'hoansi hunter-gatherers, 75%+ of daytime talk is practical/economic, whereas ~81% of nighttime firelight talk is storytelling, social imagination, and norm building when darkness halts foraging **[Established]**.
- **In Familiar [Inference]:** Cooked meat restores 2.5×–4× raw food value, and lit campfires supply `blockLight`. Combining `food_bar`, `food_stock`, `night_light`, medullary `illness` (`bodyNeeds`), and dusk-weighted `affiliation` (`socialNeeds` in `packages/minecraft-brain/src/needs.ts`) with reticular dusk `sleepy` (`0.68 * nightness` in `arousal.ts`) and `gather_at_hearth` draws campmates to the fire each evening before sleep.

### Pillar 2 — The Social Brain & Parochial Neurochemistry
- **Social Brain Hypothesis (Dunbar 1998):** Primate neocortex ratio scales with layered social network capacity (~5, ~15, ~50, ~150) **[Established; exact 150 point-estimate Contested]**.
- **Two-Stage Bonding (De Dreu et al. 2010; Young & Wang 2004; Tarr, Launay & Dunbar 2016):**
  1. **Oxytocin (dyadic parochial trust):** Strengthens attachment, generosity, and forgiveness toward *bonded partners* while sharpening vigilance toward *untrusted strangers* ([De Dreu et al. 2010](https://www.science.org/doi/10.1126/science.1189047)) **[Established in mammals; human intranasal trials Contested]**.
  2. **Endorphins / $\mu$-opioids (group synchrony):** Collective hearth gathering and synchronous work bond multiple campmates simultaneously beyond one-on-one grooming limits ([Tarr, Launay & Dunbar 2016](https://royalsocietypublishing.org/doi/10.1098/rsos.160291)) **[Established]**.
- **In Familiar [Inference]:** `@familiar/neuromodulators` (`src/oxytocin/`) persists dyadic `{ trust, familiarity, reciprocity, lastSeen }` in `data/<bot>/bonds.json` (`createBondStore`), shares `oxytocin` and `synchrony` (`createOxytocinRegion`), relieves `affiliation` (`socialReliefOf`), and scales parochial threat vigilance (`peerVigilanceFactor`).

### Pillar 3 — Shared Intentionality, Theory of Mind, and Pedagogy
- **Shared Intentionality (Tomasello et al. 2005; Tomasello 2014):** Humans progressed from **Joint Intentionality** (dyadic "we-goals", joint attention, complementary roles, spoil-sharing) to **Collective Intentionality** (group conventions and norms) **[Established]**.
- **Theory of Mind (`rTPJ`, Saxe & Kanwisher 2003):** Tracking what another agent sees, holds, and intends recruits a dedicated `rTPJ` / `dmPFC` network **[Established]**.
- **Natural Pedagogy vs. Cognitive Gadgets:** **Csibra & Gergely (2009)** show ostensive cues (gaze, name-calling, demonstration) mark generalizable cultural procedures **[Established behaviorally]**, whereas **Heyes (2018)** argues mindreading and imitation are culturally tuned atop general associative learning **[Contested]**.
- **In Familiar [Inference]:** `@familiar/region-tpj` (`tpj` in `bots.json`, translated by `packages/minecraft-brain/src/tpj.ts`) computes `ws.social`, `joint_attention`, head-channel `look_at` gaze-following, grounded root-word referents (`data/<bot>/lexicon.json`), and dyadic `jointGoal` commitments alongside procedural chains (`data/<bot>/chains.json`, `data/<bot>/learned-skills.json`).

### Pillar 4 — Dual Inheritance, Cumulative Culture, and Demography
- **Selective Social Learning (Boyd & Richerson 1985; Henrich 2015):** Cumulative culture relies on **payoff bias** (copying need-relieving outcomes), **prestige/skill bias** (copying consistent high-performers), and **conformist bias** **[Established]**.
- **Demographic Ratchet (Henrich 2004; Derex et al. 2013):** Because transmission introduces error $\epsilon$ while rare exploration (`frontopolar` `explore`) yields improvements $\Delta$, skill complexity grows ($\Delta\bar{z} > 0$) only when interconnected group size $N$ and fidelity $(1 - \epsilon)$ exceed a critical threshold **[Established]**.

### Pillar 5 — Grounded Protolanguage & Semiotic Dynamics
- **Deixis -> Naming Games -> Compositionality:** Human communication grounds reference in **deictic pointing** and ostensive offering (**Tomasello 2008**), aligns shared lexicons through decentralized **Naming Games** (**Steels 2015**), and develops reusable root combinations (`["share", "food"]`, `["fire", "wood"]`, `["danger", "north"]`) when passed through a compact vocabulary bottleneck (**Kirby, Cornish & Smith 2008**) **[Established]**.

### Pillar 6 — Extended Mind & Material Symbols
- **Material Engagement & Accounting (Clark & Chalmers 1998; Malafouris 2013; Schmandt-Besserat 1992):** Humans offload spatial, working, and institutional memory onto trails, chests, boundary markers, and Near Eastern clay tokens (~8000–3100 BCE) that evolved into Bronze-Age cuneiform for surplus/debt accounting once trade outgrew hippocampal memory **[Established]**, driving cultural copying error $\epsilon \to 0$.

### Pillar 7 — Division of Labor, Commons Governance, and Bronze-Age States
- **Specialization, Commons, and Trade (Smith 1776; Ostrom 1990; Chudek & Henrich 2011; Childe 1950; Turchin 2016; Scott 2017):** Striatal habit chunking (`habits.json`, `learned-skills.json`), cerebellar calibration (`models.json`), and tool ownership create learning-by-doing comparative advantage when sharing costs less effort (`cingulate`) than solo self-provisioning **[Established]**. Shared granaries require clear boundaries, reciprocity tracking, and graduated sanctions (**Ostrom 1990**), while **Bronze-Age** metallurgy—requiring geologically separated **Copper** and **Tin**—demanded agricultural surplus, inter-camp trade, and persistent ledgers **[Established; cooperative vs. coercive state origins Contested]**.

---

## 3. Locked Design Decisions in Familiar

1. **1–3 English Root Words + Gaze-Grounded Deixis (No Free-Form Chat):** Bots speak via `speak` (`packages/minecraft/src/skills/social.ts` → `doSpeak` in `primitives/speak.ts`), sanitized on receipt by `sanitizeRootUtterance` (`packages/region-tpj/src/lexicon.ts`) to 1–3 lowercase alphabetic root words (prioritizing `CORE_ROOT_WORDS` and stripping prose filler). `encodeState` (`packages/minecraft/src/encode/encode-state.ts`) stamps heard speech in `nearby.spoken` with `pointingAt: speaker?.lookingAt ?? null`; `share_food` pairs `doLookAt`, `doDrop`, and `doSpeak(bot, "share food")`; `createRootLexicon` logs word-to-referent co-occurrences in `data/<bot>/lexicon.json`.
2. **Real Sensory Item Names + Data-Driven Procedural Chains:** Items keep real sensory identifiers (`flint`, `campfire`, `raw_copper`) so `engine-jev` and thalamic views stay grounded, while `@familiar/region-motor` (`chunks.ts`, `data/<bot>/chains.json`) records successful multi-step non-reflex routines, names thrice-proven chains via `ClaudePlanner.nameRoutine`, and saves them in `data/<bot>/learned-skills.json` (`@familiar/core` `createChainSkill`), paired with counterfactual `explore` in `@familiar/region-frontopolar`.
3. **Persistent Identity Across Respawns (`data/<bot>/*.json`):** Bots keep all 20 learning stores across deaths (`bonds.json`, `lexicon.json`, `habits.json`, `learned-skills.json`, `memories.json`, `map.json`, etc.), with `newLife` (`packages/minecraft-brain/src/rewards.ts`) blocking respawn refills from counting as earned rewards; mortal generational turnover into naive offspring remains an open future extension.

---

## 4. Live Module Mapping & Cultural Evolution Roadmap

| Component | Package / File | Live Role in Familiar |
|---|---|---|
| **Parochial Bonding** | `@familiar/neuromodulators` (`src/oxytocin/`) | `createBondStore` (`data/<bot>/bonds.json`), `createOxytocinRegion` (`oxytocin`, `synchrony`), `socialReliefOf`, `peerVigilanceFactor` (`0.35×` allies `>= 0.4`, `1.25×` rivals `< 0.2`) |
| **Temporoparietal Junction** | `@familiar/region-tpj` (`src/`) | `ws.social` (`{ peers, trustedNear, atHearth, sharedTarget, heard, jointGoal, line }`), `joint_attention` (`0` / `0.5` / `1`), head-channel `look_at` gaze-following, `sanitizeRootUtterance`, `data/<bot>/lexicon.json`, `updateJointGoal` |
| **Affiliation & Body Needs** | `@familiar/minecraft-brain/src/needs.ts` | `socialNeeds` (`affiliation`, `0.35` day → `1.0` night, `1.45×` relief at lit hearth), `playerNeeds` (`food_bar`, `health`, `danger`, `night_light`, `tools`, `food_stock`, `torches`), `bodyNeeds` (`illness` from `sick`) |
| **Social Body Skills** | `@familiar/minecraft/src/skills/social.ts`, `primitives/speak.ts`, `senses.ts` | Pure body layer: `speak` (`head` channel, 1–3 root words), `gather_at_hearth` (approach campfire/campmate within 3 blocks), `share_food` (within 2.5 blocks with `>= 2` safe foods, drop 1, utter `"share food"`), `nearby.spoken` |
| **Brain Translators** | `@familiar/minecraft-brain/src/tpj.ts`, `apps/run-bot/src/brain.ts` | `atHearthOf`, `playerOxytocinMoment` (co-presence, synchrony, `share_food`, heard `"share food"`, player-attack betrayal), `playerTpj`, and thalamic `withSocial` |

| Stage | Live Coverage in `@familiar/*` | Open Civilization Extensions |
|---|---|---|
| **1 — Fire & Night Hearth** | **Live:** `food_bar`, `food_stock`, `night_light`, `illness`, dusk `affiliation`, reticular `sleepy` (`0.68 * nightness`), `slept_through_night`, `gather_at_hearth`, `oxytocin` + `synchrony` + `bonds.json` | Autonomous fire-lighting chains |
| **2 — Joint Attention & Root Speech** | **Live:** `@familiar/region-tpj` (`ws.social`, `joint_attention`, `look_at` gaze-following, `lexicon.json`, dyadic `jointGoal`), `speak`, `share_food`, `withSocial` | False-belief tracking for absent peers; 3+ agent role assignment |
| **3 — Procedural Chains & Ratchet** | **Individual half live:** `@familiar/region-motor` (`chains.json`), `createChainSkill` (`learned-skills.json`), `@familiar/region-frontopolar` (`explore`) | Observational peer-chain imitation; mortal generational turnover |
| **4 — Storage, Habits & Commons** | **Individual half live:** `chests.json` (`take_items`, `deposit_items`), `habits.json`, `models.json`, cingulate `ws.trouble`, `bonds.json` `reciprocity` | Communal chest free-rider sanctions; crop-farming skills |
| **5 — Extended Material Symbols** | **Internal stores live:** `memories.json`, `map.json`, `notes.json` | Reading/writing world-placed Minecraft signs and books as external tallies |
| **6 — Inter-Camp Trade** | **Dyadic foundation live:** `share_food`, `bonds.json` `trust`/`reciprocity`, `CORE_ROOT_WORDS` (`copper`, `tin`, `bronze`, `share`, `give`, `need`) | Multi-camp comparative-advantage barter and persistent trade ledgers |

---

## Primary Sources

- **Boyd, R., & Richerson, P. J.** (1985). *Culture and the Evolutionary Process*. University of Chicago Press. **[Established]**
- **Childe, V. G.** (1950). The Urban Revolution. *Town Planning Review*, 21(1), 3–17. **[Established; causal arrow Contested]**
- **Chudek, M., & Henrich, J.** (2011). Culture–gene coevolution, norm-psychology and the emergence of human prosociality. *Trends in Cognitive Sciences*, 15(5), 218–226. **[Established]**
- **Clark, A., & Chalmers, D.** (1998). The Extended Mind. *Analysis*, 58(1), 7–19. **[Established framework]**
- **Csibra, G., & Gergely, G.** (2009). Natural pedagogy. *Trends in Cognitive Sciences*, 13(4), 148–153. **[Established behaviorally; nativism Contested]**
- **De Dreu, C. K. W., et al.** (2010). The neuropeptide oxytocin regulates parochial altruism in intergroup conflict among humans. *Science*, 328(5984), 1408–1411. **[Contested intranasal methods; parochial principle supported]**
- **Derex, M., et al.** (2013). Experimental evidence for the influence of group size on cultural complexity. *Nature*, 503, 389–391. **[Established]**
- **Dunbar, R. I. M.** (1998). The social brain hypothesis. *Evolutionary Anthropology*, 6(5), 178–190. **[Established; exact 150 Contested]**
- **Dunbar, R. I. M.** (2014). How conversations around campfires came to be. *PNAS*, 111(39), 14013–14014. **[Established]**
- **Fonseca-Azevedo, K., & Herculano-Houzel, S.** (2012). Metabolic constraint imposes tradeoff between body size and number of brain neurons in human evolution. *PNAS*, 109(45), 18571–18576. **[Established]**
- **Gowlett, J. A. J.** (2016). The discovery of fire by humans: a long and convoluted process. *Phil. Trans. R. Soc. B*, 371(1696), 20150164. **[Established]**
- **Henrich, J.** (2004). Demography and cultural evolution: the Tasmanian case. *American Antiquity*, 69(2), 197–214. **[Established]**
- **Henrich, J.** (2015). *The Secret of Our Success*. Princeton University Press. **[Established]**
- **Heyes, C.** (2018). *Cognitive Gadgets*. Harvard University Press. **[Contested vs. innate modules]**
- **Kirby, S., Cornish, H., & Smith, K.** (2008). Cumulative cultural evolution in the laboratory. *PNAS*, 105(31), 10681–10686. **[Established]**
- **Malafouris, L.** (2013). *How Things Shape the Mind*. MIT Press. **[Established framework]**
- **Ostrom, E.** (1990). *Governing the Commons*. Cambridge University Press. **[Established]**
- **Saxe, R., & Kanwisher, N.** (2003). The role of the temporo-parietal junction in "theory of mind". *NeuroImage*, 19(4), 1835–1842. **[Established]**
- **Schmandt-Besserat, D.** (1992). *Before Writing, Vol. I*. University of Texas Press. **[Established]**
- **Scott, J. C.** (2017). *Against the Grain*. Yale University Press. **[Contested vs. Childe]**
- **Steels, L.** (2015). *The Talking Heads Experiment*. Language Science Press. **[Established]**
- **Tarr, B., Launay, J., & Dunbar, R. I. M.** (2016). Silent disco: dancing in synchrony leads to elevated pain thresholds and social closeness. *Royal Society Open Science*, 3(10), 160291. **[Established]**
- **Tomasello, M., et al.** (2005). Understanding and sharing intentions. *Behavioral and Brain Sciences*, 28(5), 675–691. **[Established]**
- **Tomasello, M.** (2008). *Origins of Human Communication*. MIT Press. **[Established]**
- **Tomasello, M.** (2014). *A Natural History of Human Thinking*. Harvard University Press. **[Established]**
- **Turchin, P.** (2016). *Ultrasociety*. Beresta Books. **[Established model; warfare primacy Contested]**
- **Wiessner, P.** (2014). Embers of society: Firelight talk among the Ju/'hoansi Bushmen. *PNAS*, 111(39), 14027–14035. **[Established]**
- **Wrangham, R.** (2009). *Catching Fire: How Cooking Made Us Human*. Basic Books. **[Established energetics; 1.8 Ma date Contested]**
- **Young, L. J., & Wang, Z.** (2004). The neurobiology of pair bonding. *Nature Neuroscience*, 7(10), 1048–1054. **[Established]**
