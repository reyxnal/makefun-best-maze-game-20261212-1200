// Procedural archive maze: recursive-backtracker corridors, a few braided loops so a
// flooded route is a detour rather than a dead run, a brass key in a far dead end, and a
// locked shortcut gate carved through one wall for whoever carries that key.
import { DIRECTIONS } from './config.js';
import { makeSeededRandom, shuffled } from './random.js';

export const cellKey = (x, y) => `${x},${y}`;
export const inBounds = (maze, x, y) => x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
export const isWall = (maze, x, y) => !inBounds(maze, x, y) || maze.walls[y][x];

export function openNeighbours(maze, x, y, gateOpen = false) {
  const result = [];
  for (const dir of DIRECTIONS) {
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (!inBounds(maze, nx, ny)) continue;
    if (!maze.walls[ny][nx]) result.push({ x: nx, y: ny, dir });
    else if (gateOpen && maze.gate && maze.gate.x === nx && maze.gate.y === ny) {
      result.push({ x: nx, y: ny, dir });
    }
  }
  return result;
}

// Breadth-first distances over open corridors; the flood and the pathfinder both ride this.
export function bfsDistances(maze, start, gateOpen = false) {
  const dist = new Map([[cellKey(start.x, start.y), 0]]);
  const queue = [{ x: start.x, y: start.y }];
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    const d = dist.get(cellKey(cell.x, cell.y));
    for (const next of openNeighbours(maze, cell.x, cell.y, gateOpen)) {
      const key = cellKey(next.x, next.y);
      if (!dist.has(key)) {
        dist.set(key, d + 1);
        queue.push(next);
      }
    }
  }
  return dist;
}

export function bfsPath(maze, start, goal, gateOpen = false, blocked = null) {
  const prev = new Map([[cellKey(start.x, start.y), null]]);
  const queue = [{ x: start.x, y: start.y }];
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    if (cell.x === goal.x && cell.y === goal.y) break;
    for (const next of openNeighbours(maze, cell.x, cell.y, gateOpen)) {
      const key = cellKey(next.x, next.y);
      if (prev.has(key)) continue;
      if (blocked && blocked(next.x, next.y) && !(next.x === goal.x && next.y === goal.y)) continue;
      prev.set(key, cell);
      queue.push(next);
    }
  }
  if (!prev.has(cellKey(goal.x, goal.y))) return null;
  const path = [];
  let cursor = { x: goal.x, y: goal.y };
  while (cursor) {
    path.push(cursor);
    cursor = prev.get(cellKey(cursor.x, cursor.y));
  }
  return path.reverse();
}

function carveCorridors(random, cols, rows, braid) {
  const walls = Array.from({ length: rows }, () => Array(cols).fill(true));
  const stack = [{ x: 1, y: 1 }];
  walls[1][1] = false;
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = shuffled(random, DIRECTIONS)
      .map((dir) => ({ x: cell.x + dir.dx * 2, y: cell.y + dir.dy * 2, dir }))
      .filter((c) => c.x > 0 && c.y > 0 && c.x < cols - 1 && c.y < rows - 1 && walls[c.y][c.x]);
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const next = options[0];
    walls[cell.y + next.dir.dy][cell.x + next.dir.dx] = false;
    walls[next.y][next.x] = false;
    stack.push(next);
  }
  // Braid: knock through some dead-end walls so routes loop and the flood can be dodged.
  for (let y = 1; y < rows - 1; y += 1) {
    for (let x = 1; x < cols - 1; x += 1) {
      if (!walls[y][x]) continue;
      const horizontal = !walls[y][x - 1] && !walls[y][x + 1] && walls[y - 1][x] && walls[y + 1][x];
      const vertical = !walls[y - 1][x] && !walls[y + 1][x] && walls[y][x - 1] && walls[y][x + 1];
      if ((horizontal || vertical) && random() < braid) walls[y][x] = false;
    }
  }
  return walls;
}

function farthestCell(distances, predicate) {
  let best = null;
  let bestDist = -1;
  for (const [key, d] of distances) {
    const [x, y] = key.split(',').map(Number);
    if (predicate && !predicate(x, y, d)) continue;
    if (d > bestDist) {
      bestDist = d;
      best = { x, y, dist: d };
    }
  }
  return best;
}

export function generateMaze(floorSpec, seed) {
  const random = makeSeededRandom(seed);
  const { cols, rows } = floorSpec;
  const walls = carveCorridors(random, cols, rows, floorSpec.braid);
  const maze = { cols, rows, walls, gate: null };
  const start = { x: 1, y: 1 };
  const fromStart = bfsDistances(maze, start);
  // Exit: the farthest reachable cell in the right-hand third, so the run crosses the archive.
  const exit = farthestCell(fromStart, (x) => x >= cols * 0.62) || farthestCell(fromStart);
  // Key: a far dead end away from the exit, worth the detour before the water arrives.
  const keyCell = farthestCell(fromStart, (x, y, d) => {
    if (x === exit.x && y === exit.y) return false;
    if (Math.abs(x - exit.x) + Math.abs(y - exit.y) < 6) return false;
    return openNeighbours(maze, x, y).length === 1 && d > exit.dist * 0.45;
  }) || farthestCell(fromStart, (x, y) => !(x === exit.x && y === exit.y));
  // Locked shortcut: one wall with corridors on both sides, mid-archive, that shortens
  // the start-to-exit route once opened. Scored by the saving it actually creates.
  let gate = null;
  let gateSaving = -Infinity; // every floor gets a gate; the best saving wins
  const directDist = bfsDistances(maze, start).get(cellKey(exit.x, exit.y));
  for (let y = 1; y < rows - 1; y += 1) {
    for (let x = 1; x < cols - 1; x += 1) {
      if (!walls[y][x]) continue;
      const sides = DIRECTIONS.filter((dir) => !walls[y + dir.dy][x + dir.dx]);
      const opposite = sides.some((a) => sides.some((b) => a.dx === -b.dx && a.dy === -b.dy));
      if (!opposite) continue;
      // Never beside the entrance or the exit: the shortcut is a mid-archive prize.
      const neighbourDists = sides
        .map((dir) => fromStart.get(cellKey(x + dir.dx, y + dir.dy)))
        .filter((d) => d !== undefined);
      if (neighbourDists.length === 0 || Math.min(...neighbourDists) < 9) continue;
      if (Math.abs(x - exit.x) + Math.abs(y - exit.y) < 5) continue;
      maze.gate = { x, y };
      const viaGate = bfsDistances(maze, start, true).get(cellKey(exit.x, exit.y));
      const saving = directDist - viaGate;
      if (saving > gateSaving) {
        gateSaving = saving;
        gate = { x, y, saving };
      }
    }
  }
  maze.gate = gate;
  const openCells = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) if (!walls[y][x]) openCells.push({ x, y });
  }
  return {
    ...maze,
    start,
    exit: { x: exit.x, y: exit.y },
    keyCell: { x: keyCell.x, y: keyCell.y },
    openCells,
    optimalSteps: directDist,
  };
}
