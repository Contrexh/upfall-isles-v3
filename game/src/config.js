export const VIEW = { tileW: 46, tileH: 23, blockH: 24 };

export const WORLD = { sizeX: 16, sizeZ: 16, sizeY: 9, radius: 7.4, centerX: 7.5, centerZ: 7.5 };

export const RULES = {
  ringAlt: 22,
  winRadius: 4.4,
  liftPerWeight: 0.62,
  reach: 4.6,
  moveSpeed: 4.4,
  gravity: 34,
  seaStart: -8,
  seaRate: 0.1,
  seaAccel: 0.02,
};

export const PALETTE = {
  skyTop: '#0e0b1e',
  skyMid: '#221a38',
  skyLow: '#3d2a4a',
  horizon: '#c9756a',
  cloud: '#b58fb0',
  ink: '#f4e8d8',
  gold: '#ffcc66',
  cyan: '#7fd4e8',
};

export const BLOCKS = {
  loam: { name: 'Loam', weight: 1.0, top: '#8a5a3b', left: '#6f4630', right: '#7d4f35' },
  chalk: { name: 'Chalk', weight: 0.8, top: '#e8dfd0', left: '#c3b8a6', right: '#d6cbb9' },
  pumice: { name: 'Pumice', weight: 0.35, top: '#b9b2ab', left: '#8d8781', right: '#a29b94' },
  basalt: { name: 'Basalt', weight: 2.4, top: '#3b4a63', left: '#2a3549', right: '#32405a' },
  keel: { name: 'Keel', weight: 0, top: '#26304a', left: '#1a2136', right: '#1f2a42' },
};
