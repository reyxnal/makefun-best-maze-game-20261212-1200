// Run state: five floors, one cartographer, a score that counts mapped cells, keys,
// efficient steps and time — and subtracts every flood soaking and compass ping.
import { FLOORS, PLAYER, SCORE } from './config.js';
import { cellKey, generateMaze } from './maze.js';
import { floodDistanceMap, floodReach } from './flood.js';

export function formatClock(totalSeconds) {
  const whole = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(whole / 60);
  const seconds = whole % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function createRun(baseSeed) {
  const state = {
    baseSeed,
    mode: 'playing', // playing | paused | help | floor-clear | finished | drowned
    floorIndex: 0,
    runSeconds: 0,
    floorSeconds: 0,
    steps: 0,
    floorSteps: 0,
    hearts: PLAYER.hearts,
    bankedScore: 0,
    penaltyScore: 0,
    keysCollected: 0,
    bridgesUsed: 0,
    floodHits: 0,
    selectedTool: 'bridge',
    banner: '',
    bannerUntil: 0,
    muted: false,
    shotPose: null,
    floorResults: [],
  };
  startFloor(state, 0);
  state.banner = 'Map the archive and reach the gold exit before the flood does';
  state.bannerUntil = 4.5;
  return state;
}

export function startFloor(state, floorIndex) {
  const spec = FLOORS[floorIndex];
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
  state.hasKey = false;
  state.keyTaken = false;
  state.gateOpen = false;
  state.gateOpenedAt = -99;
  state.planks = spec.planks;
  state.chalk = spec.chalk;
  state.compass = spec.compass;
  state.compassPath = null;
  state.compassUntil = 0;
  state.floorSeconds = 0;
  state.floorSteps = 0;
  state.floodDist = floodDistanceMap(state.maze, false);
  state.floodLevel = floodReach(spec, 0);
  state.moveQueue = [];
  state.heldDirection = null;
  exploreAroundPlayer(state);
}

export function exploreAroundPlayer(state) {
  const { cellX, cellY } = state.player;
  const radius = PLAYER.exploreRadius;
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

export function currentScore(state) {
  const mappedCells = Math.round(mappedFraction(state) * state.maze.openCells.length);
  const live = mappedCells * SCORE.perMappedCell + (state.hasKey || state.keyTaken ? 0 : 0);
  return Math.max(0, state.bankedScore + live - state.penaltyScore);
}

// Bank a cleared floor: clear bonus, time under par, steps near the optimal route.
export function bankFloorScore(state) {
  const mappedCells = Math.round(mappedFraction(state) * state.maze.openCells.length);
  const timeBonus = Math.max(0, Math.round(SCORE.parSecondsPerFloor[state.floorIndex] - state.floorSeconds)) * SCORE.timeBonusPerSecond;
  const stepBonus = Math.max(0, state.maze.optimalSteps * 2 - state.floorSteps) * SCORE.efficientStepBonus;
  const floorTotal = mappedCells * SCORE.perMappedCell + SCORE.floorClear + timeBonus + stepBonus
    + (state.keyTaken ? SCORE.key : 0);
  state.bankedScore += floorTotal;
  state.floorResults.push({
    floor: state.floorIndex + 1,
    name: state.floorSpec.name,
    seconds: Math.round(state.floorSeconds),
    steps: state.floorSteps,
    mappedPercent: Math.round(mappedFraction(state) * 100),
    score: floorTotal,
  });
  return floorTotal;
}

export function runGrade(state) {
  const score = currentScore(state);
  if (score >= 5200) return 'S — Master Cartographer';
  if (score >= 4200) return 'A — Floodline Surveyor';
  if (score >= 3200) return 'B — Archive Mapper';
  if (score >= 2200) return 'C — Damp Apprentice';
  return 'D — Soggy Scribbler';
}
