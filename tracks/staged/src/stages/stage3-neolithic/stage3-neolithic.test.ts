import { describe, expect, it } from "vitest";
import { createBondStore } from "@familiar/neuromodulators";
import { comprehendUtterances, createGroundedLexicon, parseReputationVerdict } from "@familiar/region-language";
import {
  attack,
  createGut,
  createRecipeBook,
  eat,
  generateTinkerHypotheses,
  isCandidateThermalInput,
  setKnownBadFoods,
} from "@familiar/minecraft";
import { fakeBot, item, type FakeItem } from "../../../../../packages/minecraft/src/primitives/fake-bot.test-helper.js";
import { Vec3 } from "vec3";
import { constructBuilding } from "./architecture.js";
import { createDelayedSiteStore } from "../../index.js";
import {
  classifyPropertyAt,
  computeSiteGradePlan,
  defaultCapitalReserve,
  diffBuildingPlan,
  diffPastureEnclosure,
  evaluatePropertyNormAct,
  hasCleanNormStanding,
  isHydratedSoilAt,
  isMatureCropBlock,
  isProtectedBreedingAnimal,
  planMultiRoomBuilding,
  planPastureEnclosure,
  selectStage3ExchangeCandidate,
} from "./index.js";

const never = new AbortController().signal;

function hasGridShape(
  hyps: ReturnType<typeof generateTinkerHypotheses>,
  size: 2 | 3,
  expected: readonly (string | null)[],
): boolean {
  const book = createRecipeBook();
  book.markTried(size, expected);
  return hyps.some((h) => h.size === size && book.hasTried(h.size, h.grid));
}

describe("Stage 3 Neolithic — General Mechanics, Architecture, Capital & Village Norms", () => {
  it("generates zero-knowledge ceramic, masonry, textile, bale, and agricultural hypotheses without output hardcoding", () => {
    const book = createRecipeBook();

    // 1. Mud + wheat -> packed_mud & 4 packed_mud -> mud_bricks & 4 brick -> bricks/decorated_pot & 9 wheat -> hay_block
    const ceramicHyps = generateTinkerHypotheses(
      { mud: 2, wheat: 9, packed_mud: 4, brick: 4, clay_ball: 4 },
      book,
      true,
      64,
    );
    expect(hasGridShape(ceramicHyps, 2, ["mud", "wheat", null, null])).toBe(true);
    expect(hasGridShape(ceramicHyps, 2, ["packed_mud", "packed_mud", "packed_mud", "packed_mud"])).toBe(true);
    expect(hasGridShape(ceramicHyps, 2, ["brick", "brick", "brick", "brick"])).toBe(true);
    expect(hasGridShape(ceramicHyps, 3, [null, "brick", null, "brick", null, "brick", null, "brick", null])).toBe(true);
    expect(hasGridShape(ceramicHyps, 3, ["wheat", "wheat", "wheat", "wheat", "wheat", "wheat", "wheat", "wheat", "wheat"])).toBe(true);

    // 2. Textiles: 4 string -> white_wool, 2 wool -> carpet, 2 string + 2 planks -> loom, 6 wool + 1 stick -> banner, wool + dye
    const textileHyps = generateTinkerHypotheses(
      { string: 4, white_wool: 6, oak_planks: 2, stick: 2, red_dye: 1, poppy: 1 },
      book,
      true,
      64,
    );
    expect(hasGridShape(textileHyps, 2, ["poppy", null, null, null])).toBe(true);
    expect(hasGridShape(textileHyps, 2, ["string", "string", "string", "string"])).toBe(true);
    expect(hasGridShape(textileHyps, 2, ["white_wool", "white_wool", null, null])).toBe(true);
    expect(hasGridShape(textileHyps, 2, ["string", "string", "oak_planks", "oak_planks"])).toBe(true);
    expect(hasGridShape(textileHyps, 2, ["white_wool", "red_dye", null, null])).toBe(true);
    expect(
      hasGridShape(textileHyps, 3, [
        "white_wool",
        "white_wool",
        "white_wool",
        "white_wool",
        "white_wool",
        "white_wool",
        null,
        "stick",
        null,
      ]),
    ).toBe(true);

    // 3. Enclosures, barrels, composters, stairs & masonry walls
    const carpentryHyps = generateTinkerHypotheses(
      { oak_planks: 8, oak_slab: 7, stick: 4, cobblestone: 6 },
      book,
      true,
      64,
    );
    expect(hasGridShape(carpentryHyps, 3, [null, null, null, "oak_planks", "stick", "oak_planks", "oak_planks", "stick", "oak_planks"])).toBe(true);
    expect(hasGridShape(carpentryHyps, 3, [null, null, null, "stick", "oak_planks", "stick", "stick", "oak_planks", "stick"])).toBe(true);
    expect(hasGridShape(carpentryHyps, 3, ["oak_planks", "oak_slab", "oak_planks", "oak_planks", null, "oak_planks", "oak_planks", "oak_slab", "oak_planks"])).toBe(true);
    expect(hasGridShape(carpentryHyps, 3, ["oak_slab", null, "oak_slab", "oak_slab", null, "oak_slab", "oak_slab", "oak_slab", "oak_slab"])).toBe(true);
    expect(hasGridShape(carpentryHyps, 3, [null, null, null, "cobblestone", "cobblestone", "cobblestone", "cobblestone", "cobblestone", "cobblestone"])).toBe(true);

    // 4. ThermalBook accepts raw riverbed clay & clay blocks, and skips already-fired brick & terracotta
    expect(isCandidateThermalInput("clay_ball")).toBe(true);
    expect(isCandidateThermalInput("clay")).toBe(true);
    expect(isCandidateThermalInput("brick")).toBe(false);
    expect(isCandidateThermalInput("terracotta")).toBe(false);
  });

  it("computes median-elevation cut-and-fill grading and diffs multi-room buildings + creeper breaches", () => {
    const blocks = new Map<string, { name: string; boundingBox: "block" | "empty" }>();
    const key = (x: number, y: number, z: number) => `${x},${y},${z}`;

    // Build a 7x5 terrain patch mostly at y=64, with 2 high bumps at y=65 and 1 hollow at y=63
    for (let dx = 0; dx < 7; dx++) {
      for (let dz = 0; dz < 5; dz++) {
        for (let y = 60; y <= 64; y++) {
          blocks.set(key(dx, y, dz), { name: y === 64 ? "grass_block" : "dirt", boundingBox: "block" });
        }
      }
    }
    blocks.set(key(2, 65, 2), { name: "dirt", boundingBox: "block" });
    blocks.set(key(3, 65, 2), { name: "stone", boundingBox: "block" });
    blocks.delete(key(5, 64, 3)); // 1 hollow depression below grade

    const fake = fakeBot();
    (fake.bot as unknown as { blockAt: (p: Vec3) => unknown }).blockAt = (p: Vec3) => {
      const hit = blocks.get(key(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)));
      return hit
        ? { name: hit.name, boundingBox: hit.boundingBox, position: p.floored() }
        : { name: "air", boundingBox: "empty", position: p.floored() };
    };

    const grade = computeSiteGradePlan(fake.bot, new Vec3(0, 64, 0), 7, 5);
    expect(grade.targetY).toBe(64);
    expect(grade.cuts).toHaveLength(2);
    expect(grade.fills.some((f) => f.equals(new Vec3(5, 64, 3)))).toBe(true);

    // Parametric 2-room household plan (`7x5`, `wallHeight = 3`)
    const house = planMultiRoomBuilding({
      origin: new Vec3(0, 64, 0),
      width: 7,
      length: 5,
      wallHeight: 3,
      role: "household",
      ownerName: "Origin",
    });

    const materials = () => constructBuilding.materials!(fake.ctx, "pos:0,64,0");
    expect(materials()).toEqual([{ item: "log", count: house.placements.filter(p => p.role === "framing").length }]);

    // Verify 3-high walls, interior partition doorway at x=3, hinged door, window shutters, bed, hearth, cellar storage & pot
    const roles = new Set(house.placements.map((p) => p.role));
    for (const r of ["masonry", "framing", "wall", "roof", "door", "shutter", "light", "hearth", "bed", "insulation", "storage", "pot", "banner", "sign"] as const) {
      expect(roles.has(r)).toBe(true);
    }
    // Partition doorway at (3, 65..66, 2) must remain open so the bot walks freely between Room A and Room B!
    expect(house.placements.some((p) => p.pos.equals(new Vec3(3, 65, 2)))).toBe(false);
    expect(house.placements.some((p) => p.pos.equals(new Vec3(3, 66, 2)))).toBe(false);

    // Simulate a completed house, then blow a 3-block creeper breach in the front masonry wall:
    for (const p of house.placements) {
      const sampleBlock =
        p.role === "door"
          ? "oak_door"
          : p.role === "shutter"
            ? "oak_trapdoor"
            : p.role === "light"
              ? "lantern"
              : p.role === "insulation"
                ? "white_carpet"
                : p.role === "hearth"
                  ? "furnace"
                  : p.role === "bed"
                    ? "white_bed"
                    : p.role === "storage"
                      ? "barrel"
                      : p.role === "pot"
                        ? "decorated_pot"
                        : p.role === "banner"
                          ? "white_banner"
                          : p.role === "sign"
                            ? "oak_sign"
                            : "bricks";
      blocks.set(key(p.pos.x, p.pos.y, p.pos.z), {
        name: sampleBlock,
        boundingBox: sampleBlock === "bricks" ? "block" : "empty",
      });
    }
    expect(diffBuildingPlan(fake.bot, house)).toHaveLength(0);
    expect(materials()).toEqual([]);

    // Creeper blasts 2 wall blocks + 1 shutter: `diffBuildingPlan` pinpoints the exact 3 missing placements!
    blocks.delete(key(4, 65, 0));
    blocks.delete(key(4, 66, 0));
    blocks.delete(key(5, 66, 0));
    const breachDiff = diffBuildingPlan(fake.bot, house);
    expect(breachDiff).toHaveLength(3);
  });

  it("enforces Chebyshev <= 4 farmland hydration, crop ripeness, pasture diffing, and capital rationing on seeds & herds", async () => {
    const blocks = new Map<string, { name: string; boundingBox: "block" | "empty"; age?: number }>();
    const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
    blocks.set(key(10, 64, 10), { name: "water", boundingBox: "empty" });

    const fake = fakeBot({ items: [item("potato", 8), item("stone_sword", 1)] });
    (fake.bot as unknown as { blockAt: (p: Vec3) => unknown }).blockAt = (p: Vec3) => {
      const hit = blocks.get(key(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)));
      return hit
        ? {
            name: hit.name,
            boundingBox: hit.boundingBox,
            position: p.floored(),
            getProperties: () => (hit.age !== undefined ? { age: hit.age } : {}),
          }
        : { name: "air", boundingBox: "empty", position: p.floored(), getProperties: () => ({}) };
    };

    // Hydration: Chebyshev distance 4 is hydrated; distance 5 is dry!
    expect(isHydratedSoilAt(fake.bot, new Vec3(14, 64, 14))).toBe(true);
    expect(isHydratedSoilAt(fake.bot, new Vec3(15, 64, 10))).toBe(false);

    // Crop maturity: wheat age 6 is immature, age 7 is ripe!
    blocks.set(key(11, 65, 10), { name: "wheat", boundingBox: "empty", age: 6 });
    blocks.set(key(12, 65, 10), { name: "wheat", boundingBox: "empty", age: 7 });
    expect(isMatureCropBlock(fake.bot.blockAt(new Vec3(11, 65, 10)))).toBe(false);
    expect(isMatureCropBlock(fake.bot.blockAt(new Vec3(12, 65, 10)))).toBe(true);

    // Pasture enclosure diffing + DelayedSiteStore Stage 3 kinds
    const pasture = planPastureEnclosure(new Vec3(0, 64, 0), 5, 5);
    expect(diffPastureEnclosure(fake.bot, pasture)).toHaveLength(16);
    expect(pasture.tiles.filter((t) => t.kind === "gate")).toHaveLength(1);

    const store = createDelayedSiteStore();
    store.register({ kind: "crop_field", x: 10, y: 64, z: 10, builtAt: 1000, lastCheckedAt: 1000 });
    store.register({ kind: "pasture", x: 2, y: 65, z: 2, owner: "Origin", builtAt: 1000, lastCheckedAt: 1000 });
    store.register({ kind: "woodlot", x: 18, y: 65, z: 10, communal: true, builtAt: 1000, lastCheckedAt: 1000 });
    expect(store.list().map((s) => s.kind)).toEqual(["crop_field", "pasture", "woodlot"]);

    // Capital rationing 1: `eat` spares the last 8 seed potatoes when hungry (`food = 12`), eating them ONLY if starving (`food = 4`)!
    const gut = createGut({ innate: [] });
    fake.ctx.gut = gut;
    fake.ctx.capitalReserve = defaultCapitalReserve;
    setKnownBadFoods(fake.bot, gut.knowsBad);
    const state = fake.state as typeof fake.state & {
      registry: { foodsByName: Record<string, { foodPoints: number; saturation: number }> };
    };
    state.registry.foodsByName = { ...state.registry.foodsByName, potato: { foodPoints: 1, saturation: 0.6 } };
    state.food = 12;
    expect(eat.canRun(fake.ctx)).toBe(false);

    // Give 1 extra potato above the 8-tuber seed reserve (`9` total) -> now `eat` CAN eat the 1 surplus tuber!
    fake.setItems([item("potato", 9)] as FakeItem[]);
    expect(eat.canRun(fake.ctx)).toBe(true);

    // Back to 8 seed potatoes, but genuinely starving (`food = 4 <= 6`) -> emergency override allows survival bite!
    fake.setItems([item("potato", 8)] as FakeItem[]);
    state.food = 4;
    expect(eat.canRun(fake.ctx)).toBe(true);

    // Capital rationing 2: `attack` refuses to slaughter sheep when local herd <= 4 (protecting breeding stock),
    // and permits culling only when herd > 4!
    const makeSheep = (id: number, x: number) => ({
      id,
      name: "sheep",
      type: "animal",
      position: new Vec3(x, 63, 0),
      height: 1.3,
      isValid: true,
    });
    (fake.bot as unknown as { entities: Record<number, unknown> }).entities = {
      10: makeSheep(10, 2),
      11: makeSheep(11, 3),
      12: makeSheep(12, 4),
      13: makeSheep(13, 5),
    };
    fake.ctx.isProtectedLivestock = (e) => isProtectedBreedingAnimal(fake.bot, e);
    expect(isProtectedBreedingAnimal(fake.bot, fake.bot.entities[10]!)).toBe(true);
    expect(attack.canRun(fake.ctx, "entity:10")).toBe(false);

    // Add a 5th adult sheep (`herd = 5 > 4`) -> surplus culling unlocked!
    (fake.bot as unknown as { entities: Record<number, unknown> }).entities[14] = makeSheep(14, 3);
    expect(isProtectedBreedingAnimal(fake.bot, fake.bot.entities[14]!)).toBe(false);
    expect(attack.canRun(fake.ctx, "entity:14")).toBe(true);
    void never;
  });

  it("enforces exogram property norms, displaced protest speech, trade refusal, and restitution trust recovery", () => {
    const fake = fakeBot();
    const signs = new Map<string, string>();
    (fake.bot as unknown as { blockAt: (p: Vec3) => unknown }).blockAt = (p: Vec3) => {
      const k = `${Math.floor(p.x)},${Math.floor(p.y)},${Math.floor(p.z)}`;
      const text = signs.get(k);
      if (text !== undefined) {
        return {
          name: "oak_sign",
          boundingBox: "empty",
          position: p.floored(),
          getSignText: () => [text, ""] as [string, string],
        };
      }
      return { name: "air", boundingBox: "empty", position: p.floored() };
    };

    // Place private household sign near `(0, 65, 0)` and communal granary sign near `(20, 65, 0)`
    signs.set("1,65,0", "origin house\norigin chest\nprivate store");
    signs.set("21,65,0", "village granary\nshared chest\nseed reserve");

    expect(classifyPropertyAt(fake.bot, new Vec3(0, 65, 0))).toEqual({
      kind: "private",
      owner: "origin",
      label: "origin house origin chest private store",
    });
    expect(classifyPropertyAt(fake.bot, new Vec3(20, 65, 0))).toMatchObject({
      kind: "communal",
    });

    const bonds = createBondStore();
    const now = 10_000;
    // Taking from communal village granary is NOT a violation:
    expect(
      evaluatePropertyNormAct(fake.bot, bonds, {
        actor: "Kin",
        action: "take_container",
        pos: new Vec3(20, 65, 0),
        item: "wheat",
      }, now).violated,
    ).toBe(false);

    // Owner taking from their own private chest is NOT a violation:
    expect(
      evaluatePropertyNormAct(fake.bot, bonds, {
        actor: "Origin",
        action: "take_container",
        pos: new Vec3(0, 65, 0),
        item: "wheat",
      }, now).violated,
    ).toBe(false);

    // Peer `Kin` taking from `Origin`'s private chest triggers rule violation + spoken protest!
    bonds.observeCoPresence("Kin", 120, { atHearth: true, now });
    const trustBefore = bonds.trustOf("Kin", now);
    const audit = evaluatePropertyNormAct(
      fake.bot,
      bonds,
      { actor: "Kin", action: "take_container", pos: new Vec3(0, 65, 0), item: "wheat" },
      now + 1000,
    );
    expect(audit).toEqual({
      violated: true,
      owner: "origin",
      protestUtterances: ["kin broke rule", "return wheat"],
    });
    expect(bonds.trustOf("Kin", now + 1000)).toBeLessThan(trustBefore);
    expect(hasCleanNormStanding(bonds, "Kin")).toBe(false);

    // Wernicke comprehends both protest utterances (`"kin broke rule"` & `"return wheat"`)!
    const lex = createGroundedLexicon();
    lex.record(["wheat"], "wheat", now, 1.0);
    expect(parseReputationVerdict(["kin", "broke", "rule"])).toEqual({
      subjectPeer: "kin",
      verdict: "broke_rule",
    });
    const [frameVerdict] = comprehendUtterances({
      utterances: [{ speaker: "Origin", text: "kin broke rule", pointingAt: null, pointingAtKind: null, speakerTrust: 0.75, at: now + 1100 }],
      lexicon: lex,
      now: now + 1100,
    });
    expect(frameVerdict?.reputationVerdict).toBe("broke_rule");
    expect(frameVerdict?.subjectPeer).toBe("kin");

    const [frameReturn] = comprehendUtterances({
      utterances: [{ speaker: "Origin", text: "return wheat", pointingAt: null, pointingAtKind: null, speakerTrust: 0.75, at: now + 1200 }],
      lexicon: lex,
      now: now + 1200,
    });
    expect(frameReturn?.speechAct).toBe("request");
    expect(frameReturn?.referent).toBe("wheat");

    // Ordinary trade with unrepentant violator `Kin` is refused:
    const candidateOffer = {
      partnerName: "Kin",
      giveItem: "bricks",
      giveCount: 4,
      wantItem: "wool",
      trustedCredit: false,
      netGain: 0.4,
    };
    expect(selectStage3ExchangeCandidate(candidateOffer, bonds)).toBeNull();

    // Restitution (`Kin` returns `wheat` via `exchange`) clears obligation and restores norm standing & trust!
    const trustBroken = bonds.trustOf("Kin", now + 1000);
    const fulfilled = bonds.fulfillRestitution("Kin", "wheat", now + 2000);
    expect(fulfilled).not.toBeNull();
    expect(hasCleanNormStanding(bonds, "Kin")).toBe(true);
    expect(bonds.trustOf("Kin", now + 2000)).toBeGreaterThan(trustBroken);
    expect(selectStage3ExchangeCandidate(candidateOffer, bonds)).toEqual(candidateOffer);
  });
});

it("displaces water without trying to mine it and stops on cancellation during equip or aim", async () => {
  for (const cancel of [null, "equip", "aim"]) {
    const fake = fakeBot({ blocks: { "2,62,0": "water" }, items: [item("oak_planks", 1)] });
    const stop = new AbortController();
    if (cancel === "equip") fake.bot.equip = async () => { stop.abort(); };
    if (cancel === "aim") fake.bot.lookAt = async () => { stop.abort(); };
    const result = await constructBuilding.run(fake.ctx, "pos:2,62,0", stop.signal);
    expect(result.status).toBe(cancel ? "interrupted" : "done");
    expect(fake.bot.blockAt(new Vec3(2, 62, 0))?.name).toBe(cancel ? "water" : "oak_planks");
  }
});
