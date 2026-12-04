// Zero-dependency raw-WebGL 3D stadium scene for the main-menu background.
// Procedural arena: OVERTIME-style blue pitch, circular seating bowl, goals + nets,
// four floodlights (real point lighting), scoreboard, kickoff cars, rotating center
// ball, slow orbiting camera, fog. No external assets, no build step, no libraries.
//
// Usage:
//   import { createStadiumScene } from './scene/stadium3d.js';
//   const scene = createStadiumScene();
//   parent.append(scene.el); scene.start();
// The render loop stops itself once `scene.el` is removed from the document.

// ---------------- tunables ----------------
const FIELD_W = 60, FIELD_D = 32;          // pitch dimensions
const BOWL_R_IN = 44;                      // inner radius of circular seating bowl
const BOWL_ROWS = 12;                      // seating tiers
const ROW_DEPTH = 1.7, ROW_HEIGHT = 0.6, ROW_RISE = 0.5;
const BOWL_SEGMENTS = 64;                  // ring resolution
const SEAT = 0.6;

const GOAL_HALF_W = 3.2, GOAL_H = 3.6, GOAL_D = 4.0, GOAL_T = 0.16;

const FOG_COLOR = [0.055, 0.075, 0.11];
const FOG_NEAR = 130, FOG_FAR = 340;

// ---------------- colors ----------------
const COL = {
  ground: [0.05, 0.06, 0.08],
  seatDark: [0.10, 0.12, 0.16],
  seatLight: [0.16, 0.18, 0.23],
  step: [0.07, 0.08, 0.11],
  pole: [0.30, 0.32, 0.36],
  lamp: [1.0, 0.97, 0.88],
  goalFrame: [0.88, 0.90, 0.93],
  net: [0.92, 0.96, 1.0],
  blue: [0.19, 0.55, 0.78],
  orange: [0.88, 0.42, 0.17],
};

const FAN_COLORS = [
  [0.19, 0.55, 0.78], [0.88, 0.42, 0.17], [0.85, 0.87, 0.90], [0.12, 0.14, 0.18],
  [0.35, 0.38, 0.44], [0.75, 0.78, 0.84], [0.22, 0.24, 0.30], [0.55, 0.30, 0.30],
  [0.25, 0.45, 0.35], [0.6, 0.55, 0.3],
];

// ---------------- tiny deterministic rng ----------------
function makeRnd(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

// ---------------- mesh builder ----------------
function makeBuilder() { return { pos: [], nor: [], col: [], idx: [] }; }

function pushVert(b, x, y, z, nx, ny, nz, c) {
  b.pos.push(x, y, z); b.nor.push(nx, ny, nz); b.col.push(c[0], c[1], c[2]);
  return b.pos.length / 3 - 1;
}

function face(b, p0, p1, p2, p3, n, c) {
  const base = pushVert(b, p0[0], p0[1], p0[2], n[0], n[1], n[2], c);
  pushVert(b, p1[0], p1[1], p1[2], n[0], n[1], n[2], c);
  pushVert(b, p2[0], p2[1], p2[2], n[0], n[1], n[2], c);
  pushVert(b, p3[0], p3[1], p3[2], n[0], n[1], n[2], c);
  b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

function quad(b, p0, p1, p2, p3, n, c) { face(b, p0, p1, p2, p3, n, c); }

function addBox(b, cx, cy, cz, sx, sy, sz, c) {
  const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
  face(b, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], c);   // front  +z
  face(b, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], c);  // back   -z
  face(b, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], c);   // right  +x
  face(b, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], c);  // left   -x
  face(b, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], c);   // top    +y
  face(b, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], c);  // bottom -y
}

function addSphere(b, cx, cy, cz, r, c, segs = 16, rings = 12) {
  const base = b.pos.length / 3;
  for (let i = 0; i <= rings; i++) {
    const phi = (Math.PI * i) / rings;
    const sp = Math.sin(phi), cp = Math.cos(phi);
    for (let j = 0; j <= segs; j++) {
      const th = (2 * Math.PI * j) / segs;
      const nx = sp * Math.cos(th), ny = cp, nz = sp * Math.sin(th);
      pushVert(b, cx + r * nx, cy + r * ny, cz + r * nz, nx, ny, nz, c);
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < segs; j++) {
      const a = base + i * (segs + 1) + j, bIdx = a + segs + 1;
      b.idx.push(a, bIdx, a + 1, bIdx, bIdx + 1, a + 1);
    }
  }
}

// small car parked at kickoff
function addCar(b, cx, cz, color, signZ = 1) {
  const z = cz + signZ * 0.0;
  // body
  addBox(b, cx, 0.55, z, 2.6, 0.55, 1.5, color);
  // hood + cabin
  addBox(b, cx + 0.45, 0.92, z, 1.1, 0.32, 1.25, color);
  addBox(b, cx - 0.25, 1.18, z, 1.2, 0.42, 1.1, [0.12, 0.15, 0.2]);
  // windshield
  addBox(b, cx + 0.42, 1.18, z, 0.1, 0.34, 1.05, [0.55, 0.68, 0.78]);
  // wheels
  const dark = [0.07, 0.08, 0.10];
  for (const [dx, dz] of [[-0.85, -0.78], [-0.85, 0.78], [0.85, -0.78], [0.85, 0.78]]) {
    addBox(b, cx + dx, 0.26, z + dz, 0.5, 0.5, 0.28, dark);
  }
  // headlights
  addBox(b, cx + 1.31, 0.55, z - 0.45, 0.06, 0.14, 0.24, [0.9, 0.92, 0.85]);
  addBox(b, cx + 1.31, 0.55, z + 0.45, 0.06, 0.14, 0.24, [0.9, 0.92, 0.85]);
}

// ---------------- field + scoreboard textures ----------------
function makeFieldTexture(gl) {
  const S = 1024, T = 512;
  const c = document.createElement('canvas');
  c.width = S; c.height = T;
  const ctx = c.getContext('2d');

  // OVERTIME pitch: blue with soft stripes (matches the match renderer)
  ctx.fillStyle = '#1e5a7a'; ctx.fillRect(0, 0, S, T);
  const stripes = 12, sw = S / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(8,28,44,0.055)';
    ctx.fillRect(i * sw, 0, sw, T);
  }

  const m = 26, line = Math.max(3, S * 0.004);
  ctx.strokeStyle = 'rgba(235,245,255,0.85)'; ctx.lineWidth = line; ctx.lineCap = 'round';
  ctx.setLineDash([]);

  // outer border
  ctx.strokeRect(m, m, S - 2 * m, T - 2 * m);
  // halfway line + center circle + spot
  ctx.beginPath(); ctx.moveTo(S / 2, m); ctx.lineTo(S / 2, T - m); ctx.stroke();
  ctx.beginPath(); ctx.arc(S / 2, T / 2, T * 0.17, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(S / 2, T / 2, line * 1.4, 0, Math.PI * 2); ctx.fillStyle = 'rgba(235,245,255,0.9)'; ctx.fill();
  ctx.fillStyle = '#1e5a7a';

  // penalty + goal areas, penalty spots, penalty arcs, both ends
  const penW = T * 0.52, penD = S * 0.11, goalW = T * 0.28, goalD = S * 0.045, spot = S * 0.075;
  for (const side of [0, 1]) {
    const gx = side ? S - m : m, dir = side ? -1 : 1;
    ctx.strokeRect(side ? gx - penD : gx, T / 2 - penW / 2, penD, penW);
    ctx.strokeRect(side ? gx - goalD : gx, T / 2 - goalW / 2, goalD, goalW);
    ctx.beginPath(); ctx.arc(gx + dir * spot, T / 2, line * 1.4, 0, Math.PI * 2); ctx.fillStyle = 'rgba(235,245,255,0.9)'; ctx.fill(); ctx.fillStyle = '#1e5a7a';
    // penalty arc (the "D")
    ctx.beginPath();
    ctx.arc(gx + dir * spot, T / 2, T * 0.14, side ? Math.PI / 2 : -Math.PI / 2, side ? -Math.PI / 2 : Math.PI / 2);
    ctx.stroke();
  }

  // corner arcs
  const cr = T * 0.035;
  ctx.beginPath(); ctx.arc(m, m, cr, 0, Math.PI / 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(S - m, m, cr, Math.PI / 2, Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.arc(S - m, T - m, cr, Math.PI, 1.5 * Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.arc(m, T - m, cr, 1.5 * Math.PI, 2 * Math.PI); ctx.stroke();

  return uploadTexture(gl, c);
}

function makeScoreboardTexture(gl) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0a0f18'; ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#e3b341'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, 506, 122);
  ctx.fillStyle = '#ffffff';
  ctx.font = "800 62px 'Barlow Condensed', sans-serif";
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('OVERTIME', 256, 56);
  ctx.fillStyle = '#9fb3c8';
  ctx.font = "600 24px 'Barlow Condensed', sans-serif";
  ctx.fillText('LEAGUE OWNER', 256, 100);
  return uploadTexture(gl, c);
}

function uploadTexture(gl, canvas) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  return tex;
}

// ---------------- scene construction ----------------
function buildStadium() {
  const stands = makeBuilder();   // lit
  const crowd = makeBuilder();    // lit, separate draw
  const unlit = makeBuilder();    // unlit emissive (floodlight heads)
  const rnd = makeRnd(1337);

  // ground
  const ground = makeBuilder();
  const G = 400;
  quad(ground, [-G, 0, G], [G, 0, G], [G, 0, -G], [-G, 0, -G], [0, 1, 0], COL.ground);

  // circular seating bowl
  const rInBase = BOWL_R_IN;
  const outerR = BOWL_R_IN + BOWL_ROWS * ROW_DEPTH + 2;
  const segW = (2 * Math.PI * (rInBase + BOWL_ROWS * ROW_DEPTH / 2)) / BOWL_SEGMENTS;

  for (let row = 0; row < BOWL_ROWS; row++) {
    const rIn = rInBase + row * ROW_DEPTH;
    const rMid = rIn + ROW_DEPTH / 2;
    const top = row * ROW_RISE + ROW_HEIGHT;
    const seatC = row % 2 ? COL.seatDark : COL.seatLight;

    for (let i = 0; i < BOWL_SEGMENTS; i++) {
      const a0 = (2 * Math.PI * i) / BOWL_SEGMENTS;
      const a1 = (2 * Math.PI * (i + 1)) / BOWL_SEGMENTS;
      const am = (a0 + a1) / 2;
      const cx = Math.cos(am) * rMid, cz = Math.sin(am) * rMid;

      // step tread (solid block up to the row height)
      addBox(stands, cx, top / 2, cz, segW + 0.15, top, ROW_DEPTH + 0.1, COL.step);
      // seat
      addBox(stands, Math.cos(am) * rMid, top + SEAT / 2, Math.sin(am) * rMid, segW * 0.72, SEAT * 0.5, ROW_DEPTH * 0.55, seatC);

      // crowd speckle (some empty seats); fans face the pitch
      if (rnd() < 0.72) {
        const fan = FAN_COLORS[(rnd() * FAN_COLORS.length) | 0];
        const fr = rIn + ROW_DEPTH * (0.35 + rnd() * 0.25);
        const fx = Math.cos(am) * fr, fz = Math.sin(am) * fr;
        const fy = top + SEAT * 0.5 + 0.22;
        const s = 0.34 + rnd() * 0.1;
        // upward-facing speckle + tiny back
        quad(crowd, [fx - s, fy, fz + s], [fx + s, fy, fz + s], [fx + s, fy, fz - s], [fx - s, fy, fz - s], [0, 1, 0], fan);
        const h = 0.5 + rnd() * 0.25;
        const br = fr + s; // back of head toward outside
        quad(crowd, [Math.cos(am) * br - s * 0.5, fy + h, Math.sin(am) * br + s * 0.5],
          [Math.cos(am) * br + s * 0.5, fy + h, Math.sin(am) * br + s * 0.5],
          [Math.cos(am) * br + s * 0.5, fy, Math.sin(am) * br + s * 0.5],
          [Math.cos(am) * br - s * 0.5, fy, Math.sin(am) * br - s * 0.5], [-Math.cos(am), 0, -Math.sin(am)], fan);
      }
    }
  }

  // inner concourse wall + outer wall ring
  const wallH = 1.4;
  for (let i = 0; i < BOWL_SEGMENTS; i++) {
    const am = (2 * Math.PI * (i + 0.5)) / BOWL_SEGMENTS;
    const rIn = rInBase + 0.2;
    addBox(stands, Math.cos(am) * rIn, wallH / 2, Math.sin(am) * rIn, segW + 0.1, wallH, 0.4, [0.07, 0.08, 0.11]);
    const rOut = outerR;
    const topOut = BOWL_ROWS * ROW_RISE + 1.2;
    addBox(stands, Math.cos(am) * rOut, topOut / 2, Math.sin(am) * rOut, segW + 0.1, topOut, 0.5, [0.06, 0.07, 0.10]);
  }

  // goals (blue -X, orange +X)
  const goals = makeBuilder();
  const nets = makeBuilder();
  buildGoal(goals, nets, -FIELD_W / 2, COL.blue);
  buildGoal(goals, nets, +FIELD_W / 2, COL.orange);

  // kickoff cars
  const cars = makeBuilder();
  addCar(cars, -8, -4.2, COL.blue);
  addCar(cars, -8, 4.2, COL.blue);
  addCar(cars, 8, -4.2, COL.orange);
  addCar(cars, 8, 4.2, COL.orange);

  // ball (built at origin; rendered with a model matrix)
  const ball = makeBuilder();
  addSphere(ball, 0, 0, 0, 1.1, [0.96, 0.97, 1.0], 20, 14);

  // floodlights
  const lights = [];
  const poleR = outerR + 5;
  const poleH = 34;
  for (const ang of [Math.PI / 4, 3 * Math.PI / 4, 5 * Math.PI / 4, 7 * Math.PI / 4]) {
    const px = Math.cos(ang) * poleR, pz = Math.sin(ang) * poleR;
    addBox(stands, px, poleH / 2, pz, 0.55, poleH, 0.55, COL.pole);
    addBox(stands, px, poleH + 0.4, pz, 0.9, 0.8, 0.9, COL.pole);
    // lamp head facing the pitch
    const lx = px - Math.cos(ang) * 1.4, lz = pz - Math.sin(ang) * 1.4;
    addBox(unlit, lx, poleH + 0.45, lz, 3.4, 0.5, 1.5, COL.lamp);
    lights.push([lx, poleH + 0.4, lz]);
  }

  return { ground, stands, crowd, goals, nets, cars, ball, unlit, lights, outerR };
}

function buildGoal(goals, nets, gx, accent) {
  const x = gx;                    // goal line
  const inward = gx < 0 ? 1 : -1;  // direction into the pitch
  const backX = x - inward * GOAL_D; // back of net
  const t = GOAL_T, hw = GOAL_HALF_W, h = GOAL_H;
  const frame = COL.goalFrame;

  // posts
  addBox(goals, x, h / 2, -hw, t, h, t, frame);
  addBox(goals, x, h / 2, hw, t, h, t, frame);
  // crossbar
  addBox(goals, x, h, 0, t, t, hw * 2 + t, frame);
  // team accent stripe on posts
  addBox(goals, x, h * 0.5, -hw, t * 1.6, h * 0.06, t * 1.6, accent);
  addBox(goals, x, h * 0.5, hw, t * 1.6, h * 0.06, t * 1.6, accent);

  // net walls (translucent)
  const nc = COL.net;
  // back
  quad(nets, [backX, 0, -hw], [backX, 0, hw], [backX, h, hw], [backX, h, -hw], [inward, 0, 0], nc);
  // sides
  quad(nets, [x, 0, -hw], [backX, 0, -hw], [backX, h, -hw], [x, h, -hw], [0, 0, 1], nc);
  quad(nets, [backX, 0, hw], [x, 0, hw], [x, h, hw], [backX, h, hw], [0, 0, -1], nc);
  // roof
  quad(nets, [x, h, -hw], [backX, h, -hw], [backX, h, hw], [x, h, hw], [0, -1, 0], nc);
  // back wall posts
  addBox(goals, backX, h / 2, -hw, t, h, t, frame);
  addBox(goals, backX, h / 2, hw, t, h, t, frame);
  addBox(goals, backX, h, 0, t, t, hw * 2 + t, frame);
}

// ---------------- shaders ----------------
const LIT_VS = `
attribute vec3 aPos;
attribute vec3 aNormal;
attribute vec3 aColor;
uniform mat4 uProj, uView, uModel;
varying vec3 vN, vC, vW;
void main(){
  vec4 w = uModel * vec4(aPos, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(uModel[0].xyz, uModel[1].xyz, uModel[2].xyz) * aNormal);
  vC = aColor;
  gl_Position = uProj * uView * w;
}`;

const LIT_FS = `
precision mediump float;
varying vec3 vN, vC, vW;
uniform vec3 uLightDir, uAmbient, uCamPos;
uniform vec3 uPointPos[4];
uniform vec3 uPointColor[4];
uniform int uNumPoints;
uniform vec3 uFogColor;
uniform float uFogNear, uFogFar, uAlpha;
uniform bool uUnlit;
void main(){
  vec3 color;
  if (uUnlit) {
    color = vC;
  } else {
    vec3 n = normalize(vN);
    vec3 light = uAmbient + vec3(0.45) * max(dot(n, uLightDir), 0.0);
    for (int i = 0; i < 4; i++) {
      if (i < uNumPoints) {
        vec3 d = uPointPos[i] - vW;
        float dist = length(d);
        vec3 l = d / max(dist, 0.0001);
        float att = 1.0 / (1.0 + 0.02 * dist + 0.0015 * dist * dist);
        light += uPointColor[i] * max(dot(n, l), 0.0) * att;
      }
    }
    color = vC * light;
    vec3 viewDir = normalize(uCamPos - vW);
    vec3 hh = normalize(uLightDir + viewDir);
    color += vec3(0.16) * pow(max(dot(n, hh), 0.0), 24.0);
  }
  float dist = length(uCamPos - vW);
  float fog = clamp((dist - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
  color = mix(color, uFogColor, fog * 0.85);
  gl_FragColor = vec4(color, uAlpha);
}`;

const TEX_VS = `
attribute vec3 aPos;
attribute vec2 aUV;
uniform mat4 uProj, uView, uModel;
varying vec2 vUV;
varying vec3 vW;
void main(){
  vec4 w = uModel * vec4(aPos, 1.0);
  vW = w.xyz; vUV = aUV;
  gl_Position = uProj * uView * w;
}`;

const TEX_FS = `
precision mediump float;
varying vec2 vUV; varying vec3 vW;
uniform sampler2D uTex;
uniform vec3 uCamPos, uFogColor;
uniform float uFogNear, uFogFar;
void main(){
  vec3 color = texture2D(uTex, vUV).rgb;
  float dist = length(uCamPos - vW);
  float fog = clamp((dist - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
  color = mix(color, uFogColor, fog * 0.85);
  gl_FragColor = vec4(color, 1.0);
}`;

// ---------------- tiny mat4 ----------------
function mul(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return o;
}
function perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
}
function lookAt(eye, target, up) {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  let zl = Math.hypot(zx, zy, zz) || 1; zx /= zl; zy /= zl; zz /= zl;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
  let xl = Math.hypot(xx, xy, xz) || 1; xx /= xl; xy /= xl; xz /= xl;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  return [
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]), 1,
  ];
}
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function translate(x, y, z) { return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]; }
function rotY(a) { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; }

// ---------------- webgl plumbing ----------------
function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src); gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    console.warn('stadium3d shader:', gl.getShaderInfoLog(sh)); gl.deleteShader(sh); return null;
  }
  return sh;
}
function program(gl, vsSrc, fsSrc) {
  const vs = compile(gl, gl.VERTEX_SHADER, vsSrc), fs = compile(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) return null;
  const p = gl.createProgram();
  gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn('stadium3d link:', gl.getProgramInfoLog(p)); return null; }
  return p;
}

function makeLitMesh(gl, b) {
  const mesh = { count: b.idx.length };
  mesh.vboPos = buffer(gl, gl.ARRAY_BUFFER, new Float32Array(b.pos));
  mesh.vboNor = buffer(gl, gl.ARRAY_BUFFER, new Float32Array(b.nor));
  mesh.vboCol = buffer(gl, gl.ARRAY_BUFFER, new Float32Array(b.col));
  mesh.ibo = buffer(gl, gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(b.idx));
  return mesh;
}
function buffer(gl, target, data) { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, gl.STATIC_DRAW); return b; }

// ---------------- public API ----------------
export function createStadiumScene() {
  const el = document.createElement('div');
  el.className = 'menu-scene';

  let canvas = null, gl = null, raf = 0, disposed = false;
  let litProg = null, texProg = null;
  let meshes = null, fieldTex = null, boardTex = null, boardMesh = null, fieldMesh = null, lights = [];
  let reduceMotion = false;
  try { reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { /* noop */ }

  const start = () => {
    canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    el.appendChild(canvas);

    gl = canvas.getContext('webgl', { antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: true })
      || canvas.getContext('experimental-webgl', { antialias: true, alpha: true, preserveDrawingBuffer: true });

    if (!gl) { el.classList.add('fallback'); return; }

    litProg = program(gl, LIT_VS, LIT_FS);
    texProg = program(gl, TEX_VS, TEX_FS);
    if (!litProg || !texProg) { el.classList.add('fallback'); return; }

    gl.getExtension('OES_element_index_uint');
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);
    gl.clearColor(0, 0, 0, 0);

    const stadium = buildStadium();
    meshes = {
      ground: makeLitMesh(gl, stadium.ground),
      stands: makeLitMesh(gl, stadium.stands),
      crowd: makeLitMesh(gl, stadium.crowd),
      goals: makeLitMesh(gl, stadium.goals),
      nets: makeLitMesh(gl, stadium.nets),
      cars: makeLitMesh(gl, stadium.cars),
      ball: makeLitMesh(gl, stadium.ball),
      unlit: makeLitMesh(gl, stadium.unlit),
    };
    lights = stadium.lights;

    // field plane (textured)
    fieldMesh = makeFieldMesh(gl);
    fieldTex = makeFieldTexture(gl);

    // scoreboard (textured quad on outside of +X stand)
    boardMesh = makeScoreboardMesh(gl, stadium.outerR);
    boardTex = makeScoreboardTexture(gl);

    const t0 = performance.now();
    const frame = () => {
      if (disposed || !el.isConnected) { cleanup(); return; }
      const time = reduceMotion ? 1.2 : (performance.now() - t0) / 1000;
      resize();
      draw(time);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  };

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(el.clientWidth * dpr));
    const h = Math.max(1, Math.floor(el.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, canvas.width, canvas.height);
  };

  const draw = (time) => {
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const aspect = canvas.width / canvas.height;
    const proj = perspective(42 * Math.PI / 180, aspect, 0.5, 500);

    // slow orbit, slightly elevated, easing pitch
    const orbit = time * 0.055;
    const radius = 96 + Math.sin(time * 0.04) * 6;
    const height = 34 + Math.sin(time * 0.03) * 4;
    const eye = [Math.cos(orbit) * radius, height, Math.sin(orbit) * radius];
    const view = lookAt(eye, [0, 3.5, 0], [0, 1, 0]);

    // ---- lit pass ----
    gl.useProgram(litProg);
    const U = (n) => gl.getUniformLocation(litProg, n);
    gl.uniformMatrix4fv(U('uProj'), false, proj);
    gl.uniformMatrix4fv(U('uView'), false, view);
    gl.uniform3fv(U('uLightDir'), norm3([0.35, 1.0, 0.25]));
    gl.uniform3fv(U('uAmbient'), [0.42, 0.45, 0.52]);
    gl.uniform3fv(U('uCamPos'), eye);
    gl.uniform3fv(U('uFogColor'), FOG_COLOR);
    gl.uniform1f(U('uFogNear'), FOG_NEAR);
    gl.uniform1f(U('uFogFar'), FOG_FAR);
    gl.uniform1f(U('uAlpha'), 1.0);
    gl.uniform1i(U('uUnlit'), 0);
    gl.uniform1i(U('uNumPoints'), Math.min(4, lights.length));
    for (let i = 0; i < 4; i++) {
      const p = lights[i] || [0, -9999, 0];
      gl.uniform3fv(U('uPointPos[' + i + ']'), p);
      gl.uniform3fv(U('uPointColor[' + i + ']'), [1.0, 0.96, 0.86]);
    }

    const aPos = gl.getAttribLocation(litProg, 'aPos');
    const aNor = gl.getAttribLocation(litProg, 'aNormal');
    const aCol = gl.getAttribLocation(litProg, 'aColor');
    gl.enableVertexAttribArray(aPos); gl.enableVertexAttribArray(aNor); gl.enableVertexAttribArray(aCol);

    const drawLit = (mesh, model) => {
      gl.uniformMatrix4fv(U('uModel'), false, model);
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vboPos); gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vboNor); gl.vertexAttribPointer(aNor, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vboCol); gl.vertexAttribPointer(aCol, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.ibo);
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
    };

    drawLit(meshes.ground, IDENTITY);
    drawLit(meshes.stands, IDENTITY);
    drawLit(meshes.crowd, IDENTITY);
    drawLit(meshes.goals, IDENTITY);
    drawLit(meshes.cars, IDENTITY);

    // center ball, slowly rotating, gentle hover
    const ballModel = mul(translate(0, 1.35 + Math.sin(time * 0.8) * 0.12, 0), rotY(time * 0.6));
    drawLit(meshes.ball, ballModel);

    // unlit emissive floodlight heads
    gl.uniform1i(U('uUnlit'), 1);
    drawLit(meshes.unlit, IDENTITY);
    gl.uniform1i(U('uUnlit'), 0);

    // ---- field (textured) ----
    drawTextured(fieldMesh, fieldTex, IDENTITY, proj, view, eye);
    drawTextured(boardMesh, boardTex, IDENTITY, proj, view, eye);

    // ---- translucent nets ----
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.useProgram(litProg);
    gl.uniformMatrix4fv(U('uProj'), false, proj);
    gl.uniformMatrix4fv(U('uView'), false, view);
    gl.uniform1f(U('uAlpha'), 0.22);
    gl.uniform1i(U('uUnlit'), 1);
    drawLit(meshes.nets, IDENTITY);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  };

  const drawTextured = (mesh, tex, model, proj, view, eye) => {
    gl.useProgram(texProg);
    const U = (n) => gl.getUniformLocation(texProg, n);
    gl.uniformMatrix4fv(U('uProj'), false, proj);
    gl.uniformMatrix4fv(U('uView'), false, view);
    gl.uniformMatrix4fv(U('uModel'), false, model);
    gl.uniform3fv(U('uCamPos'), eye);
    gl.uniform3fv(U('uFogColor'), FOG_COLOR);
    gl.uniform1f(U('uFogNear'), FOG_NEAR);
    gl.uniform1f(U('uFogFar'), FOG_FAR);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(U('uTex'), 0);

    const aPos = gl.getAttribLocation(texProg, 'aPos');
    const aUV = gl.getAttribLocation(texProg, 'aUV');
    gl.enableVertexAttribArray(aPos); gl.enableVertexAttribArray(aUV);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vboPos); gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vboUV); gl.vertexAttribPointer(aUV, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);

    // restore lit attribute state for subsequent lit draws
    gl.useProgram(litProg);
  };

  const cleanup = () => {
    disposed = true;
    if (raf) cancelAnimationFrame(raf); raf = 0;
  };

  return { el, start, dispose: cleanup };
}

function norm3(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }

function makeFieldMesh(gl) {
  const hw = FIELD_W / 2, hd = FIELD_D / 2, y = 0.02;
  const verts = new Float32Array([
    -hw, y, hd, hw, y, hd, hw, y, -hd, -hw, y, -hd, -hw, y, hd, hw, y, -hd,
  ]);
  const uvs = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 1]);
  return { vboPos: buffer(gl, gl.ARRAY_BUFFER, verts), vboUV: buffer(gl, gl.ARRAY_BUFFER, uvs), count: 6 };
}

function makeScoreboardMesh(gl, outerR) {
  const w = 14, h = 3.5, y = 9.5;
  const x = outerR + 1.2; // outside outer wall, facing -X
  // CCW when viewed from -X... culling disabled, orientation irrelevant for rendering
  const verts = new Float32Array([
    x, y, w / 2, x, y, -w / 2, x, y + h, -w / 2, x, y + h, w / 2, x, y, w / 2, x, y + h, -w / 2,
  ]);
  const uvs = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 1]);
  return { vboPos: buffer(gl, gl.ARRAY_BUFFER, verts), vboUV: buffer(gl, gl.ARRAY_BUFFER, uvs), count: 6 };
}
