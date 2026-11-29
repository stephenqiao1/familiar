import { describe, expect, it } from "vitest";
import { createStepRecord, stepKey } from "./step-record.js";

describe("the record of steps", () => {
  it("files a step under its skill and the kind of thing it was aimed at", () => {
    expect(stepKey("eat")).toBe("eat");
    expect(stepKey("take_items", "chest")).toBe("take_items at chest");
    expect(stepKey("go_to", null)).toBe("go_to at a spot");
  });

  it("counts steps that finished and steps that got stuck, and how long a finished one takes", () => {
    const record = createStepRecord();
    expect(record.get("go_to at a spot")).toBeNull();
    record.ended("go_to at a spot", "finished", 4000);
    record.ended("go_to at a spot", "stuck", 90_000);
    record.ended("go_to at a spot", "finished", 8000);
    // (The time a stuck step ran is not a step's usual time.)
    expect(record.get("go_to at a spot")).toEqual({ steps: 3, finished: 2, ms: 6000 });
    record.ended("eat", "stuck", 100);
    expect(record.get("eat")).toEqual({ steps: 1, finished: 0, ms: 0 });
  });

  it("is saved and read back, leaving out anything broken", () => {
    const record = createStepRecord();
    record.ended("eat", "finished", 3000);
    const again = createStepRecord({ ...JSON.parse(JSON.stringify(record.entries())), bad: { steps: 1 }, worse: { steps: 1, finished: 2, ms: 0 }, no: 4 });
    expect(again.entries()).toEqual({ eat: { steps: 1, finished: 1, ms: 3000 } });
    expect(createStepRecord(null).entries()).toEqual({});
    expect(createStepRecord([1]).entries()).toEqual({});
  });
});
