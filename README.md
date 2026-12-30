# Gravity Flip – Escape Planet Zyra

Mobile arcade game. Tap to flip gravity, dodge hazards, collect 3 energy cores per level.
Plain HTML/CSS/JS in one file (`index.html`). Works offline, no accounts. Installable from Chrome (manifest + icons).

## Features
- 50 levels in 10 worlds, each with its own planet, palette and obstacle style
- Daily Challenge (same level for everyone each day, streak, personal best, share)
- Checkpoints, bonus gems, power-ups, teleports, pistons, blink gaps, gravity-lock zones
- Suits, stars, ratings, progress saved on the device
- Shadow Astronaut: a ghost replays your furthest earlier run (including freeze/rush use) so you can see where you flipped. Can be switched off in Settings.
- Gravity Combo: flips within 1.8 s of each other build a combo (up to x10) that adds bonus points and energy.
- Energy Rush ⚡: fill the energy bar with cores, gems and combo flips, then tap ⚡ for 2.5 s of +20% speed and bonus points. Risk and reward.
- Time Freeze ❄: freezes lasers, pistons, blink gaps, rotors, saws, mines and comets for 2.2 s, then 11 s cooldown. Keys: F = freeze, E = rush.
- Secret crystals 🔮: one hidden crystal in each of the 50 levels. Each position was checked by the bot (a winning route that collects it exists). Found secrets are saved.
- 14 achievements (🏆 Awards screen), saved on the device.
- Survival ♾: one life, endless chain of verified stages with rising difficulty, score carries over; best stage and score saved.
- **Cosmos layer (reasons to come back every day)**
  1. Living Sky – the background tints with your real time of day (dawn, day, dusk, night); first win in each phase each day gives +15 stardust.
  2. Cosmic Weather – a new daily sky effect (Meteor Shower, Solar Flare, Ion Storm, Gravity Tide, Calm).
  3. Pip – a companion orb that levels up and gets lonely (-4% mood per hour away). Happy Pip gives perks. Feed it with stardust.
  4. Gravity DNA – your flip speed, rhythm and survival rate become a play-style title (Glider, Metronome, Navigator, Weaver, Storm Dancer), with Share.
  5. Distress Signals – 24 story transmissions from the stranded crew; one arrives per new day played (plus one per 15 cores).
  6. Cosmic Chest – free every 8 hours: stardust, Rush Boosts, Pip treats, jackpots.
  7. Flip Music – every flip plays a pentatonic note that climbs with your combo.
  8. Shake to Freeze – shake the phone to use Time Freeze (setting).
  9. Star Chart – 50 stars in 10 constellations light up as you finish levels; gold rings for secrets.
  10. Gravity Wager – stake 10/25/50 stardust before a level: all 3 cores triples it, fewer cores refunds, dying loses it.
- Settings: difficulty (Easy/Normal/Hard), tap area (anywhere / right side / left side), volume, music, sound, vibration

## Version history
- **v3.0** – Cosmos layer (10 return-play features).
- **v2.4** – Survival mode (+ Survivor achievement).
- **v2.3** – Secret crystals in all 50 levels, 14 achievements, Awards screen.
- **v2.2** – Shadow Astronaut ghost, Gravity Combo, Energy Rush, Time Freeze with HUD buttons and visual feedback.
- **v2.1** – Settings screen, 3 difficulty levels, left/right-handed tap area, volume, haptics, versioned save with backup and safe recovery, auto-pause on blur / tab hide.
- **v2.0** – 50 levels, 10 worlds, Daily Challenge, new mechanics, level intro and results screens.
- **v1.x** – Original game, 30 levels, alien-planet reskin, red astronaut.

## Testing notes
- v3.0: Cosmos hub, Pip, Signals, Chest, DNA, Star chart, wager stake/refund/loss, stardust + sky bonus, shake event, dusk tint tested in headless Chrome with a faked clock; bot passes levels 8, 21, 45 (the Cosmos layer is disabled inside the bot). Real accelerometer shake, real day-to-day timers (chest, signals, Pip mood decay) and the feel of Flip Music were NOT tested on a real phone.
- v2.4: Survival tested in headless Chrome (stage chaining via forced stage ends, death screen, best saved, retry, leave to menu, no console errors). Stages reuse the 44 bot-verified Daily levels in order of difficulty; stages after a forced skip were not played through by a human.
- v2.3: secret positions come from bot-found winning routes and were replay-verified in the real engine (50/50). Bot re-run on levels 1, 13, 31, 50 (pass). Awards screen, secret pickup + save and achievement unlock tested in headless Chrome. Daily levels have no secrets.
- v2.2: bot re-run on levels 5, 12, 25, 38, 50 (all pass; abilities are off in the bot, so beatability is unchanged). Browser tests: ability buttons, freeze overlay, combo text, ghost drawing, random-play on 15 levels + daily with abilities, no console errors. Ghost may drift slightly from your real run because the replay runs at a fixed time step.
- Levels 12, 30 and 50 re-checked with the bot after v2.1 (Normal difficulty). Easy and Hard change game speed only and are not bot-verified.
- Settings, save recovery from a corrupt save, reload persistence, pause/resume and blur-pause tested in headless Chrome. Not yet tested on a real Android phone.

### v3.0.1
- Shadow Astronaut no longer appears on levels 1-5 (it starts from level 6 and in Daily Challenge). Tested in a desktop browser: no Shadow on level 3, Shadow shown on level 6.
- Level intro box (level name, planet, challenge) now shows for 1.8 s instead of 3.4 s.

### v3.1 - 3D graphics
- New WebGL2 scenery layer (no libraries, no downloads): procedural noise, normal maps, roughness maps, ambient occlusion, soft directional shadows, subsurface scattering, planar reflection, water caustics, Fresnel rim light, volumetric fog, emissive bloom, ACES filmic tone mapping, plus procedural instancing and PBR materials.
- Settings > 3D graphics: High / Low / Off. If the phone is slow the game lowers the 3D resolution, then returns to the classic 2D look. No WebGL2 = classic 2D look.
- Gameplay hazards, astronaut and gems are still 2D. Physics and levels are unchanged.
- Fixed (bug since v3.0): on high-resolution screens the floor and hazards were drawn in the wrong place outside 8:00-17:00.
- Tested in desktop Chrome with software 3D: all 10 worlds viewed, hole position compared with 2D at 3 screen shapes, settings, saved choice, lost 3D context, slow-device fallback, no-WebGL fallback. NOT tested: speed, heat and battery use on a real phone.

### v3.2 - Coloured lighting
- Glowing objects (energy cores, gems, lasers, comets, rotors, pods, power-ups, gates, teleporters, exit portal) are now real lights: they tint nearby floor, rock and crystal in their own colour and glow in the air.
- Ceiling lamps every 430 units with volumetric beams, drifting dust and pools of light on the floor.
- Colour grading per planet: cool shadows, planet-coloured highlights, a little more contrast and saturation.
- High uses up to 8 object lights at once, Low uses 4. Gameplay, physics and levels unchanged.
- Tested in desktop Chrome with software 3D: all 10 worlds viewed, settings and fallbacks re-checked, bot replay on levels 1, 12, 23, 42. NOT tested: speed, heat and battery use on a real phone.

### v3.3 - 3D actors, stage 1
- The astronaut, energy cores and gems are now 3D. The astronaut barrel-rolls when gravity flips, swings arms and legs, has a glass visor and jet flame, and picks up the colour of nearby lights. All 8 suits work; Chrome and Royal are metallic.
- Same size and collision as before: physics, levels and pickups unchanged. With 3D off or unsupported, the flat drawings are used.
- Tested in desktop Chrome with software 3D: every suit used in a test picture except Crimson, all 50 levels drawn, settings and fallbacks, bot on levels 1, 17, 33, 50, pause menu 20 times. NOT tested: real phone.
- Next (stage 2): 3D spikes, saws, pillars and gates.

### v3.5.0 (branch `launch/v3.5`)
- Android app in `android/`: offline, vibration permission only. Store text and pictures in `store/`. Start with `docs/LAUNCH_GUIDE.md`.
- Damaged saves no longer stop the game. Very slow phones leave 3D quickly. Menus fit small phones and old Android web components.
- Back button, About & privacy, Erase progress, new icon, calmer effects when the phone asks for less motion.
- "Wager" is now "Bonus goal": the same rules, clearer wording.

### v3.3.2
- Less heat and battery use: about 60 pictures a second in play on 120 Hz phones, 30 in menus, 10 when paused. 3D picture is 36% smaller on High. Physics speed is unchanged.
- The installed game now opens and plays without internet, after it has been opened once with internet.

### v3.3.1
- Phone held upright or rotation locked: the game now turns itself sideways instead of asking you to rotate. Recovers if the page opens before it has a size.
- Tested in desktop Chrome with phone emulation (upright, sideways, zero-size start): menus, level start and tap-to-flip.
