// Upfall's rules: the run state, mining and placing, the six sky-gems, score, air failure,
// falling out of the sky, winning, and starting over. Rendering lives in render.js.
import { AIR, BLOCKS, DROPS, GEM, GEMS, GLOOM, HOTBAR, LOAM, PLAYER, SAND, SCORE, SPARK, STONE, TILE, VIEW } from './config.js';
import { createRandom } from './random.js';
import { createPlayer, stepPlayer } from './player.js';
import { createWorld } from './world.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_WON = 'won';
export const MODE_LOST = 'lost';

const START_PACK = { [LOAM]: 14, [STONE]: 20, [SAND]: 6 }; // loam, slate, drift

export function createGame(seed) {
  const game = {
    seed,
    world: null,
    player: null,
    run: {
      mode: MODE_TITLE,
      gems: 0,
      score: 0,
      time: 0,
      pack: { ...START_PACK },
      slot: 0,
      reason: '',
      toast: null,
      cam: { x: 0, y: 0, zoom: 1 },
      target: { x: -1, y: -1 },
      particles: [],
      floaters: [],
      shake: 0,
      digTimer: 0,
      placeTimer: 0,
      gemPulse: 0,
      wonFlash: 0,
      deathT: 0,
    },
    sfx: [],

    reset() {
      const random = createRandom(seed);
      game.world = createWorld(random);
      game.player = createPlayer(game.world);
      game.run.gems = 0;
      game.run.score = 0;
      game.run.time = 0;
      game.run.pack = { ...START_PACK };
      game.run.slot = 0;
      game.run.reason = '';
      game.run.toast = null;
      game.run.particles = [];
      game.run.floaters = [];
      game.run.shake = 0;
      game.run.deathT = 0;
      game.run.wonFlash = 0;
      game.run.digTimer = 0;
      game.run.placeTimer = 0;
      game.run.zoom = 0.68;
      game.run.cam.x = (game.world.width * TILE) / 2;
      game.run.cam.y = (game.world.height * TILE) / 2 - 40;
      game.run.target = { x: -1, y: -1 };
    },

    start() {
      game.reset();
      game.run.mode = MODE_PLAY;
      game.run.zoom = 1;
      game.run.cam.x = game.player.x * TILE + 16;
      game.run.cam.y = game.player.y * TILE + 16;
      game.toast('Six sky-gems. Three are under this island, three hang above.', 3.2);
    },

    toast(text, life = 2) {
      game.run.toast = { text, life, max: life };
    },

    /** Break the tile under the cursor if the pick can reach it. */
    digAt(tx, ty, quiet = false) {
      const { run, world, player } = game;
      if (!world || run.mode !== MODE_PLAY) return false;
      tx = Math.floor(tx);
      ty = Math.floor(ty);
      const block = world.get(tx, ty);
      if (block === AIR || block === GLOOM) return false;
      const reach = Math.hypot(tx + 0.5 - (player.x + player.w / 2), ty + 0.5 - (player.y + player.h / 2));
      if (reach > PLAYER.reach) return false;

      world.take(tx, ty);
      run.score += SCORE.mined;
      game.burst(tx, ty, block, block === GEM ? 22 : 7);
      if (!quiet) game.sfx.push(block === GEM ? 'gem' : 'mine');

      if (block === GEM) {
        const gem = world.gems.find((g) => g.x === tx && g.y === ty && !g.found);
        if (gem) {
          gem.found = true;
          run.gems += 1;
          run.score += SCORE.gem;
          player.air = Math.min(100, player.air + 25);
          run.gemPulse = 1;
          run.shake = 0.5;
          game.float(tx + 0.5, ty, '+300', '#7ff4e4');
          game.toast(`Sky-gem ${run.gems} of ${GEMS}`, 2.4);
          if (run.gems >= GEMS) game.win();
        }
        return true;
      }
      if (block === SPARK) {
        run.score += SCORE.spark;
        game.float(tx + 0.5, ty, `+${SCORE.spark}`, '#ffbd6a');
      }
      const drop = DROPS[block];
      if (drop) run.pack[drop] = (run.pack[drop] ?? 0) + 1;
      return true;
    },

    /** Put the selected block into an empty tile within reach, touching the world or the body. */
    placeAt(tx, ty, quiet = false) {
      const { run, world, player } = game;
      if (!world || run.mode !== MODE_PLAY) return false;
      tx = Math.floor(tx);
      ty = Math.floor(ty);
      const block = HOTBAR[run.slot];
      if (world.get(tx, ty) !== AIR) return false;
      if ((run.pack[block] ?? 0) <= 0) return false;
      const cx = tx + 0.5;
      const cy = ty + 0.5;
      const reach = Math.hypot(cx - (player.x + player.w / 2), cy - (player.y + player.h / 2));
      if (reach > PLAYER.reach) return false;
      const touching = world.isSolid(tx - 1, ty) || world.isSolid(tx + 1, ty) || world.isSolid(tx, ty - 1) || world.isSolid(tx, ty + 1);
      const nearBody = Math.hypot(cx - (player.x + player.w / 2), cy - (player.y + player.h / 2)) < 2.1;
      if (!touching && !nearBody) return false;
      const pad = 0.06;
      const overlaps = player.x + player.w > tx + pad && player.x < tx + 1 - pad && player.y + player.h > ty + pad && player.y < ty + 1 - pad;
      if (overlaps) return false;

      world.set(tx, ty, block);
      run.pack[block] -= 1;
      run.score += SCORE.placed;
      game.burst(tx, ty, block, 5);
      if (!quiet) game.sfx.push('place');
      return true;
    },

    flip(quiet = false) {
      if (game.run.mode !== MODE_PLAY) return;
      game.player.flipQueued = true;
      if (!quiet) game.run.shake = Math.max(game.run.shake, 0.22);
    },

    win() {
      const { run, player } = game;
      run.mode = MODE_WON;
      run.score += Math.round(player.air) * SCORE.winAir;
      run.wonFlash = 1;
      run.zoom = 1;
      game.sfx.push('win');
      game.burst(player.x + player.w / 2, player.y + player.h / 2, GEM, 40);
    },

    lose(reason) {
      if (game.run.mode !== MODE_PLAY) return;
      game.run.mode = MODE_LOST;
      game.run.reason = reason;
      game.run.shake = 0.8;
      game.run.deathT = 0;
      game.sfx.push('lose');
    },

    burst(tx, ty, block, count) {
      const paint = BLOCKS[block]?.paint;
      const color = paint ? paint.light : '#ffffff';
      for (let i = 0; i < count; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const speed = 1.5 + Math.random() * 5;
        game.run.particles.push({
          x: tx + 0.5 + (Math.random() - 0.5) * 0.6,
          y: ty + 0.5 + (Math.random() - 0.5) * 0.6,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed,
          life: 0.35 + Math.random() * 0.5,
          max: 0.85,
          size: 2 + Math.random() * 4,
          color,
        });
      }
    },

    float(x, y, text, color) {
      game.run.floaters.push({ x, y, text, color, life: 1.15, max: 1.15 });
    },

    /** One fixed step of the run. `controls` comes from input.js. */
    step(dt, controls) {
      const { run, player, world } = game;
      const cam = run.cam;

      run.gemPulse = Math.max(0, run.gemPulse - dt * 1.6);
      run.shake = Math.max(0, run.shake - dt * 1.8);
      game.updateParticles(dt);

      if (run.mode === MODE_PLAY) {
        run.time += dt;
        run.target = controls.target;
        player.flipQueued = false;

        const c = {
          move: controls.move,
          jump: controls.jump,
          flip: controls.flip,
        };
        const event = stepPlayer(world, player, c, dt);
        if (event) {
          game.sfx.push(event.startsWith('flip') ? 'flip' : event);
          if (event.startsWith('flip')) {
            run.shake = 0.3;
            game.burst(player.x + player.w / 2, player.y + player.h / 2, STONE, 10);
          }
        }

        run.digTimer -= dt;
        run.placeTimer -= dt;
        if (controls.dig && run.digTimer <= 0) {
          const did = game.digAt(controls.target.x, controls.target.y);
          run.digTimer = did ? 0.16 : 0.09;
        }
        if (controls.place && run.placeTimer <= 0) {
          const did = game.placeAt(controls.target.x, controls.target.y);
          run.placeTimer = did ? 0.14 : 0.09;
        }

        world.settleLoose(player.gravity, dt);

        if (player.air <= 0) {
          player.air = 0;
          game.lose('air');
        } else if (player.y > world.height + 1 || player.y + player.h < -1) {
          game.lose('void');
        }

        if (run.toast) {
          run.toast.life -= dt;
          if (run.toast.life <= 0) run.toast = null;
        }
        // Digits pick a slot outright; the wheel steps it by one and wraps.
        if (controls.slot >= 0) run.slot = controls.slot;
        if (controls.wheel) run.slot = (run.slot + controls.wheel + HOTBAR.length) % HOTBAR.length;
      } else if (run.mode === MODE_WON || run.mode === MODE_LOST) {
        run.deathT += dt;
        if (run.mode === MODE_LOST && player.y < run.cam.y / TILE + 40) player.y += 6 * dt;
      }

      // --- the camera: follow the player, ease the zoom, stay inside the world ---
      const zoomTarget = run.mode === MODE_TITLE ? 0.68 : 1;
      run.zoom += (zoomTarget - run.zoom) * Math.min(1, dt * 5);
      let tx = player.x * TILE + (player.w * TILE) / 2;
      let ty = player.y * TILE + (player.h * TILE) / 2 - 20;
      if (run.mode === MODE_TITLE) {
        tx = (world.width * TILE) / 2;
        ty = 480;
      }
      if (run.mode === MODE_LOST) ty = player.y * TILE;
      const halfW = VIEW.width / 2 / run.zoom;
      const halfH = VIEW.height / 2 / run.zoom;
      tx = clamp(tx, halfW, world.width * TILE - halfW);
      ty = clamp(ty, halfH, world.height * TILE - halfH);
      if (run.mode === MODE_TITLE) {
        tx = (world.width * TILE) / 2;
        ty = clamp(ty, halfH, world.height * TILE - halfH);
      }
      const ease = 1 - Math.exp(-9 * dt);
      cam.x += (tx - cam.x) * ease;
      cam.y += (ty - cam.y) * ease;
    },

    updateParticles(dt) {
      const { particles, floaters } = game.run;
      const g = game.player ? game.player.gravity : 1;
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        p.vy += g * 14 * dt;
        p.vx *= 1 - 1.6 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      for (let i = floaters.length - 1; i >= 0; i -= 1) {
        const f = floaters[i];
        f.life -= dt;
        f.y -= dt * 1.4 * g;
        if (f.life <= 0) floaters.splice(i, 1);
      }
    },
  };

  game.reset();
  return game;
}

function clamp(value, min, max) {
  if (max < min) return (min + max) / 2;
  return Math.max(min, Math.min(max, value));
}


