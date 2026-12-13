// Floodline Cartographer entry point: wires state, input, sound and rendering into the
// game loop — smooth cell steps, click-to-pathfind, flood pressure, hunting wardens,
// tools, and twenty-four campaign floors (or endless / daily seeded surveys).
import { DIRECTIONS, PLAYER, SCORE, VIEW } from './config.js';
import { bfsPath, cellKey, gateAt, isWall } from './maze.js';
import { resetWardensToSpawn, updateWardens, WARDEN_TYPES } from './wardens.js';
import { floodDistanceMap, floodGapCells, floodReach, isFlooded } from './flood.js';
import { bankFloorScore, createRun, exploreAroundPlayer, startFloor } from './state.js';
import { cycleTool, layBridge, selectTool, useSelectedTool } from './tools.js';
import { SoundEngine } from './audio.js';
import { attachInput } from './input.js';
import { drawGame, MENU_BUTTONS, stagePointToCell } from './render.js';
import { applyShotPose } from './shots.js';

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const shotPose = params.get('shot');
const requestedMode = params.get('mode');
const dailySeed = (() => {
  const now = new Date();
  return now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
})();
let baseSeed = Number(params.get('seed')) || 20261212;
let runKind = ['campaign', 'endless', 'daily'].includes(requestedMode) ? requestedMode : 'campaign';
if (runKind === 'daily' && !params.get('seed')) baseSeed = dailySeed;

let state = createRun(baseSeed, runKind, !shotPose && !requestedMode);
if (shotPose) applyShotPose(state, shotPose);
const sound = new SoundEngine();

function announce(text) {
  if (statusLine) statusLine.textContent = text;
}

function directionVector(name) {
  return DIRECTIONS.find((dir) => dir.name === name);
}

function sluicesDirected() {
  return state.floorSpec.modifier.id !== 'frozen';
}

function canEnter(x, y, directionName) {
  if (x < 0 || y < 0 || x >= state.maze.cols || y >= state.maze.rows) return false;
  // One-way sluices: downstream only, for the cartographer as for the water —
  // unless the Frozen sluices rule has frozen every arrow open.
  if (sluicesDirected()) {
    const sluiceHere = state.maze.sluices.get(cellKey(state.player.cellX, state.player.cellY));
    if (sluiceHere && sluiceHere !== directionName) return false;
    const sluiceThere = state.maze.sluices.get(cellKey(x, y));
    if (sluiceThere && sluiceThere !== directionName) return false;
  }
  if (!state.maze.walls[y][x]) return true;
  return gateAt(state.maze, x, y) !== null && state.openGates.has(cellKey(x, y));
}

function tryStep(directionName) {
  if (state.mode !== 'playing' || state.player.moving) return false;
  const dir = directionVector(directionName);
  state.player.facing = directionName;
  const tx = state.player.cellX + dir.dx;
  const ty = state.player.cellY + dir.dy;
  // A locked shortcut gate: brass key turns, bars swing, flood map redraws through it.
  if (gateAt(state.maze, tx, ty) && !state.openGates.has(cellKey(tx, ty))) {
    if (state.keysHeld > 0) {
      state.openGates.add(cellKey(tx, ty));
      state.keysHeld -= 1;
      state.gateOpenedAt = state.runSeconds;
      state.floodDist = floodDistanceMap(state.maze, state.openGates, sluicesDirected()); // water pours through too
      const which = state.openGates.size >= state.maze.gates.length ? 'ALL GATES OPEN' : 'SHORTCUT UNLOCKED';
      state.banner = `${which} — the brass gate swings open`;
      state.bannerUntil = state.runSeconds + 3;
      sound.gate();
      announce('Shortcut gate unlocked');
      return tryStep(directionName);
    }
    state.banner = 'Locked shortcut — find a brass KEY first';
    state.bannerUntil = state.runSeconds + 2.4;
    sound.bump();
    return false;
  }
  if (!canEnter(tx, ty, directionName)) {
    const sluice = sluicesDirected() ? (state.maze.sluices.get(cellKey(tx, ty))
      || state.maze.sluices.get(cellKey(state.player.cellX, state.player.cellY))) : null;
    if (sluice && sluice !== directionName) {
      state.banner = 'One-way sluice — downstream only';
      state.bannerUntil = state.runSeconds + 2.0;
    }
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
  // Every Mirror Warden answers this step with the opposite step.
  const opposite = { north: 'south', south: 'north', east: 'west', west: 'east' }[directionName];
  for (const warden of state.wardens || []) {
    if (warden.type === 'mirror') warden.mirrorQueue.push(opposite);
  }
  state.steps += 1;
  state.floorSteps += 1;
  sound.step();
  return true;
}

function onArriveCell() {
  exploreAroundPlayer(state);
  const { cellX, cellY } = state.player;
  const here = cellKey(cellX, cellY);
  if (!state.keysTaken.has(here)
    && state.maze.keyCells.some((c) => c.x === cellX && c.y === cellY)) {
    state.keysTaken.add(here);
    state.keysHeld += 1;
    state.keysCollected += 1;
    state.banner = `BRASS KEY taken (${state.keysHeld} in hand) — a locked gate will open`;
    state.bannerUntil = state.runSeconds + 3;
    sound.key();
    announce('Brass key collected');
  }
  if (!state.shardsTaken.has(here)
    && state.maze.shardCells.some((c) => c.x === cellX && c.y === cellY)) {
    state.shardsTaken.add(here);
    state.shardsCollected += 1;
    const rush = state.floorSpec.modifier.id === 'rush';
    const refund = rush ? SCORE.shardTimeRefundSeconds * 2 : SCORE.shardTimeRefundSeconds;
    state.floorSeconds = Math.max(0, state.floorSeconds - refund);
    if (rush) state.compass += 1;
    const value = SCORE.shard * (state.floorSpec.modifier.id === 'fog' ? 2 : 1);
    state.banner = `◆ SUN SHARD ${state.shardsTaken.size}/3 — +${value} score, -${refund}s${rush ? ', compass +1' : ''}`;
    state.bannerUntil = state.runSeconds + 2.6;
    sound.shard();
    announce('Sun shard collected');
  }
  if (!state.oilTaken.has(here)
    && state.maze.oilCells.some((c) => c.x === cellX && c.y === cellY)) {
    state.oilTaken.add(here);
    state.oilCollected += 1;
    state.lanternBonus = Math.min(2, state.lanternBonus + 1);
    state.compass += 1;
    exploreAroundPlayer(state);
    state.banner = 'Lantern oil — survey radius wider, compass +1';
    state.bannerUntil = state.runSeconds + 2.6;
    sound.oil();
    announce('Lantern oil collected');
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
  if (state.floorIndex >= state.totalFloors - 1) {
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
  const wardenCount = state.wardens.length;
  state.banner = `Floor ${state.floorIndex + 1} — ${state.floorSpec.name}: ${state.floorSpec.modifier.label}`
    + (wardenCount > 0 ? `, ${wardenCount} warden${wardenCount > 1 ? 's' : ''} hunting` : '');
  state.bannerUntil = state.runSeconds + 3.6;
  announce(state.banner);
}

function loseHeartAndRespawn(bannerText) {
  state.hearts -= 1;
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
  resetWardensToSpawn(state);
  state.banner = bannerText;
  state.bannerUntil = state.runSeconds + 3.4;
  announce(state.banner);
}

function floodSoaking() {
  if (state.runSeconds < (state.invulnerableUntil || 0)) return;
  state.floodHits += 1;
  loseHeartAndRespawn(
    `SOAKED! -1 heart, +${PLAYER.floodTimePenaltySeconds}s, -${PLAYER.floodScorePenalty} score — back to dry ground`,
  );
}

function wardenCaught(warden) {
  state.wardenCatches += 1;
  sound.hurt();
  loseHeartAndRespawn(
    `CAUGHT by the ${WARDEN_TYPES[warden.type].label}! -1 heart, +${PLAYER.catchTimePenaltySeconds}s, -${PLAYER.catchScorePenalty} score`,
  );
}

function queuePathTo(cell) {
  if (!cell || state.mode !== 'playing') return;
  if (isWall(state.maze, cell.x, cell.y) && !gateAt(state.maze, cell.x, cell.y)) return;
  const path = bfsPath(
    state.maze,
    { x: state.player.cellX, y: state.player.cellY },
    cell,
    state.keysHeld > 0 ? true : state.openGates,
    (x, y) => isFlooded(state, x, y) && state.planks <= 0,
    sluicesDirected(),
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
    updateWardens(state, dt, {
      onCatch: wardenCaught,
      onBell: () => {
        sound.bell();
        state.banner = '🔔 The Bell Warden has seen you — run!';
        state.bannerUntil = state.runSeconds + 2.6;
        announce('Bell Warden spotted you');
      },
      onSpot: (warden) => {
        sound.spot();
        state.banner = `The ${WARDEN_TYPES[warden.type].label} has your scent — break its line of sight`;
        state.bannerUntil = state.runSeconds + 2.4;
      },
    });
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
  state = createRun(baseSeed, runKind, false);
  state.muted = muted;
  announce('New survey run started');
}

function chooseMode(kind) {
  runKind = kind;
  if (kind === 'daily' && !params.get('seed')) baseSeed = dailySeed;
  else if (!params.get('seed')) baseSeed = 20261212;
  const muted = state.muted;
  state = createRun(baseSeed, runKind, false);
  state.muted = muted;
  state.banner = kind === 'campaign'
    ? 'Campaign — 24 floors, 4 worlds, 8 named rules. Map them all.'
    : kind === 'endless'
      ? `Endless Survey seed ${baseSeed} — how deep can you map?`
      : `Daily Survey ${dailySeed} — three floors, same maze for everyone`;
  state.bannerUntil = state.runSeconds + 3.6;
  announce(state.banner);
}

attachInput(canvas, {
  anyGesture: () => sound.ensureStarted(),
  directionPressed: (direction) => {
    if (state.mode === 'menu') { chooseMode('campaign'); return; }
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
      if (used && tool === 'tidebell') sound.tideBell();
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
    if (tool === 'tidebell') sound.tideBell();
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
  confirm: () => {
    if (state.mode === 'menu') chooseMode('campaign');
    else nextFloor();
  },
  modeChosen: (kind) => {
    if (state.mode === 'menu' || state.mode === 'finished' || state.mode === 'drowned') chooseMode(kind);
  },
  stageClicked: (px, py) => {
    if (state.mode === 'menu') {
      const button = MENU_BUTTONS.find(
        (b) => px >= b.x && px <= b.x + b.width && py >= b.y && py <= b.y + b.height,
      );
      if (button) chooseMode(button.kind);
      return;
    }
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
  chooseMode,
  startFloor: (index) => { startFloor(state, index); state.mode = 'playing'; },
  cellKey,
};
announce('Floodline Cartographer: map the archive before the flood does');
