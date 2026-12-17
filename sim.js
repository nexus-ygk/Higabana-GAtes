// Higanbana Gates v1.0: the match simulation. Runs at a fixed 30 ticks per second, knows nothing about rendering.
// Units (champions, minions, towers, inhibitors, nexus, monsters, wards), combat, abilities, projectiles, ground zones, dashes, buffs,
// crowd control, minion waves, jungle camps, gold and XP, shop, vision. Visual and sound events go to G.fx for the renderer
// (and, online, to the clients).
'use strict';
const TICK = 1 / 30;
let G = null;
const D2 = (a, b) => { const dx = a.x - b.x, dz = a.z - b.z; return dx * dx + dz * dz; };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
function fx(type, d) { if (G && !G.quiet) { d.type = type; G.fx.push(d); } }
function snd(name, u) { if (G && !G.quiet) G.fx.push({ type: 'snd', name, x: u ? u.x : 0, z: u ? u.z : 0 }); }

// ---------------------------------------------------------------- game setup
// cfg: { picks: [{ champ, team, human, name, sums: [a, b], role, pid }], diff: 0..2 }
function newGame(cfg) {
  G = { t: 0, units: [], byId: new Map(), projs: [], zones: [], fx: [], nextId: 1, over: false, winner: -1, cfg, diff: cfg.diff == null ? 1 : cfg.diff,
    nextWave: 25, waveN: 0, spawnQ: [], camps: [], teamStats: [{ kills: 0, towers: 0, serpents: 0, orochiT: 0 }, { kills: 0, towers: 0, serpents: 0, orochiT: 0 }],
    firstBlood: false, champs: [], visT: 0, grid: new Map(), quiet: false, lastAce: [-99, -99], announceQ: [] };
  for (let team = 0; team < 2; team++) {
    const M = (p) => team ? [MAPN - p.x, MAPN - p.z] : [p.x, p.z];
    for (const t of TOWERS0) { const p = M(t); const s = STRUCT[t.tier]; const u = mkUnit('tower', team, p[0], p[1], 1.5); Object.assign(u, { tier: t.tier, lane: t.lane, maxHp: s.hp, hp: s.hp, vision: 15, ramp: 0, rampTgt: null }); u.st = { ad: s.dmg, armor: s.armor, mr: s.mr, as: 0.83, range: s.range, ms: 0 }; }
    for (const t of INHIBS0) { const p = M(t); const s = STRUCT.inhibitor; const u = mkUnit('inhib', team, p[0], p[1], 1.8); Object.assign(u, { lane: t.lane, maxHp: s.hp, hp: s.hp, vision: 8, respawnT: 0 }); u.st = { ad: 0, armor: s.armor, mr: s.mr, as: 0, range: 0, ms: 0 }; }
    const p = M({ x: NEXUS_POS[0], z: NEXUS_POS[1] }); const n = mkUnit('nexus', team, p[0], p[1], 3); Object.assign(n, { maxHp: STRUCT.core.hp, hp: STRUCT.core.hp, vision: 14 }); n.st = { ad: 0, armor: 20, mr: 20, as: 0, range: 0, ms: 0 };
  }
  for (const c of CAMPS) for (let side = 0; side < 2; side++) G.camps.push({ def: c, x: side ? MAPN - c.x : c.x, z: side ? MAPN - c.z : c.z, side, mons: [], respawnAt: c.first, alive: false });
  for (const c of EPIC_CAMPS) G.camps.push({ def: c, x: c.x, z: c.z, side: -1, mons: [], respawnAt: c.first, alive: false });
  G.structs = [0, 1].map((t) => G.units.filter((u) => u.team === t && isStruct(u)));
  cfg.picks.forEach((pk, i) => makeChamp(pk, i));
  return G;
}
function mkUnit(kind, team, x, z, r) {
  const u = { id: G.nextId++, kind, team, x, z, r, alive: true, hp: 100, maxHp: 100, mana: 0, maxMana: 0, face: team ? Math.PI * 0.75 : -Math.PI * 0.25,
    st: { ad: 0, ap: 0, armor: 0, mr: 0, as: 0.6, range: 2, ms: 0, crit: 0, critDmg: 0.75, ls: 0, haste: 0, apen: 0, healPow: 0 },
    buffs: [], slows: [], stunT: 0, rootT: 0, airT: 0, atkT: 0, windT: 0, target: null, path: null, moving: false, anim: 'idle', animT: 0, vis: [team === 0, team === 1], dmgBy: new Map(), revealT: 0, deadT: 0, gw: 0, stasisT: 0, invisT: 0 };
  G.units.push(u); G.byId.set(u.id, u); return u;
}
function makeChamp(pk, slot) {
  const def = CHAMPS[pk.champ]; const f = FOUNTAIN[pk.team];
  const c = mkUnit('champ', pk.team, f.x + (slot % 5 - 2) * 1.5 * (pk.team ? -1 : 1), f.z - (slot % 5 - 2) * 1.5 * (pk.team ? -1 : 1) * 0.3, def.base.r);
  Object.assign(c, { champ: pk.champ, def, name: pk.name || def.name, human: !!pk.human, pid: pk.pid || null, role: pk.role || 'mid', lvl: 1, xp: 0, points: 1, gold: START_GOLD, totalGold: START_GOLD,
    items: [null, null, null, null, null, null], itemCd: [0, 0, 0, 0, 0, 0], abil: [0, 1, 2, 3].map(() => ({ lvl: 0, cd: 0 })), sums: (pk.sums || ['flash', pk.role === 'jungle' ? 'smite' : 'heal']).map((id) => ({ id, cd: 0 })),
    kills: 0, deaths: 0, assists: 0, cs: 0, dmgToChamps: 0, dmgTaken: 0, healed: 0, streak: 0, multiN: 0, lastKillT: -99, respawnT: 0, recallT: 0, cmd: null, dash: null, castT: 0,
    ward: { charges: 1, cdT: 0 }, atkCount: 0, fox: 0, dragonStacks: 0, dragonT: 0, ambush: false, vision: 15, baseHp: def.base.hp, baseAd: def.base.ad, slot, botState: {} });
  c.hp = c.maxHp = def.base.hp; c.mana = c.maxMana = def.base.mana;
  recalc(c); c.hp = c.maxHp; c.mana = c.maxMana;
  G.champs.push(c);
  return c;
}
function recalc(c) {
  const b = c.def.base, L = c.lvl - 1, it = { ad: 0, ap: 0, armor: 0, mr: 0, hp: 0, mana: 0, as: 0, crit: 0, ms: 0, msPct: 0, haste: 0, ls: 0, hpr: 0, apen: 0, critDmg: 0, healPow: 0 };
  let boots = false;
  for (const id of c.items) { if (!id) continue; const d = ITEMS[id.id || id]; if (!d) continue; if (d.boots) { if (boots) continue; boots = true; } for (const k in d.st) it[k] += d.st[k]; }
  let asPct = 0, msPct = 0;
  for (const bf of c.buffs) { if (bf.st) for (const k in bf.st) it[k] = (it[k] || 0) + bf.st[k]; if (bf.asPct) asPct += bf.asPct; if (bf.msPct) msPct += bf.msPct; }
  const ts = G.teamStats[c.team];
  if (ts.orochiT > G.t) { it.ad += 40; it.ap += 40; }
  if (c.buffs.some((x) => x.id === 'azure')) it.haste += 15;
  const oldMax = c.maxHp, oldMana = c.maxMana;
  c.baseAd = b.ad + b.adg * L; c.baseHp = b.hp + b.hpg * L;
  let ad = c.baseAd + it.ad, ap = it.ap;
  if (ts.serpents) { ad *= 1 + 0.06 * ts.serpents; ap *= 1 + 0.06 * ts.serpents; }
  if (c.champ === 'ryuga' && c.dragonStacks) ad *= 1 + 0.03 * c.dragonStacks;
  c.maxHp = c.baseHp + it.hp; c.maxMana = b.mana + b.manag * L + it.mana;
  if (oldMax && c.maxHp > oldMax && c.alive) c.hp += c.maxHp - oldMax;
  if (c.hp > c.maxHp) c.hp = c.maxHp; if (oldMana && c.maxMana > oldMana) c.mana += c.maxMana - oldMana; if (c.mana > c.maxMana) c.mana = c.maxMana;
  let armor = b.armor + b.armorg * L + it.armor, mr = b.mr + b.mrg * L + it.mr;
  if (c.champ === 'tetsuo') { const k = c.hp / c.maxHp < 0.4 ? 0.2 : 0.1; armor *= 1 + k; mr *= 1 + k; }
  c.st = { ad, ap, armor, mr, as: Math.min(2.5, b.as * (1 + b.asg * L + it.as + asPct)), range: b.range, ms: (b.ms + it.ms) * (1 + it.msPct + msPct), crit: Math.min(1, it.crit), critDmg: 0.75 + it.critDmg,
    ls: it.ls, haste: it.haste, apen: it.apen, healPow: it.healPow, hpr: b.hpr * (1 + L * 0.08) + it.hpr, mpr: b.mpr * (1 + L * 0.08) };
}
function msNow(u) {
  if (u.stunT > 0 || u.rootT > 0 || u.stasisT > 0) return 0;
  let s = u.st.ms; let sl = 0; for (const x of u.slows) if (x.pct > sl) sl = x.pct;
  if (u.kind !== 'champ') { for (const bf of u.buffs) if (bf.msPct) s *= 1 + bf.msPct; }
  return s * (1 - sl);
}

// ---------------------------------------------------------------- queries
function rebuildGrid() {
  G.grid.clear();
  for (const u of G.units) { if (!u.alive) continue; const k = ((u.x / 8) | 0) * 64 + ((u.z / 8) | 0); let a = G.grid.get(k); if (!a) G.grid.set(k, a = []); a.push(u); }
}
function near(x, z, r, fn) {
  const x0 = Math.max(0, ((x - r) / 8) | 0), x1 = ((x + r) / 8) | 0, z0 = Math.max(0, ((z - r) / 8) | 0), z1 = ((z + r) / 8) | 0;
  for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const a = G.grid.get(i * 64 + j); if (a) for (const u of a) if (u.alive) { const dx = u.x - x, dz = u.z - z, rr = r + u.r; if (dx * dx + dz * dz <= rr * rr) fn(u); } }
}
const isStruct = (u) => u.kind === 'tower' || u.kind === 'inhib' || u.kind === 'nexus';
function hostile(a, b) { return a.team !== b.team && b.alive && b.kind !== 'ward' || (a.team !== b.team && b.kind === 'ward' && b.alive); }
function targetableBy(src, u) {
  if (!u.alive || u.stasisT > 0 || u.team === src.team) return false;
  if (isStruct(u)) return structTargetable(u);
  if (src.team < 2 && !u.vis[src.team]) return false;
  return true;
}
function enemiesIn(c, x, z, r, champsOnly) { const out = []; near(x, z, r, (u) => { if (u.team !== c.team && u.kind !== 'ward' && !isStruct(u) && u.stasisT <= 0 && (!champsOnly || u.kind === 'champ') && (u.team === 2 || u.vis[c.team] || u.kind !== 'champ' || dist(u, c) < r + 2)) out.push(u); }); return out; }
function alliesIn(c, x, z, r, champsOnly) { const out = []; near(x, z, r, (u) => { if (u.team === c.team && (!champsOnly || u.kind === 'champ')) out.push(u); }); return out; }
function coneHit(c, tx, tz, r, angDeg) {
  const a0 = Math.atan2(tx - c.x, tz - c.z), half = angDeg * Math.PI / 360;
  return enemiesIn(c, c.x, c.z, r).filter((u) => { let d = Math.atan2(u.x - c.x, u.z - c.z) - a0; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return Math.abs(d) <= half + Math.atan2(u.r, Math.max(0.5, dist(u, c))); });
}
function structTargetable(s) {
  if (!s.alive) return false;
  const mine = G.structs[s.team];
  if (s.kind === 'tower') {
    if (s.tier === 'outer') return true;
    if (s.tier === 'nexus') return mine.some((u) => u.kind === 'inhib' && !u.alive);
    const prev = s.tier === 'inner' ? 'outer' : 'inner';
    return !mine.some((u) => u.kind === 'tower' && u.lane === s.lane && u.tier === prev && u.alive);
  }
  if (s.kind === 'inhib') return !mine.some((u) => u.kind === 'tower' && u.lane === s.lane && u.tier === 'inhib' && u.alive);
  if (s.kind === 'nexus') return !mine.some((u) => u.kind === 'tower' && u.tier === 'nexus' && u.alive);
  return true;
}
function inBase(c) { const f = FOUNTAIN[c.team]; return Math.hypot(c.x - f.x, c.z - f.z) < 17; }
function attackRange(u, t) { return u.st.range + u.r + (t ? t.r : 0); }

// ---------------------------------------------------------------- damage, healing, crowd control, buffs
function dmg(src, tgt, amt, type, opt) {
  opt = opt || {};
  if (!tgt || !tgt.alive || tgt.stasisT > 0 || tgt.kind === 'ward' && !opt.ward) return 0;
  if (isStruct(tgt) && !structTargetable(tgt)) return 0;
  if (tgt.kind === 'monster' && tgt.resetting) return 0;
  if (src && src.kind === 'champ' && src.champ === 'shiro' && tgt.kind === 'monster') amt *= 1.25;
  if (src && src.kind === 'minion' && src.empowered) amt *= 1.5;
  if (tgt.kind === 'minion' && tgt.empowered) amt *= 0.6;
  if (src && src.kind === 'minion' && isStruct(tgt) && G.t > 1500) amt *= 1 + Math.min(1.5, (G.t - 1500) / 600); // late game: waves break structures faster
  let res = type === 'phys' ? tgt.st.armor : type === 'magic' ? tgt.st.mr : 0;
  if (type === 'phys' && src && src.st.apen) res = Math.max(0, res - src.st.apen);
  let d = amt * (res >= 0 ? 100 / (100 + res) : 2 - 100 / (100 - res));
  for (const b of tgt.buffs) if (b.dr) d *= 1 - b.dr;
  const raw = d;
  for (const b of tgt.buffs) if (b.shield > 0 && d > 0) { const a = Math.min(b.shield, d); b.shield -= a; d -= a; }
  tgt.hp -= d;
  if (src) {
    const owner = src;
    if (tgt.kind === 'champ' && owner.kind === 'champ') { tgt.dmgBy.set(owner.id, G.t); owner.dmgToChamps += raw; tgt.dmgTaken += raw; if (tgt.team !== owner.team) { owner.lastChampHitT = G.t; owner.lastChampHitTgt = tgt.id; } }
    if (tgt.kind === 'champ') { tgt.lastHurtT = G.t; tgt.lastHurtBy = src.id; if (tgt.recallT > 0) { tgt.recallT = 0; fx('recallEnd', { id: tgt.id }); } }
    if (owner.kind === 'champ') { owner.lastAtkT = G.t; if (tgt.kind === 'champ') owner.revealT = Math.max(owner.revealT, G.t + 1.2); }
    if (tgt.kind === 'monster' && !tgt.target) { tgt.target = src; tgt.campAggro(src); }
    if (tgt.kind === 'monster') tgt.lastHitT = G.t;
    if (opt.attack && src.st.ls) heal(src, src, raw * src.st.ls, true);
    if (src.kind === 'champ' && src.champ === 'kagerou' && opt.ability && tgt.kind === 'champ' && !opt.noProc) {
      src.fox++; if (src.fox % 3 === 0) { dmg(src, tgt, 30 + 10 * src.lvl + 0.25 * src.st.ap, 'magic', { noProc: true }); addBuff(src, { id: 'foxfire', dur: 1.5, msPct: 0.2 }); fx('burst', { x: tgt.x, z: tgt.z, r: 1.2, color: 0xff7a20 }); }
    }
    if (src.kind === 'champ' && src.champ === 'ryuga' && (tgt.kind === 'champ' || tgt.kind === 'monster') && !opt.noProc) { src.dragonStacks = Math.min(5, src.dragonStacks + 1); src.dragonT = G.t + 4; }
    if (src.kind === 'champ' && tgt.kind === 'champ' && tgt.team !== src.team) { G.champHits = G.champHits || []; }
  }
  if (d > 0.5 || raw > 0.5) fx('dmg', { id: tgt.id, x: tgt.x, z: tgt.z, v: Math.round(raw), dt: type, crit: !!opt.crit, src: src ? src.id : 0, tgt: tgt.id });
  if (tgt.hp <= 0) kill(tgt, src);
  return raw;
}
function healPower(c, u, a) { let m = 1 + (c.st.healPow || 0); if (c.champ === 'hotaru' && u.hp / u.maxHp < 0.4) m *= 1.25; return a * m; }
function heal(src, u, amt, quiet) {
  if (!u.alive) return; if (src && src !== u && src.kind === 'champ') amt = healPower(src, u, amt);
  if (u.gw > G.t) amt *= 0.6;
  const a = Math.min(amt, u.maxHp - u.hp); u.hp += a; if (src && src.kind === 'champ') src.healed = (src.healed || 0) + a;
  if (!quiet && a > 4) fx('dmg', { id: u.id, x: u.x, z: u.z, v: Math.round(a), dt: 'heal' });
}
function addBuff(u, b) {
  const i = u.buffs.findIndex((x) => x.id === b.id); b.t = b.dur; if (i >= 0) u.buffs[i] = b; else u.buffs.push(b);
  if (b.invis) u.invisT = G.t + b.dur;
  if (u.kind === 'champ') recalc(u);
}
function hasBuff(u, id) { return u.buffs.some((b) => b.id === id); }
function stun(u, d, src) { if (!u.alive || isStruct(u) || u.stasisT > 0) return; if (u.kind === 'monster' && MONSTERS[u.mtype].epic) return; u.stunT = Math.max(u.stunT, d); u.windT = 0; if (u.recallT > 0) u.recallT = 0; if (u.dash && !u.dash.unstoppable) u.dash = null; fx('cc', { id: u.id, k: 'stun', d }); }
function root(u, d, src) { if (!u.alive || isStruct(u) || u.stasisT > 0) return; u.rootT = Math.max(u.rootT, d); if (u.recallT > 0) u.recallT = 0; fx('cc', { id: u.id, k: 'root', d }); }
function knockup(u, d, src) { stun(u, d, src); if (u.alive && !isStruct(u)) u.airT = d; }
function slow(u, pct, d) { if (!u.alive || isStruct(u)) return; u.slows.push({ pct, t: d }); }

// ---------------------------------------------------------------- projectiles, zones, dashes, blinks
function proj(c, o) {
  const p = Object.assign({ id: G.nextId++, src: c, team: c.team, x: c.x, z: c.z, traveled: 0, hitSet: new Set(), alive: true }, o);
  if (!o.target) { const dx = o.tx - c.x, dz = o.tz - c.z, d = Math.hypot(dx, dz) || 1; p.dx = dx / d; p.dz = dz / d; }
  G.projs.push(p); c.anim = 'cast'; c.animT = 0; c.castT = 0.18; if (o.target) c.face = Math.atan2(o.target.x - c.x, o.target.z - c.z); else c.face = Math.atan2(p.dx, p.dz);
  return p;
}
function zone(c, o) { const z = Object.assign({ id: G.nextId++, src: c, team: c.team, t: 0, tickT: 0, alive: true, fired: false }, o); if (o.follow) { z.x = o.follow.x; z.z = o.follow.z; } G.zones.push(z); c.anim = 'cast'; c.animT = 0; c.castT = 0.2; return z; }
function clampTarget(c, x, z, maxR) { const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz); if (d > maxR) { x = c.x + dx / d * maxR; z = c.z + dz / d * maxR; } return [x, z]; }
function dash(c, x, z, speed, o) {
  o = o || {}; let [tx, tz] = clampTarget(c, x, z, o.maxRange || 99);
  if (o.stopShort) { const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz); if (d > o.stopShort) { tx -= dx / d * o.stopShort; tz -= dz / d * o.stopShort; } else { tx = c.x; tz = c.z; } }
  if (!o.ignoreWalls) { const d = Math.hypot(tx - c.x, tz - c.z), n = Math.ceil(d / 0.3); let lx = c.x, lz = c.z; for (let k = 1; k <= n; k++) { const px = c.x + (tx - c.x) * k / n, pz = c.z + (tz - c.z) * k / n; if (!isWalk(px, pz)) break; lx = px; lz = pz; } tx = lx; tz = lz; }
  else { const w = nearestWalk(tx, tz); tx = w[0]; tz = w[1]; }
  const d = Math.hypot(tx - c.x, tz - c.z);
  c.dash = { sx: c.x, sz: c.z, tx, tz, dur: Math.max(0.05, d / speed), t: 0, hitW: o.hitW || 0, hit: o.hit, onEnd: o.onEnd, hitSet: new Set(), arc: o.arc || 0 };
  c.face = Math.atan2(tx - c.x, tz - c.z); c.path = null; c.windT = 0; c.anim = 'dash'; c.animT = 0; if (c.recallT > 0) c.recallT = 0;
}
function blink(c, x, z, maxR) { let [tx, tz] = clampTarget(c, x, z, maxR); const w = nearestWalk(tx, tz); c.face = Math.atan2(w[0] - c.x, w[1] - c.z); c.x = w[0]; c.z = w[1]; c.path = null; c.windT = 0; fx('blink', { id: c.id, x: c.x, z: c.z }); }

// ---------------------------------------------------------------- abilities, summoners, items, shop
function abilCd(c, i) { return lv(c.abil[i].lvl, c.def.abil[i].cd) * 100 / (100 + c.st.haste); }
function canCast(c, i) {
  const a = c.abil[i], d = c.def.abil[i];
  return c.alive && a.lvl > 0 && a.cd <= 0 && c.mana >= lv(a.lvl, d.cost) && c.stunT <= 0 && !c.dash && c.stasisT <= 0;
}
function validUnitTarget(c, d, u) {
  if (!u || !u.alive || u.kind === 'ward' || isStruct(u) || u.stasisT > 0) return false;
  if (d.ally) return u.team === c.team && u.kind === 'champ';
  if (u.team === c.team) return false;
  if (d.champsOnly && u.kind !== 'champ') return false;
  return u.team === 2 || u.vis[c.team];
}
// returns true if cast (or queued to cast when in range)
function castAbility(c, i, t) {
  if (!canCast(c, i)) return false;
  const d = c.def.abil[i], a = c.abil[i];
  if (d.type === 'unit') {
    let u = t.unit;
    if (d.ally && (!u || u.team !== c.team || u.kind !== 'champ')) u = c;
    if (!validUnitTarget(c, d, u) && !(d.ally && u === c)) return false;
    if (dist(c, u) > d.range + c.r + u.r) { c.cmd = { t: 'cast', i, id: u.id }; return true; }
    t = { unit: u, x: u.x, z: u.z };
  }
  if (d.type === 'circle' && !d.global) { const p = clampTarget(c, t.x, t.z, d.range); t = { x: p[0], z: p[1], unit: t.unit }; }
  if (t.x == null) { t.x = c.x + Math.sin(c.face); t.z = c.z + Math.cos(c.face); }
  if (Math.abs(t.x - c.x) + Math.abs(t.z - c.z) < 0.01) { t.x = c.x + Math.sin(c.face) * 0.5; t.z = c.z + Math.cos(c.face) * 0.5; }
  c.mana -= lv(a.lvl, d.cost); a.cd = abilCd(c, i);
  if (c.recallT > 0) { c.recallT = 0; fx('recallEnd', { id: c.id }); }
  if (d.type !== 'self') c.face = Math.atan2(t.x - c.x, t.z - c.z);
  c.anim = 'cast'; c.animT = 0; c.castT = Math.max(c.castT, 0.15); c.windT = 0;
  if (c.cmd && c.cmd.t === 'cast') c.cmd = null;
  d.cast(c, t, a.lvl);
  if (c.champ === 'kuro' && i === 1) c.ambush = true;
  fx('cast', { id: c.id, i });
  return true;
}
function castSumm(c, s, t) {
  const sp = c.sums[s]; if (!c.alive || sp.cd > 0 || c.stunT > 0 && sp.id !== 'heal' && sp.id !== 'barrier' || c.stasisT > 0) return false;
  const L = c.lvl;
  switch (sp.id) {
    case 'flash': { if (c.dash) return false; fx('burst', { x: c.x, z: c.z, r: 1, color: 0xffee80 }); blink(c, t.x, t.z, 6.5); snd('flash', c); break; }
    case 'heal': { heal(null, c, 90 + 15 * L); addBuff(c, { id: 'mend', dur: 1, msPct: 0.3 }); let best = null; for (const u of alliesIn(c, c.x, c.z, 8, true)) if (u !== c && (!best || u.hp / u.maxHp < best.hp / best.maxHp)) best = u; if (best) { heal(null, best, 90 + 15 * L); fx('heal', { x: best.x, z: best.z }); } fx('heal', { x: c.x, z: c.z }); snd('heal', c); break; }
    case 'ignite': { const u = t.unit; if (!u || u.kind !== 'champ' || u.team === c.team || !u.alive || dist(u, c) > 8 || !u.vis[c.team]) return false; addBuff(u, { id: 'ember', dur: 5, burn: { dps: (70 + 20 * L) / 5, src: c, type: 'true' } }); u.gw = G.t + 5; fx('burst', { x: u.x, z: u.z, r: 1.2, color: 0xff6a20 }); snd('ignite', u); break; }
    case 'smite': { const u = t.unit; if (!u || !u.alive || u.team === c.team || dist(u, c) > 6 + u.r || !(u.kind === 'monster' || u.kind === 'minion' || u.kind === 'champ')) return false; if (u.kind === 'champ') { dmg(c, u, 80 + 8 * L, 'true'); slow(u, 0.2, 2); } else dmg(c, u, 600 + 30 * L, 'true'); fx('smite', { x: u.x, z: u.z, sx: c.x, sz: c.z }); snd('smite', u); break; }
    case 'ghost': addBuff(c, { id: 'haste', dur: 8, msPct: 0.4 }); fx('ring', { x: c.x, z: c.z, r: 1.5, color: 0x80c8ff, dur: 0.4 }); snd('ghost', c); break;
    case 'barrier': addBuff(c, { id: 'barrier', dur: 2.5, shield: 115 + 20 * L }); fx('shieldfx', { x: c.x, z: c.z, id: c.id }); snd('shield', c); break;
  }
  sp.cd = SUMMS[sp.id].cd; if (c.recallT > 0) { c.recallT = 0; fx('recallEnd', { id: c.id }); }
  return true;
}
function useItem(c, s, t) {
  const it = c.items[s]; if (!it || !c.alive || c.itemCd[s] > 0) return false; const d = ITEMS[it.id]; if (!d.active) return false;
  if (it.id === 'potion') { if (hasBuff(c, 'potion') || c.hp >= c.maxHp) return false; addBuff(c, { id: 'potion', dur: 12, hot: 10 }); it.n--; if (it.n <= 0) c.items[s] = null; snd('potion', c); recalc(c); }
  else if (it.id === 'spirit_mirror') { if (c.stunT > 0) return false; c.stasisT = 2; c.path = null; c.windT = 0; c.dash = null; fx('stasis', { id: c.id }); snd('stasis', c); }
  else if (it.id === 'lotus_censer') { for (const u of alliesIn(c, c.x, c.z, 7, true)) { addBuff(u, { id: 'lotus', dur: 2.5, shield: 120 + 10 * c.lvl }); fx('shieldfx', { x: u.x, z: u.z, id: u.id }); } snd('shield', c); }
  else if (it.id === 'gale_fan') { if (c.stunT > 0 || c.rootT > 0) return false; dash(c, t.x, t.z, 26, { maxRange: 5 }); snd('dash', c); }
  c.itemCd[s] = d.active.cd; return true;
}
function itemCostFor(c, id) {
  // walk the recipe tree: owned components are used up and reduce the price
  const have = c.items.map((x) => x && x.id); const used = [];
  const price = (iid, top) => { const d = ITEMS[iid]; if (!top) { const k = have.findIndex((h, j) => h === iid && !used.includes(j)); if (k >= 0) { used.push(k); return 0; } } let p = d.cost; if (d.from) { let comp = 0; for (const f of d.from) comp += ITEMS[f].cost; p = d.cost - comp; for (const f of d.from) p += price(f, false); } return p; };
  const p = price(id, true); return { price: p, used };
}
function canShop(c) { return !c.alive || inBase(c); }
function buy(c, id) {
  const d = ITEMS[id]; if (!d || !canShop(c)) return false;
  if (id === 'potion') { const k = c.items.findIndex((x) => x && x.id === 'potion'); if (c.gold < d.cost) return false; if (k >= 0) { if (c.items[k].n >= 5) return false; c.items[k].n++; c.gold -= d.cost; return true; } }
  const { price, used } = itemCostFor(c, id);
  if (c.gold < price) return false;
  const after = c.items.map((x, j) => used.includes(j) ? null : x); const free = after.findIndex((x) => !x); if (free < 0) return false;
  if (d.boots && after.some((x) => x && ITEMS[x.id].boots)) return false;
  c.items = after; c.items[free] = { id, n: 1 }; c.gold -= price; recalc(c);
  for (let j = 0; j < 6; j++) if (used.includes(j)) c.itemCd[j] = 0;
  fx('buy', { id: c.id, item: id }); return true;
}
function sell(c, s) { const it = c.items[s]; if (!it || !canShop(c)) return false; c.gold += Math.floor(ITEMS[it.id].cost * 0.7 * (it.id === 'potion' ? it.n : 1)); c.items[s] = null; recalc(c); return true; }
function levelAbility(c, i) {
  if (c.points <= 0) return false; const a = c.abil[i], d = c.def.abil[i];
  if (d.ult) { if (a.lvl >= 3 || c.lvl < 6 + a.lvl * 5) return false; }
  else { if (a.lvl >= 5 || a.lvl >= Math.ceil(c.lvl / 2)) return false; }
  a.lvl++; c.points--; return true;
}
function placeWard(c, x, z) {
  if (!c.alive || c.ward.charges <= 0) return false; const [px, pz] = clampTarget(c, x, z, 6); if (!isWalk(px, pz)) return false;
  const w = mkUnit('ward', c.team, px, pz, 0.4); Object.assign(w, { hp: 3, maxHp: 3, vision: 11, expire: G.t + 90, owner: c.id }); w.st.armor = 0;
  const old = G.units.filter((u) => u.kind === 'ward' && u.owner === c.id && u.alive); if (old.length > 2) killQuiet(old[0]);
  c.ward.charges--; if (c.ward.cdT <= 0) c.ward.cdT = 90; snd('ward', w); return true;
}
function killQuiet(u) { u.alive = false; u.hp = 0; u.deadT = G.t; }

// ---------------------------------------------------------------- commands (players, bots and network clients all go through here)
function issue(c, cmd) {
  if (!c || !cmd) return;
  if (cmd.t === 'buy') return buy(c, cmd.item);
  if (cmd.t === 'sell') return sell(c, cmd.s);
  if (cmd.t === 'lvl') return levelAbility(c, cmd.i);
  if (!c.alive) return;
  if (c.stasisT > 0) return;
  const tu = cmd.id ? G.byId.get(cmd.id) : null;
  switch (cmd.t) {
    case 'move': c.cmd = { t: 'move', x: cmd.x, z: cmd.z }; c.target = null; setPath(c, cmd.x, cmd.z); cancelRecall(c); break;
    case 'attack': if (tu && targetableBy(c, tu)) { c.cmd = { t: 'attack', id: tu.id }; c.target = tu; c.path = null; cancelRecall(c); } break;
    case 'amove': c.cmd = { t: 'amove', x: cmd.x, z: cmd.z }; c.target = null; setPath(c, cmd.x, cmd.z); cancelRecall(c); break;
    case 'stop': c.cmd = null; c.path = null; c.target = null; c.windT = 0; break;
    case 'cast': castAbility(c, cmd.i, { x: cmd.x, z: cmd.z, unit: tu }); break;
    case 'summ': castSumm(c, cmd.i, { x: cmd.x, z: cmd.z, unit: tu }); break;
    case 'item': useItem(c, cmd.i, { x: cmd.x, z: cmd.z, unit: tu }); break;
    case 'ward': placeWard(c, cmd.x, cmd.z); break;
    case 'recall': if (c.recallT <= 0 && !c.dash) { c.cmd = null; c.path = null; c.target = null; c.windT = 0; c.recallT = G.teamStats[c.team].orochiT > G.t ? 4 : 8; c.recallMax = c.recallT; fx('recall', { id: c.id }); snd('recall', c); } break;
  }
}
function cancelRecall(c) { if (c.recallT > 0) { c.recallT = 0; fx('recallEnd', { id: c.id }); } }
function setPath(u, x, z) {
  x = clamp(x, 2, MAPN - 2); z = clamp(z, 2, MAPN - 2);
  u.path = findPath(u.x, u.z, x, z); u.pathGoal = [x, z]; u.pathT = G.t;
}

// ---------------------------------------------------------------- movement
function stepToward(u, tx, tz, dt, stopDist) {
  const sp = msNow(u) * dt; if (sp <= 0) return false;
  const dx = tx - u.x, dz = tz - u.z, d = Math.hypot(dx, dz);
  if (d <= (stopDist || 0.05)) return true;
  const k = Math.min(sp, d - (stopDist || 0)) / d; let nx = u.x + dx * k, nz = u.z + dz * k;
  if (isWalk(nx, nz)) { u.x = nx; u.z = nz; }
  else if (isWalk(nx, u.z)) u.x = nx; else if (isWalk(u.x, nz)) u.z = nz;
  else { // slide along the wall: try rotated directions
    for (const a of [0.6, -0.6, 1.2, -1.2]) { const ca = Math.cos(a), sa = Math.sin(a); const rx = (dx * ca - dz * sa) / d * sp, rz = (dx * sa + dz * ca) / d * sp; if (isWalk(u.x + rx, u.z + rz)) { u.x += rx; u.z += rz; break; } }
  }
  u.face = turnTo(u.face, Math.atan2(dx, dz), dt * 14); u.moving = true;
  return d - sp <= (stopDist || 0.05);
}
function turnTo(a, b, k) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + clamp(d, -k, k); }
function followPath(u, dt) {
  if (!u.path || !u.path.length) return true;
  const p = u.path[0];
  if (stepToward(u, p[0], p[1], dt, 0.1)) { u.path.shift(); if (!u.path.length) { u.path = null; return true; } }
  return false;
}
function chase(u, t, dt) {
  if (u.rootT > 0 || u.stunT > 0) return;
  if (!u.path || G.t - (u.pathT || 0) > 0.45 || !u.pathGoal || Math.hypot(u.pathGoal[0] - t.x, u.pathGoal[1] - t.z) > 1.5) {
    if (lineWalk(u.x, u.z, t.x, t.z, 0)) { u.path = [[t.x, t.z]]; u.pathGoal = [t.x, t.z]; u.pathT = G.t; } else setPath(u, t.x, t.z);
  }
  followPath(u, dt);
}

// ---------------------------------------------------------------- basic attacks
function attackTick(u, t, dt) {
  if (u.stunT > 0) return;
  u.face = turnTo(u.face, Math.atan2(t.x - u.x, t.z - u.z), dt * 16);
  if (u.windT > 0) {
    u.windT -= dt;
    if (u.windT <= 0) { u.windT = 0; releaseAttack(u, t); }
    return;
  }
  if (u.atkT <= 0) {
    const iv = 1 / Math.max(0.2, u.st.as * asMul(u));
    u.atkT = iv; u.windT = iv * (u.kind === 'tower' ? 0.15 : u.ranged || (u.def && u.def.ranged) ? 0.22 : 0.3); u.anim = 'attack'; u.animT = 0; u.animDur = Math.min(0.9, iv);
    if (u.kind === 'champ' && u.buffs.some((b) => b.onHitBonus)) u.windT *= 0.4;
  }
}
function asMul(u) { if (u.kind === 'champ') return 1; let m = 1; for (const b of u.buffs) if (b.asPct) m += b.asPct; return m; }
function releaseAttack(u, t) {
  if (!t.alive) return;
  const ranged = u.kind === 'tower' || u.ranged || (u.def && u.def.ranged) || (u.kind === 'monster' && MONSTERS[u.mtype].ranged);
  if (ranged) {
    const speed = u.kind === 'tower' ? 26 : 30;
    G.projs.push({ id: G.nextId++, src: u, team: u.team, x: u.x, z: u.z, target: t, speed, vfx: u.kind === 'tower' ? 'tower' : u.kind === 'champ' ? 'aa_' + u.champ : u.kind === 'monster' ? 'aa_mon' : 'aa_min', color: u.kind === 'champ' ? u.def.projCol : TEAM_COL[u.team] || 0x8040ff, hitSet: new Set(), alive: true, isAttack: true, hit: (v) => applyAttack(u, v) });
    snd(u.kind === 'tower' ? 'tower' : u.kind === 'champ' ? 'aa_' + u.champ : 'aa_r', u);
  } else { applyAttack(u, t); snd(u.kind === 'champ' ? 'aa_' + u.champ : 'aa_m', u); }
}
function applyAttack(u, t) {
  if (!t.alive) return;
  if (t.kind === 'ward') { t.hp -= 1; fx('dmg', { id: t.id, x: t.x, z: t.z, v: 1, dt: 'true' }); if (t.hp <= 0) { killQuiet(t); if (u.kind === 'champ') giveGold(u, 30, t.x, t.z); } return; }
  let amt = u.st.ad, crit = false, type = 'phys';
  if (u.kind === 'tower') {
    if (t.kind === 'minion') { amt = 0; const k = { melee: 0.45, caster: 0.7, cannon: 0.14, super: 0.07 }[t.mtype]; dmg(u, t, t.maxHp * k, 'true'); fx('towerhit', { x: t.x, z: t.z }); return; }
    if (t.kind === 'champ') { if (u.rampTgt === t.id) u.ramp = Math.min(1.2, u.ramp + 0.4); else { u.ramp = 0; u.rampTgt = t.id; } amt = (u.st.ad + G.t / 60 * 4) * (1 + u.ramp); }
    dmg(u, t, amt, 'phys'); fx('towerhit', { x: t.x, z: t.z }); return;
  }
  if (u.kind === 'champ') {
    if (Math.random() < u.st.crit) { amt *= 1 + u.st.critDmg; crit = true; }
    if (u.champ === 'yumiko') { u.atkCount++; if (u.atkCount % 4 === 0) { amt *= 1.6; slow(t, 0.2, 1); fx('burst', { x: t.x, z: t.z, r: 0.8, color: 0xfff0c0 }); } }
    if (u.champ === 'kuro' && u.ambush) { amt *= 1.5; u.ambush = false; fx('slash', { x: t.x, z: t.z, color: 0xff2030 }); }
    const ws = u.buffs.find((b) => b.onHitBonus); if (ws) { amt += ws.onHitBonus; u.buffs.splice(u.buffs.indexOf(ws), 1); }
    if (u.buffs.some((b) => b.id === 'crimson')) { addBuff(t, { id: 'oniburn', dur: 3, burn: { dps: 4 + u.lvl * 1.5, src: u, type: 'true' } }); slow(t, 0.1, 1.5); }
    if (u.champ === 'ryuga' && u.dragonStacks >= 5) heal(u, u, u.maxHp * 0.02, true);
    const sp = u.buffs.find((b) => b.splash); if (sp) for (const v of enemiesIn(u, t.x, t.z, 2.5)) if (v !== t) dmg(u, v, amt * sp.splash, 'phys', { attack: true });
    if (u.invisT > G.t) { u.invisT = 0; u.buffs = u.buffs.filter((b) => !b.invis); recalc(u); }
  }
  if (u.kind === 'monster' && u.mtype === 'orochi') { for (const v of G.champs) if (v.alive && v.team !== 2 && dist(v, t) < 3 && v !== t) dmg(u, v, amt * 0.5, 'phys'); }
  dmg(u, t, amt, type, { attack: true, crit });
}

// ---------------------------------------------------------------- death, gold, xp
function giveXp(c, x) {
  if (!c.alive && x > 0) x *= 1; if (c.lvl >= MAX_LVL) return; c.xp += x;
  while (c.lvl < MAX_LVL && c.xp >= XP_NEED(c.lvl)) { c.xp -= XP_NEED(c.lvl); c.lvl++; c.points++; recalc(c); c.hp = Math.min(c.maxHp, c.hp + c.def.base.hpg); c.mana = Math.min(c.maxMana, c.mana + c.def.base.manag); fx('levelup', { id: c.id, lvl: c.lvl }); }
}
function giveGold(c, g, x, z) { if (!c || c.kind !== 'champ') return; g = Math.round(g); c.gold += g; c.totalGold += g; if (x != null) fx('gold', { id: c.id, x, z, v: g }); }
function shareXp(u, total, team) {
  const near = G.champs.filter((c) => c.alive && c.team === team && Math.hypot(c.x - u.x, c.z - u.z) < 14);
  if (!near.length) return; const each = total * (near.length > 1 ? 1.2 : 1) / near.length; for (const c of near) giveXp(c, each);
}
function kill(u, src) {
  if (!u.alive) return;
  u.alive = false; u.hp = 0; u.deadT = G.t; u.path = null; u.target = null; u.dash = null; u.windT = 0; u.anim = 'death'; u.animT = 0;
  const killerChamp = src && src.kind === 'champ' ? src : null;
  const enemyTeam = u.team === 0 ? 1 : 0;
  if (u.kind === 'minion') {
    if (killerChamp) { giveGold(killerChamp, u.gold, u.x, u.z); killerChamp.cs++; }
    shareXp(u, u.xpv, enemyTeam);
    fx('mdeath', { id: u.id, x: u.x, z: u.z }); snd('mdeath', u);
  } else if (u.kind === 'monster') {
    const md = MONSTERS[u.mtype]; const team = src ? (src.team === 2 ? -1 : src.team) : -1;
    if (killerChamp) { giveGold(killerChamp, md.gold + (md.epic ? 0 : G.t / 60 * 1.5), u.x, u.z); killerChamp.cs += md.epic ? 4 : (u.mtype.endsWith('_s') ? 1 : 2); giveXp(killerChamp, md.xp * (1 + G.t / 900)); if (killerChamp.champ === 'shiro') heal(killerChamp, killerChamp, killerChamp.maxHp * 0.08); }
    if (team >= 0) {
      const camp = u.camp;
      if (camp.def.buff && killerChamp) { addBuff(killerChamp, { id: camp.def.buff, dur: BUFFS[camp.def.buff].dur }); fx('announce', { k: 'buff', team, txt: `${killerChamp.name} took the ${BUFFS[camp.def.buff].name}` }); }
      if (camp.def.epic === 'serpent') { G.teamStats[team].serpents++; for (const c of G.champs) { if (c.team === team) { giveGold(c, 120); giveXp(c, 150); recalc(c); } } fx('announce', { k: 'epic', team, txt: `${TEAM_NAMES[team]} slew Mizuchi, the River Serpent` }); }
      if (camp.def.epic === 'orochi') { G.teamStats[team].orochiT = G.t + 180; for (const c of G.champs) if (c.team === team) { giveGold(c, 300); giveXp(c, 300); if (c.alive) recalc(c); } fx('announce', { k: 'epic', team, txt: `${TEAM_NAMES[team]} slew Orochi, the Eight-Fold Terror` }); }
    }
    fx('mdeath', { id: u.id, x: u.x, z: u.z, big: true }); snd(md.epic ? 'epicdeath' : 'mdeath', u);
  } else if (u.kind === 'champ') champDeath(u, src);
  else if (u.kind === 'tower') {
    G.teamStats[enemyTeam].towers++;
    for (const c of G.champs) if (c.team === enemyTeam) giveGold(c, 50 + (Math.hypot(c.x - u.x, c.z - u.z) < 20 ? 100 : 0));
    fx('announce', { k: 'tower', team: enemyTeam, txt: `${TEAM_NAMES[enemyTeam]} destroyed a gate tower` }); fx('sdeath', { id: u.id, x: u.x, z: u.z }); snd('collapse', u);
  } else if (u.kind === 'inhib') {
    u.respawnT = 240; for (const c of G.champs) if (c.team === enemyTeam) giveGold(c, 50);
    fx('announce', { k: 'inhib', team: enemyTeam, txt: `${TEAM_NAMES[enemyTeam]} shattered a seal stone` }); fx('sdeath', { id: u.id, x: u.x, z: u.z }); snd('collapse', u);
  } else if (u.kind === 'nexus') {
    G.over = true; G.winner = enemyTeam; G.endT = G.t; fx('sdeath', { id: u.id, x: u.x, z: u.z, big: true }); snd('nexusdeath', u);
    fx('announce', { k: 'win', team: enemyTeam, txt: `${TEAM_NAMES[enemyTeam]} Victory` });
  }
}
function champDeath(u, src) {
  u.deaths++;
  const min = G.t / 60;
  u.respawnT = Math.min(50, 6 + 2.1 * u.lvl + Math.max(0, min - 15) * 0.7); u.recallT = 0; u.buffs = u.buffs.filter((b) => b.id === 'serpentx'); u.slows = []; u.stunT = u.rootT = 0; u.dash = null;
  let killer = src && src.kind === 'champ' ? src : null;
  if (!killer) { let best = null, bt = 0; for (const [id, t] of u.dmgBy) { const c = G.byId.get(id); if (c && c.team !== u.team && G.t - t < 10 && t > bt) { best = c; bt = t; } } killer = best; }
  const assists = []; for (const [id, t] of u.dmgBy) { const c = G.byId.get(id); if (c && c.team !== u.team && c !== killer && G.t - t < 10) assists.push(c); }
  for (const a of G.champs) if (a.team !== u.team && a !== killer && !assists.includes(a) && a.lastHealAllyT && G.t - a.lastHealAllyT < 8 && assists.length < 4) { /* healers near the fight */ }
  u.dmgBy.clear();
  let bounty = 300, shutdown = 0;
  if (u.streak >= 3) shutdown = Math.min(500, 100 * (u.streak - 2));
  if (!G.firstBlood && killer) { bounty += 100; G.firstBlood = true; fx('announce', { k: 'fb', team: killer.team, killer: killer.id, victim: u.id, txt: `${killer.name} drew First Petal` }); }
  u.streak = 0;
  const kteam = u.team === 0 ? 1 : 0;
  G.teamStats[kteam].kills++;
  if (killer) {
    killer.kills++; killer.streak++;
    killer.multiN = G.t - killer.lastKillT < 10 ? killer.multiN + 1 : 1; killer.lastKillT = G.t;
    giveGold(killer, bounty + shutdown, u.x, u.z); giveXp(killer, 140 + 40 * u.lvl);
    for (const a of assists) { a.assists++; giveGold(a, (150 + shutdown * 0.5) / Math.max(1, assists.length)); giveXp(a, (100 + 25 * u.lvl) / Math.max(1, assists.length)); }
    fx('kill', { killer: killer.id, victim: u.id, assists: assists.map((a) => a.id) });
    if (shutdown) fx('announce', { k: 'shutdown', team: killer.team, killer: killer.id, victim: u.id, txt: `${killer.name} ended ${u.name}'s streak` });
    if (killer.multiN >= 2) fx('announce', { k: 'multi', team: killer.team, killer: killer.id, txt: `${killer.name}: ${MULTI_TXT[Math.min(5, killer.multiN)]}` });
    else if (STREAK_TXT[Math.min(8, killer.streak)]) fx('announce', { k: 'streak', team: killer.team, killer: killer.id, txt: `${killer.name} ${STREAK_TXT[Math.min(8, killer.streak)]}` });
    if (u.buffs) { /* buffs already cleared */ }
  } else {
    fx('kill', { killer: src ? src.id : 0, victim: u.id, assists: assists.map((a) => a.id), exec: true });
    for (const a of assists) { a.assists++; giveGold(a, 150 / Math.max(1, assists.length)); }
  }
  // ace: whole team dead
  if (G.champs.filter((c) => c.team === u.team).every((c) => !c.alive)) fx('announce', { k: 'ace', team: kteam, txt: `${TEAM_NAMES[kteam]} wiped the enemy team` });
  if (!G.quiet) snd('champdeath', u);
}
function respawn(c) {
  const f = FOUNTAIN[c.team]; c.alive = true; c.x = f.x + (c.slot % 5 - 2) * 1.2; c.z = f.z + (c.team ? 1 : -1) * 1.5; c.hp = c.maxHp; c.mana = c.maxMana; c.cmd = null; c.path = null; c.target = null; c.anim = 'idle'; c.stasisT = 0;
  recalc(c); c.hp = c.maxHp; fx('respawn', { id: c.id });
}

// ---------------------------------------------------------------- minion waves
function spawnWave() {
  G.waveN++;
  const min = G.t / 60, cannon = min >= 25 ? true : min >= 15 ? G.waveN % 2 === 0 : G.waveN % 3 === 0;
  for (let team = 0; team < 2; team++) for (let lane = 0; lane < 3; lane++) {
    const enemyInhibDown = G.units.some((u) => u.kind === 'inhib' && u.team !== team && u.lane === lane && !u.alive);
    const list = ['melee', 'melee', 'melee']; if (cannon) list.push('cannon'); if (enemyInhibDown) list.push('super'); list.push('caster', 'caster', 'caster');
    list.forEach((type, i) => G.spawnQ.push({ at: G.t + i * 0.7, type, team, lane }));
  }
}
function makeMinion(type, team, lane) {
  const path = team === 0 ? LANES[lane] : LANES[lane].slice().reverse();
  const d = MINIONS[type], k = Math.floor(G.t / 90);
  const u = mkUnit('minion', team, path[0][0] + (Math.random() - 0.5), path[0][1] + (Math.random() - 0.5), d.r);
  Object.assign(u, { mtype: type, lane, lanePath: path, wp: 1, ranged: !!d.ranged, gold: d.gold + (type === 'cannon' ? Math.min(30, k * 3) : k * 0.3), xpv: d.xp, vision: 10, laneOff: (Math.random() - 0.5) * 3 });
  u.maxHp = u.hp = d.hp + d.hpGrow * k; u.st = { ad: d.ad + d.adGrow * k, ap: 0, armor: d.armor, mr: d.mr, as: d.as, range: d.range, ms: d.ms, crit: 0, critDmg: 0, ls: 0, haste: 0, apen: 0 };
  return u;
}
function minionTick(u, dt) {
  // orochi empowerment
  u.empowered = G.teamStats[u.team].orochiT > G.t && G.champs.some((c) => c.team === u.team && c.alive && D2(c, u) < 144);
  u.acqT = (u.acqT || 0) - dt;
  let t = u.target;
  if (t && (!t.alive || dist(t, u) > 11 || (t.kind === 'champ' && !t.vis[u.team]) || (isStruct(t) && !structTargetable(t)))) t = u.target = null;
  if (u.acqT <= 0) {
    u.acqT = 0.25;
    // call for help: an enemy champion hitting one of our champions nearby
    let help = null;
    for (const c of G.champs) if (c.alive && c.team !== u.team && c.lastChampHitT && G.t - c.lastChampHitT < 1.5 && c.vis[u.team] && D2(c, u) < 64) { const v = G.byId.get(c.lastChampHitTgt); if (v && v.team === u.team) { help = c; break; } }
    if (help) t = u.target = help;
    else if (!t || isStruct(t)) {
      let best = null, bd = 1e9;
      near(u.x, u.z, 7.5, (v) => { if (v.team === u.team || v.team === 2 || v.kind === 'ward' || v.stasisT > 0) return; if (isStruct(v)) return; if (v.kind === 'champ' && !v.vis[u.team]) return; const d = D2(v, u) + (v.kind === 'champ' ? 12 : 0); if (d < bd) { bd = d; best = v; } });
      if (!best) near(u.x, u.z, 9, (v) => { if (isStruct(v) && v.team !== u.team && structTargetable(v)) { const d = D2(v, u); if (d < bd) { bd = d; best = v; } } });
      if (best) t = u.target = best;
    }
  }
  if (u.stunT > 0) return;
  if (t) {
    if (dist(u, t) <= attackRange(u, t)) { u.path = null; attackTick(u, t, dt); return; }
    u.windT = 0;
    stepToward(u, t.x, t.z, dt, attackRange(u, t) * 0.9);
    return;
  }
  // walk the lane
  const p = u.lanePath; if (u.wp >= p.length) return;
  const w = p[u.wp], a = p[u.wp - 1], dx = w[0] - a[0], dz = w[1] - a[1], l = Math.hypot(dx, dz) || 1;
  const ox = -dz / l * u.laneOff, oz = dx / l * u.laneOff;
  const nearW = Math.hypot(u.x - w[0] - ox, u.z - w[1] - oz);
  if (stepToward(u, w[0] + ox, w[1] + oz, dt, 1.2) || (nearW < 4.5 && u.wp < p.length - 1)) u.wp++;
}

// ---------------------------------------------------------------- towers
function towerTick(u, dt) {
  u.acqT = (u.acqT || 0) - dt;
  const R = u.st.range + 0.5;
  let t = u.target;
  if (t && (!t.alive || dist(t, u) > R + t.r || t.stasisT > 0 || (t.kind === 'champ' && (t.invisT > G.t && !t.vis[u.team])))) { t = u.target = null; u.windT = 0; }
  if (u.acqT <= 0) {
    u.acqT = 0.15;
    // a champion that hits one of our champions under the tower becomes the target
    for (const c of G.champs) if (c.alive && c.team !== u.team && c.lastChampHitT && G.t - c.lastChampHitT < 0.6 && dist(c, u) <= R + c.r) { const v = G.byId.get(c.lastChampHitTgt); if (v && v.team === u.team && dist(v, u) <= R + 2) { if (t !== c) { u.windT = 0; } t = u.target = c; break; } }
    if (!t) {
      let best = null, bd = 1e9, bc = null, bcd = 1e9;
      near(u.x, u.z, R, (v) => { if (v.team === u.team || v.team === 2 || v.kind === 'ward' || v.stasisT > 0) return; if (v.kind === 'minion') { const d = D2(v, u); if (d < bd) { bd = d; best = v; } } else if (v.kind === 'champ' && (v.invisT <= G.t || v.vis[u.team])) { const d = D2(v, u); if (d < bcd) { bcd = d; bc = v; } } });
      t = u.target = best || bc;
    }
  }
  if (t) attackTick(u, t, dt); else u.ramp = 0;
}

// ---------------------------------------------------------------- jungle
function spawnCamp(cp) {
  cp.alive = true; cp.mons = [];
  for (const [type, ox, oz] of cp.def.mons) {
    const md = MONSTERS[type]; const sx = cp.side === 1 ? -1 : 1;
    const u = mkUnit('monster', 2, cp.x + ox * sx, cp.z + oz * sx, md.r);
    const k = 1 + G.t / 60 * 0.03, hk = md.epic ? 1 : 0.72, ak = md.epic ? 1 : 0.6;
    Object.assign(u, { mtype: type, camp: cp, homeX: u.x, homeZ: u.z, maxHp: md.hp * k * hk, hp: md.hp * k * hk, vision: 0, face: Math.random() * 6 });
    u.st = { ad: md.ad * k * ak, ap: 0, armor: md.armor, mr: md.mr, as: md.as, range: md.range, ms: 4.6, crit: 0, critDmg: 0, ls: 0, haste: 0, apen: 0 };
    u.ranged = !!md.ranged;
    u.campAggro = (src) => { for (const m of cp.mons) if (m.alive && !m.target) m.target = src; };
    cp.mons.push(u);
  }
  if (cp.def.epic) fx('announce', { k: 'spawn', team: -1, txt: cp.def.epic === 'serpent' ? 'Mizuchi stirs in the river' : 'Orochi has awakened' });
}
function monsterTick(u, dt) {
  if (u.stunT > 0) return;
  const lh = Math.hypot(u.x - u.homeX, u.z - u.homeZ);
  if (u.resetting) {
    u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.3 * dt);
    if (stepToward(u, u.homeX, u.homeZ, dt * 1.4, 0.3)) { u.resetting = false; u.hp = u.maxHp; }
    return;
  }
  let t = u.target;
  if (t && (!t.alive || t.stasisT > 0 || dist(t, u) > 16)) {
    // switch to another nearby attacker, if any
    t = null; for (const c of G.champs) if (c.alive && D2(c, u) < 49 && u.lastHitT && G.t - u.lastHitT < 3) { t = c; break; }
    u.target = t;
    if (!t && lh > 1) { u.resetting = true; u.windT = 0; return; }
  }
  if (!t) { if (lh > 0.5) stepToward(u, u.homeX, u.homeZ, dt, 0.3); return; }
  if (lh > (MONSTERS[u.mtype].epic ? 14 : 12) || (u.lastHitT && G.t - u.lastHitT > 6)) { u.resetting = true; u.target = null; u.windT = 0; for (const m of u.camp.mons) if (m.alive) { m.resetting = true; m.target = null; } return; }
  if (dist(u, t) <= attackRange(u, t)) attackTick(u, t, dt); else { u.windT = 0; stepToward(u, t.x, t.z, dt, attackRange(u, t) * 0.9); }
}
function campsTick() {
  for (const cp of G.camps) {
    if (cp.alive) { if (cp.mons.every((m) => !m.alive)) { cp.alive = false; cp.respawnAt = G.t + cp.def.respawn; } }
    else if (G.t >= cp.respawnAt) spawnCamp(cp);
  }
}

// ---------------------------------------------------------------- vision
function visionTick() {
  const viewers = [[], []];
  for (const u of G.units) if (u.alive && u.team < 2 && u.vision) viewers[u.team].push(u);
  for (let t = 0; t < 2; t++) { const f = FOUNTAIN[t]; viewers[t].push({ x: f.x, z: f.z, vision: 14, team: t, kind: 'fountain' }); }
  for (const u of G.units) {
    if (!u.alive) continue;
    for (let team = 0; team < 2; team++) {
      if (u.team === team) { u.vis[team] = true; continue; }
      const br = u.kind === 'champ' || u.kind === 'minion' || u.kind === 'monster' ? brushAt(u.x, u.z) : -1;
      const invis = u.invisT > G.t;
      let seen = false;
      if (isStruct(u)) { seen = true; }
      else for (const v of viewers[team]) {
        const dx = v.x - u.x, dz = v.z - u.z, d2 = dx * dx + dz * dz, R = v.vision;
        if (d2 > R * R) continue;
        if (invis && d2 > 6.25) continue;
        if (u.kind === 'ward' && !(v.kind === 'champ' && d2 < 16)) continue;
        if (br >= 0 && u.revealT < G.t && v.kind !== 'ward' && !(d2 < 6.25) && brushAt(v.x, v.z) !== br) continue;
        seen = true; break;
      }
      if (u.revealT > G.t && !invis && !seen) { for (const v of viewers[team]) { const d2 = (v.x - u.x) ** 2 + (v.z - u.z) ** 2; if (d2 < v.vision * v.vision) { seen = true; break; } } }
      u.vis[team] = seen;
    }
  }
}

// ---------------------------------------------------------------- champion update
function champTick(c, dt) {
  if (!c.alive) { c.respawnT -= dt; if (c.respawnT <= 0) respawn(c); return; }
  for (const a of c.abil) if (a.cd > 0) a.cd -= dt;
  for (const s of c.sums) if (s.cd > 0) s.cd -= dt;
  for (let i = 0; i < 6; i++) if (c.itemCd[i] > 0) c.itemCd[i] -= dt;
  if (c.ward.charges < 2) { c.ward.cdT -= dt; if (c.ward.cdT <= 0) { c.ward.charges++; c.ward.cdT = c.ward.charges < 2 ? 90 : 0; } }
  if (c.dragonStacks && G.t > c.dragonT) c.dragonStacks = 0;
  // regen, fountain
  const f = FOUNTAIN[c.team], ef = FOUNTAIN[1 - c.team];
  const inF = Math.hypot(c.x - f.x, c.z - f.z) < 10;
  let hpr = c.st.hpr, mpr = c.st.mpr;
  if (inF) { hpr += c.maxHp * 0.12; mpr += c.maxMana * 0.12; }
  if (hasBuff(c, 'azure')) mpr += c.maxMana * 0.01; if (hasBuff(c, 'crimson')) hpr += c.maxHp * 0.01;
  c.hp = Math.min(c.maxHp, c.hp + hpr * dt); c.mana = Math.min(c.maxMana, c.mana + mpr * dt);
  if (Math.hypot(c.x - ef.x, c.z - ef.z) < 11) dmg(null, c, 900 * dt, 'true');
  if (!c.alive) return;
  if (G.t > 60) { c.gold += 2.0 * dt; c.totalGold += 2.0 * dt; }
  if (c.champ === 'kuro' && (brushAt(c.x, c.z) >= 0 || c.invisT > G.t)) c.ambush = true;
  if (c.stasisT > 0) { c.stasisT -= dt; return; }
  if (c.recallT > 0) { c.recallT -= dt; if (c.recallT <= 0) { c.recallT = 0; c.x = f.x; c.z = f.z; c.path = null; c.cmd = null; fx('recallDone', { id: c.id }); snd('recalldone', c); } return; }
  if (c.dash) { dashTick(c, dt); return; }
  if (c.stunT > 0) return;
  if (c.castT > 0) { c.castT -= dt; return; }
  const cmd = c.cmd;
  if (cmd && cmd.t === 'cast') {
    const u = G.byId.get(cmd.id), d = c.def.abil[cmd.i];
    if (!u || !validUnitTarget(c, d, u) || !canCast(c, cmd.i)) { c.cmd = null; }
    else if (dist(c, u) <= d.range + c.r + u.r) { c.cmd = null; castAbility(c, cmd.i, { unit: u, x: u.x, z: u.z }); }
    else chase(c, u, dt);
    return;
  }
  if (cmd && cmd.t === 'attack') {
    const t = G.byId.get(cmd.id);
    if (!t || !targetableBy(c, t)) { c.cmd = null; c.target = null; c.windT = 0; }
    else if (dist(c, t) <= attackRange(c, t)) { c.path = null; attackTick(c, t, dt); }
    else { if (c.windT > 0 && dist(c, t) > attackRange(c, t) + 1.5) c.windT = 0; if (c.windT <= 0) chase(c, t, dt); }
    return;
  }
  if (cmd && cmd.t === 'amove') {
    let best = null, bd = 1e9;
    near(c.x, c.z, attackRange(c, null) + 3, (v) => { if (v.team === c.team || v.kind === 'ward' || !targetableBy(c, v)) return; const d = D2(v, c) + (v.kind === 'champ' ? 0 : 4); if (d < bd) { bd = d; best = v; } });
    if (best) { c.cmd = { t: 'attack', id: best.id, fromAmove: [cmd.x, cmd.z] }; c.target = best; return; }
    if (followPath(c, dt)) c.cmd = null;
    return;
  }
  if (cmd && cmd.t === 'move') { if (c.rootT <= 0 && followPath(c, dt)) c.cmd = null; return; }
  // idle: hit whatever is in range
  if (!cmd && c.windT <= 0 && !c.holdIdle) {
    let best = null, bd = 1e9;
    near(c.x, c.z, attackRange(c, null), (v) => { if (v.team === c.team || v.team === 2 || v.kind === 'ward' || !targetableBy(c, v)) return; const d = D2(v, c); if (d < bd) { bd = d; best = v; } });
    if (best && G.t - (c.lastHurtT || -9) < 99) { c.idleTarget = best; attackTick(c, best, dt); return; }
  } else if (!cmd && c.windT > 0 && c.idleTarget) { attackTick(c, c.idleTarget, dt); return; }
}
function dashTick(c, dt) {
  const d = c.dash; d.t += dt; const k = Math.min(1, d.t / d.dur);
  const px = c.x, pz = c.z;
  c.x = d.sx + (d.tx - d.sx) * k; c.z = d.sz + (d.tz - d.sz) * k; c.dashH = d.arc ? Math.sin(k * Math.PI) * d.arc : 0;
  if (d.hit && d.hitW) near(c.x, c.z, d.hitW, (u) => { if (u.team !== c.team && !isStruct(u) && u.kind !== 'ward' && !d.hitSet.has(u.id)) { d.hitSet.add(u.id); if (c.dash) d.hit(u); } });
  if (k >= 1 || !c.dash) { c.dash = null; c.dashH = 0; if (d.onEnd) d.onEnd(); c.anim = 'idle'; if (c.cmd && c.cmd.t === 'move') setPath(c, c.cmd.x, c.cmd.z); }
}

// ---------------------------------------------------------------- per-tick update of buffs, cc, projectiles, zones
function statusTick(u, dt) {
  if (u.stunT > 0) u.stunT -= dt; if (u.rootT > 0) u.rootT -= dt; if (u.airT > 0) u.airT -= dt;
  if (u.slows.length) { for (const s of u.slows) s.t -= dt; u.slows = u.slows.filter((s) => s.t > 0); }
  if (u.buffs.length) {
    let changed = false;
    for (const b of u.buffs) {
      b.t -= dt;
      if (b.burn && u.alive) dmg(b.burn.src, u, b.burn.dps * dt, b.burn.type || 'true', { noProc: true, dot: true });
      if (b.hot && u.alive) heal(null, u, b.hot * dt, true);
    }
    const n = u.buffs.length; u.buffs = u.buffs.filter((b) => b.t > 0 && !(b.shield === 0 && b.shieldOnly)); if (u.buffs.length !== n) changed = true;
    if (changed && u.kind === 'champ' && u.alive) recalc(u);
  }
  if (u.atkT > 0) u.atkT -= dt;
  u.animT += dt;
}
function projTick(p, dt) {
  if (p.target) {
    const t = p.target; if (!t.alive || t.stasisT > 0) { p.alive = false; return; }
    const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz), s = p.speed * dt;
    if (d <= s + t.r * 0.5) { p.alive = false; p.x = t.x; p.z = t.z; p.hit(t); fx('phit', { x: t.x, z: t.z, vfx: p.vfx, color: p.color }); return; }
    p.x += dx / d * s; p.z += dz / d * s; p.dx = dx / d; p.dz = dz / d; return;
  }
  const s = p.speed * dt, ox = p.x, oz = p.z; p.x += p.dx * s; p.z += p.dz * s; p.traveled += s;
  near((ox + p.x) / 2, (oz + p.z) / 2, s / 2 + p.w + 1, (u) => {
    if (!p.alive || u.team === p.team || p.hitSet.has(u.id) || u.kind === 'ward' || isStruct(u) || u.stasisT > 0) return;
    if (p.champsOnly && u.kind !== 'champ') return;
    if (u.kind === 'champ' && !u.vis[p.team] && u.invisT > G.t) return;
    if (segDist(u.x, u.z, ox, oz, p.x, p.z) <= p.w + u.r) { p.hitSet.add(u.id); p.hit(u); fx('phit', { x: u.x, z: u.z, vfx: p.vfx, color: p.color }); if (!p.pierce) p.alive = false; }
  });
  if (p.traveled >= p.range) p.alive = false;
}
function zoneTick(z, dt) {
  z.t += dt; if (z.follow) { z.x = z.follow.x; z.z = z.follow.z; if (!z.follow.alive) z.alive = false; }
  if (z.t < z.delay) return;
  if (!z.dur) { if (!z.fired) { z.fired = true; for (const u of enemiesIn(z.src, z.x, z.z, z.r)) z.hit(u); fx('zonefire', { x: z.x, z: z.z, r: z.r, vfx: z.vfx, color: z.color }); } z.alive = false; return; }
  z.tickT -= dt; if (z.tickT <= 0) { z.tickT = z.tick || 0.5; for (const u of enemiesIn(z.src, z.x, z.z, z.r)) z.hit(u); }
  if (z.t >= z.delay + z.dur) z.alive = false;
}
// soft separation between ground units so minions don't stack into one blob
function separate(dt) {
  for (const a of G.units) {
    if (!a.alive || isStruct(a) || a.kind === 'ward' || a.dash) continue;
    near(a.x, a.z, a.r + 1.2, (b) => {
      if (b === a || b.id < a.id || isStruct(b) || b.kind === 'ward' || b.dash) return;
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.01, m = (a.r + b.r) * 0.85 - d;
      if (m <= 0) return;
      const wa = a.kind === 'champ' ? (b.kind === 'champ' ? 0.5 : 0.15) : (b.kind === 'champ' ? 0.85 : 0.5), wb = 1 - wa;
      const px = dx / d * m * Math.min(1, dt * 8), pz = dz / d * m * Math.min(1, dt * 8);
      if (isWalk(a.x - px * wa, a.z - pz * wa)) { a.x -= px * wa; a.z -= pz * wa; }
      if (isWalk(b.x + px * wb, b.z + pz * wb)) { b.x += px * wb; b.z += pz * wb; }
    });
  }
  // structures are solid
  for (const s of G.units) if (s.alive && isStruct(s)) near(s.x, s.z, s.r + 1.5, (u) => { if (isStruct(u) || u.kind === 'ward' || u.dash) return; const dx = u.x - s.x, dz = u.z - s.z, d = Math.hypot(dx, dz) || 0.01, m = s.r + u.r * 0.6 - d; if (m > 0 && isWalk(u.x + dx / d * m, u.z + dz / d * m)) { u.x += dx / d * m; u.z += dz / d * m; } });
}

// ---------------------------------------------------------------- the main step
function simStep(dt) {
  if (!G || G.over) return;
  G.t += dt;
  rebuildGrid();
  if (G.t >= G.nextWave) { spawnWave(); G.nextWave += 30; }
  if (G.spawnQ.length) { const rest = []; for (const s of G.spawnQ) { if (G.t >= s.at) makeMinion(s.type, s.team, s.lane); else rest.push(s); } G.spawnQ = rest; }
  G.campT = (G.campT || 0) - dt; if (G.campT <= 0) { G.campT = 0.5; campsTick(); }
  for (const u of G.units) {
    if (!u.alive) continue; u.moving = false;
    statusTick(u, dt);
    if (!u.alive) continue;
    switch (u.kind) {
      case 'champ': champTick(u, dt); break;
      case 'minion': minionTick(u, dt); break;
      case 'tower': towerTick(u, dt); break;
      case 'monster': monsterTick(u, dt); break;
      case 'ward': if (G.t > u.expire) killQuiet(u); break;
      case 'inhib': break;
    }
  }
  for (const c of G.champs) if (!c.alive) champTick(c, dt);
  for (const u of G.units) if (u.kind === 'inhib' && !u.alive) { u.respawnT -= dt; if (u.respawnT <= 0) { u.alive = true; u.hp = u.maxHp; fx('announce', { k: 'inhibup', team: u.team, txt: `${TEAM_NAMES[u.team]} seal stone has re-formed` }); } }
  for (const p of G.projs) if (p.alive) projTick(p, dt);
  G.projs = G.projs.filter((p) => p.alive);
  for (const z of G.zones) if (z.alive) zoneTick(z, dt);
  G.zones = G.zones.filter((z) => z.alive);
  separate(dt);
  for (const u of G.units) if (u.alive && u.kind !== 'champ' && !isStruct(u) && u.kind !== 'ward' && !u.moving && u.anim === 'walk') u.anim = 'idle';
  G.visT -= dt; if (G.visT <= 0) { G.visT = 0.15; visionTick(); }
  // prune dead minions / monsters / wards a little after death (renderer keeps the death animation)
  if (((G.t * 30) | 0) % 30 === 0) { const keep = []; for (const u of G.units) { if (!u.alive && (u.kind === 'minion' || u.kind === 'monster' || u.kind === 'ward') && G.t - u.deadT > 3) { G.byId.delete(u.id); continue; } keep.push(u); } G.units = keep; }
}
