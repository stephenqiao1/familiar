import { describe, expect, it } from "vitest";
import { fakeState } from "../encode/state.test-helper.js";
import { aimOfTarget, kindOfTarget, namesAround } from "./learned.js";

const state = fakeState({ self: { inventory: { bread: 2 } }, nearby: { mobs: [{ id: "entity:7", type: "cow", dist: 4 }], blocks: [{ id: "pos:1,64,1", type: "chest", dist: 3 }] } } as never);
const known = () => [{ kind: "chest", id: "pos:9,64,9" }];

describe("what a step's target means to the scorebook", () => {
  it("is the thing itself for a block in the state, and the kind for a creature", () => {
    expect(aimOfTarget("pos:1,64,1", state, known)).toEqual({ kind: "chest", id: "pos:1,64,1" });
    expect(aimOfTarget("entity:7", state, known)).toEqual({ kind: "cow" });
  });

  it("is the kind for nearest:<kind>, a remembered thing by its id, and nothing otherwise", () => {
    expect(aimOfTarget("nearest:zombie", state, known)).toEqual({ kind: "zombie" });
    expect(aimOfTarget("pos:9,64,9", state, known)).toEqual({ kind: "chest", id: "pos:9,64,9" });
    expect(aimOfTarget("pos:5,5,5", state, known)).toBeUndefined();
  });

  it("names what is around and carried", () => {
    expect(namesAround(state).sort()).toEqual(["bread", "chest", "cow"]);
  });

  it("gives the kind of thing a step's target is, for the record of steps", () => {
    const known = () => [{ kind: "chest", id: "pos:9,64,9" }];
    expect(kindOfTarget(undefined, state, known)).toBeUndefined();
    expect(kindOfTarget("pos:1,64,1", state, known)).toBe("chest");
    expect(kindOfTarget("entity:7", state, known)).toBe("cow");
    expect(kindOfTarget("nearest:cow", state, known)).toBe("cow");
    expect(kindOfTarget("pos:9,64,9", state, known)).toBe("chest");
    // A bare spot is no kind; a named place is its own.
    expect(kindOfTarget("pos:50,64,50", state, known)).toBeNull();
    expect(kindOfTarget("base chest", state, known)).toBe("base chest");
  });
});
