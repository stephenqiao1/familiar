import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { Vec3 } from "vec3";
import type { Base } from "./base.js";

export const DEFAULT_BASE_FILE = "data/base.json";
export const baseFileFor = (botName: string) => `data/${botName}/base.json`;

type Point = { x: number; y: number; z: number };

/** The saved base, or null if there is none (or it is unreadable). */
export async function loadBase(file = DEFAULT_BASE_FILE): Promise<Base | null> {
  try {
    const raw = JSON.parse(await readFile(file, "utf8")) as { camp?: Point | null; chest?: Point | null; bed?: Point | null } | null;
    if (!raw || typeof raw !== "object" || (!("camp" in raw) && !("chest" in raw) && !("bed" in raw))) return null;
    if (raw.chest !== undefined && raw.chest !== null && !isPoint(raw.chest)) return null;
    if (raw.bed !== undefined && raw.bed !== null && !isPoint(raw.bed)) return null;
    if (raw.camp !== undefined && raw.camp !== null && !isPoint(raw.camp)) return null;
    return {
      ...(raw.camp ? { camp: toVec3(raw.camp) } : {}),
      chest: raw.chest ? toVec3(raw.chest) : null,
      bed: raw.bed ? toVec3(raw.bed) : null,
    };
  } catch {
    return null;
  }
}

export async function saveBase(base: Base, file = DEFAULT_BASE_FILE): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  const plain = {
    ...(base.camp ? { camp: toPoint(base.camp) } : {}),
    chest: base.chest ? toPoint(base.chest) : null,
    bed: base.bed ? toPoint(base.bed) : null,
  };
  await writeFile(file, JSON.stringify(plain, null, 2) + "\n");
}

function isPoint(p: unknown): p is Point {
  const o = p as Partial<Point> | undefined;
  return typeof o?.x === "number" && typeof o.y === "number" && typeof o.z === "number";
}

const toVec3 = (p: Point) => new Vec3(p.x, p.y, p.z);
const toPoint = (v: Vec3): Point => ({ x: v.x, y: v.y, z: v.z });

/**
 * Reads `bed` coordinates already claimed in sibling `data/<otherBot>/base.json` files
 * so multiple AI agents sharing a camp do not claim two halves of the same single bed.
 */
export async function loadPeerClaimedBeds(ownFile: string): Promise<Vec3[]> {
  if (basename(ownFile) !== "base.json") return [];
  const ownResolved = resolve(ownFile);
  const dataRoot = dirname(dirname(ownResolved));
  try {
    const entries = await readdir(dataRoot, { withFileTypes: true });
    const beds: Vec3[] = [];
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
      const peerFile = join(dataRoot, entry.name, "base.json");
      if (resolve(peerFile) === ownResolved) continue;
      const peerBase = await loadBase(peerFile);
      if (peerBase?.bed) beds.push(peerBase.bed);
    }
    return beds;
  } catch {
    return [];
  }
}
