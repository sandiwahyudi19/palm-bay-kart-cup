# Palm Bay Kart Cup

[![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/sandiwahyudi19/palm-bay-kart-cup/rank.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/sandiwahyudi19/palm-bay-kart-cup/reward.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)

A complete browser kart racer on a tropical island circuit: 8 karts on the
grid, 3 laps, item boxes with rockets, shells, shields, turbos and stars,
drift-charged mini-turbos, boost pads, a sandy shortcut, live standings,
a minimap and a results board. You start at the back — the comeback items
are yours to earn.

## Play

Serve the `game/` folder with any static HTTP server and open `index.html`,
or run `node serve.ts` and open http://localhost:8080.

- Drive: WASD or arrow keys
- Drift: hold SHIFT through a bend, release for a turbo
- Item: SPACE
- Pause: P · Restart: R · Touch controls on small screens

## Structure

- `game/src/track.js` — the Palm Bay circuit, centerline sampling, scenery
- `game/src/kart.js` — kart physics, drifting, AI drivers and overtaking
- `game/src/items.js` — item boxes, boost pads, rockets, shells, collisions
- `game/src/render.js` — island, road, karts, HUD, menu and results drawing
- `game/src/input.js` — keyboard and touch input
- `game/src/audio.js` — WebAudio engine hum and sound effects
- `game/src/main.js` — race director: phases, laps, positions, events
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json`

MIT licensed. Built for the make.fun kart racer bounty.
