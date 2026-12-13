// Deterministic screenshot poses: fixed seeds and staged run states, so each shot is a
// different honest moment — the survey menu, a floor-13 warden hunt mid-run, the third
// gate swinging open with a Mirror Warden behind, and the twenty-four-floor summary.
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
  const route = bfsPath(state.maze, state.maze.start, state.maze.exit, state.openGates, null, true);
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

// Park each warden on a route cell at a staged distance from the cartographer,
// facing along the corridor so its vision cone washes visibly over the maze.
function stageWardens(state, route, upto, offsets, chasingIndex = -1) {
  state.wardens.forEach((warden, index) => {
    const at = Math.max(2, Math.min(route.length - 3, upto + (offsets[index] ?? 8)));
    const cell = route[at];
    const next = route[Math.min(at + 1, route.length - 1)];
    warden.cellX = cell.x;
    warden.cellY = cell.y;
    warden.renderX = cell.x;
    warden.renderY = cell.y;
    warden.fromX = cell.x;
    warden.fromY = cell.y;
    warden.moving = false;
    warden.stepProgress = 1;
    warden.facing = next.x > cell.x ? 'east' : next.x < cell.x ? 'west'
      : next.y > cell.y ? 'south' : 'north';
    warden.mode = index === chasingIndex ? 'chase' : 'patrol';
    warden.path = [];
    // The survey has seen them: ink their cells so the minimap shows purple pins.
    state.explored.add(cellKey(cell.x, cell.y));
  });
}

function stagePickups(state, shardsTaken, oilTaken) {
  state.maze.shardCells.slice(0, shardsTaken).forEach((cell) => {
    state.shardsTaken.add(cellKey(cell.x, cell.y));
  });
  state.shardsCollected += shardsTaken;
  state.maze.oilCells.slice(0, oilTaken).forEach((cell) => {
    state.oilTaken.add(cellKey(cell.x, cell.y));
  });
  state.oilCollected += oilTaken;
  // Reveal the remaining shards/oil on the board (they always render) and minimap area.
  for (const cell of [...state.maze.shardCells, ...state.maze.oilCells]) {
    state.explored.add(cellKey(cell.x, cell.y));
  }
}

export function applyShotPose(state, pose) {
  state.shotPose = pose;
  if (pose === 'start') {
    // The survey menu over floor 1: campaign, endless seed, daily — scale up front.
    startFloor(state, 0);
    state.mode = 'menu';
    state.runSeconds = 0;
    state.steps = 0;
    state.bankedScore = 0;
    state.floodLevel = -0.5;
    state.banner = '';
    state.bannerUntil = 0;
  } else if (pose === 'key') {
    // Floor 19, world IV: third gate just opened, Mirror Warden chasing behind.
    startFloor(state, 18);
    const gates = state.maze.gates;
    gates.forEach((gate) => state.openGates.add(cellKey(gate.x, gate.y)));
    state.maze.keyCells.forEach((cell) => state.keysTaken.add(cellKey(cell.x, cell.y)));
    state.keysCollected = state.maze.keyCells.length;
    state.keysHeld = 0;
    const gate = gates[gates.length - 1];
    const approach = gate
      ? [{ x: gate.x - 1, y: gate.y }, { x: gate.x + 1, y: gate.y }, { x: gate.x, y: gate.y - 1 }, { x: gate.x, y: gate.y + 1 }]
        .find((c) => c.x >= 0 && c.y >= 0 && c.x < state.maze.cols && c.y < state.maze.rows && !state.maze.walls[c.y][c.x])
      : state.maze.start;
    const route = bfsPath(state.maze, state.maze.start, approach, state.openGates, null, true)
      || [state.maze.start, approach];
    for (const cell of route) {
      placePlayer(state, cell);
      exploreAroundPlayer(state);
    }
    placePlayer(state, approach, gate && approach.x < gate.x ? 'east' : 'west');
    setFloodBehindPlayer(state, 12);
    layStagedBridge(state, route, route.length - 1);
    stageChalk(state, route, route.length - 1);
    stagePickups(state, 2, 1);
    const mirrorIndex = state.wardens.findIndex((w) => w.type === 'mirror');
    stageWardens(state, route, route.length - 1, [-16, 10, -7, 18, -24, 26], mirrorIndex);
    state.runSeconds = 1184;
    state.steps = 2210;
    state.bankedScore = 17840;
    state.shardsCollected = 52;
    state.banner = 'THIRD GATE OPEN — the Mirror Warden steps as you step';
    state.bannerUntil = 9999;
  } else if (pose === 'finish') {
    startFloor(state, 23);
    const { route } = walkRoute(state, 1);
    placePlayer(state, state.maze.exit, 'east');
    for (const cell of state.maze.openCells) state.explored.add(cellKey(cell.x, cell.y));
    state.maze.keyCells.forEach((cell) => state.keysTaken.add(cellKey(cell.x, cell.y)));
    state.maze.gates.forEach((gate) => state.openGates.add(cellKey(gate.x, gate.y)));
    stagePickups(state, 3, 2);
    state.shardsCollected = 68;
    state.keysCollected = 41;
    state.wardenCatches = 2;
    state.floodLevel = Math.floor(route.length * 0.62);
    state.floorSeconds = state.floorSpec.floodGraceSeconds
      + state.floodLevel / state.floorSpec.floodCellsPerSecond;
    state.runSeconds = 2416;
    state.steps = 4720;
    state.hearts = 2;
    state.bankedScore = 29200;
    state.penaltyScore = 340;
    const names = [
      'Reading Room', 'Map Vault', 'Ink Cellar', 'Chart Gallery', 'Index Rotunda', 'Paper Vault',
      'Flooded Stacks', 'Sunken Atrium', 'Tidebound Annex', 'Bell Shaft', 'Sluice Gallery', 'Chart Crypt',
      'Drowned Cloister', 'Sluice Warren', 'The Deep Stacks', 'Mirror Gallery', 'Ink Observatory', 'The Drowning Archive',
      'Bell Deep', 'Sunken Observatory', 'Mirror Vault', 'Tide Engine', 'The Last Index', 'The Bell Below the Archive',
    ];
    state.floorResults = names.map((name, i) => ({
      floor: i + 1,
      name,
      seconds: 52 + i * 7,
      steps: 118 + i * 13,
      mappedPercent: 58 + ((i * 7) % 38),
      shards: i % 4 === 3 ? 2 : 3,
      score: 760 + i * 38,
    }));
    state.mode = 'finished';
    state.banner = '';
    state.bannerUntil = 0;
  } else {
    // Cover: floor 13 of 24, world III — flood at the heels, five wardens hunting
    // (Mirror among them), plank laid, compass route inked, EXIT ahead.
    startFloor(state, 12);
    const fullRoute = bfsPath(state.maze, state.maze.start, state.maze.exit, state.openGates, null, true);
    let coverFraction = 0.5;
    for (let i = Math.floor(fullRoute.length * 0.46); i < fullRoute.length * 0.74; i += 1) {
      const cell = fullRoute[i];
      if (cell.y > state.maze.rows * 0.32 && cell.y < state.maze.rows * 0.72) {
        coverFraction = i / fullRoute.length;
        break;
      }
    }
    const { route, upto } = walkRoute(state, coverFraction);
    setFloodBehindPlayer(state, 5);
    layStagedBridge(state, route, upto);
    stageChalk(state, route, upto);
    stagePickups(state, 1, 1);
    stageWardens(state, route, upto, [9, -14, 17, -22, 26]);
    state.compassPath = route.slice(upto);
    state.compassUntil = 9999;
    state.compass = 1;
    state.runSeconds = 912;
    state.steps = 1548;
    state.bankedScore = 12480;
    state.shardsCollected = 34;
    state.banner = 'Five wardens hunt floor 13 — plank laid, compass inked, EXIT ahead';
    state.bannerUntil = 9999;
  }
  return state;
}
