// Six route tools: a bridge plank makes one flooded cell safe to stand on, chalk
// marks the way back at a junction, a compass ping inks the exit route for a price,
// a tide bell tolls every one-way sluice around to face the other way, brass keys
// open locked shortcut gates, and lantern oil widens the survey radius.
import { SCORE } from './config.js';
import { bfsPath, cellKey } from './maze.js';
import { floodDistanceMap, isFlooded } from './flood.js';

export const TOOL_ORDER = ['bridge', 'chalk', 'compass', 'tidebell'];
export const TOOL_LABELS = {
  bridge: 'Bridge plank', chalk: 'Chalk mark', compass: 'Compass ping', tidebell: 'Tide bell',
};

export function selectTool(state, tool) {
  state.selectedTool = tool;
  state.banner = tool === 'bridge'
    ? 'Bridge armed — step or click into flooded water to lay a plank'
    : tool === 'chalk'
      ? 'Chalk ready — press E / 2 to mark this junction'
      : tool === 'compass'
        ? 'Compass ready — press E / 3 to ink the exit route (-40)'
        : 'Tide bell ready — press E / 4 to reverse every sluice';
  state.bannerUntil = state.runSeconds + 2.4;
}

export function cycleTool(state) {
  const index = TOOL_ORDER.indexOf(state.selectedTool);
  selectTool(state, TOOL_ORDER[(index + 1) % TOOL_ORDER.length]);
}

// Lay a plank on a flooded cell. Returns true when a plank was spent.
export function layBridge(state, x, y) {
  if (state.planks <= 0) {
    state.banner = 'No bridge planks left — outrun the water';
    state.bannerUntil = state.runSeconds + 2.2;
    return false;
  }
  if (!isFlooded(state, x, y)) return false;
  state.bridges.add(cellKey(x, y));
  state.planks -= 1;
  state.bridgesUsed += 1;
  state.banner = `Plank laid — ${state.planks} left`;
  state.bannerUntil = state.runSeconds + 2.0;
  return true;
}

export function markChalk(state) {
  if (state.chalk <= 0) {
    state.banner = 'Chalk worn to a stub';
    state.bannerUntil = state.runSeconds + 2.0;
    return false;
  }
  state.chalkMarks.set(cellKey(state.player.cellX, state.player.cellY), state.player.facing);
  state.chalk -= 1;
  state.banner = 'Chalk arrow marked — follow it back if the water rises';
  state.bannerUntil = state.runSeconds + 2.0;
  return true;
}

export function pingCompass(state) {
  if (state.compass <= 0) {
    state.banner = 'Compass needle spinning — no pings left';
    state.bannerUntil = state.runSeconds + 2.0;
    return false;
  }
  const path = bfsPath(
    state.maze,
    { x: state.player.cellX, y: state.player.cellY },
    state.maze.exit,
    state.openGates,
    (x, y) => isFlooded(state, x, y),
    state.floorSpec.modifier.id !== 'frozen',
  ) || bfsPath(state.maze, { x: state.player.cellX, y: state.player.cellY }, state.maze.exit, state.openGates, null, state.floorSpec.modifier.id !== 'frozen');
  if (!path) return false;
  state.compassPath = path;
  state.compassUntil = state.runSeconds + 4.5;
  state.compass -= 1;
  state.penaltyScore += SCORE.compassCost;
  state.banner = 'Compass inked the exit route in gold';
  state.bannerUntil = state.runSeconds + 2.2;
  return true;
}

const OPPOSITE = { north: 'south', south: 'north', east: 'west', west: 'east' };

// Toll the tide bell: every sluice arrow on the floor swings around, so one-way
// channels that blocked you now carry you — and the flood's own map redraws.
// The bell refuses (and keeps its charge) if reversing would seal the exit.
export function ringTideBell(state) {
  if (state.tideBells <= 0) {
    state.banner = 'The tide bell is silent — no tolls left';
    state.bannerUntil = state.runSeconds + 2.0;
    return false;
  }
  if (state.maze.sluices.size === 0) {
    state.banner = 'No sluices on this floor for the bell to turn';
    state.bannerUntil = state.runSeconds + 2.0;
    return false;
  }
  const flipped = new Map([...state.maze.sluices].map(([key, dir]) => [key, OPPOSITE[dir]]));
  const original = state.maze.sluices;
  state.maze.sluices = flipped;
  const directed = state.floorSpec.modifier.id !== 'frozen';
  const escape = bfsPath(
    state.maze,
    { x: state.player.cellX, y: state.player.cellY },
    state.maze.exit,
    true,
    null,
    directed,
  );
  if (!escape) {
    state.maze.sluices = original;
    state.banner = 'The bell tolls, but the sluices hold — reversing would seal the exit';
    state.bannerUntil = state.runSeconds + 2.6;
    return false;
  }
  state.sluicesReversed = !state.sluicesReversed;
  state.tideBells -= 1;
  state.floodDist = floodDistanceMap(state.maze, state.openGates, directed);
  state.invulnerableUntil = Math.max(state.invulnerableUntil || 0, state.runSeconds + 3);
  state.moveQueue = [];
  state.banner = `TIDE BELL — every sluice reversed (${state.tideBells} tolls left)`;
  state.bannerUntil = state.runSeconds + 3.0;
  return true;
}

export function useSelectedTool(state) {
  if (state.selectedTool === 'chalk') return markChalk(state);
  if (state.selectedTool === 'compass') return pingCompass(state);
  if (state.selectedTool === 'tidebell') return ringTideBell(state);
  // Bridge: lay it on the flooded cell the cartographer faces, if there is one.
  const facing = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] }[state.player.facing];
  const tx = state.player.cellX + facing[0];
  const ty = state.player.cellY + facing[1];
  if (isFlooded(state, tx, ty)) return layBridge(state, tx, ty);
  selectTool(state, 'bridge');
  return false;
}
