[![make.fun](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/Ger-Wer/upfall/rank.svg)](https://make.fun/bounty/make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/Ger-Wer/upfall/reward.svg)](https://make.fun/bounty/make-minecraft-01)

# Upfall

A 2D canvas voxel sandbox where gravity is a thing you can turn over. There is an island under the sky
with three sky-gems buried in it, and a second island hanging overhead, upside down, with three more.
Mine the world to reach the gems, build with what you break, and flip gravity to fall *up* onto the
ceiling island — then flip back before your air runs out over the gulf.

No library, no build step, no network: `game/index.html` and its ES modules are the whole game.

## Play

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Then open http://localhost:8080. `node serve.ts --port 9000` uses another port.

| Input | What it does |
| --- | --- |
| `A` / `D`, arrows | walk |
| `W` / `↑` | jump away from whichever floor holds you |
| `F` or `SPACE` | flip gravity (edge press, short cooldown) |
| left mouse | mine the tile under the cursor |
| right mouse | place the selected block |
| `1` `2` `3` | choose a block outright (loam, slate, drift) |
| mouse wheel | step the hotbar selection up or down, wrapping |
| `P` / `ESC` | pause |
| `R` | restart the run |

Two ways to lose: fall out of the world's sky, or spend all your air away from an island. Air refills
on the islands and near their walls, and a gem tops it up.

## The twist

Gravity flips the whole simulation: the player, the falling drift blocks, the particles and the
camera's sense of "down" all turn over. That makes the ceiling island a real second world rather than
scenery — you mine upward into it, its walls hold you up, and drift sand falls *up* toward its
ceiling, so a build there is a build against a different floor.

## Layout

```
game/index.html        the page and the canvas
game/src/main.js       boot, the fixed-step loop, input -> run, the ?shot= scenes
game/src/config.js     all tuning: tiles, blocks, air, score, palette
game/src/random.js     seeded mulberry32 and the 1D noise the islands are shaped with
game/src/world.js      the two islands, gem pockets, tile queries, loose-block settling
game/src/player.js     the body, its flip, collision, air budget
game/src/game.js       run state: mining, building, gems, score, win, lose, restart
game/src/render.js     sky, block sprites, the skywright, HUD, title/win/lose screens
game/src/sound.js      every sound, synthesised with WebAudio
game/src/shots.js      the four staged screenshot scenes
serve.ts               a tiny static server for game/
main.ts                the hand-in: copies game/ and screenshots/, writes dossier.json
vendor/makefun-game.ts make.fun's dossier library (unchanged from the kit)
```

## Screenshots

`screenshots/1-start.png` is the cover. Each was taken from a staged scene, all at seed 7:

```sh
node serve.ts &
obscura --allow-private-network fetch 'http://127.0.0.1:8080/?shot=start&seed=7'   -s screenshots/1-start.png
obscura --allow-private-network fetch 'http://127.0.0.1:8080/?shot=play&seed=7'    -s screenshots/2-play.png
obscura --allow-private-network fetch 'http://127.0.0.1:8080/?shot=ceiling&seed=7' -s screenshots/3-ceiling.png
obscura --allow-private-network fetch 'http://127.0.0.1:8080/?shot=win&seed=7'     -s screenshots/4-win.png
```

The four frames come from the staged scenes above, all at seed 7. The renderer draws the camera by hand
— every world point is projected to a screen point before it is painted — and writes no text onto the
canvas at all: the HUD, the title card and the win/lose cards are DOM elements in `game/index.html`
sitting over the canvas. That keeps the frames identical in a desktop browser and in a headless
capture browser whose canvas implementation ignores `ctx.translate`/`scale` and paints `fillText` as
solid blocks.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` empties the output folder's contents (never the folder), copies `game/` and `screenshots/`
into it, and writes `dossier.json` with `buildDossier` from `vendor/makefun-game.ts`. It prints each
screenshot by name and size, then the totals, so a run in the grader's container reads the same as one
here. Two runs write byte-identical dossiers.

## License

MIT — see `LICENSE`.
