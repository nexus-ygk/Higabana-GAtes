// Higanbana Gates v1.0: rendering, input, camera, HUD, shop, scoreboard, menus, champion select, end screen and the main loop.
// The simulation lives in sim.js and runs at a fixed 30 ticks per second; this file draws it (interpolated) and turns your input
// into the same commands bots use. Online, a client draws snapshots from the host instead of running the simulation (see net section).
'use strict';
const $ = (id) => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const DEBUG = Q.has('debug'), NORENDER = Q.has('norender');
const AU = window.HGGAudio;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// ---------------------------------------------------------------- settings and profile (localStorage)
const SKEY = 'hgg_settings_v1', PKEY = 'hgg_profile_v1';
const settings = Object.assign({ master: 0.7, sfx: 1, music: 0.5, edgePan: true, diff: 1, name: 'Player', champ: 'kagerou', role: 'mid', sums: ['flash', 'heal'], showFps: false, camLock: false }, (() => { try { return JSON.parse(localStorage.getItem(SKEY)) || {}; } catch (e) { return {}; } })());
const profile = Object.assign({ games: 0, wins: 0, kills: 0, deaths: 0, assists: 0, byChamp: {} }, (() => { try { return JSON.parse(localStorage.getItem(PKEY)) || {}; } catch (e) { return {}; } })());
function saveSettings() { try { localStorage.setItem(SKEY, JSON.stringify(settings)); } catch (e) { /* private mode */ } }
function saveProfile() { try { localStorage.setItem(PKEY, JSON.stringify(profile)); } catch (e) { /* private mode */ } }
function applyVolumes() { if (AU) AU.setVolumes(settings.master, settings.sfx, settings.music); }

// ---------------------------------------------------------------- renderer, scene, camera
let renderer = null, scene, camera, world = null;
const canvas = $('c'), ov = $('ov'), og = ov.getContext('2d');
function initRenderer() {
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: !NORENDER, powerPreference: 'high-performance' }); }
  catch (e) { const m = document.createElement('div'); m.id = 'nogl'; m.textContent = 'WebGL is not available in this browser, so the game cannot start.'; m.className = 'nogl'; document.body.appendChild(m); return false; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5)); renderer.outputColorSpace = THREE.SRGBColorSpace;
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x101820);
  camera = new THREE.PerspectiveCamera(42, 16 / 9, 1, 400);
  scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x3a3020, 1.15));
  const sun = new THREE.DirectionalLight(0xfff0dd, 1.35); sun.position.set(-60, 120, 40); scene.add(sun);
  onResize(); window.addEventListener('resize', onResize);
  return true;
}
function onResize() {
  const w = window.innerWidth, h = window.innerHeight;
  if (renderer) renderer.setSize(w, h, false); canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  ov.width = w; ov.height = h; if (camera) { camera.aspect = w / h; camera.updateProjectionMatrix(); }
}
const cam = { x: 30, z: 170, zoom: 1, tx: 30, tz: 170, shake: 0 };
function placeCamera(dt) {
  if (shakeT > 0) { shakeT -= dt; }
  const sh = shakeT > 0 ? (Math.random() - 0.5) * shakeT * 0.8 : 0;
  const k = cam.zoom; camera.position.set(cam.x + sh, 23 * k, cam.z + 14.5 * k + sh); camera.lookAt(cam.x, 0, cam.z);
}
let shakeT = 0;
function buildWorld() {
  if (world) return world;
  fogInit();
  const t = buildTerrain(scene), d = buildDecor(scene);
  particlesInit(scene);
  for (let team = 0; team < 2; team++) { const f = buildFountain(team); f.position.set(FOUNTAIN[team].x, groundY(FOUNTAIN[team].x, FOUNTAIN[team].z), FOUNTAIN[team].z); scene.add(f); }
  // minion instancers
  const minI = {};
  for (const type of ['melee', 'caster', 'cannon', 'super']) for (let team = 0; team < 2; team++) {
    const m = new THREE.InstancedMesh(minionGeo(type, team), fogMat(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })), 200); m.count = 0; m.frustumCulled = false; scene.add(m); minI[type + team] = m;
  }
  // blob shadows (instanced)
  const shTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const shGeo = new THREE.PlaneGeometry(1, 1); shGeo.rotateX(-Math.PI / 2);
  const shadows = new THREE.InstancedMesh(shGeo, new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false }), 600); shadows.count = 0; shadows.frustumCulled = false; scene.add(shadows);
  // decals
  const ringGeo = new THREE.RingGeometry(0.96, 1, 64), discGeo = new THREE.CircleGeometry(1, 48);
  const dmat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
  const mkDecal = (g, c, o) => { const m = new THREE.Mesh(g, dmat(c, o)); m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 2; scene.add(m); return m; };
  const deco = {
    range: mkDecal(ringGeo, 0x80c0ff, 0.55), aoe: mkDecal(discGeo, 0x80c0ff, 0.25), aoeRing: mkDecal(ringGeo, 0xa0d8ff, 0.8),
    line: mkDecal(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), 0x80c0ff, 0.28), cone: null, click: mkDecal(new THREE.RingGeometry(0.5, 0.7, 24), 0x60ff90, 0.9), hover: mkDecal(new THREE.RingGeometry(0.9, 1.15, 32), 0xff4040, 0.8),
    sel: mkDecal(new THREE.RingGeometry(0.9, 1.1, 32), 0xffd040, 0.9)
  };
  deco.coneGeo = (deg) => new THREE.CircleGeometry(1, 24, Math.PI / 2 - deg * Math.PI / 360, deg * Math.PI / 180);
  deco.cone = mkDecal(deco.coneGeo(60), 0x80c0ff, 0.28);
  world = { terrain: t, decor: d, minI, shadows, deco, ringGeo, discGeo, dmat, models: new Map(), structs: new Map(), projs: new Map(), telegraphs: new Map(), fxMeshes: [], water: t.water };
  return world;
}
// ---------------------------------------------------------------- match state on this screen
let mode = 'menu'; // menu | select | game | end
let me = null, myTeam = 0, spectate = false, paused = false, speed = 1, acc = 0, lastNow = 0, rt = 0, fpsVal = 60, fpsAcc = 0, fpsN = 0;
const floaters = []; // damage numbers and popups
const killfeed = [];
function myChamp() { return me; }
function startMatch(picks, opts) {
  opts = opts || {};
  newGame({ picks, diff: opts.diff != null ? opts.diff : settings.diff });
  G.cfgNet = opts.net || null;
  for (const c of G.champs) if (!c.human) botInit(c);
  me = G.champs.find((c) => c.human && (!c.pid || c.pid === 'host' || c.pid === (opts.myPid || 'host'))) || null;
  spectate = !me; myTeam = me ? me.team : 0;
  enterGame();
}
function enterGame() {
  buildWorld(); clearModels();
  mode = 'game'; paused = false; acc = 0; speed = 1; floaters.length = 0; killfeed.length = 0;
  const focus = me || G.champs[0]; cam.x = focus.x + 6; cam.z = focus.z - 8;
  showScreen('hud'); hudBuild(); AU && AU.menuMusic(false); AU && AU.gameStart();
  $('specBar').style.display = spectate ? 'flex' : 'none'; if (spectate) specUI();
}
function clearModels() {
  if (!world) return;
  for (const m of world.models.values()) scene.remove(m.root || m.g); world.models.clear();
  for (const s of world.structs.values()) scene.remove(s.g); world.structs.clear();
  for (const p of world.projs.values()) scene.remove(p); world.projs.clear();
  for (const t of world.telegraphs.values()) scene.remove(t); world.telegraphs.clear();
  for (const f of world.fxMeshes) scene.remove(f.m); world.fxMeshes.length = 0;
}
// ---------------------------------------------------------------- per-frame rendering of the match
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();
function seen(u) { return spectate || u.team === myTeam || u.vis[myTeam]; }
function rpos(u, alpha) { return [u.ox != null ? u.ox + (u.x - u.ox) * alpha : u.x, u.oz != null ? u.oz + (u.z - u.oz) * alpha : u.z]; }
function renderMatch(dt, alpha) {
  const W = world; const now = G.t;
  const minCount = {}; for (const k in W.minI) minCount[k] = 0;
  let shN = 0;
  const live = new Set();
  for (const u of G.units) {
    const vis = seen(u) || (!u.alive && u.lastSeenAlive);
    if (u.alive) u.lastSeenAlive = seen(u);
    const [x, z] = rpos(u, alpha); const gy = groundY(x, z);
    if (u.kind === 'champ') {
      let R = W.models.get(u.id); if (!R) { R = buildChampModel(u.champ, u.team); W.models.set(u.id, R); scene.add(R.root); }
      live.add(u.id);
      const show = u.alive ? seen(u) : (now - u.deadT < 6 && u.lastSeenAlive !== false);
      R.root.visible = show && !(u.alive === false && u.respawnT <= 0);
      if (!R.root.visible) continue;
      const air = u.airT > 0 ? Math.sin(Math.min(1, u.airT / 1.25) * Math.PI) * 1.6 : 0;
      R.root.position.set(x, gy + (u.dashH || 0) + air, z); R.root.rotation.y = u.face;
      const sc = R.baseScale * (u.buffs && u.buffs.some((b) => b.scale) ? 1.25 : 1); R.root.scale.setScalar(sc);
      animChamp(R, { t: rt + u.id, moving: u.moving && u.alive, speed: Math.max(3, u.st ? u.st.ms : 4.5), anim: u.anim, animT: u.animT, animDur: u.animDur || 0.6, dead: !u.alive, deadT: now - u.deadT, recall: u.recallT > 0, stun: u.stunT > 0, atkN: u.atkCount }, dt);
      // stealth: allies see a ghost, enemies only up close
      const ghost = u.invisT > now || u.stasisT > 0;
      R.root.traverse((o) => { if (o.material && o !== R.ring) { if (ghost) { if (!o.userData.gm) { o.userData.gm = o.material; o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = u.stasisT > 0 ? 0.85 : 0.35; if (u.stasisT > 0) { o.material.color = new THREE.Color(0xffd060); o.material.emissive = new THREE.Color(0x806010); } } } else if (o.userData.gm) { o.material = o.userData.gm; o.userData.gm = null; } } });
      R.ring.material.color.setHex(u === me ? 0x60ff90 : TEAM_COL[u.team]);
      if (u.alive) { _v.set(x, gy + 0.05, z); _s.set(2.2, 1, 2.2); _m4.compose(_v, _q.identity(), _s); W.shadows.setMatrixAt(shN++, _m4); }
      if (u.alive && u.recallT > 0 && Math.random() < dt * 30) emit(x + (Math.random() - 0.5) * 1.5, gy + 0.2, z + (Math.random() - 0.5) * 1.5, 0, 2 + Math.random() * 2, 0, u.team ? 0xff6080 : 0x60a0ff, 0.5, 0.8);
      if (u.alive && u.buffs) { if (u.buffs.some((b) => b.id === 'crimson') && Math.random() < dt * 6) emit(x, gy + 2.5, z, (Math.random() - 0.5), 1, (Math.random() - 0.5), 0xff4020, 0.35, 0.6); if (u.buffs.some((b) => b.id === 'azure') && Math.random() < dt * 6) emit(x, gy + 2.5, z, (Math.random() - 0.5), 1, (Math.random() - 0.5), 0x4090ff, 0.35, 0.6); if (u.buffs.some((b) => b.burn) && Math.random() < dt * 12) emit(x, gy + 1, z, (Math.random() - 0.5), 2, (Math.random() - 0.5), 0xff6a20, 0.4, 0.5); if (u.buffs.some((b) => b.id === 'dragon') && Math.random() < dt * 20) emit(x + (Math.random() - 0.5), gy + Math.random() * 2, z + (Math.random() - 0.5), 0, 1.5, 0, 0xffa020, 0.45, 0.5); }
      if (u.alive && u.stunT > 0 && Math.random() < dt * 10) { const a = rt * 5; emit(x + Math.cos(a) * 0.5, gy + 2.6 * sc, z + Math.sin(a) * 0.5, 0, 0, 0, 0xffff80, 0.3, 0.3); }
      if (u.alive && u.rootT > 0 && Math.random() < dt * 10) emit(x + (Math.random() - 0.5), gy + 0.2, z + (Math.random() - 0.5), 0, 0.5, 0, 0x90ff60, 0.35, 0.5);
      if (u.alive && G.teamStats[u.team].orochiT > now && Math.random() < dt * 5) emit(x, gy + 1.5, z, 0, 1, 0, 0xc060ff, 0.4, 0.8);
    } else if (u.kind === 'minion') {
      if (!vis) continue; const dead = !u.alive, dT = now - u.deadT; if (dead && dT > 1.2) continue;
      const m = W.minI[u.mtype + u.team]; const i = minCount[u.mtype + u.team]++; if (i >= 200) continue;
      let y = gy, lean = 0, s = 1, fall = 0;
      if (u.moving) y += Math.abs(Math.sin(rt * 10 + u.id)) * 0.12;
      if (u.anim === 'attack' && u.animT < 0.4) lean = Math.sin(u.animT / 0.4 * Math.PI) * 0.4;
      if (dead) { fall = Math.min(1, dT / 0.5) * 1.4; y -= Math.max(0, dT - 0.6) * 1.2; }
      s = u.empowered ? 1.5 : 1.25;
      _e.set(lean, u.face, fall, 'YXZ'); _q.setFromEuler(_e); _v.set(x, y, z); _s.set(s, s, s); _m4.compose(_v, _q, _s); m.setMatrixAt(i, _m4);
      if (!dead) { _v.set(x, gy + 0.05, z); _s.set(u.r * 2.4, 1, u.r * 2.4); _m4.compose(_v, _q.identity(), _s); if (shN < 600) W.shadows.setMatrixAt(shN++, _m4); }
    } else if (u.kind === 'monster') {
      let P = W.models.get(u.id); if (!P) { P = buildMonster(u.mtype); P.isMon = true; W.models.set(u.id, P); scene.add(P.g); }
      live.add(u.id);
      P.g.visible = !!vis && !(!u.alive && now - u.deadT > 2.8);
      if (!P.g.visible) continue;
      P.g.position.set(x, gy, z); P.g.rotation.y = u.face;
      animMonster(P, u.mtype, { t: rt + u.id * 0.37, moving: u.moving, anim: u.anim, animT: u.animT, dead: !u.alive, deadT: now - u.deadT });
      if (u.alive) { _v.set(x, gy + 0.05, z); _s.set(u.r * 2.6, 1, u.r * 2.6); _m4.compose(_v, _q.identity(), _s); if (shN < 600) W.shadows.setMatrixAt(shN++, _m4); }
    } else if (isStruct(u)) {
      let S = W.structs.get(u.id);
      if (!S) { S = u.kind === 'tower' ? buildTower(u.team) : u.kind === 'inhib' ? buildInhib(u.team) : buildNexus(u.team); S.g.position.set(u.x, groundY(u.x, u.z), u.z); scene.add(S.g); W.structs.set(u.id, S); }
      S.body.visible = u.alive; S.crystal.visible = u.alive; S.rubble.visible = !u.alive; if (S.halo) S.halo.visible = u.alive;
      if (u.alive) { S.crystal.rotation.y = rt * 0.8; S.crystal.position.y = (u.kind === 'tower' ? 6.5 : u.kind === 'inhib' ? 1.9 : 4.5) + Math.sin(rt * 2 + u.id) * 0.15; if (S.halo) S.halo.rotation.z = rt * 0.3; }
    } else if (u.kind === 'ward') {
      let P = W.models.get(u.id);
      if (!P) { const g = new THREE.Group(); g.add(mk('cyl', M(0x5a3a24), [0, 0.5, 0], [0.05, 1.0, 0.05])); g.add(mk('box', new THREE.MeshBasicMaterial({ color: u.team === myTeam ? 0xffe080 : 0xff6060 }), [0, 1.1, 0], [0.25, 0.32, 0.25])); P = { g, isWard: true }; W.models.set(u.id, P); scene.add(g); }
      live.add(u.id); P.g.visible = u.alive && !!vis; P.g.position.set(x, gy, z);
    }
  }
  for (const [id, R] of W.models) if (!live.has(id)) { scene.remove(R.root || R.g); W.models.delete(id); }
  for (const k in W.minI) { W.minI[k].count = minCount[k]; W.minI[k].instanceMatrix.needsUpdate = true; }
  W.shadows.count = shN; W.shadows.instanceMatrix.needsUpdate = true;
  // projectiles
  const pl = new Set();
  for (const p of G.projs) {
    const src = p.src; if (!spectate && p.team !== myTeam && !(p.target ? seen(p.target) || seenPos(p.x, p.z) : seenPos(p.x, p.z))) continue;
    let m = W.projs.get(p.id); if (!m) { m = buildProjMesh(p.vfx, p.color); W.projs.set(p.id, m); scene.add(m); }
    pl.add(p.id); const x = p.ox != null ? p.ox + (p.x - p.ox) * alpha : p.x, z = p.oz != null ? p.oz + (p.z - p.oz) * alpha : p.z;
    m.position.set(x, groundY(x, z) + (p.vfx === 'tower' ? 3 : 1.3), z); m.rotation.y = Math.atan2(p.dx || 0, p.dz || 1);
    if (p.vfx === 'kunai') m.rotation.x = rt * 20;
    if (p.vfx === 'foxorb' || p.vfx === 'comet' || p.vfx === 'lantern' || p.vfx === 'fireflies' || p.vfx === 'tower') if (Math.random() < 0.8) emit(x, m.position.y, z, (Math.random() - 0.5) * 0.6, 0.3, (Math.random() - 0.5) * 0.6, p.color || 0xffffff, p.vfx === 'comet' ? 0.9 : 0.5, 0.35);
  }
  for (const [id, m] of W.projs) if (!pl.has(id)) { scene.remove(m); W.projs.delete(id); }
  // zone telegraphs (delayed blasts) and lingering zones
  const zl = new Set();
  for (const z of G.zones) {
    if (!spectate && z.team !== myTeam && !seenPos(z.x, z.z)) continue;
    zl.add(z.id);
    let m = W.telegraphs.get(z.id);
    if (!m) { m = new THREE.Mesh(W.discGeo, W.dmat(z.color || 0xffffff, 0.25)); m.rotation.x = -Math.PI / 2; m.renderOrder = 2; const r = new THREE.Mesh(W.ringGeo, W.dmat(z.color || 0xffffff, 0.8)); m.add(r); scene.add(m); W.telegraphs.set(z.id, m); }
    const gy = groundY(z.x, z.z) + 0.08; m.position.set(z.x, gy, z.z);
    const k = z.delay ? Math.min(1, z.t / z.delay) : 1; m.scale.set(z.r * k, z.r * k, 1); m.material.opacity = 0.18 + 0.15 * k;
    if (z.dur) { m.material.opacity = 0.12; for (let i = 0; i < 2; i++) { const a = rt * 4 + i * Math.PI + z.id; emit(z.x + Math.cos(a) * z.r * 0.8, gy + 0.6, z.z + Math.sin(a) * z.r * 0.8, -Math.sin(a) * 3, 0.2, Math.cos(a) * 3, z.color, 0.7, 0.35); } }
  }
  for (const [id, m] of W.telegraphs) if (!zl.has(id)) { scene.remove(m); W.telegraphs.delete(id); }
  // one-shot effect meshes
  for (let i = W.fxMeshes.length - 1; i >= 0; i--) { const f = W.fxMeshes[i]; f.t += dt; const k = f.t / f.dur; if (k >= 1) { scene.remove(f.m); W.fxMeshes.splice(i, 1); continue; } f.up(f.m, k); }
  particlesTick(dt);
  if (W.water) { W.terrain.wtex.offset.x = rt * 0.01; W.terrain.wtex.offset.y = rt * 0.006; }
}
function seenPos(x, z) {
  if (spectate) return true; const i = clamp(Math.floor(x / MAPN * FOG.N), 0, FOG.N - 1), j = clamp(Math.floor(z / MAPN * FOG.N), 0, FOG.N - 1);
  return FOG.data[(j * FOG.N + i) * 4] > 128;
}
let fogT = 0;
function updateFog(dt) {
  fogT -= dt; if (fogT > 0) return; fogT = 0.12;
  const N = FOG.N, d = FOG.data, k = N / MAPN;
  if (spectate) { d.fill(255); FOG.tex.needsUpdate = true; return; }
  for (let i = 0; i < N * N; i++) d[i * 4] = 0;
  const stamp = (x, z, r) => { const cx = x * k, cz = z * k, rr = r * k; const i0 = Math.max(0, Math.floor(cx - rr)), i1 = Math.min(N - 1, Math.ceil(cx + rr)), j0 = Math.max(0, Math.floor(cz - rr)), j1 = Math.min(N - 1, Math.ceil(cz + rr)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dd = (i + 0.5 - cx) ** 2 + (j + 0.5 - cz) ** 2; if (dd <= rr * rr) { const v = dd > (rr - 1.2) ** 2 ? 170 : 255; if (d[(j * N + i) * 4] < v) d[(j * N + i) * 4] = v; } } };
  for (const u of G.units) if (u.alive && u.team === myTeam && u.vision) stamp(u.x, u.z, u.vision);
  stamp(FOUNTAIN[myTeam].x, FOUNTAIN[myTeam].z, 14);
  FOG.tex.needsUpdate = true;
}
// ---------------------------------------------------------------- effects from simulation events
function fxMesh(m, dur, up) { scene.add(m); world.fxMeshes.push({ m, t: 0, dur, up }); }
function ringFx(x, z, r, color, dur, grow) {
  const m = new THREE.Mesh(world.ringGeo, world.dmat(color, 0.9)); m.rotation.x = -Math.PI / 2; m.position.set(x, groundY(x, z) + 0.12, z); m.renderOrder = 3;
  fxMesh(m, dur || 0.5, (o, k) => { const s = r * (grow ? 0.3 + k * 0.7 : 1); o.scale.set(s, s, 1); o.material.opacity = 0.9 * (1 - k); });
}
function discFx(x, z, r, color, dur) { const m = new THREE.Mesh(world.discGeo, world.dmat(color, 0.5)); m.rotation.x = -Math.PI / 2; m.position.set(x, groundY(x, z) + 0.1, z); m.scale.set(r, r, 1); fxMesh(m, dur || 0.4, (o, k) => { o.material.opacity = 0.5 * (1 - k); }); }
function pillarFx(x, z, color, h, dur, w) { const m = new THREE.Mesh(new THREE.CylinderGeometry(w || 0.8, w || 0.8, h || 8, 16, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.position.set(x, groundY(x, z) + (h || 8) / 2, z); fxMesh(m, dur || 0.8, (o, k) => { o.material.opacity = 0.5 * (1 - k); o.scale.set(1 - k * 0.5, 1, 1 - k * 0.5); }); }
function sectorFx(x, z, tx, tz, r, deg, color) { const m = new THREE.Mesh(world.deco.coneGeo(deg), world.dmat(color, 0.45)); m.rotation.order = 'YXZ'; m.rotation.set(-Math.PI / 2, Math.atan2(tx - x, tz - z) + Math.PI, 0); m.position.set(x, groundY(x, z) + 0.12, z); m.scale.set(r, r, 1); fxMesh(m, 0.35, (o, k) => { o.material.opacity = 0.45 * (1 - k); }); }
function handleFx() {
  for (const e of G.fx) {
    const vis = spectate || e.x == null || seenPos(e.x, e.z);
    const gy = e.x != null ? groundY(e.x, e.z) : 0;
    switch (e.type) {
      case 'dmg': { const tg = G.byId.get(e.tgt || e.id); if (!tg || !vis) break; const mine = me && (e.src === me.id || e.tgt === me.id || e.id === me.id); if (!mine && tg.kind !== 'champ' && !spectate) break; floaters.push({ x: e.x + (Math.random() - 0.5) * 0.6, z: e.z, y: 2.6, t: 0, txt: String(e.v), col: e.dt === 'heal' ? '#70ff90' : e.dt === 'magic' ? '#b890ff' : e.dt === 'true' ? '#ffffff' : e.crit ? '#ff5030' : (me && e.tgt === me.id ? '#ff5050' : '#ffd070'), big: e.crit || (tg.kind === 'champ' && e.v > 150) }); break; }
      case 'gold': if (me && e.id === me.id) { floaters.push({ x: e.x, z: e.z, y: 2.2, t: 0, txt: '+' + e.v, col: '#ffd040', gold: true }); AU && AU.play('gold'); } break;
      case 'burst': if (vis) { burst(e.x, gy + 1, e.z, e.color, 18, 5 * (e.r || 1), 0.6, 0.5, 4); ringFx(e.x, e.z, (e.r || 1) * 1.5, e.color, 0.35, true); } break;
      case 'ring': if (vis) ringFx(e.x, e.z, e.r, e.color, e.dur || 0.5, true); break;
      case 'quake': if (vis) { ringFx(e.x, e.z, e.r, 0xd8c090, 0.6, true); discFx(e.x, e.z, e.r, e.color, 0.4); for (let i = 0; i < 30; i++) { const a = Math.random() * 6.28, r = Math.random() * e.r; emit(e.x + Math.cos(a) * r, gy + 0.2, e.z + Math.sin(a) * r, 0, 2 + Math.random() * 3, 0, 0x9a8060, 0.8, 0.6, 8); } shakeT = Math.max(shakeT, 0.25); } break;
      case 'shake': if (vis) shakeT = Math.max(shakeT, e.k || 0.4); break;
      case 'slash': if (vis) { for (let i = 0; i < 12; i++) { const a = (i / 12 - 0.5) * 2; emit(e.x + Math.cos(a) * 0.9, gy + 1.2 + Math.sin(a) * 0.6, e.z, Math.cos(a) * 2, Math.sin(a) * 2, 0, e.color, 0.5, 0.25); } } break;
      case 'spin': if (vis) { ringFx(e.x, e.z, e.r, e.color, 0.35, true); for (let i = 0; i < 24; i++) { const a = i / 24 * 6.28; emit(e.x + Math.cos(a) * e.r * 0.8, gy + 1.0, e.z + Math.sin(a) * e.r * 0.8, -Math.sin(a) * 6, 0.5, Math.cos(a) * 6, e.color, 0.5, 0.3); } } break;
      case 'fan': case 'arc': if (vis) { sectorFx(e.x, e.z, e.tx, e.tz, e.r, e.a, e.color); } break;
      case 'heal': if (vis) { for (let i = 0; i < 16; i++) emit(e.x + (Math.random() - 0.5) * 1.6, gy + 0.3, e.z + (Math.random() - 0.5) * 1.6, 0, 2 + Math.random() * 2, 0, 0x70ff90, 0.45, 0.8); ringFx(e.x, e.z, 1.5, 0x70ff90, 0.5, true); } break;
      case 'shieldfx': if (vis) { const u = G.byId.get(e.id); const m = new THREE.Mesh(GEO.sph, new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })); fxMesh(m, 1.2, (o, k) => { if (u) o.position.set(u.x, groundY(u.x, u.z) + 1.1, u.z); o.scale.setScalar(1.3 + Math.sin(k * 20) * 0.05); o.material.opacity = 0.35 * (1 - k * k); }); } break;
      case 'smoke': if (vis) for (let i = 0; i < 30; i++) emit(e.x + (Math.random() - 0.5) * e.r, gy + 0.5, e.z + (Math.random() - 0.5) * e.r, (Math.random() - 0.5) * 2, 0.8 + Math.random(), (Math.random() - 0.5) * 2, 0x605860, 1.4, 1.0); break;
      case 'trail': break;
      case 'blink': if (vis) { burst(e.x, gy + 1, e.z, 0xffffff, 14, 4, 0.5, 0.35); } break;
      case 'mark': if (vis) { pillarFx(e.x, e.z, e.color, 4, 0.6, 0.9); burst(e.x, gy + 1, e.z, e.color, 30, 7, 0.7, 0.5, 3); } break;
      case 'flame': if (vis) { pillarFx(e.x, e.z, 0xff8020, 5, 0.9, 1.5); burst(e.x, gy + 1, e.z, 0xffa020, 40, 6, 0.8, 0.8, 1); } break;
      case 'sanct': if (vis) { ringFx(e.x, e.z, e.r, 0xffe8a0, 0.9, true); discFx(e.x, e.z, e.r, 0xfff0c0, 0.7); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28; pillarFx(e.x + Math.cos(a) * e.r * 0.7, e.z + Math.sin(a) * e.r * 0.7, 0xfff0a0, 6, 1.0, 0.4); } } break;
      case 'smite': if (vis) { pillarFx(e.x, e.z, 0xffe060, 14, 0.5, 0.5); burst(e.x, gy + 1, e.z, 0xffe060, 20, 6, 0.6, 0.4); } break;
      case 'stasis': break;
      case 'phit': if (vis) burst(e.x, gy + 1.2, e.z, e.color || 0xffffff, e.vfx === 'tower' ? 14 : 6, 3, 0.45, 0.25); break;
      case 'towerhit': if (vis) burst(e.x, gy + 1, e.z, 0xffffff, 10, 4, 0.5, 0.3); break;
      case 'zonefire': if (vis) { const c = e.color || 0xffffff; ringFx(e.x, e.z, e.r, c, 0.4, true); discFx(e.x, e.z, e.r, c, 0.3); burst(e.x, gy + 0.5, e.z, c, e.vfx === 'blaze' ? 60 : 28, e.r * 2, 0.8, 0.6, 2, 2); if (e.vfx === 'blaze') { pillarFx(e.x, e.z, 0xff6a1a, 6, 0.7, e.r * 0.5); shakeT = Math.max(shakeT, 0.3); } } break;
      case 'levelup': { const u = G.byId.get(e.id); if (u && seen(u)) { pillarFx(u.x, u.z, 0xffd860, 6, 0.8, 1); if (u === me) { AU && AU.play('levelup'); hudToast('Level ' + e.lvl); } } break; }
      case 'mdeath': if (vis) burst(e.x, gy + 0.8, e.z, 0xc8c0b0, e.big ? 20 : 8, 2, 0.5, 0.5, 5); break;
      case 'sdeath': { burst(e.x, gy + 3, e.z, 0xb0a890, e.big ? 120 : 60, e.big ? 14 : 8, 1.2, 1.2, 9, 3); pillarFx(e.x, e.z, 0xffffff, e.big ? 30 : 14, 1.2, e.big ? 4 : 2); if (Math.hypot(e.x - cam.x, e.z - cam.z) < 40) shakeT = Math.max(shakeT, e.big ? 1.2 : 0.6); break; }
      case 'recall': case 'recallEnd': break;
      case 'recallDone': { const u = G.byId.get(e.id); if (u && seen(u)) pillarFx(u.x, u.z, u.team ? 0xff6080 : 0x60a0ff, 10, 0.7, 1.2); break; }
      case 'respawn': break;
      case 'cc': break;
      case 'cast': break;
      case 'buy': if (me && e.id === me.id) AU && AU.play('buy'); break;
      case 'kill': { const k = G.byId.get(e.killer), v = G.byId.get(e.victim); killfeed.push({ t: rt, k: k ? (k.kind === 'champ' ? k.name : k.kind === 'tower' ? 'Tower' : k.kind === 'minion' ? 'Minion' : k.kind === 'monster' ? 'Monster' : '?') : 'Executed', kt: k ? k.team : -1, v: v ? v.name : '?', vt: v ? v.team : -1, kc: k && k.champ, vc: v && v.champ, a: (e.assists || []).length }); if (killfeed.length > 6) killfeed.shift(); if (me && e.victim === me.id) AU && AU.play('death'); else if (me && e.killer === me.id) AU && AU.play('kill'); break; }
      case 'announce': announce(e); break;
      case 'snd': if (AU && (spectate || seenPos(e.x, e.z))) { const d = Math.hypot(e.x - cam.x, e.z - (cam.z - 2)); if (d < 40) AU.play(e.name, (e.x - cam.x) / 25, Math.max(0, 1 - d / 40)); } break;
    }
  }
  G.fx.length = 0; G.fxNetIdx = 0;
}
// ---------------------------------------------------------------- announcements, toasts
const annQ = []; let annCur = null, annT = 0;
function announce(e) {
  const good = e.team === myTeam, txt = e.txt;
  annQ.push({ txt, cls: e.k === 'win' ? 'win' : e.team < 0 ? 'neutral' : good ? 'good' : 'bad', sound: e.k });
  if (annQ.length > 4) annQ.shift();
}
function annTick(dt) {
  annT -= dt;
  if ((!annCur || annT <= 0) && annQ.length) { annCur = annQ.shift(); annT = 2.6; const el = $('announce'); el.textContent = annCur.txt; el.className = 'show ' + annCur.cls; AU && AU.announce(annCur.cls, annCur.sound); }
  else if (annCur && annT <= 0) { annCur = null; $('announce').className = ''; }
}
let toastT = 0; function hudToast(t) { const e = $('toast'); e.textContent = t; e.className = 'show'; toastT = 1.6; }
// ---------------------------------------------------------------- 2D overlay: health bars, names, damage numbers
const _p = new THREE.Vector3();
function toScreen(x, y, z) { _p.set(x, y, z).project(camera); return [(_p.x + 1) / 2 * ov.width, (1 - _p.y) / 2 * ov.height, _p.z]; }
function drawOverlay(dt, alpha) {
  og.clearRect(0, 0, ov.width, ov.height);
  const now = G.t;
  for (const u of G.units) {
    if (!u.alive || u.kind === 'ward' || !seen(u)) continue;
    const [x, z] = rpos(u, alpha);
    if (Math.abs(x - cam.x) > 50 * cam.zoom || Math.abs(z - cam.z) > 40 * cam.zoom) continue;
    const h = u.kind === 'champ' ? 3.7 * (CHAMP_LOOK[u.champ].scale || 1) : u.kind === 'minion' ? (u.mtype === 'super' ? 2.6 : 1.7) : u.kind === 'tower' ? 8 : u.kind === 'nexus' ? 9 : u.kind === 'inhib' ? 4 : u.kind === 'monster' ? (u.mtype === 'orochi' ? 6 : u.mtype === 'mizuchi' ? 4.5 : 2.6) : 2;
    const [sx, sy, sz] = toScreen(x, groundY(x, z) + h + (u.dashH || 0), z); if (sz > 1) continue;
    const sc = 1 / cam.zoom;
    if (u.kind === 'champ') {
      const w = 92 * Math.min(1.2, sc), hh = 9, bx = sx - w / 2, by = sy - 16;
      const col = u === me ? '#58e070' : u.team === myTeam ? '#4a9bff' : '#ff4a5a';
      og.fillStyle = 'rgba(0,0,0,0.75)'; og.fillRect(bx - 20, by - 2, w + 22, hh + 9);
      og.fillStyle = '#1a1a1a'; og.fillRect(bx - 18, by, 16, hh + 5); og.fillStyle = '#ffe9b0'; og.font = 'bold 11px system-ui,sans-serif'; og.textAlign = 'center'; og.fillText(u.lvl, bx - 10, by + 11);
      const sh = shieldOf(u), tot = Math.max(u.maxHp, u.hp + sh);
      og.fillStyle = '#300'; og.fillRect(bx, by, w, hh);
      og.fillStyle = col; og.fillRect(bx, by, w * u.hp / tot, hh);
      if (sh > 0) { og.fillStyle = '#e8e8e8'; og.fillRect(bx + w * u.hp / tot, by, w * sh / tot, hh); }
      og.fillStyle = 'rgba(0,0,0,0.55)'; for (let k = 100; k < u.maxHp; k += 100) { const tx = bx + w * k / tot; og.fillRect(tx, by + (k % 1000 === 0 ? 0 : 4), k % 1000 === 0 ? 1.5 : 1, k % 1000 === 0 ? hh : hh - 4); }
      if (u.maxMana) { og.fillStyle = '#103050'; og.fillRect(bx, by + hh + 1, w, 3); og.fillStyle = '#4aa0ff'; og.fillRect(bx, by + hh + 1, w * u.mana / u.maxMana, 3); }
      og.fillStyle = '#fff'; og.font = '11px system-ui,sans-serif'; og.textAlign = 'center'; og.fillText(u.name + (u.human && u !== me && u.pid ? '' : ''), sx, by - 5);
      if (u.recallT > 0) { og.fillStyle = 'rgba(0,0,0,0.7)'; og.fillRect(sx - 40, by + 18, 80, 6); og.fillStyle = '#80b8ff'; og.fillRect(sx - 40, by + 18, 80 * (1 - u.recallT / (u.recallMax || 8)), 6); }
      if (u.stunT > 0 || u.rootT > 0 || u.airT > 0) { og.fillStyle = '#ffe060'; og.font = 'bold 11px system-ui,sans-serif'; og.fillText(u.airT > 0 ? 'Airborne' : u.stunT > 0 ? 'Stunned' : 'Rooted', sx, by + 30); }
    } else if (u.kind === 'minion' || u.kind === 'monster') {
      if (u.hp >= u.maxHp && u.kind === 'monster' && !u.target) continue;
      const big = u.kind === 'monster' && MONSTERS[u.mtype].epic, w = big ? 120 : u.kind === 'monster' ? 56 : 34, hh = big ? 8 : 4;
      og.fillStyle = 'rgba(0,0,0,0.7)'; og.fillRect(sx - w / 2 - 1, sy - 1, w + 2, hh + 2);
      og.fillStyle = u.kind === 'monster' ? '#e0a040' : u.team === myTeam ? '#5aa0ff' : '#ff5060'; og.fillRect(sx - w / 2, sy, w * u.hp / u.maxHp, hh);
      if (u.kind === 'minion' && me && u.team !== myTeam && u.hp <= me.st.ad * 100 / (100 + u.st.armor) && dist(u, me) < 14) { og.strokeStyle = '#fff'; og.lineWidth = 1; og.strokeRect(sx - w / 2 - 1, sy - 1, w + 2, hh + 2); }
      if (big) { og.fillStyle = '#fff'; og.font = 'bold 12px system-ui,sans-serif'; og.textAlign = 'center'; og.fillText(MONSTERS[u.mtype].name, sx, sy - 4); }
    } else if (isStruct(u)) {
      const w = u.kind === 'nexus' ? 150 : 110, hh = 8;
      og.fillStyle = 'rgba(0,0,0,0.75)'; og.fillRect(sx - w / 2 - 2, sy - 2, w + 4, hh + 4);
      og.fillStyle = u.team === myTeam ? '#4a9bff' : '#ff4a5a'; og.fillRect(sx - w / 2, sy, w * u.hp / u.maxHp, hh);
      if (!structTargetable(u)) { og.fillStyle = 'rgba(255,255,255,0.8)'; og.font = '10px system-ui,sans-serif'; og.textAlign = 'center'; og.fillText('protected', sx, sy - 4); }
    }
  }
  // floating numbers
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i]; f.t += dt; if (f.t > 1.1) { floaters.splice(i, 1); continue; }
    const [sx, sy, sz] = toScreen(f.x, groundY(f.x, f.z) + f.y + f.t * 1.6, f.z); if (sz > 1) continue;
    og.globalAlpha = Math.min(1, (1.1 - f.t) * 2.5); og.fillStyle = f.col; og.font = `bold ${f.big ? 20 : f.gold ? 13 : 14}px system-ui,sans-serif`; og.textAlign = 'center';
    og.strokeStyle = 'rgba(0,0,0,0.8)'; og.lineWidth = 3; og.strokeText(f.txt, sx, sy); og.fillText(f.txt, sx, sy); og.globalAlpha = 1;
  }
}
function shieldOf(u) { let s = 0; if (u.buffs) for (const b of u.buffs) if (b.shield > 0) s += b.shield; return s + (u.shieldV || 0); }
// ---------------------------------------------------------------- input
const keys = {}; const mouse = { x: 0, y: 0, wx: 0, wz: 0, in: false };
let aMove = false, held = null; // held: { kind: 'abil'|'summ'|'item', i }
const raycaster = new THREE.Raycaster(), groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), _hit = new THREE.Vector3(), _ndc = new THREE.Vector2();
function mouseWorld(px, py) {
  _ndc.set(px / window.innerWidth * 2 - 1, -(py / window.innerHeight) * 2 + 1); raycaster.setFromCamera(_ndc, camera);
  if (!raycaster.ray.intersectPlane(groundPlane, _hit)) return [cam.x, cam.z];
  return [clamp(_hit.x, 1, MAPN - 1), clamp(_hit.z, 1, MAPN - 1)];
}
function unitAtMouse(filter) {
  let best = null, bd = 1e9;
  for (const u of G.units) {
    if (!u.alive || u.kind === 'ward' && u.team === myTeam || !seen(u)) continue; if (filter && !filter(u)) continue;
    const h = u.kind === 'champ' ? 1.2 : u.kind === 'tower' ? 3 : u.kind === 'nexus' ? 3 : u.kind === 'inhib' ? 1.6 : u.kind === 'monster' ? 1 : 0.7;
    const [sx, sy, sz] = toScreen(u.x, groundY(u.x, u.z) + h, u.z); if (sz > 1) continue;
    const rad = (18 + u.r * 22) / cam.zoom; const d = Math.hypot(sx - mouse.x, sy - mouse.y) - (u.kind === 'champ' ? 8 : 0);
    if (d < rad && d < bd) { bd = d; best = u; }
  }
  return best;
}
function send(cmd) {
  if (!me) return;
  if (NETS.role === 'client') { netSendCmd(cmd); return; }
  issue(me, cmd);
}
function inGameInput() { return mode === 'game' && !paused && !shopOpen() && !menuOpen(); }
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
ov.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('mousemove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.in = true; });
document.addEventListener('mouseleave', () => { mouse.in = false; });
canvas.addEventListener('mousedown', (e) => {
  if (mode !== 'game' || !G) return; AU && AU.init(); applyVolumes();
  if (menuOpen() || shopOpen()) return;
  const [wx, wz] = mouseWorld(e.clientX, e.clientY);
  if (e.button === 2) {
    held = null; aMove = false; hideIndicators();
    if (!me || !me.alive) return;
    const u = unitAtMouse((v) => v.team !== myTeam && (v.kind !== 'ward' || v.team !== myTeam));
    if (u && targetableBy(me, u)) { send({ t: 'attack', id: u.id }); world.deco.hover.visible = true; flashTarget = { u, t: 0.3 }; }
    else { send({ t: 'move', x: wx, z: wz }); clickMark(wx, wz, 0x60ff90); }
  } else if (e.button === 0) {
    if (aMove) { aMove = false; hideIndicators(); send({ t: 'amove', x: wx, z: wz }); clickMark(wx, wz, 0xff6060); return; }
    if (held) { fireHeld(); return; }
    const u = unitAtMouse(); selected = u || null;
  }
});
let selected = null, flashTarget = null;
function clickMark(x, z, color) { const m = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.65, 24), world.dmat(color, 0.9)); m.rotation.x = -Math.PI / 2; m.position.set(x, groundY(x, z) + 0.12, z); fxMesh(m, 0.45, (o, k) => { const s = 1.4 - k; o.scale.set(s, s, 1); o.material.opacity = 0.9 * (1 - k); }); }
canvas.addEventListener('wheel', (e) => { if (mode !== 'game') return; cam.zoom = clamp(cam.zoom * (e.deltaY > 0 ? 1.08 : 0.93), 0.65, 1.35); e.preventDefault(); }, { passive: false });
window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  keys[e.code] = true; AU && AU.init(); applyVolumes();
  if (mode !== 'game') return;
  if (e.code === 'Tab') { e.preventDefault(); $('score').style.display = 'block'; renderScore(); return; }
  if (e.code === 'Escape') { e.preventDefault(); if (shopOpen()) toggleShop(false); else if (held || aMove) { held = null; aMove = false; hideIndicators(); } else toggleMenu(); return; }
  if (e.code === 'KeyP') { toggleShop(); return; }
  if (!inGameInput()) return;
  if (e.repeat) return;
  const ab = { KeyQ: 0, KeyW: 1, KeyE: 2, KeyR: 3 }[e.code];
  if (ab != null && me) {
    if (e.ctrlKey || e.altKey) { send({ t: 'lvl', i: ab }); e.preventDefault(); return; }
    const d = me.def.abil[ab];
    if (d.type === 'self') { castAt('abil', ab); return; }
    held = { kind: 'abil', i: ab }; aMove = false; return;
  }
  if (e.code === 'KeyD' || e.code === 'KeyF') { const s = e.code === 'KeyD' ? 0 : 1; const id = me && me.sums[s].id; if (id === 'flash') { castAt('summ', s); return; } if (id === 'ignite' || id === 'smite') { held = { kind: 'summ', i: s }; return; } castAt('summ', s); return; }
  const it = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4, Digit6: 5 }[e.code];
  if (it != null) { castAt('item', it); return; }
  if (e.code === 'KeyT') { const [wx, wz] = mouseWorld(mouse.x, mouse.y); send({ t: 'ward', x: wx, z: wz }); return; }
  if (e.code === 'KeyA') { aMove = true; held = null; return; }
  if (e.code === 'KeyS') { send({ t: 'stop' }); return; }
  if (e.code === 'KeyB') { send({ t: 'recall' }); return; }
  if (e.code === 'KeyY') { settings.camLock = !settings.camLock; saveSettings(); hudToast(settings.camLock ? 'Camera locked' : 'Camera unlocked'); return; }
});
window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
  if (mode !== 'game') return;
  if (e.code === 'Tab') { $('score').style.display = 'none'; return; }
  const ab = { KeyQ: 0, KeyW: 1, KeyE: 2, KeyR: 3 }[e.code];
  if (ab != null && held && held.kind === 'abil' && held.i === ab && inGameInput()) fireHeld();
  if ((e.code === 'KeyD' || e.code === 'KeyF') && held && held.kind === 'summ' && held.i === (e.code === 'KeyD' ? 0 : 1) && inGameInput()) fireHeld();
});
function fireHeld() { const h = held; held = null; hideIndicators(); if (h) castAt(h.kind, h.i); }
function castAt(kind, i) {
  if (!me || !me.alive) return;
  const [wx, wz] = mouseWorld(mouse.x, mouse.y);
  if (kind === 'abil') {
    const d = me.def.abil[i]; let u = null;
    if (d.type === 'unit') { u = unitAtMouse((v) => validUnitTarget(me, d, v) || (d.ally && v === me)); if (!u && d.ally) u = me; if (!u) { const near2 = G.units.filter((v) => validUnitTarget(me, d, v) && Math.hypot(v.x - wx, v.z - wz) < 3).sort((a, b) => Math.hypot(a.x - wx, a.z - wz) - Math.hypot(b.x - wx, b.z - wz))[0]; u = near2 || null; } if (!u) { AU && AU.play('deny'); return; } }
    if (me.abil[i].lvl === 0) { hudToast('Level up this ability first (Ctrl + key)'); AU && AU.play('deny'); return; }
    if (me.abil[i].cd > 0) { AU && AU.play('deny'); return; }
    if (me.mana < lv(me.abil[i].lvl, d.cost)) { hudToast('Not enough mana'); AU && AU.play('deny'); return; }
    send({ t: 'cast', i, x: wx, z: wz, id: u ? u.id : 0 });
  } else if (kind === 'summ') {
    const id = me.sums[i].id; let u = null;
    if (id === 'ignite') u = unitAtMouse((v) => v.kind === 'champ' && v.team !== myTeam);
    if (id === 'smite') u = unitAtMouse((v) => (v.kind === 'monster' || v.kind === 'minion' || v.kind === 'champ') && v.team !== myTeam);
    if ((id === 'ignite' || id === 'smite') && !u) { AU && AU.play('deny'); return; }
    send({ t: 'summ', i, x: wx, z: wz, id: u ? u.id : 0 });
  } else send({ t: 'item', i, x: wx, z: wz });
}
function hideIndicators() { if (!world) return; const d = world.deco; d.range.visible = d.aoe.visible = d.aoeRing.visible = d.line.visible = d.cone.visible = false; }
function updateIndicators() {
  const d = world.deco; hideIndicators(); d.hover.visible = false; d.sel.visible = false;
  if (!me || !me.alive) return;
  const gy = groundY(me.x, me.z) + 0.1; const [wx, wz] = mouseWorld(mouse.x, mouse.y);
  const showRange = (r, col) => { d.range.visible = true; d.range.position.set(me.x, gy, me.z); d.range.scale.set(r, r, 1); d.range.material.color.setHex(col || 0x80c0ff); };
  if (aMove) showRange(attackRange(me, null), 0xff8080);
  if (held && held.kind === 'abil') {
    const ab = me.def.abil[held.i]; const r = ab.global ? 30 : ab.range;
    if (!ab.global) showRange(r + (ab.type === 'unit' ? me.r : 0));
    const ang = Math.atan2(wx - me.x, wz - me.z);
    if (ab.type === 'line' || ab.type === 'dash') { d.line.visible = true; d.line.position.set(me.x, gy + 0.02, me.z); d.line.rotation.order = 'YXZ'; d.line.rotation.set(-Math.PI / 2, ang + Math.PI, 0); const L = ab.global ? 30 : r; d.line.scale.set((ab.width || 1.2) * 2, ab.type === 'dash' ? Math.max(0.5, Math.min(r, Math.hypot(wx - me.x, wz - me.z))) : L, 1); }
    if (ab.type === 'circle') { const p = clampTarget(me, wx, wz, ab.range); d.aoe.visible = d.aoeRing.visible = true; d.aoe.position.set(p[0], groundY(p[0], p[1]) + 0.12, p[1]); d.aoeRing.position.copy(d.aoe.position); d.aoe.scale.set(ab.radius, ab.radius, 1); d.aoeRing.scale.set(ab.radius, ab.radius, 1); }
    if (ab.type === 'cone') { if (d.coneDeg !== ab.angle) { d.cone.geometry.dispose(); d.cone.geometry = world.deco.coneGeo(ab.angle); d.coneDeg = ab.angle; } d.cone.visible = true; d.cone.position.set(me.x, gy + 0.02, me.z); d.cone.rotation.order = 'YXZ'; d.cone.rotation.set(-Math.PI / 2, ang + Math.PI, 0); d.cone.scale.set(ab.range, ab.range, 1); }
    if (ab.type === 'self' && ab.radius) showRange(ab.radius);
  }
  if (held && held.kind === 'summ') showRange(me.sums[held.i].id === 'smite' ? 6 : 8, 0xffd080);
  const hv = unitAtMouse((v) => v.team !== myTeam);
  if (hv) { d.hover.visible = true; d.hover.position.set(hv.x, groundY(hv.x, hv.z) + 0.1, hv.z); d.hover.scale.set(hv.r + 0.3, hv.r + 0.3, 1); }
  const tg = me.cmd && me.cmd.t === 'attack' ? G.byId.get(me.cmd.id) : null;
  if (tg && tg.alive) { d.sel.visible = true; d.sel.position.set(tg.x, groundY(tg.x, tg.z) + 0.1, tg.z); d.sel.scale.set(tg.r + 0.4, tg.r + 0.4, 1); }
  canvas.style.cursor = hv && hv.team !== myTeam ? 'crosshair' : 'default';
}
function cameraControl(dt) {
  const sp = 45 * cam.zoom * dt;
  if (mode !== 'game') return;
  const lock = (settings.camLock || keys.Space) && me && (me.alive || true);
  if (lock && me) { cam.x += (me.x - cam.x) * Math.min(1, dt * 10); cam.z += (me.z - cam.z) * Math.min(1, dt * 10); }
  else {
    if (keys.ArrowLeft) cam.x -= sp; if (keys.ArrowRight) cam.x += sp; if (keys.ArrowUp) cam.z -= sp; if (keys.ArrowDown) cam.z += sp;
    if (settings.edgePan && mouse.in && document.hasFocus() && !menuOpen() && !shopOpen()) { const m = 6; if (mouse.x < m) cam.x -= sp; if (mouse.x > window.innerWidth - m) cam.x += sp; if (mouse.y < m) cam.z -= sp; if (mouse.y > window.innerHeight - m) cam.z += sp; }
  }
  cam.x = clamp(cam.x, 5, MAPN - 5); cam.z = clamp(cam.z, 5, MAPN - 5);
}
// ---------------------------------------------------------------- minimap
const mm = $('minimap'), mmg = mm.getContext('2d'); let mmBase = null, mmT = 0;
function drawMinimap(dt) {
  mmT -= dt; if (mmT > 0) return; mmT = 0.1;
  if (!mmBase) mmBase = drawMinimapBase(mm.width);
  const S = mm.width / MAPN; mmg.drawImage(mmBase, 0, 0);
  // fog
  if (!spectate) { mmg.fillStyle = 'rgba(0,0,0,0.45)'; const N = FOG.N, k = mm.width / N; for (let j = 0; j < N; j += 2) for (let i = 0; i < N; i += 2) if (FOG.data[(j * N + i) * 4] < 100) mmg.fillRect(i * k, j * k, k * 2 + 0.5, k * 2 + 0.5); }
  for (const u of G.units) {
    if (!u.alive && !isStruct(u)) continue; if (!seen(u) && !isStruct(u)) continue;
    const x = u.x * S, y = u.z * S;
    if (isStruct(u)) { mmg.fillStyle = !u.alive ? '#444' : u.team === myTeam ? '#4a9bff' : '#ff4a5a'; const s = u.kind === 'nexus' ? 5 : u.kind === 'inhib' ? 3.5 : 3; if (u.kind === 'tower') { mmg.fillRect(x - s, y - s, s * 2, s * 2); mmg.strokeStyle = '#000'; mmg.strokeRect(x - s, y - s, s * 2, s * 2); } else { mmg.beginPath(); mmg.arc(x, y, s, 0, 6.3); mmg.fill(); } continue; }
    if (u.kind === 'minion') { mmg.fillStyle = u.team === myTeam ? '#7ab8ff' : '#ff7a8a'; mmg.fillRect(x - 1.2, y - 1.2, 2.4, 2.4); continue; }
    if (u.kind === 'monster') { mmg.fillStyle = MONSTERS[u.mtype].epic ? '#c060ff' : '#e0b040'; mmg.beginPath(); mmg.arc(x, y, MONSTERS[u.mtype].epic ? 4 : 2, 0, 6.3); mmg.fill(); continue; }
    if (u.kind === 'ward') { mmg.fillStyle = u.team === myTeam ? '#ffe080' : '#ff8080'; mmg.fillRect(x - 1.5, y - 1.5, 3, 3); continue; }
  }
  for (const c of G.champs) {
    if (!c.alive || !seen(c)) continue; const x = c.x * S, y = c.z * S;
    mmg.fillStyle = c === me ? '#ffe060' : c.team === myTeam ? '#2a6acc' : '#cc2a3a'; mmg.beginPath(); mmg.arc(x, y, 5.5, 0, 6.3); mmg.fill();
    mmg.strokeStyle = c === me ? '#fff' : '#000'; mmg.lineWidth = 1.5; mmg.stroke(); mmg.fillStyle = '#fff'; mmg.font = 'bold 7px system-ui'; mmg.textAlign = 'center'; mmg.fillText(c.name[0], x, y + 2.5);
  }
  // camera frustum box
  const corners = [[0, 0], [window.innerWidth, 0], [window.innerWidth, window.innerHeight], [0, window.innerHeight]].map(([px, py]) => mouseWorld(px, py));
  mmg.strokeStyle = 'rgba(255,255,255,0.8)'; mmg.lineWidth = 1; mmg.beginPath(); corners.forEach((p, i) => (i ? mmg.lineTo(p[0] * S, p[1] * S) : mmg.moveTo(p[0] * S, p[1] * S))); mmg.closePath(); mmg.stroke();
}
let mmDrag = false;
function mmWorld(e) { const r = mm.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * MAPN, (e.clientY - r.top) / r.height * MAPN]; }
mm.addEventListener('contextmenu', (e) => e.preventDefault());
mm.addEventListener('mousedown', (e) => { if (mode !== 'game') return; e.stopPropagation(); const [x, z] = mmWorld(e); if (e.button === 2) { send({ t: 'move', x, z }); } else { mmDrag = true; cam.x = x; cam.z = z; } });
window.addEventListener('mousemove', (e) => { if (mmDrag) { const [x, z] = mmWorld(e); cam.x = clamp(x, 5, 195); cam.z = clamp(z, 5, 195); } });
window.addEventListener('mouseup', () => { mmDrag = false; });

// ---------------------------------------------------------------- HUD (bottom panel, top bar, killfeed)
let hudT = 0;
const iconCache = new Map();
function iconURL(kind, a, b) { const k = kind + a + '_' + b; if (!iconCache.has(k)) iconCache.set(k, (kind === 'ab' ? abilityIcon(a, b, 64) : itemIcon(a, 48)).toDataURL()); return iconCache.get(k); }
function hudBuild() {
  const c = me || G.champs[0];
  $('hudPortrait').style.backgroundImage = `url(${PORTRAITS[c.champ] || ''})`;
  const ab = $('hudAbils'); ab.innerHTML = '';
  ['Q', 'W', 'E', 'R'].forEach((k, i) => {
    const d = document.createElement('div'); d.className = 'abil'; d.dataset.i = i;
    d.innerHTML = `<img src="${iconURL('ab', c.champ, i)}"><div class="cd"></div><span class="key">${k}</span><span class="cost"></span><div class="pips">${'<i></i>'.repeat(i === 3 ? 3 : 5)}</div><button class="lvlup" title="Level up (Ctrl+${k})">+</button>`;
    d.querySelector('.lvlup').onclick = (e) => { e.stopPropagation(); send({ t: 'lvl', i }); };
    d.onmouseenter = () => showTip(d, abilTip(c, i)); d.onmouseleave = hideTip;
    ab.appendChild(d);
  });
  const pv = document.createElement('div'); pv.className = 'abil passive'; pv.innerHTML = `<img src="${iconURL('ab', c.champ, 4)}">`; pv.onmouseenter = () => showTip(pv, `<b>${c.def.passive.name}</b> (passive)<br>${c.def.passive.desc}`); pv.onmouseleave = hideTip; ab.prepend(pv);
  const sm = $('hudSums'); sm.innerHTML = '';
  c.sums.forEach((s, i) => { const d = document.createElement('div'); d.className = 'sum'; d.style.background = SUMMS[s.id].col; d.innerHTML = `<b>${SUMMS[s.id].name[0]}</b><div class="cd"></div><span class="key">${i ? 'F' : 'D'}</span>`; d.onmouseenter = () => showTip(d, `<b>${SUMMS[s.id].name}</b> (${i ? 'F' : 'D'})<br>${SUMMS[s.id].desc}<br><i>Cooldown ${SUMMS[s.id].cd} s</i>`); d.onmouseleave = hideTip; sm.appendChild(d); });
  const it = $('hudItems'); it.innerHTML = '';
  ['1', '2', '3', '4', '5', '6'].forEach((k, i) => { const d = document.createElement('div'); d.className = 'item'; d.dataset.i = i; d.innerHTML = `<div class="cd"></div><span class="key">${k}</span><span class="n"></span>`; d.onclick = () => { if (shopOpen()) { shopSel = i; renderShop(); } }; d.onmouseenter = () => { const x = (me || c).items[i]; if (x) showTip(d, itemTip(x.id)); }; d.onmouseleave = hideTip; it.appendChild(d); });
  const w = document.createElement('div'); w.className = 'item ward'; w.innerHTML = '<div class="cd"></div><span class="key">T</span><span class="n"></span>'; w.onmouseenter = () => showTip(w, '<b>Paper Lantern Ward</b> (T)<br>Place a ward that gives vision for 90 s and lets you see into brush. Up to 2 charges, one every 90 s.'); w.onmouseleave = hideTip; it.appendChild(w);
  hudT = 0; hudUpdate(0);
}
function abilTip(c, i) { const d = c.def.abil[i], a = c.abil[i], L = Math.max(1, a.lvl); return `<b>${d.name}</b> (${'QWER'[i]})${d.ult ? ' · Ultimate' : ''}<br>${d.desc(L, c)}<br><i>Cooldown ${d.cd.join(' / ')} s · Cost ${d.cost.join(' / ')} mana${d.range ? ' · Range ' + d.range : ''}</i>`; }
function itemTip(id) { const d = ITEMS[id]; let s = `<b>${d.name}</b> · ${d.cost}g<br>`; for (const k in d.st) s += statStr(k, d.st[k]) + '<br>'; if (d.active) s += `<i>Active: ${d.active.desc}</i><br>`; if (d.from) s += `<span class="dim">Built from: ${d.from.map((f) => ITEMS[f].name).join(', ')}</span>`; return s; }
const tipEl = $('tip');
function showTip(el, html) { tipEl.innerHTML = html; tipEl.style.display = 'block'; const r = el.getBoundingClientRect(); tipEl.style.left = Math.max(4, Math.min(window.innerWidth - 330, r.left + r.width / 2 - 160)) + 'px'; tipEl.style.bottom = (window.innerHeight - r.top + 8) + 'px'; tipEl.style.top = 'auto'; }
function hideTip() { tipEl.style.display = 'none'; }
const fmtT = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
function hudUpdate(dt) {
  hudT -= dt; if (hudT > 0) return; hudT = 0.08;
  const c = me || (spectate ? (G.champs.find((x) => x.id === specFollow) || G.champs[0]) : null); if (!c) return;
  $('hpFill').style.width = (100 * c.hp / c.maxHp) + '%'; $('hpTxt').textContent = `${Math.ceil(c.hp)} / ${Math.round(c.maxHp)}`;
  $('mpFill').style.width = (c.maxMana ? 100 * c.mana / c.maxMana : 0) + '%'; $('mpTxt').textContent = `${Math.floor(c.mana)} / ${Math.round(c.maxMana)}`;
  $('hudLvl').textContent = c.lvl; $('xpFill').style.height = (c.lvl >= MAX_LVL ? 100 : 100 * c.xp / XP_NEED(c.lvl)) + '%';
  $('hudGold').textContent = Math.floor(c.gold);
  const st = c.st;
  $('hudStats').innerHTML = `<span title="Attack damage">⚔ ${Math.round(st.ad)}</span><span title="Ability power">✦ ${Math.round(st.ap)}</span><span title="Armor">⛨ ${Math.round(st.armor)}</span><span title="Magic resist">◈ ${Math.round(st.mr)}</span><span title="Attack speed">» ${st.as.toFixed(2)}</span><span title="Crit chance">✶ ${Math.round(st.crit * 100)}%</span><span title="Ability haste">↻ ${Math.round(st.haste)}</span><span title="Move speed">➶ ${Math.round(msNowSafe(c) * 75)}</span>`;
  const abs = $('hudAbils').querySelectorAll('.abil:not(.passive)');
  abs.forEach((el, i) => {
    const a = c.abil[i], d = c.def.abil[i]; const cdEl = el.querySelector('.cd');
    const max = abilCdMax(c, i); const left = Math.max(0, a.cd);
    el.classList.toggle('locked', a.lvl === 0); el.classList.toggle('nomana', a.lvl > 0 && c.mana < lv(a.lvl, d.cost));
    cdEl.style.background = left > 0 ? `conic-gradient(rgba(0,0,0,0) ${360 * (1 - left / max)}deg, rgba(0,0,0,0.7) 0)` : 'none'; cdEl.textContent = left > 0 ? (left < 1 ? left.toFixed(1) : Math.ceil(left)) : '';
    el.querySelector('.cost').textContent = a.lvl ? lv(a.lvl, d.cost) || '' : '';
    el.querySelectorAll('.pips i').forEach((p, k) => p.classList.toggle('on', k < a.lvl));
    const canLvl = c.points > 0 && (d.ult ? a.lvl < 3 && c.lvl >= 6 + a.lvl * 5 : a.lvl < 5 && a.lvl < Math.ceil(c.lvl / 2));
    el.querySelector('.lvlup').style.display = canLvl && c === me ? 'block' : 'none';
  });
  $('hudSums').querySelectorAll('.sum').forEach((el, i) => { const s = c.sums[i]; const cdEl = el.querySelector('.cd'); const left = Math.max(0, s.cd); cdEl.style.background = left > 0 ? `conic-gradient(rgba(0,0,0,0) ${360 * (1 - left / SUMMS[s.id].cd)}deg, rgba(0,0,0,0.72) 0)` : 'none'; cdEl.textContent = left > 0 ? Math.ceil(left) : ''; });
  $('hudItems').querySelectorAll('.item').forEach((el, i) => {
    if (el.classList.contains('ward')) { el.querySelector('.n').textContent = c.ward.charges; el.style.backgroundImage = 'none'; el.classList.toggle('empty', c.ward.charges <= 0); return; }
    const x = c.items[i]; el.style.backgroundImage = x ? `url(${iconURL('it', x.id)})` : 'none'; el.querySelector('.n').textContent = x && x.n > 1 ? x.n : '';
    const cd = c.itemCd[i] || 0, cdEl = el.querySelector('.cd'); cdEl.style.background = cd > 0 && x ? 'rgba(0,0,0,0.6)' : 'none'; cdEl.textContent = cd > 0 && x ? Math.ceil(cd) : '';
    el.classList.toggle('sel', shopOpen() && shopSel === i);
  });
  // top bar
  const ts = G.teamStats; $('topKills').innerHTML = `<b style="color:${TEAM_CSS[myTeam]}">${ts[myTeam].kills}</b> ⚔ <b style="color:${TEAM_CSS[1 - myTeam]}">${ts[1 - myTeam].kills}</b> <span class="dim">Towers ${ts[myTeam].towers} / ${ts[1 - myTeam].towers}</span>`;
  $('topMe').textContent = `${c.kills}/${c.deaths}/${c.assists} · CS ${c.cs}`; $('topTime').textContent = fmtT(G.t);
  if (DEBUG || settings.showFps) $('topFps').textContent = fpsVal + ' fps'; else $('topFps').textContent = '';
  // buffs
  const bl = (c.buffs || []).filter((b) => BUFFS[b.id] || ['roar', 'paperward', 'ironwill', 'dragon', 'howl', 'veil', 'windstep', 'haste', 'barrier', 'potion', 'ember', 'oniburn', 'lotus', 'mend', 'foxfire'].includes(b.id));
  const bn = { roar: 'Iron Roar', paperward: 'Paper Ward', ironwill: 'Iron Will', dragon: 'Dragon form', howl: 'Howl', veil: 'Smoke Veil', windstep: 'Wind Step', haste: 'Haste', barrier: 'Barrier', potion: 'Potion', ember: 'Burning', oniburn: 'Oni burn', lotus: 'Lotus shield', mend: 'Mend', foxfire: 'Foxfire' };
  let bhtml = bl.map((b) => `<span class="buff">${esc(BUFFS[b.id] ? BUFFS[b.id].name : bn[b.id])} ${Math.ceil(b.t)}s</span>`).join('');
  if (G.teamStats[c.team].serpents) bhtml += `<span class="buff">River Serpent x${G.teamStats[c.team].serpents}</span>`;
  if (G.teamStats[c.team].orochiT > G.t) bhtml += `<span class="buff">Orochi ${Math.ceil(G.teamStats[c.team].orochiT - G.t)}s</span>`;
  $('hudBuffs').innerHTML = bhtml;
  // death overlay
  const dead = me && !me.alive; $('deathBox').style.display = dead ? 'block' : 'none'; if (dead) $('deathBox').textContent = `Respawning in ${Math.ceil(me.respawnT)} s · you can shop (P)`;
  // killfeed
  $('killfeed').innerHTML = killfeed.filter((k) => rt - k.t < 9).map((k) => `<div class="kf"><span style="color:${k.kt < 0 ? '#ddd' : TEAM_CSS[k.kt]}">${esc(k.k)}</span> <span class="x">⚔</span> <span style="color:${k.vt < 0 ? '#ddd' : TEAM_CSS[k.vt]}">${esc(k.v)}</span>${k.a ? ` <span class="dim">+${k.a}</span>` : ''}</div>`).join('');
  if (toastT > 0) { toastT -= 0.08; if (toastT <= 0) $('toast').className = ''; }
  if (shopOpen()) { $('shopGold').textContent = Math.floor(c.gold) + 'g'; }
  if ($('score').style.display === 'block') renderScore();
}
function msNowSafe(c) { try { return msNow(c); } catch (e) { return c.st.ms; } }
function abilCdMax(c, i) { const d = c.def.abil[i]; return Math.max(0.1, lv(Math.max(1, c.abil[i].lvl), d.cd) * 100 / (100 + c.st.haste)); }
// ---------------------------------------------------------------- scoreboard
function renderScore() {
  const rows = (t) => G.champs.filter((c) => c.team === t).map((c) => `<tr class="${c === me ? 'meRow' : ''}"><td><img class="pi" src="${PORTRAITS[c.champ] || ''}"> ${esc(c.name)}${c.human ? (c === me ? ' (you)' : ' (player)') : ' <span class="dim">bot · ' + c.role + '</span>'}</td><td>${c.lvl}</td><td>${c.kills}/${c.deaths}/${c.assists}</td><td>${c.cs}</td><td class="its">${c.items.map((x) => x ? `<img src="${iconURL('it', x.id)}" title="${esc(ITEMS[x.id].name)}">` : '<i></i>').join('')}</td><td>${c.alive ? '' : Math.ceil(c.respawnT) + 's'}</td></tr>`).join('');
  $('score').innerHTML = `<div class="sb"><h3 style="color:${TEAM_CSS[0]}">${TEAM_NAMES[0]} · ${G.teamStats[0].kills} kills · ${G.teamStats[0].towers} towers</h3><table><tr><th>Champion</th><th>Lvl</th><th>K/D/A</th><th>CS</th><th>Items</th><th></th></tr>${rows(0)}</table>
    <h3 style="color:${TEAM_CSS[1]}">${TEAM_NAMES[1]} · ${G.teamStats[1].kills} kills · ${G.teamStats[1].towers} towers</h3><table><tr><th>Champion</th><th>Lvl</th><th>K/D/A</th><th>CS</th><th>Items</th><th></th></tr>${rows(1)}</table>
    <div class="dim">Time ${fmtT(G.t)} · River Serpents ${G.teamStats[0].serpents} / ${G.teamStats[1].serpents}</div></div>`;
}
// ---------------------------------------------------------------- shop
let shopSel = -1;
const shopOpen = () => $('shop').style.display === 'block';
function toggleShop(on) { if (mode !== 'game' || !me) return; const s = $('shop'); const open = on == null ? !shopOpen() : on; s.style.display = open ? 'block' : 'none'; if (open) { shopSel = -1; renderShop(); } hideTip(); }
function renderShop() {
  const c = me; if (!c) return;
  const can = canShop(c);
  const card = (id) => { const d = ITEMS[id]; const p = itemCostFor(c, id).price; const afford = c.gold >= p; return `<div class="sitem ${afford ? '' : 'poor'}" data-id="${id}"><img src="${iconURL('it', id)}"><div><b>${esc(d.name)}</b><span class="price">${p}g</span></div></div>`; };
  const tiers = { 'Starter and basic': ITEM_IDS.filter((i) => ITEMS[i].tier <= 1), 'Boots and components': ITEM_IDS.filter((i) => ITEMS[i].tier === 2), 'Completed': ITEM_IDS.filter((i) => ITEMS[i].tier === 3) };
  $('shopBody').innerHTML = `<div class="shopTop"><b>Shop</b> <span id="shopGold">${Math.floor(c.gold)}g</span> <span class="dim">${can ? 'Left-click an item to see it, right-click or double-click to buy.' : 'You can only buy at your fountain (or while dead).'}</span><button class="pbtn sm" id="shopClose">Close (P)</button></div>
    <div class="rec"><span class="dim">Recommended for ${esc(c.def.name)}:</span> ${c.def.build.map(card).join('')}</div>
    ${Object.entries(tiers).map(([n, l]) => `<h4>${n}</h4><div class="sgrid">${l.map(card).join('')}</div>`).join('')}
    <div id="shopInfo"></div>`;
  $('shopClose').onclick = () => toggleShop(false);
  $('shopBody').querySelectorAll('.sitem').forEach((el) => {
    const id = el.dataset.id;
    el.onclick = () => { $('shopInfo').innerHTML = itemTip(id) + `<br><button class="pbtn sm" id="shopBuy">Buy ${itemCostFor(c, id).price}g</button>`; $('shopBuy').onclick = () => doBuy(id); };
    el.ondblclick = () => doBuy(id); el.oncontextmenu = (e) => { e.preventDefault(); doBuy(id); };
  });
  if (shopSel >= 0 && c.items[shopSel]) { const x = c.items[shopSel]; $('shopInfo').innerHTML = itemTip(x.id) + `<br><button class="pbtn sm" id="shopSell">Sell for ${Math.floor(ITEMS[x.id].cost * 0.7 * (x.id === 'potion' ? x.n : 1))}g</button>`; $('shopSell').onclick = () => { send({ t: 'sell', s: shopSel }); shopSel = -1; setTimeout(renderShop, 60); }; }
}
function doBuy(id) { if (!me) return; if (!canShop(me)) { hudToast('Go back to your fountain to buy'); AU && AU.play('deny'); return; } send({ t: 'buy', item: id }); setTimeout(renderShop, 80); }
// ---------------------------------------------------------------- pause menu (offline), settings
const menuOpen = () => $('pause').style.display === 'block';
function toggleMenu(on) {
  const open = on == null ? !menuOpen() : on; $('pause').style.display = open ? 'block' : 'none';
  if (NETS.role !== 'host' && NETS.role !== 'client') paused = open;
  if (open) renderSettings($('pauseSet'));
}
function renderSettings(box) {
  box.innerHTML = `<div class="set"><span>Master volume</span><input type="range" min="0" max="1" step="0.05" value="${settings.master}" data-k="master"></div>
    <div class="set"><span>Effects</span><input type="range" min="0" max="1" step="0.05" value="${settings.sfx}" data-k="sfx"></div>
    <div class="set"><span>Music</span><input type="range" min="0" max="1" step="0.05" value="${settings.music}" data-k="music"></div>
    <div class="set"><span>Pan camera at screen edges</span><input type="checkbox" ${settings.edgePan ? 'checked' : ''} data-c="edgePan"></div>
    <div class="set"><span>Camera locked on champion (Y)</span><input type="checkbox" ${settings.camLock ? 'checked' : ''} data-c="camLock"></div>
    <div class="set"><span>Show FPS</span><input type="checkbox" ${settings.showFps ? 'checked' : ''} data-c="showFps"></div>`;
  box.querySelectorAll('input[type=range]').forEach((el) => (el.oninput = () => { settings[el.dataset.k] = +el.value; applyVolumes(); saveSettings(); }));
  box.querySelectorAll('input[type=checkbox]').forEach((el) => (el.onchange = () => { settings[el.dataset.c] = el.checked; saveSettings(); }));
}
$('pResume').onclick = () => toggleMenu(false);
$('pQuit').onclick = () => { toggleMenu(false); if (NETS.role) netLeave(); endToMenu(); };
$('pSurrender').onclick = () => { if (!G || !me || NETS.role === 'client') return; toggleMenu(false); const n = G.units.find((u) => u.kind === 'nexus' && u.team === me.team); if (n) { n.hp = 1; kill(n, null); } };

// ---------------------------------------------------------------- end screen
let ended = false;
function checkEnd() {
  if (!G.over || ended) return; ended = true;
  const win = me ? G.winner === me.team : null;
  if (me && NETS.role !== 'client') { /* local stats */ }
  if (me) { profile.games++; if (win) profile.wins++; profile.kills += me.kills; profile.deaths += me.deaths; profile.assists += me.assists; const b = profile.byChamp[me.champ] || (profile.byChamp[me.champ] = { g: 0, w: 0 }); b.g++; if (win) b.w++; saveProfile(); }
  AU && AU.matchEnd(win !== false);
  setTimeout(() => showEnd(win), 2500);
}
function showEnd(win) {
  mode = 'end'; showScreen('end');
  const t = win == null ? `${TEAM_NAMES[G.winner]} wins` : win ? 'Victory' : 'Defeat';
  const rows = (team) => G.champs.filter((c) => c.team === team).map((c) => `<tr class="${c === me ? 'meRow' : ''}"><td><img class="pi" src="${PORTRAITS[c.champ] || ''}"> ${esc(c.name)}${c.human ? '' : ' <span class="dim">bot</span>'}</td><td>${c.lvl}</td><td>${c.kills}/${c.deaths}/${c.assists}</td><td>${c.cs}</td><td>${Math.round(c.totalGold).toLocaleString()}</td><td>${Math.round(c.dmgToChamps).toLocaleString()}</td><td>${Math.round(c.healed || 0).toLocaleString()}</td><td class="its">${c.items.map((x) => x ? `<img src="${iconURL('it', x.id)}">` : '<i></i>').join('')}</td></tr>`).join('');
  $('endBody').innerHTML = `<h1 class="${win === false ? 'bad' : 'good'}">${t}</h1><div class="dim">Match length ${fmtT(G.endT || G.t)}</div>
    ${[0, 1].map((tm) => `<h3 style="color:${TEAM_CSS[tm]}">${TEAM_NAMES[tm]}${G.winner === tm ? ' · winner' : ''}</h3><table class="eb"><tr><th>Champion</th><th>Lvl</th><th>K/D/A</th><th>CS</th><th>Gold</th><th>Damage to champions</th><th>Healing</th><th>Items</th></tr>${rows(tm)}</table>`).join('')}`;
}
$('endAgain').onclick = () => { if (NETS.role) { netLeave(); } openSelect(); };
$('endMenu').onclick = () => { if (NETS.role) netLeave(); endToMenu(); };
function endToMenu() { mode = 'menu'; G = null; me = null; ended = false; clearModels(); showScreen('menu'); renderMenu(); AU && AU.menuMusic(true); }

// ---------------------------------------------------------------- screens: menu, champion select
function showScreen(s) { for (const id of ['menu', 'select', 'hud', 'end', 'mp']) $(id).style.display = id === s ? (id === 'hud' ? 'block' : 'flex') : 'none'; ov.style.display = s === 'hud' ? 'block' : 'none'; }
const PORTRAITS = {};
function makePortraits() {
  let r2; try { r2 = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch (e) { return; }
  r2.setSize(160, 160); r2.outputColorSpace = THREE.SRGBColorSpace;
  const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xffffff, 0x404050, 1.4)); const dl = new THREE.DirectionalLight(0xffffff, 1.2); dl.position.set(1, 2, 3); sc.add(dl);
  const cm = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  for (const id of CHAMP_IDS) {
    const R = buildChampModel(id, 0); R.ring.visible = false; sc.add(R.root); R.root.rotation.y = 0.35;
    animChamp(R, { t: 0, anim: 'idle' }, 1);
    const hy = 2.0 * R.baseScale; cm.position.set(0, hy + 0.1, 2.4); cm.lookAt(0, hy - 0.25, 0);
    r2.render(sc, cm); PORTRAITS[id] = r2.domElement.toDataURL(); sc.remove(R.root);
  }
  r2.dispose(); try { r2.forceContextLoss(); } catch (e) { /* ignore */ }
}
function renderMenu() {
  $('menuStats').textContent = profile.games ? `${profile.games} games · ${profile.wins} wins · K/D/A ${profile.kills}/${profile.deaths}/${profile.assists}` : 'No games played yet';
}
$('mPlay').onclick = () => { AU && AU.init(); applyVolumes(); AU && AU.click(); openSelect(); };
$('mSpec').onclick = () => { AU && AU.init(); applyVolumes(); const picks = []; fillTeam(picks, 0, settings.diff); fillTeam(picks, 1, settings.diff); startMatch(picks, { diff: settings.diff }); };
$('mHow').onclick = () => { $('how').style.display = 'block'; };
$('howClose').onclick = () => { $('how').style.display = 'none'; };
$('mSettings').onclick = () => { $('menuSet').style.display = $('menuSet').style.display === 'block' ? 'none' : 'block'; renderSettings($('menuSetBody')); };
let selChamp = settings.champ, selRole = settings.role, selSums = settings.sums.slice();
function openSelect(forNet) {
  mode = 'select'; showScreen('select'); selNet = !!forNet;
  renderSelect();
}
let selNet = false;
function renderSelect() {
  const grid = CHAMP_IDS.map((id) => `<div class="ccard ${id === selChamp ? 'on' : ''}" data-id="${id}"><img src="${PORTRAITS[id] || ''}"><b>${CHAMPS[id].name}</b><span>${CHAMPS[id].role}</span></div>`).join('');
  const d = CHAMPS[selChamp];
  const fakeC = { st: { ad: d.base.ad, ap: 0 }, baseAd: d.base.ad, lvl: 1 };
  const abil = [`<div class="arow"><img src="${iconURL('ab', selChamp, 4)}"><div><b>${d.passive.name}</b> <span class="dim">passive</span><br>${d.passive.desc}</div></div>`].concat(d.abil.map((a, i) => `<div class="arow"><img src="${iconURL('ab', selChamp, i)}"><div><b>${'QWER'[i]} · ${a.name}</b>${a.ult ? ' <span class="dim">ultimate, level 6</span>' : ''}<br>${a.desc(1, fakeC)}<br><span class="dim">Cooldown ${a.cd.join('/')} s · ${a.cost.join('/')} mana</span></div></div>`)).join('');
  const roleBtns = ['top', 'jungle', 'mid', 'bot', 'support'].map((r) => `<button class="tog ${selRole === r ? 'on' : ''}" data-role="${r}">${r[0].toUpperCase() + r.slice(1)}</button>`).join('');
  const sumBtns = (k) => SUMM_IDS.map((s) => `<button class="tog ${selSums[k] === s ? 'on' : ''}" data-sum="${k}" data-s="${s}" title="${esc(SUMMS[s].desc)}">${SUMMS[s].name}</button>`).join('');
  const diffBtns = DIFF.map((x, i) => `<button class="tog ${settings.diff === i ? 'on' : ''}" data-diff="${i}">${x.name}</button>`).join('');
  $('selBody').innerHTML = `<div class="selL"><h2>Choose your champion</h2><div class="cgrid">${grid}</div>
      <div class="set"><span>Position</span><span>${roleBtns}</span></div>
      <div class="set"><span>Spell D</span><span class="wrap">${sumBtns(0)}</span></div><div class="set"><span>Spell F</span><span class="wrap">${sumBtns(1)}</span></div>
      ${selNet ? '' : `<div class="set"><span>Bot difficulty</span><span>${diffBtns}</span></div>`}
      <div class="btns">${selNet ? '<button class="pbtn" id="selLock">Lock in</button>' : '<button class="pbtn big" id="selStart">Start 5v5 vs bots</button>'} <button class="pbtn" id="selBack">Back</button></div></div>
    <div class="selR"><div class="chead"><img src="${PORTRAITS[selChamp] || ''}"><div><h2>${d.name}</h2><div class="dim">${d.title} · ${d.role} · ${d.ranged ? 'Ranged' : 'Melee'}</div><div class="dim">Recommended: ${d.build.map((b) => ITEMS[b].name).join(', ')}</div></div></div>${abil}</div>`;
  $('selBody').querySelectorAll('.ccard').forEach((el) => (el.onclick = () => { selChamp = el.dataset.id; const r = ROLE_OF[CHAMPS[selChamp].role]; if (r) selRole = r; if (selRole === 'jungle' && !selSums.includes('smite')) selSums[1] = 'smite'; AU && AU.click(); renderSelect(); if (selNet) netPick(); }));
  $('selBody').querySelectorAll('[data-role]').forEach((el) => (el.onclick = () => { selRole = el.dataset.role; if (selRole === 'jungle' && !selSums.includes('smite')) selSums[1] = 'smite'; renderSelect(); if (selNet) netPick(); }));
  $('selBody').querySelectorAll('[data-sum]').forEach((el) => (el.onclick = () => { const k = +el.dataset.sum, s = el.dataset.s; if (selSums[1 - k] === s) selSums[1 - k] = selSums[k]; selSums[k] = s; renderSelect(); if (selNet) netPick(); }));
  $('selBody').querySelectorAll('[data-diff]').forEach((el) => (el.onclick = () => { settings.diff = +el.dataset.diff; saveSettings(); renderSelect(); }));
  if ($('selStart')) $('selStart').onclick = () => {
    settings.champ = selChamp; settings.role = selRole; settings.sums = selSums.slice(); saveSettings();
    const picks = [{ champ: selChamp, team: 0, human: true, name: settings.name && settings.name !== 'Player' ? settings.name : CHAMPS[selChamp].name, role: selRole, sums: selSums.slice(), pid: 'host' }];
    fillTeam(picks, 0, settings.diff); fillTeam(picks, 1, settings.diff);
    startMatch(picks, { diff: settings.diff });
  };
  if ($('selLock')) $('selLock').onclick = () => { netPick(true); showScreen('mp'); renderMp(); };
  $('selBack').onclick = () => { if (selNet) { showScreen('mp'); renderMp(); } else { mode = 'menu'; showScreen('menu'); } };
}
// champion showcase behind the menus
let showcase = null;
function renderShowcase(dt) {
  if (!showcase) {
    const sc = new THREE.Scene(); sc.background = new THREE.Color(0x0c1018);
    sc.add(new THREE.HemisphereLight(0xcfe0ff, 0x302020, 1.1)); const dl = new THREE.DirectionalLight(0xffeedd, 1.4); dl.position.set(-3, 6, 4); sc.add(dl);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(4, 48), new THREE.MeshStandardMaterial({ color: 0x2a2a30, roughness: 0.9 })); ground.rotation.x = -Math.PI / 2; sc.add(ground);
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.6, 3.75, 64), new THREE.MeshBasicMaterial({ color: 0xc8202a })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01; sc.add(ring);
    const lil = new THREE.Group(); for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2, r = 3.9 + Math.random() * 0.5; const f = mk('cone', M(0xe0182a), [Math.cos(a) * r, 0.3, Math.sin(a) * r], [0.08, 0.5, 0.08]); lil.add(f); } sc.add(lil);
    const cm = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    showcase = { sc, cm, R: null, id: null, t: 0 };
  }
  const S = showcase; const id = mode === 'select' ? selChamp : CHAMP_IDS[Math.floor(rt / 6) % CHAMP_IDS.length];
  if (S.id !== id) { if (S.R) S.sc.remove(S.R.root); S.R = buildChampModel(id, 0); S.R.ring.visible = false; S.sc.add(S.R.root); S.id = id; S.t = 0; }
  S.t += dt; const cyc = S.t % 6; const anim = cyc > 2 && cyc < 2.8 ? 'attack' : cyc > 4 && cyc < 4.6 ? 'cast' : 'idle';
  S.R.root.rotation.y = 0.5 + Math.sin(rt * 0.4) * 0.4;
  animChamp(S.R, { t: rt, anim, animT: anim === 'attack' ? cyc - 2 : cyc - 4, animDur: 0.8, moving: false }, dt);
  const w = window.innerWidth, h = window.innerHeight; S.cm.aspect = w / h; S.cm.updateProjectionMatrix();
  const off = mode === 'select' ? -0.5 : 0;
  S.cm.position.set(off, 2.6, 8.2); S.cm.lookAt(off, 1.7, 0);
  if (S.R.orbs || S.R.flies) { /* animated in animChamp */ }
  renderer.render(S.sc, S.cm);
}

// ---------------------------------------------------------------- main loop
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - (lastNow || now)) / 1000); lastNow = now; rt += dt;
  fpsAcc += dt; fpsN++; if (fpsAcc > 0.5) { fpsVal = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }
  if (mode === 'game' && G) {
    if (NETS.role === 'client') { netClientFrame(dt); }
    else if (!paused) {
      acc += dt * speed; let n = 0;
      while (acc >= TICK && n < 12 * Math.max(1, speed)) {
        acc -= TICK; n++;
        for (const u of G.units) { u.ox = u.x; u.oz = u.z; } for (const p of G.projs) { p.ox = p.x; p.oz = p.z; }
        aiTickAll(TICK); simStep(TICK); trackVel(TICK);
        if (NETS.role === 'host') netHostTick(TICK);
        if (G.over) break;
      }
      if (acc > TICK * 3) acc = 0;
    }
    if (!NORENDER) {
      cameraControl(dt);
      if (spectate && specFollow) { const f = G.byId.get(specFollow); if (f && f.alive) { cam.x += (f.x - cam.x) * Math.min(1, dt * 5); cam.z += (f.z - cam.z) * Math.min(1, dt * 5); } }
      const alpha = NETS.role === 'client' ? 1 : clamp(acc / TICK, 0, 1);
      updateFog(dt); handleFx(); renderMatch(dt, alpha); updateIndicators(); placeCamera(dt);
      renderer.render(scene, camera); drawOverlay(dt, alpha); drawMinimap(dt); hudUpdate(dt); annTick(dt);
      if (AU) AU.setListener(cam.x, cam.z);
    } else { G.fx.length = 0; G.fxNetIdx = 0; }
    checkEnd();
  } else if (mode === 'menu' || mode === 'select' || mode === 'end') {
    if (renderer && !NORENDER) renderShowcase(dt);
  }
}
// spectator controls
let specFollow = 0;
function specUI() {
  const bar = $('specBar');
  bar.innerHTML = `<span>Watching a bot match</span>` + [1, 2, 4, 8].map((s) => `<button class="tog ${speed === s ? 'on' : ''}" data-sp="${s}">${s}x</button>`).join('') + ` <button class="tog" id="specFollowBtn">${specFollow ? 'Free camera' : 'Follow a champion'}</button>`;
  bar.querySelectorAll('[data-sp]').forEach((b) => (b.onclick = () => { speed = +b.dataset.sp; specUI(); }));
  $('specFollowBtn').onclick = () => { if (specFollow) specFollow = 0; else { const cs = G.champs; specFollow = cs[Math.floor(Math.random() * cs.length)].id; } specUI(); };
}

// ---------------------------------------------------------------- networking (peer-to-peer, host-authoritative) — see net section below
const NET = window.HGGNet || null;
const NETS = { role: null };
// netSendCmd, netHostTick, netClientFrame, netLeave, netPick, renderMp, openMpJoin live in netgame.js

// ---------------------------------------------------------------- boot
function boot() {
  if (!initRenderer()) return;
  applyVolumes();
  makePortraits();
  showScreen('menu'); renderMenu();
  window.addEventListener('pointerdown', function first() { AU && AU.init(); applyVolumes(); AU && AU.menuMusic(true); window.removeEventListener('pointerdown', first); });
  $('verTag').textContent = 'v' + VERSION;
  requestAnimationFrame(frame);
  const j = Q.get('join'); if (j && typeof openMpJoin === 'function') openMpJoin(j);
}
// test hooks (only with ?debug)
if (DEBUG) window.__hgg = {
  get G() { return G; }, get me() { return me; }, get renderer() { return renderer; }, get scene() { return scene; }, get mode() { return mode; }, get fps() { return fpsVal; }, get world() { return world; }, get cam() { return cam; }, get net() { return NETS; },
  setSpeed(s) { speed = s; }, startMatch, fillTeam, openSelect, toggleShop, castAt, send, keys, mouse, settings, issue, specUI,
  // run the simulation synchronously (no rendering) for n seconds
  ff(sec) { const n = Math.round(sec / TICK); for (let i = 0; i < n && !G.over; i++) { for (const u of G.units) { u.ox = u.x; u.oz = u.z; } aiTickAll(TICK); simStep(TICK); trackVel(TICK); if (i % 30 === 0) { G.fx.length = 0; G.fxNetIdx = 0; } } G.fx.length = 0; G.fxNetIdx = 0; return G.t; },
  lookAt(x, z, zoom) { cam.x = x; cam.z = z; if (zoom) cam.zoom = zoom; placeCamera(0); camera.updateMatrixWorld(); }, setHeld(h) { held = h; }, screenOf(x, z) { placeCamera(0); camera.updateMatrixWorld(); return toScreen(x, groundY(x, z), z); }
};
