// Floodline Cartographer — every tunable number and colour in one place. The campaign
// is twenty-four floors across four named worlds, escalating for stated reasons:
// bigger archive, faster water, more wardens of more kinds, a third locked gate,
// fewer planks. Eight named floor rules rotate through the campaign and each one
// changes a real parameter. Endless Survey reuses the same escalation curve forever
// from any seed; Daily Survey is a three-floor chain seeded by the date.
export const VIEW = { width: 1280, height: 720 };
export const BOARD = { x: 22, y: 96, width: 872, height: 600 };
export const PANEL = { x: 910, y: 96, width: 348, height: 600 };
export const HUD_HEIGHT = 84;

export const WORLDS = [
  { numeral: 'I', name: 'The Reading Rooms' },
  { numeral: 'II', name: 'The Flooded Stacks' },
  { numeral: 'III', name: 'The Drowning Archive' },
  { numeral: 'IV', name: 'The Bell Deep' },
];

// Eight named rules. Every one moves a number the player can feel: flood speed,
// survey radius, warden count or pace, oil and compass supply, sluice direction,
// shard value, mapped-cell value, or warden visibility on the survey map.
export const MODIFIERS = [
  { id: 'swift', label: 'Swift tide', note: 'flood +25%' },
  { id: 'fog', label: 'Ink fog', note: 'radius -1, shards \u00d72' },
  { id: 'surge', label: 'Warden surge', note: 'extra warden hunts' },
  { id: 'oil', label: 'Oil-rich stacks', note: 'oil+, compass+1, bell+1' },
  { id: 'frozen', label: 'Frozen sluices', note: 'sluices frozen open' },
  { id: 'rush', label: 'Shard rush', note: 'shards -10s, compass+1' },
  { id: 'dark', label: 'Dark stacks', note: 'radius -1, mapped cells \u00d72' },
  { id: 'toll', label: 'Bell toll', note: 'wardens fast, pinned on map' },
];

const FLOOR_NAMES = [
  'Reading Room', 'Map Vault', 'Ink Cellar', 'Chart Gallery', 'Index Rotunda', 'Paper Vault',
  'Flooded Stacks', 'Sunken Atrium', 'Tidebound Annex', 'Bell Shaft', 'Sluice Gallery', 'Chart Crypt',
  'Drowned Cloister', 'Sluice Warren', 'The Deep Stacks', 'Mirror Gallery', 'Ink Observatory', 'The Drowning Archive',
  'Bell Deep', 'Sunken Observatory', 'Mirror Vault', 'Tide Engine', 'The Last Index', 'The Bell Below the Archive',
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
  if (i >= 8) wardens.push('mirror');
  if (i >= 11) wardens.push('ink');
  if (i >= 14) wardens.push('tide');
  if (i >= 17) wardens.push('bell');
  if (i >= 20) wardens.push('mirror');
  if (modifier.id === 'surge' && i >= 2) wardens.push(i >= 8 ? 'mirror' : 'bell');
  return {
    name: FLOOR_NAMES[i % FLOOR_NAMES.length],
    worldIndex: Math.min(3, Math.floor(i / 6)),
    cols: Math.min(47, 21 + 2 * Math.round(i * 0.85)),
    rows: Math.min(33, 15 + 2 * Math.round(i * 0.39)),
    floodCellsPerSecond: Math.min(4.6, 1.7 + i * 0.15) * (modifier.id === 'swift' ? 1.25 : 1),
    floodGraceSeconds: Math.max(3, 9 - Math.floor(i / 3)),
    planks: i < 6 ? 3 : 2,
    chalk: Math.max(8, 14 - Math.floor(i / 3)),
    compass: (i < 12 ? 3 : 2) + (modifier.id === 'oil' ? 1 : 0),
    tideBells: 2 + (modifier.id === 'oil' ? 1 : 0),
    braid: Math.min(0.24, 0.10 + i * 0.007),
    gates: i >= 18 ? 3 : i >= 4 ? 2 : 1,
    shards: 3,
    oilFlasks: modifier.id === 'oil' ? 3 : 2,
    sluices: i >= 2 ? Math.min(5, 1 + Math.floor(i / 4)) : 0,
    wardens,
    modifier,
    parSeconds: 50 + i * 10,
  };
}

export const CAMPAIGN_FLOORS = 24;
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
