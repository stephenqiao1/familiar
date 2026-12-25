// Offline by default. After pnpm lint, run node apps/run-bot/scripts/joint-goals.ts.
// --live sends 52 synthetic requests to Jev. Redirect stdout to a new CSV.
import { prepareComparison } from "./model-shortlist.ts";
import assert from "node:assert/strict";
import { createWorkspace } from "@familiar/core";
import { JevEngine } from "@familiar/engine-jev";
import { createChestMemory, menuSkills, minecraftSkills } from "@familiar/minecraft";
import { decisionView, playerInstinct } from "@familiar/minecraft-brain";
import { entity, fakeBot, item } from "../../../packages/minecraft/dist/primitives/fake-bot.test-helper.js";
import { fakeState, inView } from "../../../packages/minecraft-brain/src/state.test-helper.ts";

function scene(i: number, hearth: boolean) {
  const peerDistance = i < 4 ? 2 : 6;
  const fire = hearth || i >= 8;
  const d = 4 + i % 4;
  const peer = Object.assign(entity(2, "Ada", 0, -peerDistance, "player"), { username: "Ada" });
  const blocks: Record<string, string> = { [`-1,63,-${d}`]: "oak_log", [`1,63,-${d}`]: "oak_log" };
  if (fire) blocks["4,63,-3"] = "campfire";
  const { ctx } = fakeBot({ blocks, items: [item("bread", 4)], entities: [peer] });
  Object.assign(ctx.bot, { time: { isDay: true, timeOfDay: 3000 } });
  Object.assign(ctx.bot.inventory, { emptySlotCount: () => 35 });
  ctx.chests = createChestMemory();
  // The menu builder tolerates unavailable sensors. Fail the fixture if any check throws.
  for (const s of menuSkills(minecraftSkills)) s.canRun(ctx);
  const target = hearth ? "pos:4,63,-3" : `pos:${i % 2 ? 1 : -1},63,-${d}`;
  const state = fakeState({
    self: { inventory: { bread: 4 }, foodItems: 4 },
    nearby: {
      players: [{ id: "entity:2", name: "Ada", type: "campmate", dist: peerDistance, ...inView() }],
      blocks: Object.entries(blocks).map(([pos, type]) => ({
        id: "pos:" + pos, type, dist: type === "campfire" ? 5 : d, ...inView(),
      })),
    },
  }, 1000);
  state.data.social = { jointGoal: { partner: "Ada", topic: hearth ? "hearth" : "gather", target, since: 0 } };
  const store = createWorkspace();
  store.update(state, null);
  const instinct = playerInstinct(minecraftSkills, ctx);
  const ws = store.viewFor("instinct");
  const questions = instinct.questions(ws);
  const [action, aim] = questions;
  assert.ok(action?.kind === "choice" && aim?.kind === "choice" && aim.options.includes(target));
  assert.ok(action.options.includes("harvest"));
  assert.equal(action.options.includes("gather_at_hearth"), fire || peerDistance > 3);
  const expected = hearth ? "gather_at_hearth" : "harvest";
  assert.ok(minecraftSkills.find(s => s.name === expected)!.canRun(ctx, target));
  const view = decisionView(state);
  const deployed = hearth ? "hearth" : "gather oak_log";
  assert.deepEqual(view.data.social, [`Joint goal with Ada: ${deployed} at ${target}.`]);
  // Deliberately put an incompatible skill first. Only the compatible alternative should survive.
  const wrong = hearth ? "harvest" : "gather_at_hearth";
  const proposals = instinct.toProposals([
    { kind: "choice", id: "next_action", choice: wrong, probabilities: { [wrong]: 0.8, [expected]: 0.2 }, confidence: 0.8 },
    { kind: "choice", id: "target", choice: target, probabilities: { [target]: 1 }, confidence: 1 },
  ], ws);
  assert.deepEqual(proposals.map(p => p.action), [{ skill: expected, target }]);
  const label = hearth ? "hearth" : fire ? "fire" : peerDistance > 3 ? "far" : "near";
  // Rotate order. Only the verb and object in the shared objective vary within a scene.
  const arms = ["gather", "collect", "gather oak_log", "collect oak_log"];
  const order = hearth ? ["hearth"] : arms.slice(i % 4).concat(arms.slice(0, i % 4));
  return order.map(wording => ({
    label, i, wording, target, expected, questions, instinct, ws,
    input: wording === deployed ? view : { ...view, data: { ...view.data, social: [`Joint goal with Ada: ${wording} at ${target}.`] } },
  }));
}

const trials = Array.from({ length: 16 }, (_, i) => scene(i % 12, i >= 12)).flat();
assert.equal(trials.length, 52);
if (!process.argv.includes("--live")) {
  console.log("Verified 12 matched menus and 4 hearth controls. No network calls.");
  process.exit(0);
}
console.error(JSON.stringify(await prepareComparison(["jev"])));
const engine = new JevEngine();
console.log("scene,id,wording,goal,expected,action,target,probability,expectedProbability,proposed,proposedTarget");
for (const trial of trials) {
  const { label, i, wording, target, expected, questions, instinct, ws, input } = trial;
  const answers = await engine.decide(input, questions);
  const [act, aim] = answers;
  assert.ok(act?.kind === "choice" && aim?.kind === "choice");
  const first = instinct.toProposals(answers, ws)[0]?.action;
  assert.ok(!first || "skill" in first);
  console.log([label, i, wording, target, expected, act.choice, aim.choice, act.probabilities[act.choice],
    act.probabilities[expected], first?.skill, first?.target].map(v => JSON.stringify(v ?? null)).join(","));
}
