# aether-survey

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/impaczynw04312-rgb/aether-survey/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/impaczynw04312-rgb/aether-survey/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**Aether Survey** is a 2D space exploration game: pilot a survey ship across a seeded star sector, scan 6 planets and 3 anomalies, collect Aether crystals, and complete the survey catalogue before your fuel runs out. Every run plays the same sector (seeded), so the survey is a fair test of piloting, not luck.

## The game

- **Explore** — Sector Aether-7 holds a blazing sun, six planets (a ringed ice world, a ringed gas giant, desert, jungle, volcanic and ocean worlds) and three anomalies: the Whisper Nebula, the Derelict Ark and the Aether Rift.
- **Scan** — Fly within range of a body and press **E** (or click the SCAN button) to chart it. Each scan costs fuel and adds to your score; chart all nine to win.
- **Collect** — Aether crystals drift through the sector (25 pts each); orange fuel canisters (+25 fuel) keep a long survey alive.
- **Survive** — Thrust burns fuel. Run dry and the survey ends. A discovery log on the right records every find.
- **Look** — Original canvas art throughout: gradient planets with terminator shadow and rings, pulsing anomalies, a glowing sun, nebula clouds and a twinkling starfield; synthesized WebAudio bleeps (no audio files).

## How to play

| Input | Action |
| --- | --- |
| ↑ / W | Main thrust (burns fuel) |
| ← → / A D | Steer |
| S / ↓ | Brake |
| E or Space | Scan the nearest body in range |
| Click | Set a nav target — the autopilot flies there and scans on arrival |
| Click SCAN | Scan now |
| P / Esc | Pause · M mute |

Win by charting all 9 bodies; the leftover fuel becomes a bonus. Lose by running out of fuel first.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — plain static files, no build step, no network requests.

Screenshots are staged from the game itself with a fixed seed (`?shot=start|play|win|end&seed=20261204`), so every frame is a real, reproducible moment of play.

---

<sub>Entered on [make.fun](https://make.fun/?ref=bright-owl-30-9623&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
