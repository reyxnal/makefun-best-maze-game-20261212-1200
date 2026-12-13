// Procedural archive maze: recursive-backtracker corridors, braided loops so a flooded
// route is a detour rather than a dead run, brass keys in far dead ends, one or two
// locked shortcut gates carved through walls, three Sun Shards and lantern-oil flasks
// worth detouring for, and one-way sluice cells that only let you pass downstream.
import { DIRECTIONS } from './config.js';
import { makeSeededRandom, shuffled } from './random.js';

export const cellKey = (x, y) => `${x},${y}`;
export const inBounds = (maze, x, y) => x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
export const isWall = (maze, x, y) => !inBounds(maze, x, y) || maze.walls[y][x];

export function gateAt(maze, x, y) {
  return (maze.gates || []).find((gate) => gate.x === x && gate.y === y) || null;
}

// openGates: true (all open), a Set of "x,y" keys, or falsy (all locked).
function gateIsOpen(openGates, x, y) {
  if (openGates === true) return true;
  if (openGates && typeof openGates.has === 'function') return openGates.has(cellKey(x, y));
  return false;
}

// Neighbours reachable from a cell. With directed=true, one-way sluice cells only
// admit travel along their arrow — the cartographer and the flood obey this; the
// wardens, who work here, do not.
export function openNeighbours(maze, x, y, openGates = false, directed = false) {
  const result = [];
  const sluiceHere = directed ? maze.sluices?.get(cellKey(x, y)) : null;
  for (const dir of DIRECTIONS) {
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (!inBounds(maze, nx, ny)) continue;
    const passable = !maze.walls[ny][nx] || (gateAt(maze, nx, ny) && gateIsOpen(openGates, nx, ny));
    if (!passable) continue;
    if (directed) {
      if (sluiceHere && sluiceHere !== dir.name) continue;
      const sluiceThere = maze.sluices?.get(cellKey(nx, ny));
      if (sluiceThere && sluiceThere !== dir.name) continue;
    }
    result.push({ x: nx, y: ny, dir });
  }
  return result;
}

// Breadth-first distances over open corridors; flood, pathfinder and wardens ride this.
export function bfsDistances(maze, start, openGates = false, directed = false) {
  const dist = new Map([[cellKey(start.x, start.y), 0]]);
  const queue = [{ x: start.x, y: start.y }];
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    const d = dist.get(cellKey(cell.x, cell.y));
    for (const next of openNeighbours(maze, cell.x, cell.y, openGates, directed)) {
      const key = cellKey(next.x, next.y);
      if (!dist.has(key)) {
        dist.set(key, d + 1);
        queue.push(next);
      }
    }
  }
  return dist;
}

export function bfsPath(maze, start, goal, openGates = false, blocked = null, directed = false) {
  const prev = new Map([[cellKey(start.x, start.y), null]]);
  const queue = [{ x: start.x, y: start.y }];
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    if (cell.x === goal.x && cell.y === goal.y) break;
    for (const next of openNeighbours(maze, cell.x, cell.y, openGates, directed)) {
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

// Pick spread-out reward cells: far dead ends first, never on top of each other,
// the exit, the entrance, or a key.
function pickRewardCells(maze, fromStart, exit, taken, count, minDist) {
  const candidates = [];
  for (const [key, d] of fromStart) {
    const [x, y] = key.split(',').map(Number);
    if (taken.has(key) || (x === exit.x && y === exit.y) || d < minDist) continue;
    const deadEnd = openNeighbours(maze, x, y).length === 1;
    candidates.push({ x, y, d, deadEnd });
  }
  candidates.sort((a, b) => (b.deadEnd - a.deadEnd) || (b.d - a.d));
  const picked = [];
  for (const candidate of candidates) {
    if (picked.length >= count) break;
    if (picked.some((p) => Math.abs(p.x - candidate.x) + Math.abs(p.y - candidate.y) < 7)) continue;
    picked.push({ x: candidate.x, y: candidate.y });
    taken.add(cellKey(candidate.x, candidate.y));
  }
  return picked;
}

export function generateMaze(floorSpec, seed) {
  const random = makeSeededRandom(seed);
  const { cols, rows } = floorSpec;
  const walls = carveCorridors(random, cols, rows, floorSpec.braid);
  const maze = { cols, rows, walls, gates: [], sluices: new Map() };
  const start = { x: 1, y: 1 };
  const fromStart = bfsDistances(maze, start);
  // Exit: the farthest reachable cell in the right-hand third, so the run crosses the archive.
  const exit = farthestCell(fromStart, (x) => x >= cols * 0.62) || farthestCell(fromStart);
  const taken = new Set([cellKey(start.x, start.y), cellKey(exit.x, exit.y)]);
  // Keys: far dead ends away from the exit, one per locked gate, worth the detour.
  const keyCells = [];
  for (let k = 0; k < floorSpec.gates; k += 1) {
    const keyCell = farthestCell(fromStart, (x, y, d) => {
      if (taken.has(cellKey(x, y))) return false;
      if (Math.abs(x - exit.x) + Math.abs(y - exit.y) < 6) return false;
      if (keyCells.some((c) => Math.abs(c.x - x) + Math.abs(c.y - y) < 9)) return false;
      return openNeighbours(maze, x, y).length === 1 && d > exit.dist * 0.4;
    }) || farthestCell(fromStart, (x, y) => !taken.has(cellKey(x, y)));
    keyCells.push({ x: keyCell.x, y: keyCell.y });
    taken.add(cellKey(keyCell.x, keyCell.y));
  }
  // Locked shortcuts: walls with corridors on both sides, mid-archive, scored by the
  // saving each actually creates. The best one or two win; every floor gets its gates.
  const directDist = bfsDistances(maze, start).get(cellKey(exit.x, exit.y));
  const gateCandidates = [];
  for (let y = 1; y < rows - 1; y += 1) {
    for (let x = 1; x < cols - 1; x += 1) {
      if (!walls[y][x]) continue;
      const sides = DIRECTIONS.filter((dir) => !walls[y + dir.dy][x + dir.dx]);
      const opposite = sides.some((a) => sides.some((b) => a.dx === -b.dx && a.dy === -b.dy));
      if (!opposite) continue;
      const neighbourDists = sides
        .map((dir) => fromStart.get(cellKey(x + dir.dx, y + dir.dy)))
        .filter((d) => d !== undefined);
      if (neighbourDists.length === 0 || Math.min(...neighbourDists) < 9) continue;
      if (Math.abs(x - exit.x) + Math.abs(y - exit.y) < 5) continue;
      maze.gates = [{ x, y }];
      const viaGate = bfsDistances(maze, start, true).get(cellKey(exit.x, exit.y));
      gateCandidates.push({ x, y, saving: directDist - viaGate });
    }
  }
  gateCandidates.sort((a, b) => b.saving - a.saving);
  const gates = [];
  for (const candidate of gateCandidates) {
    if (gates.length >= floorSpec.gates) break;
    if (gates.some((g) => Math.abs(g.x - candidate.x) + Math.abs(g.y - candidate.y) < 8)) continue;
    gates.push(candidate);
  }
  maze.gates = gates;
  // Sun Shards and lantern oil: detour rewards spread through the stacks.
  const shardCells = pickRewardCells(maze, fromStart, exit, taken, floorSpec.shards, 10);
  const oilCells = pickRewardCells(maze, fromStart, exit, taken, floorSpec.oilFlasks, 7);
  // One-way sluices on straight corridor stretches, arrow pointing away from the
  // entrance so the flood's own route is the downstream one. Kept off the optimal
  // route's first stretch so a floor can never be sealed by its own sluices:
  // braided loops always leave a way around, and we verify reachability below.
  const sluiceCandidates = [];
  for (let y = 1; y < rows - 1; y += 1) {
    for (let x = 1; x < cols - 1; x += 1) {
      if (walls[y][x] || taken.has(cellKey(x, y))) continue;
      const d = fromStart.get(cellKey(x, y));
      if (d === undefined || d < 12) continue;
      for (const dir of DIRECTIONS) {
        const ahead = { x: x + dir.dx, y: y + dir.dy };
        const behind = { x: x - dir.dx, y: y - dir.dy };
        if (isWall(maze, ahead.x, ahead.y) || isWall(maze, behind.x, behind.y)) continue;
        const aheadDist = fromStart.get(cellKey(ahead.x, ahead.y));
        if (aheadDist !== undefined && aheadDist > d) {
          sluiceCandidates.push({ x, y, dir: dir.name, d });
          break;
        }
      }
    }
  }
  sluiceCandidates.sort((a, b) => b.d - a.d);
  for (const candidate of sluiceCandidates) {
    if (maze.sluices.size >= floorSpec.sluices) break;
    if ([...maze.sluices.keys()].some((key) => {
      const [sx, sy] = key.split(',').map(Number);
      return Math.abs(sx - candidate.x) + Math.abs(sy - candidate.y) < 8;
    })) continue;
    maze.sluices.set(cellKey(candidate.x, candidate.y), candidate.dir);
    // A sluice that seals the exit or any brass key (directed, gates locked)
    // is taken back out: a one-way channel must never strand a required detour.
    const directed = bfsDistances(maze, start, false, true);
    const reachable = directed.has(cellKey(exit.x, exit.y))
      && keyCells.every((key) => directed.has(cellKey(key.x, key.y)));
    if (!reachable) maze.sluices.delete(cellKey(candidate.x, candidate.y));
  }
  const openCells = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) if (!walls[y][x]) openCells.push({ x, y });
  }
  const directedDist = bfsDistances(maze, start, false, true).get(cellKey(exit.x, exit.y));
  return {
    ...maze,
    start,
    exit: { x: exit.x, y: exit.y },
    keyCells,
    shardCells,
    oilCells,
    openCells,
    optimalSteps: directedDist ?? directDist,
  };
}
