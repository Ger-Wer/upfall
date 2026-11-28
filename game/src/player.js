// The skywright: a body that falls the way gravity points, jumps away from the floor, and can
// turn gravity over mid-air. Air is spent away from the islands and refilled on them.
import { AIR, PLAYER } from './config.js';

export function createPlayer(world) {
  return {
    x: world.spawn.x,
    y: world.spawn.y - PLAYER.height + 0.2,
    w: PLAYER.width,
    h: PLAYER.height,
    vx: 0,
    vy: 0,
    gravity: 1,
    onGround: false,
    air: AIR.max,
    flipTimer: 0,
    coyote: 0,
    facing: 1,
    walk: 0,
  };
}

/** Is the body standing on (or hanging from) solid ground? */
export function grounded(world, body) {
  const g = body.gravity;
  const y = g > 0 ? body.y + body.h + 0.04 : body.y - 0.04;
  const x0 = Math.floor(body.x + 0.08);
  const x1 = Math.floor(body.x + body.w - 0.08);
  return world.isSolid(x0, y) || world.isSolid(x1, y);
}

/** True when any solid tile sits within `reach` tiles of the body. */
export function nearSolid(world, body, reach) {
  const x0 = Math.floor(body.x - reach);
  const x1 = Math.floor(body.x + body.w + reach);
  const y0 = Math.floor(body.y - reach);
  const y1 = Math.floor(body.y + body.h + reach);
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) if (world.isSolid(x, y)) return true;
  }
  return false;
}

/**
 * Advance the body one step. `controls` has move (-1..1), jump (held) and flip (edge).
 * Returns an event string when something worth a sound happened.
 */
export function stepPlayer(world, body, controls, dt) {
  const g = body.gravity;
  let event = null;

  // --- sideways: accelerate toward the input, then drag to a stop ---
  const target = controls.move * PLAYER.speed;
  const rate = controls.move !== 0 ? PLAYER.accel : PLAYER.friction;
  if (body.vx < target) body.vx = Math.min(target, body.vx + rate * dt);
  else if (body.vx > target) body.vx = Math.max(target, body.vx - rate * dt);
  if (controls.move !== 0) body.facing = controls.move;

  // --- the flip: reverse gravity, cancel some fall, kick toward the new floor ---
  body.flipTimer = Math.max(0, body.flipTimer - dt);
  if (controls.flip && body.flipTimer <= 0) {
    body.gravity = -g;
    body.vy = -body.vy * 0.32 + body.gravity * 3.4;
    body.flipTimer = PLAYER.flipCooldown;
    body.coyote = 0;
    event = body.gravity < 0 ? 'flip-up' : 'flip-down';
  }

  // --- jump away from the floor we are held to ---
  const flat = grounded(world, body);
  body.coyote = flat ? 0.12 : Math.max(0, body.coyote - dt);
  if (controls.jump && body.coyote > 0) {
    body.vy = -body.gravity * PLAYER.jump;
    body.coyote = 0;
    body.onGround = false;
    event = 'jump';
  }

  body.vy += body.gravity * PLAYER.gravity * dt;
  body.vy = Math.max(-PLAYER.maxFall, Math.min(PLAYER.maxFall, body.vy));

  // --- move, resolving each axis against the tiles ---
  body.x += body.vx * dt;
  resolveAxis(world, body, 'x');
  body.y += body.vy * dt;
  const landed = resolveAxis(world, body, 'y');

  body.onGround = grounded(world, body);
  if (landed && body.coyote <= 0) {
    body.coyote = 0.12;
    if (landed === 'floor') event = 'land';
  }

  // --- air: spend it away from the islands, refill it on them ---
  const inAir = !body.onGround && !nearSolid(world, body, 2.4);
  if (body.onGround) body.air = Math.min(AIR.max, body.air + AIR.refill * dt);
  else if (!inAir) body.air = Math.min(AIR.max, body.air + AIR.nearSolid * dt);
  else body.air = Math.max(0, body.air - (AIR.drainSky + AIR.drainAir) * dt);

  body.walk += Math.abs(body.vx) * dt;
  return event;
}

/** Push the body out of any solid tile it entered on one axis. */
function resolveAxis(world, body, axis) {
  const { x, y, w, h } = body;
  const x0 = Math.floor(x + 0.001);
  const x1 = Math.floor(x + w - 0.001);
  const y0 = Math.floor(y + 0.001);
  const y1 = Math.floor(y + h - 0.001);
  for (let ty = y0; ty <= y1; ty += 1) {
    for (let tx = x0; tx <= x1; tx += 1) {
      if (!world.isSolid(tx, ty)) continue;
      if (axis === 'x') {
        if (body.vx > 0) body.x = tx - w;
        else if (body.vx < 0) body.x = tx + 1;
        body.vx = 0;
      } else if (body.vy > 0) {
        body.y = ty - h;
        body.vy = 0;
        return body.gravity > 0 ? 'floor' : 'crown';
      } else if (body.vy < 0) {
        body.y = ty + 1;
        body.vy = 0;
        return body.gravity > 0 ? 'crown' : 'floor';
      }
    }
  }
  return null;
}
