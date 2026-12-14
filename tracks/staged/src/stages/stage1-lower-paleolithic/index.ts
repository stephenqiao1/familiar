import {
  attack,
  craftItem,
  depositItems,
  equipGear,
  forage,
  gatherAtHearth,
  harvest,
  placeFixture,
  returnToBase,
  shareFood,
  smelt,
  takeItems,
  tinker,
} from "@familiar/minecraft";
import type { StageDefinition } from "../types.js";
import { buildShelter } from "./shelter.js";

export { buildShelter } from "./shelter.js";

export const STAGE1_LOWER_PALEOLITHIC: StageDefinition = {
  stage: 1,
  slug: "stage1-lower-paleolithic",
  era: "Stage 1: Lower/Middle Paleolithic — Composite Tools, Fire, Central-Place Foraging & Alloparental Care",
  summary:
    "Zero-knowledge 2x2/3x3 tool tinkering, fire kindling & thermal discovery, wild spoor/sound tracking, central-place chest banking, hearth bonding, mirror imitation, and natural-terrain shelter.",
  status: "complete",
  stageSkills: [
    returnToBase,
    attack,
    harvest,
    forage,
    tinker,
    craftItem,
    placeFixture,
    smelt,
    equipGear,
    depositItems,
    takeItems,
    gatherAtHearth,
    shareFood,
    buildShelter,
  ],
  stagedLunarFusion: false,
};
