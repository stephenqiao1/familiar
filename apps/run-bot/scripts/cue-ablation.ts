// pnpm lint, then node apps/run-bot/scripts/cue-ablation.ts for offline pair checks.
// Add --live and supply TYPESAFE_API_KEY to send the 100 synthetic decisions to Jev.
// Redirect stdout to a fresh CSV. No bot history, player logs, or planner calls.
import { prepareComparison } from "./model-shortlist.ts";
import assert from "node:assert/strict";
import { zstdDecompressSync } from "node:zlib";
import { JevEngine } from "@familiar/engine-jev";
import { minecraftSkills } from "@familiar/minecraft";
import { decisionView, PLAYER_CONTEXT, playerQuestions, thingsInView } from "@familiar/minecraft-brain";
import { buildActionQuestion, buildTargetQuestion } from "@familiar/region-instinct";
import { fakeState, inView } from "../../../packages/minecraft-brain/src/state.test-helper.ts";

const cues = ["air", "hunger", "joint", "attention", "help"] as const;
type Cue = typeof cues[number];
const live = process.argv.includes("--live");
const cap = 100;
const variants = 10;

// Hold the offered skills fixed to test model choices in isolation. A live readiness check
// can hide options, e.g. gather_at_hearth when a campmate is already within three blocks.
function scene(cue: Cue, i: number) {
  const wet = cue === "air", hungry = cue === "hunger", help = cue === "help";
  const social = help || cue === "joint" || cue === "attention";
  const dist = 4 + i % 5;
  const wood = i < 5 ? "oak_log" : "birch_log";
  const logs = [-1, 1].map(x => ({ id: `pos:${x},63,${-dist}`, type: wood, dist, ...inView() }));
  const peers = ["Ada", "Bo"].map((name, j) => ({
    id: `entity:${2 + j}`, name, type: "campmate", dist: 3 + j, ...inView(),
  }));
  const state = fakeState({
    self: { inWater: wet, air: wet ? 1 + i % 5 : 20, food: hungry ? 3 + i : 20,
      foodItems: 4, inventory: { bread: 4 }, biome: wet ? "river" : i < 5 ? "plains" : "forest",
      distanceToBase: 22 + i },
    nearby: { blocks: logs, players: social ? peers : [] },
  }, 1000);
  const log = logs[i % 2]!, peer = peers[i % 2]!;
  // Other evidence survives omission. In half the air cases breath is also described in words.
  if (wet && i >= 5) Object.assign(state.data.self as object, { feels: "short of breath" });
  if (hungry) Object.assign(state.data.self as object, { feels: "hungry" });
  if (cue === "joint") state.data.social = { jointGoal: { partner: peer.name, topic: "gather", target: log.id } };
  if (cue === "attention") state.data.social = { sharedTarget: log.id };
  if (help) state.data.language = { heard: [peer.name + ": help food"] };

  const actions = ["look_for", "idle", "return_to_base", "harvest"];
  if (hungry) actions.push("eat");
  if (social) actions.push("share_food", "gather_at_hearth");
  const menu = minecraftSkills.filter(s => actions.includes(s.name) && !s.reflexOnly);
  assert.equal(menu.length, actions.length);
  const questions = playerQuestions({
    nextAction: buildActionQuestion(menu.map(({ name, description }) => ({
      name, description, canRun: () => true, run: async () => { throw new Error("Synthetic menu"); },
    })), null, PLAYER_CONTEXT),
    target: buildTargetQuestion(thingsInView(state).map(t => t.id)),
  });

  const full = decisionView(state);
  const omitted = structuredClone(full);
  const body = omitted.data.self as Record<string, unknown>;
  if (social) {
    assert.equal((full.data.social as string[]).length, 1);
    delete omitted.data.social;
  } else {
    const key = wet ? "air" : "feels";
    assert.ok(body[key] !== undefined);
    delete body[key];
  }
  assert.notDeepEqual(full, omitted);
  assert.ok(!JSON.stringify(full).includes('"velocity"'));
  const expected = wet ? "danger" : hungry ? "eat" : help ? peer.id : log.id;
  return { cue, i, full, omitted, questions, expected };
}

const pairs = Array.from({ length: variants }, (_, i) => cues.map(cue => scene(cue, i))).flat();
assert.equal(pairs.length * 2, cap);
if (!live) {
  console.log(`Verified ${pairs.length} synthetic pairs, one field omitted each. No requests sent.`);
  process.exit(0);
}
assert.ok(process.env.TYPESAFE_API_KEY, "TYPESAFE_API_KEY is required for --live");
console.error(JSON.stringify(await prepareComparison(["jev"])));
let calls = 0, bytes = 0, wire = 0;
let usage: { input_tokens?: number; output_tokens?: number } = {};
const engine = new JevEngine({
  fetch: async (url, init) => {
    assert.ok(++calls <= cap);
    const raw = Buffer.from(init!.body as Uint8Array);
    wire = raw.length;
    bytes = new Headers(init?.headers).get("content-encoding") === "zstd" ? zstdDecompressSync(raw).length : wire;
    const response = await fetch(url, init);
    if (response.ok) usage = (await response.clone().json() as { usage?: typeof usage }).usage ?? {};
    return response;
  },
});
console.log("cue,variant,arm,expected,action,target,danger,match,jsonBytes,wireBytes,inputTokens,outputTokens,ms");
for (const [index, pair] of pairs.entries()) {
  // Counterbalance order within each cue. The odd number of cues makes each successive round flip.
  const order = index % 2 ? ["omitted", "full"] as const : ["full", "omitted"] as const;
  for (const arm of order) {
    const answers = await engine.decide(pair[arm], pair.questions);
    const [action, target, danger] = answers;
    assert.ok(action?.kind === "choice" && target?.kind === "choice" && danger?.kind === "noul");
    assert.ok(Number.isFinite(danger.value));
    // Score an explicit action and target before arbitration or automatic target resolution.
    const match = pair.cue === "air" ? danger.value >= 0.5 :
      pair.cue === "hunger" ? action.choice === "eat" :
      target.choice === pair.expected && action.choice === (pair.cue === "help" ? "share_food" : "harvest");
    console.log([pair.cue, pair.i, arm, pair.expected, action.choice, target.choice, danger.value, Number(match),
      bytes, wire, usage.input_tokens, usage.output_tokens, Math.round(engine.lastTiming()!.totalMs)]
      .map(x => JSON.stringify(x ?? null)).join(","));
  }
}
assert.equal(calls, cap);
