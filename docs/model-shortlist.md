# Familiar model shortlist

[M1](roadmap.md#phase-3--research-and-benchmark-models) verifies published model metadata and the refresh process. [M5](gameplay.md) compares gameplay outcomes and measured API cost for the shortlisted routes.

**Current choice.** The [live default](hybrid-routing.md) pairs local reactions with GPT-6 Luna planning following the [M4 replay](model-comparison.md) and [M5 gameplay and final evaluation](gameplay.md). Keep Jev and the pinned GPT-4.1 mini configuration for historical comparisons until [14 January 2027](https://developers.openai.com/api/docs/deprecations). Haiku and the two local MLX rankers did not meet the replay criteria.

## Before comparing models

The [refresh script](../apps/run-bot/scripts/model-shortlist.ts) reads public metadata. These commands need no API keys, download no weights and send no bot data.

```sh
pnpm models:refresh
pnpm models:check
pnpm --silent models:preflight q9 deepinfra luna > comparison-models.json
```

1. Refresh the table and review changes, especially licence, price, precision and version. The full check compares the table with live sources and checks today's UTC date.
2. For each comparison, pass its keys to `models:preflight` immediately before the run. Keep its timestamped JSON beside the results. This command only checks metadata. New runners should await `prepareComparison(keys, directory)` before starting timers or making requests.
3. The [paid trial launcher](../apps/run-bot/scripts/staged-bot.mjs) does this automatically for the selected Jev and OpenAI baselines and saves `model-shortlist.json` in each new trial directory. The three single-provider `--live` comparisons emit their fresh record on stderr to preserve CSV output on stdout. Offline fixtures and historical replays stay offline.

Every comparison reads the selected sources again, even on the same day. An unavailable source, changed row or held candidate stops that comparison. A stale table date alone does not prevent a selected comparison from using unchanged data verified live. A failed refresh leaves the previous file intact. When changing models or rates, review the adapters and trial cost calculations separately. The table never changes the bot defaults or reprices old trials.

## Candidates and baselines

<!-- shortlist:start -->

Price and metadata date **2026-12-24 UTC**. USD per million text tokens, standard input / output.

| Key | Model version or pinned route | Licence | Quantization | Hardware | Supported output | USD / 1M | Use | Sources |
|---|---|---|---|---|---|---|---|---|
| q4 | `mlx-community/Qwen3.5-4B-MLX-4bit@32f3e8ecf654` | apache-2.0 (base apache-2.0) | MLX 4-bit affine, group 64, 2.83 GiB | M4 Pro, 24 GiB shared | Generated text | Local | First local ranker and short plans | [1](https://huggingface.co/mlx-community/Qwen3.5-4B-MLX-4bit/tree/32f3e8ecf65426fc3306969496342d504bfa13f3) [2](https://huggingface.co/Qwen/Qwen3.5-4B/tree/851bf6e806efd8d0a36b00ddf55e13ccb7b8cd0a) [3](https://huggingface.co/mlx-community/Qwen3.5-4B-MLX-4bit/resolve/32f3e8ecf65426fc3306969496342d504bfa13f3/config.json) |
| gemma | `lmstudio-community/gemma-4-E4B-it-MLX-4bit@ce713a0013bb` | apache-2.0 (base apache-2.0) | MLX 4-bit affine with 126 8-bit overrides, group 64, 6.36 GiB | M4 Pro, 24 GiB shared | Generated text | Local | Independent small model | [1](https://huggingface.co/lmstudio-community/gemma-4-E4B-it-MLX-4bit/tree/ce713a0013bb7090305edfb8e3773a07ccae35c1) [2](https://huggingface.co/google/gemma-4-E4B-it/tree/4ecc2ba63bcac23ba4a767fc87025b1450f84c9c) [3](https://huggingface.co/lmstudio-community/gemma-4-E4B-it-MLX-4bit/resolve/ce713a0013bb7090305edfb8e3773a07ccae35c1/config.json) |
| q9 | `mlx-community/Qwen3.5-9B-MLX-4bit@938d8919941c` | apache-2.0 (base apache-2.0) | MLX 4-bit affine, group 64, 5.54 GiB | M4 Pro, 24 GiB shared | Generated text | Local | Planning under memory pressure | [1](https://huggingface.co/mlx-community/Qwen3.5-9B-MLX-4bit/tree/938d8919941c6e7efd3c7150eff7fe9d12afa631) [2](https://huggingface.co/Qwen/Qwen3.5-9B/tree/c202236235762e1c871ad0ccb60c8ee5ba337b9a) [3](https://huggingface.co/mlx-community/Qwen3.5-9B-MLX-4bit/resolve/938d8919941c6e7efd3c7150eff7fe9d12afa631/config.json) |
| deepinfra | `Qwen/Qwen3.5-9B:deepinfra` | apache-2.0 weights + service terms | bf16 | Managed, chip undisclosed | Text, structured JSON, tools | $0.1 / $0.15 | Same base as q9, different precision | [1](https://huggingface.co/Qwen/Qwen3.5-9B/tree/c202236235762e1c871ad0ccb60c8ee5ba337b9a) [2](https://router.huggingface.co/v1/models) |
| coreweave | `openai/gpt-oss-20b:coreweave` | apache-2.0 weights + service terms | fp4 | Managed, chip undisclosed | Text, structured JSON, tools | $0.03 / $0.13 | Open reasoning model for recovery | [1](https://huggingface.co/openai/gpt-oss-20b/tree/6cee5e81ee83917806bbde320786a8fb61efebee) [2](https://router.huggingface.co/v1/models) |
| luna | `gpt-6-luna` | Proprietary API | Undisclosed | Managed, chip undisclosed | Text, JSON Schema, tools | $0.1 / $0.5 | Default OpenAI planner, short context | [1](https://developers.openai.com/api/docs/models/gpt-6-luna) |
| haiku | `claude-haiku-5-5` | Proprietary API | Undisclosed | Managed, chip undisclosed | Text, JSON Schema, tools | $0.1 / $0.5 | Routing and planning up to 100k input | [1](https://platform.claude.com/docs/en/models/haiku-5-5/overview) [2](https://platform.claude.com/docs/en/build-with-claude/structured-outputs) [3](https://platform.claude.com/docs/en/about-claude/pricing) |
| gemini | `gemini-3.1-flash-lite` | Proprietary API | Undisclosed | Managed, chip undisclosed | Text, JSON Schema, tools | $0.25 / $1.5 | Short decisions, standard paid tier | [1](https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-lite) |
| sonnet | `claude-sonnet-5-6` | Proprietary API | Undisclosed | Managed, chip undisclosed | Text, JSON Schema, tools | $2 / $10 | Hard plans and social reasoning | [1](https://platform.claude.com/docs/en/models/sonnet-5-6/overview) [2](https://platform.claude.com/docs/en/build-with-claude/structured-outputs) |
| claude | `claude-sonnet-5-5` | Proprietary API | Undisclosed | Managed, chip undisclosed | Text, JSON Schema, tools | $2 / $10 | Existing Claude default, legacy | [1](https://platform.claude.com/docs/en/models/sonnet-5-5/overview) [2](https://platform.claude.com/docs/en/build-with-claude/structured-outputs) |
| gpt41 | `gpt-4.1-mini-2025-04-14` | Proprietary API | Undisclosed | Managed, chip undisclosed | Text, JSON Schema, tools | $0.4 / $1.6 | Pinned baseline until 2027-01-14 | [1](https://developers.openai.com/api/docs/models/gpt-4.1-mini) [2](https://developers.openai.com/api/docs/deprecations) |
| jev | `jev-1.14.0` | Proprietary API | Undisclosed | Managed, chip undisclosed | Typed choice probabilities, score, Noul | $0.042 / $0 | Fast baseline, jev-latest, standard rate | [1](https://docs.typesafe.ai/models) |

<!-- shortlist:end -->

### Reading the entries

- **Local.** Source links give the exact MLX repository revision, upstream model and pinned quantization config. The JSON includes full revision IDs. Sizes sum the weight shards. On the project Mac, test one shared process alongside Minecraft and measure actual peak memory, queue time, throughput and energy. Local weights have no hosted token fee. Electricity and hardware costs are unmeasured. Text generation alone gives no guarantee of schema enforcement.
- **Gemma.** The [original MLX conversion](https://huggingface.co/mlx-community/gemma-4-e4b-it-4bit/tree/475b9088d29754a3379866cf5aeb6b41acd313c2) lists `gemma` while [Google specifies Apache 2.0](https://ai.google.dev/gemma/docs/gemma_4_license). The selected LM Studio conversion matches the base licence. Its configuration overrides the default precision for individual components.
- **Hosted open weights.** Use the exact [provider suffix](https://huggingface.co/docs/inference-providers/providers) with Hugging Face's chat endpoint. The [router listing](https://router.huggingface.co/v1/models) supplies availability, precision, formats and prices. Upstream source revisions identify the reference weights only. The hosted build revision and accelerator are absent from this listing. Record the returned model and endpoint on every run. [Service terms](https://huggingface.co/terms-of-service) and [billing](https://huggingface.co/docs/inference-providers/en/pricing) apply separately from the weights licence.
- **Proprietary APIs.** The version is the published snapshot or service identifier. The compared listings omit the physical accelerator and weight precision. See the service terms for [OpenAI](https://openai.com/policies/services-agreement/), [Anthropic](https://www.anthropic.com/legal/commercial-terms), [Gemini](https://ai.google.dev/gemini-api/terms) and [TypeSafe](https://typesafe.ai/legal/terms). Standard text rates exclude caching, longer-context tiers, batch discounts, tools and regional charges.
- **Compatibility.** The [fast engine](../packages/engine-jev/src/from-jev.ts) consumes choice probabilities. A generated skill name does not supply that distribution. The [planner](../packages/engine-openai/src/openai-planner.ts) uses a strict schema. Advertised JSON support still requires a test against that schema. [Luna](https://developers.openai.com/api/docs/models/gpt-6-luna) limits Chat Completions function calling to reasoning effort `none`. Its normal structured output and function calling are distinct features.

## Verification on 2026-12-24

All 12 selected entries passed live metadata checks and a joint preflight. Two consecutive trial directory checks made six fresh public reads and wrote separate timestamped records. The offline path made zero reads. Simulated source outages stopped all nine paid Minecraft launchers and three live comparisons before inference. The [tests](../apps/run-bot/src/model-shortlist.test.ts) also cover price drift, missing capabilities, alias moves and conflicting licence data.

The offline planner, cue and joint-goal checks passed. In a local two-bot Minecraft check using a scripted server, both characters went from seven to eight logs with full health and no region errors. No paid inference or model performance comparison was run for M1. Adapter compatibility, held-out decisions, performance and multi-world results belong to M2–M5.
