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
- Settings: difficulty (Easy/Normal/Hard), tap area (anywhere / right side / left side), volume, music, sound, vibration

## Version history
- **v2.4** – Survival mode (+ Survivor achievement).
- **v2.3** – Secret crystals in all 50 levels, 14 achievements, Awards screen.
- **v2.2** – Shadow Astronaut ghost, Gravity Combo, Energy Rush, Time Freeze with HUD buttons and visual feedback.
- **v2.1** – Settings screen, 3 difficulty levels, left/right-handed tap area, volume, haptics, versioned save with backup and safe recovery, auto-pause on blur / tab hide.
- **v2.0** – 50 levels, 10 worlds, Daily Challenge, new mechanics, level intro and results screens.
- **v1.x** – Original game, 30 levels, alien-planet reskin, red astronaut.

## Testing notes
- v2.4: Survival tested in headless Chrome (stage chaining via forced stage ends, death screen, best saved, retry, leave to menu, no console errors). Stages reuse the 44 bot-verified Daily levels in order of difficulty; stages after a forced skip were not played through by a human.
- v2.3: secret positions come from bot-found winning routes and were replay-verified in the real engine (50/50). Bot re-run on levels 1, 13, 31, 50 (pass). Awards screen, secret pickup + save and achievement unlock tested in headless Chrome. Daily levels have no secrets.
- v2.2: bot re-run on levels 5, 12, 25, 38, 50 (all pass; abilities are off in the bot, so beatability is unchanged). Browser tests: ability buttons, freeze overlay, combo text, ghost drawing, random-play on 15 levels + daily with abilities, no console errors. Ghost may drift slightly from your real run because the replay runs at a fixed time step.
- Levels 12, 30 and 50 re-checked with the bot after v2.1 (Normal difficulty). Easy and Hard change game speed only and are not bot-verified.
- Settings, save recovery from a corrupt save, reload persistence, pause/resume and blur-pause tested in headless Chrome. Not yet tested on a real Android phone.
