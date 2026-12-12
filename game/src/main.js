// Floodline Cartographer entry point: wires state, input, sound and rendering into the
// game loop — smooth cell steps, click-to-pathfind, flood pressure, tools, five floors.
import { DIRECTIONS, FLOORS, PLAYER, VIEW } from './config.js';
import { bfsPath, cellKey, isWall } from './maze.js';
import { floodDistanceMap, floodGapCells, floodReach, isFlooded } from './flood.js';
import { bankFloorScore, createRun, exploreAroundPlayer, startFloor } from './state.js';
import { cycleTool, layBridge, selectTool, useSelectedTool } from './tools.js';
import { SoundEngine } from './audio.js';
import { attachInput } from './input.js';
import { drawGame, stagePointToCell } from './render.js';
import { applyShotPose } from './shots.js';

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const baseSeed = Number(params.get('seed')) || 20261212;
const shotPose = params.get('shot');

let state = createRun(baseSeed);
if (shotPose) applyShotPose(state, shotPose);
const sound = new SoundEngine();

function announce(text) {
  if (statusLine) statusLine.textContent = text;
}

function directionVector(name) {
  return DIRECTIONS.find((dir) => dir.name === name);
}

function canEnter(x, y) {
  if (x < 0 || y < 0 || x >= state.maze.cols || y >= state.maze.rows) return false;
  if (!state.maze.walls[y][x]) return true;
  return state.gateOpen && state.maze.gate && state.maze.gate.x === x && state.maze.gate.y === y;
}

function tryStep(directionName) {
  if (state.mode !== 'playing' || state.player.moving) return false;
  const dir = directionVector(directionName);
  state.player.facing = directionName;
  const tx = state.player.cellX + dir.dx;
  const ty = state.player.cellY + dir.dy;
  // The locked shortcut gate: brass key turns, bars swing, flood map redraws through it.
  if (state.maze.gate && tx === state.maze.gate.x && ty === state.maze.gate.y && !state.gateOpen) {
    if (state.hasKey) {
      state.gateOpen = true;
      state.hasKey = false;
      state.gateOpenedAt = state.runSeconds;
      state.floodDist = floodDistanceMap(state.maze, true); // water pours through too
      state.banner = 'SHORTCUT UNLOCKED — the brass gate swings open';
      state.bannerUntil = state.runSeconds + 3;
      sound.gate();
      announce('Shortcut gate unlocked');
      return tryStep(directionName);
    }
    state.banner = 'Locked shortcut — find the brass KEY first';
    state.bannerUntil = state.runSeconds + 2.4;
    sound.bump();
    return false;
  }
  if (!canEnter(tx, ty)) {
    sound.bump();
    return false;
  }
  // Stepping into flood water lays a plank when one is carried; otherwise it is a soaking.
  if (isFlooded(state, tx, ty)) {
    if (state.selectedTool === 'bridge' && layBridge(state, tx, ty)) {
      sound.plank();
    } else if (state.planks > 0 && state.selectedTool === 'bridge') {
      return false;
    }
  }
  state.player.fromX = state.player.cellX;
  state.player.fromY = state.player.cellY;
  state.player.cellX = tx;
  state.player.cellY = ty;
  state.player.stepProgress = 0;
  state.player.moving = true;
  state.steps += 1;
  state.floorSteps += 1;
  sound.step();
  return true;
}

function onArriveCell() {
  exploreAroundPlayer(state);
  const { cellX, cellY } = state.player;
  if (!state.keyTaken && cellX === state.maze.keyCell.x && cellY === state.maze.keyCell.y) {
    state.keyTaken = true;
    state.hasKey = true;
    state.keysCollected += 1;
    state.banner = 'BRASS KEY taken — the locked shortcut gate will open';
    state.bannerUntil = state.runSeconds + 3;
    sound.key();
    announce('Brass key collected');
  }
  if (!isFlooded(state, cellX, cellY) && floodGapCells(state) > 3) {
    state.safeCell = { x: cellX, y: cellY };
  }
  if (cellX === state.maze.exit.x && cellY === state.maze.exit.y) {
    clearFloor();
    return;
  }
  if (isFlooded(state, cellX, cellY)) floodSoaking();
}

function clearFloor() {
  const floorScore = bankFloorScore(state);
  state.moveQueue = [];
  state.heldDirection = null;
  if (state.floorIndex >= FLOORS.length - 1) {
    state.mode = 'finished';
    sound.finish();
    announce('Archive mapped. Run finished.');
  } else {
    state.mode = 'floor-clear';
    sound.floorClear();
    announce(`Floor ${state.floorIndex + 1} mapped for ${floorScore} points`);
  }
}

function nextFloor() {
  if (state.mode !== 'floor-clear') return;
  startFloor(state, state.floorIndex + 1);
  state.mode = 'playing';
  state.banner = `Floor ${state.floorIndex + 1} — ${state.floorSpec.name}: bigger archive, faster water`;
  state.bannerUntil = state.runSeconds + 3.6;
  announce(state.banner);
}

function floodSoaking() {
  if (state.runSeconds < (state.invulnerableUntil || 0)) return;
  state.hearts -= 1;
  state.floodHits += 1;
  state.runSeconds += PLAYER.floodTimePenaltySeconds;
  state.floorSeconds += PLAYER.floodTimePenaltySeconds;
  state.penaltyScore += PLAYER.floodScorePenalty;
  state.player.hurtFlashUntil = state.runSeconds + 0.9;
  state.moveQueue = [];
  sound.hurt();
  if (state.hearts <= 0) {
    state.mode = 'drowned';
    announce('The flood took the cartographer');
    return;
  }
  // Respawn at the last dry survey point (or the driest surveyed cell), briefly
  // invulnerable so one soaking can never chain into the next.
  if (isFlooded(state, state.safeCell.x, state.safeCell.y)) {
    let driest = null;
    let driestGap = -Infinity;
    for (const cell of state.maze.openCells) {
      if (!state.explored.has(cellKey(cell.x, cell.y))) continue;
      if (isFlooded(state, cell.x, cell.y)) continue;
      const gap = (state.floodDist.get(cellKey(cell.x, cell.y)) ?? 0) - state.floodLevel;
      if (gap > driestGap) { driestGap = gap; driest = cell; }
    }
    if (driest) state.safeCell = { x: driest.x, y: driest.y };
  }
  state.invulnerableUntil = state.runSeconds + 3;
  state.player.cellX = state.safeCell.x;
  state.player.cellY = state.safeCell.y;
  state.player.renderX = state.safeCell.x;
  state.player.renderY = state.safeCell.y;
  state.player.fromX = state.safeCell.x;
  state.player.fromY = state.safeCell.y;
  state.player.moving = false;
  state.player.stepProgress = 1;
  exploreAroundPlayer(state);
  state.banner = `SOAKED! -1 heart, +${PLAYER.floodTimePenaltySeconds}s, -${PLAYER.floodScorePenalty} score — back to dry ground`;
  state.bannerUntil = state.runSeconds + 3.4;
  announce(state.banner);
}

function queuePathTo(cell) {
  if (!cell || state.mode !== 'playing') return;
  if (isWall(state.maze, cell.x, cell.y)
    && !(state.maze.gate && cell.x === state.maze.gate.x && cell.y === state.maze.gate.y)) return;
  const path = bfsPath(
    state.maze,
    { x: state.player.cellX, y: state.player.cellY },
    cell,
    state.gateOpen || state.hasKey,
    (x, y) => isFlooded(state, x, y) && state.planks <= 0,
  );
  if (!path || path.length < 2) return;
  state.moveQueue = path.slice(1);
}

function updateMovement(dt) {
  const player = state.player;
  if (player.moving) {
    player.stepProgress = Math.min(1, player.stepProgress + dt / PLAYER.stepSeconds);
    const t = player.stepProgress;
    const eased = t * t * (3 - 2 * t);
    player.renderX = player.fromX + (player.cellX - player.fromX) * eased;
    player.renderY = player.fromY + (player.cellY - player.fromY) * eased;
    if (player.stepProgress >= 1) {
      player.moving = false;
      onArriveCell();
    }
    return;
  }
  if (state.mode !== 'playing') return;
  if (state.moveQueue.length > 0) {
    const next = state.moveQueue[0];
    const dx = next.x - player.cellX;
    const dy = next.y - player.cellY;
    const direction = DIRECTIONS.find((dir) => dir.dx === dx && dir.dy === dy);
    if (!direction || !tryStep(direction.name)) {
      state.moveQueue = [];
      return;
    }
    state.moveQueue.shift();
    return;
  }
  if (state.heldDirection) tryStep(state.heldDirection);
}

function update(dt) {
  if (state.shotPose) return; // staged poses hold still for the camera
  if (state.mode === 'playing') {
    state.runSeconds += dt;
    state.floorSeconds += dt;
    state.floodLevel = floodReach(state.floorSpec, state.floorSeconds);
    sound.setFloodProximity(floodGapCells(state));
    if (!state.player.moving && isFlooded(state, state.player.cellX, state.player.cellY)) {
      floodSoaking();
    }
  }
  updateMovement(dt);
}

function resizeCanvas() {
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(window.innerWidth * ratio);
  canvas.height = Math.round(window.innerHeight * ratio);
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

let lastTimestamp = performance.now();
function frame(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  update(dt);
  const scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0d2b2e';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, (canvas.width - VIEW.width * scale) / 2, (canvas.height - VIEW.height * scale) / 2);
  drawGame(ctx, state, timestamp / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function restartRun() {
  const muted = state.muted;
  state = createRun(baseSeed);
  state.muted = muted;
  announce('New survey run started');
}

attachInput(canvas, {
  anyGesture: () => sound.ensureStarted(),
  directionPressed: (direction) => {
    if (state.mode === 'floor-clear') { nextFloor(); return; }
    state.moveQueue = [];
    state.heldDirection = direction;
    tryStep(direction);
  },
  directionReleased: (direction, stillHeld) => {
    if (state.heldDirection === direction) state.heldDirection = stillHeld;
  },
  toolChosen: (tool) => {
    selectTool(state, tool);
    if (tool !== 'bridge') {
      const used = useSelectedTool(state);
      if (used && tool === 'chalk') sound.chalk();
      if (used && tool === 'compass') sound.compass();
    }
  },
  toolCycled: () => cycleTool(state),
  toolUsed: () => {
    const tool = state.selectedTool;
    const used = useSelectedTool(state);
    if (!used) return;
    if (tool === 'bridge') sound.plank();
    if (tool === 'chalk') sound.chalk();
    if (tool === 'compass') sound.compass();
  },
  restart: restartRun,
  pauseToggled: () => {
    if (state.mode === 'playing') state.mode = 'paused';
    else if (state.mode === 'paused' || state.mode === 'help') state.mode = 'playing';
  },
  muteToggled: () => {
    state.muted = !state.muted;
    sound.setMuted(state.muted);
    state.banner = state.muted ? 'Sound muted (M)' : 'Sound on (M)';
    state.bannerUntil = state.runSeconds + 1.6;
  },
  helpToggled: () => {
    if (state.mode === 'playing') state.mode = 'help';
    else if (state.mode === 'help') state.mode = 'playing';
  },
  confirm: () => nextFloor(),
  stageClicked: (px, py) => {
    if (state.mode === 'floor-clear') { nextFloor(); return; }
    const cell = stagePointToCell(state, px, py);
    if (cell) queuePathTo(cell);
  },
});

// Handle for programmed playtests: read state, drive floors, verify tools end to end.
window.__floodline = {
  get state() { return state; },
  tryStep,
  queuePathTo,
  nextFloor,
  restartRun,
  cellKey,
};
announce('Floodline Cartographer: map the archive before the flood does');
