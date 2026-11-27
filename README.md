# Canyon Run — 12 rings, 1 canyon, 0 room to miss — thread the sunset gap at full throttle

[![best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/Jo3st4r/best-flight-game-20261126-0057-bot/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/Jo3st4r/best-flight-game-20261126-0057-bot/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

A jet threads a sunset canyon at full throttle. Chase view from behind the jet, down a winding gap between rock walls — 12 glowing rings hang off-centre in the canyon, and every one of them has to be threaded. Three wall scrapes and the jet is down.

## How to play

- **← → or A D** — steer left and right
- **↑ ↓ or W S** — climb and dive
- **Hold SHIFT or SPACE** — afterburner: faster, but the canyon comes at you faster too
- **Mouse** — hold and drag to steer toward the pointer
- **P or ESC** — pause, **ENTER / SPACE / click** — start and fly again

Threading a ring scores 100 × your combo (up to ×8). Missing one resets the combo. Thread at least 10 of the 12 rings to clear the canyon; the canyon tightens and the rings shrink as the run goes on.

## The game

- Chase view through a procedurally built sunset canyon: nested rock walls, strata bands, a sandy floor with a scrolling centre line, mesa silhouettes and a low sun on the horizon
- Seeded canyon (`?seed=N`) — the same seed always builds the same canyon; `?shot=start|play|ring|end&seed=1` stages the four screenshot scenes
- HUD shows altitude, speed, heading, score, rings 0/12, 3 lives, the afterburner lamp and the combo
- Title screen with a live attract flight, paused screen, cleared and jet-down end screens with restart, best score kept in the browser
- All art is drawn in code — zero network requests, no files to load

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Entry for [best-flight-game-20261126-0057](https://make.fun/bounty/best-flight-game-20261126-0057) on make.fun.
