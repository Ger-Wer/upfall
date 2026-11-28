// Upfall's tuning numbers and block kinds in one place. Lengths are in tiles, time in seconds.

/** Fixed simulation step. */
export const STEP = 1 / 60;
/** The drawing surface; the canvas is letterboxed into the window. */
export const VIEW = { width: 1280, height: 720 };
/** One tile on screen, in pixels. */
export const TILE = 32;
/** The world's size in tiles: a wide sky with an island below and one hanging above. */
export const WORLD = { width: 96, height: 64 };

/** How many sky-gems a run needs, three buried below and three in the ceiling island. */
export const GEMS = 6;
export const GEMS_BELOW = 3;
export const GEMS_ABOVE = 3;

/** Air: a crossing is a breath, and a botched one is a lungful. */
export const AIR = { max: 100, drainSky: 30, drainAir: 6, refill: 60, nearSolid: 10, gem: 25 };

export const MOSS = 1;
export const LOAM = 2;
export const STONE = 3;
export const SAND = 4;
export const GEM = 5;
export const SPARK = 6;
export const GLOOM = 7;

/**
 * Every block kind: its name, colours for the sprite painter, whether it is solid,
 * whether it is loose (falls the way gravity points) and whether a pick can break it.
 */
export const BLOCKS = [
  { name: 'Sky', solid: false, loose: false, hard: true, paint: null },
  { name: 'Hangmoss', solid: true, loose: false, hard: false, paint: { base: '#3f8a54', light: '#63b06c', dark: '#255c3a', shade: '#2c6b45' } },
  { name: 'Loam', solid: true, loose: false, hard: false, paint: { base: '#8a5c3b', light: '#a9754c', dark: '#5d3a26', shade: '#6f4830' } },
  { name: 'Slate', solid: true, loose: false, hard: false, paint: { base: '#6c7489', light: '#8a93a8', dark: '#454c60', shade: '#525a70' } },
  { name: 'Drift', solid: true, loose: true, hard: false, paint: { base: '#d6c48b', light: '#efe0ae', dark: '#a3915f', shade: '#bfae78' } },
  { name: 'Skygem', solid: true, loose: false, hard: false, paint: { base: '#4fe0d0', light: '#d4fffa', dark: '#1a8f9e', shade: '#2fc4c0' } },
  { name: 'Emberstone', solid: true, loose: false, hard: false, paint: { base: '#4a4054', light: '#ffb457', dark: '#2c2436', shade: '#c56a2e' } },
  { name: 'Gloomrock', solid: true, loose: false, hard: true, paint: { base: '#2a2b3d', light: '#3d3f57', dark: '#17182a', shade: '#212236' } },
];

/** The blocks a player can place, in hotbar order (keys 1 to 3). */
export const HOTBAR = [LOAM, STONE, SAND];
/** What mining a block hands back: the block that goes into the pack. */
export const DROPS = { [MOSS]: LOAM, [LOAM]: LOAM, [STONE]: STONE, [SAND]: SAND, [SPARK]: STONE };

export const PLAYER = {
  width: 0.72,
  height: 1.78,
  speed: 7.4,
  accel: 70,
  friction: 54,
  jump: 13.4,
  gravity: 46,
  maxFall: 27,
  reach: 5.2,
  flipCooldown: 0.24,
};

export const SCORE = { gem: 300, spark: 40, mined: 2, placed: 3, winAir: 4 };

/** Palette shared by the renderer and the HUD. */
export const COLORS = {
  skyTop: '#0d1230',
  skyMid: '#2b2f63',
  skyLow: '#8a5c74',
  horizon: '#e0a06a',
  sun: '#ffe6a6',
  void: '#05060f',
  ink: '#eaf0ff',
  dim: '#9aa6c8',
  panel: 'rgba(12,14,30,0.72)',
  accent: '#5fe3d0',
  gold: '#ffc46b',
  danger: '#ff6b7d',
};

export const STORAGE_KEY = 'upfall-best';
