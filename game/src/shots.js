import { WORLD, RULES } from './config.js';

// The scenes behind ?shot=title|quarry|tide|ring. Each one starts from the same
// seeded isle and works on it through the real rules, so a shot of a given seed
// is the same frame every time. Nothing here draws: it leaves the world, the
// lift, the tide and the keeper in the pose the picture needs.

// Dig outward from the heart, a ring of columns at a time, from the top down,
// and stop as soon as the isle has shed `targetWeight` of stone. Stopping on
// weight (not on a fixed shape) is what keeps a scene's lift predictable.
function carvePit(game, targetWeight, maxR, depthAt) {
  const w = game.world;
  const cx = Math.round(WORLD.centerX);
  const cz = Math.round(WORLD.centerZ);
  let removed = 0;
  for (let r = 0; r <= maxR && removed < targetWeight; r++) {
    for (let dx = -r; dx <= r && removed < targetWeight; dx++) {
      for (let dz = -r; dz <= r && removed < targetWeight; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const x = cx + dx;
        const z = cz + dz;
        const top = w.surfaceAt(x, z);
        if (top < 0) continue;
        const depth = depthAt(r);
        for (let i = 0; i < depth && removed < targetWeight; i++) {
          const y = top - i;
          const type = w.get(x, y, z);
          if (!type || type === 'keel') continue;
          removed += w.massOf(type);
          w.set(x, y, z, null);
        }
      }
    }
  }
  return removed;
}

// A small pier of stacked blocks off the rim: the other half of the twist, the
// part that puts the isle back down.
function stackPier(game, x0, z0, height) {
  const w = game.world;
  for (let i = 0; i < height; i++) {
    const y = w.surfaceAt(x0, z0) + 1;
    w.set(x0, z0, y, i % 2 ? 'pumice' : 'loam');
  }
  for (let i = 0; i < height - 1; i++) {
    const y = w.surfaceAt(x0 + 1, z0) + 1;
    w.set(x0 + 1, z0, y, 'chalk');
  }
}

function placeKeeper(game, dx, dz) {
  const w = game.world;
  game.player.x = WORLD.centerX + dx;
  game.player.z = WORLD.centerZ + dz;
  game.player.y = game.player.groundHeight(w);
}

export const SCENARIOS = {
  title: {
    phase: 'title',
    hint: 0,
    build() {},
  },

  // A worked quarry: a stepped pit over the heart and a pier of placed blocks
  // weighting the rim back down.
  quarry: {
    phase: 'play',
    hint: 0,
    build(game) {
      carvePit(game, 14, 3, (r) => (r <= 1 ? 4 : r === 2 ? 2 : 1));
      stackPier(game, Math.round(WORLD.centerX) + 5, Math.round(WORLD.centerZ), 3);
      game.tide = RULES.seaStart + 3.2;
      placeKeeper(game, 2.5, 2.5);
    },
  },

  // The tide is at the keel and the keeper is still hauling stone up.
  tide: {
    phase: 'play',
    hint: 0,
    build(game) {
      carvePit(game, 5, 2, (r) => (r <= 1 ? 3 : 1));
      game.tide = game.keel - 0.7;
      placeKeeper(game, 1.2, -1.2);
    },
  },

  // The isle has been lightened most of the way up and the ring fills the sky.
  ring: {
    phase: 'play',
    hint: 0,
    build(game) {
      carvePit(game, 26, 5, (r) => (r <= 2 ? 5 : 2));
      game.tide = RULES.seaStart + 5.5;
      placeKeeper(game, 0.6, -0.6);
    },
  },
};

export function scenarioFor(name) {
  return SCENARIOS[name] || SCENARIOS.title;
}
