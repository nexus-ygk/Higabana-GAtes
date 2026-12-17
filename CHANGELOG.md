# Changelog

## v1.0.0 (2026-12-17)
First release.
### Added
- **5v5 MOBA** in the browser: three lanes, river, jungle, two bases. Outer, inner and seal-stone towers in each lane, three seal stones (inhibitors), two shrine towers and the Heart Shrine (nexus) per team, with the usual order of protection. Seal stones grow back after 4 minutes.
- **Camera and controls:** angled top-down camera with edge and arrow-key panning, Space to center, Y to lock, mouse-wheel zoom. Right-click to move or attack with A* pathfinding, A-move, S stop, QWER with hold-to-aim indicators (line, circle, cone, dash, target), Ctrl+QWER to level, D/F spells, 1-6 item actives, T ward, B recall, P shop, Tab scoreboard, minimap (left-click camera, right-click move).
- **Seven original champions** with a passive and four abilities each (R from level 6): Tetsuo (tank), Kagerou (mage), Yumiko (marksman), Kuro (assassin), Hotaru (support), Ryuga (fighter), Shiro (jungler). Code-built models with idle, walk, attack, cast and death animation, their own effects and sounds.
- **Six spells:** Flash, Mend, Ember, Smite, Haste, Barrier.
- **Shop** with 27 items (basic, boots and components, completed), recipes that use up owned components, selling for 70%, recommended build per champion, item actives (Healing Potion, Spirit Mirror, Lotus Censer, Gale Fan).
- **Minion waves** every 30 s (melee, caster, cannon, stone golem when a seal stone is down), tower targeting with champion-aggro and damage ramp, last-hit gold, passive gold, shared XP, levels 1-18 with skill points.
- **Jungle:** four small camps and two buff camps per side, Mizuchi (river serpent, stacking team buff) and Orochi (late boss, team buff), respawn timers, leashing.
- **Fog of war** with vision from champions, minions, towers and wards; brush that hides units.
- **Bots** on Easy, Normal and Hard with positions (top, jungle, mid, bottom, support): last hits, trades, tower safety, backing, shopping, jungle clears and ganks, roams, objective calls, grouping and pushing, teamfights.
- **Champion select** with live 3D preview, abilities, position and spell choice. **End screen** with K/D/A, CS, gold, damage to champions and healing.
- Death timers, respawn, kill and assist gold, first kill bonus, shutdown gold, original streak and multi-kill announcements.
- **Sound:** all WebAudio synthesis (attacks per champion, every ability, towers, minions, structures, announcements, menu music) with Master, Effects and Music volume.
- **Spectator mode** ("Watch a bot match") with 1x / 2x / 4x / 8x speed.
- **Online play** (peer-to-peer, PeerJS, same approach as Higanbana Strike v3): room code and `?join=CODE` link, host-authoritative, humans replace bots, mid-match join takes over a bot, a bot takes over when someone leaves.
### Known limits
- Vision ignores walls. No client-side prediction online. Soft unit collision. Not tested across real networks or on real hardware for frame rate.
