// The paper minimap: blank parchment that fills with ink as the cartographer explores,
// blue where the flood has taken a corridor, gold where the exit waits.
import { PALETTE } from './config.js';
import { cellKey } from './maze.js';
import { isFlooded } from './flood.js';

export function drawMinimap(ctx, state, x, y, width, height, nowSeconds) {
  const { maze } = state;
  ctx.save();
  ctx.fillStyle = PALETTE.parchment;
  ctx.strokeStyle = PALETTE.parchmentEdge;
  ctx.lineWidth = 3;
  roundRect(ctx, x, y, width, height, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '700 17px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('SURVEY MAP — inks as you walk', x + 12, y + 24);

  const mapX = x + 12;
  const mapY = y + 34;
  const mapW = width - 24;
  const mapH = height - 48;
  const cell = Math.min(mapW / maze.cols, mapH / maze.rows);
  const originX = mapX + (mapW - cell * maze.cols) / 2;
  const originY = mapY + (mapH - cell * maze.rows) / 2;

  // Faint unsurveyed grid, so the parchment extent reads before ink fills it.
  ctx.strokeStyle = 'rgba(140,110,60,0.45)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(originX, originY, cell * maze.cols, cell * maze.rows);
  ctx.fillStyle = 'rgba(140,110,60,0.28)';
  for (let cy = 0; cy < maze.rows; cy += 1) {
    for (let cx = 0; cx < maze.cols; cx += 1) {
      if (state.explored.has(cellKey(cx, cy))) continue;
      ctx.beginPath();
      ctx.arc(originX + (cx + 0.5) * cell, originY + (cy + 0.5) * cell, Math.max(0.9, cell * 0.09), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (let cy = 0; cy < maze.rows; cy += 1) {
    for (let cx = 0; cx < maze.cols; cx += 1) {
      if (!state.explored.has(cellKey(cx, cy))) continue;
      const px = originX + cx * cell;
      const py = originY + cy * cell;
      if (maze.walls[cy][cx]) {
        ctx.fillStyle = 'rgba(23,80,74,0.55)';
        ctx.fillRect(px, py, cell + 0.5, cell + 0.5);
      } else if (isFlooded(state, cx, cy)) {
        ctx.fillStyle = PALETTE.water;
        ctx.fillRect(px, py, cell + 0.5, cell + 0.5);
      } else {
        ctx.fillStyle = '#fff8e2';
        ctx.fillRect(px, py, cell + 0.5, cell + 0.5);
        ctx.strokeStyle = 'rgba(18,58,61,0.35)';
        ctx.lineWidth = 0.6;
        ctx.strokeRect(px + 0.3, py + 0.3, cell - 0.6, cell - 0.6);
      }
    }
  }
  // Ink trail of everywhere the cartographer has actually stood.
  ctx.fillStyle = 'rgba(18,58,61,0.75)';
  for (const key of state.inkTrail) {
    const [cx, cy] = key.split(',').map(Number);
    ctx.beginPath();
    ctx.arc(originX + (cx + 0.5) * cell, originY + (cy + 0.5) * cell, Math.max(1.4, cell * 0.16), 0, Math.PI * 2);
    ctx.fill();
  }
  // Exit star and key, once surveyed; the exit pulses so it is never lost.
  const pulse = 1 + Math.sin(nowSeconds * 4) * 0.18;
  drawStar(ctx, originX + (maze.exit.x + 0.5) * cell, originY + (maze.exit.y + 0.5) * cell,
    Math.max(6, cell * 0.62) * pulse, PALETTE.gold);
  ctx.fillStyle = '#b97e10';
  for (const keyCell of maze.keyCells) {
    if (state.keysTaken.has(cellKey(keyCell.x, keyCell.y))) continue;
    if (!state.explored.has(cellKey(keyCell.x, keyCell.y))) continue;
    ctx.beginPath();
    ctx.arc(originX + (keyCell.x + 0.5) * cell, originY + (keyCell.y + 0.5) * cell,
      Math.max(3, cell * 0.3), 0, Math.PI * 2);
    ctx.fill();
  }
  // Wardens the survey has revealed: purple pins, so a chase is never a surprise.
  for (const warden of state.wardens || []) {
    // Bell toll rule: the tolling pins every warden on the survey map.
    if (state.floorSpec.modifier.id !== 'toll'
      && !state.explored.has(cellKey(warden.cellX, warden.cellY))) continue;
    ctx.fillStyle = warden.mode === 'chase' ? PALETTE.danger : '#5b3a8e';
    ctx.beginPath();
    ctx.arc(originX + (warden.renderX + 0.5) * cell, originY + (warden.renderY + 0.5) * cell,
      Math.max(3.4, cell * 0.34), 0, Math.PI * 2);
    ctx.fill();
  }
  // Cartographer: red survey pin with a white ring.
  const px = originX + (state.player.renderX + 0.5) * cell;
  const py = originY + (state.player.renderY + 0.5) * cell;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(px, py, Math.max(5, cell * 0.42), 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PALETTE.danger;
  ctx.beginPath(); ctx.arc(px, py, Math.max(3.4, cell * 0.3), 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawStar(ctx, cx, cy, radius, colour) {
  ctx.save();
  ctx.fillStyle = colour;
  ctx.strokeStyle = '#8a5a00';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? radius : radius * 0.45;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}
