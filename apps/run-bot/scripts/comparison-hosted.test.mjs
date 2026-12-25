// Run with Node's test runner after building the workspace. No live transport.
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { zstdDecompressSync } from "node:zlib";
import { budget, client } from "./comparison-hosted.mjs";
import { caps } from "./comparison.ts";
import { inputOf, verify } from "./decision-set.ts";

process.env.TYPESAFE_API_KEY = process.env.ANTHROPIC_API_KEY = process.env.OPENAI_API_KEY = "mock";
const dev = verify().panels.get("dev");
const input = inputOf(dev[0]);

for (const key of Object.keys(caps)) {
  test(key + " sends only one observation, charges errors once and persists the cap", async t => {
    const dir = mkdtempSync(join(tmpdir(), "comparison-test-"));
    t.after(() => rmSync(dir, { recursive: true }));
    const reserve = budget(dir, key);
    const bodies = [];
    const request = client(key, reserve, async (_, { body }) => {
      bodies.push(typeof body === "string" ? body : zstdDecompressSync(body).toString());
      throw Error("simulated disconnect");
    });
    const result = await request(input);
    assert.deepEqual(result, { skill: "", target: null, status: 0, usage: null });
    assert.equal(bodies.length, 1);
    const text = bodies[0];
    assert.ok(text.includes(input.questions[0].prompt.split("\n")[0]));
    for (const hidden of [input.id, inputOf(dev[1]).id, dev[0].actor, String(dev[0].seed), '"category":', '"answer":'])
      assert.ok(!text.includes(hidden));
    assert.equal(readdirSync(join(dir, "attempts", key)).length, 1);
    for (let n = 1; n < caps[key]; n++) reserve();
    assert.throws(reserve, /cap reached/);
    assert.throws(budget(dir, key), /cap reached/);
  });
}
