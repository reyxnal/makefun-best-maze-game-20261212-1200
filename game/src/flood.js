// The flood: water enters at the entrance and creeps corridor by corridor, so its reach
// is exactly a breadth-first distance. A wrong turn costs the seconds the water gains.
import { bfsDistances, cellKey } from './maze.js';

export function floodDistanceMap(maze, openGates, directed = true) {
  // The water obeys one-way sluices too: it pours downstream, never back up —
  // unless the Frozen sluices rule has frozen every arrow open.
  return bfsDistances(maze, maze.start, openGates, directed);
}

// How far (in corridor cells) the water has reached after `floorSeconds` on this floor.
// Negative during the grace period: the water is still outside the entrance door.
export function floodReach(floorSpec, floorSeconds) {
  return (floorSeconds - floorSpec.floodGraceSeconds) * floorSpec.floodCellsPerSecond;
}

export function isFlooded(state, x, y) {
  if (state.bridges.has(cellKey(x, y))) return false;
  const d = state.floodDist.get(cellKey(x, y));
  return d !== undefined && d <= state.floodLevel;
}

// Cells the water will take within the next few seconds: the visible foam front.
export function isFloodFront(state, x, y) {
  const d = state.floodDist.get(cellKey(x, y));
  return d !== undefined && d > state.floodLevel && d <= state.floodLevel + 1.6;
}

// Corridor distance between the cartographer and the water, for vignette and splash volume.
export function floodGapCells(state) {
  const d = state.floodDist.get(cellKey(state.player.cellX, state.player.cellY));
  if (d === undefined) return 99;
  return d - state.floodLevel;
}

export function floodedFraction(state) {
  let flooded = 0;
  for (const cell of state.maze.openCells) if (isFlooded(state, cell.x, cell.y)) flooded += 1;
  return state.maze.openCells.length === 0 ? 0 : flooded / state.maze.openCells.length;
}
