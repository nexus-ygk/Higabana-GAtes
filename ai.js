// Higanbana Gates v1.0: bots. Every bot thinks a few times a second and drives its champion through the same commands a player uses
// (issue / castAbility / castSumm / buy). They only see what their team can see (fog of war applies to bots too).
// Roles: top, jungle, mid, bot (marksman), support. Laning with last hits, trading, backing on low health, jungle clearing,
// ganks, objective calls (Mizuchi / Orochi), grouping and pushing later, teamfights with focus on low-health targets.
'use strict';
const DIFF = [
  { name: 'Easy', think: 0.45, aim: 1.8, lh: 0.55, aggr: 0.7, abil: 0.45, kite: false, dodgeTower: 0.6 },
  { name: 'Normal', think: 0.25, aim: 0.8, lh: 0.85, aggr: 0.9, abil: 0.8, kite: true, dodgeTower: 0.9 },
  { name: 'Hard', think: 0.12, aim: 0.3, lh: 0.97, aggr: 1.05, abil: 1, kite: true, dodgeTower: 1 }
];
const ROLE_LANE = { top: 0, jungle: -1, mid: 1, bot: 2, support: 2 };
const ROLE_OF = { Tank: 'top', Mage: 'mid', Marksman: 'bot', Assassin: 'mid', Support: 'support', Fighter: 'top', Jungler: 'jungle' };
// lane geometry helpers: progress along a lane measured from the Azure base
const LANE_LEN = LANES.map((L) => { const a = [0]; for (let i = 1; i < L.length; i++) a.push(a[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1])); return a; });
function laneProgress(x, z, lane) {
  const L = LANES[lane], C = LANE_LEN[lane]; let best = 1e9, bp = 0;
  for (let i = 0; i < L.length - 1; i++) { const ax = L[i][0], az = L[i][1], bx = L[i + 1][0], bz = L[i + 1][1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz; let t = ((x - ax) * dx + (z - az) * dz) / l2; t = clamp(t, 0, 1); const d = Math.hypot(x - ax - t * dx, z - az - t * dz); if (d < best) { best = d; bp = C[i] + t * Math.sqrt(l2); } }
  return { p: bp, off: best };
}
function lanePoint(lane, p) {
  const L = LANES[lane], C = LANE_LEN[lane]; p = clamp(p, 0, C[C.length - 1]);
  for (let i = 0; i < L.length - 1; i++) if (p <= C[i + 1]) { const t = (p - C[i]) / (C[i + 1] - C[i]); return [L[i][0] + (L[i + 1][0] - L[i][0]) * t, L[i][1] + (L[i + 1][1] - L[i][1]) * t]; }
  return L[L.length - 1];
}
const laneTotal = (lane) => LANE_LEN[lane][LANE_LEN[lane].length - 1];
// progress for a team: 0 at its own base, grows toward the enemy base
function teamProg(team, lane, x, z) { const r = laneProgress(x, z, lane); return { p: team === 0 ? r.p : laneTotal(lane) - r.p, off: r.off }; }
function teamLanePoint(team, lane, p) { return lanePoint(lane, team === 0 ? p : laneTotal(lane) - p); }

function botInit(c) {
  c.bot = { nextT: Math.random() * 0.3, mode: 'lane', gankT: 120 + Math.random() * 60, roamT: 0, lastBuyT: -99, wardT: 60 + Math.random() * 60, aim: (G.cfg.diff != null ? DIFF[G.cfg.diff] : DIFF[1]), jgTarget: null, retreatUntil: 0, goal: null, stuckT: 0, lx: c.x, lz: c.z };
}
function aiTickAll(dt) {
  for (const c of G.champs) {
    if (c.human && !c.autopilot) continue;
    if (!c.bot) botInit(c);
    c.bot.nextT -= dt;
    if (c.bot.nextT > 0) continue;
    c.bot.nextT = c.bot.aim.think * (0.8 + Math.random() * 0.4);
    try { think(c); } catch (e) { if (!G.aiErr) { G.aiErr = true; console.error('bot error', e); } }
  }
}
// ---------------------------------------------------------------- helpers
const visibleEnemies = (c, r) => G.champs.filter((e) => e.alive && e.team !== c.team && e.vis[c.team] && dist(e, c) < r && e.stasisT <= 0);
const alliesNear = (c, r) => G.champs.filter((a) => a.alive && a.team === c.team && dist(a, c) < r);
function power(u) { return (u.hp + u.st.armor * 4 + u.st.mr * 2) * (0.6 + u.lvl * 0.08) + (u.st.ad * u.st.as * 6 + u.st.ap * 2.5) * 8; }
function enemyTowers(team) { return G.units.filter((u) => u.kind === 'tower' && u.alive && u.team !== team); }
function nearestEnemyTower(c, x, z) { let best = null, bd = 1e9; for (const t of G.units) if (t.kind === 'tower' && t.alive && t.team !== c.team) { const d = Math.hypot(t.x - x, t.z - z); if (d < bd) { bd = d; best = t; } } return best ? { t: best, d: bd } : null; }
function underEnemyTower(c, x, z, pad) { const n = nearestEnemyTower(c, x == null ? c.x : x, z == null ? c.z : z); return n && n.d < n.t.st.range + (pad || 1.5) ? n.t : null; }
function moveBot(c, x, z, force) {
  const b = c.bot;
  if (!force && c.cmd && c.cmd.t === 'move' && Math.hypot(c.cmd.x - x, c.cmd.z - z) < 1.6 && c.path) return;
  if (!force && !c.cmd && Math.hypot(c.x - x, c.z - z) < 1.2) return;
  issue(c, { t: 'move', x, z });
}
function attackBot(c, t) { if (c.cmd && c.cmd.t === 'attack' && c.cmd.id === t.id) return; issue(c, { t: 'attack', id: t.id }); }
function predict(c, t, speed) {
  const b = c.bot, d = dist(c, t), tt = speed ? d / speed : 0.25;
  const err = b.aim.aim; return { x: t.x + (t.vx || 0) * tt + (Math.random() - 0.5) * err, z: t.z + (t.vz || 0) * tt + (Math.random() - 0.5) * err };
}
function estAttack(c, t) { const res = t.st.armor - (c.st.apen || 0); return c.st.ad * 100 / (100 + Math.max(0, res)); }
// ---------------------------------------------------------------- shopping and leveling
function botShop(c) {
  if (!canShop(c)) return;
  if (G.t - c.bot.lastBuyT < 0.5) return; c.bot.lastBuyT = G.t;
  if (c.totalGold <= START_GOLD + 5 && c.items.every((x) => !x)) {
    const start = { Tank: 'ruby', Fighter: 'long_sword', Marksman: 'long_sword', Assassin: 'long_sword', Mage: 'tome', Support: 'sapphire', Jungler: 'long_sword' }[c.def.role];
    buy(c, start); while (c.gold >= 50 && buy(c, 'potion') && c.items.find((x) => x && x.id === 'potion').n < 2);
  }
  for (let guard = 0; guard < 6; guard++) {
    const next = c.def.build.find((id) => !c.items.some((x) => x && x.id === id));
    if (!next) break;
    if (buy(c, next)) continue;
    // buy the most expensive affordable component we don't already hold
    const comps = []; const walk = (id) => { const d = ITEMS[id]; if (d.from) for (const f of d.from) { comps.push(f); walk(f); } }; walk(next);
    let bought = false;
    const sorted = comps.filter((f) => !c.items.some((x) => x && x.id === f)).sort((a, b) => ITEMS[b].cost - ITEMS[a].cost);
    for (const f of sorted) if (itemCostFor(c, f).price <= c.gold) { if (buy(c, f)) { bought = true; break; } }
    if (!bought) {
      // full inventory of basics: sell the potion to make room
      if (c.items.every((x) => x)) { const k = c.items.findIndex((x) => x && x.id === 'potion'); if (k >= 0) { sell(c, k); continue; } }
      break;
    }
  }
  if (c.lvl < 9 && c.gold >= 100 && !c.items.some((x) => x && x.id === 'potion') && c.items.some((x) => !x)) buy(c, 'potion');
}
function botLevel(c) {
  let guard = 0;
  while (c.points > 0 && guard++ < 6) {
    let done = false;
    if (levelAbility(c, 3)) continue;
    const want = c.def.skillOrder[Math.min(17, c.lvl - c.points)];
    if (want != null && levelAbility(c, want)) continue;
    for (const i of [0, 2, 1]) if (levelAbility(c, i)) { done = true; break; }
    if (!done) break;
  }
}
// ---------------------------------------------------------------- abilities
function useAbilities(c, t, mode, allies) {
  const b = c.bot; if (Math.random() > b.aim.abil) return false;
  for (const i of [3, 0, 2, 1]) {
    if (!canCast(c, i)) continue;
    const d = c.def.abil[i]; const ai = d.ai;
    if (d.ult && mode === 'farm') continue;
    if (ai === 'heal' || ai === 'shield') {
      const cand = G.champs.filter((a) => a.alive && a.team === c.team && dist(a, c) < d.range + 2).sort((x, y) => x.hp / x.maxHp - y.hp / y.maxHp)[0];
      if (cand && cand.hp / cand.maxHp < (ai === 'heal' ? 0.6 : 0.75) && (ai === 'heal' || G.t - (cand.lastHurtT || -9) < 1.5)) { if (castAbility(c, i, { unit: cand, x: cand.x, z: cand.z })) return true; }
      continue;
    }
    if (ai === 'teamheal') { const low = G.champs.filter((a) => a.alive && a.team === c.team && dist(a, c) < 7 && a.hp / a.maxHp < 0.5).length; const en = visibleEnemies(c, 8).length; if ((low >= 2 || (low >= 1 && en >= 1)) && castAbility(c, i, { x: c.x, z: c.z })) return true; continue; }
    if (ai === 'escape') { if (mode === 'flee') { const f = FOUNTAIN[c.team]; const dx = f.x - c.x, dz = f.z - c.z, l = Math.hypot(dx, dz) || 1; if (castAbility(c, i, { x: c.x + dx / l * 6, z: c.z + dz / l * 6 })) return true; } else if (c.champ === 'yumiko' && t && mode === 'fight' && dist(c, t) < 3) { const dx = c.x - t.x, dz = c.z - t.z, l = Math.hypot(dx, dz) || 1; if (castAbility(c, i, { x: c.x + dx / l * 5, z: c.z + dz / l * 5 })) return true; } else if (c.champ === 'kuro' && t && mode === 'fight' && dist(c, t) < 8 && t.kind === 'champ') { if (castAbility(c, i, { x: c.x, z: c.z })) return true; } continue; }
    if (!t || !t.alive) continue;
    const dd = dist(c, t);
    if (ai === 'defend') { if ((mode === 'fight' || mode === 'flee') && G.t - (c.lastHurtT || -9) < 1 && dd < (d.radius || 5) + 2) { if (castAbility(c, i, { x: c.x, z: c.z })) return true; } continue; }
    if (ai === 'fight') { if (mode === 'fight' && t.kind === 'champ' && dd < 5 && (!d.ult || t.hp / t.maxHp < 0.75 || visibleEnemies(c, 10).length >= 2)) { if (castAbility(c, i, { x: c.x, z: c.z })) return true; } continue; }
    if (mode === 'farm' && (ai !== 'dmg' || c.mana < c.maxMana * 0.45)) continue;
    if (ai === 'execute') { if (t.kind === 'champ' && t.hp / t.maxHp < 0.5 && dd < d.range + 1 && !underEnemyTower(c, t.x, t.z, 0)) { if (castAbility(c, i, { unit: t, x: t.x, z: t.z })) return true; } continue; }
    if (ai === 'engage' && mode !== 'fight') continue;
    if (d.ult && t.kind !== 'champ') continue;
    if (d.ult && ai === 'engage' && (visibleEnemies(c, 12).length > allies + 1 || (t.hp / t.maxHp > 0.7 && visibleEnemies(c, 12).length < 2))) continue;
    if (d.ult && ai === 'dmg' && t.hp / t.maxHp > 0.6 && visibleEnemies(c, 12).length < 2) continue;
    if (d.ult && d.global && (dd > 40 || (t.hp / t.maxHp > 0.5 && dd > 14))) continue;
    if (d.type === 'unit') { if (dd <= d.range + c.r + t.r + 1 && validUnitTarget(c, d, t)) { if (castAbility(c, i, { unit: t, x: t.x, z: t.z })) return true; } continue; }
    if (d.type === 'self') { if (dd <= (d.radius || 3) + t.r * 0.5) { if (castAbility(c, i, { x: c.x, z: c.z })) return true; } continue; }
    if (d.type === 'cone') { if (dd <= d.range) { if (castAbility(c, i, { x: t.x, z: t.z })) return true; } continue; }
    if (d.type === 'dash') { if (dd <= d.range + 1.5 && (mode === 'fight' || ai !== 'engage') && !underEnemyTower(c, t.x, t.z, 0)) { if (castAbility(c, i, { x: t.x, z: t.z })) return true; } continue; }
    if (d.type === 'line') { if (dd <= d.range * 0.95) { const p = predict(c, t, d.speed || 20); if (castAbility(c, i, p)) return true; } continue; }
    if (d.type === 'circle') { if (dd <= d.range + (d.radius || 2) * 0.6) { const p = predict(c, t, 0); const q = { x: p.x + (t.vx || 0) * 0.5, z: p.z + (t.vz || 0) * 0.5 }; if (castAbility(c, i, q)) return true; } continue; }
  }
  return false;
}
function useSumms(c, mode, t) {
  for (let s = 0; s < 2; s++) {
    const sp = c.sums[s]; if (sp.cd > 0) continue;
    const hpf = c.hp / c.maxHp;
    if (sp.id === 'heal' && hpf < 0.25 && G.t - (c.lastHurtT || -9) < 1.5) castSumm(c, s, {});
    else if (sp.id === 'barrier' && hpf < 0.22 && G.t - (c.lastHurtT || -9) < 1) castSumm(c, s, {});
    else if (sp.id === 'flash' && mode === 'flee' && hpf < 0.15 && visibleEnemies(c, 4).length) { const f = FOUNTAIN[c.team]; const dx = f.x - c.x, dz = f.z - c.z, l = Math.hypot(dx, dz) || 1; castSumm(c, s, { x: c.x + dx / l * 7, z: c.z + dz / l * 7 }); }
    else if (sp.id === 'ignite' && t && t.kind === 'champ' && mode === 'fight' && t.hp / t.maxHp < 0.35 && dist(c, t) < 7) castSumm(c, s, { unit: t, x: t.x, z: t.z });
    else if (sp.id === 'ghost' && mode === 'flee' && hpf < 0.3 && visibleEnemies(c, 8).length) castSumm(c, s, {});
    else if (sp.id === 'smite' && t && t.kind === 'monster' && t.alive && dist(c, t) < 6 + t.r && t.hp <= 600 + 30 * c.lvl && (MONSTERS[t.mtype].epic || t.camp.def.buff || t.hp > 300)) castSumm(c, s, { unit: t, x: t.x, z: t.z });
  }
  // potions
  const k = c.items.findIndex((x) => x && x.id === 'potion'); if (k >= 0 && c.hp / c.maxHp < 0.55 && !inBase(c)) useItem(c, k, {});
  const m = c.items.findIndex((x) => x && x.id === 'spirit_mirror'); if (m >= 0 && c.hp / c.maxHp < 0.15 && G.t - (c.lastHurtT || -9) < 0.5 && visibleEnemies(c, 8).length) useItem(c, m, {});
  const l = c.items.findIndex((x) => x && x.id === 'lotus_censer'); if (l >= 0 && mode === 'fight' && visibleEnemies(c, 9).length >= 2) useItem(c, l, {});
}
// ---------------------------------------------------------------- the brain
function think(c) {
  const b = c.bot;
  if (!c.alive) { botShop(c); botLevel(c); b.mode = 'dead'; return; }
  botLevel(c);
  if (inBase(c)) botShop(c);
  // track velocity guess for stuck detection
  if (Math.hypot(c.x - b.lx, c.z - b.lz) < 0.05 && c.cmd && c.cmd.t === 'move') { b.stuckT += 0.2; if (b.stuckT > 2) { b.stuckT = 0; issue(c, { t: 'move', x: c.x + (Math.random() - 0.5) * 6, z: c.z + (Math.random() - 0.5) * 6 }); return; } } else b.stuckT = 0;
  b.lx = c.x; b.lz = c.z;
  if (c.dash || c.stasisT > 0 || c.stunT > 0) return;
  const hpf = c.hp / c.maxHp, mpf = c.maxMana ? c.mana / c.maxMana : 1;
  const enemies = visibleEnemies(c, 16), allies = alliesNear(c, 14);
  // in fountain: heal up before leaving
  if (inBase(c) && (hpf < 0.92 || (mpf < 0.7 && c.maxMana > 0)) && !enemies.length) { if (c.cmd) issue(c, { t: 'stop' }); const f = FOUNTAIN[c.team]; if (Math.hypot(c.x - f.x, c.z - f.z) > 8) moveBot(c, f.x, f.z); return; }
  // recalling: keep channeling unless an enemy shows up
  if (c.recallT > 0) { if (enemies.some((e) => dist(e, c) < 11)) { issue(c, { t: 'move', x: FOUNTAIN[c.team].x, z: FOUNTAIN[c.team].z }); } return; }
  // fight or flight
  let myP = 0, thP = 0; for (const a of allies) myP += power(a) * (a.hp / a.maxHp + 0.3); for (const e of enemies) if (dist(e, c) < 14) thP += power(e) * (e.hp / e.maxHp + 0.3);
  const tw = underEnemyTower(c);
  const lowHp = hpf < 0.28 || (hpf < 0.4 && enemies.length > 0 && thP > myP);
  const shouldBack = lowHp || (c.gold > 2200 && !enemies.length && G.t > 240) || (mpf < 0.12 && c.maxMana > 0 && !enemies.length && c.def.role !== 'Tank');
  useSumms(c, lowHp ? 'flee' : 'fight', enemies[0]);
  if (b.retreatUntil > G.t || lowHp) {
    if (lowHp) b.retreatUntil = G.t + 2;
    const danger = enemies.some((e) => dist(e, c) < 12) || G.t - (c.lastHurtT || -9) < 3;
    if (!danger && shouldBack) { issue(c, { t: 'recall' }); return; }
    useAbilities(c, enemies[0], 'flee', allies.length);
    const safe = safeSpot(c); moveBot(c, safe[0], safe[1]); return;
  }
  if (shouldBack && !enemies.length && G.t - (c.lastHurtT || -9) > 4 && !inBase(c) && !tw) { issue(c, { t: 'recall' }); return; }
  // tower safety: leave enemy tower range if it targets me, unless we are about to kill something
  if (tw && tw.target === c && Math.random() < b.aim.dodgeTower) {
    const killable = enemies.find((e) => e.hp < estAttack(c, e) * 2 && dist(e, c) < attackRange(c, e) + 1);
    if (!killable || hpf < 0.5) { const s = safeSpot(c); moveBot(c, s[0], s[1], true); b.retreatUntil = G.t + 1; return; }
  }
  // teamfight / trade
  const fightable = enemies.filter((e) => dist(e, c) < (c.def.ranged ? 13 : 11));
  if (fightable.length) {
    const adv = myP * b.aim.aggr / Math.max(1, thP);
    let tgt = null, ts = -1e9;
    for (const e of fightable) { const s = -e.hp / Math.max(1, e.maxHp) * 4 - dist(e, c) * 0.15 - (underEnemyTower(c, e.x, e.z, 0) ? 3 : 0) + (e.def.role === 'Marksman' || e.def.role === 'Mage' ? 0.6 : 0); if (s > ts) { ts = s; tgt = e; } }
    const diving = underEnemyTower(c, tgt.x, tgt.z, 0.5);
    const lethal = tgt.hp < estAttack(c, tgt) * 3 + c.st.ap * 1.2 + 150;
    const laningPhase = G.t < 840 && b.mode !== 'group';
    const go = adv > 1.15 || (adv > 0.85 && lethal) || (adv > 0.95 && !laningPhase) || (laningPhase && adv > 0.9 && hpf > tgt.hp / tgt.maxHp + 0.15);
    if (go && (!diving || (lethal && hpf > 0.45 && allies.length >= 1) || adv > 2.5)) {
      b.mode2 = 'fight';
      useAbilities(c, tgt, 'fight', allies.length);
      if (c.castT <= 0) {
        if (c.def.ranged && b.aim.kite && dist(tgt, c) < 2.6 && !tgt.def.ranged && c.atkT > 0.25 && c.windT <= 0) { const dx = c.x - tgt.x, dz = c.z - tgt.z, l = Math.hypot(dx, dz) || 1; moveBot(c, c.x + dx / l * 3, c.z + dz / l * 3, true); }
        else attackBot(c, tgt);
      }
      return;
    }
    if (laningPhase && adv > 0.6 && !diving) {
      // poke if it is free
      if (mpf > 0.4 && Math.random() < 0.5) useAbilities(c, tgt, 'poke', allies.length);
    } else if (adv < 0.6 && enemies.some((e) => dist(e, c) < 9)) { useAbilities(c, enemies[0], 'flee', allies.length); const s = safeSpot(c); moveBot(c, s[0], s[1]); return; }
  }
  b.mode2 = null;
  // support: heal/shield allies in need even out of fights
  if (c.role === 'support') useAbilities(c, null, 'support', allies.length);
  // objectives
  if (objective(c, enemies)) return;
  // macro
  const min = G.t / 60;
  if (c.role === 'jungle' && min < 16) { if (jungle(c, enemies)) return; }
  if (min >= 16 || G.teamStats[0].towers + G.teamStats[1].towers >= 5) { b.mode = 'group'; group(c, enemies); return; }
  if (c.role === 'mid' && c.lvl >= 6 && G.t > b.roamT) { b.roamT = G.t + 70 + Math.random() * 50; if (roam(c)) return; }
  if (b.roamGoal && G.t < b.roamUntil) { const g = G.byId.get(b.roamGoal); if (g && g.alive && g.vis[c.team]) { moveBot(c, g.x, g.z); return; } b.roamGoal = null; }
  lane(c, c.role === 'support' ? 2 : (ROLE_LANE[c.role] != null && ROLE_LANE[c.role] >= 0 ? ROLE_LANE[c.role] : 1), enemies);
}
function safeSpot(c) {
  // nearest own tower behind me, else fountain
  let best = null, bd = 1e9; const f = FOUNTAIN[c.team];
  for (const t of G.units) if (t.kind === 'tower' && t.alive && t.team === c.team) { const d = dist(t, c); const toF = Math.hypot(t.x - f.x, t.z - f.z), meF = Math.hypot(c.x - f.x, c.z - f.z); if (toF < meF - 2 && d < bd) { bd = d; best = t; } }
  if (best && c.hp / c.maxHp > 0.2) { const dx = f.x - best.x, dz = f.z - best.z, l = Math.hypot(dx, dz) || 1; return [best.x + dx / l * 3, best.z + dz / l * 3]; }
  return [f.x, f.z];
}
// ---------------------------------------------------------------- laning
function lane(c, ln, enemies) {
  const b = c.bot; b.mode = 'lane';
  // allied wave front
  let front = -1, frontU = null;
  for (const u of G.units) if (u.alive && u.kind === 'minion' && u.team === c.team && u.lane === ln) { const tp = teamProg(c.team, ln, u.x, u.z); if (tp.p > front) { front = tp.p; frontU = u; } }
  // enemy minions near me
  let lhT = null, lowest = null, enemyMinions = 0;
  const myDmgTo = (m) => estAttack(c, m) * b.aim.lh;
  near(c.x, c.z, attackRange(c, null) + 5, (m) => {
    if (m.kind !== 'minion' || m.team === c.team || !m.vis[c.team]) return; enemyMinions++;
    const towerOnIt = G.units.some((t) => t.kind === 'tower' && t.alive && t.team === c.team && t.target === m);
    if (m.hp <= myDmgTo(m) + (towerOnIt ? 0 : 0) && (!lhT || m.hp < lhT.hp)) lhT = m;
    if (!lowest || m.hp < lowest.hp) lowest = m;
  });
  const enemyChampNear = enemies.some((e) => dist(e, c) < 12);
  const ranged = c.def.ranged, stand = ranged ? c.st.range * 0.85 : 2.5;
  if (c.role === 'support') {
    const carry = G.champs.find((a) => a.team === c.team && a.alive && a.role === 'bot' && a !== c);
    if (carry && dist(carry, FOUNTAIN[c.team]) > 25) { const t = enemyChampNear && enemies[0]; if (t && dist(t, c) < attackRange(c, t) + 1 && Math.random() < 0.4 && c.atkT <= 0) attackBot(c, t); else { const dx = FOUNTAIN[c.team].x - carry.x, dz = FOUNTAIN[c.team].z - carry.z, l = Math.hypot(dx, dz) || 1; moveBot(c, carry.x + dx / l * 2 + 1.5, carry.z + dz / l * 2 - 1); } wardMaybe(c); return; }
  }
  if (lhT && dist(lhT, c) < attackRange(c, lhT) + 4 && !underEnemyTower(c, lhT.x, lhT.z, -0.5)) { attackBot(c, lhT); return; }
  if (frontU) {
    const tp = teamProg(c.team, ln, c.x, c.z);
    let want = front - stand;
    // don't stand under the enemy tower unless our minions are tanking it
    const p = teamLanePoint(c.team, ln, want); const tw = underEnemyTower(c, p[0], p[1], 1);
    if (tw && !(tw.target && tw.target.kind === 'minion' && c.hp / c.maxHp > 0.5)) { const tpt = teamProg(c.team, ln, tw.x, tw.z).p; want = Math.min(want, tpt - tw.st.range - 2.5); }
    const q = teamLanePoint(c.team, ln, want);
    // push: hit minions or structures when the enemy laner is not around
    if (!enemyChampNear && lowest && dist(lowest, c) < attackRange(c, lowest) + 3 && !underEnemyTower(c, lowest.x, lowest.z, -0.5)) {
      if (c.mana > c.maxMana * 0.6 && enemyMinions >= 3 && G.t > 300) useAbilities(c, lowest, 'farm', 0);
      attackBot(c, lowest); return;
    }
    if (!enemyMinions) {
      // siege: hit a tower that is busy with our minions
      const tw2 = nearestEnemyTower(c, c.x, c.z);
      const st = structureTarget(c, ln);
      if (st && dist(st, c) < 16 && (st.kind !== 'tower' || (st.target && st.target.kind === 'minion') || st.hp < st.maxHp * 0.15)) { attackBot(c, st); return; }
    }
    if (Math.hypot(q[0] - c.x, q[1] - c.z) > 1.5) moveBot(c, q[0] + (Math.random() - 0.5) * 2, q[1] + (Math.random() - 0.5) * 2);
    else if (enemyChampNear && c.atkT <= 0 && Math.random() < 0.35 * b.aim.aggr) { const e = enemies.find((x) => dist(x, c) < attackRange(c, x)); if (e && !underEnemyTower(c, e.x, e.z, 0)) attackBot(c, e); }
    wardMaybe(c);
    return;
  }
  // no wave: wait at our outer-most living tower in this lane (or push structures if the lane is empty of enemies)
  const st = structureTarget(c, ln);
  const myT = G.units.filter((t) => t.kind === 'tower' && t.alive && t.team === c.team && t.lane === ln).sort((x, y) => teamProg(c.team, ln, y.x, y.z).p - teamProg(c.team, ln, x.x, x.z).p)[0];
  if (myT) { const tp = teamProg(c.team, ln, myT.x, myT.z).p; const q = teamLanePoint(c.team, ln, tp + 4); moveBot(c, q[0], q[1]); }
  else { const q = teamLanePoint(c.team, ln, 40); moveBot(c, q[0], q[1]); }
}
function structureTarget(c, ln) {
  let best = null, bd = 1e9;
  for (const s of G.units) if (s.alive && isStruct(s) && s.team !== c.team && structTargetable(s) && (s.lane === ln || s.lane === -1 || s.kind === 'nexus')) { const d = dist(s, c); if (d < bd) { bd = d; best = s; } }
  return best;
}
function wardMaybe(c) {
  const b = c.bot; if (G.t < b.wardT || c.ward.charges <= 0) return; b.wardT = G.t + 50 + Math.random() * 60;
  let best = null, bd = 1e9; for (const br of BRUSHES) { const d = Math.hypot(br.cx - c.x, br.cz - c.z); if (d < bd && d < 12) { bd = d; best = br; } }
  if (best) issue(c, { t: 'ward', x: best.cx, z: best.cz });
}
// ---------------------------------------------------------------- jungle
function jungle(c, enemies) {
  const b = c.bot; b.mode = 'jungle';
  // gank a lane with a low or pushed-up enemy
  if (c.lvl >= 3 && G.t > b.gankT) {
    let tgt = null;
    for (const e of G.champs) if (e.alive && e.team !== c.team && e.vis[c.team] && e.role !== 'jungle') { const ln = ROLE_LANE[e.role]; if (ln < 0) continue; const tp = teamProg(e.team, ln, e.x, e.z).p; const over = tp > laneTotal(ln) * 0.5; if ((e.hp / e.maxHp < 0.55 || over) && dist(e, c) < 60 && !underEnemyTower(c, e.x, e.z, 0)) { tgt = e; break; } }
    b.gankT = G.t + (tgt ? 70 : 20) + Math.random() * 30;
    if (tgt) { b.gank = tgt.id; b.gankUntil = G.t + 25; }
  }
  if (b.gank && G.t < b.gankUntil) { const e = G.byId.get(b.gank); if (e && e.alive && e.vis[c.team] && !underEnemyTower(c, e.x, e.z, 0)) { moveBot(c, e.x, e.z); return true; } b.gank = null; }
  // clear the nearest living camp on our side (hard bots also take the enemy's when it's near)
  let best = null, bd = 1e9;
  for (const cp of G.camps) { if (!cp.alive || cp.def.epic) continue; if (cp.side !== c.team && !(b.aim === DIFF[2] && Math.hypot(cp.x - c.x, cp.z - c.z) < 30)) continue; const d = Math.hypot(cp.x - c.x, cp.z - c.z); if (d < bd) { bd = d; best = cp; } }
  if (!best) { // nothing up: wait near the camp that comes back first, or help mid
    let soon = null; for (const cp of G.camps) if (!cp.def.epic && cp.side === c.team && (!soon || cp.respawnAt < soon.respawnAt)) soon = cp;
    if (soon && soon.respawnAt - G.t < 25) { moveBot(c, soon.x, soon.z); return true; }
    return false;
  }
  if (c.hp / c.maxHp < 0.35 && bd > 8) { issue(c, { t: 'recall' }); return true; }
  if (bd > 7) { moveBot(c, best.x, best.z); return true; }
  const mons = best.mons.filter((m) => m.alive).sort((a, b2) => b2.maxHp - a.maxHp);
  const t = mons[0]; if (!t) return false;
  useSumms(c, 'farm', t);
  if (c.mana > c.maxMana * 0.3) useAbilities(c, t, 'farm', 0);
  attackBot(c, t); return true;
}
// ---------------------------------------------------------------- objectives
function objective(c, enemies) {
  const b = c.bot;
  for (const cp of G.camps) {
    if (!cp.def.epic || !cp.alive) continue;
    const boss = cp.mons.find((m) => m.alive); if (!boss) continue;
    const team = G.champs.filter((a) => a.team === c.team && a.alive);
    const avgLvl = team.reduce((s, a) => s + a.lvl, 0) / Math.max(1, team.length);
    const enemyAlive = G.champs.filter((a) => a.team !== c.team && a.alive).length;
    let callers;
    if (cp.def.epic === 'serpent') callers = avgLvl >= 6 && (c.role === 'jungle' || c.role === 'bot' || c.role === 'support' || G.t > 900) && team.length >= 3;
    else callers = avgLvl >= 11 && team.length >= 4 && enemyAlive <= team.length - 1;
    if (!callers) continue;
    if (enemies.some((e) => Math.hypot(e.x - cp.x, e.z - cp.z) < 16) && c.hp / c.maxHp < 0.5) continue;
    const d = Math.hypot(cp.x - c.x, cp.z - c.z);
    if (d > 60 && c.role !== 'jungle') continue;
    b.mode = 'objective';
    const helpers = team.filter((a) => Math.hypot(a.x - cp.x, a.z - cp.z) < 14).length;
    if (d > 9) { moveBot(c, cp.x + (c.slot % 3 - 1) * 2, cp.z + (c.slot % 2) * 2); return true; }
    if (helpers < (cp.def.epic === 'orochi' ? 4 : 2) && boss.hp === boss.maxHp) { if (c.cmd) issue(c, { t: 'stop' }); return true; }
    useSumms(c, 'farm', boss); useAbilities(c, boss, 'farm', 0); attackBot(c, boss); return true;
  }
  return false;
}
// ---------------------------------------------------------------- mid/late game: group and push one lane
function group(c, enemies) {
  const b = c.bot;
  // pick the lane where our team has the most progress, decided per team so everyone agrees
  const ts = G.teamStats[c.team];
  if (!ts.pushLane || G.t > ts.pushT) {
    ts.pushT = G.t + 45; let bestL = 1, bp = -1;
    for (let ln = 0; ln < 3; ln++) { let p = 0; for (const t of G.units) if ((t.kind === 'tower' || t.kind === 'inhib') && !t.alive && t.team !== c.team && t.lane === ln) p += 2; for (const u of G.units) if (u.alive && u.kind === 'minion' && u.team === c.team && u.lane === ln) p += 0.1; if (p > bp) { bp = p; bestL = ln; } }
    ts.pushLane = bestL + 1;
  }
  const ln = ts.pushLane - 1;
  // regroup before pushing past the river
  const team = G.champs.filter((a) => a.team === c.team && a.alive);
  const alive = team.length, enemyAlive = G.champs.filter((a) => a.team !== c.team && a.alive).length;
  if (alive < enemyAlive - 1 && !enemies.length) { const s = safeSpot(c); const myT = G.units.filter((t) => t.kind === 'tower' && t.alive && t.team === c.team && t.lane === ln)[0]; const p = myT ? [myT.x, myT.z] : s; moveBot(c, p[0], p[1]); return; }
  // stay with the wave: if our minions in that lane are far ahead, follow them; else farm the nearest lane wave
  lane(c, ln, enemies);
}
function roam(c) {
  let tgt = null;
  for (const e of G.champs) if (e.alive && e.team !== c.team && e.vis[c.team] && e.hp / e.maxHp < 0.5 && dist(e, c) < 55 && !underEnemyTower(c, e.x, e.z, 2)) { tgt = e; break; }
  if (!tgt) return false;
  c.bot.roamGoal = tgt.id; c.bot.roamUntil = G.t + 18; moveBot(c, tgt.x, tgt.z); return true;
}
// pick a balanced bot lineup: fill the roles the humans didn't take, with champions not already on that team
function fillTeam(picks, team, diff) {
  const roles = ['top', 'jungle', 'mid', 'bot', 'support'];
  const prefer = { top: ['tetsuo', 'ryuga', 'shiro'], jungle: ['shiro', 'ryuga', 'kuro', 'tetsuo'], mid: ['kagerou', 'kuro', 'ryuga'], bot: ['yumiko', 'kagerou'], support: ['hotaru', 'tetsuo', 'kagerou'] };
  const mine = picks.filter((p) => p.team === team);
  for (const r of roles) {
    if (mine.some((p) => p.role === r)) continue;
    const used = new Set(picks.filter((p) => p.team === team).map((p) => p.champ));
    const opts = prefer[r].filter((id) => !used.has(id)); let ch = opts.length ? opts[Math.random() < 0.65 ? 0 : Math.floor(Math.random() * opts.length)] : null; if (!ch) ch = CHAMP_IDS.find((id) => !used.has(id));
    const p = { champ: ch, team, human: false, role: r, name: CHAMPS[ch].name, sums: ['flash', r === 'jungle' ? 'smite' : r === 'support' ? 'ignite' : r === 'top' ? 'barrier' : 'heal'] };
    picks.push(p); mine.push(p);
  }
  return picks;
}
// sim-side velocity tracking for skillshot prediction
function trackVel(dt) { for (const u of G.units) { if (u.alive && (u.kind === 'champ' || u.kind === 'minion' || u.kind === 'monster')) { if (u.px != null) { u.vx = (u.x - u.px) / dt; u.vz = (u.z - u.pz) / dt; } u.px = u.x; u.pz = u.z; } } }
