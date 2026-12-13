# Floodline Cartographer

[![make.fun competition](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![make.fun rank](https://make.fun/badge/best-maze-game-20261212-1200/reyxnal/makefun-best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![make.fun reward](https://make.fun/badge/best-maze-game-20261212-1200/reyxnal/makefun-best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

A cartographer maps a drowning archive before the water — or its wardens — catch
them. Entry for the [make.fun "Make the best maze game" bounty](https://make.fun/bounty/best-maze-game-20261212-1200).

## The game

**24 floors · 4 worlds · 72 Sun Shards · 4 warden types · 6 route tools ·
8 named rules · endless seeds — 2,400 seeds charted in generation tests.**

- **Campaign** — twenty-four seeded procedural maze floors across four worlds
  (I. The Reading Rooms, II. The Flooded Stacks, III. The Drowning Archive,
  IV. The Bell Deep), each bigger, with faster water, more wardens of more kinds,
  up to three locked gates, and fewer planks.
- **Endless Survey** — any seed (`?mode=endless&seed=12345`), depths forever on the
  same escalation curve. Generation is audited over 2,400 seeds across all
  twenty-four depths: exit and every brass key reachable through directed
  sluices with gates locked, gate/key/shard counts exact, zero failures.
- **Daily Survey** — a three-floor chain seeded by the date; same maze for everyone.

Flood water creeps in from the entrance along the corridors (breadth-first, so a wrong
turn into a dead end costs exactly the seconds the water gains), and it obeys the
one-way **sluice** arrows — downstream only, for the cartographer as for the water.
The paper survey map inks itself as you walk; the run is timed and counted in big
numerals: floor, world, clock, steps, mapped percent, score, hearts.

**Eight named rules** rotate through the floors, and every one changes a real
parameter: Swift tide (flood +25%), Ink fog (survey radius −1, shards ×2), Warden
surge (one extra hunter), Oil-rich stacks (extra oil, compass +1, tide bell +1),
Frozen sluices (every sluice arrow frozen open), Shard rush (shards refund 10s and
a compass ping), Dark stacks (radius −1, mapped cells ×2), Bell toll (wardens
faster, but every warden is pinned on your survey map).

**Wardens** hunt by readable vision cone:

- **Ink Warden** — tall, slow, short sight, quill over its shoulder.
- **Tide Warden** — broad fin crest, fast, and faster still on wet stone.
- **Bell Warden** — round under a brass brim, walks a fixed patrol route and rings
  its bell the moment it sees you.
- **Mirror Warden** — a silver oval in a dark frame that steps opposite to every
  step you take.

Spotted means chased; caught costs a heart, +10 seconds and −100 score, and respawns
you at the last dry survey point while the wardens return to their posts.

**Six route tools** change the route:

- **Bridge planks** — step into flooded water to lay one and stand dry.
- **Chalk marks** — arrow a junction so the way back is never a guess.
- **Compass ping** — inks the exit route in gold for 40 score.
- **Tide bell** — tolls every one-way sluice around to face the other way, and the
  flood's own map redraws. It refuses if reversing would seal the exit.
- **Brass keys** — hidden in far dead ends; open the locked shortcut gates (three of
  them on the deepest floors). The water pours through an opened gate too.
- **Lantern oil** — widens your survey radius and refills a compass ping.

**Sun Shards** — three per floor, seventy-two across the campaign, +150 score and
−5 seconds each (double score in ink fog). Getting soaked costs a heart, +10 seconds
and −100 score. Score counts mapped cells, keys, shards, oil, floor clears, time
under par and efficient steps. Finish all twenty-four floors for a grade from
S (Master Cartographer) to D.

## Controls

- C / N / Y or click — Campaign / Endless Survey / Daily Survey
- WASD / arrow keys — move (smooth grid steps, instant response)
- Mouse click on a cell — pathfind there
- 1 / 2 / 3 / 4 or Q + E — bridge plank, chalk mark, compass ping, tide bell
- R restart · P pause · H help · M mute

Procedural WebAudio: footsteps, rising splash as the flood closes in, a brass key
chime, shard sparkle, the Bell Warden's ring, the tide bell's toll, a gate creak,
finish arpeggio. No audio files, no network requests, no libraries — plain static
files that run offline in a desktop browser.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
node main.ts         # hand-in program: copies game/ + screenshots/, writes dossier.json
MAKEFUN_OUTPUT_DIR=out node main.ts   # local hand-in run into ./out
```

Screenshot poses are deterministic: `?shot=cover|start|key|finish&seed=20261212`.

## Layout

- `game/index.html` + `game/src/` — one task per file: `config`, `random`, `maze`
  (generation + BFS), `flood`, `wardens` (vision cones + hunting), `tools`, `state`,
  `input`, `audio`, `render`, `hud`, `minimap`, `shots`, `main`.
- `main.ts` — Node hand-in program using the vendored `vendor/makefun-game.ts`.
- `screenshots/` — four real 1280×720 Chromium captures.
- MIT licensed (see `LICENSE`).
