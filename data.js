// Higanbana Gates v1.0: game data. Champions (stats, passives, abilities), items, summoner spells, jungle monsters, constants.
// All names here are original. Distances are world units (the map is 200 x 200), times are seconds.
'use strict';
const VERSION = '1.0.0';
const TEAM_NAMES = ['Azure', 'Crimson'];
const TEAM_COL = [0x3b8cff, 0xff3b4c];
const TEAM_CSS = ['#4a9bff', '#ff4a5a'];
const START_GOLD = 500;
const MAX_LVL = 18;
const XP_NEED = (l) => 180 + 100 * l; // xp from level l to l+1
const lv = (L, a) => a[Math.max(0, Math.min(a.length - 1, L - 1))];
const bonusAd = (c) => c.st.ad - c.baseAd;

// ---------------------------------------------------------------- champions
// each ability: type line | circle | unit | self | dash | cone ; ai tells bots how to use it
const CHAMPS = {
  tetsuo: {
    name: 'Tetsuo', title: 'The Iron Gate', role: 'Tank', color: 0x7f8c9a, accent: 0x2a4a7a, atk: 'club', ranged: false,
    base: { hp: 690, hpg: 105, mana: 300, manag: 40, ad: 62, adg: 3.6, as: 0.63, asg: 0.02, armor: 38, armorg: 4.6, mr: 32, mrg: 2.1, range: 2.3, ms: 4.5, hpr: 2.0, mpr: 1.4, r: 1.0 },
    passive: { name: 'Bulwark', desc: '+10% armor and magic resist, doubled below 40% health.' },
    build: ['iron_geta', 'bastion_plate', 'shrine_mantle', 'oni_cleaver', 'spirit_mirror', 'lotus_censer'],
    skillOrder: [0, 2, 1, 0, 0, 3, 0, 2, 0, 2, 3, 2, 2, 1, 1, 3, 1, 1],
    abil: [
      { name: 'Shield Bash', type: 'dash', range: 7, width: 1.6, cd: [11, 10, 9, 8, 7], cost: [50, 55, 60, 65, 70], ai: 'engage',
        desc: (L, c) => `Charge forward. The first enemy hit takes ${dmgStr(50 + 35 * L, c, 0, 0.4)} + 4% of your max health as magic damage and is stunned for 1 s.`,
        cast(c, t, L) {
          let done = false;
          dash(c, t.x, t.z, 22, { maxRange: 7, hitW: 1.6, hit(u) {
            if (done) return; done = true; dmg(c, u, 50 + 35 * L + 0.4 * c.st.ap + 0.04 * c.maxHp, 'magic', { ability: true }); stun(u, 1, c);
            fx('burst', { x: u.x, z: u.z, r: 2, color: 0xd0d8e8 }); snd('bash', u); c.dashT = 0;
          } });
          snd('charge', c);
        } },
      { name: 'Iron Roar', type: 'self', range: 0, radius: 5, cd: [14, 13, 12, 11, 10], cost: [60, 60, 60, 60, 60], ai: 'defend',
        desc: (L) => `Roar: take ${25 + 5 * L}% less damage for 3 s. Nearby enemies take ${40 + 30 * L} + 3% of your max health magic damage and are slowed by 30% for 2 s.`,
        cast(c, t, L) {
          addBuff(c, { id: 'roar', dur: 3, dr: 0.25 + 0.05 * L });
          for (const u of enemiesIn(c, c.x, c.z, 5)) { dmg(c, u, 40 + 30 * L + 0.03 * c.maxHp, 'magic', { ability: true }); slow(u, 0.3, 2); }
          fx('ring', { x: c.x, z: c.z, r: 5, color: 0xb8c8ff, dur: 0.5 }); snd('roar', c);
        } },
      { name: 'Quake Stomp', type: 'self', range: 0, radius: 4.5, cd: [9, 8.5, 8, 7.5, 7], cost: [40, 45, 50, 55, 60], ai: 'dmg',
        desc: (L, c) => `Stomp the ground: ${dmgStr(70 + 40 * L, c, 0, 0.5)} magic damage around you and a 40% slow for 1.5 s.`,
        cast(c, t, L) {
          for (const u of enemiesIn(c, c.x, c.z, 4.5)) { dmg(c, u, 70 + 40 * L + 0.5 * c.st.ap, 'magic', { ability: true }); slow(u, 0.4, 1.5); }
          fx('quake', { x: c.x, z: c.z, r: 4.5, color: 0x9a8060 }); snd('stomp', c);
        } },
      { name: 'Mountain Fall', type: 'circle', range: 12, radius: 5, cd: [120, 100, 80], cost: [100, 100, 100], ai: 'engage', ult: true,
        desc: (L, c) => `Leap to a spot and crash down: ${dmgStr([200, 300, 400][L - 1], c, 0, 0.8)} + 6% of your max health magic damage, knocks enemies up for 1.25 s.`,
        cast(c, t, L) {
          dash(c, t.x, t.z, 18, { maxRange: 12, arc: 5, ignoreWalls: true, onEnd() {
            for (const u of enemiesIn(c, c.x, c.z, 5)) { dmg(c, u, [200, 300, 400][L - 1] + 0.8 * c.st.ap + 0.06 * c.maxHp, 'magic', { ability: true }); knockup(u, 1.25, c); }
            fx('quake', { x: c.x, z: c.z, r: 5, color: 0x7d93c8 }); fx('shake', { x: c.x, z: c.z, k: 0.8 }); snd('slam', c);
          } });
          snd('leap', c);
        } }
    ]
  },
  kagerou: {
    name: 'Kagerou', title: 'Fox of the Heat Haze', role: 'Mage', color: 0xf2ece0, accent: 0xff8a2a, atk: 'orb', ranged: true, projCol: 0xff9a3a,
    base: { hp: 560, hpg: 92, mana: 460, manag: 32, ad: 52, adg: 3.0, as: 0.64, asg: 0.016, armor: 24, armorg: 4.2, mr: 30, mrg: 1.3, range: 7.3, ms: 4.45, hpr: 1.4, mpr: 2.2, r: 0.8 },
    passive: { name: 'Foxfire', desc: 'Every 3rd ability hit on enemy champions burns them for 30 + 10 per level (+25% AP) extra magic damage and gives you 20% move speed for 1.5 s.' },
    build: ['mage_zori', 'sage_lantern', 'storm_scroll', 'spirit_mirror', 'blasting', 'shrine_mantle'],
    skillOrder: [0, 2, 1, 0, 0, 3, 0, 1, 0, 1, 3, 1, 1, 2, 2, 3, 2, 2],
    abil: [
      { name: 'Spirit Orb', type: 'line', range: 11, width: 1.1, cd: [6, 5.5, 5, 4.5, 4], cost: [55, 60, 65, 70, 75], ai: 'dmg', speed: 22,
        desc: (L, c) => `Throw a fox-fire orb that passes through enemies: ${dmgStr(80 + 40 * L, c, 0, 0.7)} magic damage to each.`,
        cast(c, t, L) { proj(c, { tx: t.x, tz: t.z, speed: 22, range: 11, w: 1.1, pierce: true, vfx: 'foxorb', color: 0xff9a3a, hit(u) { dmg(c, u, 80 + 40 * L + 0.7 * c.st.ap, 'magic', { ability: true }); } }); snd('orb', c); } },
      { name: 'Wisp Bloom', type: 'circle', range: 10, radius: 3.2, cd: [8, 7.5, 7, 6.5, 6], cost: [70, 75, 80, 85, 90], ai: 'dmg',
        desc: (L, c) => `After 0.6 s, wisps burst at a spot: ${dmgStr(70 + 45 * L, c, 0, 0.6)} magic damage and a 25% slow for 1 s.`,
        cast(c, t, L) { zone(c, { x: t.x, z: t.z, r: 3.2, delay: 0.6, vfx: 'wisp', color: 0xffb060, hit(u) { dmg(c, u, 70 + 45 * L + 0.6 * c.st.ap, 'magic', { ability: true }); slow(u, 0.25, 1); } }); snd('wisp', c); } },
      { name: 'Charm Lantern', type: 'line', range: 10, width: 0.9, cd: [13, 12, 11, 10, 9], cost: [70, 70, 70, 70, 70], ai: 'cc', speed: 18,
        desc: (L, c) => `Fling a paper lantern. The first enemy hit takes ${dmgStr(60 + 35 * L, c, 0, 0.5)} magic damage and is rooted for ${(1.2 + 0.1 * L).toFixed(1)} s.`,
        cast(c, t, L) { proj(c, { tx: t.x, tz: t.z, speed: 18, range: 10, w: 0.9, vfx: 'lantern', color: 0xffd070, hit(u) { dmg(c, u, 60 + 35 * L + 0.5 * c.st.ap, 'magic', { ability: true }); root(u, 1.2 + 0.1 * L, c); } }); snd('throw', c); } },
      { name: 'Nine-Tail Blaze', type: 'circle', range: 8, radius: 4.5, cd: [100, 85, 70], cost: [100, 100, 100], ai: 'dmg', ult: true,
        desc: (L, c) => `Blink to a spot and erupt in fox fire: ${dmgStr([180, 280, 380][L - 1], c, 0, 0.8)} magic damage to enemies around you.`,
        cast(c, t, L) {
          fx('burst', { x: c.x, z: c.z, r: 1.5, color: 0xff8a2a }); blink(c, t.x, t.z, 8);
          zone(c, { x: c.x, z: c.z, r: 4.5, delay: 0.25, vfx: 'blaze', color: 0xff6a1a, hit(u) { dmg(c, u, [180, 280, 380][L - 1] + 0.8 * c.st.ap, 'magic', { ability: true }); } });
          snd('blaze', c);
        } }
    ]
  },
  yumiko: {
    name: 'Yumiko', title: 'Longbow of the Shrine Road', role: 'Marksman', color: 0xf4f0e6, accent: 0x2b2f4a, atk: 'bow', ranged: true, projCol: 0xe8e0c8,
    base: { hp: 600, hpg: 96, mana: 340, manag: 36, ad: 61, adg: 3.1, as: 0.66, asg: 0.03, armor: 26, armorg: 4.2, mr: 30, mrg: 1.3, range: 7.9, ms: 4.4, hpr: 1.5, mpr: 1.5, r: 0.8 },
    passive: { name: 'Steady Draw', desc: 'Every 4th basic attack deals 60% more damage and slows the target by 20% for 1 s.' },
    build: ['swift_sandals', 'crimson_edge', 'moonfang', 'blood_petal', 'gale_fan', 'night_blade'],
    skillOrder: [0, 1, 2, 0, 0, 3, 0, 1, 0, 1, 3, 1, 1, 2, 2, 3, 2, 2],
    abil: [
      { name: 'Piercing Arrow', type: 'line', range: 12, width: 0.8, cd: [8, 7, 6, 5, 4], cost: [40, 45, 50, 55, 60], ai: 'dmg', speed: 32,
        desc: (L, c) => `Loose an arrow that pierces every enemy in a line: ${dmgStr(40 + 35 * L, c, 1.1, 0)} physical damage.`,
        cast(c, t, L) { proj(c, { tx: t.x, tz: t.z, speed: 32, range: 12, w: 0.8, pierce: true, vfx: 'arrow', color: 0xfff0c0, hit(u) { dmg(c, u, 40 + 35 * L + 1.1 * c.st.ad, 'phys', { ability: true }); } }); snd('bowbig', c); } },
      { name: 'Arrow Fan', type: 'cone', range: 8, angle: 50, cd: [12, 11, 10, 9, 8], cost: [60, 60, 60, 60, 60], ai: 'dmg',
        desc: (L, c) => `Fire a fan of arrows: ${dmgStr(50 + 30 * L, c, 0.6, 0)} physical damage in a cone and a 30% slow for 1.5 s.`,
        cast(c, t, L) { for (const u of coneHit(c, t.x, t.z, 8, 50)) { dmg(c, u, 50 + 30 * L + 0.6 * c.st.ad, 'phys', { ability: true }); slow(u, 0.3, 1.5); } fx('fan', { x: c.x, z: c.z, tx: t.x, tz: t.z, r: 8, a: 50, color: 0xfff0c0 }); snd('volley', c); } },
      { name: 'Wind Step', type: 'dash', range: 4.5, cd: [14, 13, 12, 11, 10], cost: [30, 30, 30, 30, 30], ai: 'escape',
        desc: (L) => `Dash a short way. Your next attack within 3 s deals ${20 + 15 * L} bonus physical damage and comes out right away.`,
        cast(c, t, L) { dash(c, t.x, t.z, 24, { maxRange: 4.5 }); addBuff(c, { id: 'windstep', dur: 3, onHitBonus: 20 + 15 * L }); c.atkT = 0; snd('dash', c); } },
      { name: 'Crimson Comet', type: 'line', range: 70, width: 1.4, cd: [100, 85, 70], cost: [100, 100, 100], ai: 'cc', speed: 26, ult: true, global: true,
        desc: (L, c) => `Shoot a burning arrow across the map. The first enemy champion hit takes ${dmgStr([200, 300, 400][L - 1], c, 0.9, 0)} physical damage and is stunned for 1 to 2.5 s (longer the farther it flew).`,
        cast(c, t, L) {
          const sx = c.x, sz = c.z;
          proj(c, { tx: t.x, tz: t.z, speed: 26, range: 70, w: 1.4, champsOnly: true, vfx: 'comet', color: 0xff3020, hit(u) { const d = Math.hypot(u.x - sx, u.z - sz); dmg(c, u, [200, 300, 400][L - 1] + 0.9 * c.st.ad, 'phys', { ability: true }); stun(u, 1 + Math.min(1.5, d / 30), c); fx('burst', { x: u.x, z: u.z, r: 3, color: 0xff4020 }); snd('boom', u); } });
          snd('comet', c);
        } }
    ]
  },
  kuro: {
    name: 'Kuro', title: 'Shadow of the Lily Gate', role: 'Assassin', color: 0x22222a, accent: 0xc0202a, atk: 'kunai', ranged: false,
    base: { hp: 610, hpg: 100, mana: 320, manag: 40, ad: 66, adg: 3.6, as: 0.66, asg: 0.025, armor: 30, armorg: 4.4, mr: 32, mrg: 2.0, range: 2.2, ms: 4.65, hpr: 1.8, mpr: 1.6, r: 0.8 },
    passive: { name: 'Ambush', desc: 'While hidden (in brush or Smoke Veil) your next attack deals 50% more damage.' },
    build: ['iron_geta', 'oni_cleaver', 'night_blade', 'blood_petal', 'crimson_edge', 'bastion_plate'],
    skillOrder: [0, 2, 1, 0, 0, 3, 0, 2, 0, 2, 3, 2, 2, 1, 1, 3, 1, 1],
    abil: [
      { name: 'Kunai Throw', type: 'unit', range: 7.5, cd: [6, 5.5, 5, 4.5, 4], cost: [40, 45, 50, 55, 60], ai: 'dmg',
        desc: (L, c) => `Throw a kunai at an enemy: ${dmgStr(70 + 40 * L, c, 0.9, 0, true)} physical damage. A kill refunds half the cooldown and the mana.`,
        cast(c, t, L) { const u = t.unit; proj(c, { target: u, speed: 28, vfx: 'kunai', color: 0xd0d0d8, hit(v) { dmg(c, v, 70 + 40 * L + 0.9 * bonusAd(c), 'phys', { ability: true }); if (!v.alive) { c.abil[0].cd *= 0.5; c.mana = Math.min(c.maxMana, c.mana + lv(L, [40, 45, 50, 55, 60])); } } }); snd('throw', c); } },
      { name: 'Smoke Veil', type: 'self', range: 0, cd: [20, 19, 18, 17, 16], cost: [60, 60, 60, 60, 60], ai: 'escape',
        desc: (L) => `Vanish in smoke: invisible to enemies for ${(1.5 + 0.25 * L).toFixed(2)} s (enemies right next to you can still see you) and 30% faster. Ready an Ambush.`,
        cast(c, t, L) { addBuff(c, { id: 'veil', dur: 1.5 + 0.25 * L, invis: true, msPct: 0.3 }); c.ambush = true; fx('smoke', { x: c.x, z: c.z, r: 2.5 }); snd('smoke', c); } },
      { name: 'Shadow Dash', type: 'dash', range: 6, width: 1.4, cd: [12, 11, 10, 9, 8], cost: [50, 50, 50, 50, 50], ai: 'engage',
        desc: (L, c) => `Dash through enemies: ${dmgStr(50 + 30 * L, c, 0.6, 0, true)} physical damage to each one you pass.`,
        cast(c, t, L) { dash(c, t.x, t.z, 26, { maxRange: 6, hitW: 1.4, hit(u) { dmg(c, u, 50 + 30 * L + 0.6 * bonusAd(c), 'phys', { ability: true }); fx('slash', { x: u.x, z: u.z, color: 0xff3040 }); } }); fx('trail', { x: c.x, z: c.z, color: 0x301020 }); snd('dash', c); } },
      { name: 'Death Mark', type: 'unit', range: 6, cd: [90, 75, 60], cost: [100, 100, 100], ai: 'execute', ult: true, champsOnly: true,
        desc: (L, c) => `Blink behind an enemy champion and strike: ${dmgStr([120, 200, 280][L - 1], c, 1.0, 0, true)} + 25% of their missing health as physical damage.`,
        cast(c, t, L) {
          const u = t.unit; const a = Math.atan2(u.x - c.x, u.z - c.z);
          fx('smoke', { x: c.x, z: c.z, r: 1.5 }); blink(c, u.x + Math.sin(a) * 1.4, u.z + Math.cos(a) * 1.4, 20); c.face = a + Math.PI;
          dmg(c, u, [120, 200, 280][L - 1] + bonusAd(c) + 0.25 * (u.maxHp - u.hp), 'phys', { ability: true });
          fx('mark', { x: u.x, z: u.z, color: 0xff1020 }); snd('mark', u);
        } }
    ]
  },
  hotaru: {
    name: 'Hotaru', title: 'Firefly Shrine Maiden', role: 'Support', color: 0xffffff, accent: 0xd8202a, atk: 'staff', ranged: true, projCol: 0xc8ff70,
    base: { hp: 570, hpg: 92, mana: 420, manag: 40, ad: 50, adg: 3.0, as: 0.62, asg: 0.016, armor: 26, armorg: 4.2, mr: 30, mrg: 1.3, range: 7.0, ms: 4.45, hpr: 1.6, mpr: 2.2, r: 0.8 },
    passive: { name: 'Lantern Light', desc: 'Your heals and shields are 25% stronger on allies below 40% health.' },
    build: ['mage_zori', 'lotus_censer', 'shrine_mantle', 'sage_lantern', 'spirit_mirror', 'bastion_plate'],
    skillOrder: [1, 0, 2, 1, 1, 3, 1, 2, 1, 2, 3, 2, 2, 0, 0, 3, 0, 0],
    abil: [
      { name: 'Firefly Bind', type: 'line', range: 10, width: 1.1, cd: [12, 11, 10, 9, 8], cost: [60, 65, 70, 75, 80], ai: 'cc', speed: 20,
        desc: (L, c) => `Send a swarm of fireflies. The first enemy hit takes ${dmgStr(60 + 40 * L, c, 0, 0.5)} magic damage and is rooted for 1.3 s.`,
        cast(c, t, L) { proj(c, { tx: t.x, tz: t.z, speed: 20, range: 10, w: 1.1, vfx: 'fireflies', color: 0xc8ff70, hit(u) { dmg(c, u, 60 + 40 * L + 0.5 * c.st.ap, 'magic', { ability: true }); root(u, 1.3, c); } }); snd('swarm', c); } },
      { name: 'Prayer Bloom', type: 'unit', range: 8, ally: true, cd: [10, 9.5, 9, 8.5, 8], cost: [60, 70, 80, 90, 100], ai: 'heal',
        desc: (L, c) => `Heal an ally (or yourself) for ${dmgStr(70 + 30 * L, c, 0, 0.4)}. If you heal someone else you heal for half as much.`,
        cast(c, t, L) { const u = t.unit || c; const a = 70 + 30 * L + 0.4 * c.st.ap; heal(c, u, a); if (u !== c) heal(c, c, a * 0.5); fx('heal', { x: u.x, z: u.z }); snd('heal', u); } },
      { name: 'Paper Ward', type: 'unit', range: 8, ally: true, cd: [14, 13, 12, 11, 10], cost: [50, 55, 60, 65, 70], ai: 'shield',
        desc: (L, c) => `Shield an ally (or yourself) for ${dmgStr(60 + 35 * L, c, 0, 0.5)} for 2.5 s; they move 20% faster while it lasts.`,
        cast(c, t, L) { const u = t.unit || c; addBuff(u, { id: 'paperward', dur: 2.5, shield: healPower(c, u, 60 + 35 * L + 0.5 * c.st.ap), msPct: 0.2 }); fx('shieldfx', { x: u.x, z: u.z, id: u.id }); snd('shield', u); } },
      { name: 'Sanctuary', type: 'self', range: 0, radius: 7, cd: [110, 95, 80], cost: [100, 100, 100], ai: 'teamheal', ult: true,
        desc: (L, c) => `Ring the shrine bell: allies near you heal ${dmgStr([150, 225, 300][L - 1], c, 0, 0.5)}; enemies take ${[100, 150, 200][L - 1]} (+40% AP) magic damage and are slowed by 40% for 2 s.`,
        cast(c, t, L) {
          for (const u of alliesIn(c, c.x, c.z, 7, true)) heal(c, u, [150, 225, 300][L - 1] + 0.5 * c.st.ap);
          for (const u of enemiesIn(c, c.x, c.z, 7)) { dmg(c, u, [100, 150, 200][L - 1] + 0.4 * c.st.ap, 'magic', { ability: true }); slow(u, 0.4, 2); }
          fx('sanct', { x: c.x, z: c.z, r: 7 }); snd('bell', c);
        } }
    ]
  },
  ryuga: {
    name: 'Ryuga', title: 'Dragon-Blooded Blade', role: 'Fighter', color: 0xa02020, accent: 0xe0b040, atk: 'katana', ranged: false,
    base: { hp: 660, hpg: 106, mana: 300, manag: 40, ad: 66, adg: 3.6, as: 0.65, asg: 0.025, armor: 34, armorg: 4.5, mr: 32, mrg: 2.1, range: 2.4, ms: 4.55, hpr: 2.0, mpr: 1.5, r: 0.9 },
    passive: { name: 'Dragon Blood', desc: 'Hitting champions and monsters gives a stack of +3% attack damage (up to 5, 4 s). At 5 stacks your attacks heal 2% of your max health.' },
    build: ['iron_geta', 'oni_cleaver', 'blood_petal', 'bastion_plate', 'shrine_mantle', 'night_blade'],
    skillOrder: [0, 2, 1, 0, 0, 3, 0, 2, 0, 2, 3, 2, 2, 1, 1, 3, 1, 1],
    abil: [
      { name: 'Rising Slash', type: 'self', range: 0, radius: 3.6, cd: [7, 6.5, 6, 5.5, 5], cost: [30, 35, 40, 45, 50], ai: 'dmg',
        desc: (L, c) => `Spin your blade: ${dmgStr(60 + 35 * L, c, 0.7, 0)} physical damage around you. Heal 30% of the damage dealt to champions (10% on others).`,
        cast(c, t, L) { for (const u of enemiesIn(c, c.x, c.z, 3.6)) { const d = dmg(c, u, 60 + 35 * L + 0.7 * c.st.ad, 'phys', { ability: true }); heal(c, c, d * (u.kind === 'champ' ? 0.3 : 0.1)); } fx('spin', { x: c.x, z: c.z, r: 3.6, color: 0xffc040 }); snd('swish', c); } },
      { name: 'Iron Will', type: 'self', range: 0, cd: [16, 15, 14, 13, 12], cost: [50, 50, 50, 50, 50], ai: 'defend',
        desc: (L) => `Gain a ${60 + 35 * L} (+12% bonus health) shield and 30% attack speed for 3 s.`,
        cast(c, t, L) { addBuff(c, { id: 'ironwill', dur: 3, shield: 60 + 35 * L + 0.12 * (c.maxHp - c.baseHp), asPct: 0.3 }); fx('shieldfx', { x: c.x, z: c.z, id: c.id }); snd('shield', c); } },
      { name: 'Lunge', type: 'dash', range: 5.5, width: 1.4, cd: [12, 11, 10, 9, 8], cost: [40, 40, 40, 40, 40], ai: 'engage',
        desc: (L, c) => `Lunge forward: ${dmgStr(50 + 30 * L, c, 0.6, 0)} physical damage and a 30% slow (1.5 s) to enemies you pass.`,
        cast(c, t, L) { dash(c, t.x, t.z, 24, { maxRange: 5.5, hitW: 1.4, hit(u) { dmg(c, u, 50 + 30 * L + 0.6 * c.st.ad, 'phys', { ability: true }); slow(u, 0.3, 1.5); fx('slash', { x: u.x, z: u.z, color: 0xffc040 }); } }); snd('dash', c); } },
      { name: 'Dragon Ascension', type: 'self', range: 0, cd: [110, 95, 80], cost: [0, 0, 0], ai: 'fight', ult: true,
        desc: (L) => `Take dragon form for 8 s: +${[30, 45, 60][L - 1]} attack damage, +${[200, 350, 500][L - 1]} max health (healed), and your attacks also hit enemies near the target for 50%.`,
        cast(c, t, L) { addBuff(c, { id: 'dragon', dur: 8, st: { ad: [30, 45, 60][L - 1], hp: [200, 350, 500][L - 1] }, splash: 0.5, scale: 1.25 }); recalc(c); heal(c, c, [200, 350, 500][L - 1]); fx('flame', { x: c.x, z: c.z, r: 3 }); snd('dragonroar', c); } }
    ]
  },
  shiro: {
    name: 'Shiro', title: 'Moonlit Wolf Ronin', role: 'Jungler', color: 0xd8dce4, accent: 0x4a5a8a, atk: 'spear', ranged: false,
    base: { hp: 640, hpg: 100, mana: 300, manag: 40, ad: 64, adg: 3.5, as: 0.66, asg: 0.026, armor: 32, armorg: 4.3, mr: 32, mrg: 2.0, range: 2.6, ms: 4.6, hpr: 1.9, mpr: 1.5, r: 0.9 },
    passive: { name: 'Moon Hunter', desc: 'Deal 25% more damage to monsters. Killing a monster heals 8% of your max health.' },
    build: ['iron_geta', 'oni_cleaver', 'blood_petal', 'bastion_plate', 'night_blade', 'shrine_mantle'],
    skillOrder: [0, 2, 1, 0, 0, 3, 0, 2, 0, 2, 3, 2, 2, 1, 1, 3, 1, 1],
    abil: [
      { name: 'Crescent Sweep', type: 'cone', range: 4.2, angle: 110, cd: [6, 5.5, 5, 4.5, 4], cost: [35, 35, 35, 35, 35], ai: 'dmg',
        desc: (L, c) => `Sweep your naginata in an arc: ${dmgStr(70 + 35 * L, c, 0.8, 0)} physical damage.`,
        cast(c, t, L) { for (const u of coneHit(c, t.x, t.z, 4.2, 110)) dmg(c, u, 70 + 35 * L + 0.8 * c.st.ad, 'phys', { ability: true }); fx('arc', { x: c.x, z: c.z, tx: t.x, tz: t.z, r: 4.2, a: 110, color: 0xc8d8ff }); snd('swish', c); } },
      { name: 'Howl', type: 'self', range: 0, radius: 7, cd: [16, 15, 14, 13, 12], cost: [40, 40, 40, 40, 40], ai: 'fight',
        desc: (L) => `Howl: +${30 + 5 * L}% attack speed and +15% move speed for 4 s. Nearby allied champions get half.`,
        cast(c, t, L) { addBuff(c, { id: 'howl', dur: 4, asPct: 0.3 + 0.05 * L, msPct: 0.15 }); for (const u of alliesIn(c, c.x, c.z, 7, true)) if (u !== c) addBuff(u, { id: 'howl', dur: 4, asPct: (0.3 + 0.05 * L) / 2, msPct: 0.075 }); fx('ring', { x: c.x, z: c.z, r: 7, color: 0xc8d8ff, dur: 0.6 }); snd('howl', c); } },
      { name: 'Pounce', type: 'unit', range: 6.5, cd: [13, 12, 11, 10, 9], cost: [50, 50, 50, 50, 50], ai: 'engage',
        desc: (L, c) => `Leap at an enemy: ${dmgStr(60 + 30 * L, c, 0.5, 0, true)} physical damage and a 0.6 s stun.`,
        cast(c, t, L) { const u = t.unit; dash(c, u.x, u.z, 26, { maxRange: 7.5, stopShort: u.r + c.r, onEnd() { if (u.alive) { dmg(c, u, 60 + 30 * L + 0.5 * bonusAd(c), 'phys', { ability: true }); stun(u, 0.6, c); fx('slash', { x: u.x, z: u.z, color: 0xc8d8ff }); } } }); snd('leap', c); } },
      { name: 'Spirit Pack', type: 'self', range: 0, radius: 5, cd: [100, 85, 70], cost: [100, 100, 100], ai: 'fight', ult: true,
        desc: (L, c) => `Spirit wolves circle you for 4 s, biting every enemy within 5 for ${[30, 45, 60][L - 1]} (+15% bonus AD) physical damage every 0.5 s and slowing them by 20%.`,
        cast(c, t, L) { zone(c, { follow: c, r: 5, delay: 0, dur: 4, tick: 0.5, vfx: 'wolves', color: 0xb8c8ff, hit(u) { dmg(c, u, [30, 45, 60][L - 1] + 0.15 * bonusAd(c), 'phys', { ability: true }); slow(u, 0.2, 0.6); } }); snd('howl', c); } }
    ]
  }
};
const CHAMP_IDS = Object.keys(CHAMPS);
function dmgStr(b, c, adR, apR, bonus) {
  let s = String(Math.round(b));
  if (adR) s += ` (+${Math.round(adR * 100)}% ${bonus ? 'bonus ' : ''}AD${c ? ' = ' + Math.round(b + adR * (bonus ? bonusAd(c) : c.st.ad)) : ''})`;
  if (apR) s += ` (+${Math.round(apR * 100)}% AP${c ? ' = ' + Math.round(b + apR * c.st.ap) : ''})`;
  return s;
}

// ---------------------------------------------------------------- items
// stats: ad ap armor mr hp mana as(+fraction) crit ms(flat units) msPct haste ls hpr mpr apen critDmg healPow
const ITEMS = {
  long_sword: { name: 'Long Sword', cost: 350, st: { ad: 10 }, tier: 1 },
  tome: { name: 'Amplifying Tome', cost: 400, st: { ap: 20 }, tier: 1 },
  cloth: { name: 'Cloth Armor', cost: 300, st: { armor: 15 }, tier: 1 },
  cloak: { name: 'Null Cloak', cost: 450, st: { mr: 25 }, tier: 1 },
  ruby: { name: 'Ruby Crystal', cost: 400, st: { hp: 150 }, tier: 1 },
  sapphire: { name: 'Sapphire Crystal', cost: 300, st: { mana: 250 }, tier: 1 },
  dagger: { name: 'Swift Dagger', cost: 300, st: { as: 0.12 }, tier: 1 },
  sash: { name: 'Silk Sash', cost: 600, st: { crit: 0.15 }, tier: 1 },
  boots: { name: 'Straw Sandals', cost: 300, st: { ms: 0.35 }, tier: 1, boots: true },
  potion: { name: 'Healing Potion', cost: 50, st: {}, tier: 0, consumable: true, active: { cd: 1, desc: 'Drink: heal 120 over 12 s.' } },
  pickaxe: { name: 'Iron Pick', cost: 875, st: { ad: 25 }, tier: 2 },
  blasting: { name: 'Blasting Wand', cost: 850, st: { ap: 40 }, tier: 2 },
  swift_sandals: { name: 'Swift Sandals', cost: 1100, st: { ms: 0.6, as: 0.35 }, from: ['boots', 'dagger', 'dagger'], tier: 2, boots: true },
  iron_geta: { name: 'Iron Geta', cost: 1100, st: { ms: 0.6, armor: 25 }, from: ['boots', 'cloth'], tier: 2, boots: true },
  mage_zori: { name: "Sage's Zori", cost: 1100, st: { ms: 0.6, ap: 20, haste: 10 }, from: ['boots', 'tome'], tier: 2, boots: true },
  oni_cleaver: { name: 'Oni Cleaver', cost: 3100, st: { ad: 45, hp: 350, haste: 20 }, from: ['long_sword', 'ruby', 'pickaxe'], tier: 3 },
  crimson_edge: { name: 'Crimson Edge', cost: 3400, st: { ad: 65, crit: 0.25, critDmg: 0.4 }, from: ['pickaxe', 'sash', 'long_sword'], tier: 3 },
  moonfang: { name: 'Moonfang Bow', cost: 2900, st: { as: 0.4, crit: 0.25, msPct: 0.07 }, from: ['dagger', 'sash', 'dagger'], tier: 3 },
  blood_petal: { name: 'Blood Petal', cost: 3000, st: { ad: 50, ls: 0.16 }, from: ['pickaxe', 'long_sword'], tier: 3 },
  night_blade: { name: 'Night Blade', cost: 2900, st: { ad: 55, apen: 18, haste: 10 }, from: ['pickaxe', 'long_sword'], tier: 3 },
  gale_fan: { name: 'Gale Fan', cost: 2600, st: { as: 0.3, crit: 0.2, msPct: 0.05 }, from: ['dagger', 'sash'], tier: 3, active: { cd: 45, desc: 'Gust: dash 5 toward the cursor.' } },
  sage_lantern: { name: "Sage's Lantern", cost: 2800, st: { ap: 70, mana: 400, haste: 20 }, from: ['tome', 'sapphire', 'blasting'], tier: 3 },
  storm_scroll: { name: 'Storm Scroll', cost: 3600, st: { ap: 130 }, from: ['blasting', 'tome', 'tome'], tier: 3 },
  spirit_mirror: { name: 'Spirit Mirror', cost: 2900, st: { ap: 65, armor: 45 }, from: ['tome', 'cloth', 'blasting'], tier: 3, active: { cd: 120, desc: 'Stasis: become invulnerable and untargetable for 2 s (you cannot act).' } },
  lotus_censer: { name: 'Lotus Censer', cost: 2300, st: { ap: 40, haste: 20, mana: 200, healPow: 0.12 }, from: ['tome', 'sapphire'], tier: 3, active: { cd: 90, desc: 'Bloom: shield yourself and allies within 7 for 120 + 10 per level for 2.5 s.' } },
  bastion_plate: { name: 'Bastion Plate', cost: 2800, st: { armor: 70, hp: 350 }, from: ['cloth', 'ruby', 'cloth'], tier: 3 },
  shrine_mantle: { name: 'Shrine Mantle', cost: 2700, st: { mr: 60, hp: 400, hpr: 3 }, from: ['cloak', 'ruby'], tier: 3 }
};
const ITEM_IDS = Object.keys(ITEMS);
const STAT_NAMES = { ad: 'Attack Damage', ap: 'Ability Power', armor: 'Armor', mr: 'Magic Resist', hp: 'Health', mana: 'Mana', as: 'Attack Speed', crit: 'Crit Chance', ms: 'Move Speed', msPct: 'Move Speed', haste: 'Ability Haste', ls: 'Life Steal', hpr: 'Health Regen', apen: 'Armor Pen', critDmg: 'Crit Damage', healPow: 'Heal & Shield Power' };
function statStr(k, v) {
  if (k === 'as' || k === 'crit' || k === 'ls' || k === 'msPct' || k === 'critDmg' || k === 'healPow') return `+${Math.round(v * 100)}% ${STAT_NAMES[k]}`;
  if (k === 'ms') return `+${Math.round(v * 75)} ${STAT_NAMES[k]}`;
  if (k === 'hpr') return `+${v}/s ${STAT_NAMES[k]}`;
  return `+${v} ${STAT_NAMES[k]}`;
}

// ---------------------------------------------------------------- summoner spells (D / F)
const SUMMS = {
  flash: { name: 'Flash', cd: 240, desc: 'Teleport a short distance toward the cursor.', col: '#ffe680' },
  heal: { name: 'Mend', cd: 200, desc: 'Heal yourself and the most hurt nearby ally champion for 90 + 15 per level and gain 30% move speed for 1 s.', col: '#7cff9a' },
  ignite: { name: 'Ember', cd: 180, desc: 'Burn an enemy champion for 70 + 20 per level true damage over 5 s and cut their healing by 40%.', col: '#ff7a30' },
  smite: { name: 'Smite', cd: 45, desc: 'Deal 600 + 30 per level true damage to a monster or minion (enemy champions: 80 + 8 per level).', col: '#e8c050' },
  ghost: { name: 'Haste', cd: 200, desc: '+40% move speed for 8 s.', col: '#80c8ff' },
  barrier: { name: 'Barrier', cd: 180, desc: 'Shield yourself for 115 + 20 per level for 2.5 s.', col: '#f0f0ff' }
};
const SUMM_IDS = Object.keys(SUMMS);

// ---------------------------------------------------------------- minions and structures
const MINIONS = {
  melee: { hp: 480, ad: 13, as: 1.25, range: 2.0, armor: 0, mr: 0, ms: 4.3, gold: 21, xp: 60, r: 0.6, hpGrow: 12, adGrow: 1.0 },
  caster: { hp: 290, ad: 23, as: 0.67, range: 7.0, armor: 0, mr: 0, ms: 4.3, gold: 14, xp: 30, r: 0.55, hpGrow: 8, adGrow: 1.5, ranged: true },
  cannon: { hp: 900, ad: 40, as: 0.67, range: 8.2, armor: 10, mr: 10, ms: 4.3, gold: 60, xp: 90, r: 0.9, hpGrow: 30, adGrow: 2.5, ranged: true },
  super: { hp: 1600, ad: 110, as: 0.85, range: 2.4, armor: 30, mr: 30, ms: 4.4, gold: 60, xp: 97, r: 1.0, hpGrow: 50, adGrow: 4 }
};
const STRUCT = {
  outer: { hp: 3500, armor: 45, mr: 45, dmg: 160, range: 9.5 },
  inner: { hp: 3800, armor: 50, mr: 50, dmg: 175, range: 9.5 },
  inhib: { hp: 4000, armor: 55, mr: 55, dmg: 185, range: 9.5 },
  nexus: { hp: 3000, armor: 55, mr: 55, dmg: 190, range: 9.5 },
  inhibitor: { hp: 3200, armor: 20, mr: 20 },
  core: { hp: 5500, armor: 20, mr: 20 }
};

// ---------------------------------------------------------------- jungle
// monster types: stats + look; camps place them. Buff: applied to the killer (red/blue) or the killer's team (epic).
const MONSTERS = {
  kappa: { name: 'Kappa', hp: 1700, ad: 70, as: 0.6, range: 2.4, armor: 10, mr: 10, r: 1.4, gold: 80, xp: 150 },
  kodama: { name: 'Azure Kodama', hp: 2100, ad: 60, as: 0.5, range: 6, armor: 15, mr: 15, r: 1.5, gold: 100, xp: 180, ranged: true },
  tanuki: { name: 'Tanuki', hp: 1100, ad: 40, as: 0.7, range: 2.0, armor: 5, mr: 5, r: 1.1, gold: 55, xp: 95 },
  tanuki_s: { name: 'Tanuki Cub', hp: 380, ad: 16, as: 0.7, range: 1.8, armor: 0, mr: 0, r: 0.6, gold: 15, xp: 25 },
  karasu: { name: 'Great Karasu', hp: 1000, ad: 34, as: 0.8, range: 2.2, armor: 10, mr: 10, r: 1.0, gold: 50, xp: 80 },
  karasu_s: { name: 'Karasu', hp: 300, ad: 12, as: 0.9, range: 1.8, armor: 0, mr: 0, r: 0.5, gold: 10, xp: 20 },
  oni: { name: 'Crimson Oni', hp: 2100, ad: 75, as: 0.6, range: 2.6, armor: 20, mr: 10, r: 1.5, gold: 100, xp: 180 },
  boar: { name: 'Stone Boar', hp: 1300, ad: 55, as: 0.6, range: 2.2, armor: 25, mr: 5, r: 1.2, gold: 70, xp: 110 },
  mizuchi: { name: 'Mizuchi, River Serpent', hp: 4200, ad: 110, as: 0.5, range: 5.5, armor: 25, mr: 25, r: 2.6, gold: 25, xp: 300, epic: true, ranged: true },
  orochi: { name: 'Orochi, Eight-Fold Terror', hp: 9500, ad: 170, as: 0.55, range: 6.5, armor: 60, mr: 60, r: 3.6, gold: 50, xp: 500, epic: true, ranged: true }
};
// blue side positions (team 0); red side is the point mirror (200 - x, 200 - z). Epic camps sit on the river.
const CAMPS = [
  { id: 'kappa', mons: [['kappa', 0, 0]], x: 32, z: 88, respawn: 135, first: 60 },
  { id: 'kodama', mons: [['kodama', 0, 0]], x: 44, z: 106, respawn: 240, first: 60, buff: 'azure' },
  { id: 'tanuki', mons: [['tanuki', 0, 0], ['tanuki_s', 1.6, 1.4], ['tanuki_s', -1.6, 1.4]], x: 60, z: 94, respawn: 135, first: 60 },
  { id: 'karasu', mons: [['karasu', 0, 0], ['karasu_s', 1.4, 1.2], ['karasu_s', -1.4, 1.2], ['karasu_s', 0, 2]], x: 96, z: 132, respawn: 135, first: 60 },
  { id: 'oni', mons: [['oni', 0, 0]], x: 104, z: 152, respawn: 240, first: 60, buff: 'crimson' },
  { id: 'boar', mons: [['boar', 0, 0], ['boar', 2, 1]], x: 120, z: 164, respawn: 135, first: 60 }
];
const EPIC_CAMPS = [
  { id: 'mizuchi', mons: [['mizuchi', 0, 0]], x: 136, z: 136, respawn: 300, first: 300, epic: 'serpent' },
  { id: 'orochi', mons: [['orochi', 0, 0]], x: 64, z: 64, respawn: 360, first: 1200, epic: 'orochi' }
];
const BUFFS = {
  azure: { name: 'Azure Kodama blessing', dur: 120, desc: '+15 ability haste, +1% max mana per second' },
  crimson: { name: 'Crimson Oni blessing', dur: 120, desc: 'attacks burn and slow, +1% max health per second' },
  serpent: { name: 'River Serpent blessing', desc: 'team: +6% attack damage and ability power (stacks)' },
  orochi: { name: 'Orochi blessing', dur: 180, desc: 'team: +40 AD and AP, faster recall, stronger minions nearby' }
};
// killstreak texts (original)
const STREAK_TXT = { 3: 'is on a Blossoming Streak', 4: 'is Unbroken', 5: 'is a Crimson Storm', 6: 'is Untouchable', 7: 'is a Living Legend', 8: 'walks the Higanbana Path' };
const MULTI_TXT = { 2: 'Twin Strike!', 3: 'Triple Cut!', 4: 'Quad Slash!', 5: 'Five Blossoms!' };
