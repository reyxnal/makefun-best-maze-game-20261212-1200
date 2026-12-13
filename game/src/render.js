// Painted rendering: hedge-and-stone archive walls, cream corridors inked by footsteps,
// animated flood water with a foam front, a glowing gold exit gate, and a cartographer
// with hat, map-roll backpack and lantern who reads at contact-sheet size.
import { BOARD, PALETTE, VIEW } from './config.js';
import { cellKey, gateAt } from './maze.js';
import { WARDEN_TYPES, visionConeCells } from './wardens.js';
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
  // Soft top-light: each tile is lit from above, darker toward its foot.
  const tileShade = ctx.createLinearGradient(px, py, px, py + cell);
  tileShade.addColorStop(0, 'rgba(255,250,230,0.20)');
  tileShade.addColorStop(1, 'rgba(120,85,35,0.14)');
  ctx.fillStyle = tileShade;
  ctx.fillRect(px, py, cell + 0.6, cell + 0.6);
  // Contact shadow cast by a wall standing to the north.
  if (y > 0 && state.maze.walls[y - 1][x]) {
    const wallShadow = ctx.createLinearGradient(px, py, px, py + cell * 0.55);
    wallShadow.addColorStop(0, 'rgba(10,35,32,0.38)');
    wallShadow.addColorStop(1, 'rgba(10,35,32,0)');
    ctx.fillStyle = wallShadow;
    ctx.fillRect(px, py, cell + 0.6, cell * 0.55);
  }
  if (cellHash(x, y, 23) > 0.82) {
    ctx.strokeStyle = 'rgba(120,90,50,0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px + cell * 0.2, py + cell * 0.8);
    ctx.lineTo(px + cell * 0.45, py + cell * 0.55);
    ctx.lineTo(px + cell * 0.7, py + cell * 0.62);
    ctx.stroke();
  }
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
  if (isFlooded(state, x, y) || state.bridges.has(cellKey(x, y))) drawFloodCell(ctx, px, py, cell, x, y, now, state);
  else if (isFloodFront(state, x, y)) {
    ctx.fillStyle = `rgba(29,127,168,${0.20 + 0.14 * Math.sin(now * 6 + x + y)})`;
    ctx.fillRect(px, py, cell + 0.6, cell + 0.6);
  }
  if (state.bridges.has(cellKey(x, y))) drawBridgePlanks(ctx, px, py, cell);
  const sluice = state.maze.sluices?.get(cellKey(x, y));
  if (sluice) drawSluiceArrow(ctx, px, py, cell, sluice, state.floorSpec.modifier.id === 'frozen');
}

// One-way sluice: a blue channel arrow — pass downstream only, never back up.
function drawSluiceArrow(ctx, px, py, cell, direction, frozen = false) {
  const angles = { north: -Math.PI / 2, east: 0, south: Math.PI / 2, west: Math.PI };
  const angle = angles[direction] ?? 0;
  ctx.save();
  ctx.translate(px + cell / 2, py + cell / 2);
  ctx.rotate(angle);
  ctx.fillStyle = frozen ? 'rgba(191,233,245,0.95)' : 'rgba(29,127,168,0.85)';
  ctx.beginPath();
  ctx.moveTo(-cell * 0.34, -cell * 0.16);
  ctx.lineTo(cell * 0.10, -cell * 0.16);
  ctx.lineTo(cell * 0.10, -cell * 0.34);
  ctx.lineTo(cell * 0.42, 0);
  ctx.lineTo(cell * 0.10, cell * 0.34);
  ctx.lineTo(cell * 0.10, cell * 0.16);
  ctx.lineTo(-cell * 0.34, cell * 0.16);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFloodCell(ctx, px, py, cell, x, y, now, state = null) {
  const wave = Math.sin(now * 3.2 + x * 0.9 + y * 1.3) * 0.06;
  const depth = ctx.createLinearGradient(px, py, px, py + cell);
  depth.addColorStop(0, PALETTE.water);
  depth.addColorStop(1, PALETTE.waterDeep);
  ctx.fillStyle = depth;
  ctx.fillRect(px, py, cell + 0.6, cell + 0.6);
  ctx.fillStyle = 'rgba(191,233,245,0.20)';
  ctx.fillRect(px, py + cell * (0.10 + wave), cell + 0.6, cell * 0.16);
  // Foam lip where the water meets a dry corridor or a wall foot.
  if (state) {
    ctx.fillStyle = 'rgba(230,248,252,0.85)';
    const lip = Math.max(2, cell * 0.09);
    if (y + 1 >= state.maze.rows || state.maze.walls[y + 1][x] || !isFlooded(state, x, y + 1)) {
      ctx.fillRect(px, py + cell - lip, cell + 0.6, lip);
    }
    if (y === 0 || state.maze.walls[y - 1][x]) ctx.fillRect(px, py, cell + 0.6, lip * 0.7);
  }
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
  if (gateAt(state.maze, x, y)) {
    drawShortcutGate(ctx, state, px, py, cell, x, y);
    return;
  }
  // Hedge archive wall: shaded belly, mid mass, sunlit crown, leaf clusters,
  // and a stone foot — four value steps so walls read as solid, not flat tiles.
  ctx.fillStyle = '#0f3d36';
  ctx.fillRect(px, py, cell + 0.6, cell + 0.6);
  const belly = ctx.createLinearGradient(px, py, px, py + cell);
  belly.addColorStop(0, PALETTE.hedge);
  belly.addColorStop(0.72, PALETTE.hedgeDark);
  belly.addColorStop(1, '#0f3d36');
  ctx.fillStyle = belly;
  roundRect(ctx, px + 1, py + 1, cell - 2, cell * 0.82, Math.min(7, cell * 0.24));
  ctx.fill();
  const crown = ctx.createLinearGradient(px, py, px, py + cell * 0.42);
  crown.addColorStop(0, '#57b894');
  crown.addColorStop(1, PALETTE.hedgeLight);
  ctx.fillStyle = crown;
  roundRect(ctx, px + 2, py + 2, cell - 4, cell * 0.34, Math.min(6, cell * 0.2));
  ctx.fill();
  // Leaf clusters: darker pockets low, bright tips high, stable per cell.
  for (let i = 0; i < 5; i += 1) {
    const lx = px + cell * (0.14 + cellHash(x * 3 + i, y, 41) * 0.72);
    const ly = py + cell * (0.12 + cellHash(x, y * 3 + i, 42) * 0.58);
    ctx.fillStyle = ly < py + cell * 0.36 ? 'rgba(220,255,235,0.28)' : 'rgba(6,40,34,0.30)';
    ctx.beginPath();
    ctx.ellipse(lx, ly, cell * 0.11, cell * 0.06, cellHash(x, y, i) * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Stone foot with a lit top edge and mortar joints.
  ctx.fillStyle = '#77857c';
  ctx.fillRect(px, py + cell * 0.84, cell + 0.6, cell * 0.16);
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(px, py + cell * 0.84, cell + 0.6, Math.max(1.4, cell * 0.045));
  ctx.fillStyle = 'rgba(40,55,50,0.55)';
  const joint = px + cell * (0.3 + cellHash(x, y, 43) * 0.4);
  ctx.fillRect(joint, py + cell * 0.86, Math.max(1.2, cell * 0.04), cell * 0.14);
}

function drawShortcutGate(ctx, state, px, py, cell, gateX, gateY) {
  const gateOpen = state.openGates.has(cellKey(gateX, gateY));
  ctx.save();
  ctx.fillStyle = gateOpen ? PALETTE.corridor : '#4a3566';
  ctx.fillRect(px, py, cell + 0.6, cell + 0.6);
  if (gateOpen) {
    ctx.fillStyle = 'rgba(244,185,66,0.35)';
    ctx.fillRect(px, py, cell, cell);
  }
  ctx.strokeStyle = '#c9a227';
  ctx.lineWidth = Math.max(2, cell * 0.09);
  const bars = 4;
  for (let i = 0; i < bars; i += 1) {
    const bx = px + cell * (0.16 + i * 0.23) + (gateOpen ? cell * 0.10 : 0);
    ctx.beginPath();
    ctx.moveTo(bx, py + cell * 0.06);
    ctx.lineTo(bx, py + cell * 0.94);
    ctx.stroke();
  }
  ctx.strokeStyle = '#8a5a00';
  ctx.lineWidth = Math.max(2.4, cell * 0.12);
  ctx.strokeRect(px + 1.5, py + 1.5, cell - 3, cell - 3);
  if (!gateOpen) {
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
  // Slow god-rays so the exit breathes even in a still frame.
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(now * 0.22);
  ctx.fillStyle = 'rgba(255,217,122,0.16)';
  for (let i = 0; i < 6; i += 1) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(cell * 1.85, -cell * 0.20);
    ctx.lineTo(cell * 1.85, cell * 0.20);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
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

function drawBrassKeys(ctx, state, geometry, now) {
  for (const keyCell of state.maze.keyCells) {
    if (state.keysTaken.has(cellKey(keyCell.x, keyCell.y))) continue;
    drawBrassKey(ctx, state, geometry, now, keyCell);
  }
}

function drawBrassKey(ctx, state, geometry, now, keyCell) {
  const { cell } = geometry;
  const { px, py } = cellCentre(geometry, keyCell.x, keyCell.y);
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


// Sun Shards: gold diamonds worth score and five seconds back. Lantern oil: amber
// flasks that widen the survey radius and refill a compass ping.
function drawShardsAndOil(ctx, state, geometry, now) {
  const { cell } = geometry;
  for (const shard of state.maze.shardCells) {
    if (state.shardsTaken.has(cellKey(shard.x, shard.y))) continue;
    const { px, py } = cellCentre(geometry, shard.x, shard.y);
    const bob = Math.sin(now * 3.6 + shard.x) * cell * 0.05;
    ctx.save();
    const glow = ctx.createRadialGradient(px, py + bob, 1, px, py + bob, cell * 0.8);
    glow.addColorStop(0, 'rgba(255,217,122,0.85)');
    glow.addColorStop(1, 'rgba(255,217,122,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(px, py + bob, cell * 0.8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.gold;
    ctx.strokeStyle = '#8a5a00';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, py + bob - cell * 0.36);
    ctx.lineTo(px + cell * 0.24, py + bob);
    ctx.lineTo(px, py + bob + cell * 0.36);
    ctx.lineTo(px - cell * 0.24, py + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = `rgba(255,243,196,${0.55 + Math.sin(now * 5 + shard.y) * 0.35})`;
    ctx.lineWidth = Math.max(1.6, cell * 0.06);
    ctx.beginPath();
    ctx.moveTo(px - cell * 0.42, py + bob);
    ctx.lineTo(px + cell * 0.42, py + bob);
    ctx.moveTo(px, py + bob - cell * 0.52);
    ctx.lineTo(px, py + bob + cell * 0.52);
    ctx.stroke();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.moveTo(px, py + bob - cell * 0.36);
    ctx.lineTo(px + cell * 0.24, py + bob);
    ctx.lineTo(px, py + bob);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  for (const flask of state.maze.oilCells) {
    if (state.oilTaken.has(cellKey(flask.x, flask.y))) continue;
    const { px, py } = cellCentre(geometry, flask.x, flask.y);
    ctx.save();
    ctx.fillStyle = '#d98a1f';
    ctx.strokeStyle = '#7a4a00';
    ctx.lineWidth = 1.8;
    roundRect(ctx, px - cell * 0.16, py - cell * 0.10, cell * 0.32, cell * 0.38, cell * 0.10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#7a4a00';
    ctx.fillRect(px - cell * 0.07, py - cell * 0.26, cell * 0.14, cell * 0.16);
    ctx.fillStyle = 'rgba(255,243,196,0.9)';
    ctx.beginPath();
    ctx.arc(px, py + cell * 0.08, cell * 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// Wardens: hooded hunters, colour-coded by type, vision cone washed over the
// corridors they watch — redder and brighter the moment one is chasing you.
function drawWardens(ctx, state, geometry, now) {
  const { cell } = geometry;
  for (const warden of state.wardens || []) {
    const spec = WARDEN_TYPES[warden.type];
    const chasing = warden.mode === 'chase';
    ctx.save();
    for (const coneCell of visionConeCells(state, warden)) {
      const px = geometry.originX + coneCell.x * cell;
      const py = geometry.originY + coneCell.y * cell;
      const fade = 1 - coneCell.ahead / (spec.vision + 1.5);
      ctx.fillStyle = chasing
        ? `rgba(217,83,79,${0.24 + fade * 0.38})`
        : `rgba(217,83,79,${0.13 + fade * 0.30})`;
      ctx.fillRect(px, py, cell + 0.6, cell + 0.6);
    }
    ctx.restore();
  }
  for (const warden of state.wardens || []) {
    const spec = WARDEN_TYPES[warden.type];
    const px = geometry.originX + (warden.renderX + 0.5) * cell;
    const py = geometry.originY + (warden.renderY + 0.5) * cell;
    const bob = warden.moving ? Math.abs(Math.sin(now * 13)) * cell * 0.06 : 0;
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(1.18, 1.18);
    ctx.translate(-px, -py);
    // Contact shadow: tight dark core plus a soft halo, grounded on the tile.
    ctx.fillStyle = 'rgba(8,26,28,0.30)';
    ctx.beginPath();
    ctx.ellipse(px, py + cell * 0.46, cell * 0.50, cell * 0.17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(8,26,28,0.48)';
    ctx.beginPath();
    ctx.ellipse(px, py + cell * 0.44, cell * 0.36, cell * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
    const top = py - bob;
    // Four silhouettes, readable at a glance: Ink tall and thin with a quill,
    // Tide broad with a fin crest and wave hem, Bell round under a wide brim.
    const bodyShade = ctx.createLinearGradient(px - cell * 0.4, top, px + cell * 0.4, top);
    bodyShade.addColorStop(0, spec.colour);
    bodyShade.addColorStop(0.55, spec.colour);
    bodyShade.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = bodyShade;
    if (warden.type === 'ink') {
      ctx.beginPath();
      ctx.moveTo(px - cell * 0.24, top + cell * 0.46);
      ctx.quadraticCurveTo(px - cell * 0.26, top - cell * 0.42, px, top - cell * 0.68);
      ctx.quadraticCurveTo(px + cell * 0.26, top - cell * 0.42, px + cell * 0.24, top + cell * 0.46);
      ctx.closePath();
      ctx.fill();
      // Ink drips at the hem and a pale quill over the shoulder.
      ctx.fillStyle = '#2a1a4a';
      for (const dripX of [-0.14, 0.02, 0.16]) {
        ctx.beginPath();
        ctx.ellipse(px + cell * dripX, top + cell * 0.50, cell * 0.05, cell * 0.09, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#f2e4c4';
      ctx.lineWidth = Math.max(2, cell * 0.07);
      ctx.beginPath();
      ctx.moveTo(px + cell * 0.22, top + cell * 0.10);
      ctx.quadraticCurveTo(px + cell * 0.52, top - cell * 0.30, px + cell * 0.44, top - cell * 0.58);
      ctx.stroke();
    } else if (warden.type === 'tide') {
      ctx.beginPath();
      ctx.moveTo(px - cell * 0.40, top + cell * 0.40);
      ctx.quadraticCurveTo(px - cell * 0.42, top - cell * 0.34, px, top - cell * 0.48);
      ctx.quadraticCurveTo(px + cell * 0.42, top - cell * 0.34, px + cell * 0.40, top + cell * 0.40);
      // Wave hem.
      for (let i = 0; i < 4; i += 1) {
        const wx = px + cell * (0.40 - i * 0.20);
        ctx.quadraticCurveTo(wx - cell * 0.10, top + cell * 0.56, wx - cell * 0.20, top + cell * 0.40);
      }
      ctx.closePath();
      ctx.fill();
      // Fin crest.
      ctx.fillStyle = spec.trim;
      ctx.beginPath();
      ctx.moveTo(px - cell * 0.06, top - cell * 0.44);
      ctx.quadraticCurveTo(px + cell * 0.04, top - cell * 0.78, px + cell * 0.22, top - cell * 0.62);
      ctx.quadraticCurveTo(px + cell * 0.10, top - cell * 0.50, px + cell * 0.14, top - cell * 0.40);
      ctx.closePath();
      ctx.fill();
    } else if (warden.type === 'mirror') {
      // Mirror: a tall silver oval in a dark frame, your own face looking back.
      ctx.fillStyle = '#22333a';
      ctx.beginPath();
      ctx.ellipse(px, top + cell * 0.02, cell * 0.34, cell * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();
      const glass = ctx.createLinearGradient(px - cell * 0.3, top - cell * 0.5, px + cell * 0.3, top + cell * 0.5);
      glass.addColorStop(0, '#eafcff');
      glass.addColorStop(0.55, '#9fc6cf');
      glass.addColorStop(1, '#4d7d88');
      ctx.fillStyle = glass;
      ctx.beginPath();
      ctx.ellipse(px, top + cell * 0.02, cell * 0.26, cell * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = Math.max(2, cell * 0.07);
      ctx.beginPath();
      ctx.moveTo(px - cell * 0.16, top + cell * 0.30);
      ctx.lineTo(px + cell * 0.10, top - cell * 0.34);
      ctx.stroke();
      // Little feet under the frame, so it walks rather than floats.
      ctx.fillStyle = '#22333a';
      ctx.fillRect(px - cell * 0.20, top + cell * 0.56, cell * 0.13, cell * 0.12);
      ctx.fillRect(px + cell * 0.07, top + cell * 0.56, cell * 0.13, cell * 0.12);
    } else {
      // Bell: round body, wide brass brim.
      ctx.beginPath();
      ctx.ellipse(px, top + cell * 0.08, cell * 0.38, cell * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c9a227';
      ctx.beginPath();
      ctx.ellipse(px, top - cell * 0.34, cell * 0.50, cell * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = spec.colour;
      roundRect(ctx, px - cell * 0.24, top - cell * 0.62, cell * 0.48, cell * 0.30, cell * 0.12);
      ctx.fill();
    }
    ctx.strokeStyle = spec.trim;
    ctx.lineWidth = Math.max(2, cell * 0.08);
    ctx.beginPath();
    ctx.moveTo(px - cell * 0.28, top + cell * 0.30);
    ctx.lineTo(px + cell * 0.28, top + cell * 0.06);
    ctx.stroke();
    // Face shadow and hunting eyes toward facing.
    ctx.fillStyle = '#1c1426';
    ctx.beginPath(); ctx.arc(px, top - cell * (warden.type === 'ink' ? 0.34 : 0.20), cell * 0.21, 0, Math.PI * 2); ctx.fill();
    const look = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] }[warden.facing];
    ctx.fillStyle = warden.mode === 'chase' ? '#ff5040' : spec.trim;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(px + side * cell * 0.09 + look[0] * cell * 0.05,
        top - cell * (warden.type === 'ink' ? 0.34 : 0.20) + look[1] * cell * 0.04, Math.max(1.8, cell * 0.05), 0, Math.PI * 2);
      ctx.fill();
    }
    if (warden.type === 'bell') {
      // The bell it rings on sight, swinging at its side.
      const swing = Math.sin(now * (warden.mode === 'chase' ? 14 : 4)) * cell * 0.05;
      ctx.fillStyle = PALETTE.gold;
      ctx.strokeStyle = '#8a5a00';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px + cell * 0.40 + swing, top + cell * 0.16, cell * 0.15, Math.PI, 0);
      ctx.lineTo(px + cell * 0.55 + swing, top + cell * 0.30);
      ctx.lineTo(px + cell * 0.25 + swing, top + cell * 0.30);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.font = `900 ${Math.max(10, cell * 0.40)}px Verdana, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = 'rgba(13,43,46,0.92)';
    ctx.strokeText(spec.short, px, py + cell * 0.78);
    ctx.fillStyle = spec.trim;
    ctx.fillText(spec.short, px, py + cell * 0.78);
    if (warden.mode === 'chase') {
      ctx.font = `900 ${Math.max(15, cell * 0.62)}px Verdana, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(13,43,46,0.9)';
      ctx.strokeText('!', px, top - cell * 0.62);
      ctx.fillStyle = '#ff5040';
      ctx.fillText('!', px, top - cell * 0.62);
    }
    ctx.restore();
  }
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
  // Lantern light pool, breathing with a soft flicker; oil widens it.
  const flicker = 1 + Math.sin(now * 9.3) * 0.045 + Math.sin(now * 23.7) * 0.03;
  const lightRadius = cell * (1.55 + (state.lanternBonus || 0) * 0.45) * flicker;
  const light = ctx.createRadialGradient(px, py, 2, px, py, lightRadius);
  light.addColorStop(0, 'rgba(255,224,150,0.50)');
  light.addColorStop(1, 'rgba(255,224,150,0)');
  ctx.fillStyle = light;
  ctx.beginPath(); ctx.arc(px, py, lightRadius, 0, Math.PI * 2); ctx.fill();
  // Shadow.
  ctx.fillStyle = 'rgba(8,26,28,0.45)';
  ctx.beginPath();
  ctx.ellipse(px, py + cell * 0.44, cell * 0.38, cell * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(8,26,28,0.30)';
  ctx.beginPath();
  ctx.ellipse(px, py + cell * 0.46, cell * 0.52, cell * 0.18, 0, 0, Math.PI * 2);
  ctx.fill();
  const top = py - bob;
  // Coat body.
  ctx.fillStyle = hurt ? '#c0392b' : '#14666b';
  roundRect(ctx, px - cell * 0.30, top - cell * 0.08, cell * 0.60, cell * 0.52, cell * 0.18);
  ctx.fill();
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(px - cell * 0.30, top + cell * 0.22, cell * 0.60, cell * 0.09);
  // Signal-red scarf: the one warm accent that finds the hero in a crowd of teal.
  ctx.fillStyle = '#c0392b';
  roundRect(ctx, px - cell * 0.24, top - cell * 0.10, cell * 0.48, cell * 0.14, cell * 0.06);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(px - cell * 0.20, top + cell * 0.02);
  ctx.lineTo(px - cell * 0.34, top + cell * 0.30 + Math.sin(now * 6) * cell * 0.03);
  ctx.lineTo(px - cell * 0.08, top + cell * 0.16);
  ctx.closePath();
  ctx.fill();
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

export const MENU_BUTTONS = [
  { kind: 'campaign', x: 340, y: 300, width: 600, height: 74 },
  { kind: 'endless', x: 340, y: 388, width: 600, height: 74 },
  { kind: 'daily', x: 340, y: 476, width: 600, height: 74 },
];

function drawMenuOverlay(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,28,30,0.66)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Backing plate so the title never fights the side panel text behind it.
  ctx.fillStyle = 'rgba(8,28,30,0.88)';
  ctx.strokeStyle = 'rgba(244,185,66,0.65)';
  ctx.lineWidth = 2;
  roundRect(ctx, 225, 122, 830, 152, 16);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 48px Georgia, serif';
  ctx.fillText('FLOODLINE CARTOGRAPHER', VIEW.width / 2, 178);
  ctx.fillStyle = PALETTE.goldBright;
  ctx.font = '900 24px Verdana, sans-serif';
  ctx.fillText('24 FLOORS \u00b7 4 WORLDS \u00b7 72 SHARDS \u00b7 4 WARDEN TYPES \u00b7 6 TOOLS', VIEW.width / 2, 222);
  ctx.fillStyle = 'rgba(246,236,210,0.92)';
  ctx.font = '700 19px Verdana, sans-serif';
  ctx.fillText('Map the drowning archive before the water — or its wardens — catch you', VIEW.width / 2, 258);
  const rows = [
    ['[C]  CAMPAIGN', '24 floors \u00b7 4 worlds \u00b7 8 named rules \u00b7 wardens, sluices, gates'],
    ['[N]  ENDLESS SURVEY', `seed ${state.baseSeed} — any seed, depths forever (?seed=12345)`],
    ['[Y]  DAILY SURVEY', '3 floors seeded by today — same maze for everyone'],
  ];
  MENU_BUTTONS.forEach((button, index) => {
    ctx.fillStyle = index === 0 ? '#ffe9b0' : PALETTE.parchment;
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 3;
    roundRect(ctx, button.x, button.y, button.width, button.height, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.ink;
    ctx.font = '900 27px Verdana, sans-serif';
    ctx.fillText(rows[index][0], VIEW.width / 2, button.y + 36);
    ctx.font = '700 16.5px Verdana, sans-serif';
    ctx.fillText(rows[index][1], VIEW.width / 2, button.y + 60);
  });
  ctx.fillStyle = 'rgba(246,236,210,0.9)';
  ctx.font = '700 16px Verdana, sans-serif';
  ctx.fillText('Click a survey or press C / N / Y · WASD + mouse in game · H help', VIEW.width / 2, 596);
  ctx.restore();
}

function drawFinishOverlay(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,28,30,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const width = 880;
  const height = 540;
  const x = (VIEW.width - width) / 2;
  const y = (VIEW.height - height) / 2;
  ctx.fillStyle = PALETTE.parchment;
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 4;
  roundRect(ctx, x, y, width, height, 18);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'center';
  ctx.font = '900 44px Georgia, serif';
  ctx.fillText(state.runKind === 'daily' ? 'DAILY SURVEY MAPPED!' : 'ARCHIVE MAPPED!', VIEW.width / 2, y + 64);
  ctx.font = '900 20px Verdana, sans-serif';
  ctx.fillText(
    `◆ ${state.shardsCollected} shards · ${state.keysCollected} keys · ${state.wardenCatches} warden catches`,
    VIEW.width / 2, y + 100,
  );
  // Twenty-four floor rows in three columns of eight, so the whole campaign
  // reads at once on the summary sheet.
  ctx.textAlign = 'left';
  const perColumn = Math.ceil(state.floorResults.length / 3) || 1;
  state.floorResults.forEach((r, index) => {
    const column = Math.floor(index / perColumn);
    const row = index % perColumn;
    const rx = x + 36 + column * 288;
    const ry = y + 140 + row * 36;
    ctx.font = '900 15.5px Verdana, sans-serif';
    ctx.fillText(`F${r.floor} ${r.name}`, rx, ry);
    ctx.font = '700 13.5px Verdana, sans-serif';
    ctx.fillText(`${r.mappedPercent}% \u00b7 ${formatClock(r.seconds)} \u00b7 ${r.steps} st \u00b7 \u25c6${r.shards} \u00b7 ${r.score}`, rx, ry + 18);
  });
  ctx.textAlign = 'center';
  ctx.font = '900 30px Verdana, sans-serif';
  ctx.fillText(`TOTAL ${currentScore(state)} · ${formatClock(state.runSeconds)} · ${state.steps} steps`, VIEW.width / 2, y + 452);
  ctx.font = '900 26px Georgia, serif';
  ctx.fillText(runGrade(state), VIEW.width / 2, y + 490);
  ctx.font = '700 17px Verdana, sans-serif';
  ctx.fillText('R to survey the archive again', VIEW.width / 2, y + 520);
  ctx.restore();
}

function drawModeOverlay(ctx, state) {
  if (state.mode === 'menu') {
    drawMenuOverlay(ctx, state);
  } else if (state.mode === 'paused') {
    overlayPanel(ctx, 'PAUSED', ['The water waits. So does the archive.', 'P to resume · R to restart the run']);
  } else if (state.mode === 'help') {
    overlayPanel(ctx, 'HOW TO SURVEY', [
      'WASD / arrows / click — move (click pathfinds)',
      'Flood creeps from IN along corridors. Do not get wet.',
      '[1] Bridge plank · [2] Chalk mark · [3] Compass ping (-40)',
      '[4] Tide bell: reverses every one-way sluice',
      'Brass KEYs open locked gates (three on the deepest floors)',
      'Lantern oil widens your survey radius, compass +1',
      'Wardens: Ink slow, Tide fast on wet stone, Bell patrols,',
      'Mirror steps opposite to every step you take',
      '\u25c6 Sun Shards: +150, -5s · 8 named rules rotate per floor',
      'Score = mapped + keys + shards + time + efficient steps',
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
    drawFinishOverlay(ctx, state);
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
  drawBrassKeys(ctx, state, geometry, nowSeconds);
  drawShardsAndOil(ctx, state, geometry, nowSeconds);
  drawExitGate(ctx, state, geometry, nowSeconds);
  drawWardens(ctx, state, geometry, nowSeconds);
  drawCartographer(ctx, state, geometry, nowSeconds);
  drawFloodVignette(ctx, state);
  drawTopHud(ctx, state);
  drawSidePanel(ctx, state);
  drawMinimap(ctx, state, 910, 208, 348, 178, nowSeconds);
  drawBanner(ctx, state);
  drawControlsHint(ctx);
  drawModeOverlay(ctx, state);
}
