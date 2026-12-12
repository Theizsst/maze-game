// Wicklight maze generation: seeded hedges, braided loops, BFS routes.

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function next() {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export const DIRS = [
  { x: 0, y: -1, wall: 1, opposite: 4 },
  { x: 1, y: 0, wall: 2, opposite: 8 },
  { x: 0, y: 1, wall: 4, opposite: 1 },
  { x: -1, y: 0, wall: 8, opposite: 2 },
];

export function generateMaze(cols, rows, seed) {
  const rng = makeRng(seed);
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: 15, seen: false, deco: rng() });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows) ? null : cells[y * cols + x];
  const stack = [at(0, rows - 1)];
  stack[0].seen = true;
  while (stack.length) {
    const cell = stack[stack.length - 1];
    const options = [];
    for (const d of DIRS) {
      const n = at(cell.x + d.x, cell.y + d.y);
      if (n && !n.seen) options.push({ d, n });
    }
    if (!options.length) { stack.pop(); continue; }
    const pick = options[Math.floor(rng() * options.length)];
    cell.walls &= ~pick.d.wall;
    pick.n.walls &= ~pick.d.opposite;
    pick.n.seen = true;
    stack.push(pick.n);
  }
  braidLoops(cells, cols, rows, rng, Math.floor(cols * rows * 0.16));
  for (const c of cells) c.seen = false;
  return { cols, rows, cells, seed };
}

// Knock extra holes so a wrong turn can loop back instead of dead-ending
// every chase; sentries and dashing feel fairer with a few rings.
function braidLoops(cells, cols, rows, rng, holes) {
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows) ? null : cells[y * cols + x];
  let placed = 0;
  let guard = holes * 30;
  while (placed < holes && guard-- > 0) {
    const cell = cells[Math.floor(rng() * cells.length)];
    const d = DIRS[Math.floor(rng() * DIRS.length)];
    const n = at(cell.x + d.x, cell.y + d.y);
    if (!n || !(cell.walls & d.wall)) continue;
    cell.walls &= ~d.wall;
    n.walls &= ~d.opposite;
    placed++;
  }
}

export function cellAt(maze, x, y) {
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return null;
  return maze.cells[y * maze.cols + x];
}

export function openNeighbours(maze, cell) {
  const out = [];
  for (const d of DIRS) {
    if (cell.walls & d.wall) continue;
    const n = cellAt(maze, cell.x + d.x, cell.y + d.y);
    if (n) out.push(n);
  }
  return out;
}

// Breadth-first distances from one cell; -1 means unreachable (never in a
// generated maze, but the guard keeps callers honest).
export function distanceField(maze, from) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [from];
  dist[from.y * maze.cols + from.x] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    const d0 = dist[cell.y * maze.cols + cell.x];
    for (const n of openNeighbours(maze, cell)) {
      const i = n.y * maze.cols + n.x;
      if (dist[i] !== -1) continue;
      dist[i] = d0 + 1;
      queue.push(n);
    }
  }
  return dist;
}

export function findPath(maze, from, to) {
  if (!from || !to) return [];
  const prev = new Map();
  const queue = [from];
  prev.set(from.y * maze.cols + from.x, null);
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    if (cell === to) break;
    for (const n of openNeighbours(maze, cell)) {
      const key = n.y * maze.cols + n.x;
      if (prev.has(key)) continue;
      prev.set(key, cell);
      queue.push(n);
    }
  }
  if (!prev.has(to.y * maze.cols + to.x)) return [];
  const path = [];
  let cur = to;
  while (cur) {
    path.push(cur);
    cur = prev.get(cur.y * maze.cols + cur.x);
  }
  return path.reverse();
}

// The Sun Gate goes to the cell a walker reaches last; shards spread to
// far corners so the route crosses the whole hedge, not one lucky corridor.
export function placeLandmarks(maze, shardCount, rng) {
  const start = cellAt(maze, 0, maze.rows - 1);
  const dist = distanceField(maze, start);
  let exit = start;
  let best = -1;
  for (const cell of maze.cells) {
    const d = dist[cell.y * maze.cols + cell.x];
    if (d > best) { best = d; exit = cell; }
  }
  const ranked = [...maze.cells]
    .filter((c) => c !== start && c !== exit)
    .sort((a, b) => dist[b.y * maze.cols + b.x] - dist[a.y * maze.cols + a.x]);
  const shards = [];
  const pool = ranked.slice(0, Math.max(24, ranked.length >> 1));
  while (shards.length < shardCount && pool.length) {
    let pick = null;
    let pickScore = -1;
    for (let i = 0; i < Math.min(pool.length, 40); i++) {
      const c = pool[Math.floor(rng() * pool.length)];
      let nearest = 999;
      for (const s of shards) nearest = Math.min(nearest, Math.abs(s.x - c.x) + Math.abs(s.y - c.y));
      const score = nearest * 3 + dist[c.y * maze.cols + c.x] * 0.15 + rng() * 4;
      if (score > pickScore) { pickScore = score; pick = c; }
    }
    shards.push(pick);
    pool.splice(pool.indexOf(pick), 1);
  }
  return { start, exit, shards, routeLength: best };
}

// Tile grid for collision and drawing: odd tiles are cell floors, even
// tiles are hedge unless a carved passage joins two cells.
export function buildTileGrid(maze) {
  const w = maze.cols * 2 + 1;
  const h = maze.rows * 2 + 1;
  const solid = new Uint8Array(w * h).fill(1);
  const carve = (x, y) => { solid[y * w + x] = 0; };
  for (const cell of maze.cells) {
    carve(cell.x * 2 + 1, cell.y * 2 + 1);
    if (!(cell.walls & 2)) carve(cell.x * 2 + 2, cell.y * 2 + 1);
    if (!(cell.walls & 4)) carve(cell.x * 2 + 1, cell.y * 2 + 2);
  }
  return { w, h, solid };
}

export function tileSolid(grid, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= grid.w || ty >= grid.h) return true;
  return grid.solid[ty * grid.w + tx] === 1;
}
