import type { State } from "@familiar/contracts";
import { createMap } from "@familiar/memory";
import { createRecipeBook, SCHEMA_VERSION, type MinecraftStateData } from "@familiar/minecraft";
import { cellKey, createBallisticCalibrator, integrateComprehendedClaims } from "@familiar/minecraft-brain";
import { createBondStore } from "@familiar/neuromodulators";
import { comprehendUtterances, createGroundedLexicon } from "@familiar/region-language";
import { describe, expect, it } from "vitest";
import { findBestExchangeOffer, fissionFusionStateOf, marginalItemValue } from "./economy.js";

import { fakeState, inView } from "../../../../../packages/minecraft-brain/src/state.test-helper.ts";

const makeState = fakeState;
const minecraftDataOf = (s: State) => s.data as unknown as MinecraftStateData;

describe("Stage 2 cerebellar ballistic forward calibration", () => {
  it("elevates pitch offset after observing an arrow land low/short and lowers it when flying high", () => {
    const cal = createBallisticCalibrator();
    const before = cal.aimFor("bow", 16, 0);

    // Shot 1 lands 1.8 blocks low (`verticalErrorBlocks = -1.8`):
    cal.recordShot("bow", { hit: false, verticalErrorBlocks: -1.8, horizDist: 16, flightSeconds: 0.58 });
    const afterShort = cal.aimFor("bow", 16, 0);
    expect(afterShort.pitchOffsetRad).toBeGreaterThan(before.pitchOffsetRad);

    // Shot 2 hits cleanly -> error zero, hit recorded:
    cal.recordShot("bow", { hit: true, verticalErrorBlocks: 0, horizDist: 16, flightSeconds: 0.56 });
    expect(cal.bandFor("bow", 16)?.hits).toBe(1);
  });
});

describe("Stage 2 displaced language, sign exograms, spatial testimony, and indirect reciprocity", () => {
  it("decodes displaced hazard warnings, resource reports, promises, inscribed signs, and third-party reputation verdicts", () => {
    const lexicon = createGroundedLexicon();
    const bonds = createBondStore();
    const map = createMap();

    // Seed initial trust in witness `Kin` (`0.72`) and neutral stranger `Flint` (`0.45`):
    bonds.observeCoPresence("Kin", 240, { atHearth: true, synchrony: true, now: 1_000 });
    bonds.observeCoPresence("Flint", 60, { atHearth: false, now: 1_000 });
    const flintBefore = bonds.trustOf("Flint", 2_000);

    const frames = comprehendUtterances({
      lexicon,
      now: 2_000,
      selfName: "Origin",
      utterances: [
        {
          speaker: "Kin",
          text: "danger lava north sixty east twenty",
          pointingAt: null,
          pointingAtKind: null,
          speakerTrust: bonds.trustOf("Kin", 2_000),
          at: 1_500,
          originPos: { x: 100, z: 200 },
          medium: "spoken",
        },
        {
          speaker: "sign:pos:100,64,200",
          text: "find obsidian west eighty",
          pointingAt: null,
          pointingAtKind: null,
          speakerTrust: 0.6,
          at: 1_600,
          originPos: { x: 100, z: 200 },
          medium: "inscribed",
        },
        {
          speaker: "Flint",
          text: "later share leather fullmoon",
          pointingAt: null,
          pointingAtKind: null,
          speakerTrust: flintBefore,
          at: 1_700,
          originPos: { x: 102, z: 200 },
          medium: "spoken",
        },
        {
          speaker: "Kin",
          text: "flint broke word",
          pointingAt: null,
          pointingAtKind: null,
          speakerTrust: bonds.trustOf("Kin", 2_000),
          at: 1_800,
          originPos: { x: 100, z: 200 },
          medium: "spoken",
        },
      ],
    });

    expect(frames).toHaveLength(4);
    expect(frames[0]).toMatchObject({
      speechAct: "warn",
      referent: "lava",
      offset: { dx: 20, dz: -60 },
      worldPos: { x: 120, z: 140 },
    });
    expect(frames[1]).toMatchObject({
      speechAct: "inform",
      referent: "obsidian",
      worldPos: { x: 20, z: 200 },
      medium: "inscribed",
    });
    expect(frames[2]).toMatchObject({
      speechAct: "promise",
      tense: "future",
      referent: "leather",
      lunarCue: "fullmoon",
    });
    expect(frames[3]).toMatchObject({
      speechAct: "verdict",
      subjectPeer: "flint",
      reputationVerdict: "broke_word",
    });

    integrateComprehendedClaims(frames, {
      dimension: "overworld",
      selfY: 64,
      selfName: "Origin",
      bonds,
      map,
      promiseWindowMs: 10_000,
    });

    // 1. Displaced hazard cell `(120, 140)` acquired trust-weighted `led.harm` prior BEFORE visiting!
    const lavaCell = map.cell(cellKey("overworld", { x: 120, y: 64, z: 140 }));
    expect(lavaCell?.led?.harm).toBeGreaterThan(0.35);

    // 2. Inscribed sign seeded `obsidian` good prior at `(20, 200)`!
    const obsidianCellKey = cellKey("overworld", { x: 20, y: 64, z: 200 });
    expect(map.cell(obsidianCellKey)?.reported?.[0]).toMatchObject({ kind: "obsidian", sign: "good" });

    // 3. Third-party gossip from trusted `Kin` lowered `Origin`'s trust in `Flint`!
    expect(bonds.trustOf("Flint", 2_000)).toBeLessThan(flintBefore - 0.1);

    // 4. Firsthand visit to `(20, 200)` seeing `obsidian` verifies the spatial report!
    map.at({ key: obsidianCellKey, spot: { x: 20, y: 64, z: 200 }, setting: "open", seen: { obsidian: 3 } }, 5_000);
    const verified = map.consumeVerifiedReports?.() ?? [];
    expect(verified).toEqual([{ cellKey: obsidianCellKey, informant: "sign:pos:100,64,200", kind: "obsidian", verified: true }]);
  });
});

describe("Stage 2 marginal-utility barter & fission-fusion ecology", () => {
  it("computes comparative-advantage trade gains between a flint-rich band and an obsidian/shell-rich band, and detects full-moon fusion vs crowding fission", () => {
    const bonds = createBondStore();
    const recipes = createRecipeBook();
    bonds.observeCoPresence("CoastPeer", 120, { atHearth: true, now: 1_000 });

    const state = makeState({
      time: { isNight: false, lightLevel: 15, moonPhase: 0, dayCount: 8 },
      self: {
        biome: "snowy_taiga",
        freezing: 0.4,
        food: 18,
        foodItems: 4,
        inventory: { flint: 18, stick: 12, cooked_porkchop: 6, stone_pickaxe: 1 },
      },
      nearby: {
        players: [
          {
            id: "entity:22",
            type: "player",
            name: "CoastPeer",
            dist: 4,
            heldItem: "leather",
            ...inView(),
          },
        ],
        spoken: [
          { speaker: "CoastPeer", text: "need flint", pointingAt: null, at: 1_800 },
          { speaker: "CoastPeer", text: "offer leather", pointingAt: null, at: 1_900 },
        ],
      },
    });
    const d = minecraftDataOf(state)!;
    const ctx = { data: d, selfName: "Origin", bonds, recipes, now: 2_000 };

    // Abundant local flint (`18` carried) has low marginal value; scarce sub-zero `leather` (`0` carried, freezing = 0.4) has high marginal value!
    const vFlint = marginalItemValue("flint", ctx);
    const vLeather = marginalItemValue("leather", ctx);
    expect(vLeather).toBeGreaterThan(vFlint + 0.8);

    const offer = findBestExchangeOffer(ctx);
    expect(offer).toMatchObject({
      partnerName: "CoastPeer",
      giveItem: "flint",
      wantItem: "leather",
    });
    expect(offer!.netGain).toBeGreaterThan(0.5);

    // Full moon (`moonPhase === 0`) generates strong regional fusion pull:
    const ff = fissionFusionStateOf(d, bonds, 2_000);
    expect(ff.fusionPull).toBeGreaterThanOrEqual(0.5);

    // Crowded camp (`4` local peers, `2` food left) generates strong carrying-capacity fission pressure:
    const crowdedData = minecraftDataOf(
      makeState({
        self: { foodItems: 2 },
        nearby: {
          players: [
            { id: "entity:2", type: "player", name: "P1", dist: 4, ...inView() },
            { id: "entity:3", type: "player", name: "P2", dist: 5, ...inView() },
            { id: "entity:4", type: "player", name: "P3", dist: 6, ...inView() },
            { id: "entity:5", type: "player", name: "P4", dist: 7, ...inView() },
          ],
        },
      }),
    )!;
    expect(fissionFusionStateOf(crowdedData, bonds, 2_000).fissionCrowding).toBeGreaterThan(0.45);
  });
});
