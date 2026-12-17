// Higanbana Gates v1.0: synthesized sound (WebAudio only, no audio files).
// Buses: effects, music and UI feed master -> compressor -> speakers. World sounds are panned left/right by where they happen
// relative to the camera and get quieter with distance. Exposes window.HGGAudio.
(function () {
'use strict';
let AC = null, master = null, sfx = null, music = null, ui = null, NB = null;
const vol = { master: 0.7, sfx: 1, music: 0.5 };
function init() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return true; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    const comp = AC.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    master = AC.createGain(); master.connect(comp); comp.connect(AC.destination);
    sfx = AC.createGain(); sfx.connect(master); music = AC.createGain(); music.connect(master); ui = AC.createGain(); ui.connect(master);
    NB = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const d = NB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    applyVol(); return true;
  } catch (e) { AC = null; return false; }
}
function applyVol() { if (!AC) return; master.gain.value = vol.master; sfx.gain.value = vol.sfx * 0.9; music.gain.value = vol.music * 0.7; ui.gain.value = 0.8; }
function setVolumes(m, s, mu) { vol.master = m; vol.sfx = s; vol.music = mu; applyVol(); }
function setListener() { /* panning is computed by the game from the camera */ }
function out(pan, g, bus) { const gn = AC.createGain(); gn.gain.value = g; if (AC.createStereoPanner && pan) { const p = AC.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); gn.connect(p); p.connect(bus || sfx); } else gn.connect(bus || sfx); return gn; }
function env(g, t, peak, a, d) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function nz(o, t, dur, type, f, q, peak, a, f2) { const s = AC.createBufferSource(); s.buffer = NB; const fl = AC.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur); fl.Q.value = q; const g = AC.createGain(); env(g, t, peak, a || 0.003, dur); s.connect(fl); fl.connect(g); g.connect(o); s.start(t, Math.random() * 1.5); s.stop(t + dur + (a || 0.003) + 0.05); }
function osc(o, t, type, f0, f1, dur, peak, a) { const x = AC.createOscillator(); x.type = type; x.frequency.setValueAtTime(f0, t); if (f1 && f1 !== f0) x.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur); const g = AC.createGain(); env(g, t, peak, a || 0.004, dur); x.connect(g); g.connect(o); x.start(t); x.stop(t + dur + (a || 0.004) + 0.05); }
const rv = (x, k) => x * (1 + (Math.random() - 0.5) * k);
const SCALE = [146.83, 155.56, 196.0, 220.0, 233.08, 293.66, 311.13, 392.0, 440.0, 466.16, 587.33, 622.25, 784];
function pluck(o, t, f, g, dur) { osc(o, t, 'triangle', f, f * 0.998, dur || 1.2, g, 0.004); osc(o, t, 'sine', f * 2, f * 2, (dur || 1.2) * 0.5, g * 0.35, 0.004); nz(o, t, 0.03, 'bandpass', f * 4, 3, g * 0.4, 0.001); }
function bell(o, t, f, g, dur) { [1, 2.76, 5.4, 8.93].forEach((m, i) => osc(o, t, 'sine', f * m, f * m * 0.999, dur * (1 - i * 0.2), g / (1 + i * 1.5), 0.002)); }
// ---------------------------------------------------------------- sound bank
const S = {
  // basic attacks
  aa_tetsuo: (o, t) => { nz(o, t, 0.14, 'lowpass', 500, 0.8, 1.1, 0.005); osc(o, t, 'sine', 120, 50, 0.18, 0.9); nz(o, t, 0.05, 'bandpass', 1800, 2, 0.4); },
  aa_kagerou: (o, t) => { nz(o, t, 0.18, 'bandpass', 900, 1.2, 0.4, 0.02, 2600); osc(o, t, 'sine', rv(880, 0.1), 1320, 0.15, 0.18); },
  aa_yumiko: (o, t) => { osc(o, t, 'triangle', rv(240, 0.05), 180, 0.12, 0.5); nz(o, t, 0.12, 'highpass', 2500, 1, 0.35, 0.005, 6000); },
  aa_kuro: (o, t) => { nz(o, t, 0.06, 'highpass', 3500, 1.5, 0.7, 0.002); nz(o, t + 0.08, 0.06, 'highpass', 4200, 1.5, 0.6, 0.002); },
  aa_hotaru: (o, t) => { osc(o, t, 'sine', rv(1200, 0.05), 1250, 0.25, 0.2); osc(o, t + 0.03, 'sine', 1800, 1800, 0.2, 0.12); },
  aa_ryuga: (o, t) => { nz(o, t, 0.12, 'bandpass', 1500, 2, 0.8, 0.005, 4500); osc(o, t + 0.05, 'sine', 2400, 2300, 0.25, 0.08); },
  aa_shiro: (o, t) => { nz(o, t, 0.16, 'bandpass', 700, 1.2, 0.8, 0.01, 2200); osc(o, t + 0.1, 'sine', 160, 90, 0.08, 0.4); },
  aa_m: (o, t) => { nz(o, t, 0.05, 'bandpass', rv(2400, 0.3), 3, 0.35); osc(o, t, 'square', rv(900, 0.2), 700, 0.03, 0.04); },
  aa_r: (o, t) => { osc(o, t, 'sine', rv(800, 0.15), 380, 0.12, 0.18); },
  tower: (o, t) => { osc(o, t, 'sawtooth', 260, 70, 0.35, 0.35); nz(o, t, 0.3, 'bandpass', 1200, 1, 0.6, 0.005, 300); osc(o, t, 'sine', 90, 40, 0.4, 0.7); },
  mdeath: (o, t) => { nz(o, t, 0.15, 'lowpass', 900, 0.7, 0.4); osc(o, t, 'triangle', rv(500, 0.2), 200, 0.15, 0.12); },
  champdeath: (o, t) => { bell(o, t, 110, 0.5, 2.2); nz(o, t, 0.4, 'lowpass', 400, 0.7, 0.4); },
  // abilities
  bash: (o, t) => { nz(o, t, 0.12, 'lowpass', 700, 1, 1.2); osc(o, t, 'square', 180, 60, 0.15, 0.3); nz(o, t, 0.06, 'bandpass', 3000, 3, 0.5); },
  charge: (o, t) => { nz(o, t, 0.4, 'bandpass', 300, 1, 0.6, 0.05, 1200); },
  roar: (o, t) => { osc(o, t, 'sawtooth', 110, 70, 0.8, 0.45, 0.05); osc(o, t, 'sawtooth', 113, 72, 0.8, 0.35, 0.05); nz(o, t, 0.7, 'lowpass', 600, 1, 0.5, 0.05); },
  stomp: (o, t) => { osc(o, t, 'sine', 80, 30, 0.6, 1.2); nz(o, t, 0.5, 'lowpass', 400, 0.7, 1.0, 0.005, 120); },
  leap: (o, t) => { nz(o, t, 0.35, 'bandpass', 400, 1, 0.6, 0.05, 2000); },
  slam: (o, t) => { osc(o, t, 'sine', 70, 25, 1.0, 1.4); nz(o, t, 0.9, 'lowpass', 500, 0.7, 1.3, 0.005, 100); for (let i = 0; i < 6; i++) nz(o, t + 0.1 + Math.random() * 0.4, 0.04, 'highpass', 2500, 1, 0.15); },
  orb: (o, t) => { nz(o, t, 0.35, 'bandpass', 600, 1, 0.6, 0.02, 2400); osc(o, t, 'sine', 660, 990, 0.3, 0.15); },
  wisp: (o, t) => { for (let i = 0; i < 5; i++) osc(o, t + i * 0.06, 'sine', SCALE[7 + i % 5] * 2, 0, 0.3, 0.1); },
  throw: (o, t) => { nz(o, t, 0.18, 'bandpass', 1200, 1.5, 0.5, 0.01, 3500); },
  blaze: (o, t) => { nz(o, t, 1.0, 'lowpass', 1400, 0.7, 1.2, 0.02, 300); osc(o, t, 'sawtooth', 160, 60, 0.8, 0.35); for (let i = 0; i < 10; i++) nz(o, t + Math.random() * 0.7, 0.03, 'highpass', 3000, 1, 0.2); },
  bowbig: (o, t) => { osc(o, t, 'triangle', 200, 140, 0.2, 0.7); nz(o, t, 0.2, 'highpass', 2000, 1, 0.5, 0.005, 7000); },
  volley: (o, t) => { for (let i = 0; i < 5; i++) { osc(o, t + i * 0.025, 'triangle', rv(230, 0.1), 170, 0.1, 0.25); nz(o, t + i * 0.025, 0.1, 'highpass', 3000, 1, 0.2); } },
  dash: (o, t) => { nz(o, t, 0.25, 'bandpass', 500, 1, 0.6, 0.02, 3000); },
  comet: (o, t) => { osc(o, t, 'sine', 400, 1600, 0.6, 0.3); nz(o, t, 0.8, 'bandpass', 800, 1, 0.6, 0.05, 3000); },
  boom: (o, t) => { osc(o, t, 'sine', 90, 30, 0.7, 1.1); nz(o, t, 0.6, 'lowpass', 900, 0.7, 1.0, 0.005, 150); },
  smoke: (o, t) => { nz(o, t, 0.7, 'highpass', 1500, 0.7, 0.5, 0.05, 600); },
  mark: (o, t) => { nz(o, t, 0.1, 'highpass', 3000, 2, 0.9); osc(o, t, 'sine', 70, 40, 0.6, 0.8); osc(o, t + 0.05, 'sawtooth', 1600, 400, 0.3, 0.15); },
  swarm: (o, t) => { for (let i = 0; i < 4; i++) osc(o, t + i * 0.03, 'sine', rv(1800, 0.2), rv(2400, 0.2), 0.4, 0.06); nz(o, t, 0.4, 'bandpass', 2500, 4, 0.2); },
  heal: (o, t) => { [5, 7, 8, 10].forEach((n, i) => osc(o, t + i * 0.06, 'sine', SCALE[n] * 2, 0, 0.5, 0.12)); },
  shield: (o, t) => { [1, 1.5, 2].forEach((m) => osc(o, t, 'sine', 700 * m, 720 * m, 0.6, 0.1)); nz(o, t, 0.3, 'highpass', 5000, 1, 0.15); },
  bell: (o, t) => { bell(o, t, 196, 0.7, 3.0); bell(o, t + 0.01, 294, 0.25, 2.0); },
  swish: (o, t) => { nz(o, t, 0.3, 'bandpass', 800, 1.5, 0.8, 0.02, 4000); osc(o, t + 0.2, 'sine', 2600, 2500, 0.3, 0.06); },
  dragonroar: (o, t) => { osc(o, t, 'sawtooth', 90, 140, 0.5, 0.5, 0.05); osc(o, t + 0.5, 'sawtooth', 140, 60, 0.7, 0.5); nz(o, t, 1.2, 'lowpass', 800, 1, 0.8, 0.1, 200); },
  howl: (o, t) => { const x = AC.createOscillator(); x.type = 'sine'; x.frequency.setValueAtTime(380, t); x.frequency.linearRampToValueAtTime(720, t + 0.35); x.frequency.linearRampToValueAtTime(620, t + 1.2); x.frequency.linearRampToValueAtTime(450, t + 1.6); const lfo = AC.createOscillator(); lfo.frequency.value = 6; const lg = AC.createGain(); lg.gain.value = 12; lfo.connect(lg); lg.connect(x.frequency); const g = AC.createGain(); env(g, t, 0.3, 0.2, 1.4); x.connect(g); g.connect(o); x.start(t); lfo.start(t); x.stop(t + 1.8); lfo.stop(t + 1.8); },
  // spells and items
  flash: (o, t) => { nz(o, t, 0.15, 'highpass', 4000, 1, 0.6); osc(o, t, 'sine', 1500, 3000, 0.15, 0.2); },
  ignite: (o, t) => { nz(o, t, 0.6, 'lowpass', 1500, 0.7, 0.6, 0.02, 400); for (let i = 0; i < 6; i++) nz(o, t + Math.random() * 0.5, 0.02, 'highpass', 3000, 1, 0.2); },
  smite: (o, t) => { nz(o, t, 0.05, 'highpass', 2000, 1, 1.2); nz(o, t + 0.03, 0.8, 'lowpass', 800, 0.7, 1.0, 0.01, 150); osc(o, t, 'sine', 80, 35, 0.7, 0.9); },
  ghost: (o, t) => { nz(o, t, 0.4, 'bandpass', 600, 1, 0.5, 0.05, 2500); osc(o, t, 'sine', 500, 900, 0.3, 0.1); },
  potion: (o, t) => { for (let i = 0; i < 3; i++) osc(o, t + i * 0.12, 'sine', rv(300, 0.2), 500, 0.08, 0.25); },
  stasis: (o, t) => { [1, 1.26, 1.5, 2].forEach((m, i) => osc(o, t + i * 0.02, 'sine', 880 * m, 880 * m, 1.6, 0.1)); },
  ward: (o, t) => { osc(o, t, 'sine', 600, 900, 0.1, 0.2); nz(o, t, 0.05, 'bandpass', 2000, 2, 0.2); },
  recall: (o, t) => { for (let i = 0; i < 8; i++) osc(o, t + i * 0.12, 'sine', SCALE[i % 8 + 3] * 2, 0, 0.5, 0.06); },
  recalldone: (o, t) => { nz(o, t, 0.5, 'bandpass', 500, 1, 0.5, 0.02, 3000); osc(o, t, 'sine', 300, 1200, 0.4, 0.15); },
  collapse: (o, t) => { osc(o, t, 'sine', 60, 25, 2.0, 1.2); nz(o, t, 2.0, 'lowpass', 600, 0.6, 1.2, 0.02, 100); for (let i = 0; i < 14; i++) nz(o, t + Math.random() * 1.5, 0.05, 'bandpass', 800 + Math.random() * 2000, 1, 0.3); },
  nexusdeath: (o, t) => { osc(o, t, 'sine', 50, 20, 3.5, 1.4); nz(o, t, 3.5, 'lowpass', 700, 0.6, 1.4, 0.02, 80); bell(o, t + 0.2, 98, 0.5, 4); },
  epicdeath: (o, t) => { osc(o, t, 'sawtooth', 140, 40, 1.4, 0.5, 0.05); nz(o, t, 1.5, 'lowpass', 600, 0.7, 1.0, 0.05, 100); },
  // UI
  gold: (o, t) => { osc(o, t, 'sine', 1760, 1760, 0.08, 0.12); osc(o, t + 0.05, 'sine', 2640, 2640, 0.12, 0.1); },
  levelup: (o, t) => { [3, 5, 7, 8, 10].forEach((n, i) => pluck(o, t + i * 0.07, SCALE[n] * 2, 0.14, 1.2)); },
  buy: (o, t) => { osc(o, t, 'sine', 900, 1300, 0.06, 0.18); nz(o, t, 0.05, 'bandpass', 4000, 2, 0.2); osc(o, t + 0.07, 'sine', 1760, 1760, 0.1, 0.1); },
  deny: (o, t) => { osc(o, t, 'square', 220, 180, 0.08, 0.06); },
  kill: (o, t) => { osc(o, t, 'sine', 660, 660, 0.12, 0.2); osc(o, t + 0.07, 'sine', 990, 990, 0.25, 0.18); osc(o, t, 'sine', 110, 55, 0.2, 0.3); },
  death: (o, t) => { [7, 5, 3, 1].forEach((n, i) => pluck(o, t + i * 0.14, SCALE[n], 0.2, 1.4)); }
};
// play a named sound. pan -1..1, v 0..1 (distance falloff done by the caller)
function play(name, pan, v) {
  if (!AC || AC.state !== 'running') return; const f = S[name]; if (!f) return;
  const isUi = name === 'gold' || name === 'levelup' || name === 'buy' || name === 'deny' || name === 'kill' || name === 'death';
  const o = out(isUi ? 0 : pan || 0, v == null ? 1 : v, isUi ? ui : sfx); f(o, AC.currentTime + 0.003);
}
function click() { if (!AC) return; const t = AC.currentTime; osc(ui, t, 'sine', 1500, 1300, 0.03, 0.12); nz(ui, t, 0.012, 'highpass', 4500, 1, 0.12); }
function announce(cls, kind) {
  if (!AC) return; const t = AC.currentTime + 0.02;
  if (kind === 'win') return;
  const notes = cls === 'good' ? [5, 7, 8] : cls === 'bad' ? [7, 6, 3] : [4, 7, 9];
  notes.forEach((n, i) => pluck(music, t + i * 0.1, SCALE[n] * (kind === 'multi' || kind === 'ace' ? 2 : 1), 0.18, 1.0));
  if (kind === 'fb' || kind === 'shutdown' || kind === 'ace' || kind === 'epic') bell(music, t, 147, 0.25, 2.2);
  if (kind === 'tower' || kind === 'inhib') osc(music, t, 'sine', cls === 'good' ? 220 : 110, 0, 1.0, 0.15);
}
function gameStart() { if (!AC) return; const t = AC.currentTime + 0.05; bell(music, t, 196, 0.4, 3); [0, 3, 5, 7].forEach((n, i) => pluck(music, t + 0.4 + i * 0.15, SCALE[n], 0.18, 1.6)); }
function matchEnd(win) { if (!AC) return; const t = AC.currentTime + 0.05; (win ? [0, 3, 5, 7, 8, 10, 12] : [9, 8, 6, 4, 2, 1, 0]).forEach((n, i) => pluck(music, t + i * 0.16, SCALE[n], 0.26, 1.8)); bell(music, t, win ? 196 : 98, 0.4, 4); }
let menuOn = false, menuTimer = 0, drone = null;
function menuMusic(on) {
  if (!AC || on === menuOn) return; menuOn = on; clearTimeout(menuTimer);
  if (on) {
    const g = AC.createGain(); g.gain.setValueAtTime(0.0001, AC.currentTime); g.gain.linearRampToValueAtTime(0.05, AC.currentTime + 3); g.connect(music);
    const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 360; lp.connect(g);
    const o1 = AC.createOscillator(), o2 = AC.createOscillator(); o1.type = o2.type = 'sawtooth'; o1.frequency.value = 73.42; o2.frequency.value = 73.9; o1.connect(lp); o2.connect(lp); o1.start(); o2.start();
    drone = { g, o1, o2 };
    const next = () => { if (!menuOn) return; const t = AC.currentTime; pluck(music, t, SCALE[Math.floor(Math.random() * 11)], 0.07 + Math.random() * 0.05, 2.2); if (Math.random() < 0.3) pluck(music, t + 0.18, SCALE[Math.floor(Math.random() * 6) + 4], 0.05, 1.8); menuTimer = setTimeout(next, 1100 + Math.random() * 1700); };
    menuTimer = setTimeout(next, 600);
  } else if (drone) { const d = drone; drone = null; const t = AC.currentTime; d.g.gain.cancelScheduledValues(t); d.g.gain.setValueAtTime(d.g.gain.value, t); d.g.gain.linearRampToValueAtTime(0.0001, t + 0.8); d.o1.stop(t + 0.9); d.o2.stop(t + 0.9); }
}
window.HGGAudio = { init, get ctx() { return AC; }, setVolumes, setListener, play, click, announce, gameStart, matchEnd, menuMusic, names: Object.keys(S) };
})();
