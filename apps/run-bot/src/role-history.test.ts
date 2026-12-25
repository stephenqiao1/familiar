import { expect, it } from "vitest";
import { contribution, roleHistory } from "../scripts/role-history.ts";

it("credits completed work once, excluding misses, interruptions and unrelated inventory gains", () => {
  const cut = { type: "done", timestamp: 20, skill: "harvest", changes: { harvested: "oak_log", count: 1, collected: 1 } } as const;
  expect(contribution(cut)).toEqual({ role: "gatherer", item: "oak_log", at: 20 });
  expect(contribution({ ...cut, type: "interrupted" })).toBeUndefined();
  expect(contribution({ ...cut, alongside: true })).toBeUndefined();
  expect(contribution({ ...cut, changes: { ...cut.changes, collected: 0 } })).toBeUndefined();
  const craft = { ...cut, skill: "craft_item", changes: { crafted: "stick", gained: { stick: 4 } } };
  expect(contribution(craft)).toEqual({ role: "crafter", item: "stick", at: 20 });
  expect(contribution({ ...craft, changes: { crafted: "stick", gained: { planks: 4 } } })).toBeUndefined();
});

it("requires repeated evidence, resists one-off changes and separates distant work", () => {
  const work = (at: number, role = "crafter") => ({ role, at, item: "stick" });
  expect(roleHistory([work(1), work(1), work(50), work(51)], 10)).toEqual([{ role: "crafter", since: 50, confirmed: 51 }]);
  expect(roleHistory([work(1), work(2), work(3, "builder"), work(4), work(5),
    work(6, "builder"), work(7, "builder"), work(8, "builder")])).toEqual([
    { role: "crafter", since: 1, confirmed: 2 }, { role: "builder", since: 6, confirmed: 7 },
  ]);
  expect(() => roleHistory([work(2), work(1)])).toThrow("out of order");
});

it("records physical placements, processing and deposits without counting setup or empty storage", () => {
  const credit = (changes: Record<string, unknown>) =>
    contribution({ type: "done", timestamp: 1, skill: "operation", changes })?.role;
  expect(credit({ placed: "chest" })).toBe("builder");
  expect(credit({ cooking: "beef" })).toBeUndefined();
  expect(credit({ cooked: "cooked_beef" })).toBe("processor");
  expect(credit({ smelted: "iron_ingot" })).toBe("processor");
  expect(credit({ stored: { bread: 0 } })).toBeUndefined();
  expect(credit({ stored: { bread: 3 } })).toBe("storekeeper");
});
