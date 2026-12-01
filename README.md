# BRINEWICK — Keep the Last Coal

[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Andysyahputra/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Andysyahputra/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

A survival game for the [make.fun bounty "Make the best survival game"](https://make.fun/bounty/best-survival-game-20261130-2200).

You are Neri, a stranded marsh tender carrying the coast's last living coal. Gather reeds, shale, and berries on a flooded salt flat, craft a pike and a hooded lantern, build a sheltered coalhouse — and survive three nights. Darkness brings Dredgers that fear fire; bright fire attracts Wickmoths that eat it. Shutter the coalhouse to save fuel, or open it to hold a larger safe clearing.

- **Play:** open `game/index.html` in a desktop browser. No build step, no network requests — everything is static files under `game/`.
- **Controls:** WASD/arrows to move, Shift to sprint, mouse to aim, left-click to attack, E to gather/repair, C to craft, F lantern, R fuel, Q shutters, 1 eat berry, 2 use dressing, P pause, M mute.
- **Systems:** 180-second day/night cycle with rain and gusts, health + hunger, gathering with respawn, crafting (pike, lantern, dressing, coalhouse), fuel and shutter trade-offs, two enemy types with distinct behavior, score and nights-endured tracking.
- **Tech:** vanilla Canvas 2D, procedural art and WebAudio sound, no libraries. `main.ts` (Node 22) copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the vendored make.fun library.
