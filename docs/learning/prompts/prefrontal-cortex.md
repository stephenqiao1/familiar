# Prompt: extend the prefrontal cortex

Written 2026-11-28 against commit c7c88d5. A prompt for a coding agent, with the reasoning behind it.

## What's there now

The planner is well connected, but it plans from the model's general knowledge. It isn't shown what the bot has learned, it holds one goal at a time, and nothing checks a plan before it runs.

```
NOW                                      AFTER

 view + notes + memories                  view + notes + memories
          |                                + what the bot has learned
          v                                         |
      [ planner ]                                   v
          |                                    [ planner ] <--- "step 2 looks bad:
          v                                         |            usually fails here"
     one goal  (new replaces old)                   v                 ^
          |                                   [ plan check ] ---------+
          v                                         |
   motor area, reflexes                             v
                                             goal stack:  main goal
                                                           └─ side goal (then back)
                                                    |
                                                    v
                                   motor area, reflexes, + veto on one named choice
```

## The prompt

```
Extend the prefrontal cortex in Familiar with the four things it is still missing: knowing what
things are worth (from what the bot itself has learned), checking a plan before it runs, a small
stack of goals so a main goal can be paused and resumed, and a veto on one named choice. Do it
in stages. Every new part has a strength from 0 to 1 in bots.json, and 0 must behave exactly as
the brain does today.

BACKGROUND (so the design makes sense)

In the brain, the prefrontal cortex holds the goal and tips the lower parts toward it. Four of
its jobs are not in our planner yet:
- The underside (orbitofrontal) tracks what each outcome is worth right now, from experience.
  Our planner is only shown the world, its notes and some memories. The scorebook, the amygdala
  and the cerebellum have learned a lot, and none of it reaches the planner.
- It tries a plan out before acting. Ours sends a plan straight to the workspace.
- The very front (frontal pole) keeps a main goal alive while a side task is dealt with. Ours
  holds one goal, and a new one replaces the old.
- It can hold back one specific response. Ours can damp reflexes by name, but cannot hold back
  one of Jev's choices or one habit.

The planner stays one model call. Do not split it into several models. The new parts are code
around it, in the same style as the notes and the goal channel.

WHAT I FOUND IN THE REPO (check these and tell me if any is wrong before you start)

- packages/region-prefrontal/src/prefrontal-region.ts: createPrefrontalRegion and
  createPrefrontalArea. One planner.plan call, then ws.setGoal. Options include describe,
  guidance, paused, wake, urgent, checkable, notes, naming, review.
- packages/contracts/src/planner.ts: Plan and PlanRequest. packages/contracts/src/brain.ts:
  Goal (text, steps, specs, priority, protected, doneWhen, wants, watchFor, ifThen, holdBack,
  detail, expect, stepsDone, stepDoneAt, setBy, setAt), HoldBack, GoalOffer.
- packages/core/src/workspace.ts: one `goal`; setGoal asks options.goalGate; finishStep;
  clearGoal.
- packages/basal-ganglia/src/goal-channel.ts: four rules (protected stands, finished gives way,
  a region may revise its own goal, otherwise match priority). The forced retreat is a
  protected goal set by noradrenaline (apps/run-bot/src/brain.ts).
- packages/minecraft/src/brain/situation.ts: describeSituation builds the planner's text from
  ws.view("prefrontal"), storage, extra note lines, recent events and abilities. Nothing from
  the scorebook, the amygdala's associations or the cerebellum's models is in it.
- apps/run-bot/src/brain.ts: where the prefrontal area is built and given its options, and
  where the scorebook, amygdala and cerebellum stores are in reach.
- packages/neuromodulators/src/dopamine/scorebook.ts: get(situation, skill, aim) gives
  expected, benefit, cost, runs, successes. packages/region-amygdala: associations with
  harmOf, goodOf, sureness. packages/region-cerebellum: predict and trustedModel give a
  skill's usual time and expected changes, with a sureness.
- packages/basal-ganglia/src/term.ts and terms/: every rule about who wins is a named term
  (go, no-go or gate), with layers.
- packages/neocortex/src/settings.ts: CortexSettings (motor, conditions, holdBack, goalGate,
  sensory, notes, chunks), all 0 to 1.

STAGE ONE: WORK IT OUT AND LOG IT, CHANGE NOTHING

Part 1. What the bot has learned, in a few lines.
Add a game-free module in region-prefrontal (worth.ts) that turns three kinds of learned thing
into short lines for the planner:
- for each ability on the menu: what it has come to here, how often it worked, and how long it
  usually takes ("eat: worked 9 of 10 times here, about 3s, usually leaves you better off");
- what the bot has learned to fear or like among what is in view or named in the goal;
- for the current goal's steps: which have gone badly before.
The module takes plain sources as options (value(skill, target), feared(), time(skill)) so it
knows nothing of Minecraft or of the other packages. brain.ts wires the real stores to it.
Only say what is trusted: use each store's own sureness and leave out anything below it. Cap
the whole block (start with 8 lines and 600 characters; these are guesses). Nothing learned
means no block at all, not a block of "unknown".
In this stage the block goes to the trace only, not to the planner.

Part 2. A check of the plan.
Add check.ts in region-prefrontal: given a plan's steps and the same sources, it returns a
verdict for each step that comes in full (a skill and a target): the expected time, the chance
it works, and any learned harm on the way, plus one overall line. A step that is only words
gets no verdict. It never calls the model. In this stage the verdict goes to the trace only.

Part 3. Logging.
The prefrontal trace gains `worth` (the lines) and `check` (per step, and overall).
brain-report gains a short section: how many plans had a step the check thought poor, and
whether that step then failed or got stuck. That table is how we find out whether the check
is worth switching on.

Stop and show me: the worth block from three different situations, and the check table from
at least 20 plans of live play. Do not go on until I say so.

STAGE TWO: THE PLANNER IS SHOWN WHAT THE BOT HAS LEARNED

Setting cortex.worth (0 to 1). Above 0 the block is added to the situation under one heading
("What you have learned:"). The strength scales how many lines are shown.
Check the size: the planner's text has a limit set through the thalamus settings (I saw
"prefrontal": 4000 in bots.json). Tell me whether the extra note lines count against it, and
make sure the block cannot push the text over.
Add one line to the planner's instructions: its own experience outranks general knowledge
about the game when the two disagree.

STAGE THREE: A PLAN IS CHECKED BEFORE IT RUNS

Setting cortex.check (0 to 1). Above 0:
- A plan whose check is poor is not set. The planner is asked once more, told in one line
  which step looks bad and why ("step 2, loot_chest at chest_3: failed the last 4 times").
- At most one second try for each plan. The second answer is set whatever its check says, and
  the trace says so. No loops.
- The strength sets how poor is too poor (at 1, start with: a step expected to work less than
  one time in three, or a learned harm above the amygdala's own "feared" level; guesses).
- Never check or delay a protected goal, a plan made while the cingulate woke the planner for
  danger, or a plan with no full steps.
- The second call counts against the cingulate's cost of thinking, like any other call.
Mark the hippocampus route preview (previewRoute in packages/memory) as one more source the
check may use for a travel step, if it fits without touching the memory package.

STAGE FOUR: A STACK OF GOALS

Setting cortex.stack (0 to 1; 0: one goal, as today).
- The workspace keeps the standing goal and, under it, goals that were set aside. ws.goal
  stays the top one, so nothing that reads the goal has to change. Add ws.goals for the few
  readers that want the whole stack (the planner's text, the trace).
- A plan may say `under: true`: this goal serves the standing one, or stands in for it for a
  while. The standing goal is then set aside with its steps, its count of steps done and its
  hold-backs as they are, and comes back unchanged when the goal above it is finished (its
  "done when" is true, or its steps are done) or given up.
- The forced retreat does the same: it sets the standing goal aside instead of wiping it, so
  the bot goes back to what it was doing once safe. This is the main reason for the stack.
- Depth at most 3 (a guess). A goal set aside longer than a limit (start with ten minutes of
  game time) is dropped, and the trace says so.
- The goal channel gets the new rule as one more named rule in its list, with its own tests.
  A plan without `under` still replaces the top goal by the rules that are there now, and
  replacing the top goal with a different main goal drops what was set aside under it.
- The planner is shown the stack in one line each ("Set aside: store the iron (step 2 of 4)").
- While a goal is set aside, its hold-backs, ifThen, watchFor and expect do not apply.

STAGE FIVE: A VETO ON ONE NAMED CHOICE

Setting cortex.veto (0 to 1).
- A hold-back may name a skill, with an optional kind of target, as well as a reflex. It keeps
  the strength and the end that hold-backs already have.
- One new no-go term in the basal ganglia ("held-back"): a candidate for that skill (and
  target kind, if given) from the instinct layer, a habit or the motor area has its score
  scaled down by the hold-back's strength times the setting.
- It never applies to hard reflexes, to body upkeep, or while a vital need is pressing. Use
  whatever the "desperate-eases-restraint" term already goes by, so there is one opinion of
  desperate.
- At most 2 such hold-backs for each goal. They end with the goal like the others.
- The log line for a choice says when the term changed who won.

SETTINGS AND LOGGING

- Four new fields in CortexSettings: worth, check, stack, veto. Add them to DEFAULT_CORTEX and
  NO_CORTEX, to cortexProblem, and to both bots in bots.json. Ship them at 0 until each
  stage's live checks pass, then tell me the value you suggest.
- pnpm neuro-check covers the new settings. brain-report gains: plans sent back by the check
  and how the second try did; goals set aside, resumed and dropped; choices the veto changed.

GUARDRAILS

- region-prefrontal stays game-free. Anything about Minecraft stays in packages/minecraft.
- No new lists of mobs, items or skills anywhere. Everything shown or checked comes from what
  the bot has learned.
- The check and the worth block never call a model.
- Nothing in these stages may lock the planner out or leave the bot with no goal it can
  finish: every wait, depth and count has a limit.
- Keep changes to brain.ts small. If the planner's wiring there grows past about 60 more
  lines, move it to its own file in apps/run-bot/src (prefrontal.ts) in a separate commit
  with no behaviour change.
- Each stage is its own commit, and each leaves every test passing.

TESTS (vitest)

- worth: nothing learned gives no block; untrusted entries are left out; the caps hold.
- check: a full step with a poor record is flagged; a words-only step is not judged; a
  protected goal is never checked.
- second try: asked at most once; the second answer is set; the trace says which.
- stack: a goal set aside comes back with its step count; the retreat sets aside and restores;
  depth and age limits drop the oldest; with the setting at 0 the workspace behaves as today.
- goal channel: the new rule, and that the four old rules give the same answers as before.
- veto: scales the named skill only; never a hard reflex; eases when desperate; ends on time.
- every setting at 0: traces match the commit before, for the same recorded inputs.

LIVE CHECKS

1. A chest that has been empty four times: with worth on, does the plan stop sending the bot
   there? Compare 5 runs on and 5 off.
2. A step the bot has failed repeatedly: with check on, is the plan sent back, and is the
   second plan different?
3. Mid-task, a hostile mob forces a retreat: once safe, does the bot pick the task up at the
   step it left? Compare stack on and off.
4. The planner holds back one named skill while a goal stands: does Jev's choice of it lose,
   and does it win again when the bot is starving?
Print a table for each: runs, how many passed, and what the trace showed. Run each scene at
least 5 times, since scenes with Jev in are not steady.

DOCS

- docs/brain.md: the prefrontal section, with the four new parts and a small diagram.
- docs/findings.md: one entry for each stage (what was seen, limits, what would fix them), and
  bring problem 2 up to date ("leave far threats alone is still persuasion" may now be closed
  by the veto; say whether it is).

Finish by telling me which files you changed in each stage, and which numbers are guesses.
```

## Why this design

- **Learned, not listed.** The planner gets the bot's own experience, so it plans like this bot and not like a generic Minecraft player. That fits your "learns like a baby" aim.
- **Shadow first.** Stage one only logs. The check table tells you whether the plan check predicts failures before you let it send plans back.
- **`ws.goal` stays the top of the stack.** Nothing that reads the goal today has to change, which keeps the diff small.
- **The retreat is the real reason for the stack.** Today a forced retreat wipes what the bot was doing. With the stack it goes back to it.
- **The veto is one more named term.** It uses the basal ganglia's existing rule list, so no new place decides who wins.

## Things to know before you run it

1. **The worth block may have little to say.** With few skills (design problem 11), the scorebook has learned about only a handful of things. Stage two may change little until there is more to do.
2. **The plan check costs a second Claude call** when it sends a plan back. I capped it at one retry, but watch the count in the report.
3. **The stack touches the workspace and the goal channel**, the two most shared pieces. That stage carries the most risk; consider running it alone.
4. **All the numbers are guesses**: 8 lines, 600 characters, one-in-three, depth 3, ten minutes, 2 vetoes.

One thing I did not verify: whether the extra note lines count against the planner's 4,000-character limit. The prompt asks the agent to check.
