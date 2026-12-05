# aether-survey

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/impaczynw04312-rgb/aether-survey/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/impaczynw04312-rgb/aether-survey/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**Aether Survey** is a 2D space exploration game: pilot a survey ship across a seeded star sector, scan 6 planets and 3 anomalies, collect Aether crystals, fulfil contracts, and complete the survey catalogue before fuel, oxygen or hull give out. Every run plays the same sector (seeded), so the survey is a fair test of piloting and route-planning, not luck.

## The game

- **Explore** — Sector Aether-7 holds the sun Aether Prime, six planets (a ringed ice world, a ringed gas giant, desert, jungle, volcanic and ocean worlds, three with moons), three anomalies (the Whisper Nebula, the Derelict Ark, the Aether Rift), an asteroid belt and a solar corona that wear the hull.
- **Scan** — Fly within range and press **E** (or click SCAN): the scanner channels for ~2 s while you hold range, then charts the body with a readout (temperature, gravity, atmosphere, yield). Discoveries refill what you spent — jungle/ocean air, ice-world O₂, Ark salvage for the hull, helium-3 fuel from the gas giant.
- **Decide** — Fuel, oxygen and hull all drain; the nav line prices every route in km and fuel, the star chart (**Tab**) shows the whole sector, contracts pay for detours, and charting 3 / 6 bodies fits a long-range scanner and an ion drive.
- **Collect** — Aether crystals (25 pts each) and supply canisters (+25 fuel, +15 O₂) reward going further.
- **Look** — Original canvas art throughout: detailed planets (polar caps, lava cracks, continents, cloud swirls, dunes, storm bands) with terminator shadow and rings, pulsing anomalies, parallax starfield, exhaust trail and scan bursts; synthesized WebAudio bleeps (no audio files).

## How to play

| Input | Action |
| --- | --- |
| ↑ / W | Main thrust (burns fuel) |
| ← → / A D | Steer |
| S / ↓ | Brake |
| E or Space | Start a scan channel on the nearest body in range |
| Click | Set a nav target — the autopilot flies there efficiently and scans on arrival |
| Click SCAN | Scan now |
| Tab / C | Star chart (click a body there to plot a route) |
| P / Esc | Pause · M mute |

Win by charting all 9 bodies; leftover fuel becomes a bonus. Lose if fuel, oxygen or hull hits zero.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — plain static files, no build step, no network requests.

Screenshots are staged from the game itself with a fixed seed (`?shot=play|map|scan|win&seed=20261204`), so every frame is a real, reproducible moment of play.

---

<sub>Entered on [make.fun](https://make.fun/?ref=bright-owl-30-9623&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
