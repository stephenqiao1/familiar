# Temporoparietal junction and the social brain

Where the temporal and parietal lobes meet behind the ear, the right temporoparietal junction (`rTPJ`) works with the posterior superior temporal sulcus (`pSTS`), dorsomedial prefrontal cortex (`dmPFC`) and hypothalamic oxytocin circuits so a brain treats other bodies as *minds*—tracking identity, gaze, pointed referents, and shared campmate goals. In Familiar, Theory of Mind, joint attention (`sharedTarget`), and dyadic `jointGoal` commitments live in `@familiar/region-tpj` (`tpj`, `ws.social`, `joint_attention`), paired with `@familiar/neuromodulators` (`oxytocin`, `synchrony`, `data/<bot>/bonds.json`), `affiliation` in `@familiar/minecraft-brain`, and `speak`, `gather_at_hearth` and `share_food` in `@familiar/minecraft`—while lexical semantic comprehension, cross-situational `data/<bot>/lexicon.json` grounding, Broca turn-taking speech, and silent inner speech live in `@familiar/region-language` (`ws.language`; see [15-language-areas.md](15-language-areas.md)), which runs immediately before `tpj`.

## Social nodes, parochial trust and firelight

| Node | Primary role |
| --- | --- |
| Posterior superior temporal sulcus (`pSTS`) | Reads eye gaze, head turns, pointing gestures and goal-directed motion |
| Right temporoparietal junction (`rTPJ`) | Theory of Mind—selectively represents what another agent sees, intends or believes rather than mere physical presence (Saxe and Kanwisher, 2003) |
| Dorsomedial prefrontal cortex (`dmPFC`) | Tracks partner identity, reputation and dyadic "we-intentions" |
| Hypothalamic oxytocin & endorphin circuits | Gates trust parochially—lowering vigilance and raising generosity toward bonded campmates while sharpening wariness toward rivals (De Dreu et al., 2010)—and elevates affiliative bonding around shared hearths |

- **Firelight camp (Wiessner, 2014; Dunbar, 2014).** Controlled fire opened evening social hours: among Ju/'hoansi foragers, daytime speech handles practical coordination whereas over four-fifths of night-time firelight talk builds social bonds around one hearth.

## Shared intentionality and grounded roots

- **Joint attention and "we-goals" (Tomasello et al., 2005; Tomasello, 2014).** Human infants establish triadic joint attention and declarative pointing at 9–12 months before syntax, building cooperation in two steps: (1) **joint attention**, aligning gaze or pointing onto a `sharedTarget` within common ground, and (2) **joint goals**, binding with a trusted partner around a shared commitment (hearth-tending, sharing food, hunting or camp defence).
- **Grounded root-word bottleneck (Kirby, Cornish and Smith, 2008; Steels, 2015).** Iterated-learning and naming-game studies show that compositional vocabularies emerge when utterances pass through a tight bottleneck—concrete root words (`fire`, `wood`, `share`, `food`, `danger`) paired with shared world attention rather than pre-shared prose grammar (implemented across Wernicke comprehension, cross-situational `lexicon.json` grounding, Broca turn-taking speech and inner speech in [15-language-areas.md](15-language-areas.md)).

## For Familiar

Wired in `apps/run-bot/src/{brain,loop-mode}.ts` whenever `data/<bot>/bonds.json` is loaded, splitting game-free packages (`@familiar/neuromodulators`, `@familiar/region-language`, `@familiar/region-tpj`), translators (`packages/minecraft-brain/src/{tpj,language,needs}.ts`), and skills (`packages/minecraft/src/skills/social.ts`; see [../../brain.md](../../brain.md), [13-frontopolar-cortex.md](13-frontopolar-cortex.md), and [15-language-areas.md](15-language-areas.md)):

![Temporoparietal junction and social brain loop](images/14-temporoparietal-junction-01.svg)

| Mechanism | In Familiar | Built in |
| --- | --- | --- |
| Parochial bonds (`bonds.json`) | `createBondStore` (`{ trust, familiarity, reciprocity, lastSeen }`, `strangerTrust = 0.25`): grows within `12` blocks (`hearthRate = 0.08`/min, `2.5x` at hearth, `1.6x` in synchrony; `8 min` familiarity) and `SocialAct`s (`"shared"` `+0.75 * shareBoost`/`-1`, `"received"` `+0.2`/`+1`, `"helped"` `+0.25`/`+1`), drops on `"betrayed"` (`-0.4`/`-2` on player hit `<= 1.5 s`), decays at `0.05`/hr | `packages/neuromodulators/src/oxytocin/{bonds,settings}.ts`, `tpj.ts` |
| Oxytocin, synchrony & vigilance | `createOxytocinRegion` (`layer: 0`, `resting = 0.2`, `tau = 10 s`) + `playerOxytocinMoment`: computes `synchrony` (`0.45`/peer at hearth, `0.3` in shared gaze), smooths `oxytocin` toward `resting + (1 - resting) * (0.7 * relief + 0.3 * synchrony)`, shares `OXYTOCIN_SIGNAL` and `SYNCHRONY_SIGNAL`; `peerVigilanceFactor` scales vigilance to `0.35x` (`trust >= 0.4`) or `1.25x` (`trust < 0.2`) | `packages/neuromodulators/src/oxytocin/{oxytocin-region,effects}.ts` |
| Dusk `affiliation` need | `socialNeeds` + `socialReliefOf`: adds `affiliation` (`kind: "social"`, `weighs: "provision"`, `spare: true`, `by: "night"`, `0.05` step) alongside `playerNeeds` and `bodyNeeds(drives.body)` (`illness`), rising by day (`max(0.35, clock.dusk)`) to `1.0` at night, relieved by peers (`trust > 0.1`, `<= 16` blocks; `1.45x` at a lit hearth `<= 6` blocks or night `blockLight >= 12`) | `packages/minecraft-brain/src/needs.ts`, `oxytocin/effects.ts` |
| Gaze & joint attention | `evaluateJointAttention` + `playerTpj`: builds sorted `PeerView`s comparing `pointingAt`/`lookingAt` with `myFocus` (`self.gaze.id ?? ws.attended?.id`), shares `JOINT_ATTENTION_SIGNAL` (`1` on `sharedTarget`, `0.5` if `trustedNear > 0`), and proposes head `look_at` (`0.48` base × trust, `1.35x` spoken, cap `0.85`) for trusted peers (`>= 0.4`, `<= 14` blocks) | `packages/region-tpj/src/{joint-attention,tpj-region}.ts`, `tpj.ts` |
| Language input (`ws.language`) & root fallback | Lexical semantic comprehension (`MeaningFrame`), cross-situational `data/<bot>/lexicon.json` grounding, Broca turn-taking `speak` proposals, and inner speech run in `@familiar/region-language` (`ws.language`; [15-language-areas.md](15-language-areas.md)). `tpj` reads `ws.language.comprehended` alongside speaker gaze/pointing, falling back to `sanitizeRootUtterance` (`1–3` roots in `ws.social.heard` for `utteranceWindowMs = 12_000 ms`) when `language` is disabled | `packages/region-language/src/`, `packages/region-tpj/src/{tpj-region,lexicon}.ts` |
| Dyadic `jointGoal` & `withSocial` | `updateJointGoal` holds `ws.social.jointGoal` (`{ partner, topic, target, since }`, `jointGoalLeaseMs = 45_000 ms`, `<= 20` blocks, `trust >= 0.4`) from comprehended partner utterances (`ws.language.comprehended` / root invitations: `hearth`/`fire`->`"hearth"`, `share`/`food`->`"share"`, `hunt`, `help`, `danger`, `gather`, `mine`, `build`) or hearth co-presence (`<= 8` blocks). `createTpjRegion` (`SHADOW_TPJ` zeroes `jointAttention`/`readers`) writes `ws.social`; `withSocial` dresses `instinct`/`prefrontal` views | `packages/region-tpj/src/{joint-goal,tpj-region,settings}.ts`, `tpj.ts` |
| Embodied social skills | `speak` (`["head"]`) chats grounded words (`doSpeak`, driven by `@familiar/region-language` Broca turn-taking); `gather_at_hearth` (`["legs", "hands"]`) approaches a lit `isHearth` (`<= 16` blocks, range `3`) or peer (`<= 20` blocks); `share_food` (`["legs", "hands", "head"]`) needs `2+` safe foods (`foodValue !== null`) and a peer (`<= 16` blocks), approaches within `2.5` blocks, drops `1` (`doDrop`) and says `"share food"` | `packages/minecraft/src/skills/social.ts`, `primitives/speak.ts` |

Live boundaries: lexical comprehension, `lexicon.json` grounding, Broca speech, and inner speech belong to `@familiar/region-language` ([15-language-areas.md](15-language-areas.md)), while `tpj` tracks present-moment gaze, held items and pointed referents (`PeerView`) rather than absent-peer false-belief snapshots, and `ws.social.jointGoal` binds one dyadic partner and `topic` at a time.

## How solid is this

- **Well established:** rTPJ mental-state selectivity alongside pSTS gaze coding (Saxe and Kanwisher, 2003), pre-syntactic joint attention and shared intentionality (Tomasello et al., 2005; Tomasello, 2014), parochial oxytocin gating (De Dreu et al., 2010), evening firelight bonding (Wiessner, 2014; Dunbar, 2014), and emergent root vocabularies under transmission bottlenecks (Kirby et al., 2008; Steels, 2015). `## For Familiar` describes software engineering mappings.

## Sources

- [Saxe and Kanwisher, People thinking about thinking people: the role of the temporo-parietal junction in "theory of mind" (2003)](https://pubmed.ncbi.nlm.nih.gov/12965304/)
- [Tomasello, Carpenter, Call, Behne and Moll, Understanding and sharing intentions: the origins of cultural cognition (2005)](https://pubmed.ncbi.nlm.nih.gov/16262930/)
- [Tomasello, A Natural History of Human Thinking (Harvard University Press, 2014)](https://www.hup.harvard.edu/books/9780674724778)
- [Wiessner, Embers of society: firelight talk among the Ju/'hoansi Bushmen (PNAS, 2014)](https://pubmed.ncbi.nlm.nih.gov/25246574/)
- [De Dreu, Greer, Handgraaf, Shalvi, Van Kleef, Baas, Ten Velden, Van Dijk and Feith, The neuropeptide oxytocin regulates parochial altruism in intergroup conflict among humans (2010)](https://pubmed.ncbi.nlm.nih.gov/20538951/)
- [Dunbar, How conversations around campfires came to be (PNAS, 2014)](https://pubmed.ncbi.nlm.nih.gov/25246572/)
- [Kirby, Cornish and Smith, Cumulative cultural evolution in the laboratory: an experimental approach to the origins of structure in human language (PNAS, 2008)](https://pubmed.ncbi.nlm.nih.gov/18667697/)
- [Steels, The Talking Heads Experiment: Origins of Words and Meanings (Language Science Press, 2015)](https://langsci-press.org/catalog/book/49)
