// Floodline Cartographer — every tunable number and colour in one place, so the
// five floors escalate for stated reasons: bigger archive, faster water, fewer planks.
export const VIEW = { width: 1280, height: 720 };
export const BOARD = { x: 22, y: 96, width: 872, height: 600 };
export const PANEL = { x: 910, y: 96, width: 348, height: 600 };
export const HUD_HEIGHT = 84;

export const FLOORS = [
  { name: 'Reading Room', cols: 21, rows: 15, floodCellsPerSecond: 1.9, floodGraceSeconds: 8, planks: 3, chalk: 14, compass: 3, braid: 0.10 },
  { name: 'Map Vault', cols: 25, rows: 17, floodCellsPerSecond: 2.3, floodGraceSeconds: 7, planks: 3, chalk: 14, compass: 3, braid: 0.12 },
  { name: 'Flooded Stacks', cols: 29, rows: 19, floodCellsPerSecond: 2.7, floodGraceSeconds: 6, planks: 2, chalk: 12, compass: 2, braid: 0.14 },
  { name: 'Sunken Atrium', cols: 33, rows: 21, floodCellsPerSecond: 3.1, floodGraceSeconds: 6, planks: 2, chalk: 12, compass: 2, braid: 0.16 },
  { name: 'The Drowning Archive', cols: 37, rows: 23, floodCellsPerSecond: 3.5, floodGraceSeconds: 5, planks: 2, chalk: 10, compass: 2, braid: 0.18 },
];

export const PLAYER = {
  stepSeconds: 0.115,          // one cell per step: brisk, answers keys at once
  exploreRadius: 3,            // cells inked onto the paper minimap around the cartographer
  hearts: 3,
  floodTimePenaltySeconds: 10,
  floodScorePenalty: 100,
};

export const SCORE = {
  perMappedCell: 2,
  key: 150,
  floorClear: 300,
  compassCost: 40,
  parSecondsPerFloor: [55, 70, 90, 110, 135],
  timeBonusPerSecond: 5,
  efficientStepBonus: 2,
};

export const PALETTE = {
  ink: '#123a3d',
  deepTeal: '#0d2b2e',
  hedgeDark: '#17504a',
  hedge: '#1f6a5c',
  hedgeLight: '#3d927b',
  stone: '#8d9a93',
  corridor: '#f2e4c4',
  corridorAlt: '#e9d7ae',
  parchment: '#f6ecd2',
  parchmentEdge: '#d9c491',
  gold: '#f4b942',
  goldBright: '#ffd97a',
  water: '#1d7fa8',
  waterDeep: '#125e86',
  waterFoam: '#bfe9f5',
  danger: '#d9534f',
  chalkWhite: '#fffdf4',
  wood: '#9a6a3f',
  woodDark: '#6f4a2a',
};

export const DIRECTIONS = [
  { name: 'north', dx: 0, dy: -1 },
  { name: 'east', dx: 1, dy: 0 },
  { name: 'south', dx: 0, dy: 1 },
  { name: 'west', dx: -1, dy: 0 },
];
