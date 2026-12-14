import { describe, expect, it } from "vitest";
import { parseTarget } from "./target.js";

describe("parseTarget", () => {
  it("parses nearest:<name> for blocks and mobs", () => {
    expect(parseTarget("nearest:iron_ore")).toEqual({ kind: "nearest", name: "iron_ore" });
    expect(parseTarget("nearest:zombie")).toEqual({ kind: "nearest", name: "zombie" });
  });

  it("parses pos:x,y,z including negatives, decimals and spaces", () => {
    expect(parseTarget("pos:-22,63,6")).toEqual({ kind: "pos", x: -22, y: 63, z: 6 });
    expect(parseTarget("pos: 1.5, 64 ,-3.25")).toEqual({ kind: "pos", x: 1.5, y: 64, z: -3.25 });
  });

  it("parses entity:<id>", () => {
    expect(parseTarget("entity:42")).toEqual({ kind: "entity", id: 42 });
  });

  it("parses player:<username>", () => {
    expect(parseTarget("player:Steve_99")).toEqual({ kind: "player", username: "Steve_99" });
  });

  it.each([
    "",
    "iron_ore",
    "nearest:",
    "nearest:Iron Ore",
    "pos:1,2",
    "pos:1,2,3,4",
    "pos:1,,3",
    "pos:a,b,c",
    "pos:1,2,Infinity",
    "entity:",
    "entity:-1",
    "entity:abc",
    "player:",
    "player:has space",
    "player:waytoolongusername123",
    "block:stone",
  ])("rejects %j", (input) => {
    expect(parseTarget(input)).toBeNull();
  });

  it("parses the targets that need no names: ahead, held and dir:<direction>", () => {
    expect(parseTarget("ahead")).toEqual({ kind: "ahead" });
    expect(parseTarget("held")).toEqual({ kind: "held" });
    for (const dir of ["forward", "back", "left", "right", "up", "down"]) expect(parseTarget(`dir:${dir}`)).toEqual({ kind: "dir", dir });
  });

  it("parses item:<name>, optionally into or out of a container", () => {
    expect(parseTarget("item:oak_planks")).toEqual({ kind: "item", name: "oak_planks" });
    expect(parseTarget("item:bread:in")).toEqual({ kind: "item", name: "bread", way: "in" });
    expect(parseTarget("item:bread:out")).toEqual({ kind: "item", name: "bread", way: "out" });
  });

  it.each(["dir:", "dir:north", "dir:forwards", "ahead:1", "item:", "item:Oak Planks", "item:bread:sideways", "item:bread:in:2", "holding"])("rejects %j", (bad) => {
    expect(parseTarget(bad)).toBeNull();
  });

  it("recovers canonical targets from natural situation phrasing across all skills", () => {
    expect(parseTarget("base chest at 93,64,-178")).toEqual({ kind: "pos", x: 93, y: 64, z: -178 });
    expect(parseTarget("player at pos:89,69,-182")).toEqual({ kind: "pos", x: 89, y: 69, z: -182 });
    expect(parseTarget("discovery:birch_log")).toEqual({ kind: "nearest", name: "birch_log" });
    expect(parseTarget("nearest lit campfire")).toEqual({ kind: "nearest", name: "campfire" });
    expect(parseTarget("nearest oak log")).toEqual({ kind: "nearest", name: "oak_log" });
  });
});
