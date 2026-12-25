# Task 28 · Do isolated communities develop distinct conventions?

**Verified on 2026-12-24 for short encounters with simultaneous arrival.** Independent communities settled on different greeting words on all three seeds in both stages. No control group converged. [Delayed encounters](#initial-results-and-change-of-protocol) were less reliable.

## Simultaneous arrival

| Seed | Scripted Echo word | Paid word | Paid adopters who heard it first | Paid speakers reusing it with a different peer | Paid individual recall |
|---|---|---|---:|---:|---:|
| 42801 | lutasu | rasopu | 2/2 | 3/3 | 3/3 |
| 42802 | korabi | vosule | 2/2 | 2/3 | 3/3 |
| 42803 | kepega | bigepe | 2/2 | 2/3 | 3/3 |

On 42802 a paid speaker initially used *mitepu*. After hearing *vosule* from peers, that speaker switched to *vosule* when greeting someone else. All nine paid learning bots and all nine local learning bots retrieved their respective group words in separate offline probes. Every control group both heard and used three different greetings.

| Stage and arm | Converged | Ticks | Jev attempts | OpenAI attempts | Missing planner reports | Estimated USD |
|---|---:|---:|---:|---:|---:|---:|
| Scripted Echo, personal | 0/3 | 642 | 0 | 0 | 0 | 0 |
| Scripted Echo, social | 3/3 | 627 | 0 | 0 | 0 | 0 |
| Paid, personal | 0/3 | 765 | 765 | 34 | 0 | 0.07551 |
| Paid, social | 3/3 | 775 | 775 | 37 | 1 | 0.08124 |

All 36 simultaneous-arrival participants stayed at 20 health with zero deaths, region errors or forced exits. The paid learning arm cost about 7.6% more at comparison rates, excluding one missing planner report. This small experiment demonstrates distinct word adoption and provides no evidence of inference savings.

Across the delayed and simultaneous comparisons, 12 paid runs used 3,734 Jev and 165 OpenAI attempts. Estimated total cost was $0.37092 excluding three missing planner reports. Each paid bot took at most 67.1 seconds from launch to stop request, with at most 155 Jev and nine OpenAI attempts. The reported models were `jev-1.14.0` and `gpt-4.1-mini-2025-04-14`. The scripted stages had no provider traffic. Type checks and 4,921 tests passed.

## Scope

The experiment tests a word for greeting another person. The **opportunity** to greet, the sound inventory and the use of a name to address someone are built in. The choice of sound, whether it spreads, who introduces it and which competing form survives are open. This is a narrow test of vocabulary formation. [Task 29](community-trials.md) follows a word across three days with changing membership. The invention of social practices and gathering sites remains open.

Each [emergent character](../tracks/emergent/src/substrate-profile.ts) has the same primitives and bodily acts. The language system can propose a greeting once per encounter after a short independent random delay. Threats, fleeing, other speech, normal turn-taking and motor arbitration still apply. An absence of more than a minute allows a new encounter. A [private voice](../packages/region-language/src/contact.ts) samples three consonant–vowel pairs on demand. No lookup uses a world seed, bot name or community identity to select a word.

A [listener](../packages/region-language/src/wernicke.ts) can associate a fresh spoken form with contact when addressed by a nearby peer or when hearing that peer address another known listener. A single live example permits tentative use. Repeated sensory frames of one turn count once. Existing lexical preferences use confidence, frequency and recency. New forms go through ordinary `speak` proposals. In the personal control each character hears and records those forms but keeps using its own invention for this proposal. The experiment holds model access and the opportunity to speak constant within each stage.

## Matched test

The [launcher](../apps/run-bot/scripts/contact-trials.mjs) creates separate disposable Minecraft servers on seeds 42801, 42802 and 42803. Both arms verify the actual seed and use unbuilt terrain, clear daylight, disabled mob spawning and a common natural spawn. The delayed schedule admits a third character 25 seconds after the first two are ready. The simultaneous schedule admits all three together. Both allow 35 seconds after all three are ready. Exposure times therefore differ between schedules. Compare the two arms within a schedule. No one commands the characters, places artifacts or sends chat during the run. Each bot gets a separate empty working directory. No scripts supply words, goals or rewards to the emergent track. No group registry or shared inference service is used.

Local Echo supplies scripted idle choices. A synthetic dominant word in each same-name **staged** save tests isolation. The audit checks that those files stay intact and that each emergent vocabulary starts empty. The paid stage uses fresh directories without even the staged decoy. Both tracks retain their public login names. Existing mixed saves stay untouched. Emergent runs now use `data/.emergent/<name>/`, so earlier unscoped histories do not automatically follow them.

## Passing rule

The [audit](../apps/run-bot/scripts/contact-audit.mjs) checks each successful speech event against its greeting proposal. It matches the sender's words to a live observation and a comprehension frame in the listener's own process. The [scorer](../apps/run-bot/scripts/contact-evidence.ts) requires all of the following.

- All three speakers finish on the same form. Both adopters heard and understood that form before their first use.
- At least one speaker uses it again for a different addressee at least 12 seconds later.
- With each saved lexicon reloaded separately, a new speech controller selects the form for a silent unfamiliar peer. This is an offline probe. A live restart is a separate test.
- In each stage at least two of three independent learning groups meet those requirements with different words. Every control ends on three different forms. All three members of every group must both speak and hear a greeting. All runs require full health, zero deaths and zero region errors.

The threshold tests whether distinct conventions can arise. It does not estimate their prevalence. Speech randomness and model choices vary between replicates. The world seed controls terrain only.

## Initial results and change of protocol

An unscored Echo pilot produced no greetings. The first implementation required the trust level for sharing resources with allies (0.4). Fresh acquaintances start at 0.25. Using the existing threshold for public replies let strangers talk. In a second pilot, two simultaneous inventors produced different forms and later both used a third speaker's form. Neither pilot enters the matched comparison.

| Delayed arrival | Converged | Ticks | Jev attempts | OpenAI attempts | Missing planner reports | Estimated USD | Minimum health |
|---|---:|---:|---:|---:|---:|---:|---:|
| Scripted Echo, personal | 0/3 | 962 | 0 | 0 | 0 | 0 | 20 |
| Scripted Echo, social | 3/3 | 937 | 0 | 0 | 0 | 0 | 20 |
| Paid, personal | 0/3 | 1,069 | 1,069 | 43 | 0 | 0.10034 | 20 |
| Paid, social | 1/3 | 1,145 | 1,125 | 51 | 2 | 0.11382 | 19 |

**The delayed paid comparison failed.** Neither stage recorded deaths or region errors. Echo communities used *mudeli*, *gopubu* and *kuvovo*. The paid results explain why the controlled result alone was insufficient.

- On 42801, the first two speakers used different forms 46 ms apart. The newcomer understood another word while waiting to speak, then sent its older proposal. One learning bot lost a point of health during exploration.
- On 42802, all three used *keruke*. Both adopters heard it first and all three independently reused and recalled it.
- On 42803, the learning group ended on *gamupe* and recalled it. No speaker reused it for a second person after 12 seconds. The control newcomer missed contact altogether after the others moved away.

[Speech selection](../packages/region-language/src/broca.ts) now drops an unsent greeting on a new turn so the next proposal can use the updated lexicon. A deterministic regression test reproduces the queued-speech failure. The next comparison starts everyone together to make contact possible before exploration. The evidence requirements stay fixed. Both the code and schedule changed, so differences between rounds cannot isolate the effect of that fix.

## Reproduction

Build with `pnpm lint` and run `pnpm test --maxWorkers=2` from the repository root. The server helper uses a local Docker image and the existing server installation mounted read-only. Only the server software, libraries and EULA are copied. Each command prints a temporary trial directory. Use the corresponding directory with the audit.

```sh
node --experimental-strip-types apps/run-bot/scripts/contact-trials.mjs --local --together
node --experimental-strip-types apps/run-bot/scripts/contact-audit.mjs <directory>
```

For a separately authorized paid run, replace `--local` with `--paid`. Omit `--together` to test delayed admission on the current code. The original queue behavior is preserved in the recorded results. Each invocation starts six three-bot communities. The [meter](../apps/run-bot/scripts/experience-meter.mjs) limits each paid process to 90 seconds, 240 Jev attempts and 15 OpenAI attempts, including retries. The [historical comparison rates](../apps/run-bot/scripts/staged-bot.mjs) price Jev input at $0.042 per million and OpenAI uncached input, cached input and output at $0.40, $0.10 and $1.60 per million respectively. Unreported usage is excluded. Estimates are for entire runs, including unrelated activities.

The [CSV](contact-trials.csv) contains one row per community. A blank word means that final speakers disagreed or someone did not speak. Adoption, reuse and retention count support for a unanimous word only. The forced-exit field was added for the simultaneous schedule. A blank means unmeasured. A forced exit means a process exceeded the shutdown grace period. Its final observations and saved lexicon must still pass the audit.
