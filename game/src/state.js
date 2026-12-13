// Run state: twenty-four campaign floors in four worlds (or endless seeded depths, or a
// three-floor daily chain), one cartographer, wardens on patrol, and a score that
// counts mapped cells, keys, Sun Shards, oil, efficient steps and time — and
// subtracts every soaking, warden catch and compass ping.
import { CAMPAIGN_FLOORS, DAILY_FLOORS, PLAYER, SCORE, floorSpec } from './config.js';
import { cellKey, generateMaze } from './maze.js';
import { floodDistanceMap, floodReach } from './flood.js';
import { spawnWardens } from './wardens.js';

export function formatClock(totalSeconds) {
  const whole = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(whole / 60);
  const seconds = whole % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

// runKind: 'campaign' (24 floors), 'endless' (seeded depths forever), 'daily'
// (3 floors seeded by the date). The menu picks; URL params can preselect.
export function createRun(baseSeed, runKind = 'campaign', startInMenu = false) {
  const state = {
    baseSeed,
    runKind,
    totalFloors: runKind === 'campaign' ? CAMPAIGN_FLOORS
      : runKind === 'daily' ? DAILY_FLOORS : Infinity,
    mode: startInMenu ? 'menu' : 'playing',
    floorIndex: 0,
    runSeconds: 0,
    floorSeconds: 0,
    steps: 0,
    floorSteps: 0,
    hearts: PLAYER.hearts,
    bankedScore: 0,
    penaltyScore: 0,
    keysCollected: 0,
    shardsCollected: 0,
    oilCollected: 0,
    bridgesUsed: 0,
    floodHits: 0,
    wardenCatches: 0,
    selectedTool: 'bridge',
    banner: '',
    bannerUntil: 0,
    muted: false,
    shotPose: null,
    floorResults: [],
    invulnerableUntil: 0,
  };
  startFloor(state, 0);
  state.banner = 'Map the archive and reach the gold exit before the flood does';
  state.bannerUntil = 4.5;
  return state;
}

// Daily floors borrow mid/late campaign depths so the date seed still bites.
export function specForFloor(state, floorIndex) {
  if (state.runKind === 'daily') return floorSpec([5, 11, 17][Math.min(floorIndex, 2)]);
  return floorSpec(floorIndex);
}

export function floorLabel(state) {
  if (state.runKind === 'endless') return `${state.floorIndex + 1}/∞`;
  return `${state.floorIndex + 1}/${state.totalFloors}`;
}

export function startFloor(state, floorIndex) {
  const spec = specForFloor(state, floorIndex);
  state.floorIndex = floorIndex;
  state.floorSpec = spec;
  state.maze = generateMaze(spec, state.baseSeed + floorIndex * 7919);
  state.player = {
    cellX: state.maze.start.x,
    cellY: state.maze.start.y,
    renderX: state.maze.start.x,
    renderY: state.maze.start.y,
    fromX: state.maze.start.x,
    fromY: state.maze.start.y,
    stepProgress: 1,
    facing: 'east',
    moving: false,
    hurtFlashUntil: 0,
  };
  state.safeCell = { ...state.maze.start };
  state.explored = new Set();
  state.inkTrail = new Set();
  state.bridges = new Set();
  state.chalkMarks = new Map();
  state.keysHeld = 0;
  state.keysTaken = new Set();
  state.openGates = new Set();
  state.gateOpenedAt = -99;
  state.shardsTaken = new Set();
  state.oilTaken = new Set();
  state.lanternBonus = 0;
  state.planks = spec.planks;
  state.chalk = spec.chalk;
  state.compass = spec.compass;
  state.tideBells = spec.tideBells;
  state.sluicesReversed = false;
  state.mirrorQueue = [];
  state.compassPath = null;
  state.compassUntil = 0;
  state.floorSeconds = 0;
  state.floorSteps = 0;
  state.floodDist = floodDistanceMap(state.maze, state.openGates, spec.modifier.id !== 'frozen');
  state.floodLevel = floodReach(spec, 0);
  state.moveQueue = [];
  state.heldDirection = null;
  spawnWardens(state);
  exploreAroundPlayer(state);
}

export function exploreRadius(state) {
  const fogPenalty = ['fog', 'dark'].includes(state.floorSpec.modifier.id) ? 1 : 0;
  return Math.max(2, PLAYER.exploreRadius - fogPenalty + state.lanternBonus);
}

export function exploreAroundPlayer(state) {
  const { cellX, cellY } = state.player;
  const radius = exploreRadius(state);
  for (let y = cellY - radius; y <= cellY + radius; y += 1) {
    for (let x = cellX - radius; x <= cellX + radius; x += 1) {
      if (x < 0 || y < 0 || x >= state.maze.cols || y >= state.maze.rows) continue;
      if (Math.abs(x - cellX) + Math.abs(y - cellY) <= radius + 1) state.explored.add(cellKey(x, y));
    }
  }
  state.inkTrail.add(cellKey(cellX, cellY));
}

export function mappedFraction(state) {
  let mapped = 0;
  for (const cell of state.maze.openCells) {
    if (state.explored.has(cellKey(cell.x, cell.y))) mapped += 1;
  }
  return state.maze.openCells.length === 0 ? 0 : mapped / state.maze.openCells.length;
}

// Dark stacks pay double per mapped cell: the rule that shrinks your light
// is the rule that makes every inked corridor worth more.
export function mappedCellValue(state) {
  return SCORE.perMappedCell * (state.floorSpec.modifier.id === 'dark' ? 2 : 1);
}

export function currentScore(state) {
  const mappedCells = Math.round(mappedFraction(state) * state.maze.openCells.length);
  return Math.max(0, state.bankedScore + mappedCells * mappedCellValue(state) - state.penaltyScore);
}

// Bank a cleared floor: clear bonus, time under par, steps near the optimal route,
// keys turned, shards and oil gathered on this floor.
export function bankFloorScore(state) {
  const mappedCells = Math.round(mappedFraction(state) * state.maze.openCells.length);
  const timeBonus = Math.max(0, Math.round(state.floorSpec.parSeconds - state.floorSeconds)) * SCORE.timeBonusPerSecond;
  const stepBonus = Math.max(0, state.maze.optimalSteps * 2 - state.floorSteps) * SCORE.efficientStepBonus;
  const shardValue = SCORE.shard * (state.floorSpec.modifier.id === 'fog' ? 2 : 1);
  const floorTotal = mappedCells * mappedCellValue(state) + SCORE.floorClear + timeBonus + stepBonus
    + state.keysTaken.size * SCORE.key
    + state.shardsTaken.size * shardValue
    + state.oilTaken.size * SCORE.oil;
  state.bankedScore += floorTotal;
  state.floorResults.push({
    floor: state.floorIndex + 1,
    name: state.floorSpec.name,
    seconds: Math.round(state.floorSeconds),
    steps: state.floorSteps,
    mappedPercent: Math.round(mappedFraction(state) * 100),
    shards: state.shardsTaken.size,
    score: floorTotal,
  });
  return floorTotal;
}

export function runGrade(state) {
  const score = currentScore(state);
  if (state.runKind === 'endless') {
    if (state.floorIndex >= 23) return 'S — Master Cartographer';
    if (state.floorIndex >= 16) return 'A — Floodline Surveyor';
    if (state.floorIndex >= 10) return 'B — Archive Mapper';
    return 'C — Damp Apprentice';
  }
  const perFloor = state.totalFloors === DAILY_FLOORS ? 1350 : 1250;
  if (score >= perFloor * state.totalFloors) return 'S — Master Cartographer';
  if (score >= perFloor * state.totalFloors * 0.78) return 'A — Floodline Surveyor';
  if (score >= perFloor * state.totalFloors * 0.58) return 'B — Archive Mapper';
  if (score >= perFloor * state.totalFloors * 0.38) return 'C — Damp Apprentice';
  return 'D — Soggy Scribbler';
}
