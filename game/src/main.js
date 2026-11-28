// Boot: one fixed-step loop, input wired to the run, sound drained each frame, and the
// screenshot scenes behind ?shot=start|play|ceiling|win&seed=N.
import { STEP, STORAGE_KEY } from './config.js';
import { createGame, MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { createInput, screenToTile } from './input.js';
import { createRenderer } from './render.js';
import { createSound } from './sound.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
window.__layer = params.get('layer') ?? '';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const game = createGame(seed);
const renderer = createRenderer(canvas);
const sound = createSound();
const input = createInput(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(STORAGE_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(score) {
  const best = readBest();
  if (score > best) {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(score));
    } catch {
      // storage can be off; the best then lasts this visit
    }
    return score;
  }
  return best;
}

// The title screen also unlocks audio, which browsers only allow after a gesture.
window.addEventListener('pointerdown', () => sound.unlock(), { once: true });
window.addEventListener('keydown', () => sound.unlock(), { once: true });

function runShot(name) {
  stageShot(name, game);
  let painted = 0;
  function paint() {
    renderer.draw(game, readBest());
    renderer.update(game, readBest());
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let pendingFlip = false;
  let jumpHeld = false;

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    accumulator += dt;

    const { run } = game;

    // --- screens: start, pause, restart ---
    const startPress = input.consume('Enter', 'Space', 'NumpadEnter', 'Mouse0');
    if (run.mode === MODE_TITLE && startPress) {
      sound.unlock();
      game.start();
    } else if (run.mode === MODE_WON || run.mode === MODE_LOST) {
      if (input.consume('KeyR', 'Enter', 'NumpadEnter')) {
        best = Math.max(best, game.run.score);
        if (run.mode === MODE_WON) best = saveBest(game.run.score);
        game.start();
      }
    } else if (input.consume('KeyR') && run.mode === MODE_PLAY) {
      game.start();
    } else if (input.consume('KeyP', 'Escape') && (run.mode === MODE_PLAY || run.mode === MODE_PAUSED)) {
      run.mode = run.mode === MODE_PLAY ? MODE_PAUSED : MODE_PLAY;
    }

    if (run.mode === MODE_PLAY && input.consume('KeyF', 'Space')) pendingFlip = true;
    // digits choose a slot outright, the wheel steps it: each read once, applied in one place
    const slot = input.slot();
    const wheel = input.wheelDelta();
    // jumping is read from the held keys each frame, so keydown starts the frame it happens
    jumpHeld = input.jump();

    // --- pointer -> tile ---
    const target = screenToTile(input.mouse, run.cam);

    while (accumulator >= STEP) {
      accumulator -= STEP;
      const controls = {
        move: input.move(),
        jump: jumpHeld,
        flip: pendingFlip,
        dig: input.mouse.left && input.mouse.inside,
        place: input.mouse.right && input.mouse.inside,
        slot,
        wheel,
        target,
      };
      pendingFlip = false;
      game.step(STEP, controls);
    }

    const events = game.sfx.splice(0, game.sfx.length);
    for (const name of events) sound.play(name);

    if (game.run.mode === MODE_WON) best = Math.max(best, game.run.score);

    renderer.draw(game, best);
    renderer.update(game, best);
  }

  requestAnimationFrame(frame);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.run.mode === MODE_PLAY) game.run.mode = MODE_PAUSED;
  });
}

if (shot) runShot(shot);
else runGame();

// Exposed for the maker's own play-testing in the browser console.
window.__upfall = game;
