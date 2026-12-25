# Shared inference workers

Use the opt-in launcher flag with two or more bots.

```sh
pnpm live -- --engine jev --shared-inference --bots Alpha,Beta --fast-budget 480:240:2 --planner-budget 16:8:2
```

Each bot prepares its own observations, notes, capability list and schema. With the flag, [the launcher](../scripts/live.mjs) starts one worker thread for Jev and one for OpenAI when selected. Echo stays local. Claude uses the original transport. An omitted shared pool limit allows eight concurrent jobs with no practical lifetime cap. An explicit budget without a parallelism value still defaults to **one**, which serializes that pool.

## Boundaries

- The [bot transport](../apps/run-bot/src/shared-transport.ts) sends a JSON body, lane and local sequence number over its own IPC channel. The launcher and workers are trusted with private inputs. The [scheduler](../apps/run-bot/src/request-budget.ts) only receives the operation, lane and launcher-assigned job number on the registered bot's queue. Existing round-robin and per-bot limits apply.
- The [launcher queue](../apps/run-bot/src/inference-pool.ts) groups granted jobs for the same provider, model and operation. It posts one message to a worker for up to eight jobs, with a 12 ms flush timer. The [worker](../apps/run-bot/src/inference-worker.ts) uses the launcher's configured endpoint and credentials. It sends each job independently and returns results by job number as they finish. Each bot keeps its own schema validation, usage tracking and cooldown.
- This batches dispatch to the worker. Each item still has its own HTTP request and provider charge. No concatenated prompts, cross-bot response cache or provider-side batch discount. The launcher prints aggregate counts at shutdown. A mixed batch contains work from at least two processes.
- The original deadline runs while waiting. Cancelling before a grant costs no permit. Cancelling after a grant spends it. Once dispatched the slot stays occupied until completion or abort. Disconnects cancel that bot's work. Losing a worker closes its pool with no fallback to direct requests.

## Reproduction

```sh
pnpm lint
pnpm test --maxWorkers=3
node apps/run-bot/scripts/budget-burst.mjs
node apps/run-bot/scripts/inference-check.mjs
node --experimental-strip-types apps/run-bot/scripts/inference-trials.mjs
```

The [local isolation check](../apps/run-bot/scripts/inference-check.mjs) uses loopback HTTP only. The [Minecraft comparison](../apps/run-bot/scripts/inference-trials.mjs) uses disposable staged worlds. Its default uses scripted HTTP responses. Adding `--paid` sends fresh trial data to Jev and OpenAI and incurs charges. Each of six runs has two bots, each capped at 90 seconds, 240 Jev and eight OpenAI requests. Repeating the comparison requires its own paid allowance.

## Controlled local checks · 2026-12-24

Three processes used the same five request numbers in both lanes with different private markers. The server checked each full body and authorization header. Replies to the first process were delayed, one HTTP 503 was injected per lane, and the server set a cookie on every response. All 30 replies, including failures, returned to their owners with the expected contents and no cookies. The sixth request per bot and lane was refused before HTTP. The 15 fast jobs used three worker messages and the 15 planner jobs used four. Mixed batches carried 11 fast and 14 planner jobs. The existing four-process burst still divided 24 fast and 12 planner grants equally.

[Regression tests](../apps/run-bot/src/inference-pool.test.ts) check model and operation boundaries, metadata-only scheduling, reversed completions, worker failure and stale replies. The loopback check also covers duplicate submissions, cancellation during HTTP, disconnect with work waiting and shutdown.

On seed 42401, two staged Minecraft clients restored eight logs from seven with scripted HTTP responses. Both retained full health and neither recorded a region error or foreign marker. The first run grouped 14 of 51 requests. After preserving Jev compression on the worker's HTTP connection, the repeat grouped 12 of 52 requests (five fast batches and one planner batch containing both bots). The repeat used 50 synthetic fast responses and two synthetic planner responses. Both local runs cost $0.

## Paid comparison · 2026-12-24

Three independent Minecraft worlds used matched arenas with two separate rows of spruce logs, at distances of three, four and five blocks respectively. Before each arm, a setup client gave each character seven logs and an axe and reset its position and health. The staged bots chose their own actions for 35 seconds after both began logging. The server counted stock at the end. Direct ran first on 42401 and 42403, shared first on 42402.

Each bot began with a fresh directory and a distinct synthetic notebook label. The audit checked both arms' traces, consoles and saved notes for the other label. In shared mode it also checked requests and returned bodies at the IPC boundary and required each label to appear in its owner's planner requests. The loopback test separately checks exact provider contents and return routing. These checks cover accidental cross-delivery. The launcher and worker processes can read the payloads and must be trusted.

### Initial comparison

All twelve characters finished with at least eight logs, survived at full health and showed no foreign markers. Direct used 394 Jev and 31 planner attempts, about $0.04900 excluding three missing planner reports. Shared submitted 453 fast jobs and 27 planner jobs. Workers dispatched 451 fast jobs and all 27 planner jobs, about $0.04769 excluding two missing planner reports. Eighteen batches contained both bots.

**Failed verification on 42403.** Both shared bots hit Jev's 1,500 ms timeout. Their last fast requests reached the launcher together 77 ms after scoring ended. Both were granted and cancelled before dispatch. The harness used one launcher event loop for all worlds, including synchronous Docker and RCON operations. Those waits can stall the other worlds' IPC while the bots' own clocks keep running. The timestamps localize this delay to before dispatch. They cannot identify a particular blocking command.

The corrected harness runs one launcher process per world. It keeps the provider timeouts, 12 ms batch timer and trial duration unchanged. It checks server inventory, errors, safety, isolation and grant counts per bot and requires that all grants reach the worker with no active jobs left. The initial results remain in the [per-bot evidence](shared-inference.csv).

### Isolated comparison

**Task 24 passed for two live bots per world.** Type checking and all 4,835 checks reported by Vitest passed. The corrected runner exited successfully. No character died, lost health, logged a region error or showed the other character's label. The last recorded observations were within 466 ms of scoring. Every shared bot sent its own private label in a planner request. All 356 shared submissions matched grants and worker dispatches, with no denied, queued or active jobs left.

| Measure across three pairs | Direct | Shared |
|---|---:|---:|
| Held at least eight logs at deadline | 6/6 | 6/6 |
| Median first observation of eight logs or more from launch | 5.064 s | 5.058 s |
| Jev attempts | 313 | 325 |
| Jev input / output tokens | 399,345 / 65,999 | 401,965 / 58,523 |
| OpenAI attempts / missing usage | 23 / 1 | 31 / 2 |
| OpenAI input / cached subset / output tokens | 83,560 / 74,112 / 5,910 | 111,994 / 90,624 / 7,512 |
| Median of the six per-bot median fast decision times | 95.3 ms | 108.0 ms |
| Estimated cost for reported usage | $0.03742 | $0.04651 |

| Seed | Fast jobs / worker messages | Planner jobs / worker messages | Mixed batches, fast / planner | Jobs in mixed batches |
|---|---:|---:|---:|---:|
| 42401 | 45 / 40 | 11 / 10 | 5 / 1 | 12 |
| 42402 | 162 / 155 | 8 / 8 | 7 / 0 | 14 |
| 42403 | 118 / 112 | 12 / 12 | 6 / 0 | 12 |
| Total | 325 / 307 | 31 / 30 | 18 / 1 | 38 |

The two workers across each pair handled 356 jobs in 337 dispatches over the three shared runs. Batching covered 10.7% of jobs and saved 5.3% of launcher-to-worker messages. One shared bot held eleven logs on 42402. The rest held eight. The comparison tests reaching a minimum reserve, so excess harvesting remains a separate behaviour issue.

**Keep sharing opt-in.** Reported cost was 24.3% higher in the corrected comparison, with eight additional planner attempts. The difference between median fast times was about 13 ms. Independent decisions, incomplete usage and the small sample prevent attributing the bill difference to batching. The [Task 30 results](population.md) compare larger populations and a 2 ms wait. Sharing remains opt-in.

The [trial accounting](../apps/run-bot/scripts/staged-bot.mjs) uses the project's historical estimates per million tokens of $0.042 for Jev input alone and $0.40 / $0.10 / $1.60 for OpenAI uncached input, cached input and output. Both rounds together dispatched 1,483 Jev and 112 OpenAI requests and cost approximately $0.18063 on reported tokens. Eight planner attempts lacked usage. The two initial Jev cancellations never reached dispatch. The CSV counts submitted jobs for shared mode and HTTP attempts for direct mode. `own` counts planner submissions containing the owner's label in shared mode. Blank values in direct mode mean the harness did not inspect outgoing private bodies. No provider invoice was collected.
