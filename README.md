# OVERTIME — League Owner

OVERTIME is a single-player, browser-based car soccer league management game. Build a franchise, take control on the pitch, and try to climb a multi-tier league through promotion and relegation. Your team and its AI opponents play in a seeded world, so the same seed recreates the same starting league.

## The game

- **Create a franchise:** Start a local save with an owner name, an optional team name, and an optional randomizer seed. Each world generates your team, its AI roster, rival franchises, and the league.
- **Play or simulate:** Drive your side in a real-time, canvas-rendered match, or simulate the whole round. Other fixtures are simulated as the season advances.
- **Manage a season:** Follow the schedule, results, standings, team records, and promotion or relegation race across league tiers.
- **Keep multiple careers:** Create, load, or delete named saves in your browser. Save data stays in that browser's local storage.
- **Play on desktop or touch:** The match accepts keyboard controls and basic touch input.

## Install and play

### Requirements

- Node.js 18 or newer
- A modern browser with JavaScript enabled

No packages need to be installed and there is no build step.

### Start the game

From the project folder, run:

```sh
npm start
```

Then open [http://localhost:5173](http://localhost:5173). You can also double-click `launch.bat` on Windows; pass a port such as `launch.bat 5174` to use a different one.

Serve the files over HTTP instead of opening `index.html` directly. To choose a port from the command line, run `node serve.mjs 5174`.

### Match controls

- **W / Up:** accelerate
- **S / Down:** reverse
- **A / Left** and **D / Right:** steer
- **Space:** boost
- **Shift:** boost and drift
- **P / Esc:** pause
- **Touch:** hold the left side to steer left, the right side to steer right, or the center to boost; touch also accelerates

## Project layout

```text
index.html                 Browser entry point
styles.css                 App styling
launch.bat                 Windows launcher
serve.mjs                  Zero-dependency local web server
src/
  core/                    Saves, world generation, teams, league, simulation
  match/                   Match engine, rendering, input, and match setup
  scene/                   3D stadium background scene
  ui/                      Save, HQ, league, team, and match screens
tests/                     Headless and browser smoke-check pages
```

## Technical notes

- Built with browser-native JavaScript ES modules, HTML, and CSS; no runtime packages or bundler are required.
- `npm start` runs the static server in `serve.mjs`; `npm run serve` is an alias.
- Franchise data and schedules are generated from a seed. Save slots use browser `localStorage`.
- The match engine can run as a playable browser match or as a headless Node simulation for league fixtures.
- `npm test` runs `tests/smoke.mjs`, which checks the core RNG, world generation, saves, matches, season simulation, and promotion/relegation logic.
- `npm run check` performs a Node syntax check on the app entry point.
