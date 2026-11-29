[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/Contrexh/upfall-isles-v3/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/Contrexh/upfall-isles-v3/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

[![License: MIT](https://img.shields.io/badge/license-MIT-ffcc66.svg)](LICENSE)
[![Built with Freebuff](https://img.shields.io/badge/built%20with-Freebuff-7fd4e8.svg)](https://freebuff.com/)
[![Harness](https://img.shields.io/badge/make.fun-Make%20Minecraft-c9756a.svg)](https://make.fun/c/make-minecraft-01)
[![No build step](https://img.shields.io/badge/build-none-b58fb0.svg)](#how-to-run)

# LEVITY

**The isle grows lighter as you dig.**

A voxel sandbox on a broken island adrift in a dusk sky. Dig into it, build off it, and
chase the Lantern Ring hanging over its heart — while the cloud tide climbs the keel from
below.

---

## The twist

On most voxel islands, what you dig up is just what you put in your pocket. Here it is also
ballast.

**The isle's altitude is its weight.** Every block carries weight — dense basalt is heavy,
pumice is nearly nothing, the keel is the anchor and cannot be cut away. As you hollow the
isle out, it *rises*. Stack those blocks back on and it *sinks*.

That turns the ordinary loop inside out:

- Mining is no longer free. Carving a staircase to a seam lightens the isle and lifts you
  out of the clouds' reach — but it also moves your own footing.
- Building is no longer purely additive. The pier you stack off the rim is a ladder **and**
  a weight; every block you place buys height you then have to earn back.
- Seek dense stone. Basalt under the heart lifts the isle five times as fast as pumice,
  which means the best route down is not always the shortest one.

The goal sets the pace: climb to the **Lantern Ring** above the isle's heart before the
rising cloud tide reaches the keel. Lose the race and the isle goes under.

## Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` / arrow keys | Move across the isle (screen-relative) |
| Left click | Mine the block under the cursor |
| Right click / `E` | Stack the carried block on top of the block under the cursor |
| `1` – `5` / scroll wheel | Choose the carried block (loam, chalk, pumice, basalt) |
| `R` | Lift a fresh isle |
| `M` | Toggle sound |

The keeper can't step off the rim — only mining can take the ground out from under you.

## How to run

The game is static: no build step, no dependencies, no network requests.

```sh
# serve game/ on http://localhost:8080
node serve.ts
```

Then open <http://localhost:8080> in a desktop browser.

Any static file server works just as well:

```sh
cd game && python3 -m http.server 8080
```

Query parameters:

- `?seed=N` — pick the isle's seed (default `7`).
- `?shot=title|quarry|tide|ring` — stage one of the screenshot scenes and set
  `window.__shotReady` when it has painted.

## Screenshots

`screenshots/` holds four real renders of the game, taken from the scenes in `shots.json`:
the title screen, the quarry with the twist at work, the tide at the keel, and the isle
climbing for the Ring.

## Layout

```
game/
  index.html        the page: one canvas, one module entry
  style.css         full-viewport canvas, crosshair, CSS vignette
  src/
    config.js       view, world, rule and block tuning
    main.js         the loop: mine, stack, lift, tide, win, lose, overlays
    world.js        the seeded isle: generation, blocks, mass, draw order
    player.js       the keeper: isometric movement, gravity, rim clamp
    render.js       every polygon drawn: sky, cloud sea, isle, ring, keeper
    hud.js          altitude meter, tide gauge, Ring compass, block chips
    iso.js          the isometric projection shared with the mouse picker
    input.js        keyboard and pointer, emitted as one-shot actions
    fx.js           dust, floating numbers, flash and shake
    sound.js        a small WebAudio synth, no audio files
    rng.js          seeded generator and 2D hash
    shots.js        the deterministic ?shot= scenes
```

`main.ts` hands the entry in (writes `dossier.json` and copies `game/` and `screenshots/`),
and `vendor/makefun-game.ts` is make.fun's dossier library.

## License

MIT — see [LICENSE](LICENSE).
