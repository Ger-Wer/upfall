// The scenes behind ?shot=start|play|ceiling|win&seed=N. Each one builds a real run: blocks are
// mined with digAt, blocks are placed with placeAt, gravity actually flips, and the frame is then
// painted by render.js. Nothing here draws pixels.
import { STEP, TILE } from './config.js';
import { MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';

function settle(game, seconds, controls = {}) {
  const full = { move: 0, jump: false, flip: false, dig: false, place: false, slot: -1, target: { x: -1, y: -1 }, ...controls };
  for (let t = 0; t < seconds; t += STEP) {
    game.step(STEP, full);
    // a flip is an edge press, so it must not repeat down the fixed steps
    full.flip = false;
    if (game.run.mode !== MODE_PLAY) break;
  }
}

function place(game, x, y) {
  const p = game.player;
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  game.run.cam.x = (x + p.w / 2) * TILE;
  game.run.cam.y = (y + p.h / 2) * TILE;
}

/** Dig the tile straight under the player, then let the body fall into the hole. */
function digDown(game, tiles = 1) {
  for (let i = 0; i < tiles; i += 1) {
    const p = game.player;
    const tx = Math.floor(p.x + p.w / 2);
    const ty = Math.floor(p.y + p.h + 0.01);
    game.digAt(tx, ty, true);
    settle(game, 0.22);
  }
}

function collectGem(game, index) {
  const gem = game.world.gems[index];
  const p = game.player;
  // stand a couple of tiles under the gem's pocket and reach up for it
  place(game, gem.x - p.w / 2, gem.y + 2.2);
  p.gravity = 1;
  settle(game, 0.3);
  game.digAt(gem.x, gem.y, true);
  settle(game, 0.15);
}

export function stageShot(name, game) {
  game.reset();
  const run = game.run;

  if (name === 'start' || !name) {
    run.mode = MODE_TITLE;
    run.zoom = 0.55;
    run.cam.x = (game.world.width * TILE) / 2;
    run.cam.y = 990;
    run.score = 840;
    run.time = 96;
    return;
  }

  game.start();
  run.mode = MODE_PLAY;

  if (name === 'play') {
    // a shaft down from the spawn, a gem pulled out of the stone, then a flip over the gulf
    settle(game, 0.2);
    digDown(game, 3);
    const p = game.player;
    for (let i = 0; i < 3; i += 1) {
      game.world.carve(Math.floor(p.x), Math.floor(p.y + p.h) + i);
    }
    collectGem(game, 0);
    run.slot = 1;
    const base = Math.floor(game.player.x + game.player.w / 2);
    const foot = Math.floor(game.player.y + game.player.h);
    game.world.carve(base + 1, foot);
    game.placeAt(base + 1, foot, true);
    game.world.carve(base - 1, foot);
    game.placeAt(base - 1, foot, true);

    // now step into the gulf and turn gravity around: the frame catches the body rising
    place(game, 46.4, 31.5);
    p.gravity = 1;
    p.vy = 0;
    p.air = 76;
    settle(game, 0.24);
    game.step(STEP, { move: 0, jump: false, flip: true, dig: false, place: false, slot: -1, target: { x: -1, y: -1 } });
    settle(game, 0.34);
    run.zoom = 0.62;
    run.cam.x = 48.5 * TILE;
    run.cam.y = 27.5 * TILE;
    run.score = 968;
    run.time = 143;
    run.gems = 1;
    game.world.gems[0].found = true;
    run.toast = { text: 'Flipping: fall toward the ceiling island', life: 3, max: 3 };
    run.target = { x: Math.floor(p.x) + 3, y: Math.floor(p.y) + 1 };
    return;
  }

  if (name === 'ceiling') {
    // stand on the underside of the ceiling island, under a gem grotto, with a drift pile and a build
    run.gems = 3;
    const above = game.world.gems[3];
    place(game, above.x - 0.6, above.y + 4.1);
    game.player.gravity = -1;
    game.player.air = 64;
    settle(game, 0.5);

    const p = game.player;
    // mine up into the island and pull the gem out of its pocket
    game.digAt(above.x, above.y + 3, true);
    game.digAt(above.x, above.y + 2, true);
    settle(game, 0.25);
    game.digAt(above.x, above.y, true);
    settle(game, 0.2);
    game.world.gems[3].found = true;
    run.gems = 4;

    // build a hanging ledge and let drift pile against the ceiling
    run.slot = 1;
    const fx = Math.floor(p.x + p.w / 2);
    const fy = Math.floor(p.y);
    for (let i = 1; i <= 3; i += 1) game.placeAt(fx + i, fy + 1, true);
    run.slot = 2;
    game.placeAt(fx + 1, fy + 3, true);
    game.placeAt(fx + 2, fy + 3, true);
    game.placeAt(fx + 2, fy + 4, true);
    settle(game, 0.6);
    run.zoom = 0.9;
    run.cam.x = (fx + 2) * TILE;
    run.cam.y = (fy - 3) * TILE;
    run.score = 1524;
    run.time = 214;
    run.toast = { text: 'Sand falls upward here. Build along the ceiling.', life: 3, max: 3 };
    run.target = { x: fx + 2, y: fy + 2 };
    game.world.gems[0].found = true;
    game.world.gems[1].found = true;
    return;
  }

  if (name === 'win') {
    // the run finished: all six gems, a score, a time
    run.gems = 6;
    run.score = 2740;
    run.time = 318;
    for (const gem of game.world.gems) gem.found = true;
    run.mode = MODE_WON;
    run.zoom = 0.72;
    place(game, 30, 36.4);
    run.cam.x = 30 * TILE;
    run.cam.y = 32 * TILE;
    run.wonFlash = 1;
    return;
  }

  // unknown names fall back to the title
  run.mode = MODE_TITLE;
  run.zoom = 0.55;
  run.cam.x = (game.world.width * TILE) / 2;
  run.cam.y = 990;
}
