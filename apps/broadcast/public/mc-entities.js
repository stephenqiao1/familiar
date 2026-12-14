// Authentic UV-Mapped Minecraft 1.21.11 Player, Animal, Hostile & Held-Item Renderer.
// Packs official Mojang skins (`wide/{ari,kai,makena,noor,sunny,zuri,steve,alex,efe}.png`),
// livestock (`sheep` + `sheep_wool`, `temperate_cow`, `temperate_pig`, `temperate_chicken`),
// hostiles (`zombie`, `skeleton`, `creeper`), and `16x16` held tools/items onto a `512x512` RGBA sheet,
// with procedural fallback skins so characters always look crisp even before textures finish loading.

const SHEET_W = 512;
const SHEET_H = 512;

// Sheet regions `{ x, y, w, h, url }`
const SKIN_SLOTS = {
  ari: { x: 0, y: 0, w: 64, h: 64, url: "/api/mc-tex/entity/player/wide/ari.png", shirt: "#c25b3f", hair: "#4a2518", skin: "#d99b78", pants: "#3b4d6b" },
  kai: { x: 64, y: 0, w: 64, h: 64, url: "/api/mc-tex/entity/player/wide/kai.png", shirt: "#eab308", hair: "#27272a", skin: "#e0ab8b", pants: "#1e293b" },
  makena: { x: 128, y: 0, w: 64, h: 64, url: "/api/mc-tex/entity/player/wide/makena.png", shirt: "#d97706", hair: "#291d18", skin: "#6e432c", pants: "#334155" },
  noor: { x: 192, y: 0, w: 64, h: 64, url: "/api/mc-tex/entity/player/wide/noor.png", shirt: "#dc2626", hair: "#1c1917", skin: "#9c6644", pants: "#1f2937" },
  sunny: { x: 256, y: 0, w: 64, h: 64, url: "/api/mc-tex/entity/player/wide/sunny.png", shirt: "#16a34a", hair: "#292524", skin: "#b07d56", pants: "#1d4ed8" },
  zuri: { x: 320, y: 0, w: 64, h: 64, url: "/api/mc-tex/entity/player/wide/zuri.png", shirt: "#9333ea", hair: "#18181b", skin: "#5c3824", pants: "#374151" },
  steve: { x: 384, y: 0, w: 64, h: 64, url: "/api/mc-tex/entity/player/wide/steve.png", shirt: "#0ea5e9", hair: "#3f2a18", skin: "#c68c68", pants: "#3730a3" },
  alex: { x: 448, y: 0, w: 64, h: 64, url: "/api/mc-tex/entity/player/wide/alex.png", shirt: "#65a30d", hair: "#c26a27", skin: "#f0c4a8", pants: "#57412f" },

  efe: { x: 0, y: 64, w: 64, h: 64, url: "/api/mc-tex/entity/player/wide/efe.png", shirt: "#7c3aed", hair: "#5b21b6", skin: "#a1684a", pants: "#312e81" },
  zombie: { x: 64, y: 64, w: 64, h: 64, url: "/api/mc-tex/entity/zombie/zombie.png" },
  skeleton: { x: 128, y: 64, w: 64, h: 32, url: "/api/mc-tex/entity/skeleton/skeleton.png" },
  creeper: { x: 192, y: 64, w: 64, h: 32, url: "/api/mc-tex/entity/creeper/creeper.png" },
  sheep: { x: 256, y: 64, w: 64, h: 32, url: "/api/mc-tex/entity/sheep/sheep.png" },
  sheep_wool: { x: 320, y: 64, w: 64, h: 32, url: "/api/mc-tex/entity/sheep/sheep_wool.png" },
  cow: { x: 384, y: 64, w: 64, h: 32, url: "/api/mc-tex/entity/cow/temperate_cow.png" },
  pig: { x: 448, y: 64, w: 64, h: 32, url: "/api/mc-tex/entity/pig/temperate_pig.png" },

  chicken: { x: 0, y: 128, w: 64, h: 32, url: "/api/mc-tex/entity/chicken/temperate_chicken.png" },
};

const PLAYER_SKIN_KEYS = ["ari", "kai", "makena", "noor", "sunny", "zuri", "steve", "alex", "efe"];

const NAMED_SKIN_MAP = {
  origin: "ari",
  kin: "kai",
  mason: "makena",
  mariner: "noor",
  shepherd: "sunny",
  ada: "alex",
  leader: "efe",
  brave: "zuri",
  player: "steve",
};

// Held item 16x16 sprite slots at `y = 192..240` (`32` items per row across `512`px)
const ITEM_NAMES = [
  "wooden_pickaxe",
  "stone_pickaxe",
  "iron_pickaxe",
  "wooden_axe",
  "stone_axe",
  "iron_axe",
  "wooden_shovel",
  "stone_shovel",
  "wooden_hoe",
  "stone_hoe",
  "wooden_sword",
  "stone_sword",
  "iron_sword",
  "shears",
  "bow",
  "stick",
  "flint",
  "brick",
  "clay_ball",
  "wheat",
  "wheat_seeds",
  "carrot",
  "potato",
  "bread",
  "cooked_beef",
  "cooked_mutton",
  "beef",
  "mutton",
  "bucket",
  "water_bucket",
  "milk_bucket",
  "bone_meal",
];

const ITEM_SLOTS = new Map();
ITEM_NAMES.forEach((name, i) => {
  const col = i % 32;
  const row = Math.floor(i / 32);
  ITEM_SLOTS.set(name, { x: col * 16, y: 192 + row * 16, w: 16, h: 16 });
});

function pickPlayerSkinSlot(actorName = "") {
  const low = actorName.toLowerCase();
  if (NAMED_SKIN_MAP[low]) return SKIN_SLOTS[NAMED_SKIN_MAP[low]];
  let h = 0;
  for (let i = 0; i < low.length; i++) h = (h * 31 + low.charCodeAt(i)) | 0;
  return SKIN_SLOTS[PLAYER_SKIN_KEYS[Math.abs(h) % PLAYER_SKIN_KEYS.length]];
}

function loadImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function paintProceduralEntitySheet(ctx) {
  ctx.clearRect(0, 0, SHEET_W, SHEET_H);

  // Paint fallback 64x64 player skins in exact Mojang UV layout
  for (const key of PLAYER_SKIN_KEYS) {
    const s = SKIN_SLOTS[key];
    const ox = s.x;
    const oy = s.y;
    // Head (0,0, 8x8x8)
    ctx.fillStyle = s.skin;
    ctx.fillRect(ox + 0, oy + 0, 32, 16);
    ctx.fillStyle = s.hair;
    ctx.fillRect(ox + 8, oy + 0, 8, 8); // top hair
    ctx.fillRect(ox + 8, oy + 8, 8, 2); // bangs
    ctx.fillRect(ox + 0, oy + 8, 8, 5); // side hair
    ctx.fillRect(ox + 16, oy + 8, 8, 5);
    ctx.fillRect(ox + 24, oy + 8, 8, 6); // back hair
    // Eyes & mouth on front face (8..16, 8..16)
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(ox + 9, oy + 11, 2, 1);
    ctx.fillRect(ox + 13, oy + 11, 2, 1);
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(ox + 10, oy + 11, 1, 1);
    ctx.fillRect(ox + 13, oy + 11, 1, 1);
    ctx.fillStyle = "#8c4f3e";
    ctx.fillRect(ox + 11, oy + 14, 2, 1);

    // Body (16,16, 8x12x4)
    ctx.fillStyle = s.shirt;
    ctx.fillRect(ox + 16, oy + 16, 24, 16);
    // Right leg (0,16) & Left leg (16,48)
    ctx.fillStyle = s.pants;
    ctx.fillRect(ox + 0, oy + 16, 16, 16);
    ctx.fillRect(ox + 16, oy + 48, 16, 16);
    // Shoes
    ctx.fillStyle = "#262626";
    ctx.fillRect(ox + 0, oy + 30, 16, 2);
    ctx.fillRect(ox + 16, oy + 62, 16, 2);
    // Right arm (40,16) & Left arm (32,48)
    ctx.fillStyle = s.shirt;
    ctx.fillRect(ox + 40, oy + 16, 16, 10);
    ctx.fillRect(ox + 32, oy + 48, 16, 10);
    ctx.fillStyle = s.skin;
    ctx.fillRect(ox + 40, oy + 26, 16, 6);
    ctx.fillRect(ox + 32, oy + 58, 16, 6);
  }

  // Zombie (64,64)
  {
    const { x: ox, y: oy } = SKIN_SLOTS.zombie;
    ctx.fillStyle = "#4d7c43";
    ctx.fillRect(ox, oy, 64, 64);
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(ox + 9, oy + 11, 2, 2);
    ctx.fillRect(ox + 13, oy + 11, 2, 2);
    ctx.fillStyle = "#0ea5e9";
    ctx.fillRect(ox + 16, oy + 16, 24, 16);
    ctx.fillStyle = "#3730a3";
    ctx.fillRect(ox + 0, oy + 16, 16, 16);
  }

  // Skeleton (128,64)
  {
    const { x: ox, y: oy } = SKIN_SLOTS.skeleton;
    ctx.fillStyle = "#d4d4d8";
    ctx.fillRect(ox, oy, 64, 32);
    ctx.fillStyle = "#18181b";
    ctx.fillRect(ox + 9, oy + 11, 2, 2);
    ctx.fillRect(ox + 13, oy + 11, 2, 2);
    ctx.fillRect(ox + 10, oy + 14, 4, 1);
  }

  // Creeper (192,64)
  {
    const { x: ox, y: oy } = SKIN_SLOTS.creeper;
    ctx.fillStyle = "#4ade80";
    ctx.fillRect(ox, oy, 64, 32);
    ctx.fillStyle = "#14532d";
    ctx.fillRect(ox + 9, oy + 10, 2, 2);
    ctx.fillRect(ox + 13, oy + 10, 2, 2);
    ctx.fillRect(ox + 11, oy + 12, 2, 3);
    ctx.fillRect(ox + 10, oy + 13, 1, 3);
    ctx.fillRect(ox + 13, oy + 13, 1, 3);
  }

  // Sheep, Wool, Cow, Pig, Chicken
  ctx.fillStyle = "#e7d3c1";
  ctx.fillRect(SKIN_SLOTS.sheep.x, SKIN_SLOTS.sheep.y, 64, 32);
  ctx.fillStyle = "#f4f6f8";
  ctx.fillRect(SKIN_SLOTS.sheep_wool.x, SKIN_SLOTS.sheep_wool.y, 64, 32);
  ctx.fillStyle = "#4b3621";
  ctx.fillRect(SKIN_SLOTS.cow.x, SKIN_SLOTS.cow.y, 64, 32);
  ctx.fillStyle = "#e2e8f0";
  ctx.fillRect(SKIN_SLOTS.cow.x + 22, SKIN_SLOTS.cow.y + 8, 12, 12);
  ctx.fillStyle = "#f4a8b8";
  ctx.fillRect(SKIN_SLOTS.pig.x, SKIN_SLOTS.pig.y, 64, 32);
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(SKIN_SLOTS.chicken.x, SKIN_SLOTS.chicken.y, 64, 32);

  // Simple fallback tool/item icons
  for (const [name, slot] of ITEM_SLOTS.entries()) {
    const ox = slot.x;
    const oy = slot.y;
    if (name.includes("pickaxe") || name.includes("axe") || name.includes("hoe") || name.includes("shovel") || name.includes("sword")) {
      // Diagonal wooden handle
      ctx.fillStyle = "#7c5832";
      for (let i = 2; i < 12; i++) ctx.fillRect(ox + i, oy + 15 - i, 2, 2);
      ctx.fillStyle = name.startsWith("iron") ? "#e2e8f0" : name.startsWith("stone") ? "#94a3b8" : "#b4834b";
      ctx.fillRect(ox + 8, oy + 2, 6, 5);
    } else {
      ctx.fillStyle = name.includes("wheat") || name === "bread" ? "#eab308" : name.includes("brick") ? "#b45342" : "#cbd5e1";
      ctx.fillRect(ox + 4, oy + 4, 8, 8);
    }
  }
}

export function createEntityRenderer(gl) {
  const canvas = document.createElement("canvas");
  canvas.width = SHEET_W;
  canvas.height = SHEET_H;
  const ctx = canvas.getContext("2d");
  paintProceduralEntitySheet(ctx);

  const texture = gl.createTexture();
  const uploadSheet = () => {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };
  uploadSheet();

  // Load real Mojang 1.21.11 entity skins & held item icons asynchronously
  void (async () => {
    try {
      const res = await fetch("/api/mc-assets/status");
      if (!res.ok) return;
      const status = await res.json();
      if (!status.available) return;

      await Promise.all([
        ...Object.values(SKIN_SLOTS).map(async (slot) => {
          const img = await loadImage(slot.url);
          if (!img) return;
          ctx.clearRect(slot.x, slot.y, slot.w, slot.h);
          ctx.drawImage(img, 0, 0, slot.w, slot.h, slot.x, slot.y, slot.w, slot.h);
        }),
        ...[...ITEM_SLOTS.entries()].map(async ([name, slot]) => {
          const img = await loadImage(`/api/mc-tex/item/${name}.png`);
          if (!img) return;
          ctx.clearRect(slot.x, slot.y, 16, 16);
          ctx.drawImage(img, 0, 0, 16, 16, slot.x, slot.y, 16, 16);
        }),
      ]);
      uploadSheet();
    } catch {
      // Keep procedural skins
    }
  })();

  // Dynamic vertex array `[x, y, z, nx, ny, nz, u, v, shadeAo, emissive]` (10 floats/vert, matching world shader!)
  const verts = [];

  function pushVert(x, y, z, nx, ny, nz, u, v, shade, emissive) {
    verts.push(x, y, z, nx, ny, nz, u, v, shade, emissive);
  }

  /**
   * Emits a pivoted 3D Minecraft pixel box using Mojang's exact `ModelPart.Cube` `(u, v, dx, dy, dz)` UV map!
   * - `pivot`: `[px, py, pz]` in local character space (before `yaw` around character origin `(bx, by, bz)`)
   * - `offsetPx`: `[ox, oy, oz]` in model pixels (`1/16` m) relative to `pivot`
   * - `sizePx`: `[dx, dy, dz]` integer UV dimensions (`scale` optionally inflates outer Hat/Wool layers!)
   * - `rot`: `[pitchX, rollZ]` local joint rotation around `pivot`
   */
  function emitEntityBox({
    bx,
    by,
    bz,
    yaw,
    pivot,
    offsetPx,
    sizePx,
    rot = [0, 0],
    slot,
    uvOrigin,
    inflate = 0,
    emissive = 0,
  }) {
    const [dx, dy, dz] = sizePx;
    const x0 = offsetPx[0] / 16 - inflate;
    const y0 = offsetPx[1] / 16 - inflate;
    const z0 = offsetPx[2] / 16 - inflate;
    const x1 = (offsetPx[0] + dx) / 16 + inflate;
    const y1 = (offsetPx[1] + dy) / 16 + inflate;
    const z1 = (offsetPx[2] + dz) / 16 + inflate;

    const cp = Math.cos(rot[0]);
    const sp = Math.sin(rot[0]);
    const cr = Math.cos(rot[1] || 0);
    const sr = Math.sin(rot[1] || 0);
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);

    const xformPos = (lx, ly, lz) => {
      // 1. Roll around Z, then Pitch around X around `pivot`
      const rx = lx * cr - ly * sr;
      const ry0 = lx * sr + ly * cr;
      const ry = ry0 * cp - lz * sp;
      const rz = ry0 * sp + lz * cp;
      const cx = pivot[0] + rx;
      const cyLocal = pivot[1] + ry;
      const cz = pivot[2] + rz;
      // 2. Yaw around character root `(bx, by, bz)` (at yaw=0, -Z is forward, +X is character's left/right)
      return [bx + cx * cy + cz * sy, by + cyLocal, bz - cx * sy + cz * cy];
    };

    const xformNorm = (nx, ny, nz) => {
      const rx = nx * cr - ny * sr;
      const ry0 = nx * sr + ny * cr;
      const ry = ry0 * cp - nz * sp;
      const rz = ry0 * sp + nz * cp;
      return [rx * cy + rz * sy, ry, -rx * sy + rz * cy];
    };

    const [u, v] = uvOrigin;
    const eps = 0.04;
    const uvRect = (px0, py0, px1, py1) => {
      const s0 = px0 < px1 ? px0 + eps : px0 - eps;
      const s1 = px0 < px1 ? px1 - eps : px1 + eps;
      const t0 = py0 < py1 ? py0 + eps : py0 - eps;
      const t1 = py0 < py1 ? py1 - eps : py1 + eps;
      return [(slot.x + s0) / SHEET_W, (slot.y + t0) / SHEET_H, (slot.x + s1) / SHEET_W, (slot.y + t1) / SHEET_H];
    };

    // Mojang UV rects:
    // Front is `-Z`, Back is `+Z`, Right-side of character (`-X` when facing `-Z`? Wait: facing `-Z`, `+X` is viewer-left / char-left, `-X` is char-right!):
    // Let's check: standing at origin looking toward `(0, 0, -1)` with up `(0, 1, 0)`:
    // Right hand = `forward x up = (0, 0, -1) x (0, 1, 0) = (+1, 0, 0)`! So `+X` IS character's right side!
    const faces = [
      // +Y top: [u + dz, v] -> [u + dz + dx, v + dz]
      {
        n: [0, 1, 0],
        shade: 1.0,
        pts: [
          [x0, y1, z0],
          [x0, y1, z1],
          [x1, y1, z1],
          [x1, y1, z0],
        ],
        uv: uvRect(u + dz, v + dz, u + dz + dx, v),
      },
      // -Y bottom: [u + dz + dx, v] -> [u + dz + 2*dx, v + dz]
      {
        n: [0, -1, 0],
        shade: 0.55,
        pts: [
          [x0, y0, z1],
          [x0, y0, z0],
          [x1, y0, z0],
          [x1, y0, z1],
        ],
        uv: uvRect(u + dz + dx, v, u + dz + 2 * dx, v + dz),
      },
      // -Z front (face / chest!): [u + dz, v + dz] -> [u + dz + dx, v + dz + dy]
      {
        n: [0, 0, -1],
        shade: 0.9,
        pts: [
          [x1, y1, z0],
          [x1, y0, z0],
          [x0, y0, z0],
          [x0, y1, z0],
        ],
        uv: uvRect(u + dz, v + dz, u + dz + dx, v + dz + dy),
      },
      // +Z back: [u + 2*dz + dx, v + dz] -> [u + 2*dz + 2*dx, v + dz + dy]
      {
        n: [0, 0, 1],
        shade: 0.8,
        pts: [
          [x0, y1, z1],
          [x0, y0, z1],
          [x1, y0, z1],
          [x1, y1, z1],
        ],
        uv: uvRect(u + 2 * dz + dx, v + dz, u + 2 * dz + 2 * dx, v + dz + dy),
      },
      // +X character right outer side: [u, v + dz] -> [u + dz, v + dz + dy]
      {
        n: [1, 0, 0],
        shade: 0.72,
        pts: [
          [x1, y1, z1],
          [x1, y0, z1],
          [x1, y0, z0],
          [x1, y1, z0],
        ],
        uv: uvRect(u, v + dz, u + dz, v + dz + dy),
      },
      // -X character left outer side: [u + dz + dx, v + dz] -> [u + 2*dz + dx, v + dz + dy]
      {
        n: [-1, 0, 0],
        shade: 0.72,
        pts: [
          [x0, y1, z0],
          [x0, y0, z0],
          [x0, y0, z1],
          [x0, y1, z1],
        ],
        uv: uvRect(u + dz + dx, v + dz, u + 2 * dz + dx, v + dz + dy),
      },
    ];

    const idxOrder = [0, 1, 2, 0, 2, 3];
    for (const f of faces) {
      const wn = xformNorm(f.n[0], f.n[1], f.n[2]);
      const wps = f.pts.map((p) => xformPos(p[0], p[1], p[2]));
      const [u0, v0, u1, v1] = f.uv;
      const uvs = [
        [u0, v0],
        [u0, v1],
        [u1, v1],
        [u1, v0],
      ];
      for (let i = 0; i < 6; i++) {
        const k = idxOrder[i];
        pushVert(wps[k][0], wps[k][1], wps[k][2], wn[0], wn[1], wn[2], uvs[k][0], uvs[k][1], f.shade, emissive);
      }
    }
  }

  function emitHeldSpriteQuad({ bx, by, bz, yaw, pivot, armPitch, heldItem }) {
    const slot = ITEM_SLOTS.get(heldItem) || ITEM_SLOTS.get("stone_pickaxe");
    if (!slot) return;
    const cp = Math.cos(armPitch);
    const sp = Math.sin(armPitch);
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);

    const xform = (lx, ly, lz) => {
      const ry = ly * cp - lz * sp;
      const rz = ly * sp + lz * cp;
      const cx = pivot[0] + lx;
      const cyL = pivot[1] + ry;
      const cz = pivot[2] + rz;
      return [bx + cx * cy + cz * sy, by + cyL, bz - cx * sy + cz * cy];
    };

    const p0 = xform(0.02, -0.32, -0.45);
    const p1 = xform(0.02, -0.72, -0.45);
    const p2 = xform(0.02, -0.72, -0.05);
    const p3 = xform(0.02, -0.32, -0.05);

    const u0 = (slot.x + 0.05) / SHEET_W;
    const u1 = (slot.x + 15.95) / SHEET_W;
    const v0 = (slot.y + 0.05) / SHEET_H;
    const v1 = (slot.y + 15.95) / SHEET_H;

    // Two-sided held tool quad in right hand
    const order = [0, 1, 2, 0, 2, 3, 0, 3, 2, 0, 2, 1];
    const pts = [p0, p1, p2, p3];
    const uvs = [
      [u0, v0],
      [u0, v1],
      [u1, v1],
      [u1, v0],
    ];
    for (const k of order) {
      pushVert(pts[k][0], pts[k][1], pts[k][2], 0, 1, 0, uvs[k][0], uvs[k][1], 0.95, 0);
    }
  }

  function appendHumanoid(a, slot, tSec, zombieArms = false) {
    const bx = a.renderX ?? a.x;
    const by = a.renderY ?? a.y;
    const bz = a.renderZ ?? a.z;
    const yaw = a.renderYaw ?? a.yaw ?? 0;
    const pitch = a.renderPitch ?? a.pitch ?? 0;

    const speed = Math.hypot(a.vx || 0, a.vz || 0);
    const walk = speed > 0.015 ? Math.sin(tSec * 9.5 + a.id) * 0.68 : 0;
    const swinging = Date.now() - (a.lastSwingAt || 0) < 420;
    const rArmPitch = zombieArms
      ? 1.38 + Math.sin(tSec * 3) * 0.08
      : swinging
        ? 0.9 + Math.sin(tSec * 24) * 0.85
        : -walk + Math.sin(tSec * 1.6 + a.id) * 0.04;
    const lArmPitch = zombieArms ? 1.38 - Math.sin(tSec * 3) * 0.08 : walk - Math.sin(tSec * 1.6 + a.id) * 0.04;

    // Head (8x8x8) + 3D Hat outer layer (32,0)
    emitEntityBox({ bx, by, bz, yaw, pivot: [0, 1.5, 0], offsetPx: [-4, 0, -4], sizePx: [8, 8, 8], rot: [pitch * 0.7, 0], slot, uvOrigin: [0, 0] });
    if (slot.h === 64) {
      emitEntityBox({
        bx,
        by,
        bz,
        yaw,
        pivot: [0, 1.5, 0],
        offsetPx: [-4, 0, -4],
        sizePx: [8, 8, 8],
        rot: [pitch * 0.7, 0],
        slot,
        uvOrigin: [32, 0],
        inflate: 0.028,
      });
    }

    // Torso (8x12x4)
    emitEntityBox({ bx, by, bz, yaw, pivot: [0, 0.75, 0], offsetPx: [-4, 0, -2], sizePx: [8, 12, 4], slot, uvOrigin: [16, 16] });

    // Right Arm (+X shoulder = +6/16 = +0.375, y = 1.375)
    emitEntityBox({
      bx,
      by,
      bz,
      yaw,
      pivot: [0.375, 1.375, 0],
      offsetPx: [-2, -10, -2],
      sizePx: [4, 12, 4],
      rot: [rArmPitch, 0],
      slot,
      uvOrigin: [40, 16],
    });
    // Left Arm (-X shoulder = -0.375, y = 1.375)
    emitEntityBox({
      bx,
      by,
      bz,
      yaw,
      pivot: [-0.375, 1.375, 0],
      offsetPx: [-2, -10, -2],
      sizePx: [4, 12, 4],
      rot: [lArmPitch, 0],
      slot,
      uvOrigin: slot.h === 64 ? [32, 48] : [40, 16],
    });

    // Right Leg (+0.125, y = 0.75) & Left Leg (-0.125, y = 0.75)
    emitEntityBox({
      bx,
      by,
      bz,
      yaw,
      pivot: [0.125, 0.75, 0],
      offsetPx: [-2, -12, -2],
      sizePx: [4, 12, 4],
      rot: [walk, 0],
      slot,
      uvOrigin: [0, 16],
    });
    emitEntityBox({
      bx,
      by,
      bz,
      yaw,
      pivot: [-0.125, 0.75, 0],
      offsetPx: [-2, -12, -2],
      sizePx: [4, 12, 4],
      rot: [-walk, 0],
      slot,
      uvOrigin: slot.h === 64 ? [16, 48] : [0, 16],
    });

    if (a.heldItem) {
      emitHeldSpriteQuad({ bx, by, bz, yaw, pivot: [0.375, 1.375, 0], armPitch: rArmPitch, heldItem: a.heldItem });
    }
  }

  function appendQuadruped(a, kind, tSec) {
    const bx = a.renderX ?? a.x;
    const by = a.renderY ?? a.y;
    const bz = a.renderZ ?? a.z;
    const yaw = a.renderYaw ?? a.yaw ?? 0;
    const speed = Math.hypot(a.vx || 0, a.vz || 0);
    const walk = speed > 0.015 ? Math.sin(tSec * 10 + a.id) * 0.55 : 0;

    if (kind === "chicken") {
      const slot = SKIN_SLOTS.chicken;
      // Body (6x8x6 rotated flat -> 6x6x8), Head (4x6x3), Red wattle & yellow beak, 2 legs
      emitEntityBox({ bx, by, bz, yaw, pivot: [0, 0.42, 0], offsetPx: [-3, -3, -4], sizePx: [6, 6, 8], slot, uvOrigin: [0, 9] });
      emitEntityBox({ bx, by, bz, yaw, pivot: [0, 0.62, -0.25], offsetPx: [-2, 0, -2], sizePx: [4, 6, 3], slot, uvOrigin: [0, 0] });
      emitEntityBox({ bx, by, bz, yaw, pivot: [0, 0.74, -0.38], offsetPx: [-2, 0, -2], sizePx: [4, 2, 2], slot, uvOrigin: [14, 0] });
      emitEntityBox({ bx, by, bz, yaw, pivot: [0.1, 0.31, 0], offsetPx: [-1, -5, -1], sizePx: [2, 5, 2], rot: [walk, 0], slot, uvOrigin: [26, 0] });
      emitEntityBox({ bx, by, bz, yaw, pivot: [-0.1, 0.31, 0], offsetPx: [-1, -5, -1], sizePx: [2, 5, 2], rot: [-walk, 0], slot, uvOrigin: [26, 0] });
      return;
    }

    const isCow = kind === "cow" || kind === "mooshroom";
    const isPig = kind === "pig";
    const slot = isCow ? SKIN_SLOTS.cow : isPig ? SKIN_SLOTS.pig : SKIN_SLOTS.sheep;
    const legH = isPig ? 6 : 12;
    const bodyY = isPig ? 0.56 : 0.92;

    // Body (rotated 90° on X in vanilla so 16-long spine lies along Z: emit as 10x10x16 / 12x10x18)
    emitEntityBox({
      bx,
      by,
      bz,
      yaw,
      pivot: [0, bodyY, 0],
      offsetPx: isCow ? [-6, -5, -9] : [-5, -4, -8],
      sizePx: isCow ? [12, 10, 16] : [10, 8, 16],
      slot,
      uvOrigin: [28, 8],
    });
    if (!isCow && !isPig) {
      // Fluffy outer sheep_wool coat!
      emitEntityBox({
        bx,
        by,
        bz,
        yaw,
        pivot: [0, bodyY, 0],
        offsetPx: [-5, -4, -8],
        sizePx: [10, 8, 16],
        slot: SKIN_SLOTS.sheep_wool,
        uvOrigin: [28, 8],
        inflate: 0.055,
      });
    }
    // Head
    emitEntityBox({
      bx,
      by,
      bz,
      yaw,
      pivot: [0, bodyY + 0.18, -0.56],
      offsetPx: [-4, -4, -6],
      sizePx: isCow ? [8, 8, 6] : [6, 6, 8],
      slot,
      uvOrigin: [0, 0],
    });

    // 4 Legs
    const legY = legH / 16;
    const lx = isCow ? 0.24 : 0.2;
    const fz = -0.35;
    const rz = 0.42;
    for (const [px, pz, sw] of [
      [lx, fz, walk],
      [-lx, fz, -walk],
      [lx, rz, -walk],
      [-lx, rz, walk],
    ]) {
      emitEntityBox({
        bx,
        by,
        bz,
        yaw,
        pivot: [px, legY, pz],
        offsetPx: [-2, -legH, -2],
        sizePx: [4, legH, 4],
        rot: [sw, 0],
        slot,
        uvOrigin: [0, 16],
      });
    }
  }

  function appendCreeper(a, tSec) {
    const bx = a.renderX ?? a.x;
    const by = a.renderY ?? a.y;
    const bz = a.renderZ ?? a.z;
    const yaw = a.renderYaw ?? a.yaw ?? 0;
    const speed = Math.hypot(a.vx || 0, a.vz || 0);
    const walk = speed > 0.015 ? Math.sin(tSec * 10 + a.id) * 0.6 : 0;
    const slot = SKIN_SLOTS.creeper;

    emitEntityBox({ bx, by, bz, yaw, pivot: [0, 1.125, 0], offsetPx: [-4, 0, -4], sizePx: [8, 8, 8], slot, uvOrigin: [0, 0] });
    emitEntityBox({ bx, by, bz, yaw, pivot: [0, 0.375, 0], offsetPx: [-4, 0, -2], sizePx: [8, 12, 4], slot, uvOrigin: [16, 16] });
    for (const [px, pz, sw] of [
      [0.18, -0.24, walk],
      [-0.18, -0.24, -walk],
      [0.18, 0.24, -walk],
      [-0.18, 0.24, walk],
    ]) {
      emitEntityBox({ bx, by, bz, yaw, pivot: [px, 0.375, pz], offsetPx: [-2, -6, -2], sizePx: [4, 6, 4], rot: [sw, 0], slot, uvOrigin: [0, 16] });
    }
  }

  return {
    texture,

    buildActorVertices(actors, hideActorId, povSubject, camEye, nowMs) {
      verts.length = 0;
      const tSec = nowMs * 0.001;

      for (const a of actors) {
        if (hideActorId !== null && a.id === hideActorId) continue;

        if (a.category === "ai" || a.category === "human") {
          const slot = pickPlayerSkinSlot(a.name);
          appendHumanoid(a, slot, tSec, false);
        } else if (a.category === "animal") {
          appendQuadruped(a, a.kind, tSec);
        } else if (a.category === "hostile") {
          if (a.kind === "creeper") appendCreeper(a, tSec);
          else if (a.kind === "skeleton") appendHumanoid(a, SKIN_SLOTS.skeleton, tSec, false);
          else appendHumanoid(a, SKIN_SLOTS.zombie, tSec, true);
        } else if (a.category === "item") {
          const bx = a.renderX ?? a.x;
          const by = (a.renderY ?? a.y) + 0.22 + Math.sin(tSec * 3 + a.id) * 0.08;
          const bz = a.renderZ ?? a.z;
          emitHeldSpriteQuad({ bx, by: by + 0.45, bz, yaw: tSec * 1.8, pivot: [0, 0, 0.25], armPitch: 0, heldItem: "wheat" });
        }
      }

      // First-Person (`👁 POV`) Mojang right-hand + held item viewmodel anchored to camera!
      if (povSubject && camEye) {
        const slot = pickPlayerSkinSlot(povSubject.name);
        const yaw = povSubject.renderYaw ?? povSubject.yaw ?? 0;
        const pitch = povSubject.renderPitch ?? povSubject.pitch ?? 0;
        const speed = Math.hypot(povSubject.vx || 0, povSubject.vz || 0);
        const bob = speed > 0.02 ? Math.sin(tSec * 9.5) * 0.025 : 0;
        const swinging = Date.now() - (povSubject.lastSwingAt || 0) < 420;
        const swingAng = swinging ? Math.sin(tSec * 24) * 0.65 : 0;

        const cy = Math.cos(yaw);
        const sy = Math.sin(yaw);
        // Place right hand slightly down-right & in front of eye
        const handAnchorX = camEye[0] + 0.34 * cy - 0.44 * sy;
        const handAnchorY = camEye[1] - 0.34 + bob + Math.sin(pitch) * 0.25;
        const handAnchorZ = camEye[2] - 0.34 * sy - 0.44 * cy;

        emitEntityBox({
          bx: handAnchorX,
          by: handAnchorY,
          bz: handAnchorZ,
          yaw,
          pivot: [0, 0, 0],
          offsetPx: [-2, -4, -6],
          sizePx: [4, 10, 4],
          rot: [1.05 + swingAng + pitch * 0.5, -0.22],
          slot,
          uvOrigin: [40, 16],
        });
        if (povSubject.heldItem) {
          emitHeldSpriteQuad({
            bx: handAnchorX,
            by: handAnchorY + 0.35,
            bz: handAnchorZ,
            yaw,
            pivot: [-0.04, 0, 0.12],
            armPitch: 0.35 + swingAng + pitch * 0.5,
            heldItem: povSubject.heldItem,
          });
        }
      }

      return { data: new Float32Array(verts), vertexCount: verts.length / 10 };
    },
  };
}
