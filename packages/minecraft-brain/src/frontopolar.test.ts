import type { Skill } from "@familiar/contracts";
import { createWorkspace } from "@familiar/core";
import { createScorebook } from "@familiar/neuromodulators";
import { createFrontopolarRegion, DEFAULT_FRONTOPOLAR, EXPLORE_AFTER_MS } from "@familiar/region-frontopolar";
import { describe, expect, it } from "vitest";
import { playerFrontopolar } from "./frontopolar.js";
import { situationOf } from "./situation-labels.js";
import { fakeState } from "./state.test-helper.js";

const signal = new AbortController().signal;
const skill = (name: string, runnable = true): Skill<null> => ({
  name,
  description: name,
  canRun: () => runnable,
  run: async () => ({ status: "done" }),
});

describe("playerFrontopolar translator", () => {
  it("spots proven scorebook alternatives and updates reliability from striatum events and step progress", async () => {
    const scorebook = createScorebook();
    const s0 = fakeState({}, 1_000);
    const sit = situationOf(s0);
    for (let i = 0; i < 5; i++) {
      scorebook.record(sit, "eat", true);
      scorebook.learn(sit, "eat", 0.8, 0.25);
    }

    let wrong = 0;
    const store = createWorkspace();
    store.update(s0, null);
    const pre = store.viewFor("prefrontal");
    pre.setGoal({ text: "wander slowly", steps: [{ text: "walk", skill: "go_to" }, "look"], priority: 0.25, reason: "" });

    const region = createFrontopolarRegion({
      ...playerFrontopolar({
        skills: [skill("go_to"), skill("eat")],
        ctx: null,
        scorebook,
        habitWrongCount: () => wrong,
      }),
      settings: DEFAULT_FRONTOPOLAR,
    });

    await region.run(store.viewFor("frontopolar"), signal);

    // Advance past EXPLORE_AFTER_MS so high-payoff "eat" pulls counterfactual explore upward, while striatum disagrees and goal advances a step
    wrong = 1;
    pre.finishStep();
    store.addEvent({ skill: "go_to", type: "failed", by: "striatum", timestamp: 25_000 });
    for (let t = 1_000 + EXPLORE_AFTER_MS; t <= 35_000; t += 4_000) {
      store.update(fakeState({}, t), null);
      await region.run(store.viewFor("frontopolar"), signal);
    }

    const fp = store.frontopolar()!;
    expect(fp.explore).toBeGreaterThan(0.5);
    expect(fp.deliberate).toBeGreaterThan(0.3);
    expect(fp.reliability.plan).toBeGreaterThan(fp.reliability.habit);
  });
});
