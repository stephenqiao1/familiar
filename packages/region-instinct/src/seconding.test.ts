import { describe, expect, it } from "vitest";
import { seconding } from "./instinct-region.js";

describe("seconding what the area above has in hand", () => {
  const own = [
    { action: { skill: "go_to", target: "pos:1,2,3" }, urgency: 0.7, reason: "chose go_to" },
    { action: { skill: "go_to", target: "pos:9,9,9" }, urgency: 0.2, reason: "option go_to" },
    { action: { skill: "eat" }, urgency: 0.1, reason: "option eat" },
  ];
  it("a choice of the same skill becomes the action in hand, once; another skill stands", () => {
    expect(seconding(own, { skill: "go_to", target: "nearest:oak_log" })).toEqual([
      { action: { skill: "go_to", target: "nearest:oak_log" }, urgency: 0.7, reason: "chose go_to; seconding what is in hand" },
      { action: { skill: "eat" }, urgency: 0.1, reason: "option eat" },
    ]);
  });
  it("with nothing in hand the proposals are left as they are", () => {
    expect(seconding(own, undefined)).toBe(own);
  });
});
