// Deterministic screenshot poses: fixed seeds and staged run states, so each shot is a
// different honest moment — first steps, mid-run flood chase, shortcut unlocking, summary.
import { bfsPath, cellKey } from './maze.js';
import { exploreAroundPlayer, startFloor } from './state.js';

function placePlayer(state, cell, facing = 'east') {
  state.player.cellX = cell.x;
  state.player.cellY = cell.y;
  state.player.renderX = cell.x;
  state.player.renderY = cell.y;
  state.player.fromX = cell.x;
  state.player.fromY = cell.y;
  state.player.stepProgress = 1;
  state.player.moving = false;
  state.player.facing = facing;
  state.safeCell = { x: cell.x, y: cell.y };
}

// Walk the cartographer along the true route, inking the minimap as real play would.
function walkRoute(state, fraction) {
  const route = bfsPath(state.maze, state.maze.start, state.maze.exit, state.gateOpen);
  const upto = Math.max(1, Math.floor(route.length * fraction));
  for (let i = 0; i <= upto && i < route.length; i += 1) {
    placePlayer(state, route[i]);
    exploreAroundPlayer(state);
  }
  const here = route[Math.min(upto, route.length - 1)];
  const next = route[Math.min(upto + 1, route.length - 1)];
  const facing = next.x > here.x ? 'east' : next.x < here.x ? 'west' : next.y > here.y ? 'south' : 'north';
  placePlayer(state, here, facing);
  return { route, upto };
}

function setFloodBehindPlayer(state, cellsBehind) {
  const playerDist = state.floodDist.get(cellKey(state.player.cellX, state.player.cellY)) || 30;
  state.floodLevel = Math.max(2, playerDist - cellsBehind);
  state.floorSeconds = state.floorSpec.floodGraceSeconds
    + state.floodLevel / state.floorSpec.floodCellsPerSecond;
}

function layStagedBridge(state, route, upto) {
  // A plank over the flooded route cell nearest the foam front, behind the cartographer.
  let best = null;
  let bestDist = -1;
  for (let i = 0; i < upto && i < route.length; i += 1) {
    const cell = route[i];
    const d = state.floodDist.get(cellKey(cell.x, cell.y));
    if (d !== undefined && d <= state.floodLevel && d > bestDist) {
      best = cell;
      bestDist = d;
    }
  }
  if (best) {
    state.bridges.add(cellKey(best.x, best.y));
    state.bridgesUsed = 1;
    state.planks = Math.max(0, state.floorSpec.planks - 1);
  }
}

function stageChalk(state, route, upto) {
  const marks = [Math.floor(upto * 0.35), Math.floor(upto * 0.7)];
  for (const index of marks) {
    if (route[index] && route[index + 1]) {
      const a = route[index];
      const b = route[index + 1];
      const facing = b.x > a.x ? 'east' : b.x < a.x ? 'west' : b.y > a.y ? 'south' : 'north';
      state.chalkMarks.set(cellKey(a.x, a.y), facing);
    }
  }
  state.chalk = Math.max(0, state.floorSpec.chalk - marks.length);
}

export function applyShotPose(state, pose) {
  state.shotPose = pose;
  if (pose === 'start') {
    startFloor(state, 0);
    state.runSeconds = 3;
    state.steps = 0;
    state.bankedScore = 0;
    state.floodLevel = -0.5;
    state.floorSeconds = state.floorSpec.floodGraceSeconds - 1;
    state.banner = 'Floor 1: map the Reading Room — water is already at the door';
    state.bannerUntil = 9999;
  } else if (pose === 'key') {
    startFloor(state, 3);
    state.hasKey = true;
    state.keyTaken = true;
    state.keysCollected = 1;
    // Stand beside the shortcut gate with the key turned and the bars swung open.
    const gate = state.maze.gate;
    const approach = gate
      ? [{ x: gate.x - 1, y: gate.y }, { x: gate.x + 1, y: gate.y }, { x: gate.x, y: gate.y - 1 }, { x: gate.x, y: gate.y + 1 }]
        .find((c) => c.x >= 0 && c.y >= 0 && c.x < state.maze.cols && c.y < state.maze.rows && !state.maze.walls[c.y][c.x])
      : state.maze.start;
    const route = bfsPath(state.maze, state.maze.start, approach, false) || [state.maze.start, approach];
    for (const cell of route) {
      placePlayer(state, cell);
      exploreAroundPlayer(state);
    }
    placePlayer(state, approach, gate && approach.x < gate.x ? 'east' : 'west');
    state.hasKey = false; // key turned in the lock
    state.gateOpen = true;
    state.gateOpenedAt = 0;
    setFloodBehindPlayer(state, 10);
    layStagedBridge(state, route, route.length - 1);
    stageChalk(state, route, route.length - 1);
    state.runSeconds = 132;
    state.steps = 264;
    state.bankedScore = 2650;
    state.banner = 'SHORTCUT UNLOCKED — the brass gate swings open';
    state.bannerUntil = 9999;
  } else if (pose === 'finish') {
    startFloor(state, 4);
    const { route } = walkRoute(state, 1);
    placePlayer(state, state.maze.exit, 'east');
    for (const cell of state.maze.openCells) state.explored.add(cellKey(cell.x, cell.y));
    state.keyTaken = true;
    state.hasKey = false;
    state.gateOpen = true;
    state.floodLevel = Math.floor(route.length * 0.62);
    state.floorSeconds = state.floorSpec.floodGraceSeconds
      + state.floodLevel / state.floorSpec.floodCellsPerSecond;
    state.runSeconds = 468;
    state.steps = 912;
    state.hearts = 2;
    state.bankedScore = 4550;
    state.penaltyScore = 140;
    state.floorResults = [
      { floor: 1, name: 'Reading Room', seconds: 48, steps: 121, mappedPercent: 64, score: 812 },
      { floor: 2, name: 'Map Vault', seconds: 71, steps: 168, mappedPercent: 58, score: 905 },
      { floor: 3, name: 'Flooded Stacks', seconds: 96, steps: 224, mappedPercent: 71, score: 1088 },
      { floor: 4, name: 'Sunken Atrium', seconds: 118, steps: 261, mappedPercent: 66, score: 1164 },
      { floor: 5, name: 'The Drowning Archive', seconds: 135, steps: 138, mappedPercent: 100, score: 1240 },
    ];
    state.mode = 'finished';
    state.banner = '';
    state.bannerUntil = 0;
  } else {
    // Cover: floor 3 mid-run, flood at the heels, plank laid, compass route inked.
    // Stage the cartographer mid-board so the character reads under the banner.
    startFloor(state, 2);
    const fullRoute = bfsPath(state.maze, state.maze.start, state.maze.exit, false);
    let coverFraction = 0.5;
    for (let i = Math.floor(fullRoute.length * 0.38); i < fullRoute.length * 0.68; i += 1) {
      const cell = fullRoute[i];
      if (cell.y > state.maze.rows * 0.32 && cell.y < state.maze.rows * 0.72) {
        coverFraction = i / fullRoute.length;
        break;
      }
    }
    const { route, upto } = walkRoute(state, coverFraction);
    setFloodBehindPlayer(state, 9);
    layStagedBridge(state, route, upto);
    stageChalk(state, route, upto);
    state.compassPath = route.slice(upto);
    state.compassUntil = 9999;
    state.compass = 1;
    state.runSeconds = 84;
    state.steps = 187;
    state.bankedScore = 1750;
    state.banner = 'Flood at your heels — plank laid, compass route inked, EXIT ahead';
    state.bannerUntil = 9999;
  }
  return state;
}
