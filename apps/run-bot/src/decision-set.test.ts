import { createHash } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { JevEngine } from "@familiar/engine-jev";
import { OpenAIPlanner } from "@familiar/engine-openai";
import {
  assignments, auditWorld, categories, checkGroups, directory, freeze, inputOf, score, verify,
  type Capture, type Prediction,
} from "../scripts/decision-set.ts";

const { panels, manifest } = verify();
const dev = panels.get("dev")!;
const sample = assignments[0]!;
const world = () => structuredClone(dev.filter(r => r.seed === sample.seed));
const correct = (rows: Capture[]): Prediction[] => rows.map(row => ({ id: inputOf(row).id, ...row.answer }));

describe("M3 decision set", () => {
  it("pins the original source groups, cases, answer keys and rendered requests", () => {
    const hash = createHash("sha256").update(readFileSync(join(directory, "manifest.json"))).digest("hex");
    expect(hash).toBe("3168ed989aeb0d0cabe92cba34d712ec7baa0b7d046b97d1d4ffa7dae8b799f9");
    expect(manifest.panels.map(p => [p.split, p.worlds, p.decisions])).toEqual([
      ["dev", 3, 42], ["comparison", 4, 56], ["final", 5, 70],
    ]);
    for (const p of manifest.panels) {
      const rows = panels.get(p.split)!;
      for (const c of categories) expect(rows.filter(r => r.category === c)).toHaveLength(2 * p.worlds);
    }
    expect(() => freeze([], directory)).toThrow(/already frozen/);
  });

  it("rejects an overlapping seed, a peer reused as a decision maker and a reused material", () => {
    for (const change of [{ seed: sample.seed }, { actor: sample.peers[0]!.toUpperCase() }, { material: sample.material }]) {
      const groups = structuredClone(assignments);
      Object.assign(groups.at(-1)!, change);
      expect(() => checkGroups(groups)).toThrow();
    }
  });

  it("detects changed observations even when the intended decisions remain the same", () => {
    const temp = mkdtempSync(join(tmpdir(), "m3-check-"));
    try {
      cpSync(directory, temp, { recursive: true });
      const file = join(temp, "dev.jsonl");
      const rows = readFileSync(file, "utf8").trim().split("\n");
      const row = JSON.parse(rows[0]!);
      row.view.biome = "changed";
      rows[0] = JSON.stringify(row);
      writeFileSync(file, rows.join("\n") + "\n");
      expect(() => verify(temp)).toThrow(/Frozen content/);
    } finally { rmSync(temp, { recursive: true, force: true }); }
  });

  it.each(categories)("rejects the other half's reference action for %s", category => {
    const rows = world();
    const [a, b] = rows.filter(r => r.category === category);
    a!.answer = b!.answer;
    expect(() => auditWorld(sample, rows)).toThrow();
  });

  it("cannot accept a dead mob left behind in a later scene, missing evidence or duplicate ticks", () => {
    const rows = world();
    const scarce = rows.find(r => r.category === "scarcity")!;
    scarce.view.mobs = rows.find(r => r.category === "danger")!.view.mobs;
    expect(() => auditWorld(sample, rows)).toThrow();
    expect(() => auditWorld(sample, world().slice(1))).toThrow();
    const duplicate = world();
    duplicate[0]!.tick = duplicate[1]!.tick;
    expect(() => auditWorld(sample, duplicate)).toThrow(/observation/);
  });

  it("scores the target and the skill, preserves urgent misses and requires one prediction per ID", () => {
    const predictions = correct(dev);
    expect(score(dev, [...predictions].reverse())).toMatchObject({ correct: 42, cases: 42, missed: 0, urgent: 3 });
    const swapped = predictions.map(p => ({ ...p }));
    for (const p of swapped) {
      if (p.skill === "flee") p.skill = "idle";
      else if (p.skill === "share_food") p.target = "player:unknown";
    }
    const report = score(dev, swapped);
    expect(report).toMatchObject({ correct: 33, missed: 3 });
    expect(report.breakdown.find(b => b.category === "promises")?.wrongTarget).toBe(6);
    expect(() => score(dev, predictions.slice(1))).toThrow(/count/);
    expect(() => score(dev, [...predictions, predictions[0]!])).toThrow(/Duplicate/);
    expect(() => score(dev, [{ ...predictions[0]!, id: "wrong" }, ...predictions.slice(1)])).toThrow(/foreign/);
  });

  it("can continue each productive dig without consulting a model", () => {
    const continuing = dev.filter(row => inputOf(row).state.data.current);
    expect(continuing).toHaveLength(3);
    const predictions = continuing.map(row => {
      const { id, state } = inputOf(row);
      const { skill, target } = state.data.current as { skill: string; target: string };
      return { id, skill, target };
    });
    expect(score(continuing, predictions).correct).toBe(3);
  });

  it("sends the same development observations through both adapters with offline transports", async () => {
    let calls = 0;
    const fetch: typeof globalThis.fetch = async (_, init) => {
      const body = JSON.parse(String(init?.body));
      calls++;
      if (body.questions) {
        const answer = (choice: string) => ({ type: "choice", choice, confidence: 1, probabilities: { [choice]: 1 } });
        return Response.json({ model: "jev", answers: { next_action: answer("idle"), target: answer("none") },
          usage: { input_tokens: 1, output_tokens: 1 } });
      }
      const content = JSON.stringify({ goal: "wait", steps: [], reason: "test", stepsDone: 0, watchFor: [],
        ifThen: [], detail: [], holdBack: [], wants: [] });
      return Response.json({ choices: [{ message: { content } }] });
    };
    const fast = new JevEngine({ apiKey: "test", compression: false, fetch });
    const plan = new OpenAIPlanner({ apiKey: "test", model: "gpt-6-luna", extras: { steps: true }, fetch });
    for (const row of dev) {
      const { state, questions, plan: request } = inputOf(row);
      expect(request.situation).toContain(JSON.stringify(state.data));
      expect(request.abilityNames).toEqual(questions[0]?.options);
      expect(inputOf({ ...row, answer: { skill: "spoiler", target: "spoiler" } })).toEqual(inputOf(row));
      expect(JSON.stringify({ state, questions, request })).not.toMatch(/"(?:category|tickSource|answer|seed|actor|split|correct)":/);
      expect(await fast.decide(state, questions)).toHaveLength(2);
      expect((await plan.plan(request)).goal).toBe("wait");
    }
    expect(calls).toBe(84);
  });
});
