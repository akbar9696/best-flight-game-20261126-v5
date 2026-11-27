[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/akbar9696/best-flight-game-20261126-v5/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/akbar9696/best-flight-game-20261126-v5/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

# Meridian Sky Courier V

An original flight game for make.fun's **best-flight-game-20261126-0057** bounty.
Fly the M-27 courier down Meridian Valley, thread the sky rings, chain combos,
and land on Strip 27 — now with a fifth dawn mission at first light, a bigger
aircraft in frame, and a cover shot where the next ring reads big and clear.
Version IV rebuilds the visuals in true 3-D: a low-poly shaded M-27, volumetric
ring toruses, sun-shaded terrain mesh with distance fog, and 3-D cloud puffs.

## Play

Open `game/index.html` in desktop Chrome (or `node serve.ts`, then
http://localhost:8080). No network request, no build step, no libraries.

- **Steer:** arrow keys / WASD, or move the mouse
- **Throttle:** Shift / Ctrl, or the mouse wheel
- **Gear:** G · **Pause:** P · **Restart:** R · **Sound:** M
- **Missions:** press 1, 2, 3, 4 or 5 on the title screen, or click a card

Five missions: **Ring Run** (8 rings, calm air), **Ridge Courier**
(12 rings, gusting crosswind, tight fuel), **Night Mail** (10 rings at dusk,
lit runway), **Storm Courier** (14 rings in driving rain and hard gusts),
**Dawn Patrol** (10 rings at first light, low sun, long shadows, calm air).
Rings score 100 (50 extra dead centre) times the combo — every 3 rings in a
row raises it to x2, then x3; a miss resets it. A landing scores 400, plus 200
for beating par and 150 for a perfect touchdown. Running out of fuel means
gliding to the strip. Terrain, ridges and the river end a sortie if you hit them.

## Layout

- `game/index.html` — the page
- `game/src/config.js` — tuning, missions, runway, palette, scoring
- `game/src/world.js` — flight model, terrain, rings, combos, landings, score
- `game/src/render.js` — chase-view scene: dawn and golden-hour sky, storm rain, ridges, fields, trees, lake, river, village, runway, rings, aircraft
- `game/src/mesh3d.js` — true-3-D helpers: low-poly shaded aircraft model, volumetric ring torus, 3-D cloud puffs (Canvas 2-D only, no library)
- `game/src/sun.js` — the sun and its long shadows, as pure functions of the mission and heading
- `game/src/instruments.js` — HUD (ALT / SPD / HDG, combo badge, wind), lit instrument panel, screens
- `game/src/input.js` — keyboard + mouse
- `game/src/audio.js` — synthesised engine, wind, storm rumble and chimes (WebAudio, no files)
- `game/src/shots.js` — staged screenshot scenes (`?shot=cover|valley|landing|title`)
- `game/src/main.js` — boot and the fixed-step loop
- `game/src/random.js` — deterministic generator for the valley

Screenshots are real renders of the game's own code, staged with
`?shot=…&seed=N` and captured in headless Chromium at 1280×720.

## Hand-in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
to `/output` and writes `/output/dossier.json` with `vendor/makefun-game.ts`.

## License

MIT — see `LICENSE`.
