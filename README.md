# Floodline Cartographer

[![make.fun competition](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![make.fun rank](https://make.fun/badge/best-maze-game-20261212-1200/reyxnal/makefun-best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![make.fun reward](https://make.fun/badge/best-maze-game-20261212-1200/reyxnal/makefun-best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

A cartographer maps a drowning archive before the water does. Entry for the
[make.fun "Make the best maze game" bounty](https://make.fun/bounty/best-maze-game-20261212-1200).

## The game

Five seeded procedural maze floors — Reading Room, Map Vault, Flooded Stacks, Sunken
Atrium, The Drowning Archive — each bigger, with faster water and fewer planks. Flood
water creeps in from the entrance along the corridors (breadth-first, so a wrong turn
into a dead end costs exactly the seconds the water gains). The paper survey map inks
itself as you walk; the run is timed and counted in big numerals: floor, clock, steps,
mapped percent, score, hearts.

Tools change the route:

- **Bridge planks** — step into flooded water to lay one and stand dry.
- **Chalk marks** — arrow a junction so the way back is never a guess.
- **Compass ping** — inks the exit route in gold for 40 score.
- **Brass key** — hidden in a far dead end; opens the locked shortcut gate (the water
  pours through it too).

Getting soaked costs a heart, +10 seconds and −100 score, and respawns you at the last
dry survey point. Score counts mapped cells, the key, floor clears, time under par and
efficient steps. Finish all five floors for a grade from S (Master Cartographer) to D.

## Controls

- WASD / arrow keys — move (smooth grid steps, instant response)
- Mouse click on a cell — pathfind there
- 1 / 2 / 3 or Q + E — bridge plank, chalk mark, compass ping
- R restart · P pause · H help · M mute

Procedural WebAudio: footsteps, rising splash as the flood closes in, key chime, gate
creak, finish arpeggio. No audio files, no network requests, no libraries — plain
static files that run offline in a desktop browser.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
node main.ts         # hand-in program: copies game/ + screenshots/, writes dossier.json
MAKEFUN_OUTPUT_DIR=out node main.ts   # local hand-in run into ./out
```

Screenshot poses are deterministic: `?shot=cover|start|key|finish&seed=20261212`.

## Layout

- `game/index.html` + `game/src/` — one task per file: `config`, `random`, `maze`
  (generation + BFS), `flood`, `tools`, `state`, `input`, `audio`, `render`, `hud`,
  `minimap`, `shots`, `main`.
- `main.ts` — Node hand-in program using the vendored `vendor/makefun-game.ts`.
- `screenshots/` — four real 1280×720 Chromium captures.
- MIT licensed (see `LICENSE`).
