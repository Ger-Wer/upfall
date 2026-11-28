// Keyboard and mouse: held keys for movement, edge presses for flipping, restarting, the hotbar,
// and the pointer in canvas pixels for mining and placing.
import { TILE, VIEW } from './config.js';

const MOVE_KEYS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  jump: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const mouse = { x: VIEW.width / 2, y: VIEW.height / 2, left: false, right: false, inside: false };
  let wheelSlot = 0;

  const down = (code) => held.has(code);
  const isDown = (codes) => codes.some(down);

  window.addEventListener('keydown', (event) => {
    if (event.repeat) {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
      return;
    }
    held.add(event.code);
    pressed.add(event.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Digit1', 'Digit2', 'Digit3'].includes(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => {
    held.clear();
    mouse.left = false;
    mouse.right = false;
  });

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / VIEW.width, rect.height / VIEW.height);
    const offsetX = rect.left + (rect.width - VIEW.width * scale) / 2;
    const offsetY = rect.top + (rect.height - VIEW.height * scale) / 2;
    return {
      x: (event.clientX - offsetX) / scale,
      y: (event.clientY - offsetY) / scale,
    };
  }

  canvas.addEventListener('mousemove', (event) => {
    const point = canvasPoint(event);
    mouse.x = point.x;
    mouse.y = point.y;
    mouse.inside = true;
  });
  canvas.addEventListener('mousedown', (event) => {
    const point = canvasPoint(event);
    mouse.x = point.x;
    mouse.y = point.y;
    if (event.button === 0) {
      mouse.left = true;
      pressed.add('Mouse0');
    }
    if (event.button === 2) mouse.right = true;
    event.preventDefault();
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) mouse.left = false;
    if (event.button === 2) mouse.right = false;
  });
  canvas.addEventListener('mouseleave', () => {
    mouse.inside = false;
    mouse.left = false;
    mouse.right = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('wheel', (event) => {
    wheelSlot += Math.sign(event.deltaY);
    event.preventDefault();
  }, { passive: false });

  return {
    mouse,
    held,

    /** True once per physical press of any of these codes. */
    consume(...codes) {
      let hit = false;
      for (const code of codes) {
        if (pressed.has(code)) {
          hit = true;
          pressed.delete(code);
        }
      }
      return hit;
    },

    /** Any key press at all, for the title screen's "press any key". */
    consumeAny() {
      if (pressed.size === 0) return false;
      pressed.clear();
      return true;
    },

    clearPressed() {
      pressed.clear();
    },

    move() {
      let move = 0;
      if (isDown(MOVE_KEYS.left)) move -= 1;
      if (isDown(MOVE_KEYS.right)) move += 1;
      return move;
    },

    jump() {
      return isDown(MOVE_KEYS.jump);
    },

    downHeld() {
      return isDown(MOVE_KEYS.down);
    },

    /** An absolute hotbar slot from a digit press (1 -> 0, 2 -> 1, 3 -> 2), or -1. */
    slot() {
      if (pressed.delete('Digit1')) return 0;
      if (pressed.delete('Digit2')) return 1;
      if (pressed.delete('Digit3')) return 2;
      return -1;
    },

    /** The wheel's step this frame (+1 or -1, already summed), or 0; the run cycles the slot by it. */
    wheelDelta() {
      if (wheelSlot === 0) return 0;
      const dir = Math.sign(wheelSlot);
      wheelSlot = 0;
      return dir;
    },

    clearWheel() {
      wheelSlot = 0;
    },
  };
}

/** Screen point -> the tile under it, using the run's camera and zoom. */
export function screenToTile(mouse, cam) {
  const wx = (mouse.x - VIEW.width / 2) / cam.zoom + cam.x;
  const wy = (mouse.y - VIEW.height / 2) / cam.zoom + cam.y;
  return { x: Math.floor(wx / 32), y: Math.floor(wy / 32) };
}
