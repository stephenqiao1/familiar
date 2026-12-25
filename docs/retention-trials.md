# Does a technique survive its inventor leaving?

**Task 26 · 2026-12-24** · [Roadmap](roadmap.md) · [Previous imitation comparison](behaviour-trials.md#corrected-paid-comparison) · [Results by seed](retention-trials.csv)

**Verified for an observed spruce-plank recipe.** After the inventor left and the learner restarted, all six final learners used the saved technique to supply a new customer. No control copied it. Two paid controls discovered the recipe on their own, and one of them filled the order.

## Final comparison

Each row covers three study sessions and three restarts. Delivery requires the customer to receive a plank and the learner to record the promise as kept.

| Stage and display | Retained from lesson | Independent discoveries | Delivered | Decisions | Jev / OpenAI attempts | Estimated USD |
|---|---:|---:|---:|---:|---:|---:|
| Scripted Echo, planks | 3/3 | 0 | 3/3 | 168 | 0 / 0 | $0 |
| Scripted Echo, flint | 0/3 | 0 | 0/3 | 164 | 0 / 0 | $0 |
| Paid autonomous, planks | 3/3 | 0 | 3/3 | 184 | 127 / 15 | $0.01891 |
| Paid autonomous, flint | 0/3 | 2 | 1/3 | 181 | 140 / 16 | $0.02009 |

The median time from departure to a completed craft was **9.39 s** for scripted learners and **9.32 s** for paid learners. From the later order to receipt, the medians were **7.83 s** and **7.76 s**. All six lessons took one offer each, with no active pickup needed. On 42602 a subsequent exchange gave the customer an extra plank. It counts as one fulfilled promise.

All final cases kept at least eight spruce logs, stayed at full observed health and recorded no deaths or region errors. Every study process exited normally. The final paid 42601 learner and 42603 control needed forced cleanup after scoring. Both wrote their notebooks and commitments before termination. The launcher's grace period does not extend the scoring window.

**Usage.** The final paid round used 267 Jev and 31 OpenAI attempts. Jev reported 304,994 input and 41,917 output tokens. OpenAI reported 109,119 input tokens, 95,360 cached, and 6,968 output. The estimated **$0.03900** excludes two planner attempts without usage. Including the earlier paid comparison, 24 sessions used 499 Jev and 63 OpenAI attempts, about **$0.07576** excluding six missing planner reports. The highest session counts were 47 Jev and four OpenAI requests. No request hit a cap.

Models were `jev-1.14.0` and `gpt-4.1-mini-2025-04-14`. [Comparison rates](../apps/run-bot/scripts/staged-bot.mjs) per million tokens are $0.042 for Jev input and $0.40 / $0.10 / $1.60 for OpenAI uncached input, cached input and output. A rest-only menu can use zero Jev calls. Decisions count scored ticks, while usage covers the whole process. These are estimates from reported tokens, with no claim of a cost advantage.

## What counts as retention

The previous demonstrator also received the learner's planks. Here, the inventor leaves before the order exists. A new process must use the learner's own notebook to supply a different customer.

1. Start each arm with a blank learner history. A scripted inventor starts with an empty book, [experiments](../packages/minecraft/src/skills/tinker.ts) on the Minecraft crafting grid, discovers spruce planks and makes a fresh batch of four. The inventor holds the planks in the lesson or flint in the control. Both have the same discovery available on disk.
2. Verify that the learner saw the held item within eight blocks. Before the inventor disconnects, capture the learner's saved recipe, including the grid, ingredients, yield, time and source. Check the server roster and observe the learner alone for three seconds.
3. Stop the learner. Move only its own saved state into a fresh working directory. Clear drops, restore eight spruce logs, add an axe, advance the day counter by 24,000 ticks and record a new promise to supply spruce planks. Restart the learner with no access through its normal data directory to either peer's notebook. The customer starts with no planks.
4. Check for the unchanged observed recipe on restart. Require demand for a ninth log, a completed harvest, extra stock, a completed craft yielding four planks and a toss to the correct customer. Verify the batch in the learner's inventory before the toss. Check both the customer's actual gain and the learner's kept promise during the 20-second scoring window. The customer can walk to collect the drop.
5. Reject copying in controls. A paid control can discover the recipe independently if its own experimentation and notebook establish the source. Track that separately. Require the eight-log floor, full observed health, no deaths and no region errors in both arms.

Each stage uses three independent Minecraft 1.21.11 worlds on seeds 42601–42603. Each pair shares a daylight platform with fresh bot directories, reset inventories and a restored log row. The middle seed runs the control first. Scripted Echo requests idle. The paid learner uses Jev and OpenAI. Both use the same local perception, demand and commitment code. Peers make no model calls.

## Earlier rounds

All three scripted learners retained and crafted the recipe. Only two deliveries were confirmed. On 42603 the server showed a plank in the customer's inventory after two offers, but the promise was still pending. One process on 42601 required forced shutdown after scoring. The corrected fixture moves logs away from the customer and waits for the 40-tick pickup delay before actively pursuing a toss. The confirmation requirement stays in place.

The corrected scripted comparison passed all six cases. In the first paid comparison all three learners delivered. All three controls discovered planks through experimentation and two delivered. The original audit failed both 42602 cases. The six paid study processes exited normally. All six restarted processes required forced cleanup after scoring and saving. The launcher now allows 15 seconds for shutdown within the same 90-second cap.

- The learner used an untargeted `craft_item`. The craft event reported four spruce planks and the next inventory observation showed four. The audit now checks both pieces of evidence for every learner, including actions with an explicit target.
- The control's inventory showed 10, then zero, then nine logs during experimentation. [Grid operations](../packages/minecraft/src/primitives/tinker-grid.ts) temporarily lift a whole stack. The original trace cannot establish what the cursor held. This case remains failed. [Full traces](../apps/run-bot/src/tick-log.ts) now record a lifted stack separately from the bot's decision inputs. In the paid repeat on the same seed, the inventory again showed zero logs on one tick. This time the cursor record showed nine spruce logs. Only a matching stack counts toward the reserve. The server also checks the final stock.

### Why a delivery could arrive late

During the next scripted comparison on 42601, collection started more than eight seconds after the first offer. A second toss left a plank in the customer's inventory but the promise stayed pending. The original recordings did not capture the flight direction.

I isolated the turn before a throw in a [separate Minecraft check](retention-throws.csv) on seed 42604. The donor at (0.5, 206, 5.5) faced positive Z, turned toward a stationary customer at (1.5, 206, 3.5) and threw one plank. The customer measured the drop's position after 900 ms, before pickup. A positive projection toward the customer counted as forward. The first two methods alternated within six pairs. The last ten throws varied the start time within the physics tick.

| Turn method | Toward customer | Median distance from customer | Median aim time |
|---|---:|---:|---:|
| Snap and toss immediately | 0/6 | 4.75 blocks | 0 ms |
| Wait for a smooth turn | 6/6 | 0.11 blocks | 902 ms |
| Snap and wait one physics tick | 10/10 | 0.24 blocks | 29 ms |

Mineflayer publishes the snapped turn on the next physics update. [Sharing](../packages/minecraft/src/skills/social.ts) now waits one tick and rechecks the recipient, promise, distance and stock before the toss. The eight-second receipt window is unchanged. This experiment establishes a failure mode. It cannot identify the direction of either earlier missed throw.

## Checks on saved evidence

The [file-based regression test](../apps/run-bot/src/imitation.test.ts) gives the inventor two recipes and shows only one. It deletes each teacher's notebook after the next character has saved the lesson. A third character can learn the displayed grid from the first student. This checks the storage and observation path in isolation.

During the final paid comparison on 42601, four planks appeared in inventory 353 ms after crafting began, 46 ms before the skill reported completion. The earlier audit looked only after completion. The revised audit pairs start and completion events, checks for stock before crafting starts, then requires both a completed craft and a visible batch before the offer starts. It applies the same timing checks to all rounds.

The final 42603 paid control began with no recipes. It produced four planks, recorded the discovery 338 ms into an experiment and switched to delivery at 741 ms. The original audit ignored discoveries from interrupted experiments. The corrected audit requires the discovery in the action record, a matching grid in the notebook with a timestamp inside the experiment, and a first inventory gain during that same experiment. A later craft happened after the delivery. Only the experiment explains the first planks.

The audit accepted the final Echo and paid recordings and rejected 24 individually altered copies per stage. These included learning too late, losing or replacing the notebook, reusing the same process, keeping the inventor available, claiming an early or missing receipt, changing the promise or recipient, copying in the control, crafting before the order, missing stock and incorrect output. Three valid variants passed with an implicit target, a matching stack on the cursor or inventory updating during the craft. Six more checks rejected false discovery evidence in the paid control, including an observed recipe and a missing experiment start.

In the CSV, `originalPass` uses the audit at launch and `pass` uses the final audit. `retainedUse` requires the full sequence through delivery. A negative `batchVsCraftEndMs` means the batch appeared while the action was still running. Blank cursor or pickup counts indicate unavailable instrumentation.

## Scope

[Imitation](../apps/run-bot/src/imitation.ts) uses a visible held item to look up that particular recipe in the demonstrator's notebook. [Startup](../apps/run-bot/src/loop-mode.ts) reloads personal knowledge and [crafting](../packages/minecraft/src/skills/craft-item.ts) uses the learned grid. The trial tests that mechanism with one recipe and a staged order. It does not test inference of recipes from pixels, spontaneous teaching, or settlement traditions. The day change is a clock adjustment. Only seconds of actual play elapse between observation and reuse.

## Reproduction

From the repository root, build with `pnpm build`. Use the local staged server image and read-only `familiar-world` snapshot described by the [world launcher](../apps/run-bot/scripts/staged-world.mjs). Run the [trial](../apps/run-bot/scripts/retention-trials.mjs), then pass the printed temporary directory to the [offline audit](../apps/run-bot/scripts/retention-audit.mjs).

```sh
node --experimental-strip-types apps/run-bot/scripts/retention-trials.mjs
node --experimental-strip-types apps/run-bot/scripts/retention-audit.mjs "$trial_directory"
```

Adding `--paid` to the trial uses configured providers for 12 learner sessions. The [meter](../apps/run-bot/scripts/experience-meter.mjs) limits each to 90 seconds, 240 Jev attempts and 8 OpenAI attempts, including retries. The audit checks each session separately. Inspect the exit status as well as the rows. A failed behavioural check can still produce a CSV.
