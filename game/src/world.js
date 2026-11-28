// The world: two floating islands in a seeded sky, the sky-gems buried in each of them, tile
// queries for the physics, and the rule that loose blocks fall the way gravity points.
import { AIR, GEMS_ABOVE, GEMS_BELOW, GEM, GLOOM, LOAM, MOSS, SAND, SPARK, STONE, WORLD } from './config.js';
import { makeNoise1d, randInt } from './random.js';

/** The two lobes of each island, and the void-gap that splits them. */
const GROUND_LOBES = [[3, 44], [54, 93]];
const CEILING_LOBES = [[6, 40], [47, 90]];

const index = (x, y) => y * WORLD.width + x;

export function createWorld(random) {
  const { width, height } = WORLD;
  const tiles = new Uint8Array(width * height);
  const surfaceAt = new Int16Array(width).fill(height);
  const underAt = new Int16Array(width).fill(-1);
  const groundNoise = makeNoise1d(random, width, 9, 2);
  const ceilingNoise = makeNoise1d(random, width, 7, 2);
  const topNoise = makeNoise1d(random, width, 11, 2);
  const bottomNoise = makeNoise1d(random, width, 6, 2);

  const put = (x, y, block) => {
    if (x >= 0 && x < width && y >= 0 && y < height) tiles[index(x, y)] = block;
  };
  const tuck = (x, y, block) => {
    if (y > 0 && y < height - 1) put(x, y, block);
  };

  // ----- the ground island: a loamy top, slate below, a gloomrock keel at the bottom -----
  for (const [x0, x1] of GROUND_LOBES) {
    for (let x = x0; x <= x1; x += 1) {
      const edge = Math.min(x - x0, x1 - x) / 6;
      const taper = Math.min(1, Math.max(0, edge));
      const surface = Math.round(38 + (groundNoise(x) - 0.5) * 7);
      const depth = Math.round(4 + taper * 15 + (bottomNoise(x) - 0.5) * 4);
      const bottom = Math.min(height - 2, surface + Math.max(3, depth));
      surfaceAt[x] = surface;
      for (let y = surface; y <= bottom; y += 1) {
        let block = STONE;
        if (y === surface) block = taper < 0.28 ? LOAM : MOSS;
        else if (y <= surface + 2) block = LOAM;
        else if (y >= bottom && taper > 0.35) block = GLOOM;
        put(x, y, block);
      }
      // ragged underside: nibble the lowest slate so the keel reads as broken rock
      if (taper > 0.4 && random() < 0.45) put(x, bottom + 1, STONE);
    }
  }

  // ----- the ceiling island: hanging moss underneath, slate above, gloomrock on top -----
  for (const [x0, x1] of CEILING_LOBES) {
    for (let x = x0; x <= x1; x += 1) {
      const edge = Math.min(x - x0, x1 - x) / 7;
      const taper = Math.min(1, Math.max(0, edge));
      const underside = Math.round(15 + (ceilingNoise(x) - 0.5) * 5);
      let top = Math.round(3 + topNoise(x) * 4);
      const thickness = Math.round(4 + taper * 11);
      top = Math.max(top, underside - thickness);
      underAt[x] = underside;
      for (let y = top; y <= underside; y += 1) {
        let block = STONE;
        if (y === underside) block = MOSS;
        else if (y >= underside - 2) block = LOAM;
        else if (y === top) block = GLOOM;
        if (y === top && taper > 0.3 && random() < 0.5) block = STONE;
        put(x, y, block);
      }
    }
  }

  // ----- seams of drift and emberstone sprinkled through both islands -----
  const blobs = [
    { block: SAND, count: 22, nearTop: true },
    { block: SPARK, count: 20, nearTop: false },
  ];
  for (const blob of blobs) {
    for (let i = 0; i < blob.count; i += 1) {
      const lobe = random() < 0.55 ? GROUND_LOBES[i % 2] : CEILING_LOBES[(i + 1) % 2];
      const x = randInt(random, lobe[0] + 3, lobe[1] - 3);
      const ceilingSide = lobe === CEILING_LOBES[0] || lobe === CEILING_LOBES[1];
      const top = ceilingSide ? underAt[x] - 8 : surfaceAt[x] + 3;
      const y = randInt(random, top, top + 6);
      const size = randInt(random, 1, 3);
      for (let dx = -size; dx <= size; dx += 1) {
        for (let dy = -size; dy <= size; dy += 1) {
          if (random() > 0.55 || dx * dx + dy * dy > size * size + 1) continue;
          if (tiles[index(clampX(x + dx), y + dy)] === STONE) tuck(clampX(x + dx), y + dy, blob.block);
        }
      }
    }
  }

  // ----- gem pockets: hollow chambers with the gem set into the wall the player falls toward -----
  // Each island carries GEMS_BELOW / GEMS_ABOVE pockets, given as [min x, max x, depth below the face].
  const gems = [];
  const groundGems = [
    [11, 34, 6], [23, 30, 11], [61, 87, 8],
  ].slice(0, GEMS_BELOW);
  const ceilingGems = [
    [12, 37, 3], [52, 70, 4], [72, 86, 6],
  ].slice(0, GEMS_ABOVE);

  for (const [minX, maxX, depth] of groundGems) {
    const x = randInt(random, minX, maxX);
    const surface = surfaceAt[x];
    const y = Math.min(height - 4, surface + depth + randInt(random, 0, 3));
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = 0; dy <= 1; dy += 1) put(x + dx, y + dy, AIR);
    }
    put(x, y, LOAM); // a lip of loam over the pocket holds the world together
    put(x, y - 1, GEM);
    put(x - 1, y - 1, STONE);
    put(x + 1, y - 1, STONE);
    gems.push({ x, y: y - 1, from: 'below', found: false });
  }

  for (const [minX, maxX, depth] of ceilingGems) {
    const x = randInt(random, minX, maxX);
    const underside = underAt[x] > 0 ? underAt[x] : 16;
    const y = Math.max(4, underside - depth - randInt(random, 0, 2));
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = 0; dy <= 1; dy += 1) put(x + dx, y + dy, AIR);
    }
    put(x, y - 1, GEM);
    put(x - 1, y + 1, LOAM);
    put(x + 1, y + 1, LOAM);
    gems.push({ x, y: y - 1, from: 'above', found: false });
  }

  const spawnX = 22;
  const spawnY = surfaceAt[spawnX] - 2;

  const world = {
    width,
    height,
    tiles,
    surfaceAt,
    underAt,
    gems,
    spawn: { x: spawnX, y: spawnY },
    settleClock: 0,

    get(x, y) {
      x = Math.floor(x);
      y = Math.floor(y);
      if (x < 0 || x >= width) return GLOOM;
      if (y < 0 || y >= height) return AIR;
      return tiles[index(x, y)];
    },
    set(x, y, block) {
      x = Math.floor(x);
      y = Math.floor(y);
      if (x < 0 || x >= width || y < 0 || y >= height) return;
      tiles[index(x, y)] = block;
    },
    isSolid(x, y) {
      return !!BLOCK_SOLID[world.get(x, y)];
    },
    /** Break a tile the rules allow; returns the block that was there, or AIR. */
    take(x, y) {
      const block = world.get(x, y);
      if (!BLOCK_BREAKABLE[block]) return AIR;
      world.set(x, y, AIR);
      return block;
    },
    /** Carve a tunnel for the screenshot scenes without breaking gem or gloomrock. */
    carve(x, y) {
      const block = world.get(x, y);
      if (block !== GEM && block !== GLOOM) world.set(x, y, AIR);
    },
    /** Loose blocks step one tile the way gravity points, whenever the cell ahead is free. */
    settleLoose(gravity, dt) {
      world.settleClock += dt;
      if (world.settleClock < 0.11) return 0;
      world.settleClock = 0;
      let moved = 0;
      const start = gravity > 0 ? height - 2 : 1;
      const end = gravity > 0 ? 0 : height - 1;
      const step = gravity > 0 ? -1 : 1;
      for (let y = start; y !== end; y += step) {
        for (let x = 1; x < width - 1; x += 1) {
          const block = tiles[index(x, y)];
          if (!BLOCK_LOOSE[block]) continue;
          const ahead = tiles[index(x, y + gravity)];
          if (ahead !== AIR) continue;
          tiles[index(x, y)] = AIR;
          tiles[index(x, y + gravity)] = block;
          moved += 1;
        }
      }
      return moved;
    },
    /** The nearest gem to a point, for the compass readout on the HUD. */
    nearestGem(px, py) {
      let best = null;
      let bestDist = Infinity;
      for (const gem of world.gems) {
        if (gem.found) continue;
        const dist = Math.abs(gem.x + 0.5 - px) + Math.abs(gem.y + 0.5 - py);
        if (dist < bestDist) {
          bestDist = dist;
          best = gem;
        }
      }
      return best;
    },
  };

  return world;
}

function clampX(x) {
  return Math.max(0, Math.min(WORLD.width - 1, x));
}

// Lookup tables built once from the block definitions.
const BLOCK_SOLID = [];
const BLOCK_LOOSE = [];
const BLOCK_BREAKABLE = [];
for (const block of [AIR, MOSS, LOAM, STONE, SAND, GEM, SPARK, GLOOM]) {
  BLOCK_SOLID[block] = block !== AIR;
  BLOCK_LOOSE[block] = block === SAND;
  BLOCK_BREAKABLE[block] = block !== GLOOM && block !== AIR;
}
