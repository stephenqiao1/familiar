import { expect, it } from "vitest";
import { checkPairs, pairedDifferences, reactions, verifyOmission } from "../scripts/region-audit.ts";

const full = ["reflex", "prefrontal-hold", "instinct", "prefrontal"];
const kept = ["reflex", "instinct"];
const tick = (names: string[]) => ({
  regions: names.map(region => ({ region, layer: 0, ms: 1, proposals: [] })),
});

it("treats planner publication and updates as one switch and checks actual traces", () => {
  verifyOmission(full, "prefrontal", kept, kept, [tick(kept)]);
  verifyOmission(full, "full", [], full, [tick(full.slice(0, -1)), tick(["prefrontal"])]);
  expect(() => verifyOmission(full, "prefrontal-hold", kept, kept, [tick(kept)])).toThrow();
  expect(() => verifyOmission(full, "prefrontal", kept, kept, [tick(full)])).toThrow();
  expect(() => verifyOmission(full, "prefrontal", kept, kept, [tick(["reflex"])])).toThrow();
  expect(() => verifyOmission(full, "prefrontal", kept, ["instinct"], [tick(kept)])).toThrow();
});

it("keeps bracing separate from defence and counts only actual main-channel starts during exposure", () => {
  const start = { skill: "attack", timestamp: 150, type: "started" as const };
  const ignored = [{ ...start, timestamp: 99 }, { ...start, type: "done" as const },
    { ...start, alongside: true as const }, { ...start, timestamp: 200 }];
  expect(reactions(ignored, 100, 200)).toEqual({ braceMs: "", defenceMs: "" });
  expect(reactions([{ ...start, skill: "brace", timestamp: 100 }, start], 100, 200))
    .toEqual({ braceMs: 0, defenceMs: 50 });
});

it("requires all matched seed, population and role combinations, including the three controls", () => {
  const areas = ["reflex", "instinct"];
  const rows = [41901, 41902, 41903].flatMap(seed => [1, 3].flatMap(size =>
    ["full", areas[0]!, "full", areas[1]!, "full"].flatMap((off, order) =>
      [..."ABC".slice(0, size)].map(bot => ({ seed, size, bot, off, order })))));
  checkPairs(rows, areas);
  expect(() => checkPairs(rows.slice(1), areas)).toThrow();
  expect(() => checkPairs(rows.map(r => r.size === 3 ? { ...r, bot: "A" } : r), areas)).toThrow();
  expect(() => checkPairs(rows.map(r => r.order === 3 ? { ...r, off: "reflex" } : r), areas)).toThrow();
  expect(() => checkPairs(rows.map(r => r.seed === 41901 ? { ...r, seed: 41902 } : r), areas)).toThrow();
});

it("compares only the matching controls and counts simultaneous starts as responses", () => {
  const control = { seed: 1, size: 1, bot: "A", off: "full", met: 1, targetMs: 5000, defenceMs: 0,
    threat: 1, looks: 1, fastCalls: 20, fromObligation: 0 };
  const rows = [0, 14, 28].map(order => ({ ...control, order }));
  const results = pairedDifferences([
    ...rows, ...rows.map(r => ({ ...r, seed: 2, met: 0 })),
    ...rows.flatMap(r => ["A", "B", "C"].map(bot => ({ ...r, bot, size: 3, met: 0 }))),
    { ...control, order: 1, off: "reflex", met: 0, targetMs: "", defenceMs: "" },
    ...["A", "B", "C"].map(bot => ({ ...control, bot, size: 3, order: 1, off: "reflex", met: Number(bot === "A") })),
  ]);
  expect(results).toMatchObject([
    { seed: 1, size: 1, met: -1, cappedMs: 9000, defended: -1 },
    { seed: 1, size: 3, met: 0.3333, defended: 0 },
  ]);
});
