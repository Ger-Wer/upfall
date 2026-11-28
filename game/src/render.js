// Everything the player sees: the sky and its far islands, hand-painted block sprites, the
// skywright, mining sparkles, and the veils behind the screens.
//
// Two things keep this file drawable everywhere:
//   1. No ctx.translate / ctx.scale. Every world position is projected by hand with the camera:
//        screenX = (worldX - cam.x) * zoom + VIEW.width / 2
//        screenY = (worldY - cam.y) * zoom + VIEW.height / 2
//      and every shape is drawn at those absolute pixels. The player's mirror is coordinate math
//      too (the local x and y axes flip about the body centre), never a canvas transform.
//   2. No fillText / strokeText. Every word lives in the DOM overlay in game/index.html and is
//      refreshed by update() below: title, HUD, hints, screens, floating score numbers.
// Shapes are fillRect, polygons and full circles only.
import { AIR, BLOCKS, COLORS, GEM, GEMS, GLOOM, HOTBAR, LOAM, MOSS, PLAYER, SAND, SPARK, STONE, TILE, VIEW, WORLD } from './config.js';
import { MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { createRandom } from './random.js';

export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const ctx = canvas.getContext('2d');
  const sprites = buildSprites();
  const sky = buildSky();
  const farIslands = buildFarIslands();
  const stars = buildStars();
  const ui = bindUi();

  function draw(game) {
    const { run, world } = game;
    const cam = run.cam;
    const zoom = run.zoom;
    const shakeX = run.shake > 0 ? (Math.random() - 0.5) * run.shake * 16 : 0;
    const shakeY = run.shake > 0 ? (Math.random() - 0.5) * run.shake * 16 : 0;

    // The one projection used by everything below: world pixels in, canvas pixels out.
    const view = {
      zoom,
      sx: (wx) => (wx - cam.x) * zoom + VIEW.width / 2 + shakeX,
      sy: (wy) => (wy - cam.y) * zoom + VIEW.height / 2 + shakeY,
    };

    const layer = window.__layer ?? '';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);
    if (layer !== 'nosky') drawSky(ctx, sky, stars, farIslands, cam, run.time);

    const halfW = VIEW.width / 2 / zoom;
    const halfH = VIEW.height / 2 / zoom;
    const x0 = Math.max(0, Math.floor((cam.x - halfW) / TILE) - 1);
    const x1 = Math.min(WORLD.width - 1, Math.ceil((cam.x + halfW) / TILE) + 1);
    const y0 = Math.max(0, Math.floor((cam.y - halfH) / TILE) - 1);
    const y1 = Math.min(WORLD.height - 1, Math.ceil((cam.y + halfH) / TILE) + 1);

    drawTiles(ctx, game, sprites, view, x0, x1, y0, y1);
    drawGemGlow(ctx, world, view, run.gemPulse);
    drawTarget(ctx, game, view);
    drawParticles(ctx, run, view);
    drawPlayer(ctx, game, view);
    drawRays(ctx, game, view);

    if (layer !== 'novig') drawVignette(ctx);
    if (run.mode === MODE_TITLE) drawTitleVeil(ctx);
    else if (run.mode === MODE_WON) drawWinVeil(ctx);
    else if (run.mode === MODE_LOST) drawLostVeil(ctx, run);
    else if (run.mode === MODE_PAUSED) drawPauseVeil(ctx);
  }

  /** Push the run's numbers and screens into the DOM overlay. Called from the game loop. */
  function update(game, best) {
    const { run, player, world } = game;
    const layer = window.__layer ?? '';
    const titleMode = run.mode === MODE_TITLE;

    ui.title.classList.toggle('hidden', !titleMode);
    ui.paused.classList.toggle('hidden', run.mode !== MODE_PAUSED);
    ui.win.classList.toggle('hidden', run.mode !== MODE_WON);
    ui.lost.classList.toggle('hidden', run.mode !== MODE_LOST);
    ui.hud.classList.toggle('hidden', titleMode || layer === 'nohud');

    if (titleMode) {
      ui.titleBest.classList.toggle('hidden', !(best > 0));
      if (best > 0) ui.titleBest.textContent = `best score ${best}`;
      ui.floaters.replaceChildren();
      return;
    }

    ui.gems.textContent = String(run.gems);
    ui.dots.forEach((dot, i) => {
      dot.style.opacity = i < run.gems ? '1' : '0.25';
    });
    ui.score.textContent = String(run.score).padStart(4, '0');
    ui.time.textContent = formatTime(run.time);

    const ratio = Math.max(0, Math.min(1, player.air / 100));
    ui.airValue.textContent = `${Math.ceil(player.air)}%`;
    ui.airFill.style.width = `${Math.max(2, ratio * 100)}%`;
    ui.airFill.style.background = ratio > 0.55 ? '#63e6d2' : ratio > 0.28 ? '#ffd166' : '#ff6b7d';

    const gem = world.nearestGem(player.x, player.y);
    ui.nearest.classList.toggle('hidden', !gem);
    if (gem) {
      const px = player.x + player.w / 2;
      const py = player.y + player.h / 2;
      const dx = gem.x - px;
      const dy = gem.y - py;
      ui.dist.textContent = String(Math.round(Math.hypot(dx, dy)));
      ui.arrow.textContent = arrowFor(Math.atan2(dy, dx));
    }

    ui.slots.forEach((slot, i) => {
      slot.classList.toggle('selected', i === run.slot);
      ui.counts[i].textContent = String(run.pack[HOTBAR[i]] ?? 0);
    });

    if (run.toast) {
      const alpha = Math.min(1, run.toast.life * 2, (run.toast.max - run.toast.life) * 3);
      ui.toast.classList.remove('hidden');
      ui.toast.style.opacity = String(Math.max(0, alpha));
      ui.toast.textContent = run.toast.text;
    } else {
      ui.toast.classList.add('hidden');
    }

    if (run.mode === MODE_WON) {
      ui.winStats.textContent = `time ${formatTime(run.time)}     score ${run.score}${best > 0 ? `     best ${best}` : ''}`;
    } else if (run.mode === MODE_LOST) {
      ui.lostReason.textContent = run.reason === 'air' ? 'Your air ran out over the gulf.' : 'You fell into the gulf between the islands.';
      ui.lostStats.textContent = `gems ${run.gems}/${GEMS}     score ${run.score}`;
    }

    // Floating "+300" numbers still live in world space; project them without the shake.
    const zoom = run.zoom;
    const cam = run.cam;
    const parts = run.floaters.map((f) => {
      const sx = (f.x * TILE - cam.x) * zoom + VIEW.width / 2;
      const sy = (f.y * TILE - cam.y) * zoom + VIEW.height / 2 - (1 - f.life / f.max) * 26;
      const span = document.createElement('span');
      span.className = 'floater';
      span.textContent = f.text;
      span.style.left = `${sx - 70}px`;
      span.style.top = `${sy - 12}px`;
      span.style.color = f.color;
      span.style.opacity = String(Math.max(0, f.life / f.max));
      return span;
    });
    ui.floaters.replaceChildren(...parts);
  }

  return { draw, update };
}

function bindUi() {
  const byId = (id) => document.getElementById(id);
  const slots = Array.from(document.querySelectorAll('#hud-hotbar .slot'));
  return {
    hud: byId('hud'),
    gems: byId('hud-gems'),
    dots: Array.from(document.querySelectorAll('#hud-dots span')),
    score: byId('hud-score'),
    time: byId('hud-time'),
    airValue: byId('hud-air'),
    airFill: byId('hud-air-fill'),
    nearest: byId('hud-nearest'),
    dist: byId('hud-dist'),
    arrow: byId('hud-arrow'),
    slots,
    counts: slots.map((slot) => slot.querySelector('.slot-count')),
    toast: byId('hud-toast'),
    floaters: byId('floaters'),
    title: byId('title'),
    titleBest: byId('title-best'),
    win: byId('win'),
    winStats: byId('win-stats'),
    lost: byId('lost'),
    lostReason: byId('lost-reason'),
    lostStats: byId('lost-stats'),
    paused: byId('paused'),
  };
}

// ---------------------------------------------------------------------------------------------
// Sprites: every block is painted here, in three variants, from its colours in config.js.
// These are offscreen canvases, painted once and blitted with drawImage.
// ---------------------------------------------------------------------------------------------

function buildSprites() {
  const table = [];
  for (let id = 0; id < BLOCKS.length; id += 1) {
    const block = BLOCKS[id];
    if (!block.paint) continue;
    const variants = [];
    for (let v = 0; v < 3; v += 1) variants.push(paintBlock(id, block.paint, v));
    table[id] = variants;
  }
  return table;
}

function paintBlock(id, paint, variant) {
  const c = document.createElement('canvas');
  c.width = TILE;
  c.height = TILE;
  const g = c.getContext('2d');
  const random = createRandom(991 * (id + 3) + variant * 71);
  g.fillStyle = paint.base;
  g.fillRect(0, 0, TILE, TILE);

  // soft light from the upper left, and a darker shelf along the bottom
  const grad = g.createLinearGradient(0, 0, TILE, TILE);
  grad.addColorStop(0, 'rgba(255,255,255,0.14)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.22)');
  g.fillStyle = grad;
  g.fillRect(0, 0, TILE, TILE);

  if (id === STONE) {
    g.fillStyle = paint.shade;
    for (let i = 0; i < 5; i += 1) {
      const x = 3 + random() * 25;
      const y = 4 + random() * 24;
      g.fillRect(x, y, 3 + random() * 4, 2);
    }
    g.strokeStyle = paint.dark;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(4 + variant * 2, 6);
    g.lineTo(11, 12 + variant);
    g.lineTo(7, 22);
    g.stroke();
    g.fillStyle = paint.light;
    g.fillRect(2, 2, 5, 2);
    g.fillRect(22, 20, 5, 2);
  } else if (id === LOAM) {
    g.fillStyle = paint.shade;
    for (let i = 0; i < 6; i += 1) {
      const x = 3 + random() * 26;
      const y = 4 + random() * 25;
      g.beginPath();
      g.ellipse(x, y, 1.4 + random() * 1.6, 1 + random() * 1.2, random() * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = paint.light;
    for (let i = 0; i < 3; i += 1) g.fillRect(3 + random() * 25, 3 + random() * 24, 2, 1);
  } else if (id === MOSS) {
    g.fillStyle = paint.shade;
    g.fillRect(0, 0, TILE, TILE);
    g.fillStyle = paint.base;
    for (let i = 0; i < 6; i += 1) {
      g.beginPath();
      g.ellipse(2 + random() * 28, 2 + random() * 28, 3.5 + random() * 2, 2.6 + random() * 1.6, random() * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = paint.light;
    for (let i = 0; i < 7; i += 1) g.fillRect(2 + random() * 27, 2 + random() * 26, 1.5, 2 + random() * 3);
    // hanging fringe along the lower edge: this is what a ceiling island wears
    g.strokeStyle = paint.dark;
    for (let i = 0; i < 4; i += 1) {
      const x = 3 + i * 8 + variant;
      g.beginPath();
      g.moveTo(x, 27);
      g.lineTo(x + 1, 32 - random() * 3);
      g.stroke();
    }
    g.fillStyle = 'rgba(255,255,255,0.10)';
    g.fillRect(0, 0, TILE, 3);
  } else if (id === SAND) {
    g.fillStyle = paint.light;
    for (let i = 0; i < 22; i += 1) g.fillRect(2 + random() * 29, 2 + random() * 29, 1.5, 1.5);
    g.fillStyle = paint.dark;
    for (let i = 0; i < 10; i += 1) g.fillRect(2 + random() * 29, 2 + random() * 29, 1, 1);
    g.strokeStyle = 'rgba(120,100,60,0.45)';
    g.beginPath();
    g.moveTo(2, 22 + variant);
    g.lineTo(16, 20 + variant);
    g.lineTo(30, 24);
    g.stroke();
  } else if (id === GEM) {
    g.fillStyle = paint.dark;
    g.fillRect(0, 0, TILE, TILE);
    g.fillStyle = 'rgba(10,20,30,0.55)';
    g.fillRect(2, 2, 28, 28);
    const gemGrad = g.createLinearGradient(6, 4, 26, 28);
    gemGrad.addColorStop(0, paint.light);
    gemGrad.addColorStop(0.5, paint.base);
    gemGrad.addColorStop(1, paint.dark);
    g.fillStyle = gemGrad;
    g.beginPath();
    g.moveTo(16, 3);
    g.lineTo(27, 13);
    g.lineTo(16, 30);
    g.lineTo(5, 13);
    g.closePath();
    g.fill();
    g.strokeStyle = paint.light;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(16, 4);
    g.lineTo(11, 13);
    g.lineTo(16, 27);
    g.moveTo(16, 4);
    g.lineTo(21, 13);
    g.lineTo(16, 27);
    g.moveTo(6, 13);
    g.lineTo(26, 13);
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.fillRect(13, 8, 3, 3);
  } else if (id === SPARK) {
    g.fillStyle = paint.dark;
    g.fillRect(0, 0, TILE, TILE);
    g.fillStyle = paint.base;
    for (let i = 0; i < 5; i += 1) {
      g.fillRect(2 + random() * 22, 2 + random() * 24, 4 + random() * 5, 3 + random() * 3);
    }
    for (let i = 0; i < 4; i += 1) {
      const x = 4 + random() * 24;
      const y = 4 + random() * 24;
      const glow = g.createRadialGradient(x, y, 0, x, y, 5);
      glow.addColorStop(0, paint.light);
      glow.addColorStop(0.45, paint.shade);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = glow;
      g.fillRect(x - 6, y - 6, 12, 12);
    }
  } else if (id === GLOOM) {
    g.fillStyle = paint.base;
    g.fillRect(0, 0, TILE, TILE);
    g.fillStyle = paint.light;
    for (let i = 0; i < 4; i += 1) g.fillRect(3 + random() * 25, 3 + random() * 25, 2, 2);
    g.strokeStyle = paint.shade;
    g.beginPath();
    g.moveTo(0, 8 + variant * 6);
    g.lineTo(12, 12 + variant * 4);
    g.lineTo(20, 9 + variant * 5);
    g.stroke();
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.fillRect(0, 26, TILE, 6);
  }

  g.strokeStyle = 'rgba(0,0,0,0.16)';
  g.lineWidth = 1;
  g.strokeRect(0.5, 0.5, TILE - 1, TILE - 1);
  return c;
}

// ---------------------------------------------------------------------------------------------
// Sky, distant islands, clouds, stars
// ---------------------------------------------------------------------------------------------

function buildSky() {
  const c = document.createElement('canvas');
  c.width = VIEW.width;
  c.height = VIEW.height;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, '#080b22');
  grad.addColorStop(0.38, COLORS.skyTop);
  grad.addColorStop(0.66, COLORS.skyMid);
  grad.addColorStop(0.88, '#6d4a72');
  grad.addColorStop(1, '#c07a62');
  g.fillStyle = grad;
  g.fillRect(0, 0, VIEW.width, VIEW.height);

  // a low sun hanging in the gulf
  const sun = g.createRadialGradient(1000, 610, 6, 1000, 610, 220);
  sun.addColorStop(0, 'rgba(255,228,168,0.85)');
  sun.addColorStop(0.2, 'rgba(255,180,120,0.28)');
  sun.addColorStop(1, 'rgba(255,160,110,0)');
  g.fillStyle = sun;
  g.fillRect(760, 370, 480, 350);
  g.fillStyle = '#ffe9b8';
  g.beginPath();
  g.arc(1000, 610, 34, 0, Math.PI * 2);
  g.fill();

  // a pale sister moon
  g.fillStyle = 'rgba(190,220,255,0.55)';
  g.beginPath();
  g.arc(232, 120, 26, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(40,40,80,0.35)';
  g.beginPath();
  g.arc(224, 113, 6, 0, Math.PI * 2);
  g.arc(240, 128, 4, 0, Math.PI * 2);
  g.fill();
  return c;
}

function buildStars() {
  const random = createRandom(1337);
  const list = [];
  for (let i = 0; i < 190; i += 1) {
    list.push({ x: random() * VIEW.width, y: random() * VIEW.height * 0.7, r: random() < 0.12 ? 1.6 : 0.9, a: 0.25 + random() * 0.7 });
  }
  return list;
}

function buildFarIslands() {
  const random = createRandom(4242);
  const list = [];
  for (let i = 0; i < 9; i += 1) {
    const w = 90 + random() * 240;
    const h = 26 + random() * 60;
    const points = [];
    const steps = 7;
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      points.push({
        x: w * t,
        y: Math.sin(t * Math.PI) * -h * (0.4 + random() * 0.6) + (random() - 0.5) * 8,
      });
    }
    list.push({
      x: random() * 3400,
      y: 70 + random() * 470,
      w,
      h,
      points,
      alpha: 0.05 + random() * 0.08,
      scale: 0.45 + random() * 0.55,
      tufts: Math.floor(2 + random() * 4),
    });
  }
  return list;
}

function drawSky(ctx, skyCanvas, stars, farIslands, cam, time) {
  ctx.drawImage(skyCanvas, 0, 0);
  for (const star of stars) {
    const twinkle = 0.6 + 0.4 * Math.sin(time * 1.5 + star.x);
    ctx.globalAlpha = star.a * twinkle;
    ctx.fillStyle = '#dce8ff';
    ctx.fillRect(star.x, star.y, star.r, star.r);
  }
  ctx.globalAlpha = 1;

  // far islands drift at a fraction of the camera's speed
  for (const isle of farIslands) {
    const px = ((isle.x - cam.x * 0.18) % 3600 + 3600) % 3600 - 400;
    const py = isle.y - cam.y * 0.1 + 60;
    if (px < -400 || px > VIEW.width + 400 || py < -200 || py > VIEW.height + 200) continue;
    ctx.globalAlpha = isle.alpha;
    ctx.fillStyle = '#9fb2e8';
    ctx.beginPath();
    ctx.moveTo(px, py + 40);
    for (const p of isle.points) ctx.lineTo(px + p.x, py + p.y);
    ctx.lineTo(px + isle.w, py + 46);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // soft cloud ribbons
  ctx.globalAlpha = 0.1;
  ctx.fillStyle = '#ffdcc0';
  for (let i = 0; i < 4; i += 1) {
    const x = ((i * 460 - cam.x * 0.08) % (VIEW.width + 600) + VIEW.width + 600) % (VIEW.width + 600) - 300;
    const y = 130 + i * 130 - cam.y * 0.05;
    blob(ctx, x, y, 210, 22, 26);
    blob(ctx, x + 120, y - 14, 120, 16, 22);
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------------------------
// The world
// ---------------------------------------------------------------------------------------------

function drawTiles(ctx, game, sprites, view, x0, x1, y0, y1) {
  const { world } = game;
  const size = TILE * view.zoom;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const block = world.get(x, y);
      if (block === AIR) continue;
      const variants = sprites[block];
      if (!variants) continue;
      const variant = (x * 7 + y * 13 + (x * y) % 5) % 3;
      const px = view.sx(x * TILE);
      const py = view.sy(y * TILE);
      // half a pixel of overlap keeps neighbouring tiles from showing a hairline seam
      ctx.drawImage(variants[variant], px, py, size + 0.5, size + 0.5);

      const face = world.surfaceAt[x] <= y && world.surfaceAt[x] < WORLD.height ? y - world.surfaceAt[x] : -1;
      const under = world.underAt[x] >= 0 ? world.underAt[x] - y : -1;
      const depth = face >= 0 ? face : under >= 0 ? under : -1;
      if (depth > 1) {
        ctx.fillStyle = `rgba(4,6,18,${Math.min(0.5, depth * 0.045)})`;
        ctx.fillRect(px, py, size + 0.5, size + 0.5);
      }
    }
  }
}

function drawGemGlow(ctx, world, view, pulse) {
  for (const gem of world.gems) {
    if (gem.found) continue;
    const gx = view.sx(gem.x * TILE + TILE / 2);
    const gy = view.sy(gem.y * TILE + TILE / 2);
    const radius = (74 + pulse * 40 + Math.sin(gem.x + Date.now() / 700) * 6) * view.zoom;
    if (gx < -radius || gx > VIEW.width + radius || gy < -radius || gy > VIEW.height + radius) continue;
    const glow = ctx.createRadialGradient(gx, gy, 2 * view.zoom, gx, gy, radius);
    glow.addColorStop(0, 'rgba(120,255,240,0.55)');
    glow.addColorStop(0.4, 'rgba(60,220,220,0.18)');
    glow.addColorStop(1, 'rgba(60,180,220,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(gx - radius, gy - radius, radius * 2, radius * 2);
  }
}

function drawTarget(ctx, game, view) {
  const { run, world } = game;
  if (run.mode !== MODE_PLAY) return;
  const { x, y } = run.target;
  if (x < 0 || y < 0 || x >= world.width || y >= world.height) return;
  const block = world.get(x, y);
  const reach = Math.hypot(x + 0.5 - (game.player.x + game.player.w / 2), y + 0.5 - (game.player.y + game.player.h / 2)) <= PLAYER.reach;
  if (!reach) return;
  const canMine = block !== AIR && block !== GLOOM;
  const canPlace = block === AIR && (run.pack[HOTBAR[run.slot]] ?? 0) > 0;
  if (!canMine && !canPlace) return;

  const px = view.sx(x * TILE);
  const py = view.sy(y * TILE);
  const size = TILE * view.zoom;
  const inset = (1.5 + Math.sin(Date.now() / 160) * 0.8) * view.zoom;
  const thick = Math.max(1, 2 * view.zoom);
  const color = canMine ? 'rgba(255,220,140,0.9)' : 'rgba(120,240,220,0.9)';

  ctx.globalAlpha = 0.14;
  ctx.fillStyle = canMine ? '#ffd27a' : '#7ff4e0';
  ctx.fillRect(px, py, size, size);
  ctx.globalAlpha = 1;

  ctx.fillStyle = color;
  ctx.fillRect(px + inset, py + inset, size - inset * 2, thick);
  ctx.fillRect(px + inset, py + size - inset - thick, size - inset * 2, thick);
  ctx.fillRect(px + inset, py + inset, thick, size - inset * 2);
  ctx.fillRect(px + size - inset - thick, py + inset, thick, size - inset * 2);
}

function drawParticles(ctx, run, view) {
  for (const p of run.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.max));
    ctx.fillStyle = p.color;
    const size = p.size * view.zoom;
    ctx.fillRect(view.sx(p.x * TILE) - size / 2, view.sy(p.y * TILE) - size / 2, size, size);
  }
  ctx.globalAlpha = 1;
}

function drawRays(ctx, game, view) {
  const { player, run } = game;
  if (run.gemPulse <= 0) return;
  const cx = view.sx((player.x + player.w / 2) * TILE);
  const cy = view.sy((player.y + player.h / 2) * TILE);
  const radius = ((1 - run.gemPulse) * 120 + 20) * view.zoom;
  ctx.globalAlpha = run.gemPulse * 0.5;
  ring(ctx, cx, cy, radius, Math.max(1.5, 2 * view.zoom), '#7ff4e4');
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------------------------
// The skywright. The body is drawn in its own local space (origin at its centre, top negative),
// then mirrored by coordinate math: local x scales by facing, local y by gravity.
// ---------------------------------------------------------------------------------------------

function drawPlayer(ctx, game, view) {
  const { player } = game;
  const zoom = view.zoom;
  const cx = view.sx((player.x + player.w / 2) * TILE);
  const cy = view.sy((player.y + player.h / 2) * TILE);
  const h = player.h * TILE;
  const w = player.w * TILE;
  const walk = Math.sin(player.walk * 9);
  const top = -h / 2;

  const lx = (value) => cx + value * player.facing * zoom;
  const ly = (value) => cy + value * player.gravity * zoom;

  // lantern light around the body
  const glowRadius = 92 * zoom;
  const glow = ctx.createRadialGradient(cx, cy, 4 * zoom, cx, cy, glowRadius);
  glow.addColorStop(0, 'rgba(255,206,130,0.16)');
  glow.addColorStop(1, 'rgba(255,206,130,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - glowRadius, cy - glowRadius, glowRadius * 2, glowRadius * 2);

  const box = (x, y, bw, bh, fill) => {
    ctx.fillStyle = fill;
    const ax = lx(x);
    const bx = lx(x + bw);
    const ay = ly(y);
    const by = ly(y + bh);
    ctx.fillRect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay));
  };
  const shape = (points, fill) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 1) {
      const x = lx(points[i][0]);
      const y = ly(points[i][1]);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  };
  const dome = (radius, centerY, from, to) => {
    const points = [];
    for (let i = 0; i <= 12; i += 1) {
      const a = from + (to - from) * (i / 12);
      points.push([Math.cos(a) * radius, centerY + Math.sin(a) * radius]);
    }
    return points;
  };

  // scarf, streaming the way the player moves
  const flutter = Math.sin(player.walk * 5 + Date.now() / 220) * 3;
  const tail = -w * 0.95 - Math.abs(player.vx) * 1.8;
  shape(
    [
      [-w * 0.18, top + 14],
      [tail, top + 18 + flutter],
      [tail, top + 27 + flutter * 1.6],
      [-w * 0.18, top + 22],
    ],
    '#ff8a5c',
  );

  // legs
  box(-8, h / 2 - 16 + walk * 2, 7, 15, '#243b55');
  box(1, h / 2 - 16 - walk * 2, 7, 15, '#243b55');
  box(-9, h / 2 - 3 + walk * 2, 9, 4, '#152436');
  box(0, h / 2 - 3 - walk * 2, 9, 4, '#152436');

  // coat
  const coat = ctx.createLinearGradient(lx(0), ly(top), lx(0), ly(h / 2));
  coat.addColorStop(0, '#386b7e');
  coat.addColorStop(1, '#1f4157');
  shape(chamfer(-w / 2, top + 14, w, h - 34, 6), coat);
  box(-w / 2 + 2, top + 14, 3, h - 36, '#5cd6c4');
  box(-w / 2, h / 2 - 24, w, 4, '#e6c07a');

  // hood and head
  shape(dome(11, top + 11, Math.PI, Math.PI * 2), '#173246');
  shape(dome(8, top + 11, 0, Math.PI), '#e6b789');
  box(-11, top + 3, 22, 6, '#173246');
  // goggles
  box(-7, top + 9, 14, 5, '#0e1d2c');
  box(-6, top + 10, 5, 3, '#79f2e2');
  box(1, top + 10, 5, 3, '#79f2e2');

  // the lantern at the hip
  shape(
    [
      [w / 2 + 0, top + 24],
      [w / 2 + 2, top + 24],
      [w / 2 + 6, top + 31],
      [w / 2 + 4, top + 31],
    ],
    '#c9a066',
  );
  const lamp = ctx.createRadialGradient(lx(w / 2 + 5), ly(top + 36), 0, lx(w / 2 + 5), ly(top + 36), 12 * zoom);
  lamp.addColorStop(0, '#fff3c4');
  lamp.addColorStop(0.45, 'rgba(255,196,94,0.8)');
  lamp.addColorStop(1, 'rgba(255,170,60,0)');
  ctx.fillStyle = lamp;
  const lampX = lx(w / 2 - 8);
  const lampY = ly(top + 23);
  const lampW = 26 * zoom;
  ctx.fillRect(Math.min(lampX, lampX + lampW), Math.min(lampY, lampY + lampW), lampW, lampW);

  // air bubbles when low on air
  if (player.air < 30 && game.run.mode === MODE_PLAY) {
    const t = Date.now() / 260;
    for (let i = 0; i < 3; i += 1) {
      const alpha = 0.5 + 0.3 * Math.sin(t + i);
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.fillStyle = '#bfefff';
      const bx = lx(Math.sin(t + i * 2) * 14);
      const by = ly(-h / 2 - 14 - i * 7 - ((t * 6) % 10));
      circle(ctx, bx, by, (2 + i) * zoom);
    }
    ctx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------------------------------------
// Veils and the vignette: flat colour and gradients only, no words.
// ---------------------------------------------------------------------------------------------

function drawVignette(ctx) {
  const vig = ctx.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.35, VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.95);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,10,0.45)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function drawTitleVeil(ctx) {
  const veil = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  veil.addColorStop(0, 'rgba(6,8,20,0.55)');
  veil.addColorStop(0.45, 'rgba(6,8,20,0.62)');
  veil.addColorStop(1, 'rgba(6,8,20,0.9)');
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function drawPauseVeil(ctx) {
  ctx.fillStyle = 'rgba(5,8,18,0.7)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function drawWinVeil(ctx) {
  ctx.fillStyle = 'rgba(6,14,24,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // rays behind the card, built as triangles around the centre (no rotate)
  const cx = VIEW.width / 2;
  const cy = 300;
  ctx.globalAlpha = 0.15;
  for (let i = 0; i < 14; i += 1) {
    const a = (i / 14) * Math.PI * 2;
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    const px = -uy * 70;
    const py = ux * 70;
    ctx.fillStyle = i % 2 ? '#63e6d2' : '#ffd27a';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + ux * 460 + px, cy + uy * 460 + py);
    ctx.lineTo(cx + ux * 460 - px, cy + uy * 460 - py);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawLostVeil(ctx, run) {
  const fade = Math.min(1, run.deathT * 1.4);
  ctx.fillStyle = `rgba(4,5,12,${0.55 * fade})`;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

// ---------------------------------------------------------------------------------------------
// Small shape helpers: absolute pixels, filled polygons, full circles.
// ---------------------------------------------------------------------------------------------

/** An ellipse as a filled polygon, so no ctx.ellipse is needed. */
function blob(ctx, cx, cy, rx, ry, steps) {
  ctx.beginPath();
  for (let i = 0; i < steps; i += 1) {
    const a = (i / steps) * Math.PI * 2;
    const x = cx + Math.cos(a) * rx;
    const y = cy + Math.sin(a) * ry;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

/** A circle, filled. Sampling points keeps it usable even where arcs are not. */
function circle(ctx, cx, cy, radius) {
  blob(ctx, cx, cy, radius, radius, 20);
}

/** An annulus as one polygon: outer rim forward, inner rim back. */
function ring(ctx, cx, cy, radius, width, color) {
  const steps = 48;
  const inner = Math.max(0.5, radius - width);
  ctx.beginPath();
  for (let i = 0; i < steps; i += 1) {
    const a = (i / steps) * Math.PI * 2;
    const x = cx + Math.cos(a) * radius;
    const y = cy + Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  for (let i = steps - 1; i >= 0; i -= 1) {
    const a = (i / steps) * Math.PI * 2;
    ctx.lineTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

/** An eight-point chamfered rectangle, the closest thing to a rounded corner without arcTo. */
function chamfer(x, y, w, h, r) {
  return [
    [x + r, y],
    [x + w - r, y],
    [x + w, y + r],
    [x + w, y + h - r],
    [x + w - r, y + h],
    [x + r, y + h],
    [x, y + h - r],
    [x, y + r],
  ];
}

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** The compass glyph for the nearest gem, by screen angle (y grows downward). */
function arrowFor(angle) {
  const glyphs = ['\u25B6', '\u25E2', '\u25BC', '\u25E3', '\u25C0', '\u25E4', '\u25B2', '\u25E5'];
  const turn = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const index = Math.round(turn / (Math.PI / 4)) % 8;
  return glyphs[index];
}
