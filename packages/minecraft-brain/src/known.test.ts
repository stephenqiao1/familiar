import { describe, expect, it } from "vitest";
import { createKnown, createSources, gained, unknownIn, withoutUnknown } from "./known.js";

const GAME = new Set(["torch", "coal", "coal_ore", "bread", "oak_log", "stick", "chest", "light", "zombie", "lantern", "furnace", "campfire"]);
const isGameName = (word: string) => GAME.has(word);

describe("what the bot knows of", () => {
  it("a thing is known once it is added, and kept between runs", () => {
    const known = createKnown(["oak_log"]);
    expect(known.add(["oak_log", "stick", "stick"])).toEqual(["stick"]);
    expect([known.has("stick"), known.has("coal")]).toEqual([true, false]);
    expect(createKnown(known.entries()).has("stick")).toBe(true);
    expect(createKnown("nonsense").entries()).toEqual([]);
  });

  it("a step may name only things that are known: a game name never met is found, any other word is not judged", () => {
    const known = createKnown(["oak_log", "chest"]);
    const knows = (name: string) => known.has(name);
    expect(unknownIn({ text: "t", skill: "craft_item", target: "item:torch", doneWhen: "carrying 16 torches", giveUpWhen: "sees zombie" }, isGameName, knows)).toEqual(["torch", "torches", "zombie"]);
    // Families, places, needs and plain words that happen to be game names pass.
    expect(unknownIn({ text: "t", skill: "harvest", target: "nearest:oak_log", doneWhen: "carrying 4 log", giveUpWhen: "need night_light above 0.8" }, isGameName, knows)).toEqual([]);
    expect(unknownIn({ text: "t", skill: "go_to", target: "base chest", doneWhen: "within 2 of base chest" }, isGameName, knows)).toEqual([]);
    expect(unknownIn({ text: "t", skill: "place_fixture", doneWhen: "need light below 0.2" }, isGameName, knows)).toEqual([]);
  });

  it("what the planner is told has every unknown thing taken out, and lists are tidied", () => {
    const knows = (name: string) => name === "oak_log" || name === "chest";
    expect(withoutUnknown("Craft a tool, weapon, torch, bread, or camp block (item:<name>).", isGameName, knows)).toBe("Craft a tool, weapon, or camp block (item:<name>).");
    expect(withoutUnknown("Place a block (item:torch, item:chest, item:furnace, or auto-pick).", isGameName, knows)).toBe("Place a block (item:chest, or auto-pick).");
    expect(withoutUnknown("Eat one item (e.g. item:bread).", isGameName, knows)).toBe("Eat one item.");
    expect(withoutUnknown("light to carry (0 of 16 torches/lanterns)", isGameName, knows)).toBe("light to carry (0 of 16 …)");
    expect(withoutUnknown("Gather beside the nearest lit campfire.", isGameName, knows)).toBe("Gather beside the nearest lit ….");
    // Nothing unknown: the text as it was.
    const plain = "Harvest an oak_log near the chest, in the light.";
    expect(withoutUnknown(plain, isGameName, knows)).toBe(plain);
    // Once met, it is said.
    expect(withoutUnknown("Craft a torch.", isGameName, () => true)).toBe("Craft a torch.");
  });
});

describe("the ways the bot has got things", () => {
  it("what a run gave is a way to get it, the most often first", () => {
    const sources = createSources();
    sources.gave("harvest", "coal_ore", ["coal"]);
    sources.gave("collect_drops", "drop", ["coal"]);
    sources.gave("harvest", "coal_ore", ["coal"]);
    expect(sources.of("coal")).toMatchObject([{ skill: "harvest", kind: "coal_ore", times: 2, runs: 2 }, { skill: "collect_drops", kind: "drop", times: 1, runs: 1 }]);
    // Picked up by chance once in many runs: not a way to get it.
    for (let i = 0; i < 4; i++) sources.gave("harvest", "oak_leaves", i === 0 ? ["coal"] : []);
    expect(sources.of("coal").some((s) => s.kind === "oak_leaves")).toBe(false);
    expect(sources.of("bread")).toEqual([]);
    expect(createSources(sources.entries()).of("coal")[0]).toMatchObject({ skill: "harvest", kind: "coal_ore", times: 2, runs: 2 });
    expect(createSources(sources.entries()).of("coal").some((s) => s.kind === "oak_leaves")).toBe(false);
  });

  it("gained is what there is more of", () => {
    expect(gained({ stick: 2, oak_log: 3 }, { stick: 2, oak_log: 2, coal: 1 })).toEqual(["coal"]);
  });
});

describe("a skill that cannot give things", () => {
  const gives = (skill: string) => skill !== "go_to";
  it("is never a way: not from what was saved, not from a run", () => {
    const sources = createSources({ leaf_litter: [{ skill: "go_to", kind: "oak_log", times: 3, runs: 3 }], oak_log: [{ skill: "harvest", kind: "oak_log", times: 2, runs: 2 }] }, gives);
    expect(sources.of("leaf_litter")).toEqual([]);
    expect(sources.of("oak_log")).toHaveLength(1);
    sources.gave("go_to", "oak_log", ["oak_sapling"]);
    expect(sources.of("oak_sapling")).toEqual([]);
    expect(sources.entries().leaf_litter).toBeUndefined();
  });
});

describe("a way that sometimes gives nothing", () => {
  const dry = ["holding wooden_pickaxe", "on dry ground"];
  const wet = ["holding wooden_pickaxe", "in water", "coal left lying close by"];
  const learned = () => {
    const sources = createSources();
    sources.gave("harvest", "coal_ore", ["coal"], dry);
    sources.gave("harvest", "coal_ore", ["coal"], dry);
    return sources;
  };

  it("lets the bot down when it has worked and now gives nothing, with its tries to think over", () => {
    const sources = learned();
    const [down] = sources.gave("harvest", "coal_ore", [], wet);
    expect(down).toMatchObject({ item: "coal", skill: "harvest", kind: "coal_ore" });
    expect(down!.tries.map((t) => t.gave)).toEqual([true, false]);
    expect(sources.gave("harvest", "gravel", [], dry)).toEqual([]); // never gave anything: nothing to be let down by
    // A thing got once in many tries is no way the bot goes by: its not coming is no let-down.
    const chance = createSources({ apple: [{ skill: "harvest", kind: "oak_log", times: 1, runs: 40 }], oak_log: [{ skill: "harvest", kind: "oak_log", times: 30, runs: 40 }] });
    expect(chance.gave("harvest", "oak_log", [], dry).map((d) => d.item)).toEqual(["oak_log"]);
  });

  it("keeps a thought only when its fact is in a try that gave nothing", () => {
    const sources = learned();
    sources.gave("harvest", "coal_ore", [], wet);
    expect(sources.explain("coal", "harvest", "coal_ore", { because: "it was night", why: "" })).toBe(false);
    expect(sources.explain("coal", "harvest", "coal_ore", { because: "coal left lying close by", so: { skill: "collect_drops" }, why: "the coal was not picked up" })).toBe(true);
    const [again] = sources.gave("harvest", "coal_ore", [], wet);
    expect(again?.foretoldBy?.so).toEqual({ skill: "collect_drops" });
    expect(sources.gave("harvest", "coal_ore", [], dry)[0]?.foretoldBy).toBeUndefined();
  });

  it("a thought borne out by acting on it keeps the way gone by: its tries do not count against the way", () => {
    const sources = learned();
    sources.gave("harvest", "coal_ore", [], wet);
    sources.gave("harvest", "coal_ore", [], wet);
    expect(sources.of("coal")).toEqual([]); // 2 of 4
    sources.explain("coal", "harvest", "coal_ore", { because: "coal left lying close by", so: { skill: "collect_drops" }, why: "" });
    sources.bornOut("coal", "harvest", "coal_ore", true);
    sources.bornOut("coal", "harvest", "coal_ore", true);
    expect(sources.of("coal")).toHaveLength(1);
    const again = createSources(JSON.parse(JSON.stringify(sources.entries())));
    expect(again.of("coal")).toHaveLength(1);
    expect(again.entries().coal?.[0]?.explained).toMatchObject({ right: 2, wrong: 0 });
  });

  it("a thought that does not get the thing when acted on is given up, ruled out, and thought about afresh", () => {
    const sources = learned();
    sources.gave("harvest", "coal_ore", [], wet);
    sources.explain("coal", "harvest", "coal_ore", { because: "in water", so: { skill: "go_to" }, why: "" });
    sources.bornOut("coal", "harvest", "coal_ore", false);
    const [down] = sources.gave("harvest", "coal_ore", [], wet);
    expect(down).toMatchObject({ ruledOut: [{ because: "in water", so: "go_to" }] });
    expect(down?.foretoldBy).toBeUndefined();
    expect(sources.explain("coal", "harvest", "coal_ore", { because: "in water", so: { skill: "go_to" }, why: "" })).toBe(false);
    expect(sources.explain("coal", "harvest", "coal_ore", { because: "in water", so: { skill: "collect_drops" }, why: "" })).toBe(true); // the same fact, another thing to do about it
  });

  it("a thought with nothing to do about it is judged by its foretelling alone", () => {
    const sources = learned();
    sources.gave("harvest", "coal_ore", [], ["hands empty"]);
    sources.explain("coal", "harvest", "coal_ore", { because: "hands empty", why: "" });
    sources.gave("harvest", "coal_ore", [], ["hands empty"]);
    expect(sources.entries().coal?.[0]).toMatchObject({ explained: { right: 1 }, excused: 1 });
    sources.gave("harvest", "coal_ore", ["coal"], ["hands empty"]); // gave it all the same: against it
    sources.gave("harvest", "coal_ore", ["coal"], ["hands empty"]);
    expect(sources.entries().coal?.[0]?.explained).toBeUndefined();
  });
});


describe("ways the bot starts out knowing", () => {
  const innate = [{ skill: "harvest", kind: "coal_ore", item: "coal" }, { skill: "go_to", kind: "oak_log", item: "leaf_litter" }];
  const gives = (skill: string) => skill !== "go_to";

  it("are gone by from the start, whatever its own tries say, after the ways it found sure itself", () => {
    const sources = createSources(undefined, gives, innate);
    expect(sources.of("coal")).toMatchObject([{ skill: "harvest", kind: "coal_ore" }]);
    expect(sources.of("leaf_litter")).toEqual([]); // a skill that cannot give things is no way, inborn or not
    sources.gave("harvest", "coal_ore", []);
    sources.gave("harvest", "coal_ore", []);
    expect(sources.of("coal")).toHaveLength(1);
    sources.gave("smelt", "oak_log", ["coal"]);
    expect(sources.of("coal").map((s) => s.skill)).toEqual(["smelt", "harvest"]);
  });

  it("are not saved", () => {
    const sources = createSources(undefined, gives, innate);
    expect(sources.entries()).toEqual({});
  });
});
