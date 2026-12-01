# Language areas (Broca's and Wernicke's)

Along the Sylvian fissure of the left hemisphere, posterior temporal **Wernicke's area** (`BA22`) and inferior frontal **Broca's area** (`BA44/45`) form a dual-stream language circuit: a **ventral semantic stream** maps heard speech onto grounded concepts, while a **dorsal sensorimotor stream** along the arcuate fasciculus sequences utterances for speech and sustains silent **inner speech** in working memory. In Familiar these mechanisms run in `@familiar/region-language` (`language`, writing `ws.language` and updating `data/<bot>/lexicon.json`), paired with `playerLanguage` in `@familiar/minecraft-brain`, `@familiar/region-tpj` (`ws.social`), and `speak` (`["head"]`) in `@familiar/minecraft`.

## Dual streams, grounded words and the phonological loop

![Dual-stream language network: Wernicke's, Broca's and the phonological loop](images/15-language-areas-01.svg)

| Node / pathway | Primary computation |
| --- | --- |
| Wernicke's area (`BA22`, posterior STG/STS) | Decodes acoustic/lexical word forms and binds utterances to speaker gaze, deictic locus and speech acts (`warn`, `request`, `offer`, `direct`, `inform`, `greet`, `affirm`, `negate`) |
| Ventral semantic stream (middle/inferior temporal cortex) | Maps words onto multimodal concepts (Hickok and Poeppel, 2007; Binder et al., 2009), acquiring new word↔referent links via cross-situational co-occurrence (Yu and Smith, 2007) and resolving **displaced references** when objects are named out of sight (Hockett, 1960) |
| Broca's area (`BA44/45`, left inferior frontal gyrus) | Unifies communicative intent into ordered linear token sequences (`[act] [referent] [locus]`; Levelt, 1989; Hagoort, 2005; Friederici, 2011) and gates motor speech by listener presence and conversational turn-taking |
| Dorsal stream & arcuate fasciculus (`BA22 ↔ BA44`) | Couples auditory-phonological templates to articulatory motor plans and drives the **phonological loop**—refreshing verbal working memory through silent inner speech when alone (Baddeley, 2003; Geva et al., 2011) |

- **Conversational turn-taking (Stivers et al., 2009).** Across human languages, speakers avoid talking over one another yet reply within roughly `200–500 ms` of a partner's turn end, pairing rapid pragmatic comprehension with brief pre-articulatory preparation and post-utterance refractory restraint.
- **Grounded dual-mode bottleneck (Kirby, Cornish and Smith, 2008; Yu and Smith, 2007).** Comprehension extracts structured meaning from rich natural chat as well as compact peer speech, whereas overt production starts as a tight `2`-word proto-utterance bottleneck and expands up to `4` grounded words as the personal lexicon accumulates verified world referents.

## For Familiar

Wired in `apps/run-bot/src/{brain,loop-mode,bot-config}.ts`, `@familiar/region-language` (`createLanguageRegion`, `layer: 1`, `everyMs: 0`) runs right before `tpj` so all inter-region communication flows strictly through `Workspace` (`ws.language`; see [../../brain.md](../../brain.md) and [14-temporoparietal-junction.md](14-temporoparietal-junction.md)). Configured under `language` in `bots.json` (`DEFAULT_LANGUAGE`: `wernicke`, `broca`, `innerSpeech`, `grounding` at `1`, `readers: { thalamus, planner, colliculus, focus, broca }` at `1`; `SHADOW_LANGUAGE` computes `ws.language` and traces with `readers: 0`; `NO_LANGUAGE` disables all modules):

![Language region in Familiar: @familiar/region-language and workspace readers](images/15-language-areas-02.svg)

| Language mechanism | In Familiar | Built in |
| --- | --- | --- |
| Wernicke comprehension (`wernicke.ts`) | `comprehendUtterances` (`language.wernicke`, `COMPREHENSION_WINDOW_MS = 12 s`) parses both natural player chat and compact peer speech within embodied `<= 24`-block earshot into `MeaningFrame`s (`speechAct`, `words`, `referent`, `targetId`, `direction`, `confidence`), resolving deictic `pointingAt` first and falling back to learned `lexicon.resolve(word)` displaced reference (`confidence >= 0.45`) or core referents; shares `COMPREHENSION_SIGNAL` (`"comprehension"`) | `packages/region-language/src/wernicke.ts`, `packages/minecraft/src/senses.ts` |
| Cross-situational grounding (`lexicon.ts`) | `createGroundedLexicon` (`data/<bot>/lexicon.json`, `language.grounding`) tracks `{ word, referent, uses, lastUsedAt, associations, confidence }`: when a speaker names content tokens while pointing at or jointly attending a perceived world kind (`pointingAtKind` / `sharedKind`), Hebbian co-occurrence updates `associations[kind]` and promotes the modal referent (`confidence = best / total`), unlocking developmental utterance length (`maxWords`: `2` below `5` grounded words, `3` at `5..14`, `4` at `15+`) | `packages/region-language/src/lexicon.ts`, `apps/run-bot/src/memory-store.ts` |
| Broca production & turn-taking (`broca.ts`) | `formulateSpeech` (`language.broca`, `readers.broca`) proposes `speak` (`["head"]`, `1–4` grounded words using `lexicon.wordFor(kind)`) **only when `peersInEarshot > 0` (`<= 24` blocks)**: warns allies of perceived hostiles (`"danger <kind> <dir>"`, urgency `0.78`, `WARN_COOLDOWN_MS = 4 s`), answers partner `request`/`warn`/`direct`/`greet` turns after `TURN_GAP_MIN_MS = 250 ms` within `TURN_WINDOW_MS = 6 s` (`0.64`), or calls out pressing needs/surplus food/watched finds (`0.54`, `SPEECH_COOLDOWN_MS = 12 s`), staying silent while asleep or fleeing unless issuing an urgent warning | `packages/region-language/src/broca.ts`, `packages/minecraft/src/skills/social.ts` |
| Silent inner speech (`inner-speech.ts`) | `rehearseInnerSpeech` (`language.innerSpeech`, `INNER_SPEECH_REFRESH_MS = 2 s`, `INNER_SPEECH_HOLD_MS = 6 s`) maintains a silent `1–4` word phonological-loop phrase on `ws.language.innerSpeech` from the active `ws.goal` step, comprehended partner request, or `ws.frontopolar.watchFor` cue—active even when alone (`peersInEarshot === 0`) without emitting chat—and shares `INNER_SPEECH_SIGNAL` (`"inner_speech"`) | `packages/region-language/src/inner-speech.ts`, `language-region.ts` |
| Workspace readers (`tpj`, `colliculus`, `focus`, `thalamus`, `prefrontal`) | `tpj` reads `ws.language.comprehended` alongside raw utterances to form dyadic `jointGoal`s; `colliculus` adds `ws.language.latest.referent` to `watchedByGoals` (`readers.colliculus`); `focus` adds `comprehension` and `inner_speech` ACh boosts (`readers.focus`); `thalamus` dresses `instinct` and `prefrontal` views via `withLanguage` (`readers.thalamus`); `prefrontal` wakes on actionable partner `warn`/`request`/`direct` notes (`LANGUAGE_WAKE_GAP_MS = 8 s`, `readers.planner`) | `packages/minecraft-brain/src/language.ts`, `packages/region-tpj/src/tpj-region.ts`, `apps/run-bot/src/brain.ts` |

Live boundaries: `language` obeys the embodied `24`-block earshot limit in `senses.ts` and line-of-sight `isPerceived` checks in `playerLanguage`, grounds lexical referents to single concrete entity/block/item kinds rather than recursive phrase-structure trees, and never emits public chat when no listener is in earshot.

## How solid is this

- **Well established:** dual-stream speech organization separating ventral lexical-semantic mapping from dorsal auditory-motor integration (Hickok and Poeppel, 2007; Friederici, 2011), left inferior frontal unification and serial speech formulation (Levelt, 1989; Hagoort, 2005), distributed multimodal semantic grounding (Binder et al., 2009), cross-situational word learning (Yu and Smith, 2007), rapid cross-linguistic turn-taking (Stivers et al., 2009), and left fronto-parietal inner-speech working-memory rehearsal along the dorsal pathway (Baddeley, 2003; Geva et al., 2011). `## For Familiar` describes software engineering mappings.

## Sources

- [Hickok and Poeppel, The cortical organization of speech processing (Nature Reviews Neuroscience, 2007)](https://pubmed.ncbi.nlm.nih.gov/17431404/)
- [Friederici, The brain basis of language processing: from structure to function (Physiological Reviews, 2011)](https://pubmed.ncbi.nlm.nih.gov/21989620/)
- [Levelt, Speaking: From Intention to Articulation (MIT Press, 1989)](https://mitpress.mit.edu/9780262620895/speaking/)
- [Hagoort, On Broca, brain, and binding: a new framework (Trends in Cognitive Sciences, 2005)](https://pubmed.ncbi.nlm.nih.gov/16054419/)
- [Binder, Desai, Graves and Conant, Where is the semantic system? A critical review and meta-analysis of 120 functional neuroimaging studies (Cerebral Cortex, 2009)](https://pubmed.ncbi.nlm.nih.gov/19329570/)
- [Baddeley, Working memory and language: an overview (Journal of Communication Disorders, 2003)](https://pubmed.ncbi.nlm.nih.gov/12742667/)
- [Geva, Jones, Crinion, Price, Baron and Warburton, The neural correlates of inner speech defined by voxel-based lesion–symptom mapping (Brain, 2011)](https://pubmed.ncbi.nlm.nih.gov/21975588/)
- [Yu and Smith, Rapid word learning under uncertainty via cross-situational statistics (Psychological Science, 2007)](https://pubmed.ncbi.nlm.nih.gov/17576281/)
- [Stivers et al., Universals and cultural variation in turn-taking in conversation (PNAS, 2009)](https://pubmed.ncbi.nlm.nih.gov/19553212/)
- [Hockett, The origin of speech (Scientific American, 1960)](https://www.jstor.org/stable/24940617)
