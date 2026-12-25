// Offline M5 regressions use only the development partition and a failing transport.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { arms, recovery } from "./gameplay-audit.mjs";
import { evaluate, grade, select } from "./gameplay-final.mjs";
import { inputOf, verify } from "./decision-set.ts";
import { reflex } from "./comparison.ts";

test("only complete and accounted matched worlds can authorize a selection", () => {
  const rows = (arm) =>
    [43601, 43602, 43603].map((seed) => ({
      arm,
      seed,
      accounted: 1,
      unarmed: 1,
      otherChoices: 0,
      duration: 120000,
      passes: 1,
      usd: arm === "hybrid" ? 0.002 : 0.003,
    }));
  const local = rows("scripted"),
    paid = arms.flatMap(rows);
  assert.equal(select(local, paid)[0].arm, "hybrid");
  assert.throws(() => select(local.slice(1), paid));
  for (const change of [{ seed: 43602 }, { passes: 0 }, { accounted: 0 }, { unarmed: 0 }, { otherChoices: 1 }, { usd: 0.09 }]) {
    const edited = structuredClone(paid);
    Object.assign(edited[0], change);
    assert.throws(() => select(local, edited));
  }
  const cheaper = paid.map((r) => (r.arm === "luna" ? { ...r, usd: 0.001 } : r));
  assert.throws(() => select(local, cheaper));
});

test("the recovery gate rejects unmatched stock changes, a second shortfall and late pickups", () => {
  const m = { loss0: 100, loss1: 35000, take0: 2, low0: 6, restored0: 8 };
  const tick = (timestamp, spruce_log) => ({ state: { timestamp, data: { self: { inventory: { spruce_log } } } } });
  const ticks = [tick(500, 6), tick(1500, 7), tick(2500, 8)];
  const events = [{ type: "done", skill: "harvest", timestamp: 2510 }];
  assert.equal(recovery(ticks, events, m, 0), 2400);
  assert.equal(recovery(ticks, [], m, 0), null);
  assert.equal(recovery([...ticks, tick(9000, 7)], events, m, 0), null);
  assert.equal(recovery([ticks[0], tick(32500, 8)], events, m, 0), null);
  assert.equal(recovery(ticks, events, { ...m, restored0: 7 }, 0), null);
});

test("one attempt per routed development case, no keys or retries, no second run", async (t) => {
  process.env.OPENAI_API_KEY = "mock";
  const dir = mkdtempSync(join(tmpdir(), "m5-offline-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "outputs");
  const cases = verify().panels.get("dev");
  const remote = cases.filter((c) => !reflex(inputOf(c)));
  let calls = 0;
  const requests = [];
  const send = async (url, { body }) => {
    requests.push({ url, body });
    calls++;
    throw Error("simulated disconnect");
  };
  await evaluate(cases, file, send);
  assert.equal(calls, 36);
  for (const [i, { url, body }] of requests.entries()) {
    assert.equal(url, "https://api.openai.com/v1/chat/completions");
    const input = inputOf(remote[i]);
    assert.ok(body.includes(JSON.stringify(input.plan.situation).slice(1, -1)));
    for (const hidden of [input.id, remote[i].actor, '"category":', '"answer":']) assert.ok(!body.includes(hidden));
  }
  const rows = readFileSync(file, "utf8").trim().split("\n").map(JSON.parse);
  const stats = grade(cases, rows, { version: "gpt-6-luna" });
  assert.deepEqual(
    [stats.cases, stats.correct, stats.remote, stats.failures, stats.missed, stats.passed],
    [42, 6, 36, 36, 0, false],
  );
  await assert.rejects(() => evaluate(cases, file, send), /EEXIST/);
  assert.equal(calls, 36);
  assert.throws(() => grade(cases, rows.toReversed(), {}));
  assert.throws(() => grade(cases, rows.slice(1), {}));
});

test("development scoring checks latency, urgent targets, categories and per-call fees", () => {
  const cases = verify().panels.get("dev");
  const model = { version: "gpt-6-luna", input: 0.1, output: 0.5 };
  const rows = cases.map((c) => {
    const { id, ...input } = inputOf(c);
    const receipt = reflex(input)
      ? {}
      : {
          status: 200,
          usage: {
            model: model.version,
            calls: 1,
            inputTokens: 10,
            outputTokens: 2,
            cacheReadTokens: 0,
            cacheWriteTokens: 0,
            costUsd: 0.000002,
          },
        };
    return { id, ...c.answer, ...receipt, ms: 20 };
  });
  const result = grade(cases, rows, model);
  assert.deepEqual([result.correct, result.passed, result.usd], [42, true, 0.000072]);
  const urgent = rows.find((r) => r.skill === "flee");
  urgent.ms = 251;
  assert.equal(grade(cases, rows, model).passed, false);
  urgent.ms = 20;
  const tampered = structuredClone(rows);
  tampered.find((r) => r.usage).usage.costUsd = 0;
  assert.throws(() => grade(cases, tampered, model));
  let count = 0;
  for (const [i, c] of cases.entries())
    if (c.category === "scarcity" && count++ < 2) Object.assign(rows[i], { skill: "idle", target: null });
  assert.equal(grade(cases, rows, model).passed, false);
});
