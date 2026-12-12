// Painted rendering: hedge-and-stone archive walls, cream corridors inked by footsteps,
// animated flood water with a foam front, a glowing gold exit gate, and a cartographer
// with hat, map-roll backpack and lantern who reads at contact-sheet size.
import { BOARD, PALETTE, VIEW } from './config.js';
import { cellKey } from './maze.js';
import { floodGapCells, isFloodFront, isFlooded } from './flood.js';
import { cellHash } from './random.js';
import { drawBanner, drawControlsHint, drawSidePanel, drawTopHud } from './hud.js';
import { drawMinimap, drawStar, roundRect } from './minimap.js';
import { currentScore, formatClock, runGrade } from './state.js';

export function boardGeometry(maze) {
  const cell = Math.min(BOARD.width / maze.cols, BOARD.height / maze.rows);
  return {
    cell,
    originX: BOARD.x + (BOARD.width - cell * maze.cols) / 2,
    originY: BOARD.y + (BOARD.height - cell * maze.rows) / 2,
  };
}

export function cellCentre(geometry, x, y) {
  return {
    px: geometry.originX + (x + 0.5) * geometry.cell,
    py: geometry.originY + (y + 0.5) * geometry.cell,
  };
}

export function stagePointToCell(state, px, py) {
  const geometry = boardGeometry(state.maze);
  const x = Math.floor((px - geometry.originX) / geometry.cell);
  const y = Math.floor((py - geometry.originY) / geometry.cell);
  if (x < 0 || y < 0 || x >= state.maze.cols || y >= state.maze.rows) return null;
  return { x, y };
}

function drawBackdrop(ctx) {
  const gradient = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  gradient.addColorStop(0, '#14474c');
  gradient.addColorStop(1, '#0a2427');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = 'rgba(246,236,210,0.05)';
  for (let i = 0; i < 90; i += 1) {
    const x = cellHash(i, 7, 3) * VIEW.width;
    const y = 90 + cellHash(i, 11, 5) * (VIEW.height - 90);
    ctx.beginPath();
    ctx.arc(x, y, 1.6 + cellHash(i, 13) * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCorridorCell(ctx, state, geometry, x, y, now) {
  const { cell, originX, originY } = geometry;
  const px = originX + x * cell;
  const py = originY + y * cell;
  ctx.fillStyle = (x + y) % 2 === 0 ? PALETTE.corridor : PALETTE.corridorAlt;
  ctx.fillRect(px, py, cell + 0.6, cell + 0.6);
  // Stone tile seams and archive dust.
  ctx.strokeStyle = 'rgba(140,110,60,0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
  if (cellHash(x, y, 21) > 0.72) {
    ctx.fillStyle = 'rgba(140,110,60,0.35)';
    ctx.beginPath();
    ctx.arc(px + cell * (0.25 + cellHash(x, y, 22) * 0.5), py + cell * 0.65, cell * 0.07, 0, Math.PI * 2);
    ctx.fill();
  }
  // Ink trail: where the cartographer has stood, the map is being written.
  if (state.inkTrail.has(cellKey(x, y))) {
    ctx.fillStyle = 'rgba(18,58,61,0.30)';
    ctx.beginPath();
    ctx.arc(px + cell / 2, py + cell / 2, cell * 0.20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(18,58,61,0.55)';
    ctx.beginPath();
    ctx.arc(px + cell / 2, py + cell / 2, cell * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
  if (isFlooded(state, x, y) || state.bridges.has(cellKey(x, y))) drawFloodCell(ctx, px, py, cell, x, y, now);
  else if (isFloodFront(state, x, y)) {
    ctx.fillStyle = `rgba(29,127,168,${0.20 + 0.14 * Math.sin(now * 6 + x + y)})`;
    ctx.fillRect(px, py, cell + 0.6, cell + 0.6);
  }
  if (state.bridges.has(cellKey(x, y))) drawBridgePlanks(ctx, px, py, cell);
}

function drawFloodCell(ctx, px, py, cell, x, y, now) {
  const wave = Math.sin(now * 3.2 + x * 0.9 + y * 1.3) * 0.06;
  ctx.fillStyle = PALETTE.waterDeep;
  ctx.fillRect(px, py, cell + 0.6, cell + 0.6);
  ctx.fillStyle = PALETTE.water;
  ctx.fillRect(px, py + cell * (0.16 + wave), cell + 0.6, cell * 0.84);
  ctx.strokeStyle = 'rgba(191,233,245,0.85)';
  ctx.lineWidth = Math.max(1.4, cell * 0.07);
  ctx.beginPath();
  for (let i = 0; i <= 4; i += 1) {
    const wx = px + (cell * i) / 4;
    const wy = py + cell * (0.30 + 0.10 * Math.sin(now * 4 + x * 1.7 + i * 1.9));
    if (i === 0) ctx.moveTo(wx, wy); else ctx.lineTo(wx, wy);
  }
  ctx.stroke();
  if (cellHash(x, y, 31) > 0.6) {
    ctx.strokeStyle = 'rgba(191,233,245,0.5)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(px + cell * 0.68, py + cell * 0.72, cell * 0.13, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawBridgePlanks(ctx, px, py, cell) {
  ctx.save();
  ctx.fillStyle = PALETTE.woodDark;
  ctx.fillRect(px + 1, py + cell * 0.14, cell - 2, cell * 0.72);
  ctx.fillStyle = PALETTE.wood;
  for (let i = 0; i < 3; i += 1) {
    ctx.fillRect(px + 2, py + cell * (0.18 + i * 0.24), cell - 4, cell * 0.17);
  }
  ctx.strokeStyle = 'rgba(60,35,15,0.8)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(px + 1.5, py + cell * 0.14, cell - 3, cell * 0.72);
  ctx.restore();
}

function drawWallCell(ctx, state, geometry, x, y) {
  const { cell, originX, originY } = geometry;
  const px = originX + x * cell;
  const py = originY + y * cell;
  const isGate = state.maze.gate && state.maze.gate.x === x && state.maze.gate.y === y;
  if (isGate) {
    drawShortcutGate(ctx, state, px, py, cell);
    return;
  }
  // Hedge archive wall: deep teal-green mass, lit top edge, leaf speckle, stone foot.
  ctx.fillStyle = PALETTE.hedgeDark;
  ctx.fillRect(px, py, cell + 0.6, cell + 0.6);
  ctx.fillStyle = PALETTE.hedge;
  roundRect(ctx, px + 1, py + 1, cell - 2, cell * 0.78, Math.min(7, cell * 0.24));
  ctx.fill();
  ctx.fillStyle = PALETTE.hedgeLight;
  roundRect(ctx, px + 2, py + 2, cell - 4, cell * 0.30, Math.min(6, cell * 0.2));
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  for (let i = 0; i < 3; i += 1) {
    const lx = px + cell * (0.18 + cellHash(x * 3 + i, y, 41) * 0.64);
    const ly = py + cell * (0.16 + cellHash(x, y * 3 + i, 42) * 0.5);
    ctx.beginPath();
    ctx.ellipse(lx, ly, cell * 0.09, cell * 0.05, cellHash(x, y, i) * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(90,105,98,0.9)';
  ctx.fillRect(px, py + cell * 0.84, cell + 0.6, cell * 0.16);
}

function drawShortcutGate(ctx, state, px, py, cell) {
  ctx.save();
  ctx.fillStyle = state.gateOpen ? PALETTE.corridor : '#4a3566';
  ctx.fillRect(px, py, cell + 0.6, cell + 0.6);
  if (state.gateOpen) {
    ctx.fillStyle = 'rgba(244,185,66,0.35)';
    ctx.fillRect(px, py, cell, cell);
  }
  ctx.strokeStyle = '#c9a227';
  ctx.lineWidth = Math.max(2, cell * 0.09);
  const bars = 4;
  for (let i = 0; i < bars; i += 1) {
    const bx = px + cell * (0.16 + i * 0.23) + (state.gateOpen ? cell * 0.10 : 0);
    ctx.beginPath();
    ctx.moveTo(bx, py + cell * 0.06);
    ctx.lineTo(bx, py + cell * 0.94);
    ctx.stroke();
  }
  ctx.strokeStyle = '#8a5a00';
  ctx.lineWidth = Math.max(2.4, cell * 0.12);
  ctx.strokeRect(px + 1.5, py + 1.5, cell - 3, cell - 3);
  if (!state.gateOpen) {
    // Padlock.
    ctx.fillStyle = PALETTE.gold;
    roundRect(ctx, px + cell * 0.34, py + cell * 0.44, cell * 0.32, cell * 0.28, 3);
    ctx.fill();
    ctx.strokeStyle = PALETTE.goldBright;
    ctx.lineWidth = Math.max(2, cell * 0.08);
    ctx.beginPath();
    ctx.arc(px + cell / 2, py + cell * 0.44, cell * 0.13, Math.PI, 0);
    ctx.stroke();
  }
  ctx.restore();
}

function drawExitGate(ctx, state, geometry, now) {
  const { cell } = geometry;
  const { px, py } = cellCentre(geometry, state.maze.exit.x, state.maze.exit.y);
  const pulse = 1 + Math.sin(now * 3.4) * 0.10;
  ctx.save();
  const glow = ctx.createRadialGradient(px, py, 2, px, py, cell * 1.9 * pulse);
  glow.addColorStop(0, 'rgba(255,217,122,0.95)');
  glow.addColorStop(0.45, 'rgba(244,185,66,0.45)');
  glow.addColorStop(1, 'rgba(244,185,66,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(px, py, cell * 1.9 * pulse, 0, Math.PI * 2);
  ctx.fill();
  // Stone arch with gold doors thrown open.
  ctx.fillStyle = '#6b7a72';
  roundRect(ctx, px - cell * 0.46, py - cell * 0.52, cell * 0.92, cell * 1.04, cell * 0.3);
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  roundRect(ctx, px - cell * 0.30, py - cell * 0.38, cell * 0.60, cell * 0.90, cell * 0.24);
  ctx.fill();
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(px - cell * 0.46, py - cell * 0.52, cell * 0.16, cell * 1.04);
  ctx.fillRect(px + cell * 0.30, py - cell * 0.52, cell * 0.16, cell * 1.04);
  drawStar(ctx, px, py - cell * 0.62, cell * 0.30 * pulse, PALETTE.goldBright);
  ctx.font = `900 ${Math.max(13, cell * 0.52)}px Verdana, sans-serif`;
  ctx.textAlign = 'center';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(13,43,46,0.9)';
  ctx.strokeText('EXIT', px, py + cell * 0.86);
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillText('EXIT', px, py + cell * 0.86);
  ctx.restore();
}

function drawEntrance(ctx, state, geometry) {
  const { cell } = geometry;
  const { px, py } = cellCentre(geometry, state.maze.start.x, state.maze.start.y);
  ctx.save();
  ctx.fillStyle = 'rgba(18,58,61,0.85)';
  ctx.beginPath();
  ctx.arc(px, py, cell * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.max(11, cell * 0.42)}px Verdana, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('IN', px, py + cell * 0.15);
  ctx.restore();
}

function drawBrassKey(ctx, state, geometry, now) {
  if (state.keyTaken) return;
  const { cell } = geometry;
  const { px, py } = cellCentre(geometry, state.maze.keyCell.x, state.maze.keyCell.y);
  const bob = Math.sin(now * 3) * cell * 0.06;
  ctx.save();
  const glow = ctx.createRadialGradient(px, py + bob, 1, px, py + bob, cell * 0.85);
  glow.addColorStop(0, 'rgba(255,217,122,0.8)');
  glow.addColorStop(1, 'rgba(255,217,122,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(px, py + bob, cell * 0.85, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#b97e10';
  ctx.lineWidth = Math.max(3, cell * 0.13);
  ctx.beginPath();
  ctx.arc(px - cell * 0.16, py + bob, cell * 0.20, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(px + cell * 0.02, py + bob);
  ctx.lineTo(px + cell * 0.38, py + bob);
  ctx.moveTo(px + cell * 0.26, py + bob);
  ctx.lineTo(px + cell * 0.26, py + bob + cell * 0.20);
  ctx.moveTo(px + cell * 0.38, py + bob);
  ctx.lineTo(px + cell * 0.38, py + bob + cell * 0.26);
  ctx.stroke();
  ctx.font = `900 ${Math.max(10, cell * 0.38)}px Verdana, sans-serif`;
  ctx.textAlign = 'center';
  ctx.lineWidth = 3.4;
  ctx.strokeStyle = 'rgba(13,43,46,0.9)';
  ctx.strokeText('KEY', px, py + cell * 0.62);
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillText('KEY', px, py + cell * 0.62);
  ctx.restore();
}

function drawChalkMarks(ctx, state, geometry) {
  const { cell } = geometry;
  ctx.save();
  ctx.strokeStyle = PALETTE.chalkWhite;
  ctx.fillStyle = PALETTE.chalkWhite;
  ctx.lineWidth = Math.max(2.4, cell * 0.10);
  ctx.lineCap = 'round';
  const angles = { north: -Math.PI / 2, east: 0, south: Math.PI / 2, west: Math.PI };
  for (const [key, facing] of state.chalkMarks) {
    const [x, y] = key.split(',').map(Number);
    const { px, py } = cellCentre(geometry, x, y);
    const angle = angles[facing] ?? 0;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    ctx.beginPath();
    ctx.moveTo(px - dx * cell * 0.28, py - dy * cell * 0.28);
    ctx.lineTo(px + dx * cell * 0.30, py + dy * cell * 0.30);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(px + dx * cell * 0.42, py + dy * cell * 0.42);
    ctx.lineTo(px + dx * cell * 0.16 - dy * cell * 0.16, py + dy * cell * 0.16 + dx * cell * 0.16);
    ctx.lineTo(px + dx * cell * 0.16 + dy * cell * 0.16, py + dy * cell * 0.16 - dx * cell * 0.16);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawCompassPath(ctx, state, geometry) {
  if (!state.compassPath || state.runSeconds > state.compassUntil) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(244,185,66,0.95)';
  ctx.lineWidth = Math.max(3, geometry.cell * 0.16);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash([geometry.cell * 0.42, geometry.cell * 0.30]);
  ctx.beginPath();
  state.compassPath.forEach((cellPos, index) => {
    const { px, py } = cellCentre(geometry, cellPos.x, cellPos.y);
    if (index === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();
  ctx.restore();
}

function drawCartographer(ctx, state, geometry, now) {
  const { cell } = geometry;
  const px = geometry.originX + (state.player.renderX + 0.5) * cell;
  const py = geometry.originY + (state.player.renderY + 0.5) * cell;
  const bob = state.player.moving ? Math.abs(Math.sin(now * 16)) * cell * 0.07 : Math.sin(now * 2.4) * cell * 0.025;
  const hurt = state.runSeconds < state.player.hurtFlashUntil;
  ctx.save();
  // Oversize the cartographer a touch so the silhouette reads on a shrunken sheet.
  ctx.translate(px, py);
  ctx.scale(1.24, 1.24);
  ctx.translate(-px, -py);
  // Lantern light pool.
  const light = ctx.createRadialGradient(px, py, 2, px, py, cell * 1.55);
  light.addColorStop(0, 'rgba(255,224,150,0.50)');
  light.addColorStop(1, 'rgba(255,224,150,0)');
  ctx.fillStyle = light;
  ctx.beginPath(); ctx.arc(px, py, cell * 1.55, 0, Math.PI * 2); ctx.fill();
  // Shadow.
  ctx.fillStyle = 'rgba(10,30,32,0.35)';
  ctx.beginPath();
  ctx.ellipse(px, py + cell * 0.42, cell * 0.34, cell * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  const top = py - bob;
  // Coat body.
  ctx.fillStyle = hurt ? '#c0392b' : '#14666b';
  roundRect(ctx, px - cell * 0.30, top - cell * 0.08, cell * 0.60, cell * 0.52, cell * 0.18);
  ctx.fill();
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(px - cell * 0.30, top + cell * 0.22, cell * 0.60, cell * 0.09);
  // Map-roll backpack.
  ctx.fillStyle = PALETTE.parchment;
  roundRect(ctx, px - cell * 0.44, top - cell * 0.02, cell * 0.20, cell * 0.42, cell * 0.09);
  ctx.fill();
  ctx.strokeStyle = PALETTE.parchmentEdge;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Head and wide surveyor hat.
  ctx.fillStyle = '#e8b08a';
  ctx.beginPath(); ctx.arc(px, top - cell * 0.26, cell * 0.24, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7a4a21';
  ctx.beginPath();
  ctx.ellipse(px, top - cell * 0.40, cell * 0.46, cell * 0.15, 0, 0, Math.PI * 2);
  ctx.fill();
  roundRect(ctx, px - cell * 0.26, top - cell * 0.68, cell * 0.52, cell * 0.32, cell * 0.12);
  ctx.fill();
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(px - cell * 0.26, top - cell * 0.44, cell * 0.52, cell * 0.08);
  // Eyes toward facing.
  const look = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] }[state.player.facing];
  ctx.fillStyle = '#123a3d';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(px + side * cell * 0.10 + look[0] * cell * 0.06, top - cell * 0.24 + look[1] * cell * 0.04, Math.max(1.6, cell * 0.045), 0, Math.PI * 2);
    ctx.fill();
  }
  // Lantern in hand.
  const lanternX = px + cell * 0.42;
  const lanternY = top + cell * 0.18 + Math.sin(now * 5) * cell * 0.03;
  ctx.strokeStyle = '#5a3a16';
  ctx.lineWidth = Math.max(2, cell * 0.07);
  ctx.beginPath();
  ctx.moveTo(px + cell * 0.28, top + cell * 0.08);
  ctx.lineTo(lanternX, lanternY - cell * 0.16);
  ctx.stroke();
  ctx.fillStyle = '#ffd97a';
  roundRect(ctx, lanternX - cell * 0.11, lanternY - cell * 0.14, cell * 0.22, cell * 0.28, 3);
  ctx.fill();
  ctx.strokeStyle = '#8a5a00';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();
}

function drawFloodVignette(ctx, state) {
  const gap = floodGapCells(state);
  if (state.floodLevel < 0 || gap > 9 || state.mode !== 'playing') return;
  const strength = Math.max(0, (9 - gap) / 9) * 0.42;
  const gradient = ctx.createRadialGradient(458, 396, 260, 458, 396, 640);
  gradient.addColorStop(0, 'rgba(18,94,134,0)');
  gradient.addColorStop(1, `rgba(18,94,134,${strength})`);
  ctx.fillStyle = gradient;
  ctx.fillRect(BOARD.x, BOARD.y, BOARD.width, BOARD.height);
  if (gap < 4.5) {
    ctx.save();
    ctx.font = '900 24px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(13,43,46,0.9)';
    const label = '⚠ THE FLOOD IS AT YOUR HEELS';
    ctx.strokeText(label, 458, 676);
    ctx.fillStyle = '#bfe9f5';
    ctx.fillText(label, 458, 676);
    ctx.restore();
  }
}

function overlayPanel(ctx, title, lines, accent = PALETTE.gold) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,28,30,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const width = 720;
  const height = 150 + lines.length * 38;
  const x = (VIEW.width - width) / 2;
  const y = (VIEW.height - height) / 2;
  ctx.fillStyle = PALETTE.parchment;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  roundRect(ctx, x, y, width, height, 18);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'center';
  ctx.font = '900 42px Georgia, serif';
  ctx.fillText(title, VIEW.width / 2, y + 66);
  lines.forEach((line, index) => {
    ctx.font = line.length > 52 ? '700 19px Verdana, sans-serif' : '700 22px Verdana, sans-serif';
    ctx.fillText(line, VIEW.width / 2, y + 118 + index * 38);
  });
  ctx.restore();
}

function drawModeOverlay(ctx, state) {
  if (state.mode === 'paused') {
    overlayPanel(ctx, 'PAUSED', ['The water waits. So does the archive.', 'P to resume · R to restart the run']);
  } else if (state.mode === 'help') {
    overlayPanel(ctx, 'HOW TO SURVEY', [
      'WASD / arrows / click — move (click pathfinds)',
      'Flood creeps from IN along corridors. Do not get wet.',
      '[1] Bridge plank: step into water to lay it',
      '[2] Chalk: E marks a junction arrow',
      '[3] Compass: E inks the exit route (-40)',
      'Brass KEY opens the locked shortcut gate',
      'Score = mapped cells + key + time + efficient steps',
      'H to close · M mute · R restart',
    ]);
  } else if (state.mode === 'floor-clear') {
    const last = state.floorResults[state.floorResults.length - 1];
    overlayPanel(ctx, `FLOOR ${last.floor} MAPPED!`, [
      `${last.name} — ${last.mappedPercent}% surveyed in ${formatClock(last.seconds)}`,
      `${last.steps} steps · floor score ${last.score}`,
      `Run score ${currentScore(state)} — the water is faster below…`,
      'Enter / click for the next floor',
    ]);
  } else if (state.mode === 'finished') {
    const lines = state.floorResults.map(
      (r) => `Floor ${r.floor} ${r.name}: ${r.mappedPercent}% · ${formatClock(r.seconds)} · ${r.steps} steps · ${r.score}`,
    );
    lines.push(`TOTAL ${currentScore(state)} · ${formatClock(state.runSeconds)} · ${state.steps} steps`);
    lines.push(runGrade(state));
    lines.push('R to survey the archive again');
    overlayPanel(ctx, 'ARCHIVE MAPPED!', lines);
  } else if (state.mode === 'drowned') {
    overlayPanel(ctx, 'THE ARCHIVE KEEPS ITS MAP', [
      `The flood took the cartographer on floor ${state.floorIndex + 1}.`,
      `Score ${currentScore(state)} · ${formatClock(state.runSeconds)} · ${state.steps} steps`,
      'R to restart — lay planks earlier, chalk the junctions',
    ], PALETTE.water);
  }
}

export function drawGame(ctx, state, nowSeconds) {
  drawBackdrop(ctx);
  const geometry = boardGeometry(state.maze);
  // Board frame.
  ctx.save();
  ctx.fillStyle = '#0a2427';
  ctx.strokeStyle = PALETTE.parchmentEdge;
  ctx.lineWidth = 3;
  roundRect(ctx, BOARD.x - 6, BOARD.y - 6, BOARD.width + 12, BOARD.height + 12, 14);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  for (let y = 0; y < state.maze.rows; y += 1) {
    for (let x = 0; x < state.maze.cols; x += 1) {
      if (!state.maze.walls[y][x]) drawCorridorCell(ctx, state, geometry, x, y, nowSeconds);
    }
  }
  drawCompassPath(ctx, state, geometry);
  drawChalkMarks(ctx, state, geometry);
  for (let y = 0; y < state.maze.rows; y += 1) {
    for (let x = 0; x < state.maze.cols; x += 1) {
      if (state.maze.walls[y][x]) drawWallCell(ctx, state, geometry, x, y);
    }
  }
  drawEntrance(ctx, state, geometry);
  drawBrassKey(ctx, state, geometry, nowSeconds);
  drawExitGate(ctx, state, geometry, nowSeconds);
  drawCartographer(ctx, state, geometry, nowSeconds);
  drawFloodVignette(ctx, state);
  drawTopHud(ctx, state);
  drawSidePanel(ctx, state);
  drawMinimap(ctx, state, 910, 170, 348, 214, nowSeconds);
  drawBanner(ctx, state);
  drawControlsHint(ctx);
  drawModeOverlay(ctx, state);
}
