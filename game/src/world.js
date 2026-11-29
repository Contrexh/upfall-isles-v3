import { WORLD, BLOCKS } from './config.js';
import { hash2 } from './rng.js';

// The isle: a floating chunk of block columns with a conical keel underneath.
// Altitude is a resource here, so the mass of what is left is what the island
// is worth: every block type has its own weight.

const KEY_BLOCKS = Object.keys(BLOCKS);

export class World {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.blocks = new Map();
    this.generate();
  }

  key(x, y, z) {
    return x + ',' + y + ',' + z;
  }

  get(x, y, z) {
    return this.blocks.get(this.key(x, y, z)) || null;
  }

  set(x, y, z, type) {
    if (!type) {
      this.blocks.delete(this.key(x, y, z));
      return;
    }
    this.blocks.set(this.key(x, y, z), type);
  }

  inBounds(x, y, z) {
    return x >= 0 && x < WORLD.sizeX && z >= 0 && z < WORLD.sizeZ && y >= 0 && y < WORLD.sizeY;
  }

  generate() {
    const { sizeX, sizeZ, sizeY, centerX, centerZ, radius } = WORLD;
    for (let x = 0; x < sizeX; x++) {
      for (let z = 0; z < sizeZ; z++) {
        const dx = x + 0.5 - centerX;
        const dz = z + 0.5 - centerZ;
        const d = Math.sqrt(dx * dx + dz * dz);
        // ragged shoreline: the radius wobbles with the island's own noise
        const edge = radius + (hash2(x + 41, z + 97) - 0.5) * 1.6;
        if (d > edge) continue;

        const t = d / radius; // 0 at the heart, 1 at the rim
        let top = 6 + Math.round((hash2(x + 7, z + 13) - 0.5) * 2);
        if (t > 0.78) top -= 1;
        if (t > 0.92) top -= 1;
        // the underside is a cone: the rim thins to a lip, the heart hangs lowest
        const bottom = Math.round(t * t * (sizeY - 3));
        const topY = Math.min(top, sizeY - 1);

        for (let y = bottom; y <= topY; y++) {
          const depth = topY - y;
          let type;
          if (depth <= 1) type = 'loam';
          else if (depth <= 3) type = 'chalk';
          else if (depth <= 5) type = 'pumice';
          else type = 'basalt';
          if (y === bottom) type = 'keel';
          this.set(x, y, z, type);
        }
      }
    }
  }

  surfaceAt(x, z) {
    const wx = Math.floor(x);
    const wz = Math.floor(z);
    for (let y = WORLD.sizeY - 1; y >= 0; y--) {
      if (this.get(wx, y, wz)) return y;
    }
    return -1;
  }

  // Far to near for the painter's algorithm: a block with a larger x+z sits
  // lower on screen, and a taller block in the same column covers the one below.
  drawOrder() {
    const out = [];
    for (const [k, type] of this.blocks) {
      const [x, y, z] = k.split(',').map(Number);
      out.push({
        x,
        y,
        z,
        type,
        top: !this.get(x, y + 1, z),
        px: !this.get(x + 1, y, z),
        pz: !this.get(x, y, z + 1),
      });
    }
    out.sort((a, b) => a.x + a.z - (b.x + b.z) || a.y - b.y);
    return out;
  }

  totalMass() {
    let m = 0;
    for (const type of this.blocks.values()) m += this.massOf(type);
    return m;
  }

  massOf(type) {
    const b = BLOCKS[type];
    return b ? b.weight : 0;
  }

  types() {
    return KEY_BLOCKS;
  }
}
