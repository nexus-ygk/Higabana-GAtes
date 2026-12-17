// Higanbana Gates v1.0: online play, peer-to-peer over WebRTC (PeerJS, same approach as Higanbana Strike v3).
// The host's browser runs the whole match (simulation and bots). Clients send their commands (move, attack, cast, buy...) and draw
// snapshots the host sends about 15 times a second, filtered by their team's vision. Humans take bot slots; bots fill the rest.
'use strict';
const SNAP_DT = 1 / 15, MAXP = 10;
let net = null; let pendingJoin = null;
const cleanName = (n) => String(n || '').replace(/[^\w .\-\[\]]/g, '').slice(0, 16) || 'Player';
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
function mpStatus(t, bad) { const e = $('mpStatus'); if (e) { e.textContent = t; e.className = bad ? 'bad' : ''; } }
$('mMulti').onclick = () => { AU && AU.init(); applyVolumes(); showScreen('mp'); renderMp(); };
$('mpBack').onclick = () => { if (net && !net.started) netLeave(); showScreen('menu'); mode = 'menu'; };
function openMpJoin(code) { pendingJoin = NET ? NET.cleanCode(code) : code; showScreen('mp'); renderMp(); if (pendingJoin) setTimeout(() => mpJoin(pendingJoin), 300); }
function lobbyPlayers() {
  if (!net) return [];
  if (net.role === 'client') return net.players || [];
  const out = [Object.assign({ pid: 'host', host: true, ping: 0 }, net.me)];
  for (const p of net.peers.values()) out.push({ pid: p.pid, name: p.name, team: p.team, champ: p.champ, role: p.role, sums: p.sums, ping: p.ping | 0 });
  return out;
}
const teamCount = (t) => lobbyPlayers().filter((p) => p.team === t).length;
function myPick() { return { champ: selChamp, role: selRole, sums: selSums.slice() }; }
function renderMp() {
  const box = $('mpBody'); if (!box) return;
  if (!net || !net.code) {
    box.innerHTML = `<div class="set"><span>Your name</span><input id="mpName" maxlength="16" value="${esc(settings.name)}"></div>
      <div class="mpcols"><div><h3>Host a game</h3><p>Creates a room in your browser. You get a short code and a link to send friends. Bots fill empty slots (up to 10 players, 5 per team).</p><button class="pbtn" id="mpHost">Host a game</button></div>
      <div><h3>Join a game</h3><p>Type the code your friend sent, or open their link.</p><input id="mpCode" maxlength="8" placeholder="CODE" value="${esc(pendingJoin || '')}" style="text-transform:uppercase;width:120px"> <button class="pbtn" id="mpJoin">Join</button></div></div>
      <div id="mpStatus"></div>
      <div class="mpnote">Online play is peer-to-peer (WebRTC). The free public PeerJS server only introduces the browsers; the host's browser runs the match. Some strict networks (some school, office or mobile networks) block direct connections and joining can fail there.</div>`;
    $('mpName').oninput = (e) => { settings.name = cleanName(e.target.value); saveSettings(); };
    $('mpHost').onclick = () => mpHost(); $('mpJoin').onclick = () => mpJoin($('mpCode').value);
    return;
  }
  const host = net.role === 'host', me2 = host ? 'host' : net.myPid;
  const share = location.origin + location.pathname + '?join=' + net.code;
  const list = lobbyPlayers().map((p) => `<tr><td>${esc(p.name)}${p.host ? ' <span class="dim">HOST</span>' : ''}${p.pid === me2 ? ' (you)' : ''}</td><td style="color:${TEAM_CSS[p.team]}">${TEAM_NAMES[p.team]}</td><td>${p.champ ? `<img class="pi" src="${PORTRAITS[p.champ] || ''}"> ${CHAMPS[p.champ].name}` : '-'}</td><td>${p.role || ''}</td><td>${p.host ? '' : (p.ping | 0) + ' ms'}</td></tr>`).join('');
  const mine = lobbyPlayers().find((p) => p.pid === me2) || {};
  box.innerHTML = `<div class="mpcode">Room code <b>${esc(net.code)}</b> <button class="pbtn sm" id="mpCopy">Copy invite link</button></div><div class="mplink">${esc(share)}</div>
    <table class="eb"><tr><th>Player (${lobbyPlayers().length}/${MAXP})</th><th>Team</th><th>Champion</th><th>Position</th><th>Ping</th></tr>${list}</table>
    <div class="set"><span>Your team</span><span><button class="tog ${mine.team === 0 ? 'on' : ''}" data-mt="0">${TEAM_NAMES[0]}</button><button class="tog ${mine.team === 1 ? 'on' : ''}" data-mt="1">${TEAM_NAMES[1]}</button></span></div>
    <div class="set"><span>Your champion</span><span>${mine.champ ? CHAMPS[mine.champ].name + ' · ' + mine.role : ''} <button class="pbtn sm" id="mpPick">Pick champion</button></span></div>
    <div class="set"><span>Bots${host ? '' : ' (host picks)'}</span><span>${DIFF.map((d, i) => `<button class="tog ${net.cfg.diff === i ? 'on' : ''}" ${host ? `data-diff="${i}"` : 'disabled'}>${d.name}</button>`).join('')}</span></div>
    <div id="mpStatus">${net.started ? 'Match in progress' : host ? 'Send the link, then press Start. Empty slots are filled with bots.' : 'Waiting for the host to start...'}</div>
    ${host ? `<button class="pbtn" id="mpStart">${net.started ? 'Match running' : 'Start match'}</button> ` : ''}<button class="pbtn" id="mpLeave">${host ? 'Close room' : 'Leave'}</button>
    <div class="mpnote">Peer-to-peer over WebRTC with the public PeerJS broker. There is no game server: if the host leaves, the match ends.</div>`;
  $('mpCopy').onclick = () => { try { navigator.clipboard.writeText(share); mpStatus('Invite link copied'); } catch (e) { mpStatus(share); } };
  box.querySelectorAll('[data-mt]').forEach((b) => (b.onclick = () => mpSetTeam(+b.dataset.mt)));
  box.querySelectorAll('[data-diff]').forEach((b) => (b.onclick = () => { net.cfg.diff = +b.dataset.diff; lobbyBroadcast(); renderMp(); }));
  $('mpPick').onclick = () => openSelect(true);
  if ($('mpStart')) $('mpStart').onclick = () => { if (!net.started) mpStart(); };
  $('mpLeave').onclick = () => { netLeave(); renderMp(); };
}
// called by the champion select screen in network mode
function netPick() {
  if (!net) return; const p = myPick();
  if (net.role === 'host') { Object.assign(net.me, p); lobbyBroadcast(); }
  else NET.toHost({ t: 'pick', champ: p.champ, role: p.role, sums: p.sums });
}
// ---------------------------------------------------------------- host side
async function mpHost() {
  if (!NET) return mpStatus('Networking failed to load', true);
  mpStatus('Creating a room...');
  try {
    const code = await NET.host({ msg: hostMsg, open: () => {}, close: hostPeerClosed, error: (e) => mpStatus('Network error: ' + (e && e.type || e), true) });
    net = { role: 'host', code, peers: new Map(), cfg: { diff: settings.diff }, started: false, me: { name: settings.name, team: 0, champ: selChamp, role: selRole, sums: selSums.slice() }, snapT: 0, scT: 0, lobbyT: 0 };
    NETS.role = 'host'; renderMp();
  } catch (e) { mpStatus(String(e && e.message || e), true); }
}
function mpSetTeam(t) {
  if (!net) return; AU && AU.click();
  if (net.role === 'host') { if (!net.started && (net.me.team === t || teamCount(t) < 5)) { net.me.team = t; lobbyBroadcast(); renderMp(); } }
  else NET.toHost({ t: 'team', team: t });
}
function lobbyBroadcast() { if (!net || net.role !== 'host') return; NET.broadcast({ t: 'lobby', players: lobbyPlayers(), cfg: net.cfg, started: net.started, code: net.code }); if ($('mp').style.display !== 'none') renderMp(); }
const okChamp = (c) => (CHAMPS[c] ? c : 'kagerou'), okRole = (r) => (['top', 'jungle', 'mid', 'bot', 'support'].includes(r) ? r : 'mid');
const okSums = (s) => (Array.isArray(s) && s.length === 2 && SUMMS[s[0]] && SUMMS[s[1]] && s[0] !== s[1] ? s.slice() : ['flash', 'heal']);
function hostMsg(pid, m) {
  if (!m || typeof m !== 'object' || !net) return;
  let p = net.peers.get(pid);
  if (m.t === 'hello') {
    if (m.ver !== VERSION) { NET.send(pid, { t: 'reject', why: `Version mismatch: host has ${VERSION}, you have ${m.ver}. Reload the page.` }); NET.kick(pid); return; }
    if (net.peers.size + 1 >= MAXP) { NET.send(pid, { t: 'reject', why: 'The room is full (10 players).' }); NET.kick(pid); return; }
    const team = teamCount(0) <= teamCount(1) ? 0 : 1;
    p = { pid, lastSeen: performance.now(), name: cleanName(m.name), team, champ: okChamp(m.champ), role: okRole(m.role), sums: okSums(m.sums), ping: 0, champId: 0 };
    net.peers.set(pid, p); NET.send(pid, { t: 'welcome', you: pid });
    if (net.started) joinRunning(p); else lobbyBroadcast();
    return;
  }
  if (!p) return;
  p.lastSeen = performance.now();
  switch (m.t) {
    case 'team': if (!net.started && (m.team === 0 || m.team === 1) && (p.team === m.team || teamCount(m.team) < 5)) { p.team = m.team; lobbyBroadcast(); } break;
    case 'pick': if (!net.started) { p.champ = okChamp(m.champ); p.role = okRole(m.role); p.sums = okSums(m.sums); lobbyBroadcast(); } break;
    case 'ping': NET.send(pid, { t: 'pong', ts: m.ts }); p.ping = Math.max(0, Math.min(999, +m.rtt || 0)); break;
    case 'cmd': if (net.started && G && m.c && typeof m.c === 'object') { const c = G.byId.get(p.champId); if (c && c.pid === pid) issue(c, sanitizeCmd(m.c)); } break;
  }
}
function sanitizeCmd(c) {
  const o = { t: String(c.t || '') }; if (!['move', 'attack', 'amove', 'stop', 'cast', 'summ', 'item', 'ward', 'recall', 'buy', 'sell', 'lvl'].includes(o.t)) return null;
  if (c.x != null) o.x = clamp(+c.x || 0, 0, MAPN); if (c.z != null) o.z = clamp(+c.z || 0, 0, MAPN); if (c.id != null) o.id = c.id | 0; if (c.i != null) o.i = clamp(c.i | 0, 0, 5); if (c.s != null) o.s = clamp(c.s | 0, 0, 5);
  if (c.item != null) o.item = ITEMS[c.item] ? String(c.item) : null; return o;
}
function hostPeerClosed(pid) {
  if (!net || net.role !== 'host') return; const p = net.peers.get(pid); if (!p) return; net.peers.delete(pid);
  if (net.started && G) { const c = G.byId.get(p.champId); if (c) { c.human = false; c.pid = null; botInit(c); fx('announce', { k: 'left', team: -1, txt: `${p.name} left, a bot took over` }); } }
  else lobbyBroadcast();
}
function mpStart() {
  if (!net || net.role !== 'host' || net.started) return;
  const picks = lobbyPlayers().map((p) => ({ champ: p.champ, team: p.team, human: true, name: p.name, role: p.role, sums: okSums(p.sums), pid: p.pid }));
  // one champion per team: humans keep their pick if free, else get the first free one
  for (const t of [0, 1]) { const used = new Set(); for (const pk of picks.filter((x) => x.team === t)) { if (used.has(pk.champ)) pk.champ = CHAMP_IDS.find((id) => !used.has(id)); used.add(pk.champ); } }
  fillTeam(picks, 0, net.cfg.diff); fillTeam(picks, 1, net.cfg.diff);
  net.started = true; net.picks = picks;
  startMatch(picks, { diff: net.cfg.diff, net: true, myPid: 'host' });
  for (const p of net.peers.values()) { const c = G.champs.find((x) => x.pid === p.pid); p.champId = c ? c.id : 0; NET.send(p.pid, { t: 'start', picks: net.picks, you: p.champId, diff: net.cfg.diff }); }
  lobbyBroadcast();
}
function joinRunning(p) {
  // take over a bot on the team with fewer humans
  const humans = (t) => G.champs.filter((c) => c.team === t && c.human).length;
  const team = humans(0) <= humans(1) ? 0 : 1;
  const bot = G.champs.find((c) => c.team === team && !c.human) || G.champs.find((c) => !c.human);
  if (!bot) { NET.send(p.pid, { t: 'reject', why: 'No free slot' }); NET.kick(p.pid); net.peers.delete(p.pid); return; }
  bot.human = true; bot.pid = p.pid; bot.name = p.name; bot.bot = null; p.team = bot.team; p.champId = bot.id; p.champ = bot.champ;
  const pk = net.picks.find((x) => x.team === bot.team && x.champ === bot.champ); if (pk) { pk.name = p.name; pk.human = true; pk.pid = p.pid; }
  NET.send(p.pid, { t: 'start', picks: net.picks, you: bot.id, diff: net.cfg.diff, late: true });
  fx('announce', { k: 'join', team: -1, txt: `${p.name} joined and took over ${CHAMPS[bot.champ].name}` });
}
// snapshot encoding
const KIND = { champ: 0, minion: 1, tower: 2, inhib: 3, nexus: 4, monster: 5, ward: 6 };
const KINDN = Object.keys(KIND);
const ANIM = { idle: 0, attack: 1, cast: 2, dash: 3, death: 4 }, ANIMN = Object.keys(ANIM);
const MT = ['melee', 'caster', 'cannon', 'super'].concat(Object.keys(MONSTERS));
function flagsOf(u, now) {
  let f = 0; if (u.alive) f |= 1; if (u.moving) f |= 2; if (u.stunT > 0) f |= 4; if (u.rootT > 0) f |= 8; if (u.airT > 0) f |= 16; if (u.recallT > 0) f |= 32; if (u.invisT > now) f |= 64; if (u.stasisT > 0) f |= 128; if (u.dash) f |= 256;
  if (u.empowered) f |= 1024; if (u.target && u.kind === 'monster') f |= 4096;
  if (u.buffs && u.buffs.length) { for (const b of u.buffs) { if (b.scale) f |= 8192; if (b.id === 'crimson') f |= 16384; if (b.id === 'azure') f |= 32768; if (b.burn) f |= 65536; } }
  return f;
}
function encodeUnit(u, team) {
  const now = G.t; let f = flagsOf(u, now); if (u.team === team || u.vis[team]) f |= 512;
  const a = [u.id, KIND[u.kind], u.team, r1(u.x), r1(u.z), r2(u.face), Math.round(u.hp), Math.round(u.maxHp), f, ANIM[u.anim] || 0, r2(u.animT), r2(u.animDur || 0.6)];
  if (u.kind === 'champ') a.push(u.lvl, Math.round(u.mana), Math.round(u.maxMana), r2(u.dashH || 0), r2(u.recallT), r2(u.airT), r2(u.respawnT), r2(u.deadT), Math.round(shieldOf(u)), r2(u.st.ms), r1(u.recallMax || 8), u.atkCount | 0);
  else if (u.kind === 'minion' || u.kind === 'monster') a.push(MT.indexOf(u.mtype), r2(u.deadT), u.lane | 0);
  else if (isStruct(u)) a.push(u.tier || '', u.lane == null ? -1 : u.lane, r2(u.deadT));
  else if (u.kind === 'ward') a.push(u.owner | 0);
  return a;
}
function privOf(c) {
  return { abil: c.abil.map((a) => [a.lvl, r2(a.cd)]), sums: c.sums.map((s) => [s.id, r2(s.cd)]), items: c.items.map((x) => x ? [x.id, x.n] : null), itemCd: c.itemCd.map(r2), gold: Math.floor(c.gold), xp: Math.round(c.xp), points: c.points,
    st: { ad: r1(c.st.ad), ap: r1(c.st.ap), armor: r1(c.st.armor), mr: r1(c.st.mr), as: r2(c.st.as), range: c.st.range, ms: r2(c.st.ms), crit: r2(c.st.crit), haste: c.st.haste, apen: c.st.apen, critDmg: c.st.critDmg, ls: c.st.ls, healPow: c.st.healPow },
    ward: [c.ward.charges, r1(c.ward.cdT)], buffs: c.buffs.map((b) => [b.id, r1(b.t), Math.round(b.shield || 0)]), respawnT: r1(c.respawnT), slows: c.slows.length ? Math.max(...c.slows.map((s) => s.pct)) : 0 };
}
function netHostTick(dt) {
  if (!net || net.role !== 'host') return;
  if (G.fxNetIdx == null) G.fxNetIdx = 0; net.fxBuf = net.fxBuf || [];
  for (let i = G.fxNetIdx; i < G.fx.length; i++) net.fxBuf.push(G.fx[i]); G.fxNetIdx = G.fx.length;
  net.hbT = (net.hbT || 0) + dt;
  if (net.hbT > 1) { net.hbT = 0; const now = performance.now(); for (const p of [...net.peers.values()]) if (now - (p.lastSeen || now) > 25000) { hostPeerClosed(p.pid); NET.kick(p.pid); } }
  if (!net.started) return;
  net.snapT += dt; if (net.snapT < SNAP_DT) return; net.snapT = 0;
  net.scT += SNAP_DT;
  const fxl = net.fxBuf.splice(0).map((e) => { const o = {}; for (const k in e) { const v = e[k]; if (typeof v === 'number') o[k] = Math.abs(v) > 50 ? Math.round(v) : r2(v); else if (v == null || typeof v === 'string' || typeof v === 'boolean' || Array.isArray(v)) o[k] = v; } return o; });
  const sc = net.scT > 1 ? (net.scT = 0, G.champs.map((c) => [c.id, c.lvl, c.kills, c.deaths, c.assists, c.cs, c.items.map((x) => x ? x.id : null), Math.round(c.totalGold), Math.round(c.dmgToChamps), Math.round(c.healed || 0), c.name, c.human ? 1 : 0, c.role])) : null;
  for (const p of net.peers.values()) {
    const c = G.byId.get(p.champId); if (!c) continue; const team = c.team;
    const units = []; for (const u of G.units) { if (u.kind === 'champ' || isStruct(u) || u.team === team || u.vis[team] || (!u.alive && G.t - u.deadT < 2 && u.lastVis && u.lastVis[team])) units.push(encodeUnit(u, team)); }
    const projs = G.projs.filter((x) => x.team === team || (x.target ? x.target.vis[team] || x.target.team === team : true)).map((x) => [x.id, x.vfx, r1(x.x), r1(x.z), r2(x.dx || 0), r2(x.dz || 0), x.color || 0, x.team]);
    const zones = G.zones.map((z) => [z.id, r1(z.x), r1(z.z), z.r, z.delay || 0, r2(z.t), z.dur || 0, z.color || 0, z.team, z.vfx || '']);
    const ts = G.teamStats.map((s) => [s.kills, s.towers, s.serpents, r1(s.orochiT)]);
    NET.send(p.pid, { t: 's', gt: r2(G.t), u: units, p: projs, z: zones, fx: fxl, ts, me: privOf(c), sc, over: G.over ? 1 : 0, win: G.winner });
  }
  for (const u of G.units) { if (!u.lastVis) u.lastVis = [false, false]; u.lastVis[0] = u.vis[0]; u.lastVis[1] = u.vis[1]; }
}
// ---------------------------------------------------------------- client side
async function mpJoin(code) {
  if (!NET) return mpStatus('Networking failed to load', true);
  code = NET.cleanCode(code); if (!code) return mpStatus('Type the room code first', true);
  mpStatus('Connecting to ' + code + '...');
  try {
    await NET.join(code, { msg: clientMsg, open: () => {}, close: () => clientLost('The host closed the room (or the connection dropped).'), error: () => {} });
    net = { role: 'client', code, players: [], cfg: { diff: 1 }, started: false, myPid: null, rtt: 0, pingT: 0 };
    NETS.role = 'client'; pendingJoin = null;
    net.pingTimer = setInterval(() => { if (net && net.role === 'client') NET.toHost({ t: 'ping', ts: performance.now(), rtt: net.rtt | 0 }); }, 2000);
    NET.toHost({ t: 'hello', name: settings.name, ver: VERSION, champ: selChamp, role: selRole, sums: selSums });
    renderMp();
  } catch (e) { mpStatus(String(e && e.message || e), true); }
}
function clientMsg(pid, m) {
  if (!m || typeof m !== 'object' || !net) return;
  switch (m.t) {
    case 'welcome': net.myPid = m.you; break;
    case 'reject': mpStatus(m.why || 'Rejected', true); netLeave(); break;
    case 'lobby': net.players = m.players || []; net.cfg = m.cfg || net.cfg; net.started = !!m.started; if (mode !== 'game' && $('mp').style.display !== 'none') renderMp(); break;
    case 'pong': net.rtt = performance.now() - m.ts; break;
    case 'start': clientStart(m); break;
    case 's': if (G && mode === 'game') { net.snaps = net.snaps || []; net.snaps.push(m); } break;
  }
}
function clientStart(m) {
  newGame({ picks: m.picks, diff: m.diff }); G.quiet = true; G.clientView = true;
  me = G.byId.get(m.you) || null; if (me) { me.human = true; myTeam = me.team; }
  spectate = false; net.started = true; net.snaps = [];
  enterGame();
}
function clientLost(why) {
  if (!net || net.role !== 'client') return;
  const wasGame = mode === 'game'; netLeave();
  if (wasGame) { endToMenu(); } showScreen('mp'); renderMp(); mpStatus(why, true);
}
function mkView(a) {
  const kind = KINDN[a[1]];
  const u = { id: a[0], kind, team: a[2], x: a[3], z: a[4], r: 1, alive: true, hp: a[6], maxHp: a[7], mana: 0, maxMana: 0, face: a[5], st: { ad: 0, ap: 0, armor: 0, mr: 0, as: 1, range: 2, ms: 4 }, buffs: [], slows: [], vis: [false, false], anim: 'idle', animT: 0, stunT: 0, rootT: 0, airT: 0, stasisT: 0, invisT: 0, deadT: 0 };
  if (kind === 'minion') { u.mtype = MT[a[12]]; u.r = MINIONS[u.mtype].r; }
  if (kind === 'monster') { u.mtype = MT[a[12]]; u.r = MONSTERS[u.mtype].r; }
  if (kind === 'ward') { u.r = 0.4; u.vision = 11; }
  if (kind === 'minion') u.vision = 10;
  G.units.push(u); G.byId.set(u.id, u); return u;
}
function applySnap(m) {
  const now = G.t = m.gt; const seenIds = new Set();
  for (const a of m.u) {
    let u = G.byId.get(a[0]); if (!u) u = mkView(a); seenIds.add(u.id);
    const f = a[8];
    u.px = u.x; u.pz = u.z; u.tx = a[3]; u.tz = a[4]; u.lerp = 0; if (!u.alive && (f & 1) || Math.hypot(u.tx - u.x, u.tz - u.z) > 8) { u.px = u.tx; u.pz = u.tz; }
    u.pface = u.face; u.tface = a[5];
    const wasAlive = u.alive; u.alive = !!(f & 1); u.hp = a[6]; u.maxHp = a[7]; u.moving = !!(f & 2);
    u.stunT = f & 4 ? 1 : 0; u.rootT = f & 8 ? 1 : 0; u.recallT = f & 32 ? 1 : 0; u.invisT = f & 64 ? now + 1 : 0; u.stasisT = f & 128 ? 1 : 0; u.empowered = !!(f & 1024);
    u.target = f & 4096 ? true : null;
    u.buffs = []; if (f & 8192) u.buffs.push({ id: 'dragon', scale: 1.25 }); if (f & 16384) u.buffs.push({ id: 'crimson' }); if (f & 32768) u.buffs.push({ id: 'azure' }); if (f & 65536) u.buffs.push({ id: 'burn', burn: true });
    const vis = !!(f & 512); u.vis[0] = u.vis[1] = false; u.vis[u.team < 2 ? u.team : 0] = u.team < 2; u.vis[myTeam] = vis || u.team === myTeam;
    const an = ANIMN[a[9]] || 'idle'; if (an !== u.anim || a[10] < u.animT) { u.anim = an; } u.animT = a[10]; u.animDur = a[11];
    if (u.kind === 'champ') {
      u.lvl = a[12]; u.mana = a[13]; u.maxMana = a[14]; u.dashH = a[15]; u.recallT = a[16]; u.airT = a[17]; u.respawnT = a[18]; u.deadT = a[19]; u.shieldV = a[20]; u.st.ms = a[21]; u.recallMax = a[22]; u.atkCount = a[23];
      if (u !== me) u.buffs = u.buffs.concat([]);
    } else if (u.kind === 'minion' || u.kind === 'monster') { u.deadT = a[13]; u.lane = a[14]; }
    else if (isStruct(u)) { u.deadT = a[14]; }
    if (wasAlive && !u.alive && !u.deadT) u.deadT = now;
  }
  // units we no longer get: out of vision (hide) or gone (drop after a while)
  for (const u of G.units) {
    if (seenIds.has(u.id)) { u.missT = 0; continue; }
    if (u.kind === 'champ' || isStruct(u)) continue;
    u.vis[myTeam] = false; u.missT = (u.missT || 0) + SNAP_DT;
  }
  G.units = G.units.filter((u) => { if (u.kind !== 'champ' && !isStruct(u) && u.missT > 4) { G.byId.delete(u.id); return false; } return true; });
  // projectiles and zones
  const pm = new Map(G.projs.map((p) => [p.id, p]));
  G.projs = m.p.map((a) => { const o = pm.get(a[0]) || { id: a[0], x: a[2], z: a[3] }; o.px = o.x; o.pz = o.z; o.tx = a[2]; o.tz = a[3]; o.lerp = 0; o.vfx = a[1]; o.dx = a[4]; o.dz = a[5]; o.color = a[6]; o.team = a[7]; return o; });
  G.zones = m.z.map((a) => ({ id: a[0], x: a[1], z: a[2], r: a[3], delay: a[4], t: a[5], dur: a[6], color: a[7], team: a[8], vfx: a[9] }));
  for (const e of m.fx) G.fx.push(e);
  for (let t = 0; t < 2; t++) { const s = m.ts[t], T = G.teamStats[t]; T.kills = s[0]; T.towers = s[1]; T.serpents = s[2]; T.orochiT = s[3]; }
  if (me && m.me) {
    const p = m.me; p.abil.forEach((a, i) => { me.abil[i].lvl = a[0]; me.abil[i].cd = a[1]; }); p.sums.forEach((s, i) => { me.sums[i].id = s[0]; me.sums[i].cd = s[1]; });
    me.items = p.items.map((x) => x ? { id: x[0], n: x[1] } : null); me.itemCd = p.itemCd; me.gold = p.gold; me.xp = p.xp; me.points = p.points; Object.assign(me.st, p.st); me.ward.charges = p.ward[0]; me.ward.cdT = p.ward[1];
    me.buffs = p.buffs.map((b) => ({ id: b[0], t: b[1], shield: b[2], scale: b[0] === 'dragon' ? 1.25 : 0 })); me.respawnT = p.respawnT; me.slows = p.slows ? [{ pct: p.slows, t: 1 }] : [];
    me.shieldV = 0;
  }
  if (m.sc) for (const a of m.sc) { const c = G.byId.get(a[0]); if (!c) continue; c.lvl = a[1]; c.kills = a[2]; c.deaths = a[3]; c.assists = a[4]; c.cs = a[5]; if (c !== me) c.items = a[6].map((id) => id ? { id, n: 1 } : null); c.totalGold = a[7]; c.dmgToChamps = a[8]; c.healed = a[9]; c.name = a[10]; c.human = !!a[11]; c.role = a[12]; }
  if (m.over && !G.over) { G.over = true; G.winner = m.win; G.endT = m.gt; }
}
function netClientFrame(dt) {
  if (!net) return;
  net.pingT += dt; if (net.pingT > 1) { net.pingT = 0; NET.toHost({ t: 'ping', ts: performance.now(), rtt: net.rtt | 0 }); }
  if (net.snaps && net.snaps.length) { const list = net.snaps.splice(0); for (const s of list) applySnap(s); }
  const k = dt / SNAP_DT;
  for (const u of G.units) { if (u.tx == null) continue; u.lerp = Math.min(1, (u.lerp || 0) + k); u.x = u.px + (u.tx - u.px) * u.lerp; u.z = u.pz + (u.tz - u.pz) * u.lerp; if (u.tface != null) { u.face = turnTo(u.face, u.tface, dt * 12); } if (u.animT != null) u.animT += dt; }
  for (const p of G.projs) { if (p.tx == null) continue; p.lerp = Math.min(1, (p.lerp || 0) + k); p.x = p.px + (p.tx - p.px) * p.lerp; p.z = p.pz + (p.tz - p.pz) * p.lerp; }
  for (const z of G.zones) z.t += dt;
  G.t += dt;
}
function netSendCmd(cmd) { if (NET && net && net.role === 'client') NET.toHost({ t: 'cmd', c: cmd }); }
function netLeave() {
  if (net && net.role === 'host') NET.broadcast({ t: 'lobby', players: [], cfg: net.cfg, started: false, closed: true });
  if (net && net.pingTimer) clearInterval(net.pingTimer);
  try { NET && NET.leave(); } catch (e) { /* ignore */ }
  net = null; NETS.role = null;
}
// test hooks
if (DEBUG && window.__hgg) { Object.assign(window.__hgg, { mpHost, mpJoin, mpStart, mpSetTeam, netPick }); Object.defineProperty(window.__hgg, 'netState', { get() { return net; } }); }
