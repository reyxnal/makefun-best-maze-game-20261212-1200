// Heads-up display: the run is timed and counted in numerals big enough to read on a
// shrunken contact sheet — floor, world, clock, steps, mapped percent and score across
// the top; the campaign's scale, the wardens on this floor, tools and the flood gauge
// down the side panel.
import { PALETTE, PANEL, VIEW, WORLDS } from './config.js';
import { currentScore, floorLabel, formatClock, mappedFraction } from './state.js';
import { floodedFraction } from './flood.js';
import { WARDEN_TYPES } from './wardens.js';
import { roundRect } from './minimap.js';

function hudStat(ctx, x, label, value, colour = '#ffffff', size = 40) {
  ctx.fillStyle = 'rgba(246,236,210,0.75)';
  ctx.font = '700 14px Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, 26);
  ctx.fillStyle = colour;
  ctx.font = `900 ${size}px Verdana, sans-serif`;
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
  const world = WORLDS[state.floorSpec.worldIndex];
  hudStat(ctx, 292, 'FLOOR', floorLabel(state), '#ffffff', 38);
  hudStat(ctx, 418, 'WORLD', `${world.numeral}/III`, PALETTE.goldBright, 34);
  hudStat(ctx, 540, 'TIME', formatClock(state.runSeconds), '#ffffff', 38);
  hudStat(ctx, 688, 'STEPS', String(state.steps), '#ffffff', 38);
  hudStat(ctx, 812, 'MAPPED', `${Math.round(mappedFraction(state) * 100)}%`, '#ffffff', 38);
  hudStat(ctx, 956, 'SCORE', String(currentScore(state)), PALETTE.goldBright, 38);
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
  roundRect(ctx, x, y, width, 46, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '900 15px Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`[${keyLabel}] ${name}`, x + 12, y + 20);
  ctx.font = '12.5px Verdana, sans-serif';
  ctx.fillStyle = 'rgba(18,58,61,0.8)';
  ctx.fillText(note, x + 12, y + 38);
  ctx.font = '900 28px Verdana, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = count > 0 ? PALETTE.ink : PALETTE.danger;
  ctx.fillText(`×${count}`, x + width - 12, y + 33);
  ctx.restore();
}

function panelBox(ctx, x, y, width, height, fill = PALETTE.parchment) {
  ctx.fillStyle = fill;
  ctx.strokeStyle = PALETTE.parchmentEdge;
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, width, height, 10);
  ctx.fill();
  ctx.stroke();
}

export function drawSidePanel(ctx, state) {
  const x = PANEL.x;
  const width = PANEL.width;
  const spec = state.floorSpec;
  const world = WORLDS[spec.worldIndex];
  ctx.save();
  ctx.textAlign = 'left';
  // Floor, world and this floor's modifier.
  panelBox(ctx, x, 96, width, 58);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '900 20px Georgia, serif';
  ctx.fillText(`Floor ${state.floorIndex + 1} — ${spec.name}`, x + 14, 122);
  ctx.font = '700 14.5px Verdana, sans-serif';
  ctx.fillText(`World ${world.numeral} · ${spec.modifier.label}: ${spec.modifier.note}`, x + 14, 144);

  // The campaign's scale, in numerals that survive a shrunken contact sheet.
  panelBox(ctx, x, 158, width, 42, '#ffe9b0');
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '900 17.5px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('12 FLOORS · 3 WORLDS · 36 SHARDS', x + width / 2, 177);
  ctx.font = '900 15px Verdana, sans-serif';
  ctx.fillText('3 WARDEN TYPES · ENDLESS SEEDS', x + width / 2, 195);
  ctx.textAlign = 'left';

  // Wardens hunting this floor, by name and count, plus shard/oil progress.
  panelBox(ctx, x, 396, width, 62);
  const counts = {};
  for (const warden of state.wardens || []) counts[warden.type] = (counts[warden.type] || 0) + 1;
  const wardenLine = Object.keys(counts).length === 0
    ? 'No wardens — learn the water'
    : Object.entries(counts)
      .map(([type, n]) => `${WARDEN_TYPES[type].label} ×${n}`)
      .join(' · ');
  ctx.fillStyle = PALETTE.danger;
  ctx.font = '900 16px Verdana, sans-serif';
  ctx.fillText(`⚠ WARDENS ×${(state.wardens || []).length} ON THIS FLOOR`, x + 14, 420);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '700 14px Verdana, sans-serif';
  ctx.fillText(wardenLine, x + 14, 442);
  ctx.textAlign = 'right';
  ctx.font = '900 17px Verdana, sans-serif';
  ctx.fillStyle = '#b97e10';
  ctx.fillText(`◆ ${state.shardsTaken.size}/3`, x + width - 14, 420);
  ctx.textAlign = 'left';

  toolRow(ctx, x, 462, width, '1', 'BRIDGE PLANK', state.planks, state.selectedTool === 'bridge', 'Step into flood water to lay it');
  toolRow(ctx, x, 512, width, '2', 'CHALK MARK', state.chalk, state.selectedTool === 'chalk', 'E marks this junction with an arrow');
  toolRow(ctx, x, 562, width, '3', 'COMPASS PING', state.compass, state.selectedTool === 'compass', 'E inks the exit route (-40 score)');

  // Keys, gates and the flood gauge.
  panelBox(ctx, x, 612, width, 84, state.keysHeld > 0 ? '#ffe9b0' : 'rgba(246,236,210,0.92)');
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '900 16.5px Verdana, sans-serif';
  const gatesTotal = state.maze.gates.length;
  const gatesOpen = state.openGates.size;
  ctx.fillText(
    `KEYS ×${state.keysHeld} · GATES ${gatesOpen}/${gatesTotal} OPEN · OIL ×${state.oilTaken.size}`,
    x + 14, 638,
  );
  const floodPct = Math.round(floodedFraction(state) * 100);
  ctx.font = '900 15px Verdana, sans-serif';
  ctx.fillText(`FLOOD HAS TAKEN ${floodPct}% OF THIS FLOOR`, x + 14, 660);
  ctx.fillStyle = 'rgba(18,58,61,0.18)';
  roundRect(ctx, x + 14, 668, width - 28, 16, 6);
  ctx.fill();
  ctx.fillStyle = floodPct > 55 ? PALETTE.danger : PALETTE.water;
  if (floodPct > 0) {
    roundRect(ctx, x + 14, 668, Math.max(14, (width - 28) * floodPct / 100), 16, 6);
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
