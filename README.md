# Gravity Flip – Escape Planet Zyra

Mobile arcade game. Tap to flip gravity, dodge hazards, collect 3 energy cores per level.
Plain HTML/CSS/JS in one file (`index.html`). Works offline, no accounts. Installable from Chrome (manifest + icons).

## Features
- 50 levels in 10 worlds, each with its own planet, palette and obstacle style
- Daily Challenge (same level for everyone each day, streak, personal best, share)
- Checkpoints, bonus gems, power-ups, teleports, pistons, blink gaps, gravity-lock zones
- Suits, stars, ratings, progress saved on the device
- Settings: difficulty (Easy/Normal/Hard), tap area (anywhere / right side / left side), volume, music, sound, vibration

## Version history
- **v2.1** – Settings screen, 3 difficulty levels, left/right-handed tap area, volume, haptics, versioned save with backup and safe recovery, auto-pause on blur / tab hide.
- **v2.0** – 50 levels, 10 worlds, Daily Challenge, new mechanics, level intro and results screens.
- **v1.x** – Original game, 30 levels, alien-planet reskin, red astronaut.

## Testing notes
- Levels 12, 30 and 50 re-checked with the bot after v2.1 (Normal difficulty). Easy and Hard change game speed only and are not bot-verified.
- Settings, save recovery from a corrupt save, reload persistence, pause/resume and blur-pause tested in headless Chrome. Not yet tested on a real Android phone.
