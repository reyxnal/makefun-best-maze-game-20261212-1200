// Heads-up display: the run is timed and counted in numerals big enough to read on a
// shrunken contact sheet — floor, clock, steps, mapped percent and score across the top,
// tools and flood gauge down the side panel.
import { FLOORS, PALETTE, PANEL, VIEW } from './config.js';
import { currentScore, formatClock, mappedFraction } from './state.js';
import { floodedFraction } from './flood.js';
import { roundRect } from './minimap.js';

function hudStat(ctx, x, label, value, colour = '#ffffff') {
  ctx.fillStyle = 'rgba(246,236,210,0.75)';
  ctx.font = '700 14px Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, 26);
  ctx.fillStyle = colour;
  ctx.font = '900 40px Verdana, sans-serif';
  ctx.fillText(value, x, 68);
}

export function drawTopHud(ctx, state) {
  ctx.save();
  ctx.fillStyle = PALETTE.deepTeal;
  ctx.fillRect(0, 0, VIEW.width, 84);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(0, 84, VIEW.width, 4);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 25px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('FLOODLINE', 22, 36);
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillText('CARTOGRAPHER', 22, 66);
  hudStat(ctx, 300, 'FLOOR', `${state.floorIndex + 1}/5`);
  hudStat(ctx, 440, 'TIME', formatClock(state.runSeconds));
  hudStat(ctx, 610, 'STEPS', String(state.steps));
  hudStat(ctx, 750, 'MAPPED', `${Math.round(mappedFraction(state) * 100)}%`);
  hudStat(ctx, 930, 'SCORE', String(currentScore(state)), PALETTE.goldBright);
  // Hearts, top right.
  ctx.font = '30px Verdana, sans-serif';
  ctx.textAlign = 'right';
  for (let i = 0; i < 3; i += 1) {
    ctx.fillStyle = i < state.hearts ? '#ff6b6b' : 'rgba(255,255,255,0.25)';
    ctx.fillText('♥', 1256 - i * 36, 58);
  }
  ctx.restore();
}

function toolRow(ctx, x, y, width, keyLabel, name, count, selected, note) {
  ctx.save();
  ctx.fillStyle = selected ? '#ffe9b0' : 'rgba(246,236,210,0.92)';
  ctx.strokeStyle = selected ? PALETTE.gold : PALETTE.parchmentEdge;
  ctx.lineWidth = selected ? 3.4 : 1.6;
  roundRect(ctx, x, y, width, 54, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '900 15px Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`[${keyLabel}] ${name}`, x + 12, y + 23);
  ctx.font = '13px Verdana, sans-serif';
  ctx.fillStyle = 'rgba(18,58,61,0.8)';
  ctx.fillText(note, x + 12, y + 43);
  ctx.font = '900 30px Verdana, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = count > 0 ? PALETTE.ink : PALETTE.danger;
  ctx.fillText(`×${count}`, x + width - 12, y + 38);
  ctx.restore();
}

export function drawSidePanel(ctx, state) {
  const x = PANEL.x;
  const width = PANEL.width;
  ctx.save();
  // Floor name and objective.
  ctx.fillStyle = PALETTE.parchment;
  ctx.strokeStyle = PALETTE.parchmentEdge;
  ctx.lineWidth = 2;
  roundRect(ctx, x, 96, width, 66, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '900 21px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Floor ${state.floorIndex + 1} — ${state.floorSpec.name}`, x + 14, 124);
  ctx.font = '15px Verdana, sans-serif';
  ctx.fillText(state.gateOpen ? 'Shortcut open — dash for the gold EXIT' : state.hasKey ? 'Key in hand: open the brass shortcut' : 'Reach the gold EXIT — grab the KEY en route', x + 14, 148);

  toolRow(ctx, x, 392, width, '1', 'BRIDGE PLANK', state.planks, state.selectedTool === 'bridge', 'Step into flood water to lay it');
  toolRow(ctx, x, 452, width, '2', 'CHALK MARK', state.chalk, state.selectedTool === 'chalk', 'E marks this junction with an arrow');
  toolRow(ctx, x, 512, width, '3', 'COMPASS PING', state.compass, state.selectedTool === 'compass', 'E inks the exit route (-40 score)');

  // Key status and flood gauge: how much of this floor the water already owns.
  ctx.fillStyle = state.hasKey ? '#ffe9b0' : 'rgba(246,236,210,0.92)';
  ctx.strokeStyle = PALETTE.parchmentEdge;
  roundRect(ctx, x, 572, width, 44, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '900 18px Verdana, sans-serif';
  ctx.fillText(state.hasKey ? 'BRASS KEY in hand — gate will open' : state.keyTaken ? 'Key spent on the shortcut gate' : 'Brass KEY still hidden in the stacks', x + 14, 601);

  const floodPct = Math.round(floodedFraction(state) * 100);
  ctx.fillStyle = 'rgba(246,236,210,0.92)';
  roundRect(ctx, x, 624, width, 72, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '900 16px Verdana, sans-serif';
  ctx.fillText(`FLOOD HAS TAKEN ${floodPct}% OF THIS FLOOR`, x + 14, 648);
  ctx.fillStyle = 'rgba(18,58,61,0.18)';
  roundRect(ctx, x + 14, 658, width - 28, 20, 6);
  ctx.fill();
  ctx.fillStyle = floodPct > 55 ? PALETTE.danger : PALETTE.water;
  if (floodPct > 0) {
    roundRect(ctx, x + 14, 658, Math.max(14, (width - 28) * floodPct / 100), 20, 6);
    ctx.fill();
  }
  ctx.restore();
}

export function drawBanner(ctx, state) {
  if (!state.banner || state.runSeconds > state.bannerUntil) return;
  ctx.save();
  ctx.font = '700 21px Verdana, sans-serif';
  const width = Math.min(860, ctx.measureText(state.banner).width + 44);
  const x = 22 + (872 - width) / 2;
  ctx.fillStyle = 'rgba(13,43,46,0.88)';
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  roundRect(ctx, x, 104, width, 42, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(state.banner, x + width / 2, 132);
  ctx.restore();
}

export function drawControlsHint(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(246,236,210,0.85)';
  ctx.font = '700 14.5px Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('WASD / arrows move · click a cell to pathfind · Q/E tools · R restart · P pause · H help · M mute', 22, 714);
  ctx.restore();
}

export { FLOORS };
