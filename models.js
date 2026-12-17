// Higanbana Gates v1.0: code-built models and effects. Champions are jointed rigs (hips, legs with knees, torso, arms with elbows,
// head) dressed per champion, with idle / walk / attack / cast / death animation. Minions are instanced (one draw call per type and team).
// Towers, seal stones (inhibitors), the Heart Shrine (nexus), jungle monsters, projectiles, particles and ground decals.
'use strict';
const MATS = new Map();
function M(color, o) {
  o = o || {}; const k = color + '|' + JSON.stringify(o);
  if (!MATS.has(k)) { const m = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.75, metalness: 0.05, flatShading: true }, o)); MATS.set(k, m); }
  return MATS.get(k);
}
const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1), sph: new THREE.SphereGeometry(1, 10, 8), sphL: new THREE.SphereGeometry(1, 6, 5), cyl: new THREE.CylinderGeometry(1, 1, 1, 10), cyl6: new THREE.CylinderGeometry(1, 1, 1, 6),
  cone: new THREE.ConeGeometry(1, 1, 8), cone4: new THREE.ConeGeometry(1, 1, 4), ico: new THREE.IcosahedronGeometry(1, 0), oct: new THREE.OctahedronGeometry(1, 0), tor: new THREE.TorusGeometry(1, 0.15, 6, 16), dod: new THREE.DodecahedronGeometry(1, 0)
};
// mesh helper: geometry, material, position, scale, rotation
function mk(g, m, p, s, r) { const o = new THREE.Mesh(GEO[g] || g, m); if (p) o.position.set(p[0], p[1], p[2]); if (s != null) { if (typeof s === 'number') o.scale.setScalar(s); else o.scale.set(s[0], s[1], s[2]); } if (r) o.rotation.set(r[0], r[1], r[2]); o.castShadow = false; return o; }
function grp(p, r) { const g = new THREE.Group(); if (p) g.position.set(p[0], p[1], p[2]); if (r) g.rotation.set(r[0], r[1], r[2]); return g; }

// ---------------------------------------------------------------- humanoid rig
// o: skin, top, bottom, accent, belt, shoes, bulk, height, skirt (hakama), sleeves (wide), hair, hairLen
function rig(o) {
  const R = { root: grp(), body: grp() }; R.root.add(R.body);
  const bulk = o.bulk || 1;
  const skin = M(o.skin || 0xf0c8a0), top = M(o.top), bot = M(o.bottom), acc = M(o.accent), shoe = M(o.shoes || 0x2a2220);
  R.hips = grp([0, 1.0, 0]); R.body.add(R.hips);
  R.hips.add(mk('box', bot, [0, 0, 0], [0.42 * bulk, 0.22, 0.26 * bulk]));
  if (o.belt) R.hips.add(mk('box', M(o.belt), [0, 0.1, 0], [0.46 * bulk, 0.09, 0.3 * bulk]));
  for (const s of [-1, 1]) {
    const leg = grp([0.12 * s * bulk, -0.05, 0]); R.hips.add(leg);
    leg.add(mk('cyl', bot, [0, -0.24, 0], [0.1 * bulk, 0.5, 0.1 * bulk]));
    const knee = grp([0, -0.48, 0]); leg.add(knee);
    knee.add(mk('cyl', bot, [0, -0.22, 0], [0.085 * bulk, 0.46, 0.085 * bulk]));
    knee.add(mk('box', shoe, [0, -0.46, 0.05], [0.13 * bulk, 0.08, 0.26]));
    if (s < 0) { R.legL = leg; R.kneeL = knee; } else { R.legR = leg; R.kneeR = knee; }
  }
  if (o.skirt) { const sk = mk(new THREE.CylinderGeometry(0.22 * bulk, 0.4 * bulk, 0.78, 10, 1, true), M(o.bottom, { side: THREE.DoubleSide }), [0, -0.36, 0]); R.hips.add(sk); R.skirt = sk; }
  R.torso = grp([0, 0.1, 0]); R.hips.add(R.torso);
  R.torso.add(mk('cyl', top, [0, 0.33, 0], [0.24 * bulk, 0.66, 0.17 * bulk]));
  R.torso.add(mk('box', top, [0, 0.52, 0], [0.56 * bulk, 0.22, 0.3 * bulk]));
  R.neck = grp([0, 0.68, 0]); R.torso.add(R.neck);
  R.neck.add(mk('cyl', skin, [0, 0.05, 0], [0.07, 0.12, 0.07]));
  R.head = grp([0, 0.22, 0]); R.neck.add(R.head);
  R.head.add(mk('sph', skin, [0, 0, 0], [0.17, 0.2, 0.18]));
  // eyes
  for (const s of [-1, 1]) R.head.add(mk('box', M(0x1a1410), [0.065 * s, 0.02, 0.16], [0.045, 0.03, 0.02]));
  if (o.hair) {
    R.head.add(mk('sph', M(o.hair), [0, 0.05, -0.02], [0.185, 0.19, 0.19]));
    if (o.hairLen) { const tail = mk('box', M(o.hair), [0, -0.25 - o.hairLen * 0.2, -0.15], [0.2, 0.4 + o.hairLen * 0.4, 0.06]); R.head.add(tail); R.hairTail = tail; }
  }
  for (const s of [-1, 1]) {
    const arm = grp([0.3 * s * bulk, 0.55, 0]); R.torso.add(arm);
    if (o.sleeves) arm.add(mk('box', top, [0.02 * s, -0.25, 0], [0.24, 0.5, 0.3]));
    else arm.add(mk('cyl', top, [0, -0.19, 0], [0.075 * bulk, 0.4, 0.075 * bulk]));
    if (o.pauldron) arm.add(mk('box', M(o.pauldron), [0.06 * s, -0.05, 0], [0.26 * bulk, 0.3, 0.32 * bulk], [0, 0, 0.25 * s]));
    const elbow = grp([0, -0.38, 0]); arm.add(elbow);
    elbow.add(mk('cyl', o.sleeves ? skin : top, [0, -0.17, 0], [0.065 * bulk, 0.36, 0.065 * bulk]));
    const hand = grp([0, -0.38, 0]); elbow.add(hand);
    hand.add(mk('sph', skin, [0, 0, 0], [0.07, 0.08, 0.07]));
    if (s < 0) { R.armL = arm; R.elbowL = elbow; R.handL = hand; } else { R.armR = arm; R.elbowR = elbow; R.handR = hand; }
  }
  R.cur = {};
  return R;
}
// ---------------------------------------------------------------- champion builders
const CHAMP_BUILD = {
  tetsuo(R, team) {
    const steel = M(0x8a96a4, { metalness: 0.4, roughness: 0.5 }), lac = M(0x24406e), gold = M(0xd8b048, { metalness: 0.5, roughness: 0.4 });
    // armor plates: do (chest), kusazuri (skirt plates), kabuto helmet with crest
    R.torso.add(mk('box', lac, [0, 0.36, 0.1], [0.62, 0.5, 0.12]));
    for (let i = 0; i < 3; i++) R.torso.add(mk('box', steel, [0, 0.2 + i * 0.13, 0.17], [0.58, 0.05, 0.03]));
    for (const s of [-1, 0, 1]) R.hips.add(mk('box', lac, [s * 0.2, -0.2, 0.12 - Math.abs(s) * 0.05], [0.2, 0.36, 0.06], [0.15, s * 0.3, 0]));
    R.hips.add(mk('box', lac, [0, -0.2, -0.17], [0.5, 0.36, 0.06], [-0.15, 0, 0]));
    R.head.add(mk('sph', steel, [0, 0.08, 0], [0.22, 0.17, 0.22]));
    R.head.add(mk('cyl', steel, [0, -0.02, -0.03], [0.28, 0.06, 0.28]));
    R.head.add(mk('box', gold, [0, 0.27, 0.08], [0.32, 0.12, 0.02], [0.3, 0, 0]));
    R.head.add(mk('box', M(0x1a1a1a), [0, -0.06, 0.15], [0.2, 0.1, 0.04]));
    // tower shield on the left forearm
    const sh = grp([-0.12, -0.1, 0.08]); R.elbowL.add(sh);
    sh.add(mk('box', lac, [0, 0, 0], [0.08, 0.95, 0.62])); sh.add(mk('box', steel, [-0.045, 0, 0], [0.03, 0.85, 0.5]));
    sh.add(mk('cyl', gold, [-0.07, 0.05, 0], [0.12, 0.03, 0.12], [0, 0, Math.PI / 2]));
    R.shield = sh;
    // kanabo (studded iron club)
    const club = grp([0, -0.02, 0], [Math.PI / 2, 0, 0]); R.handR.add(club);
    club.add(mk('cyl', M(0x3a2a22), [0, 0.15, 0], [0.04, 0.35, 0.04]));
    club.add(mk('cyl6', M(0x2a2a2e, { metalness: 0.5 }), [0, 0.65, 0], [0.11, 0.75, 0.11]));
    for (let i = 0; i < 10; i++) club.add(mk('cone4', steel, [Math.cos(i * 2.4) * 0.11, 0.4 + i * 0.055, Math.sin(i * 2.4) * 0.11], 0.04, [0, 0, Math.PI / 2]));
    R.weapon = club;
  },
  kagerou(R) {
    const white = M(0xf4efe4), orange = M(0xff8a2a, { emissive: 0x401000 }), red = M(0xc8202a);
    R.hips.add(mk('box', orange, [0, 0.12, 0], [0.46, 0.12, 0.3]));
    // fox ears and mask
    for (const s of [-1, 1]) { R.head.add(mk('cone4', white, [0.11 * s, 0.24, -0.02], [0.07, 0.18, 0.05], [0, 0, -0.2 * s])); R.head.add(mk('cone4', orange, [0.11 * s, 0.23, 0.0], [0.04, 0.12, 0.02], [0, 0, -0.2 * s])); }
    R.head.add(mk('box', white, [0, 0.0, 0.16], [0.24, 0.22, 0.05]));
    R.head.add(mk('cone4', white, [0, -0.04, 0.22], [0.06, 0.14, 0.06], [Math.PI / 2, 0, 0]));
    for (const s of [-1, 1]) R.head.add(mk('box', red, [0.06 * s, 0.03, 0.19], [0.06, 0.015, 0.01], [0, 0, 0.3 * s]));
    // three tails
    R.tails = [];
    for (let k = 0; k < 3; k++) {
      const t = grp([(k - 1) * 0.12, -0.05, -0.16], [-0.9, (k - 1) * 0.5, 0]); R.hips.add(t);
      let parent = t;
      for (let i = 0; i < 4; i++) { const seg = grp([0, 0.18, 0]); parent.add(seg); seg.add(mk('sph', i === 3 ? white : orange, [0, 0.08, 0], [0.11 - i * 0.012, 0.15, 0.11 - i * 0.012])); parent = seg; R.tails.push(seg); }
    }
    // folding fan
    const fan = grp([0, -0.05, 0.05], [Math.PI / 2, 0, 0]); R.handR.add(fan);
    fan.add(mk(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 12, 1, false, -0.9, 1.8), M(0xfff4e0, { side: THREE.DoubleSide }), [0, 0, 0.15], 1, [Math.PI / 2, 0, 0]));
    R.weapon = fan;
    // foxfire orbs
    R.orbs = []; for (let i = 0; i < 2; i++) { const o = mk('sph', M(0xff9a3a, { emissive: 0xff6a10, emissiveIntensity: 1.2 }), [0, 1.6, 0], 0.09); R.root.add(o); R.orbs.push(o); }
  },
  yumiko(R) {
    const navy = M(0x2b2f4a), black = M(0x141418), leather = M(0x5a3a24);
    R.torso.add(mk('box', black, [0.05, 0.4, 0.13], [0.3, 0.3, 0.05], [0, 0.2, 0])); // chest guard
    R.hips.add(mk('box', M(0xffffff), [0, 0.12, 0.0], [0.46, 0.1, 0.3]));
    // quiver
    const q = grp([0.12, 0.35, -0.2], [0.3, 0, -0.35]); R.torso.add(q); q.add(mk('cyl', leather, [0, 0, 0], [0.08, 0.6, 0.08]));
    for (let i = 0; i < 4; i++) q.add(mk('cone4', M(0xf8f8f0), [(i % 2 - 0.5) * 0.06, 0.38, (i > 1 ? 0.03 : -0.03)], [0.03, 0.12, 0.01]));
    // long asymmetric yumi bow in the left hand
    const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; const y = -0.75 + t * 2.0; pts.push(new THREE.Vector3(0, y, -0.16 * Math.sin(t * Math.PI) + 0.04 * Math.sin(t * Math.PI * 3))); }
    const bow = grp([0, -0.02, 0.0], [Math.PI / 2, 0, 0]); R.handL.add(bow);
    const bowRot = grp([0, 0, 0], [-Math.PI / 2, 0, 0]); bow.add(bowRot);
    bowRot.add(mk(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.022, 5), M(0x3a2018)));
    const str = mk('cyl', M(0xeeeeee), [0, 0.25, 0.04], [0.004, 2.0, 0.004]); bowRot.add(str); R.bowString = str;
    R.weapon = bow;
    R.arrowNock = mk('cyl', M(0xd8d0b8), [0, -0.3, 0], [0.012, 0.8, 0.012]); R.handR.add(R.arrowNock);
  },
  kuro(R) {
    const black = M(0x1c1c22), red = M(0xc0202a), steel = M(0xc8c8d4, { metalness: 0.6, roughness: 0.3 });
    R.head.add(mk('box', black, [0, -0.06, 0.15], [0.3, 0.14, 0.06]));
    R.head.add(mk('sph', black, [0, 0.05, 0], [0.19, 0.18, 0.19]));
    R.head.add(mk('box', red, [0, 0.08, 0], [0.4, 0.05, 0.4]));
    // flowing scarf
    R.scarf = [];
    let par = grp([0, 0.62, -0.12]); R.torso.add(par);
    for (let i = 0; i < 5; i++) { const s = grp([0, 0, -0.18]); par.add(s); s.add(mk('box', red, [0, 0, -0.09], [0.16 - i * 0.015, 0.03, 0.2])); R.scarf.push(s); par = s; }
    R.torso.add(mk('box', red, [0, 0.62, 0], [0.34, 0.08, 0.3]));
    // twin kunai
    for (const h of [R.handL, R.handR]) { const k = grp([0, -0.02, 0.02], [Math.PI / 2, 0, 0]); h.add(k); k.add(mk('cyl', M(0x2a2020), [0, 0.05, 0], [0.02, 0.12, 0.02])); k.add(mk('tor', steel, [0, -0.04, 0], 0.035)); k.add(mk('cone4', steel, [0, 0.25, 0], [0.04, 0.28, 0.012])); if (h === R.handR) R.weapon = k; else R.weapon2 = k; }
  },
  hotaru(R) {
    const red = M(0xc8202a), white = M(0xffffff), gold = M(0xe8c050, { metalness: 0.4 });
    R.head.add(mk('box', white, [0, 0.0, -0.2], [0.08, 0.05, 0.05])); // hair tie
    R.head.add(mk('box', red, [0, 0.22, 0.02], [0.24, 0.04, 0.06]));
    // gohei staff with zigzag paper streamers
    const st = grp([0, -0.02, 0], [Math.PI / 2, 0, 0]); R.handR.add(st);
    st.add(mk('cyl', M(0x8a5a30), [0, 0.3, 0], [0.025, 1.6, 0.025]));
    st.add(mk('box', gold, [0, 1.1, 0], [0.06, 0.06, 0.06]));
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) st.add(mk('box', white, [s * (0.05 + (i % 2) * 0.05), 1.05 - i * 0.12, 0], [0.09, 0.1, 0.01], [0, 0, s * 0.5]));
    R.weapon = st;
    R.flies = []; for (let i = 0; i < 5; i++) { const f = mk('sph', M(0xd8ff70, { emissive: 0xb0ff40, emissiveIntensity: 1.4 }), [0, 1.5, 0], 0.045); R.root.add(f); R.flies.push(f); }
  },
  ryuga(R) {
    const red = M(0xa01c1c), gold = M(0xe0b040, { metalness: 0.5, roughness: 0.4 }), dark = M(0x2a1a14), steel = M(0xe8e8f0, { metalness: 0.7, roughness: 0.25 });
    R.torso.add(mk('box', red, [0, 0.38, 0.08], [0.6, 0.46, 0.18]));
    for (let i = 0; i < 4; i++) R.torso.add(mk('box', gold, [0, 0.2 + i * 0.1, 0.18], [0.6, 0.025, 0.02]));
    R.head.add(mk('sph', red, [0, 0.07, 0], [0.21, 0.15, 0.21]));
    R.head.add(mk('cyl', red, [0, -0.02, -0.04], [0.27, 0.05, 0.27]));
    for (const s of [-1, 1]) { const horn = grp([0.1 * s, 0.15, 0.08], [0.3, 0, -0.5 * s]); R.head.add(horn); horn.add(mk('cone', gold, [0, 0.18, 0], [0.04, 0.38, 0.04])); }
    R.head.add(mk('box', dark, [0, -0.07, 0.16], [0.22, 0.09, 0.04]));
    // cape
    const cape = grp([0, 0.62, -0.17]); R.torso.add(cape); cape.add(mk('box', M(0x6a1010, { side: THREE.DoubleSide }), [0, -0.5, 0], [0.55, 1.0, 0.03])); R.cape = cape;
    // katana
    const k = grp([0, -0.02, 0], [Math.PI / 2, 0, 0]); R.handR.add(k);
    k.add(mk('cyl', dark, [0, 0.0, 0], [0.025, 0.28, 0.025])); k.add(mk('cyl', gold, [0, 0.15, 0], [0.08, 0.02, 0.08]));
    k.add(mk('box', steel, [0, 0.62, 0.015], [0.025, 0.95, 0.05], [0.04, 0, 0]));
    R.weapon = k;
  },
  shiro(R) {
    const fur = M(0xd8dce4), blue = M(0x3a4a7a), straw = M(0xc8a860), steel = M(0xd0d8e8, { metalness: 0.6, roughness: 0.3 });
    for (const s of [-1, 1]) R.head.add(mk('cone4', fur, [0.1 * s, 0.22, -0.02], [0.07, 0.17, 0.05], [0, 0, -0.15 * s]));
    R.head.add(mk('cone4', fur, [0, -0.06, 0.18], [0.08, 0.15, 0.07], [Math.PI / 2, Math.PI / 4, 0]));
    R.head.add(mk('box', M(0x1a1a1a), [0, -0.04, 0.27], [0.04, 0.03, 0.03]));
    // straw kasa hat
    R.head.add(mk('cone', straw, [0, 0.24, 0], [0.42, 0.18, 0.42]));
    R.torso.add(mk('box', blue, [0, 0.33, 0], [0.52, 0.6, 0.32]));
    // tail
    R.tail = grp([0, -0.05, -0.15], [-1.1, 0, 0]); R.hips.add(R.tail);
    let par = R.tail; for (let i = 0; i < 4; i++) { const s = grp([0, 0.15, 0]); par.add(s); s.add(mk('sph', fur, [0, 0.07, 0], [0.1 - i * 0.012, 0.13, 0.1 - i * 0.012])); par = s; }
    // naginata
    const n = grp([0, -0.02, 0], [Math.PI / 2, 0, 0]); R.handR.add(n);
    n.add(mk('cyl', M(0x4a2a1a), [0, 0.3, 0], [0.028, 2.0, 0.028]));
    n.add(mk('box', steel, [0, 1.45, 0.03], [0.02, 0.5, 0.08], [0.15, 0, 0]));
    n.add(mk('cyl', M(0xe0c050), [0, 1.2, 0], [0.05, 0.04, 0.05]));
    R.weapon = n;
  }
};
const CHAMP_LOOK = {
  tetsuo: { skin: 0xd8b090, top: 0x24406e, bottom: 0x2a2a30, accent: 0x8a96a4, bulk: 1.35, pauldron: 0x8a96a4, belt: 0xd8b048, scale: 1.2 },
  kagerou: { skin: 0xf6dcc4, top: 0xf4efe4, bottom: 0xf4efe4, accent: 0xff8a2a, hair: 0xf0f0f0, sleeves: true, skirt: true, scale: 1.0 },
  yumiko: { skin: 0xf2d2b4, top: 0xf8f6f0, bottom: 0x2b2f4a, accent: 0x2b2f4a, hair: 0x141418, hairLen: 1, skirt: true, scale: 1.0 },
  kuro: { skin: 0xe8c8a8, top: 0x1c1c22, bottom: 0x1c1c22, accent: 0xc0202a, shoes: 0x111111, bulk: 0.95, belt: 0xc0202a, scale: 0.97 },
  hotaru: { skin: 0xf6dcc4, top: 0xffffff, bottom: 0xc8202a, accent: 0xc8202a, hair: 0x141418, hairLen: 1.4, sleeves: true, skirt: true, scale: 0.95 },
  ryuga: { skin: 0xd8a888, top: 0x8a1a1a, bottom: 0x2a1a14, accent: 0xe0b040, bulk: 1.15, pauldron: 0xa01c1c, belt: 0xe0b040, scale: 1.08 },
  shiro: { skin: 0xd8dce4, top: 0x3a4a7a, bottom: 0x2a3050, accent: 0xd8dce4, bulk: 1.05, belt: 0xd8dce4, scale: 1.05 }
};
function buildChampModel(id, team) {
  const look = CHAMP_LOOK[id]; const R = rig(look); CHAMP_BUILD[id](R, team);
  R.baseScale = (look.scale || 1) * 1.4; R.root.scale.setScalar(R.baseScale); R.id = id; R.def = CHAMPS[id];
  // team ring under the feet
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.0, 28), new THREE.MeshBasicMaterial({ color: TEAM_COL[team], transparent: true, opacity: 0.7, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; R.root.add(ring); R.ring = ring;
  R.walkPh = 0; R.blend = {};
  return R;
}
const lerpA = (a, b, k) => a + (b - a) * k;
// pose the rig. st: { moving, speed, anim, animT, animDur, dead, deadT, air, dash, recall, stun, t }
function animChamp(R, st, dt) {
  const J = {}; const t = st.t, atk = R.def.atk;
  J.legL = 0; J.legR = 0; J.kneeL = 0; J.kneeR = 0; J.armLx = 0.1; J.armRx = 0.1; J.armLz = -0.12; J.armRz = 0.12; J.elbowL = -0.3; J.elbowR = -0.3; J.torsoY = 0; J.torsoX = 0; J.headY = 0; J.headX = 0; J.bodyY = 0; J.bodyX = 0;
  // idle stance by weapon
  if (atk === 'bow') { J.armLx = -0.5; J.elbowL = -0.4; }
  if (atk === 'club') { J.armRx = -0.3; J.elbowR = -0.6; J.armLx = -0.6; J.elbowL = -1.0; }
  if (atk === 'kunai') { J.torsoX = 0.2; J.armLx = -0.4; J.armRx = -0.5; J.elbowL = -1.2; J.elbowR = -1.2; J.kneeL = -0.3; J.kneeR = -0.3; J.legL = 0.2; J.legR = 0.2; J.bodyY = -0.06; }
  if (atk === 'spear' || atk === 'staff') { J.armRx = -0.4; J.elbowR = -0.9; }
  if (atk === 'katana') { J.armRx = -0.5; J.elbowR = -0.8; J.armLx = -0.5; J.elbowL = -0.9; J.armLz = 0.3; }
  const breathe = Math.sin(t * 2.2) * 0.02; J.bodyY += breathe; J.torsoX += breathe * 0.5;
  if (st.moving && !st.dead) {
    R.walkPh += dt * st.speed * 2.1;
    const s = Math.sin(R.walkPh), c = Math.cos(R.walkPh);
    J.legL = s * 0.7; J.legR = -s * 0.7; J.kneeL = -Math.max(0, -c) * 1.0 - 0.1; J.kneeR = -Math.max(0, c) * 1.0 - 0.1;
    J.armLx += -s * 0.45; J.armRx += s * 0.45; J.bodyY = Math.abs(c) * 0.06; J.torsoY = s * 0.12; J.torsoX += 0.12;
  }
  if (st.anim === 'attack' && !st.dead) {
    const p = Math.min(1, st.animT / Math.max(0.25, st.animDur * 0.85));
    const wind = p < 0.4 ? p / 0.4 : 1, strike = p < 0.4 ? 0 : p < 0.6 ? (p - 0.4) / 0.2 : 1, back = p > 0.7 ? (p - 0.7) / 0.3 : 0;
    const sw = (wind * (1 - strike)) - strike * 0.6 * (1 - back);
    if (atk === 'bow') { J.armLx = -1.5; J.armLz = 0; J.elbowL = 0; J.armRx = -1.5 + wind * 0.1; J.elbowR = -1.9 * wind * (1 - strike); J.torsoY = -0.6; J.headY = 0.5; }
    else if (atk === 'orb' || atk === 'staff') { J.armRx = -0.6 - wind * 1.2 * (1 - strike) - strike * 1.4 * (1 - back); J.elbowR = -1.4 * (1 - strike); J.torsoY = -0.3 * wind + 0.3 * strike; }
    else if (atk === 'kunai') { const alt = (st.atkN || 0) % 2 ? 'L' : 'R'; J['arm' + alt + 'x'] = -0.4 - 1.6 * sw; J['elbow' + alt] = -0.2; J.torsoY = (alt === 'R' ? -0.5 : 0.5) * sw; J.torsoX = 0.35; }
    else if (atk === 'spear') { J.armRx = -1.2 - sw * 0.4; J.elbowR = -1.4 * (1 - strike) - 0.1; J.armLx = -1.0; J.elbowL = -0.8; J.torsoY = 0.6 * (1 - strike) - 0.5 * strike * (1 - back); J.torsoX = 0.2 + strike * 0.2; }
    else { J.armRx = -0.4 - 2.2 * wind * (1 - strike) + strike * 0.9 * (1 - back); J.elbowR = -0.6 * (1 - strike); J.armRz = 0.3; J.torsoY = 0.5 * wind * (1 - strike) - 0.5 * strike * (1 - back); J.torsoX = strike * 0.3 * (1 - back); }
  }
  if (st.anim === 'cast' && !st.dead) {
    const p = Math.min(1, st.animT / 0.45), up = Math.sin(p * Math.PI);
    J.armRx = -1.6 * up - 0.1; J.armLx = -1.3 * up; J.elbowR = -0.2; J.elbowL = -0.3; J.torsoX = -0.15 * up; J.headX = -0.2 * up; J.armLz = -0.4 * up; J.armRz = 0.4 * up;
  }
  if (st.anim === 'dash') { J.torsoX = 0.6; J.legL = 0.8; J.legR = -0.6; J.kneeL = -0.8; J.armLx = 0.8; J.armRx = 0.7; }
  if (st.recall) { J.kneeL = -1.2; J.kneeR = -0.2; J.legL = -0.9; J.legR = 0.4; J.bodyY = -0.35; J.armLx = -0.8; J.armRx = -0.8; J.elbowL = -1.2; J.elbowR = -1.2; J.armLz = 0.5; J.armRz = -0.5; J.headX = 0.3; }
  if (st.stun && !st.dead) { J.headX = 0.3 + Math.sin(t * 9) * 0.1; J.headY = Math.sin(t * 5) * 0.3; J.armLx = 0.3; J.armRx = 0.3; J.torsoX = 0.25; }
  // blend toward the pose
  const k = Math.min(1, dt * (st.anim === 'attack' ? 22 : 12));
  const B = R.blend; for (const n in J) B[n] = B[n] == null ? J[n] : lerpA(B[n], J[n], k);
  R.legL.rotation.x = B.legL; R.legR.rotation.x = B.legR; R.kneeL.rotation.x = -B.kneeL; R.kneeR.rotation.x = -B.kneeR;
  R.armL.rotation.x = B.armLx; R.armR.rotation.x = B.armRx; R.armL.rotation.z = B.armLz; R.armR.rotation.z = B.armRz;
  R.elbowL.rotation.x = B.elbowL; R.elbowR.rotation.x = B.elbowR;
  R.torso.rotation.y = B.torsoY; R.torso.rotation.x = B.torsoX; R.head.rotation.y = B.headY; R.head.rotation.x = B.headX; R.body.position.y = B.bodyY;
  // champion extras
  if (R.tails) R.tails.forEach((s, i) => { s.rotation.x = -0.2 + Math.sin(t * 2 + i * 0.7) * 0.15; s.rotation.z = Math.sin(t * 1.6 + i) * 0.12; });
  if (R.orbs) R.orbs.forEach((o, i) => { const a = t * 2 + i * Math.PI; o.position.set(Math.cos(a) * 0.65, 1.7 + Math.sin(t * 3 + i) * 0.1, Math.sin(a) * 0.65); });
  if (R.flies) R.flies.forEach((o, i) => { const a = t * (1.3 + i * 0.2) + i * 1.3; o.position.set(Math.cos(a) * (0.5 + i * 0.08), 1.2 + Math.sin(t * 2 + i * 2) * 0.4, Math.sin(a) * (0.5 + i * 0.08)); o.scale.setScalar(0.04 + 0.02 * Math.sin(t * 8 + i)); });
  if (R.scarf) R.scarf.forEach((s, i) => { s.rotation.x = (st.moving ? -0.25 : 0.25) + Math.sin(t * 6 + i * 0.9) * 0.18; s.rotation.y = Math.sin(t * 3 + i) * 0.15; });
  if (R.tail) { R.tail.rotation.x = -1.1 + Math.sin(t * 2.5) * 0.1; R.tail.rotation.z = Math.sin(t * 4) * (st.moving ? 0.4 : 0.15); }
  if (R.cape) R.cape.rotation.x = st.moving ? 0.45 : 0.1 + Math.sin(t * 1.5) * 0.04;
  if (R.hairTail) R.hairTail.rotation.x = st.moving ? 0.35 : 0.05;
  if (R.skirt) R.skirt.rotation.x = st.moving ? 0.08 : 0;
  if (R.arrowNock) R.arrowNock.visible = st.anim === 'attack' && st.animT < st.animDur * 0.4;
  // death: fall and sink
  if (st.dead) {
    const p = Math.min(1, st.deadT / 0.7);
    R.body.rotation.x = -p * 1.45; R.body.position.y = -p * 0.55 - Math.max(0, st.deadT - 3) * 0.3;
    R.body.position.z = -p * 0.6;
  } else { R.body.rotation.x = 0; R.body.position.z = 0; }
}

// ---------------------------------------------------------------- merged part geometry (minions, structures)
function partGeo(list) {
  const parts = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (const [g, color, p, s, r] of list) {
    let gg = (GEO[g] || g).clone(); if (gg.index) gg = gg.toNonIndexed();
    e.set(r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : 0); q.setFromEuler(e);
    const sc = s == null ? [1, 1, 1] : typeof s === 'number' ? [s, s, s] : s;
    m4.compose(new THREE.Vector3(p[0], p[1], p[2]), q, new THREE.Vector3(sc[0], sc[1], sc[2])); gg.applyMatrix4(m4);
    const n = gg.attributes.position.count, cc = new THREE.Color(color), C = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) { C[k * 3] = cc.r; C[k * 3 + 1] = cc.g; C[k * 3 + 2] = cc.b; }
    gg.setAttribute('color', new THREE.BufferAttribute(C, 3)); if (gg.attributes.uv) gg.deleteAttribute('uv'); gg.computeVertexNormals(); parts.push(gg);
  }
  return mergeGeos(parts);
}
function minionGeo(type, team) {
  const tc = team ? 0xc83040 : 0x3a78d8, td = team ? 0x7a1a24 : 0x1e3e7a, steel = 0x9aa0a8, skin = 0xe8c8a0;
  if (type === 'melee') return partGeo([
    ['cyl', td, [0, 0.35, 0], [0.12, 0.4, 0.12]], ['cyl', tc, [0, 0.75, 0], [0.22, 0.5, 0.18]], ['sph', skin, [0, 1.12, 0], 0.15], ['cone', steel, [0, 1.25, 0], [0.24, 0.14, 0.24]],
    ['box', tc, [-0.25, 0.8, 0.12], [0.06, 0.45, 0.35]], ['cyl', 0x5a3a24, [0.25, 0.9, 0.1], [0.025, 1.2, 0.025], [0.4, 0, 0]], ['cone4', steel, [0.25, 1.45, 0.33], [0.05, 0.2, 0.05], [0.4, 0, 0]]]);
  if (type === 'caster') return partGeo([
    ['cone', tc, [0, 0.5, 0], [0.32, 1.0, 0.32]], ['sph', skin, [0, 1.1, 0], 0.14], ['cone', td, [0, 1.35, 0], [0.26, 0.4, 0.26]],
    ['cyl', 0x5a3a24, [0.25, 0.7, 0.05], [0.02, 1.0, 0.02]], ['ico', team ? 0xff6070 : 0x70b0ff, [0.25, 1.25, 0.05], 0.1]]);
  if (type === 'cannon') return partGeo([
    ['box', 0x6a4a2a, [0, 0.45, 0], [0.9, 0.3, 1.1]], ['cyl', 0x3a3a3a, [-0.5, 0.35, 0.3], [0.32, 0.08, 0.32], [0, 0, Math.PI / 2]], ['cyl', 0x3a3a3a, [0.5, 0.35, 0.3], [0.32, 0.08, 0.32], [0, 0, Math.PI / 2]],
    ['cyl', 0x3a3a3a, [-0.5, 0.35, -0.35], [0.32, 0.08, 0.32], [0, 0, Math.PI / 2]], ['cyl', 0x3a3a3a, [0.5, 0.35, -0.35], [0.32, 0.08, 0.32], [0, 0, Math.PI / 2]],
    ['cyl', 0x2a2a2e, [0, 0.85, 0.25], [0.17, 0.9, 0.17], [1.25, 0, 0]], ['box', tc, [0, 0.65, -0.3], [0.8, 0.25, 0.4]], ['cyl', tc, [0, 0.85, 0.66], [0.2, 0.08, 0.2], [1.25, 0, 0]]]);
  return partGeo([ // super: stone golem
    ['dod', 0x7a7a80, [0, 1.1, 0], [0.6, 0.65, 0.5]], ['dod', 0x6a6a70, [0, 1.75, 0.05], 0.3], ['box', tc, [0, 1.8, 0.28], [0.3, 0.06, 0.04]],
    ['dod', 0x7a7a80, [-0.65, 1.0, 0], [0.25, 0.5, 0.25]], ['dod', 0x7a7a80, [0.65, 1.0, 0], [0.25, 0.5, 0.25]], ['dod', 0x6a6a70, [-0.25, 0.35, 0], [0.22, 0.4, 0.22]], ['dod', 0x6a6a70, [0.25, 0.35, 0], [0.22, 0.4, 0.22]], ['ico', tc, [0, 1.2, 0.45], 0.12]]);
}
// ---------------------------------------------------------------- structures
function buildTower(team) {
  const tc = TEAM_COL[team], stone = 0x9a968c, dark = 0x5a5650, roof = 0x3a3a44, trim = team ? 0xa02030 : 0x2050a0, wood = 0x6a3a24;
  const g = new THREE.Group();
  const geo = partGeo([
    ['cyl6', dark, [0, 0.3, 0], [1.9, 0.6, 1.9]], ['cyl6', stone, [0, 1.6, 0], [1.3, 2.4, 1.3]], ['box', wood, [0, 3.0, 0], [2.0, 0.25, 2.0]],
    ['cone4', roof, [0, 3.4, 0], [1.9, 0.7, 1.9], [0, Math.PI / 4, 0]], ['box', trim, [0, 3.08, 0], [2.3, 0.12, 2.3]], ['cyl6', stone, [0, 4.3, 0], [0.8, 1.2, 0.8]], ['cone4', roof, [0, 5.0, 0], [1.4, 0.55, 1.4], [0, Math.PI / 4, 0]], ['box', trim, [0, 4.75, 0], [1.6, 0.1, 1.6]],
    ['cyl', wood, [0, 5.6, 0], [0.12, 0.8, 0.12]], ['tor', 0xd8b048, [0, 5.4, 0], [0.5, 0.5, 0.5], [Math.PI / 2, 0, 0]],
    ['box', 0xffd070, [0, 4.3, 0.85], [0.3, 0.4, 0.1]], ['box', 0xffd070, [0, 4.3, -0.85], [0.3, 0.4, 0.1]], ['box', 0xffd070, [0.85, 4.3, 0], [0.1, 0.4, 0.3]], ['box', 0xffd070, [-0.85, 4.3, 0], [0.1, 0.4, 0.3]]]);
  const body = new THREE.Mesh(geo, fogMat(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }))); g.add(body);
  const crystal = mk('oct', new THREE.MeshStandardMaterial({ color: tc, emissive: tc, emissiveIntensity: 0.9, flatShading: true, roughness: 0.3 }), [0, 6.5, 0], [0.5, 0.8, 0.5]); g.add(crystal);
  const rubble = new THREE.Mesh(partGeo([['cyl6', dark, [0, 0.3, 0], [1.9, 0.6, 1.9]], ['cyl6', stone, [0, 0.9, 0], [1.3, 0.8, 1.3]], ['dod', stone, [1.3, 0.4, 0.6], 0.6], ['dod', stone, [-0.9, 0.35, -1.1], 0.5], ['box', wood, [0.4, 0.6, 1.4], [1.6, 0.2, 0.3], [0, 0.6, 0.3]], ['dod', roof, [-1.2, 0.5, 0.8], 0.45]]), fogMat(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })));
  rubble.visible = false; g.add(rubble);
  return { g, body, crystal, rubble };
}
function buildInhib(team) {
  const tc = TEAM_COL[team], g = new THREE.Group();
  const geo = partGeo([['cyl', 0x6a6660, [0, 0.25, 0], [2.0, 0.5, 2.0]], ['cyl', 0x8a867c, [0, 0.6, 0], [1.6, 0.25, 1.6]],
    ...[0, 1, 2, 3].map((i) => ['cyl6', 0xc8202a, [Math.cos(i * Math.PI / 2 + 0.78) * 1.7, 1.6, Math.sin(i * Math.PI / 2 + 0.78) * 1.7], [0.12, 2.2, 0.12]]),
    ['box', 0x1a1a1a, [0, 2.8, 0], [3.6, 0.15, 0.25], [0, 0.78, 0]], ['box', 0x1a1a1a, [0, 2.8, 0], [3.6, 0.15, 0.25], [0, -0.78, 0]]]);
  const body = new THREE.Mesh(geo, fogMat(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }))); g.add(body);
  const crystal = mk('oct', new THREE.MeshStandardMaterial({ color: tc, emissive: tc, emissiveIntensity: 0.8, flatShading: true }), [0, 1.9, 0], [0.7, 1.0, 0.7]); g.add(crystal);
  const rubble = new THREE.Mesh(partGeo([['dod', 0x6a6a74, [0.3, 0.9, 0.2], 0.4], ['dod', tc, [-0.4, 0.8, -0.2], 0.3]]), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })); rubble.visible = false; g.add(rubble);
  return { g, body, crystal, rubble };
}
function buildNexus(team) {
  const tc = TEAM_COL[team], g = new THREE.Group();
  const geo = partGeo([['cyl6', 0x5a5650, [0, 0.4, 0], [4.2, 0.8, 4.2]], ['cyl6', 0x8a867c, [0, 1.1, 0], [3.4, 0.6, 3.4]], ['cyl6', 0x9a968c, [0, 1.6, 0], [2.6, 0.4, 2.6]],
    ...[0, 1, 2, 3, 4, 5].map((i) => ['cyl', 0xc8202a, [Math.cos(i * Math.PI / 3) * 3.6, 2.8, Math.sin(i * Math.PI / 3) * 3.6], [0.18, 2.6, 0.18]]),
    ...[0, 1, 2, 3, 4, 5].map((i) => ['box', 0x1a1a1a, [Math.cos(i * Math.PI / 3) * 3.6, 4.2, Math.sin(i * Math.PI / 3) * 3.6], [0.7, 0.2, 0.7]])]);
  const body = new THREE.Mesh(geo, fogMat(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }))); g.add(body);
  const crystal = mk('oct', new THREE.MeshStandardMaterial({ color: tc, emissive: tc, emissiveIntensity: 1.0, flatShading: true, roughness: 0.2 }), [0, 4.5, 0], [1.6, 2.6, 1.6]); g.add(crystal);
  const halo = mk('tor', new THREE.MeshBasicMaterial({ color: tc, transparent: true, opacity: 0.6 }), [0, 4.5, 0], [2.6, 2.6, 2.6], [Math.PI / 2, 0, 0]); g.add(halo);
  const rubble = new THREE.Mesh(partGeo([['dod', 0x6a6a74, [1, 2.0, 0.6], 0.9], ['dod', tc, [-0.8, 2.0, -0.6], 0.8], ['dod', tc, [0.2, 1.9, 1.2], 0.5]]), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })); rubble.visible = false; g.add(rubble);
  return { g, body, crystal, rubble, halo };
}
function buildFountain(team) {
  const tc = TEAM_COL[team];
  const geo = partGeo([['cyl', 0x6a6660, [0, 0.12, 0], [7, 0.24, 7]], ['tor', 0x8a867c, [0, 0.3, 0], [6.8, 6.8, 0.5], [Math.PI / 2, 0, 0]], ['tor', tc, [0, 0.33, 0], [5.6, 5.6, 0.18], [Math.PI / 2, 0, 0]], ['cyl6', 0x9a968c, [0, 1.2, 0], [0.9, 2.4, 0.9]], ['ico', tc, [0, 3.0, 0], 0.8],
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ['box', 0xb0a898, [Math.cos(i * Math.PI / 4) * 6.4, 0.9, Math.sin(i * Math.PI / 4) * 6.4], [0.5, 1.2, 0.5], [0, -i * Math.PI / 4, 0]]), ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ['box', 0xffd070, [Math.cos(i * Math.PI / 4) * 6.4, 1.3, Math.sin(i * Math.PI / 4) * 6.4], [0.35, 0.3, 0.35], [0, -i * Math.PI / 4, 0]])]);
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  return m;
}
// ---------------------------------------------------------------- jungle monsters
function buildMonster(type) {
  const g = new THREE.Group(), body = grp(); g.add(body); const P = { g, body, parts: [] };
  const add = (geo, col, p, s, r, o) => { const m = mk(geo, M(col, o), p, s, r); body.add(m); return m; };
  switch (type) {
    case 'kappa': add('sph', 0x5a8a4a, [0, 0.9, 0], [1.0, 0.75, 1.0]); add('sph', 0x6a5a3a, [0, 1.15, -0.3], [0.95, 0.6, 0.85]); P.head = add('sph', 0x6a9a5a, [0, 1.2, 0.85], [0.5, 0.45, 0.5]); add('cyl', 0xd8d0b0, [0, 1.6, 0.85], [0.3, 0.06, 0.3]); add('cone4', 0xe8c040, [0, 1.15, 1.35], [0.12, 0.25, 0.08], [Math.PI / 2, 0, 0]); for (const s of [-1, 1]) add('box', 0x1a1a1a, [0.2 * s, 1.3, 1.25], [0.08, 0.06, 0.04]); break;
    case 'kodama': add('cyl', 0x3a3040, [0, 1.2, 0], [0.5, 2.4, 0.5]); add('ico', 0x60a8ff, [0, 2.7, 0], [1.4, 1.1, 1.4], null, { emissive: 0x2050a0, emissiveIntensity: 0.6 }); add('ico', 0x80c0ff, [0.6, 3.1, 0.3], 0.8, null, { emissive: 0x2050a0, emissiveIntensity: 0.6 }); P.head = add('sph', 0xe8f0ff, [0, 1.6, 0.45], [0.4, 0.45, 0.2], null, { emissive: 0x4080ff, emissiveIntensity: 0.4 }); for (const s of [-1, 1]) add('box', 0x101830, [0.12 * s, 1.68, 0.62], [0.07, 0.1, 0.03]); break;
    case 'tanuki': case 'tanuki_s': add('sph', 0x8a6a48, [0, 0.7, 0], [0.8, 0.7, 0.9]); add('sph', 0xe8d8c0, [0, 0.6, 0.5], [0.5, 0.45, 0.35]); P.head = add('sph', 0x8a6a48, [0, 1.25, 0.55], 0.42); add('box', 0x2a2020, [0, 1.3, 0.9], [0.5, 0.15, 0.1]); for (const s of [-1, 1]) add('cone', 0x5a4030, [0.25 * s, 1.65, 0.5], [0.12, 0.2, 0.12]); add('sph', 0x5a4030, [0, 0.6, -0.9], [0.3, 0.3, 0.5]); break;
    case 'karasu': case 'karasu_s': add('sph', 0x1a1a22, [0, 1.2, 0], [0.55, 0.6, 0.8]); P.head = add('sph', 0x22222a, [0, 1.7, 0.5], 0.32); add('cone4', 0xe0a020, [0, 1.65, 0.95], [0.1, 0.35, 0.1], [Math.PI / 2, 0, 0]); P.wl = grp([0.5, 1.35, 0]); P.wr = grp([-0.5, 1.35, 0]); body.add(P.wl); body.add(P.wr); P.wl.add(mk('box', M(0x15151c), [0.5, 0, 0], [1.0, 0.06, 0.55])); P.wr.add(mk('box', M(0x15151c), [-0.5, 0, 0], [1.0, 0.06, 0.55])); for (const s of [-1, 1]) add('cyl', 0xe0a020, [0.15 * s, 0.45, 0], [0.04, 0.6, 0.04]); add('box', 0xff2020, [0, 1.8, 0.75], [0.3, 0.04, 0.04], null, { emissive: 0xff0000 }); break;
    case 'oni': add('cyl', 0xb82020, [0, 1.0, 0], [0.7, 1.2, 0.55]); add('box', 0xb82020, [0, 1.85, 0], [1.6, 0.7, 0.8]); P.head = add('sph', 0xc82a2a, [0, 2.5, 0.1], 0.5); for (const s of [-1, 1]) { add('cone', 0xf0e8d0, [0.25 * s, 3.05, 0.1], [0.09, 0.4, 0.09]); add('cyl', 0xb82020, [0.95 * s, 1.5, 0], [0.22, 1.0, 0.22]); add('cyl', 0x8a1a1a, [0.35 * s, 0.4, 0], [0.24, 0.8, 0.24]); } add('box', 0xffe060, [0, 2.6, 0.55], [0.4, 0.08, 0.05], null, { emissive: 0xffa000 }); add('box', 0x3a2a1a, [0, 0.9, 0.3], [1.2, 0.5, 0.6]); P.club = grp([1.0, 1.0, 0.2]); body.add(P.club); P.club.add(mk('cyl6', M(0x2a2a2e), [0, 0.6, 0.4], [0.16, 1.6, 0.16], [0.8, 0, 0])); break;
    case 'boar': add('dod', 0x7a7670, [0, 0.9, 0], [0.9, 0.7, 1.2]); P.head = add('dod', 0x6a6660, [0, 0.9, 1.15], 0.55); for (const s of [-1, 1]) add('cone', 0xf0e8d0, [0.3 * s, 0.75, 1.55], [0.06, 0.4, 0.06], [-1.2, 0, 0]); add('ico', 0x50ff90, [0, 1.6, 0.2], 0.2, null, { emissive: 0x20a050 }); for (const s of [-1, 1]) for (const f of [-1, 1]) add('cyl', 0x5a5650, [0.5 * s, 0.3, 0.6 * f], [0.18, 0.6, 0.18]); break;
    case 'mizuchi': {
      P.segs = [];
      for (let i = 0; i < 9; i++) { const s = grp([0, 1.4, -i * 1.1]); body.add(s); s.add(mk('sph', M(i % 2 ? 0x2a8a8a : 0x2a7a9a), [0, 0, 0], [1.2 - i * 0.08, 1.0 - i * 0.06, 0.9])); s.add(mk('cone4', M(0xe0f0f0), [0, 0.9 - i * 0.05, 0], [0.2, 0.5, 0.2])); P.segs.push(s); }
      P.head = grp([0, 2.6, 1.4]); body.add(P.head); P.head.add(mk('box', M(0x2a9aa0), [0, 0, 0], [1.2, 0.8, 1.6])); P.head.add(mk('box', M(0x1a6a70), [0, -0.45, 0.4], [1.0, 0.3, 1.2])); for (const s of [-1, 1]) { P.head.add(mk('cone', M(0xf0e0a0), [0.4 * s, 0.7, -0.3], [0.1, 0.8, 0.1], [-0.6, 0, 0])); P.head.add(mk('box', M(0xffe040, { emissive: 0xffc000 }), [0.4 * s, 0.2, 0.75], [0.2, 0.12, 0.05])); P.head.add(mk('cyl', M(0xe0f0f0), [0.6 * s, -0.2, 0.7], [0.02, 1.0, 0.02], [0.4, 0, 0.6 * s])); }
      break; }
    case 'orochi': {
      add('sph', 0x3a2a4a, [0, 1.6, 0], [3.0, 1.6, 2.6]); P.necks = [];
      for (let h = 0; h < 5; h++) {
        const a = (h - 2) * 0.45; const n = grp([Math.sin(a) * 1.8, 2.4, Math.cos(a) * 1.4], [0, a, 0]); body.add(n); let par = n;
        for (let i = 0; i < 5; i++) { const s = grp([0, 0.6, 0.25], [-0.15, 0, 0]); par.add(s); s.add(mk('sph', M(h % 2 ? 0x4a2a5a : 0x5a2a4a), [0, 0, 0], 0.42 - i * 0.03)); par = s; }
        const hd = grp([0, 0.4, 0.3]); par.add(hd); hd.add(mk('box', M(0x5a2a5a), [0, 0, 0.2], [0.6, 0.45, 0.9])); for (const s of [-1, 1]) hd.add(mk('box', M(0xff3030, { emissive: 0xff0000 }), [0.2 * s, 0.15, 0.6], [0.1, 0.08, 0.05])); hd.add(mk('cone', M(0xf0e0c0), [0, 0.35, -0.1], [0.08, 0.4, 0.08], [-0.6, 0, 0]));
        P.necks.push(n);
      }
      P.head = P.necks[2]; break; }
  }
  if (type.endsWith('_s')) g.scale.setScalar(0.55);
  return P;
}
function animMonster(P, type, st) {
  const t = st.t;
  P.body.position.y = Math.sin(t * 2) * 0.05;
  if (P.wl) { const f = Math.sin(t * (st.moving ? 14 : 3)) * (st.moving ? 0.6 : 0.15); P.wl.rotation.z = f; P.wr.rotation.z = -f; }
  if (P.segs) P.segs.forEach((s, i) => { s.position.x = Math.sin(t * 2 - i * 0.6) * 0.5; s.position.y = 1.4 + Math.sin(t * 1.5 - i * 0.5) * 0.2; });
  if (P.necks) P.necks.forEach((n, i) => { n.rotation.x = Math.sin(t * 1.4 + i) * 0.15 - (st.anim === 'attack' ? Math.sin(Math.min(1, st.animT / 0.6) * Math.PI) * 0.6 : 0); });
  if (st.anim === 'attack' && P.head) { const p = Math.sin(Math.min(1, st.animT / 0.5) * Math.PI); P.body.position.z = p * 0.4; P.body.rotation.x = p * 0.15; if (P.club) P.club.rotation.x = -p * 1.5; }
  else { P.body.position.z = 0; P.body.rotation.x = 0; if (P.club) P.club.rotation.x = 0; }
  if (st.dead) { const p = Math.min(1, st.deadT / 0.8); P.body.rotation.z = p * 1.4; P.body.position.y = -p * 0.4 - Math.max(0, st.deadT - 1.5) * 0.6; }
}
// ---------------------------------------------------------------- particles (one Points draw call, additive)
const PART = { N: 3000, n: 0 };
function particlesInit(scene) {
  const g = new THREE.BufferGeometry();
  PART.pos = new Float32Array(PART.N * 3); PART.col = new Float32Array(PART.N * 3); PART.size = new Float32Array(PART.N); PART.alpha = new Float32Array(PART.N);
  PART.vel = new Float32Array(PART.N * 3); PART.life = new Float32Array(PART.N); PART.max = new Float32Array(PART.N); PART.grav = new Float32Array(PART.N); PART.s0 = new Float32Array(PART.N);
  g.setAttribute('position', new THREE.BufferAttribute(PART.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(PART.col, 3)); g.setAttribute('size', new THREE.BufferAttribute(PART.size, 1)); g.setAttribute('alpha', new THREE.BufferAttribute(PART.alpha, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { scale: { value: 600 } },
    vertexShader: 'attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float scale; void main(){ vC=color; vA=alpha; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size*scale/-mv.z; gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'varying vec3 vC; varying float vA; void main(){ vec2 d=gl_PointCoord-0.5; float r=length(d); if(r>0.5) discard; float f=smoothstep(0.5,0.0,r); gl_FragColor=vec4(vC*f*vA*1.4, f*vA); }' });
  PART.mesh = new THREE.Points(g, m); PART.mesh.frustumCulled = false; scene.add(PART.mesh); PART.geo = g; PART.mat = m;
  for (let i = 0; i < PART.N; i++) PART.life[i] = 0;
}
let PCUR = 0;
function emit(x, y, z, vx, vy, vz, color, size, life, grav) {
  const i = PCUR; PCUR = (PCUR + 1) % PART.N; const c = new THREE.Color(color);
  PART.pos[i * 3] = x; PART.pos[i * 3 + 1] = y; PART.pos[i * 3 + 2] = z; PART.vel[i * 3] = vx; PART.vel[i * 3 + 1] = vy; PART.vel[i * 3 + 2] = vz;
  PART.col[i * 3] = c.r; PART.col[i * 3 + 1] = c.g; PART.col[i * 3 + 2] = c.b; PART.size[i] = size; PART.s0[i] = size; PART.life[i] = life; PART.max[i] = life; PART.grav[i] = grav || 0;
}
function burst(x, y, z, color, n, spd, size, life, grav, up) {
  for (let k = 0; k < n; k++) { const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.3) * 1.2, s = spd * (0.4 + Math.random() * 0.8); emit(x, y, z, Math.cos(a) * Math.cos(e) * s, Math.abs(Math.sin(e)) * s + (up || 0), Math.sin(a) * Math.cos(e) * s, color, size * (0.6 + Math.random() * 0.8), life * (0.6 + Math.random() * 0.6), grav); }
}
function particlesTick(dt) {
  for (let i = 0; i < PART.N; i++) {
    if (PART.life[i] <= 0) { PART.alpha[i] = 0; continue; }
    PART.life[i] -= dt; const k = Math.max(0, PART.life[i] / PART.max[i]);
    PART.vel[i * 3 + 1] -= PART.grav[i] * dt;
    PART.pos[i * 3] += PART.vel[i * 3] * dt; PART.pos[i * 3 + 1] += PART.vel[i * 3 + 1] * dt; PART.pos[i * 3 + 2] += PART.vel[i * 3 + 2] * dt;
    PART.alpha[i] = Math.min(1, k * 2.5); PART.size[i] = PART.s0[i] * (0.5 + k * 0.5);
  }
  PART.geo.attributes.position.needsUpdate = true; PART.geo.attributes.alpha.needsUpdate = true; PART.geo.attributes.size.needsUpdate = true; PART.geo.attributes.color.needsUpdate = true;
}
// ---------------------------------------------------------------- projectile meshes
function buildProjMesh(vfx, color) {
  const g = new THREE.Group(); const glow = (c, s) => mk('sph', new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85 }), [0, 0, 0], s);
  if (vfx === 'arrow' || vfx === 'aa_yumiko' || vfx === 'comet') {
    const big = vfx === 'comet' ? 2.2 : vfx === 'arrow' ? 1.3 : 1;
    g.add(mk('cyl', M(0xd8c8a0), [0, 0, 0], [0.025 * big, 1.0 * big, 0.025 * big], [Math.PI / 2, 0, 0])); g.add(mk('cone4', M(0xc0c0c8, { metalness: 0.6 }), [0, 0, 0.55 * big], [0.06 * big, 0.16 * big, 0.06 * big], [Math.PI / 2, 0, 0]));
    g.add(mk('box', M(vfx === 'comet' ? 0xff3020 : 0xffffff), [0, 0, -0.45 * big], [0.12 * big, 0.01, 0.14 * big]));
    if (vfx === 'comet') g.add(glow(0xff3020, 0.5));
  } else if (vfx === 'kunai') { g.add(mk('cone4', M(0xd0d0d8, { metalness: 0.7 }), [0, 0, 0], [0.06, 0.5, 0.02], [Math.PI / 2, 0, 0])); }
  else if (vfx === 'lantern') { g.add(mk('box', new THREE.MeshBasicMaterial({ color: 0xffe0a0 }), [0, 0, 0], [0.4, 0.5, 0.4])); g.add(mk('box', M(0x2a1a10), [0, 0.28, 0], [0.42, 0.06, 0.42])); g.add(glow(0xffa040, 0.45)); }
  else if (vfx === 'tower') { g.add(glow(color, 0.45)); g.add(mk('sph', new THREE.MeshBasicMaterial({ color: 0xffffff }), [0, 0, 0], 0.22)); }
  else if (vfx === 'fireflies') { for (let i = 0; i < 6; i++) g.add(mk('sph', new THREE.MeshBasicMaterial({ color: 0xd8ff70 }), [(Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.8], 0.08)); }
  else { const s = vfx === 'foxorb' ? 0.45 : vfx === 'aa_mon' ? 0.3 : vfx === 'aa_min' ? 0.16 : 0.22; g.add(glow(color || 0xffffff, s)); g.add(mk('sph', new THREE.MeshBasicMaterial({ color: 0xffffff }), [0, 0, 0], s * 0.45)); }
  return g;
}
// ---------------------------------------------------------------- portraits / icons (procedural canvas art)
function abilityIcon(champ, i, size) {
  const c = document.createElement('canvas'); c.width = c.height = size || 64; const g = c.getContext('2d'); const s = c.width;
  const d = CHAMPS[champ]; const base = '#' + new THREE.Color(d.accent).getHexString(), main = '#' + new THREE.Color(d.color).getHexString();
  const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, i === 3 ? '#2a0a10' : '#101828'); gr.addColorStop(1, base); g.fillStyle = gr; g.fillRect(0, 0, s, s);
  g.strokeStyle = main; g.fillStyle = main; g.lineWidth = s / 14; g.lineCap = 'round';
  const ab = i < 4 ? d.abil[i] : null; const type = ab ? ab.type : 'passive';
  g.save(); g.translate(s / 2, s / 2);
  const glyph = { line: () => { g.beginPath(); g.moveTo(-s * 0.3, s * 0.3); g.lineTo(s * 0.3, -s * 0.3); g.stroke(); g.beginPath(); g.moveTo(s * 0.3, -s * 0.3); g.lineTo(s * 0.12, -s * 0.28); g.lineTo(s * 0.28, -s * 0.12); g.fill(); },
    circle: () => { for (let r = 0.1; r < 0.4; r += 0.12) { g.beginPath(); g.arc(0, 0, s * r, 0, Math.PI * 2); g.stroke(); } },
    unit: () => { g.beginPath(); g.arc(0, 0, s * 0.26, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.moveTo(-s * 0.38, 0); g.lineTo(s * 0.38, 0); g.moveTo(0, -s * 0.38); g.lineTo(0, s * 0.38); g.stroke(); },
    self: () => { g.beginPath(); for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; g.moveTo(Math.cos(a) * s * 0.12, Math.sin(a) * s * 0.12); g.lineTo(Math.cos(a) * s * 0.36, Math.sin(a) * s * 0.36); } g.stroke(); },
    dash: () => { for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(-s * 0.35 + k * s * 0.18, -s * 0.2); g.lineTo(-s * 0.15 + k * s * 0.18, 0); g.lineTo(-s * 0.35 + k * s * 0.18, s * 0.2); g.stroke(); } },
    cone: () => { g.beginPath(); g.moveTo(-s * 0.3, s * 0.25); g.lineTo(s * 0.3, -s * 0.3); g.moveTo(-s * 0.3, s * 0.25); g.lineTo(s * 0.35, s * 0.05); g.moveTo(-s * 0.3, s * 0.25); g.lineTo(s * 0.05, -s * 0.35); g.stroke(); },
    passive: () => { g.beginPath(); for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 - Math.PI / 2; g.lineTo(Math.cos(a) * s * 0.34, Math.sin(a) * s * 0.34); g.lineTo(Math.cos(a + 0.63) * s * 0.14, Math.sin(a + 0.63) * s * 0.14); } g.closePath(); g.fill(); } };
  (glyph[type] || glyph.self)();
  if (ab && ab.ult) { g.strokeStyle = '#ffd060'; g.lineWidth = s / 20; g.strokeRect(-s / 2 + 2, -s / 2 + 2, s - 4, s - 4); }
  g.restore();
  return c;
}
function itemIcon(id, size) {
  const c = document.createElement('canvas'); c.width = c.height = size || 48; const g = c.getContext('2d'); const s = c.width; const d = ITEMS[id];
  let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 360;
  const st = d.st; const col = st.ap ? '#a060ff' : st.ad ? '#ff7050' : st.armor || st.mr || st.hp ? '#60c070' : st.as || st.crit ? '#ffc040' : st.ms ? '#60c8ff' : st.mana ? '#4080ff' : '#e04040';
  const gr = g.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s * 0.7); gr.addColorStop(0, col); gr.addColorStop(1, '#0c0c14'); g.fillStyle = gr; g.fillRect(0, 0, s, s);
  g.strokeStyle = d.tier === 3 ? '#e8c050' : d.tier === 2 ? '#a0a8b8' : '#5a6070'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, s - 3, s - 3);
  g.fillStyle = 'rgba(255,255,255,0.9)'; g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = s / 16; g.translate(s / 2, s / 2);
  if (id === 'potion') { g.fillStyle = '#ff4050'; g.beginPath(); g.arc(0, s * 0.08, s * 0.22, 0, Math.PI * 2); g.fill(); g.fillStyle = '#ddd'; g.fillRect(-s * 0.06, -s * 0.3, s * 0.12, s * 0.18); }
  else if (d.boots) { g.beginPath(); g.moveTo(-s * 0.15, -s * 0.3); g.lineTo(-s * 0.15, s * 0.15); g.lineTo(s * 0.3, s * 0.2); g.lineTo(s * 0.3, s * 0.05); g.lineTo(s * 0.05, 0); g.lineTo(s * 0.05, -s * 0.3); g.closePath(); g.fill(); }
  else if (st.ad || st.crit || st.as) { g.rotate(-0.78); g.fillRect(-s * 0.04, -s * 0.36, s * 0.08, s * 0.52); g.fillRect(-s * 0.16, s * 0.14, s * 0.32, s * 0.06); g.fillRect(-s * 0.03, s * 0.18, s * 0.06, s * 0.16); }
  else if (st.ap || st.mana) { g.beginPath(); g.moveTo(0, -s * 0.32); g.lineTo(s * 0.22, 0); g.lineTo(0, s * 0.32); g.lineTo(-s * 0.22, 0); g.closePath(); g.fill(); }
  else { g.beginPath(); g.moveTo(0, -s * 0.32); g.lineTo(s * 0.26, -s * 0.18); g.lineTo(s * 0.2, s * 0.15); g.lineTo(0, s * 0.32); g.lineTo(-s * 0.2, s * 0.15); g.lineTo(-s * 0.26, -s * 0.18); g.closePath(); g.fill(); }
  return c;
}
