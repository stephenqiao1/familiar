// Pure-Node zero-dependency Minecraft Client `.jar` Texture Reader.
// Reads the ZIP Central Directory once (using <2 MB RAM) and extracts official Mojang
// `assets/minecraft/textures/**/*.png` entries on demand via `node:zlib.inflateRawSync`.
// Falls back cleanly (`available: false`) if Minecraft Java Edition is not installed locally
// or when running inside restricted CI sandboxes.

import { closeSync, existsSync, openSync, readdirSync, readSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { inflateRawSync } from "node:zlib";

export interface ZipEntryMeta {
  method: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

export interface MinecraftAssetStore {
  readonly available: boolean;
  readonly version: string | null;
  readonly jarPath: string | null;
  readTexture(relTexturePath: string): Buffer | null;
  listEntries(prefix: string): string[];
  close(): void;
}

const EOCD_SIG = 0x06054b50;
const CEN_SIG = 0x02014b50;
const LOC_SIG = 0x04034b50;

/** Parses the ZIP Central Directory from a tail buffer + central directory buffer or full buffer. */
export function parseCentralDirectoryBuffer(
  cdBuf: Buffer,
  entryFilter?: (name: string) => boolean,
): Map<string, ZipEntryMeta> {
  const entries = new Map<string, ZipEntryMeta>();
  let offset = 0;
  while (offset + 46 <= cdBuf.length) {
    const sig = cdBuf.readUInt32LE(offset);
    if (sig !== CEN_SIG) break;

    const method = cdBuf.readUInt16LE(offset + 10);
    const compressedSize = cdBuf.readUInt32LE(offset + 20);
    const uncompressedSize = cdBuf.readUInt32LE(offset + 24);
    const nameLen = cdBuf.readUInt16LE(offset + 28);
    const extraLen = cdBuf.readUInt16LE(offset + 30);
    const commentLen = cdBuf.readUInt16LE(offset + 32);
    const localHeaderOffset = cdBuf.readUInt32LE(offset + 42);

    const nameStart = offset + 46;
    const nameEnd = nameStart + nameLen;
    if (nameEnd > cdBuf.length) break;

    const name = cdBuf.subarray(nameStart, nameEnd).toString("utf8");
    if (!entryFilter || entryFilter(name)) {
      entries.set(name, {
        method,
        compressedSize,
        uncompressedSize,
        localHeaderOffset,
      });
    }

    offset = nameEnd + extraLen + commentLen;
  }
  return entries;
}

function findEocdOffset(tailBuf: Buffer): number {
  for (let i = tailBuf.length - 22; i >= 0; i--) {
    if (tailBuf.readUInt32LE(i) === EOCD_SIG) {
      return i;
    }
  }
  return -1;
}

function isAllowedTextureEntry(entryName: string): boolean {
  return (
    entryName.startsWith("assets/minecraft/textures/") &&
    (entryName.endsWith(".png") || entryName.endsWith(".png.mcmeta"))
  );
}

function normalizeTextureEntryPath(relTexturePath: string): string | null {
  const cleaned = relTexturePath.replace(/^\/+/, "").replace(/\\/g, "/");
  if (!cleaned || cleaned.includes("..")) return null;
  const full = cleaned.startsWith("assets/minecraft/textures/")
    ? cleaned
    : `assets/minecraft/textures/${cleaned}`;
  return isAllowedTextureEntry(full) ? full : null;
}

function decodeLocalEntry(localAndDataBuf: Buffer, meta: ZipEntryMeta): Buffer | null {
  if (localAndDataBuf.length < 30 || localAndDataBuf.readUInt32LE(0) !== LOC_SIG) return null;
  const fileNameLen = localAndDataBuf.readUInt16LE(26);
  const extraLen = localAndDataBuf.readUInt16LE(28);
  const dataStart = 30 + fileNameLen + extraLen;
  const dataEnd = dataStart + meta.compressedSize;
  if (dataEnd > localAndDataBuf.length) return null;
  const rawSlice = localAndDataBuf.subarray(dataStart, dataEnd);
  if (meta.method === 0) return Buffer.from(rawSlice);
  if (meta.method === 8) return inflateRawSync(rawSlice);
  return null;
}

/** Creates an in-memory `MinecraftAssetStore` from a raw ZIP `Buffer` (ideal for sandboxed unit tests). */
export function createAssetStoreFromZipBuffer(zipBuf: Buffer, version = "1.21.11-buffer"): MinecraftAssetStore {
  const tailStart = Math.max(0, zipBuf.length - 65557);
  const tail = zipBuf.subarray(tailStart);
  const eocdRel = findEocdOffset(tail);
  if (eocdRel < 0) {
    return createEmptyAssetStore();
  }
  const eocdAbs = tailStart + eocdRel;
  const cdSize = zipBuf.readUInt32LE(eocdAbs + 12);
  const cdOffset = zipBuf.readUInt32LE(eocdAbs + 16);
  const entries = parseCentralDirectoryBuffer(
    zipBuf.subarray(cdOffset, cdOffset + cdSize),
    isAllowedTextureEntry,
  );
  const cache = new Map<string, Buffer>();

  return {
    available: entries.size > 0,
    version: entries.size > 0 ? version : null,
    jarPath: null,
    readTexture(relTexturePath: string): Buffer | null {
      const full = normalizeTextureEntryPath(relTexturePath);
      if (!full) return null;
      const hit = cache.get(full);
      if (hit) return hit;
      const meta = entries.get(full);
      if (!meta) return null;
      const slice = zipBuf.subarray(meta.localHeaderOffset, meta.localHeaderOffset + 30 + 512 + meta.compressedSize);
      const out = decodeLocalEntry(slice, meta);
      if (out) cache.set(full, out);
      return out;
    },
    listEntries(prefix: string): string[] {
      const fullPrefix = prefix.startsWith("assets/") ? prefix : `assets/minecraft/textures/${prefix.replace(/^\/+/, "")}`;
      const res: string[] = [];
      for (const k of entries.keys()) {
        if (k.startsWith(fullPrefix)) res.push(k);
      }
      return res.sort();
    },
    close() {
      cache.clear();
    },
  };
}

export function createEmptyAssetStore(): MinecraftAssetStore {
  return {
    available: false,
    version: null,
    jarPath: null,
    readTexture: () => null,
    listEntries: () => [],
    close: () => {},
  };
}

/** Auto-discovers an installed Minecraft `1.21.x` client `.jar` on macOS, Linux, or Windows. */
export function discoverMinecraftJarPath(explicitPath?: string | null): string | null {
  if (explicitPath === "") return null;
  const envJar = explicitPath ?? process.env.MINECRAFT_JAR;
  if (envJar) {
    try {
      if (existsSync(envJar) && statSync(envJar).isFile()) return envJar;
    } catch {
      return null;
    }
  }

  const home = homedir();
  const versionsRoots = [
    join(home, "Library/Application Support/minecraft/versions"),
    join(home, ".minecraft/versions"),
    ...(process.env.APPDATA ? [join(process.env.APPDATA, ".minecraft/versions")] : []),
  ];

  // Prefer exact 1.21.11 first, then other 1.21.x versions in descending lexical order
  for (const root of versionsRoots) {
    try {
      if (!existsSync(root)) continue;
      const preferred = join(root, "1.21.11", "1.21.11.jar");
      if (existsSync(preferred) && statSync(preferred).isFile()) {
        return preferred;
      }
      const dirs = readdirSync(root)
        .filter((d) => d.startsWith("1.21"))
        .sort()
        .reverse();
      for (const d of dirs) {
        const jar = join(root, d, `${d}.jar`);
        if (existsSync(jar) && statSync(jar).isFile()) return jar;
      }
    } catch {
      // Ignore permission / sandbox EPERM errors outside workspace
    }
  }
  return null;
}

/** Opens a Minecraft `.jar` file descriptor and serves textures on demand with an LRU/Map cache. */
export function openMinecraftJarAssetStore(explicitJarPath?: string | null): MinecraftAssetStore {
  const jarPath = discoverMinecraftJarPath(explicitJarPath);
  if (!jarPath) return createEmptyAssetStore();

  let fd: number | null = null;
  try {
    const size = statSync(jarPath).size;
    if (size < 22) return createEmptyAssetStore();
    fd = openSync(jarPath, "r");

    const tailLen = Math.min(size, 65557);
    const tailBuf = Buffer.allocUnsafe(tailLen);
    readSync(fd, tailBuf, 0, tailLen, size - tailLen);

    const eocdRel = findEocdOffset(tailBuf);
    if (eocdRel < 0) {
      closeSync(fd);
      return createEmptyAssetStore();
    }
    const cdSize = tailBuf.readUInt32LE(eocdRel + 12);
    const cdOffset = tailBuf.readUInt32LE(eocdRel + 16);

    const cdBuf = Buffer.allocUnsafe(cdSize);
    readSync(fd, cdBuf, 0, cdSize, cdOffset);

    const entries = parseCentralDirectoryBuffer(cdBuf, isAllowedTextureEntry);
    if (entries.size === 0) {
      closeSync(fd);
      return createEmptyAssetStore();
    }

    const version = basename(jarPath, ".jar");
    const cache = new Map<string, Buffer>();
    let closed = false;

    return {
      available: true,
      version,
      jarPath,
      readTexture(relTexturePath: string): Buffer | null {
        if (closed || fd === null) return null;
        const full = normalizeTextureEntryPath(relTexturePath);
        if (!full) return null;
        const cached = cache.get(full);
        if (cached) return cached;

        const meta = entries.get(full);
        if (!meta) return null;

        try {
          const readLen = Math.min(size - meta.localHeaderOffset, 30 + 300 + meta.compressedSize);
          const chunk = Buffer.allocUnsafe(readLen);
          readSync(fd, chunk, 0, readLen, meta.localHeaderOffset);
          const decoded = decodeLocalEntry(chunk, meta);
          if (decoded) {
            if (cache.size > 512) cache.clear();
            cache.set(full, decoded);
          }
          return decoded;
        } catch {
          return null;
        }
      },
      listEntries(prefix: string): string[] {
        const fullPrefix = prefix.startsWith("assets/")
          ? prefix
          : `assets/minecraft/textures/${prefix.replace(/^\/+/, "")}`;
        const res: string[] = [];
        for (const k of entries.keys()) {
          if (k.startsWith(fullPrefix)) res.push(k);
        }
        return res.sort();
      },
      close() {
        if (!closed && fd !== null) {
          closed = true;
          cache.clear();
          try {
            closeSync(fd);
          } catch {}
        }
      },
    };
  } catch {
    if (fd !== null) {
      try {
        closeSync(fd);
      } catch {}
    }
    return createEmptyAssetStore();
  }
}
