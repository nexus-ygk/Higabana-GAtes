// Higanbana Gates v1.0: the map. Lanes, river, jungle paths and bases are carved out of solid forest; everything not carved is wall.
// The Azure side (team 0, bottom left) is defined here and the Crimson side (team 1, top right) is its point mirror.
// Also: walkable mask, A* pathfinding, brush, terrain mesh, decor (trees, lanterns, torii, flowers) and the fog-of-war shader patch.
'use strict';
const MAPN = 200; // world size; fine mask is 1 unit per cell
const mir = (p) => [MAPN - p[0], MAPN - p[1]];
const LANES = [
  [[24, 176], [19, 152], [18, 136], [18, 40], [22, 28], [28, 22], [40, 18], [136, 18], [152, 19], [176, 24]], // top
  [[24, 176], [41, 159], [60, 140], [100, 100], [140, 60], [159, 41], [176, 24]], // mid
  [[24, 176], [48, 181], [64, 182], [160, 182], [172, 178], [178, 172], [182, 160], [182, 64], [181, 48], [176, 24]] // bot
];
const LANE_HALF = 5.5;
const BASE = [{ x: 20, z: 180 }, { x: 180, z: 20 }];
const FOUNTAIN = [{ x: 8, z: 192 }, { x: 192, z: 8 }];
const NEXUS_POS = [24, 176];
// structures for team 0 (team 1 mirrored): lane 0 top, 1 mid, 2 bot
const TOWERS0 = [
  { tier: 'outer', lane: 0, x: 18, z: 62 }, { tier: 'inner', lane: 0, x: 18, z: 104 }, { tier: 'inhib', lane: 0, x: 19, z: 139 },
  { tier: 'outer', lane: 1, x: 80, z: 120 }, { tier: 'inner', lane: 1, x: 65, z: 135 }, { tier: 'inhib', lane: 1, x: 50, z: 150 },
  { tier: 'outer', lane: 2, x: 138, z: 182 }, { tier: 'inner', lane: 2, x: 96, z: 182 }, { tier: 'inhib', lane: 2, x: 61, z: 181 },
  { tier: 'nexus', lane: -1, x: 30, z: 165 }, { tier: 'nexus', lane: -1, x: 35, z: 170 }
];
const INHIBS0 = [{ lane: 0, x: 20, z: 151 }, { lane: 1, x: 40, z: 160 }, { lane: 2, x: 49, z: 180 }];
const RIVER = [[25, 25], [175, 175]];
const CORRIDORS0 = [
  [[18, 80], [32, 88]], [[32, 88], [44, 106]], [[44, 106], [60, 94]], [[60, 94], [74, 80]], [[44, 106], [58, 118]], [[58, 118], [76, 124]],
  [[44, 106], [30, 124]], [[30, 124], [18, 124]], [[30, 124], [29, 152]], [[96, 132], [104, 152]], [[104, 152], [120, 164]], [[120, 164], [127, 182]],
  [[96, 132], [84, 116]], [[96, 132], [118, 122]], [[104, 152], [80, 160]], [[80, 160], [46, 170]], [[60, 94], [64, 76]]
];
const CLEARINGS0 = [[32, 88, 6], [44, 106, 7], [60, 94, 6.5], [96, 132, 6.5], [104, 152, 7], [120, 164, 6.5], [28, 32, 4.5], [64, 64, 10], [136, 136, 10]];
// brush patches: each is a list of circles [x, z, r]; mirrored for the other side
const BRUSH0 = [
  [[13.5, 50, 2.2], [13.5, 54, 2.2]], [[26, 32, 2.6], [29, 34, 2]], [[124, 187, 2.2], [128, 187, 2.2]], [[88, 106, 2.1], [90, 108, 1.6]],
  [[80, 84, 2.2], [82, 87, 1.8]], [[118, 122, 2.2], [115, 120, 1.6]], [[36, 97, 2], [38, 99, 1.6]], [[92, 156, 2], [95, 155, 1.6]], [[22, 120, 2.0]]
];
const WALK = new Uint8Array(MAPN * MAPN); // 1 = walkable
const ZONE = new Uint8Array(MAPN * MAPN); // 0 wall, 1 jungle floor, 2 lane, 3 river, 4 base, 5 pit
const BRUSHID = new Int16Array(MAPN * MAPN).fill(-1);
let BRUSHES = []; // [{circles, cx, cz}]
const cellOf = (x, z) => { const i = Math.floor(x), j = Math.floor(z); return (i < 0 || j < 0 || i >= MAPN || j >= MAPN) ? -1 : j * MAPN + i; };
function isWalk(x, z) { const c = cellOf(x, z); return c >= 0 && WALK[c] === 1; }
function brushAt(x, z) { const c = cellOf(x, z); return c >= 0 ? BRUSHID[c] : -1; }
function zoneAt(x, z) { const c = cellOf(x, z); return c >= 0 ? ZONE[c] : 0; }
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz; let t = l2 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0; t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - ax - t * dx, pz - az - t * dz);
}
function carveCap(a, b, r, zone) {
  const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0]) - r - 1)), x1 = Math.min(MAPN - 1, Math.ceil(Math.max(a[0], b[0]) + r + 1));
  const z0 = Math.max(0, Math.floor(Math.min(a[1], b[1]) - r - 1)), z1 = Math.min(MAPN - 1, Math.ceil(Math.max(a[1], b[1]) + r + 1));
  for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) if (segDist(i + 0.5, j + 0.5, a[0], a[1], b[0], b[1]) <= r) {
    const c = j * MAPN + i; WALK[c] = 1; if (zone > ZONE[c] || ZONE[c] === 0) ZONE[c] = (ZONE[c] === 4 || ZONE[c] === 5) ? ZONE[c] : zone;
  }
}
function carveCircle(x, z, r, zone) { carveCap([x, z], [x, z], r, zone); }
function buildMask() {
  WALK.fill(0); ZONE.fill(0); BRUSHID.fill(-1);
  const both = (f) => { f(false); f(true); };
  both((m) => { const M = m ? mir : (p) => p; for (const s of CORRIDORS0) carveCap(M(s[0]), M(s[1]), 3.2, 1); for (const c of CLEARINGS0) { const p = M(c); carveCircle(p[0], p[1], c[2], 1); } });
  carveCap(RIVER[0], RIVER[1], 6.5, 3);
  for (const L of LANES) for (let i = 0; i < L.length - 1; i++) carveCap(L[i], L[i + 1], LANE_HALF, 2);
  for (const b of BASE) carveCircle(b.x, b.z, 30, 4);
  carveCircle(FOUNTAIN[0].x, FOUNTAIN[0].z, 8, 4); carveCircle(FOUNTAIN[1].x, FOUNTAIN[1].z, 8, 4);
  for (const p of [[64, 64], [136, 136]]) { for (let j = -11; j <= 11; j++) for (let i = -11; i <= 11; i++) { if (i * i + j * j <= 100) { const c = cellOf(p[0] + i, p[1] + j); if (c >= 0) { WALK[c] = 1; ZONE[c] = 5; } } } }
  // keep a 2-cell border solid
  for (let j = 0; j < MAPN; j++) for (let i = 0; i < MAPN; i++) if (i < 2 || j < 2 || i >= MAPN - 2 || j >= MAPN - 2) WALK[j * MAPN + i] = 0;
  BRUSHES = [];
  const addB = (circles) => {
    const id = BRUSHES.length; let cx = 0, cz = 0;
    for (const c of circles) { cx += c[0]; cz += c[1]; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const x = c[0] + i, z = c[1] + j; if (Math.hypot(Math.floor(x) + 0.5 - c[0], Math.floor(z) + 0.5 - c[1]) <= c[2]) { const k = cellOf(x, z); if (k >= 0 && WALK[k]) BRUSHID[k] = id; } } }
    BRUSHES.push({ circles, cx: cx / circles.length, cz: cz / circles.length });
  };
  for (const b of BRUSH0) { addB(b); addB(b.map((c) => [MAPN - c[0], MAPN - c[1], c[2]])); }
}
buildMask();

// ---------------------------------------------------------------- pathfinding (A* on a 2-unit grid, then string pulling on the fine mask)
const NN = 100, NAV = new Uint8Array(NN * NN);
for (let j = 0; j < NN; j++) for (let i = 0; i < NN; i++) {
  let n = 0; for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) n += WALK[(j * 2 + b) * MAPN + i * 2 + a];
  NAV[j * NN + i] = n >= 3 ? 1 : 0;
}
const AG = new Float32Array(NN * NN), AF = new Int32Array(NN * NN), AST = new Int32Array(NN * NN); let ASTAMP = 1;
const HEAP = new Int32Array(NN * NN * 2), HF = new Float32Array(NN * NN * 2);
function navNear(i, j) {
  if (i >= 0 && j >= 0 && i < NN && j < NN && NAV[j * NN + i]) return j * NN + i;
  for (let r = 1; r < 20; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue; const a = i + di, b = j + dj;
    if (a >= 0 && b >= 0 && a < NN && b < NN && NAV[b * NN + a]) return b * NN + a;
  }
  return -1;
}
function lineWalk(ax, az, bx, bz, pad) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.45); pad = pad || 0;
  for (let k = 1; k <= n; k++) {
    const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n;
    if (!isWalk(x, z)) return false;
    if (pad && (!isWalk(x + pad, z) || !isWalk(x - pad, z) || !isWalk(x, z + pad) || !isWalk(x, z - pad))) return false;
  }
  return true;
}
function nearestWalk(x, z) {
  if (isWalk(x, z)) return [x, z];
  for (let r = 0.5; r < 25; r += 0.5) for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (isWalk(px, pz)) return [px, pz]; }
  return [x, z];
}
// returns list of [x, z] waypoints (excluding start) or null
function findPath(sx, sz, tx, tz) {
  const t = nearestWalk(tx, tz); tx = t[0]; tz = t[1];
  if (lineWalk(sx, sz, tx, tz, 0.4)) return [[tx, tz]];
  const s = navNear(Math.floor(sx / 2), Math.floor(sz / 2)), g = navNear(Math.floor(tx / 2), Math.floor(tz / 2));
  if (s < 0 || g < 0) return [[tx, tz]];
  ASTAMP++; if (ASTAMP > 2e9) { ASTAMP = 1; AST.fill(0); }
  const gi = g % NN, gj = (g / NN) | 0;
  let hn = 0;
  const push = (n, f) => { let k = hn++; HEAP[k] = n; HF[k] = f; while (k > 0) { const p = (k - 1) >> 1; if (HF[p] <= HF[k]) break; const tn = HEAP[p], tf = HF[p]; HEAP[p] = HEAP[k]; HF[p] = HF[k]; HEAP[k] = tn; HF[k] = tf; k = p; } };
  const pop = () => { const r = HEAP[0]; hn--; HEAP[0] = HEAP[hn]; HF[0] = HF[hn]; let k = 0; for (;;) { const l = k * 2 + 1, rr = l + 1; let m = k; if (l < hn && HF[l] < HF[m]) m = l; if (rr < hn && HF[rr] < HF[m]) m = rr; if (m === k) break; const tn = HEAP[m], tf = HF[m]; HEAP[m] = HEAP[k]; HF[m] = HF[k]; HEAP[k] = tn; HF[k] = tf; k = m; } return r; };
  const h = (n) => { const dx = Math.abs(n % NN - gi), dz = Math.abs(((n / NN) | 0) - gj); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
  AST[s] = ASTAMP; AG[s] = 0; AF[s] = -1; push(s, h(s));
  let found = false, iter = 0;
  const closed = new Set();
  while (hn > 0 && iter++ < 12000) {
    const n = pop(); if (n === g) { found = true; break; }
    if (closed.has(n)) continue; closed.add(n);
    const i = n % NN, j = (n / NN) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue; const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= NN || b >= NN) continue;
      const m = b * NN + a; if (!NAV[m]) continue;
      if (di && dj && (!NAV[j * NN + a] || !NAV[b * NN + i])) continue;
      const ng = AG[n] + (di && dj ? 1.414 : 1);
      if (AST[m] !== ASTAMP || ng < AG[m]) { AST[m] = ASTAMP; AG[m] = ng; AF[m] = n; push(m, ng + h(m)); }
    }
  }
  if (!found) return [[tx, tz]];
  const raw = []; for (let n = g; n !== -1 && n !== s; n = AF[n]) raw.push([(n % NN) * 2 + 1, ((n / NN) | 0) * 2 + 1]);
  raw.reverse(); raw.push([tx, tz]);
  // string pull
  const out = []; let cx = sx, cz = sz, k = 0;
  while (k < raw.length) {
    let far = k; for (let q = raw.length - 1; q > k; q--) if (lineWalk(cx, cz, raw[q][0], raw[q][1], 0.4)) { far = q; break; }
    out.push(raw[far]); cx = raw[far][0]; cz = raw[far][1]; k = far + 1;
  }
  return out;
}

// ---------------------------------------------------------------- height field (shared by sim for unit y and by the terrain mesh)
const HN = MAPN + 1, HGT = new Float32Array(HN * HN);
(function buildHeights() {
  const wall = new Float32Array(MAPN * MAPN), riv = new Float32Array(MAPN * MAPN);
  for (let c = 0; c < MAPN * MAPN; c++) { wall[c] = WALK[c] ? 0 : 1; riv[c] = ZONE[c] === 3 ? 1 : 0; }
  const blur = (a, r) => { const t = new Float32Array(a.length); for (let pass = 0; pass < 2; pass++) { for (let j = 0; j < MAPN; j++) for (let i = 0; i < MAPN; i++) { let s = 0, n = 0; for (let k = -r; k <= r; k++) { const ii = i + k; if (ii >= 0 && ii < MAPN) { s += a[j * MAPN + ii]; n++; } } t[j * MAPN + i] = s / n; } for (let j = 0; j < MAPN; j++) for (let i = 0; i < MAPN; i++) { let s = 0, n = 0; for (let k = -r; k <= r; k++) { const jj = j + k; if (jj >= 0 && jj < MAPN) { s += t[jj * MAPN + i]; n++; } } a[j * MAPN + i] = s / n; } } };
  blur(wall, 2); blur(riv, 2);
  const at = (a, i, j) => a[Math.min(MAPN - 1, Math.max(0, j)) * MAPN + Math.min(MAPN - 1, Math.max(0, i))];
  for (let j = 0; j < HN; j++) for (let i = 0; i < HN; i++) {
    const w = (at(wall, i - 1, j - 1) + at(wall, i, j - 1) + at(wall, i - 1, j) + at(wall, i, j)) / 4;
    const r = (at(riv, i - 1, j - 1) + at(riv, i, j - 1) + at(riv, i - 1, j) + at(riv, i, j)) / 4;
    const s = Math.max(0, Math.min(1, (w - 0.25) / 0.5)); const sm = s * s * (3 - 2 * s);
    const n = Math.sin(i * 0.37 + j * 0.11) * Math.cos(j * 0.29 - i * 0.07);
    HGT[j * HN + i] = sm * (3.0 + n * 0.8) - r * 0.62 * (1 - sm);
  }
})();
function groundY(x, z) {
  x = Math.max(0, Math.min(MAPN - 0.001, x)); z = Math.max(0, Math.min(MAPN - 0.001, z));
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
  const a = HGT[j * HN + i], b = HGT[j * HN + i + 1], c = HGT[(j + 1) * HN + i], d = HGT[(j + 1) * HN + i + 1];
  return (a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + d * fx) * fz;
}

// ---------------------------------------------------------------- seeded random for decor
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- fog of war shader patch: darkens what your team can't see
const FOG = { tex: null, data: null, N: 128 };
function fogInit() {
  FOG.data = new Uint8Array(FOG.N * FOG.N * 4).fill(255);
  FOG.tex = new THREE.DataTexture(FOG.data, FOG.N, FOG.N, THREE.RGBAFormat); FOG.tex.magFilter = THREE.LinearFilter; FOG.tex.minFilter = THREE.LinearFilter; FOG.tex.needsUpdate = true;
}
function fogMat(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.fogMap = { value: FOG.tex };
    sh.vertexShader = 'varying vec2 vFogUv;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vec4 fwp = modelMatrix * vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n fwp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);\n#endif\n vFogUv = fwp.xz / 200.0;');
    sh.fragmentShader = 'uniform sampler2D fogMap;\nvarying vec2 vFogUv;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n float fv = texture2D(fogMap, vFogUv).r;\n gl_FragColor.rgb *= mix(0.36, 1.0, fv);\n gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * vec3(0.8, 0.85, 1.05), 1.0 - fv);');
  };
  mat.customProgramCacheKey = () => 'fog';
  return mat;
}

// ---------------------------------------------------------------- terrain + decor meshes
function noiseTex(size, base, vari, seed, fn) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); const R = mulberry(seed);
  g.fillStyle = base; g.fillRect(0, 0, size, size);
  for (let i = 0; i < size * size / 6; i++) { const v = (R() - 0.5) * vari; g.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v)})`; g.fillRect(R() * size, R() * size, 1 + R() * 2, 1 + R() * 2); }
  if (fn) fn(g, R, size);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function buildTerrain(scene) {
  const geo = new THREE.PlaneGeometry(MAPN, MAPN, MAPN, MAPN); geo.rotateX(-Math.PI / 2); geo.translate(MAPN / 2, 0, MAPN / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), uv = geo.attributes.uv;
  const R = mulberry(7);
  const cGrass = new THREE.Color(0x3f6a2c), cGrass2 = new THREE.Color(0x52803a), cLane = new THREE.Color(0x9a8566), cBase = new THREE.Color(0x8c8a90), cRiver = new THREE.Color(0x6a7d6a), cWall = new THREE.Color(0x3a3a34), cMoss = new THREE.Color(0x2a4a24), cPit = new THREE.Color(0x6a6a5a), tmp = new THREE.Color();
  const zoneNear = (x, z) => { const c = [0, 0, 0, 0, 0, 0]; for (let dj = -1; dj <= 0; dj++) for (let di = -1; di <= 0; di++) c[zoneAt(x + di + 0.5, z + dj + 0.5)]++; let b = 0; for (let k = 1; k < 6; k++) if (c[k] > c[b] || (b === 0 && c[k] > 0 && c[k] >= c[0] - 1)) b = k; return b; };
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k), z = pos.getZ(k), i = Math.round(x), j = Math.round(z), h = HGT[j * HN + i];
    pos.setY(k, h); uv.setXY(k, x / 6, z / 6);
    const zn = zoneNear(i, j), n = R();
    if (h > 0.6) { tmp.copy(cWall).lerp(cMoss, Math.min(1, h / 3) * 0.8 + n * 0.2); }
    else if (zn === 2) { tmp.copy(cLane).lerp(cGrass, n * 0.12); }
    else if (zn === 4) { tmp.copy(cBase).lerp(cLane, 0.25 + n * 0.1); }
    else if (zn === 3) { tmp.copy(cRiver).lerp(cGrass, 0.1 + n * 0.1); }
    else if (zn === 5) { tmp.copy(cPit).lerp(cRiver, n * 0.3); }
    else { tmp.copy(cGrass).lerp(cGrass2, n); }
    if (h > 0.25 && h <= 0.6) tmp.lerp(cWall, 0.5);
    col[k * 3] = tmp.r; col[k * 3 + 1] = tmp.g; col[k * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const tex = noiseTex(256, '#b8b8b8', 0.35, 3, (g, R2, s) => { for (let i = 0; i < 400; i++) { g.strokeStyle = `rgba(40,60,20,${0.15 + R2() * 0.2})`; g.beginPath(); const x = R2() * s, y = R2() * s; g.moveTo(x, y); g.lineTo(x + (R2() - 0.5) * 4, y - 3 - R2() * 4); g.stroke(); } });
  const mat = fogMat(new THREE.MeshLambertMaterial({ vertexColors: true, map: tex }));
  const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = false; scene.add(mesh);
  // water
  const wg = new THREE.PlaneGeometry(MAPN, MAPN); wg.rotateX(-Math.PI / 2); wg.translate(MAPN / 2, -0.42, MAPN / 2);
  const wtex = noiseTex(128, '#5aa0c8', 0.25, 11, (g, R2, s) => { for (let i = 0; i < 60; i++) { g.strokeStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); const x = R2() * s, y = R2() * s; g.arc(x, y, 3 + R2() * 8, 0, Math.PI * 0.6); g.stroke(); } });
  wtex.repeat.set(30, 30);
  const water = new THREE.Mesh(wg, fogMat(new THREE.MeshLambertMaterial({ color: 0x4f8fb8, map: wtex, transparent: true, opacity: 0.6 })));
  scene.add(water);
  return { mesh, water, wtex };
}
// merged static decor: trees on walls, rocks, stone lanterns along lanes, torii gates, higanbana (red spider lily) clumps
function buildDecor(scene) {
  const parts = []; const R = mulberry(21); const tmpM = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const add = (g, color, x, y, z, ry, sx, sy, sz) => {
    const gg = g.clone().toNonIndexed ? g.clone() : g.clone(); q.setFromEuler(new THREE.Euler(0, ry || 0, 0)); s.set(sx || 1, sy || sx || 1, sz || sx || 1); p.set(x, y, z);
    tmpM.compose(p, q, s); gg.applyMatrix4(tmpM);
    const n = gg.attributes.position.count, c = new Float32Array(n * 3), cc = new THREE.Color(color);
    for (let k = 0; k < n; k++) { const v = 0.85 + Math.random() * 0.15; c[k * 3] = cc.r * v; c[k * 3 + 1] = cc.g * v; c[k * 3 + 2] = cc.b * v; }
    gg.setAttribute('color', new THREE.BufferAttribute(c, 3)); if (gg.attributes.uv) gg.deleteAttribute('uv'); parts.push(gg.index ? gg.toNonIndexed() : gg);
  };
  const cone = new THREE.ConeGeometry(1, 1, 7), cyl = new THREE.CylinderGeometry(1, 1, 1, 6), ico = new THREE.IcosahedronGeometry(1, 0), box = new THREE.BoxGeometry(1, 1, 1), dod = new THREE.DodecahedronGeometry(1, 0);
  // trees
  for (let j = 2; j < MAPN - 2; j += 3) for (let i = 2; i < MAPN - 2; i += 3) {
    const x = i + R() * 3, z = j + R() * 3, h = groundY(x, z); if (h < 1.6 || R() < 0.25) continue;
    const kind = R(), sc = 0.8 + R() * 0.7;
    if (kind < 0.55) { add(cyl, 0x4a3424, x, h + 0.8 * sc, z, 0, 0.18 * sc, 1.6 * sc); add(cone, 0x1f4a2a, x, h + 2.4 * sc, z, R() * 3, 1.5 * sc, 2.6 * sc); add(cone, 0x255a30, x, h + 3.6 * sc, z, R() * 3, 1.05 * sc, 2.0 * sc); }
    else if (kind < 0.85) { add(cyl, 0x4a3020, x, h + 1.0 * sc, z, 0, 0.2 * sc, 2 * sc); const mc = [0xb83a24, 0xd0562a, 0x9a2a20, 0xe07a30][Math.floor(R() * 4)]; add(ico, mc, x, h + 2.6 * sc, z, R() * 3, 1.7 * sc, 1.3 * sc); add(ico, mc, x + 0.7 * sc, h + 3.2 * sc, z + 0.3, R() * 3, 1.1 * sc, 0.9 * sc); }
    else add(dod, 0x6a6a64, x, h + 0.3, z, R() * 3, 1.0 + R() * 1.2, 0.7 + R() * 0.6);
  }
  // stone lanterns along lanes and rocks on lane edges
  const lantern = (x, z) => { const h = groundY(x, z); add(box, 0x9a968c, x, h + 0.15, z, 0, 0.9, 0.3, 0.9); add(cyl, 0x9a968c, x, h + 0.75, z, 0, 0.18, 0.9); add(box, 0xb0a898, x, h + 1.35, z, 0.785, 0.7, 0.5, 0.7); add(box, 0xffd070, x, h + 1.35, z, 0.785, 0.4, 0.3, 0.4); add(cone, 0x8a867c, x, h + 1.8, z, 0.785, 0.75, 0.45); };
  for (const L of LANES) for (let i = 0; i < L.length - 1; i++) {
    const a = L[i], b = L[i + 1], d = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / d, nz = (b[0] - a[0]) / d;
    for (let t = 14; t < d - 6; t += 22) { for (const sgn of [-1, 1]) { const x = a[0] + (b[0] - a[0]) * t / d + nx * sgn * (LANE_HALF + 0.8), z = a[1] + (b[1] - a[1]) * t / d + nz * sgn * (LANE_HALF + 0.8); if (R() < 0.45 && !isWalk(x, z) === false) lantern(x, z); else if (R() < 0.5) add(dod, 0x77746c, x, groundY(x, z) + 0.2, z, R() * 3, 0.6 + R() * 0.5, 0.5); } }
  }
  // torii gates at the mid river crossing and at each base mouth
  const torii = (x, z, ry, sc) => {
    const h = groundY(x, z), c = 0xc8202a, cx = Math.cos(ry), sx = Math.sin(ry);
    for (const sg of [-1, 1]) add(cyl, c, x + cx * sg * 3 * sc, h + 2.5 * sc, z - sx * sg * 3 * sc, 0, 0.28 * sc, 5 * sc);
    add(box, 0x1a1a1a, x, h + 5.2 * sc, z, ry, 8.4 * sc, 0.45 * sc, 0.6 * sc); add(box, c, x, h + 4.4 * sc, z, ry, 7 * sc, 0.3 * sc, 0.4 * sc);
  };
  torii(100, 100, Math.PI / 4, 1.1); torii(44, 156, Math.PI / 4, 1); torii(156, 44, Math.PI / 4, 1);
  // red spider lily clumps along lane and river edges
  const lily = new THREE.ConeGeometry(0.06, 0.5, 3);
  for (let n = 0; n < 2600; n++) {
    const x = 3 + R() * 194, z = 3 + R() * 194, c = cellOf(x, z); if (c < 0 || !WALK[c] || ZONE[c] === 2 || ZONE[c] === 4 || BRUSHID[c] >= 0) continue;
    const near = !isWalk(x + 2, z) || !isWalk(x - 2, z) || !isWalk(x, z + 2) || !isWalk(x, z - 2); if (!near && R() < 0.8) continue;
    const h = groundY(x, z); for (let k = 0; k < 4; k++) { const ox = (R() - 0.5) * 0.8, oz = (R() - 0.5) * 0.8; add(cyl, 0x2a6a20, x + ox, h + 0.2, z + oz, 0, 0.02, 0.4); add(lily, R() < 0.9 ? 0xe0182a : 0xffffff, x + ox, h + 0.45, z + oz, R() * 3, 2.5, 0.5, 2.5); }
  }
  const merged = mergeGeos(parts);
  const mesh = new THREE.Mesh(merged, fogMat(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })));
  scene.add(mesh);
  // brush: instanced tufts
  const tuft = new THREE.ConeGeometry(0.35, 1.5, 4); tuft.translate(0, 0.75, 0);
  const spots = [];
  for (const b of BRUSHES) for (const c of b.circles) for (let k = 0; k < c[2] * c[2] * 5; k++) { const a = R() * Math.PI * 2, r = Math.sqrt(R()) * c[2], x = c[0] + Math.cos(a) * r, z = c[1] + Math.sin(a) * r; if (brushAt(x, z) >= 0) spots.push([x, z]); }
  const im = new THREE.InstancedMesh(tuft, fogMat(new THREE.MeshLambertMaterial({ color: 0x3d7a2e, flatShading: true })), spots.length);
  spots.forEach((sp, k) => { q.setFromEuler(new THREE.Euler((R() - 0.5) * 0.5, R() * 6, (R() - 0.5) * 0.5)); s.set(0.8 + R() * 0.6, 0.8 + R() * 0.7, 0.8 + R() * 0.6); p.set(sp[0], groundY(sp[0], sp[1]), sp[1]); tmpM.compose(p, q, s); im.setMatrixAt(k, tmpM); im.setColorAt(k, new THREE.Color().setHSL(0.27 + R() * 0.05, 0.55, 0.25 + R() * 0.12)); });
  scene.add(im);
  return { mesh, brush: im };
}
// merge non-indexed geometries with position, normal, color
function mergeGeos(list) {
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3); let o = 0;
  for (const g of list) { if (!g.attributes.normal) g.computeVertexNormals(); P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); C.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); out.setAttribute('color', new THREE.BufferAttribute(C, 3));
  return out;
}
// minimap background (drawn once)
function drawMinimapBase(size) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); const img = g.createImageData(size, size); const k = MAPN / size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const z = zoneAt(x * k + 0.5, y * k + 0.5), w = isWalk(x * k + 0.5, y * k + 0.5), b = brushAt(x * k + 0.5, y * k + 0.5) >= 0;
    let col = w ? [62, 100, 46] : [28, 38, 26];
    if (z === 2) col = [140, 124, 96]; else if (z === 4) col = [120, 118, 124]; else if (z === 3) col = [70, 120, 150]; else if (z === 5) col = [90, 96, 80];
    if (b) col = [40, 80, 34];
    const i = (y * size + x) * 4; img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); return c;
}
