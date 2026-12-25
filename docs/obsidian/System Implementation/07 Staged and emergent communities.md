---
tags:
  - familiar/implementation
---

# Staged and emergent communities

[[Start Here]] · System Implementation 7/9 · [[Familiar Atlas.canvas|Visual atlas]]

![Keep the two histories separate](Figures/familiar-I7.svg)

> [!question]- Which history should survive a retention test?
> Reuse the learner’s own history across sessions. Give unrelated communities independent histories.

## Choose the experiment before choosing the track

| | Staged | Emergent |
| --- | --- | --- |
| Useful question | Can the controller execute and coordinate a known job? | What can spread under a restricted starting repertoire? |
| Starting tools | Can include authored harvesting, crafting and social routines | Primitives, survival responses and allowed basic actions |
| Character history | `data/<name>/` | `data/.emergent/<name>/` |

The [emergent track](../../../tracks/emergent/README.md) excludes staged imports and authored cultural routines. [Track tests](../../../tracks/emergent/src/emergent.test.ts) guard the boundary. The isolated save path keeps a previously trained staged character from silently seeding the experiment. Use independent histories between communities. Preserve a learner's own save when retention is the question.

## Follow a greeting

[Contact speech](../../../packages/region-language/src/contact.ts) defines a social meaning, a permitted sound pattern and conditions for addressing a nearby partner. `createContactVoice` can generate a private form. The [lexicon](../../../packages/region-language/src/lexicon.ts) records associations. Heard alternatives can influence later speech.

`FAMILIAR_PRIVATE_WORDS=1` supplies a control in which the speaker keeps its own sound. Compare speaking and understanding separately. Inspect the newcomer before exposure, after first hearing, on first use and again after restart.

The experiment supplies the opportunity to greet. The particular word can become local through interaction.

[First contact comparison](../../../docs/contact-trials.md) · [Three-day membership changes](../../../docs/community-trials.md) · [[05 Learning and character saves]]

---

**Same topic** · [[07 From imitation to culture]] · [[07 What three days can show]]

**Next in System Implementation** · [[08 Local control and background planning]]
