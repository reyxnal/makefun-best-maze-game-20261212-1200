// Floodline Cartographer — every tunable number and colour in one place. The campaign
// is twelve floors across three named worlds, escalating for stated reasons: bigger
// archive, faster water, more wardens, a second locked gate, fewer planks. Endless
// Survey reuses the same escalation curve forever from any seed; Daily Survey is a
// three-floor chain seeded by the date.
export const VIEW = { width: 1280, height: 720 };
export const BOARD = { x: 22, y: 96, width: 872, height: 600 };
export const PANEL = { x: 910, y: 96, width: 348, height: 600 };
export const HUD_HEIGHT = 84;

export const WORLDS = [
  { numeral: 'I', name: 'The Reading Rooms' },
  { numeral: 'II', name: 'The Flooded Stacks' },
  { numeral: 'III', name: 'The Drowning Archive' },
];

// Floor modifiers rotate through the campaign and change how a floor must be routed.
export const MODIFIERS = [
  { id: 'calm', label: 'Calm tide', note: 'water at stated speed' },
  { id: 'swift', label: 'Swift tide', note: 'flood +25%' },
  { id: 'fog', label: 'Ink fog', note: 'radius -1, shards ×2' },
  { id: 'bell', label: 'Warden bell', note: 'extra warden patrols' },
  { id: 'oil', label: 'Oil-rich stacks', note: 'extra oil, compass +1' },
];

const FLOOR_NAMES = [
  'Reading Room', 'Map Vault', 'Ink Cellar', 'Chart Gallery',
  'Flooded Stacks', 'Sunken Atrium', 'Tidebound Annex', 'Bell Shaft',
  'Drowned Cloister', 'Sluice Warren', 'The Deep Stacks', 'The Drowning Archive',
];

// One spec builder for campaign, endless and daily floors, so the escalation curve
// (size, flood, wardens, gates, tools) is stated once and every mode obeys it.
export function floorSpec(depth) {
  const i = Math.max(0, depth);
  const modifier = MODIFIERS[i % MODIFIERS.length];
  const wardens = [];
  if (i >= 1) wardens.push('ink');
  if (i >= 3) wardens.push('tide');
  if (i >= 5) wardens.push('bell');
  if (i >= 8) wardens.push('ink');
  if (i >= 10) wardens.push('tide');
  if (modifier.id === 'bell' && i >= 2) wardens.push('bell');
  return {
    name: FLOOR_NAMES[i % FLOOR_NAMES.length],
    worldIndex: Math.min(2, Math.floor(i / 4)),
    cols: Math.min(43, 21 + i * 2),
    rows: Math.min(27, 15 + Math.floor(i * 1.1)),
    floodCellsPerSecond: Math.min(4.2, 1.7 + i * 0.22) * (modifier.id === 'swift' ? 1.25 : 1),
    floodGraceSeconds: Math.max(4, 9 - Math.floor(i / 2)),
    planks: i < 4 ? 3 : 2,
    chalk: Math.max(8, 14 - Math.floor(i / 2)),
    compass: (i < 6 ? 3 : 2) + (modifier.id === 'oil' ? 1 : 0),
    braid: Math.min(0.22, 0.10 + i * 0.012),
    gates: i >= 4 ? 2 : 1,
    shards: 3,
    oilFlasks: modifier.id === 'oil' ? 3 : 2,
    sluices: i >= 2 ? Math.min(4, 1 + Math.floor(i / 3)) : 0,
    wardens,
    modifier,
    parSeconds: 50 + i * 14,
  };
}

export const CAMPAIGN_FLOORS = 12;
export const DAILY_FLOORS = 3;
export const FLOORS = Array.from({ length: CAMPAIGN_FLOORS }, (_, i) => floorSpec(i));

export const PLAYER = {
  stepSeconds: 0.115,          // one cell per step: brisk, answers keys at once
  exploreRadius: 3,            // cells inked onto the paper minimap around the cartographer
  hearts: 3,
  floodTimePenaltySeconds: 10,
  floodScorePenalty: 100,
  catchTimePenaltySeconds: 10,
  catchScorePenalty: 100,
};

export const SCORE = {
  perMappedCell: 2,
  key: 150,
  shard: 150,
  shardTimeRefundSeconds: 5,
  oil: 60,
  floorClear: 300,
  compassCost: 40,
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
