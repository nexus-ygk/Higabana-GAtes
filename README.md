# Higanbana Gates

**Play it online: https://nexus-ygk.github.io/higanbana-gates/** (once GitHub Pages is turned on for this repo)

Higanbana Gates: a 5v5 browser MOBA by w8eyzzz. Three lanes, a river and jungle, gate towers, seal stones and a Heart Shrine to destroy. Seven original champions, bots on Easy, Normal or Hard, and peer-to-peer online play with friends.

All champions, names, items, art and sound in this game are original. It plays like the classic lane-pushing MOBAs but uses none of their names, characters or assets.

## Play / download
- **Online:** open the link above in Chrome, Edge or Firefox (needs WebGL).
- **Offline copy:** go to [Releases](https://github.com/nexus-ygk/higanbana-gates/releases), download **higanbana-gates-site-vX.Y.Z.zip** (or Source code zip) from the latest release, unzip it and serve the folder (for example `python3 -m http.server`, then open http://localhost:8000). The first load needs internet once for three.js from unpkg.

Plain static files: `index.html`, `audio.js`, `net.js`, `data.js`, `map.js`, `sim.js`, `ai.js`, `models.js`, `game.js`, `netgame.js` (three.js r159 from unpkg, no build step; PeerJS 1.5.4 from unpkg is loaded only when you go online). All art and sound are procedural: code-built models, canvas textures and icons, WebAudio synthesis. There are no image or audio files. Changes per version are in [CHANGELOG.md](CHANGELOG.md).

## How to win
Destroy the enemy **Heart Shrine** (nexus). Each lane has an outer and an inner gate tower, then a tower in front of the **seal stone** (inhibitor). Towers have to fall in that order. Once a seal stone is broken, the two shrine towers can be hit, and after both are down the Heart Shrine can be hit. A broken seal stone grows back after 4 minutes; while it is down, the other team sends a stone golem (super minion) down that lane with every wave.

## Controls
| Key | Action |
|---|---|
| Right-click | Move, or attack the enemy under the cursor |
| A, then left-click | Attack-move (attacks the nearest enemy on the way) |
| S | Stop |
| Q W E R | Abilities. Hold the key to aim (range and shape are drawn on the ground), let go to cast. Self abilities cast right away. R is the ultimate (from level 6) |
| Ctrl + Q/W/E/R | Spend a skill point (or click the + above the icon) |
| D / F | Spells |
| 1 - 6 | Use the active of the item in that slot |
| T | Place a ward |
| B | Recall to your fountain (8 s, stops if you move, cast or take damage) |
| P | Shop (works at your fountain or while dead) |
| Tab (hold) | Scoreboard |
| Space (hold) / Y | Center the camera on your champion / lock it |
| Arrow keys, mouse at the screen edge | Move the camera. Mouse wheel zooms |
| Minimap | Left-click moves the camera, right-click moves your champion |
| Esc | Menu (pauses when playing offline) |

## Champions
| Champion | Role | Kit |
|---|---|---|
| Tetsuo, The Iron Gate | Tank (melee) | Passive Bulwark (more armor and magic resist, doubled below 40% health). Q Shield Bash (charge, stun the first enemy), W Iron Roar (damage reduction, slow around him), E Quake Stomp (area damage and slow), R Mountain Fall (leap to a spot, knock enemies up) |
| Kagerou, Fox of the Heat Haze | Mage (ranged) | Passive Foxfire (every 3rd ability hit burns and speeds her up). Q Spirit Orb (piercing orb), W Wisp Bloom (delayed blast, slow), E Charm Lantern (root), R Nine-Tail Blaze (blink and erupt) |
| Yumiko, Longbow of the Shrine Road | Marksman (ranged) | Passive Steady Draw (every 4th attack hits harder and slows). Q Piercing Arrow, W Arrow Fan (cone, slow), E Wind Step (dash, empowered next attack), R Crimson Comet (map-wide arrow that stuns longer the farther it flies) |
| Kuro, Shadow of the Lily Gate | Assassin (melee) | Passive Ambush (attack from brush or stealth for +50%). Q Kunai Throw (refunds on kill), W Smoke Veil (invisible, faster), E Shadow Dash (dash through enemies), R Death Mark (blink behind a champion, damage based on missing health) |
| Hotaru, Firefly Shrine Maiden | Support (ranged) | Passive Lantern Light (stronger heals and shields on low allies). Q Firefly Bind (root), W Prayer Bloom (heal), E Paper Ward (shield and speed), R Sanctuary (heal allies, slow and hurt enemies around her) |
| Ryuga, Dragon-Blooded Blade | Fighter (melee) | Passive Dragon Blood (stacking attack damage, healing at 5 stacks). Q Rising Slash (spin, heals), W Iron Will (shield, attack speed), E Lunge (dash, slow), R Dragon Ascension (bigger, stronger, splash attacks for 8 s) |
| Shiro, Moonlit Wolf Ronin | Jungler (melee) | Passive Moon Hunter (more damage to monsters, heals on monster kills). Q Crescent Sweep (arc), W Howl (attack and move speed, shared with allies), E Pounce (leap and stun), R Spirit Pack (wolves bite everything near him for 4 s) |

Every champion has its own model and animations (idle, walk, attack, cast, death), its own ability effects and its own sounds.

## Spells (D / F)
Flash (blink), Mend (heal you and the most hurt nearby ally), Ember (burn an enemy champion and cut their healing), Smite (big true damage to a monster or minion), Haste (move speed) and Barrier (shield).

## Map, minions, towers, jungle
- **Three lanes** (top, mid, bottom), a river from corner to corner, and jungle between the lanes. The map is the same for both teams, turned around.
- **Brush** hides you from enemies unless one of them is in the same brush, a ward sees it, or you just attacked a champion.
- **Fog of war:** you only see what your team's champions, minions, towers and wards see. Bots play by the same rule.
- **Minion waves** every 30 s from 0:25: three melee, three casters, a cannon cart every third wave (every second after 15 minutes, every wave after 25), plus a stone golem when an enemy seal stone is down. Minions get stronger over time, and after 25 minutes they hit towers harder so long matches end.
- **Towers** shoot minions first. If you hit an enemy champion while under an enemy tower, the tower switches to you, and its shots ramp up on the same champion.
- **Gold:** 500 to start, about 2 gold a second after 1:00, last hits on minions (21 / 14 / 60), champion kills (300, more for first blood and for ending a streak), assists, towers, monsters.
- **XP** is shared between your team's champions near a dying minion or monster. Levels 1-18, one skill point per level, R at 6 / 11 / 16.
- **Jungle camps** (each side): Kappa, Tanuki pack, Karasu flock, Stone Boars, and two buff camps: **Azure Kodama** (+ability haste and mana regen for 2 minutes) and **Crimson Oni** (attacks burn and slow, health regen). In the river: **Mizuchi, the River Serpent** (from 5:00, every 5 minutes, each kill gives the whole team +6% attack damage and ability power, stacking) and **Orochi, the Eight-Fold Terror** (from 20:00, gives the whole team +40 attack damage and ability power, a faster recall and stronger minions near them for 3 minutes).
- **Death timers** grow with level and game time. Kill streaks, multi-kills, first kill, ending a streak and team wipes get their own announcements.

## Shop
About 27 items: basic items, boots and components, and completed items with attack damage, ability power, armor, magic resist, health, mana, attack speed, crit, ability haste, move speed, life steal and armor pen. Buying an item uses up its components you already own and only charges the difference. Each champion has a recommended build at the top of the shop. Items with actives: Healing Potion, Spirit Mirror (2 s stasis), Lotus Censer (team shield), Gale Fan (dash).

## Bots
- **Easy, Normal, Hard:** reaction time, skillshot aim, last-hit accuracy, aggression and how carefully they treat towers.
- Each bot has a position: top, jungle, mid, bottom (marksman) and support. They farm their lane with last hits, trade when they have the advantage, stay out of enemy tower range unless their minions are tanking it, back when low on health or rich, buy their champion's build, and level their skills in order.
- The jungler clears camps and ganks lanes with a hurt or pushed-up enemy. Mid roams now and then. The team goes for Mizuchi and later Orochi when it has the numbers. From about 16 minutes they group up and push one lane together. In fights they pick low-health targets, use their spells (heals, shields, roots, dashes, ultimates) and run when outnumbered.

## Multiplayer (peer-to-peer)
1. Main menu > **Multiplayer**. Type your name.
2. **Host a game.** You get a room code and an invite link (`https://nexus-ygk.github.io/higanbana-gates/?join=CODE`).
3. Friends open the link (it connects on its own) or type the code and press **Join**.
4. Everyone picks a team and a champion. The host picks bot difficulty and presses **Start match**. Bots fill the empty slots (10 players max, 5 per team).
- The host's browser runs the match and sends each player what their team can see about 15 times a second. Your commands go to the host, so there is a small delay equal to your ping.
- A friend can join a running match and takes over a bot. If a friend leaves (or the host hears nothing from them for 25 s), a bot takes over their champion. If the host leaves, the match ends for everyone.
- The host's browser tab has to stay open and visible: browsers pause hidden tabs, and that pauses the match for everyone.
- **How it connects:** the free public PeerJS broker (0.peerjs.com) introduces the browsers, then they talk directly over WebRTC. There is no game server and no relay of our own (PeerJS's default public STUN/TURN servers are used, best-effort). Some strict networks (some school, office or mobile networks) block direct connections, and joining can fail there. Everyone needs the same game version.

## Saved in your browser
Settings (volumes, camera) and your record (games, wins, K/D/A) in localStorage.

## Known limits (v1.0)
- Vision is a radius around each unit; walls don't block sight.
- Online play has no client-side prediction (MOBA-style click to move, so your champion reacts after one round trip to the host). It was tested between two browsers on one machine, not across real networks.
- Units push each other apart softly instead of hard unit collision.
- Bots are decent but not clever: they don't dodge skillshots on purpose, don't plan dives, and lane swaps never happen.
- Speed on real hardware hasn't been measured; it was built for 60 fps on a mid laptop (instanced minions, one merged mesh for all decor, a single particle draw call).
