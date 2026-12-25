import { decisionChecks, type Skill, type State } from "@familiar/contracts";
import { describe, expect, it, vi } from "vitest";
import { SCHEMA_VERSION } from "@familiar/minecraft";
import { approachableThings, noticedIn, rememberedThings, skillsToward, thingsInView } from "./cues.js";
import { isPerceived } from "./read-state.js";

const nearby = {
  hazards: [{ id: "pos:0,62,5", type: "lava", dist: 5 }],
  mobs: [{ id: "entity:3", type: "villager", dist: 2, hostile: false, reachable: true }],
  blocks: [{ id: "pos:3,63,0", type: "chest", dist: 3 }],
  players: [{ id: "entity:9", type: "player", dist: 9 }],
};
const self = { biome: "plains", inventory: { bread: 2, stone_sword: 1 } };
const state = (schemaVersion = SCHEMA_VERSION): State => ({ schemaVersion, tick: 0, timestamp: 0, data: { self, nearby } });

describe("thingsInView", () => {
  it("lists every nearby thing with its kind, nearest first", () => {
    expect(thingsInView(state())).toEqual([
      { id: "entity:3", kind: "villager" },
      { id: "pos:3,63,0", kind: "chest", fixed: true }, // a block stays put: it is known by its own id
      { id: "pos:0,62,5", kind: "lava", fixed: true },
      { id: "entity:9", kind: "player" },
    ]);
  });

  it("sees nothing in a state that is not a Minecraft state", () => {
    expect(thingsInView(state(1))).toEqual([]);
  });

  it("excludes unseen distant things (seen: false, dist: 8) while keeping seen, touching (dist <= 2), and lastSeen things", () => {
    expect(isPerceived({ dist: 8, seen: false })).toBe(false);
    expect(isPerceived({ dist: 8, seen: true })).toBe(true);
    expect(isPerceived({ dist: 2, seen: false })).toBe(true);
    expect(isPerceived({ dist: 8, seen: false, lastSeen: { msAgo: 500, at: { x: 0, y: 63, z: 8 } } })).toBe(true);

    const gated: State = {
      schemaVersion: SCHEMA_VERSION,
      tick: 0,
      timestamp: 0,
      data: {
        self,
        nearby: {
          hazards: [
            { id: "pos:8,62,0", type: "lava", dist: 8, seen: false },
            { id: "pos:2,62,0", type: "lava", dist: 2, seen: false },
          ],
          mobs: [
            { id: "entity:1", type: "cow", dist: 8, seen: false, hostile: false, reachable: false },
            { id: "entity:2", type: "sheep", dist: 6, seen: true, hostile: false, reachable: true },
          ],
          blocks: [
            { id: "pos:0,63,8", type: "chest", dist: 8, seen: false },
            { id: "pos:0,63,4", type: "barrel", dist: 4, seen: true },
          ],
          players: [
            { id: "entity:8", type: "player", dist: 8, seen: false },
            { id: "entity:9", type: "player", dist: 2, seen: false },
          ],
        },
      },
    };
    expect(thingsInView(gated).map((t) => t.id)).toEqual(["pos:2,62,0", "entity:9", "pos:0,63,4", "entity:2"]);
    expect(approachableThings(gated).map((t) => t.id)).toEqual(["entity:9", "pos:0,63,4", "entity:2"]);
    expect(noticedIn(gated)).toEqual(["sheep", "barrel", "player", "biome:plains", "item:bread", "item:stone_sword"]);
  });
});

describe("approachableThings", () => {
  it("leaves out hazards and hostile mobs", () => {
    const data = { self, nearby: { ...nearby, mobs: [...nearby.mobs, { id: "entity:5", type: "skeleton", dist: 1, hostile: true, reachable: true }] } };
    const withThreat: State = { schemaVersion: SCHEMA_VERSION, tick: 0, timestamp: 0, data };
    expect(approachableThings(withThreat)).toEqual([
      { id: "entity:3", kind: "villager" },
      { id: "pos:3,63,0", kind: "chest", fixed: true },
      { id: "entity:9", kind: "player" },
    ]);
  });
});

describe("skillsToward", () => {
  it("offers go_to when it can reach the thing", () => {
    const goTo: Skill<null> = {
      name: "go_to",
      description: "",
      canRun: (_ctx, target) => target === "pos:3,63,0",
      run: async () => ({ status: "done" }),
    };
    const toward = skillsToward([goTo], null);
    expect(toward({ id: "pos:3,63,0", kind: "chest" })).toEqual(["go_to"]);
    expect(toward({ id: "pos:9,9,9", kind: "chest" })).toEqual([]);
    expect(skillsToward([], null)({ id: "pos:3,63,0", kind: "chest" })).toEqual([]);
  });
});

describe("noticedIn", () => {
  it("notices mobs, useful blocks, players, the biome and items, but not hazards", () => {
    expect(noticedIn(state())).toEqual(["villager", "chest", "player", "biome:plains", "item:bread", "item:stone_sword"]);
  });

  it("notices nothing in a state that is not a Minecraft state", () => {
    expect(noticedIn(state(1))).toEqual([]);
  });
});

describe("rememberedThings", () => {
  const at = (x: number): State => ({ schemaVersion: SCHEMA_VERSION, tick: 0, timestamp: 0, data: { self: { ...self, position: { x, y: 63, z: 0 } }, nearby } });
  const known = () => [
    { kind: "chest", id: "pos:3,63,0" }, // in the state now
    { kind: "chest", id: "pos:116,63,0" },
    { kind: "barrel", id: "pos:-10,63,0" },
    { kind: "lava", id: "pos:1,63,0" }, // not something to head to
    { kind: "cow", id: "entity:4" }, // not a place
  ];

  it("lists the useful blocks learned about that are not in the state, nearest first, each costed by the walk beyond sensing range", () => {
    const things = rememberedThings(known)(at(0));
    expect(things).toEqual([
      { id: "pos:-10,63,0", kind: "barrel", fixed: true, extraWork: 0 },
      { id: "pos:116,63,0", kind: "chest", fixed: true, extraWork: expect.any(Number) },
    ]);
    // 100 blocks past sensing range: about a third of what a desperate need pays.
    expect(things[1]!.extraWork).toBeGreaterThan(0.25);
    expect(things[1]!.extraWork).toBeLessThan(0.4);
  });

  it("works out the distance from where the bot is now, and minds it as much as the bot minds effort", () => {
    expect(rememberedThings(known)(at(100)).map((t) => t.id)).toEqual(["pos:116,63,0", "pos:-10,63,0"]);
    expect(rememberedThings(known, 0)(at(0))[1]!.extraWork).toBe(0);
    expect(rememberedThings(known)(state(1))).toEqual([]);
  });

  it("weighs only the nearest sixteen", () => {
    const many = () => Array.from({ length: 40 }, (_, i) => ({ kind: "chest", id: `pos:${30 + i},63,0` }));
    const things = rememberedThings(many)(at(0));
    expect(things).toHaveLength(16);
    expect(things[0]!.id).toBe("pos:30,63,0");
  });
});

it("shares heading checks only within one batch, including failed checks", async () => {
  const ctx = { inventory: 1, target: "pos:1,63,0" };
  const canRun = vi.fn((c: typeof ctx, target?: string) => c.inventory > 0 && c.target === target);
  const skill: Skill<typeof ctx> = { name: "go_to", description: "go", canRun, run: async () => ({ status: "done" }) };
  const check = decisionChecks(ctx);
  const heading = skillsToward([skill], ctx, check);
  for (let i = 0; i < 2; i++) {
    expect(heading({ kind: "chest", id: ctx.target })).toEqual(["go_to"]);
    expect(heading({ kind: "chest", id: "pos:2,63,0" })).toEqual([]);
  }
  expect(canRun).toHaveBeenCalledTimes(2);
  ctx.inventory = 0;
  expect(skill.canRun(ctx, ctx.target)).toBe(false);
  await Promise.resolve();
  expect(heading({ kind: "chest", id: ctx.target })).toEqual([]);
  expect(canRun).toHaveBeenCalledTimes(4);
});
