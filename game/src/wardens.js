// Archive wardens: four hunters with readable vision cones. The Ink Warden is slow
// with short sight, the Tide Warden is quick and quicker still on wet corridors, the
// Bell Warden walks a fixed patrol route and rings its bell the moment it sees you,
// and the Mirror Warden steps opposite to every step you take. Spotted means chased;
// caught means a heart, ten seconds and a hundred score.
import { DIRECTIONS } from './config.js';
import { bfsDistances, bfsPath, cellKey, isWall } from './maze.js';
import { isFlooded } from './flood.js';
import { makeSeededRandom, randomInt } from './random.js';

export const WARDEN_TYPES = {
  ink: {
    label: 'Ink Warden', short: 'INK', colour: '#5b3a8e', trim: '#c9b8ff',
    stepSeconds: 0.44, vision: 3,
    note: 'slow, short sight',
  },
  tide: {
    label: 'Tide Warden', short: 'TIDE', colour: '#14608e', trim: '#bfe9f5',
    stepSeconds: 0.32, wetStepSeconds: 0.21, vision: 4,
    note: 'fast, faster on wet stone',
  },
  bell: {
    label: 'Bell Warden', short: 'BELL', colour: '#8a5a10', trim: '#ffd97a',
    stepSeconds: 0.37, vision: 5,
    note: 'fixed patrol, rings on sight',
  },
  mirror: {
    label: 'Mirror Warden', short: 'MIRROR', colour: '#3d6a72', trim: '#eafcff',
    stepSeconds: 0.30, vision: 4,
    note: 'steps opposite to your steps',
  },
};

function farOpenCells(state, count) {
  const distances = bfsDistances(state.maze, state.maze.start, state.openGates);
  const cells = state.maze.openCells
    .map((cell) => ({ ...cell, d: distances.get(cellKey(cell.x, cell.y)) ?? 0 }))
    .filter((cell) => cell.d > 14
      && !(cell.x === state.maze.exit.x && cell.y === state.maze.exit.y))
    .sort((a, b) => b.d - a.d);
  const picked = [];
  for (const cell of cells) {
    if (picked.length >= count) break;
    if (picked.some((p) => Math.abs(p.x - cell.x) + Math.abs(p.y - cell.y) < 9)) continue;
    picked.push({ x: cell.x, y: cell.y });
  }
  return picked;
}

// Bell patrol waypoints: one far cell per quadrant, walked in a fixed loop.
function patrolWaypoints(state) {
  const { cols, rows } = state.maze;
  const quadrants = [
    { x: cols * 0.25, y: rows * 0.25 }, { x: cols * 0.75, y: rows * 0.25 },
    { x: cols * 0.75, y: rows * 0.75 }, { x: cols * 0.25, y: rows * 0.75 },
  ];
  return quadrants.map((q) => {
    let best = state.maze.openCells[0];
    let bestScore = Infinity;
    for (const cell of state.maze.openCells) {
      const score = Math.abs(cell.x - q.x) + Math.abs(cell.y - q.y);
      if (score < bestScore) { bestScore = score; best = cell; }
    }
    return { x: best.x, y: best.y };
  });
}

export function spawnWardens(state) {
  const types = state.floorSpec.wardens;
  const spawns = farOpenCells(state, types.length);
  state.wardenRandom = makeSeededRandom(state.baseSeed * 31 + state.floorIndex * 104729 + 7);
  state.wardens = types.map((type, index) => {
    const spawn = spawns[index] || state.maze.exit;
    return {
      type,
      spawn: { ...spawn },
      cellX: spawn.x, cellY: spawn.y,
      renderX: spawn.x, renderY: spawn.y,
      fromX: spawn.x, fromY: spawn.y,
      stepProgress: 1, moving: false,
      facing: 'west',
      mode: 'patrol', // patrol | chase
      path: [],
      target: null,
      waypointIndex: index % 4,
      waypoints: type === 'bell' ? patrolWaypoints(state) : null,
      waitSeconds: index * 0.7,
      mirrorQueue: [],
      alertUntil: 0,
    };
  });
  return state.wardens;
}

export function resetWardensToSpawn(state) {
  for (const warden of state.wardens || []) {
    warden.cellX = warden.spawn.x;
    warden.cellY = warden.spawn.y;
    warden.renderX = warden.spawn.x;
    warden.renderY = warden.spawn.y;
    warden.fromX = warden.spawn.x;
    warden.fromY = warden.spawn.y;
    warden.moving = false;
    warden.stepProgress = 1;
    warden.mode = 'patrol';
    warden.path = [];
    warden.target = null;
    warden.waitSeconds = 1.2;
    warden.mirrorQueue = [];
  }
}

// Straight-corridor line of sight: the cone's spine. Walls and locked gates block it.
export function wardenSeesPlayer(state, warden) {
  const spec = WARDEN_TYPES[warden.type];
  const px = state.player.cellX;
  const py = state.player.cellY;
  const dx = px - warden.cellX;
  const dy = py - warden.cellY;
  if (Math.abs(dx) + Math.abs(dy) <= 1) return true;
  const dir = DIRECTIONS.find((d) => d.name === warden.facing);
  if (!dir) return false;
  // Inside the cone: ahead within vision range, sideways drift at most half the range.
  const ahead = dx * dir.dx + dy * dir.dy;
  const side = Math.abs(dx * dir.dy - dy * dir.dx);
  if (ahead < 1 || ahead > spec.vision || side > Math.floor(ahead / 2)) return false;
  // The spine cells between warden and player must be open corridor.
  for (let step = 1; step < ahead; step += 1) {
    const cx = warden.cellX + dir.dx * step;
    const cy = warden.cellY + dir.dy * step;
    if (isWall(state.maze, cx, cy)) return false;
  }
  return true;
}

// Cells the cone covers, for rendering: ahead rows widening by one every two steps,
// clipped by the first wall on each row's spine.
export function visionConeCells(state, warden) {
  const spec = WARDEN_TYPES[warden.type];
  const dir = DIRECTIONS.find((d) => d.name === warden.facing);
  const cells = [];
  if (!dir) return cells;
  for (let ahead = 1; ahead <= spec.vision; ahead += 1) {
    const spineX = warden.cellX + dir.dx * ahead;
    const spineY = warden.cellY + dir.dy * ahead;
    if (isWall(state.maze, spineX, spineY)) break;
    const spread = Math.floor(ahead / 2);
    for (let side = -spread; side <= spread; side += 1) {
      const cx = spineX + dir.dy * side;
      const cy = spineY + dir.dx * side;
      if (!isWall(state.maze, cx, cy)) cells.push({ x: cx, y: cy, ahead });
    }
  }
  return cells;
}

function choosePatrolTarget(state, warden) {
  if (warden.type === 'bell' && warden.waypoints) {
    warden.waypointIndex = (warden.waypointIndex + 1) % warden.waypoints.length;
    return warden.waypoints[warden.waypointIndex];
  }
  const cells = state.maze.openCells;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const cell = cells[randomInt(state.wardenRandom, cells.length)];
    const away = Math.abs(cell.x - warden.cellX) + Math.abs(cell.y - warden.cellY);
    if (away > 8) return { x: cell.x, y: cell.y };
  }
  return { x: warden.spawn.x, y: warden.spawn.y };
}

function planPath(state, warden, goal) {
  const path = bfsPath(
    state.maze,
    { x: warden.cellX, y: warden.cellY },
    goal,
    state.openGates,
  );
  warden.path = path && path.length > 1 ? path.slice(1) : [];
}

// Advance every warden. hooks: onCatch(warden), onBell(warden) for sound/banner.
export function updateWardens(state, dt, hooks) {
  if (!state.wardens || state.mode !== 'playing') return;
  for (const warden of state.wardens) {
    const spec = WARDEN_TYPES[warden.type];
    if (warden.moving) {
      const wet = isFlooded(state, warden.cellX, warden.cellY);
      const tollFactor = state.floorSpec.modifier.id === 'toll' ? 0.85 : 1;
      const stepSeconds = (wet && spec.wetStepSeconds ? spec.wetStepSeconds : spec.stepSeconds) * tollFactor;
      warden.stepProgress = Math.min(1, warden.stepProgress + dt / stepSeconds);
      const t = warden.stepProgress;
      const eased = t * t * (3 - 2 * t);
      warden.renderX = warden.fromX + (warden.cellX - warden.fromX) * eased;
      warden.renderY = warden.fromY + (warden.cellY - warden.fromY) * eased;
      if (warden.stepProgress >= 1) warden.moving = false;
    } else if (warden.waitSeconds > 0) {
      warden.waitSeconds -= dt;
    } else {
      const sees = wardenSeesPlayer(state, warden);
      if (sees && warden.mode !== 'chase') {
        warden.mode = 'chase';
        warden.alertUntil = state.runSeconds + 2.5;
        if (warden.type === 'bell') hooks.onBell(warden);
        else hooks.onSpot(warden);
      }
      if (warden.mode === 'chase') {
        if (!sees && state.runSeconds > warden.alertUntil) {
          warden.mode = 'patrol';
          warden.path = [];
        } else {
          planPath(state, warden, { x: state.player.cellX, y: state.player.cellY });
        }
      }
      if (warden.type === 'mirror' && warden.mode === 'patrol'
        && warden.mirrorQueue && warden.mirrorQueue.length > 0) {
        // The Mirror Warden answers your steps with opposite steps of its own.
        const mirrored = warden.mirrorQueue.shift();
        const dir = DIRECTIONS.find((d) => d.name === mirrored);
        const nx = warden.cellX + dir.dx;
        const ny = warden.cellY + dir.dy;
        if (!isWall(state.maze, nx, ny)) {
          warden.path = [{ x: nx, y: ny }];
        } else {
          warden.waitSeconds = 0.12;
        }
      } else if (warden.mode === 'patrol' && warden.path.length === 0) {
        planPath(state, warden, choosePatrolTarget(state, warden));
        if (warden.path.length === 0) warden.waitSeconds = 0.8;
      }
      const next = warden.path.shift();
      if (next) {
        const dx = next.x - warden.cellX;
        const dy = next.y - warden.cellY;
        const dir = DIRECTIONS.find((d) => d.dx === dx && d.dy === dy);
        if (dir) {
          warden.facing = dir.name;
          warden.fromX = warden.cellX;
          warden.fromY = warden.cellY;
          warden.cellX = next.x;
          warden.cellY = next.y;
          warden.stepProgress = 0;
          warden.moving = true;
        }
      }
    }
    // Caught: same cell, and the cartographer is not in post-soaking grace.
    if (warden.cellX === state.player.cellX && warden.cellY === state.player.cellY
      && state.runSeconds >= (state.invulnerableUntil || 0)) {
      hooks.onCatch(warden);
      return;
    }
  }
}
