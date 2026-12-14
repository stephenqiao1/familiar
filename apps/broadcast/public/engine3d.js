// Vanilla-Fidelity WebGL2 Minecraft 1.21.11 Renderer (`@familiar/broadcast`).
// Combines:
//   1. Official `1.21.11.jar` block textures + biome grass/foliage/water tinting + animated strips (`mc-atlas.js`)
//   2. True hidden-face chunk mesher + 4-corner smooth lighting AO + non-cube block models (`mc-mesher.js`)
//   3. Exact `64x64` UV-mapped player skins, livestock, hostiles & 1st-person POV hand (`mc-entities.js`)
//   4. Overworld sky dome gradient, additive `sun.png` / `full_moon.png` celestials & drifting `clouds.png` layer

import { createBlockAtlas } from "./mc-atlas.js";
import { createEntityRenderer } from "./mc-entities.js";
import { buildWorldMeshes } from "./mc-mesher.js";

const SKY_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aQuad;
out vec2 vNdc;
void main() {
  vNdc = aQuad;
  gl_Position = vec4(aQuad, 0.9999, 1.0);
}
`;

const SKY_FRAG = `#version 300 es
precision highp float;
in vec2 vNdc;
uniform mat4 uInvViewProj;
uniform vec3 uZenithColor;
uniform vec3 uHorizonColor;
out vec4 fragColor;
void main() {
  vec4 farPt = uInvViewProj * vec4(vNdc, 1.0, 1.0);
  vec3 dir = normalize(farPt.xyz / farPt.w);
  float h = clamp(dir.y * 1.65 + 0.08, 0.0, 1.0);
  vec3 col = mix(uHorizonColor, uZenithColor, pow(h, 0.65));
  fragColor = vec4(col, 1.0);
}
`;

const CELESTIAL_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aUv;
uniform mat4 uViewProjNoTrans;
out vec2 vUv;
void main() {
  vUv = aUv;
  vec4 p = uViewProjNoTrans * vec4(aPos, 1.0);
  gl_Position = p.xyww * vec4(1.0, 1.0, 0.9998, 1.0);
}
`;

const CELESTIAL_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform float uStrength;
out vec4 fragColor;
void main() {
  vec4 c = texture(uTex, vUv);
  fragColor = vec4(c.rgb * uStrength, 1.0);
}
`;

const CLOUD_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aUv;
uniform mat4 uViewProj;
out vec2 vUv;
out vec3 vWorldPos;
void main() {
  vUv = aUv;
  vWorldPos = aPos;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

const CLOUD_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
in vec3 vWorldPos;
uniform sampler2D uCloudTex;
uniform vec3 uCamPos;
uniform vec3 uCloudTint;
uniform vec3 uHorizonColor;
out vec4 fragColor;
void main() {
  vec4 c = texture(uCloudTex, vUv);
  if (c.a < 0.25) discard;
  float dist = length(vWorldPos.xz - uCamPos.xz);
  float fade = 1.0 - smoothstep(45.0, 135.0, dist);
  if (fade <= 0.01) discard;
  vec3 rgb = mix(uHorizonColor, uCloudTint, fade);
  fragColor = vec4(rgb, 0.82 * fade);
}
`;

const WORLD_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec2 aShadeEmissive; // x = faceShade * vertexAO, y = emissive

uniform mat4 uViewProj;

out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vUv;
out float vShadeAo;
out float vEmissive;

void main() {
  vWorldPos = aPos;
  vNormal = aNormal;
  vUv = aUv;
  vShadeAo = aShadeEmissive.x;
  vEmissive = aShadeEmissive.y;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

const WORLD_FRAG = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vUv;
in float vShadeAo;
in float vEmissive;

uniform sampler2D uTex;
uniform int uAlphaCutout;
uniform float uBaseAlpha;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbientColor;
uniform vec3 uSkyFogColor;
uniform vec3 uCamPos;
uniform float uFogNear;
uniform float uFogFar;
uniform int uLightCount;
uniform vec4 uPointLights[16];

out vec4 fragColor;

void main() {
  vec4 tex = texture(uTex, vUv);
  if (uAlphaCutout == 1 && tex.a < 0.18) {
    discard;
  }

  float ndl = max(0.0, dot(normalize(vNormal), normalize(uSunDir)));
  vec3 skyLight = (uAmbientColor + uSunColor * (0.35 + 0.65 * ndl)) * vShadeAo;

  // Warm block-light illumination from torches, lanterns, campfires & lit furnaces
  vec3 blockLight = vec3(0.0);
  for (int i = 0; i < 16; i++) {
    if (i >= uLightCount) break;
    vec3 lPos = uPointLights[i].xyz;
    float dist = distance(vWorldPos, lPos);
    float atten = uPointLights[i].w / (1.0 + 0.16 * dist + 0.055 * dist * dist);
    blockLight += vec3(1.0, 0.72, 0.38) * atten * max(0.68, vShadeAo);
  }

  vec3 totalLight = max(skyLight + blockLight, vec3(vEmissive));
  vec3 lit = tex.rgb * totalLight;
  if (vEmissive > 0.5) {
    lit = mix(lit, tex.rgb * 1.22, 0.68);
  }

  float camDist = distance(vWorldPos, uCamPos);
  float fog = smoothstep(uFogNear, uFogFar, camDist);
  vec3 finalRgb = mix(lit, uSkyFogColor, fog);

  float outAlpha = uAlphaCutout == 1 ? 1.0 : uBaseAlpha;
  fragColor = vec4(finalRgb, outAlpha);
}
`;

function mat4Perspective(fovRad, aspect, near, far) {
  const f = 1.0 / Math.tan(fovRad / 2);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ]);
}

function mat4LookAt(eye, target, up) {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len; zy /= len; zz /= len;
  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len; xy /= len; xz /= len;
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;
  return new Float32Array([
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
    1,
  ]);
}

function mat4Mul(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[0 * 4 + r] * b[c * 4 + 0] +
        a[1 * 4 + r] * b[c * 4 + 1] +
        a[2 * 4 + r] * b[c * 4 + 2] +
        a[3 * 4 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

function mat4Invert(m) {
  const inv = new Float32Array(16);
  inv[0] = m[5] * m[10] * m[15] - m[5] * m[11] * m[14] - m[9] * m[6] * m[15] + m[9] * m[7] * m[14] + m[13] * m[6] * m[11] - m[13] * m[7] * m[10];
  inv[4] = -m[4] * m[10] * m[15] + m[4] * m[11] * m[14] + m[8] * m[6] * m[15] - m[8] * m[7] * m[14] - m[12] * m[6] * m[11] + m[12] * m[7] * m[10];
  inv[8] = m[4] * m[9] * m[15] - m[4] * m[11] * m[13] - m[8] * m[5] * m[15] + m[8] * m[7] * m[13] + m[12] * m[5] * m[11] - m[12] * m[7] * m[9];
  inv[12] = -m[4] * m[9] * m[14] + m[4] * m[10] * m[13] + m[8] * m[5] * m[14] - m[8] * m[6] * m[13] - m[12] * m[5] * m[10] + m[12] * m[6] * m[9];
  inv[1] = -m[1] * m[10] * m[15] + m[1] * m[11] * m[14] + m[9] * m[2] * m[15] - m[9] * m[3] * m[14] - m[13] * m[2] * m[11] + m[13] * m[3] * m[10];
  inv[5] = m[0] * m[10] * m[15] - m[0] * m[11] * m[14] - m[8] * m[2] * m[15] + m[8] * m[3] * m[14] + m[12] * m[2] * m[11] - m[12] * m[3] * m[10];
  inv[9] = -m[0] * m[9] * m[15] + m[0] * m[11] * m[13] + m[8] * m[1] * m[15] - m[8] * m[3] * m[13] - m[12] * m[1] * m[11] + m[12] * m[3] * m[9];
  inv[13] = m[0] * m[9] * m[14] - m[0] * m[10] * m[13] - m[8] * m[1] * m[14] + m[8] * m[2] * m[13] + m[12] * m[1] * m[10] - m[12] * m[2] * m[9];
  inv[2] = m[1] * m[6] * m[15] - m[1] * m[7] * m[14] - m[5] * m[2] * m[15] + m[5] * m[3] * m[14] + m[13] * m[2] * m[7] - m[13] * m[3] * m[6];
  inv[6] = -m[0] * m[6] * m[15] + m[0] * m[7] * m[14] + m[4] * m[2] * m[15] - m[4] * m[3] * m[14] - m[12] * m[2] * m[7] + m[12] * m[3] * m[6];
  inv[10] = m[0] * m[5] * m[15] - m[0] * m[7] * m[13] - m[4] * m[1] * m[15] + m[4] * m[3] * m[13] + m[12] * m[1] * m[7] - m[12] * m[3] * m[5];
  inv[14] = -m[0] * m[5] * m[14] + m[0] * m[6] * m[13] + m[4] * m[1] * m[14] - m[4] * m[2] * m[13] - m[12] * m[1] * m[6] + m[12] * m[2] * m[5];
  inv[3] = -m[1] * m[6] * m[11] + m[1] * m[7] * m[10] + m[5] * m[2] * m[11] - m[5] * m[3] * m[10] - m[9] * m[2] * m[7] + m[9] * m[3] * m[6];
  inv[7] = m[0] * m[6] * m[11] - m[0] * m[7] * m[10] - m[4] * m[2] * m[11] + m[4] * m[3] * m[10] + m[8] * m[2] * m[7] - m[8] * m[3] * m[6];
  inv[11] = -m[0] * m[5] * m[11] + m[0] * m[7] * m[9] + m[4] * m[1] * m[11] - m[4] * m[3] * m[9] - m[8] * m[1] * m[7] + m[8] * m[3] * m[5];
  inv[15] = m[0] * m[5] * m[10] - m[0] * m[6] * m[9] - m[4] * m[1] * m[10] + m[4] * m[2] * m[9] + m[8] * m[1] * m[6] - m[8] * m[2] * m[5];
  let det = m[0] * inv[0] + m[1] * inv[4] + m[2] * inv[8] + m[3] * inv[12];
  if (Math.abs(det) < 1e-8) return new Float32Array(16);
  det = 1.0 / det;
  for (let i = 0; i < 16; i++) inv[i] *= det;
  return inv;
}

function createEnvironmentTextures(gl) {
  const makeTex = (drawFn, wrap = gl.CLAMP_TO_EDGE, w = 32, h = 32) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    drawFn(ctx, w, h);
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return t;
  };

  // Procedural sun/moon/clouds replaced seamlessly once `/api/mc-tex/environment/*` loads
  const sunTex = makeTex((ctx) => {
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, 32, 32);
    ctx.fillStyle = "#5c3d10";
    ctx.fillRect(4, 4, 24, 24);
    ctx.fillStyle = "#fffbeb";
    ctx.fillRect(8, 8, 16, 16);
  });

  const moonTex = makeTex((ctx) => {
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, 32, 32);
    ctx.fillStyle = "#cbd5e1";
    ctx.fillRect(9, 9, 14, 14);
    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(11, 11, 4, 4);
    ctx.fillRect(17, 16, 3, 4);
  });

  const cloudTex = makeTex(
    (ctx) => {
      ctx.clearRect(0, 0, 64, 64);
      ctx.fillStyle = "#ffffff";
      for (const [x, y, w, h] of [
        [4, 6, 18, 10],
        [10, 14, 20, 8],
        [34, 22, 22, 12],
        [28, 30, 16, 8],
        [8, 44, 24, 12],
        [44, 48, 14, 10],
      ]) {
        ctx.fillRect(x, y, w, h);
      }
    },
    gl.REPEAT,
    64,
    64,
  );

  const loadInto = (url, targetTex, wrap) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, targetTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    };
    img.src = url;
  };

  void fetch("/api/mc-assets/status")
    .then((r) => (r.ok ? r.json() : null))
    .then((st) => {
      if (!st?.available) return;
      loadInto("/api/mc-tex/environment/celestial/sun.png", sunTex, gl.CLAMP_TO_EDGE);
      loadInto("/api/mc-tex/environment/celestial/moon/full_moon.png", moonTex, gl.CLAMP_TO_EDGE);
      loadInto("/api/mc-tex/environment/clouds.png", cloudTex, gl.REPEAT);
    })
    .catch(() => {});

  return { sunTex, moonTex, cloudTex };
}

export function createVoxelEngine(canvas) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false });
  if (!gl) throw new Error("WebGL2 is required for the 3D broadcast viewport.");

  const compileProgram = (vSrc, fSrc) => {
    const comp = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(s) || "Shader compile failed");
      }
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, comp(gl.VERTEX_SHADER, vSrc));
    gl.attachShader(p, comp(gl.FRAGMENT_SHADER, fSrc));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(p) || "Program link failed");
    }
    return p;
  };

  const skyProg = compileProgram(SKY_VERT, SKY_FRAG);
  const celProg = compileProgram(CELESTIAL_VERT, CELESTIAL_FRAG);
  const cloudProg = compileProgram(CLOUD_VERT, CLOUD_FRAG);
  const worldProg = compileProgram(WORLD_VERT, WORLD_FRAG);

  // Fullscreen quad VAO for sky gradient
  const skyVao = gl.createVertexArray();
  gl.bindVertexArray(skyVao);
  const skyBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);

  // Dynamic 6-vertex quad VAO for sun, moon & clouds (`[x, y, z, u, v]`)
  const quad3dVao = gl.createVertexArray();
  gl.bindVertexArray(quad3dVao);
  const quad3dBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad3dBuf);
  gl.bufferData(gl.ARRAY_BUFFER, 6 * 5 * 4, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);

  // Helper to create a 40-byte-stride world/entity mesh VAO (`[x,y,z, nx,ny,nz, u,v, shadeAo,emissive]`)
  const makeMeshVao = (usage = gl.STATIC_DRAW) => {
    const vao = gl.createVertexArray();
    const buf = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const stride = 10 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 2, gl.FLOAT, false, stride, 32);
    return { vao, buf, count: 0, usage };
  };

  const opaqueMesh = makeMeshVao(gl.STATIC_DRAW);
  const cutoutMesh = makeMeshVao(gl.STATIC_DRAW);
  const translucentMesh = makeMeshVao(gl.STATIC_DRAW);
  const entityMesh = makeMeshVao(gl.DYNAMIC_DRAW);

  const uploadMesh = (mesh, floatData, vertexCount) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buf);
    gl.bufferData(gl.ARRAY_BUFFER, floatData, mesh.usage);
    mesh.count = vertexCount;
  };

  const worldMap = new Map();
  let worldDirty = true;
  let signLabels = [];
  let rawLights = [];

  const blockAtlas = createBlockAtlas(gl, () => {});
  const entityRenderer = createEntityRenderer(gl);
  const envTextures = createEnvironmentTextures(gl);

  // Uniform locations
  const uSkyInvVP = gl.getUniformLocation(skyProg, "uInvViewProj");
  const uSkyZenith = gl.getUniformLocation(skyProg, "uZenithColor");
  const uSkyHorizon = gl.getUniformLocation(skyProg, "uHorizonColor");

  const uCelVP = gl.getUniformLocation(celProg, "uViewProjNoTrans");
  const uCelTex = gl.getUniformLocation(celProg, "uTex");
  const uCelStr = gl.getUniformLocation(celProg, "uStrength");

  const uCloudVP = gl.getUniformLocation(cloudProg, "uViewProj");
  const uCloudTex = gl.getUniformLocation(cloudProg, "uCloudTex");
  const uCloudCam = gl.getUniformLocation(cloudProg, "uCamPos");
  const uCloudTint = gl.getUniformLocation(cloudProg, "uCloudTint");
  const uCloudHoriz = gl.getUniformLocation(cloudProg, "uHorizonColor");

  const uWViewProj = gl.getUniformLocation(worldProg, "uViewProj");
  const uWTex = gl.getUniformLocation(worldProg, "uTex");
  const uWAlphaCut = gl.getUniformLocation(worldProg, "uAlphaCutout");
  const uWBaseAlpha = gl.getUniformLocation(worldProg, "uBaseAlpha");
  const uWSunDir = gl.getUniformLocation(worldProg, "uSunDir");
  const uWSunColor = gl.getUniformLocation(worldProg, "uSunColor");
  const uWAmbient = gl.getUniformLocation(worldProg, "uAmbientColor");
  const uWFogCol = gl.getUniformLocation(worldProg, "uSkyFogColor");
  const uWCamPos = gl.getUniformLocation(worldProg, "uCamPos");
  const uWFogNear = gl.getUniformLocation(worldProg, "uFogNear");
  const uWFogFar = gl.getUniformLocation(worldProg, "uFogFar");
  const uWLightCnt = gl.getUniformLocation(worldProg, "uLightCount");
  const uWLights = gl.getUniformLocation(worldProg, "uPointLights");

  let lastViewProj = new Float32Array(16);
  const nearestLightBuf = new Float32Array(16 * 4);

  function rebuildWorldMeshes() {
    const built = buildWorldMeshes(worldMap);
    uploadMesh(opaqueMesh, built.opaqueData, built.opaqueVerts);
    uploadMesh(cutoutMesh, built.cutoutData, built.cutoutVerts);
    uploadMesh(translucentMesh, built.translucentData, built.translucentVerts);
    signLabels = built.signLabels;
    rawLights = built.rawLights;
    worldDirty = false;
  }

  function writeCelestialBillboard(dirX, dirY, dirZ, halfSize) {
    // Tangent vectors orthogonal to `(dirX, dirY, dirZ)`
    let ux = 0, uy = 1, uz = 0;
    if (Math.abs(dirY) > 0.92) {
      ux = 0; uy = 0; uz = 1;
    }
    let rx = uy * dirZ - uz * dirY;
    let ry = uz * dirX - ux * dirZ;
    let rz = ux * dirY - uy * dirX;
    const rl = Math.hypot(rx, ry, rz) || 1;
    rx = (rx / rl) * halfSize;
    ry = (ry / rl) * halfSize;
    rz = (rz / rl) * halfSize;

    const tx = (dirY * rz - dirZ * ry) / halfSize * halfSize;
    const ty = (dirZ * rx - dirX * rz) / halfSize * halfSize;
    const tz = (dirX * ry - dirY * rx) / halfSize * halfSize;

    const cx = dirX * 80;
    const cy = dirY * 80;
    const cz = dirZ * 80;

    const p0 = [cx - rx + tx, cy - ry + ty, cz - rz + tz, 0, 0];
    const p1 = [cx - rx - tx, cy - ry - ty, cz - rz - tz, 0, 1];
    const p2 = [cx + rx - tx, cy + ry - ty, cz + rz - tz, 1, 1];
    const p3 = [cx + rx + tx, cy + ry + ty, cz + rz + tz, 1, 0];
    return new Float32Array([...p0, ...p1, ...p2, ...p0, ...p2, ...p3]);
  }

  return {
    setScene(snapshot) {
      worldMap.clear();
      const pal = snapshot.palette || [];
      for (const tup of snapshot.voxels || []) {
        const [x, y, z, pIdx, signText] = tup;
        const block = pal[pIdx] || "stone";
        worldMap.set(`${x},${y},${z}`, { x, y, z, block, signText });
      }
      worldDirty = true;
    },

    applyDeltas(deltas) {
      for (const d of deltas) {
        const key = `${d.x},${d.y},${d.z}`;
        if (!d.block || d.block === "air") {
          worldMap.delete(key);
        } else {
          worldMap.set(key, { x: d.x, y: d.y, z: d.z, block: d.block, signText: d.signText });
        }
      }
      worldDirty = true;
    },

    getSignLabels() {
      return signLabels;
    },

    worldToScreen(wx, wy, wz) {
      const m = lastViewProj;
      const cx = m[0] * wx + m[4] * wy + m[8] * wz + m[12];
      const cy = m[1] * wx + m[5] * wy + m[9] * wz + m[13];
      const cw = m[3] * wx + m[7] * wy + m[11] * wz + m[15];
      if (cw <= 0.1) return null;
      const ndcX = cx / cw;
      const ndcY = cy / cw;
      if (ndcX < -1.15 || ndcX > 1.15 || ndcY < -1.15 || ndcY > 1.15) return null;
      return {
        x: (ndcX * 0.5 + 0.5) * canvas.clientWidth,
        y: (1.0 - (ndcY * 0.5 + 0.5)) * canvas.clientHeight,
        dist: cw,
      };
    },

    render({
      camEye,
      camTarget,
      actors,
      timeOfDay = 4000,
      biome = "overworld",
      isRaining = false,
      hideActorId = null,
      povSubject = null,
      nowMs = performance.now(),
    }) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      blockAtlas.setBiome(biome);
      blockAtlas.stepAnimations(nowMs);
      if (worldDirty) rebuildWorldMeshes();

      // Build dynamic 60 FPS articulated characters, mobs & optional 1st-person POV hand
      const entBuilt = entityRenderer.buildActorVertices(actors, hideActorId, povSubject, camEye, nowMs);
      uploadMesh(entityMesh, entBuilt.data, entBuilt.vertexCount);

      // Vanilla Overworld sky colors & sun/moon orbit from `timeOfDay` (`0..24000`)
      const phase = ((timeOfDay % 24000) + 24000) % 24000;
      const sunAngle = ((phase - 6000) / 24000) * Math.PI * 2;
      const sunDir = [Math.sin(sunAngle), Math.cos(sunAngle), 0.18];
      const sunLen = Math.hypot(sunDir[0], sunDir[1], sunDir[2]);
      sunDir[0] /= sunLen;
      sunDir[1] /= sunLen;
      sunDir[2] /= sunLen;

      const dayFactor = Math.min(1, Math.max(0, (sunDir[1] + 0.18) / 0.55));
      const twilight = Math.max(0, 1.0 - Math.abs(sunDir[1]) * 4.0);
      const rainDim = isRaining ? 0.68 : 1.0;

      // Exact Minecraft Overworld sky zenith `#78A7FF` (0.47, 0.655, 1.0) & horizon `#C0D8FF` (0.75, 0.847, 1.0)
      const zenith = [
        (0.03 + dayFactor * 0.44 + twilight * 0.22) * rainDim,
        (0.05 + dayFactor * 0.605 + twilight * 0.06) * rainDim,
        (0.11 + dayFactor * 0.89 - twilight * 0.12) * rainDim,
      ];
      const horizon = [
        (0.05 + dayFactor * 0.7 + twilight * 0.35) * rainDim,
        (0.07 + dayFactor * 0.77 + twilight * 0.12) * rainDim,
        (0.14 + dayFactor * 0.86 - twilight * 0.18) * rainDim,
      ];

      const proj = mat4Perspective((70 * Math.PI) / 180, w / h, 0.12, 180.0);
      const view = mat4LookAt(camEye, camTarget, [0, 1, 0]);
      lastViewProj = mat4Mul(proj, view);

      const viewNoTrans = new Float32Array(view);
      viewNoTrans[12] = 0;
      viewNoTrans[13] = 0;
      viewNoTrans[14] = 0;
      const vpNoTrans = mat4Mul(proj, viewNoTrans);
      const invVpNoTrans = mat4Invert(vpNoTrans);

      gl.viewport(0, 0, w, h);
      gl.clear(gl.DEPTH_BUFFER_BIT);

      // 1. Sky Gradient Dome
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.disable(gl.BLEND);
      gl.disable(gl.CULL_FACE);
      gl.useProgram(skyProg);
      gl.bindVertexArray(skyVao);
      gl.uniformMatrix4fv(uSkyInvVP, false, invVpNoTrans);
      gl.uniform3fv(uSkyZenith, zenith);
      gl.uniform3fv(uSkyHorizon, horizon);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      // 2. Additive Vanilla `sun.png` & `full_moon.png`
      if (!isRaining) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.useProgram(celProg);
        gl.bindVertexArray(quad3dVao);
        gl.uniformMatrix4fv(uCelVP, false, vpNoTrans);
        gl.activeTexture(gl.TEXTURE0);
        gl.uniform1i(uCelTex, 0);

        if (sunDir[1] > -0.25) {
          gl.bindTexture(gl.TEXTURE_2D, envTextures.sunTex);
          gl.uniform1f(uCelStr, Math.min(1, (sunDir[1] + 0.25) * 2.8));
          gl.bindBuffer(gl.ARRAY_BUFFER, quad3dBuf);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, writeCelestialBillboard(sunDir[0], sunDir[1], sunDir[2], 11.5));
          gl.drawArrays(gl.TRIANGLES, 0, 6);
        }
        if (-sunDir[1] > -0.25) {
          gl.bindTexture(gl.TEXTURE_2D, envTextures.moonTex);
          gl.uniform1f(uCelStr, Math.min(0.95, (-sunDir[1] + 0.25) * 2.5));
          gl.bindBuffer(gl.ARRAY_BUFFER, quad3dBuf);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, writeCelestialBillboard(-sunDir[0], -sunDir[1], -sunDir[2], 9.0));
          gl.drawArrays(gl.TRIANGLES, 0, 6);
        }
      }

      // Restore standard depth + alpha state for 3D world passes
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      // 3. Drifting Vanilla `clouds.png` Layer high overhead
      {
        const cloudY = Math.max(camEye[1] + 34, 108);
        const span = 150;
        const x0 = camEye[0] - span;
        const x1 = camEye[0] + span;
        const z0 = camEye[2] - span;
        const z1 = camEye[2] + span;
        const drift = nowMs * 0.000004;
        const scaleUv = 1 / 384;
        const u0 = x0 * scaleUv + drift;
        const u1 = x1 * scaleUv + drift;
        const v0 = z0 * scaleUv;
        const v1 = z1 * scaleUv;
        const cloudQuad = new Float32Array([
          x0, cloudY, z0, u0, v0,
          x0, cloudY, z1, u0, v1,
          x1, cloudY, z1, u1, v1,
          x0, cloudY, z0, u0, v0,
          x1, cloudY, z1, u1, v1,
          x1, cloudY, z0, u1, v0,
        ]);

        gl.useProgram(cloudProg);
        gl.bindVertexArray(quad3dVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, quad3dBuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, cloudQuad);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, envTextures.cloudTex);
        gl.uniform1i(uCloudTex, 0);
        gl.uniformMatrix4fv(uCloudVP, false, lastViewProj);
        gl.uniform3fv(uCloudCam, camEye);
        const cBright = (0.22 + dayFactor * 0.78) * rainDim;
        gl.uniform3f(uCloudTint, cBright, cBright, Math.min(1, cBright * 1.04));
        gl.uniform3fv(uCloudHoriz, horizon);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }

      // Select 16 closest warm block-light sources to camera
      let lightCount = 0;
      if (rawLights.length > 0) {
        const sorted = rawLights
          .map((l) => {
            const dx = l[0] - camEye[0];
            const dy = l[1] - camEye[1];
            const dz = l[2] - camEye[2];
            return { l, d2: dx * dx + dy * dy + dz * dz };
          })
          .sort((a, b) => a.d2 - b.d2);
        lightCount = Math.min(16, sorted.length);
        for (let i = 0; i < lightCount; i++) {
          const src = sorted[i].l;
          nearestLightBuf[i * 4 + 0] = src[0];
          nearestLightBuf[i * 4 + 1] = src[1];
          nearestLightBuf[i * 4 + 2] = src[2];
          nearestLightBuf[i * 4 + 3] = src[3];
        }
      }

      // 4. World & Entity Passes (`worldProg`)
      gl.useProgram(worldProg);
      gl.uniformMatrix4fv(uWViewProj, false, lastViewProj);
      gl.uniform1i(uWTex, 0);
      gl.uniform3f(uWSunDir, sunDir[0], Math.max(0.22, Math.abs(sunDir[1])), 0.38);
      gl.uniform3f(
        uWSunColor,
        (0.14 + dayFactor * 0.62 + twilight * 0.18) * rainDim,
        (0.16 + dayFactor * 0.6 - twilight * 0.04) * rainDim,
        (0.24 + dayFactor * 0.54 - twilight * 0.14) * rainDim,
      );
      gl.uniform3f(
        uWAmbient,
        (0.22 + dayFactor * 0.34) * rainDim,
        (0.24 + dayFactor * 0.34) * rainDim,
        (0.3 + dayFactor * 0.32) * rainDim,
      );
      gl.uniform3fv(uWFogCol, horizon);
      gl.uniform3fv(uWCamPos, camEye);
      gl.uniform1f(uWFogNear, 28.0);
      gl.uniform1f(uWFogFar, 56.0);
      gl.uniform1i(uWLightCnt, lightCount);
      if (lightCount > 0) {
        gl.uniform4fv(uWLights, nearestLightBuf);
      }

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, blockAtlas.texture);

      // Pass 4a: Opaque Terrain & Blocks
      if (opaqueMesh.count > 0) {
        gl.enable(gl.CULL_FACE);
        gl.uniform1i(uWAlphaCut, 0);
        gl.uniform1f(uWBaseAlpha, 1.0);
        gl.bindVertexArray(opaqueMesh.vao);
        gl.drawArrays(gl.TRIANGLES, 0, opaqueMesh.count);
      }

      // Pass 4b: Cutout Foliage, Crops, Doors, Torches & Campfires (two-sided!)
      if (cutoutMesh.count > 0) {
        gl.disable(gl.CULL_FACE);
        gl.uniform1i(uWAlphaCut, 1);
        gl.uniform1f(uWBaseAlpha, 1.0);
        gl.bindVertexArray(cutoutMesh.vao);
        gl.drawArrays(gl.TRIANGLES, 0, cutoutMesh.count);
      }

      // Pass 4c: 64x64 UV-Mapped Characters, Livestock, Hostiles & POV Hand
      if (entityMesh.count > 0) {
        gl.disable(gl.CULL_FACE);
        gl.bindTexture(gl.TEXTURE_2D, entityRenderer.texture);
        gl.uniform1i(uWAlphaCut, 1);
        gl.uniform1f(uWBaseAlpha, 1.0);
        gl.bindVertexArray(entityMesh.vao);
        gl.drawArrays(gl.TRIANGLES, 0, entityMesh.count);
      }

      // Pass 4d: Translucent Animated Water
      if (translucentMesh.count > 0) {
        gl.enable(gl.CULL_FACE);
        gl.depthMask(false);
        gl.bindTexture(gl.TEXTURE_2D, blockAtlas.texture);
        gl.uniform1i(uWAlphaCut, 0);
        gl.uniform1f(uWBaseAlpha, 0.76);
        gl.bindVertexArray(translucentMesh.vao);
        gl.drawArrays(gl.TRIANGLES, 0, translucentMesh.count);
        gl.depthMask(true);
      }
    },
  };
}
