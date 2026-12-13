import { WORLD_WIDTH, WORLD_HEIGHT, isLand } from './data';

// Boats can't cross land. This finds sea routes on a coarse grid with A*, then smooths them
// so ships sail in long straight legs and only turn to round a headland.

const CELL = 48;
const COLS = Math.ceil(WORLD_WIDTH / CELL);
const ROWS = Math.ceil(WORLD_HEIGHT / CELL);
let water: Uint8Array | null = null;
const cache = new Map<string, { x: number; y: number }[]>();

function grid() {
  if (water) return water;
  water = new Uint8Array(COLS * ROWS);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const x = c * CELL + CELL / 2, y = r * CELL + CELL / 2;
      // keep a little sea room off the beach
      const ok = [[0, 0], [22, 0], [-22, 0], [0, 22], [0, -22]].every(([dx, dy]) => !isLand(x + dx, y + dy));
      water[r * COLS + c] = ok ? 1 : 0;
    }
  }
  return water;
}

const idx = (c: number, r: number) => r * COLS + c;

function nearestWater(x: number, y: number) {
  const g = grid();
  const c0 = Math.max(0, Math.min(COLS - 1, Math.floor(x / CELL)));
  const r0 = Math.max(0, Math.min(ROWS - 1, Math.floor(y / CELL)));
  for (let rad = 0; rad < 20; rad++) {
    let best: [number, number] | null = null, bd = Infinity;
    for (let r = r0 - rad; r <= r0 + rad; r++) {
      for (let c = c0 - rad; c <= c0 + rad; c++) {
        if (c < 0 || r < 0 || c >= COLS || r >= ROWS || !g[idx(c, r)]) continue;
        const d = (c - c0) ** 2 + (r - r0) ** 2;
        if (d < bd) { bd = d; best = [c, r]; }
      }
    }
    if (best) return best;
  }
  return [c0, r0] as [number, number];
}

/** Is the straight line between two points clear of land? */
export function clearLine(ax: number, ay: number, bx: number, by: number) {
  const d = Math.hypot(bx - ax, by - ay);
  const n = Math.ceil(d / 16);
  for (let k = 1; k < n; k++) {
    const x = ax + ((bx - ax) * k) / n, y = ay + ((by - ay) * k) / n;
    if (isLand(x, y) || isLand(x + 12, y) || isLand(x - 12, y) || isLand(x, y + 12) || isLand(x, y - 12)) return false;
  }
  return true;
}

/** A list of points from a to b that stays on the water (a and b themselves may be at a pier). */
export function seaRoute(ax: number, ay: number, bx: number, by: number): { x: number; y: number }[] {
  const key = `${Math.round(ax / 10)},${Math.round(ay / 10)}>${Math.round(bx / 10)},${Math.round(by / 10)}`;
  const hit = cache.get(key);
  if (hit) return hit;
  if (clearLine(ax, ay, bx, by)) {
    const r = [{ x: ax, y: ay }, { x: bx, y: by }];
    cache.set(key, r);
    return r;
  }
  const g = grid();
  const [sc, sr] = nearestWater(ax, ay);
  const [ec, er] = nearestWater(bx, by);
  const start = idx(sc, sr), goal = idx(ec, er);
  const gScore = new Float32Array(COLS * ROWS).fill(Infinity);
  const came = new Int32Array(COLS * ROWS).fill(-1);
  const open: number[] = [start];
  const f = new Float32Array(COLS * ROWS).fill(Infinity);
  gScore[start] = 0;
  f[start] = Math.hypot(ec - sc, er - sr);
  const closed = new Uint8Array(COLS * ROWS);
  while (open.length) {
    // small grid: a linear scan for the best node is fast enough
    let bi = 0;
    for (let k = 1; k < open.length; k++) if (f[open[k]] < f[open[bi]]) bi = k;
    const cur = open[bi];
    open[bi] = open[open.length - 1];
    open.pop();
    if (cur === goal) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cc = cur % COLS, cr = Math.floor(cur / COLS);
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dc && !dr) continue;
        const nc = cc + dc, nr = cr + dr;
        if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
        const ni = idx(nc, nr);
        if (!g[ni] || closed[ni]) continue;
        if (dc && dr && (!g[idx(cc + dc, cr)] || !g[idx(cc, cr + dr)])) continue; // no cutting corners
        const t = gScore[cur] + (dc && dr ? 1.414 : 1);
        if (t < gScore[ni]) {
          gScore[ni] = t;
          came[ni] = cur;
          f[ni] = t + Math.hypot(ec - nc, er - nr);
          open.push(ni);
        }
      }
    }
  }
  const cells: { x: number; y: number }[] = [];
  let cur = goal;
  if (came[goal] === -1 && goal !== start) {
    const r = [{ x: ax, y: ay }, { x: bx, y: by }]; // no route found: give up gracefully
    cache.set(key, r);
    return r;
  }
  while (cur !== -1) {
    cells.push({ x: (cur % COLS) * CELL + CELL / 2, y: Math.floor(cur / COLS) * CELL + CELL / 2 });
    if (cur === start) break;
    cur = came[cur];
  }
  cells.reverse();
  const raw = [{ x: ax, y: ay }, ...cells, { x: bx, y: by }];
  // string-pull: skip ahead to the furthest point we can see in a straight line
  const out = [raw[0]];
  let i = 0;
  while (i < raw.length - 1) {
    let j = raw.length - 1;
    while (j > i + 1 && !clearLine(raw[i].x, raw[i].y, raw[j].x, raw[j].y)) j--;
    out.push(raw[j]);
    i = j;
  }
  cache.set(key, out);
  return out;
}

/** Point a fraction t (0..1) of the way along a route. */
export function alongRoute(route: { x: number; y: number }[], t: number) {
  const lens = route.slice(1).map((p, k) => Math.hypot(p.x - route[k].x, p.y - route[k].y));
  const total = lens.reduce((a, b) => a + b, 0) || 1;
  let d = Math.max(0, Math.min(1, t)) * total;
  for (let k = 0; k < lens.length; k++) {
    if (d <= lens[k]) {
      const u = lens[k] ? d / lens[k] : 0;
      const a = route[k], b = route[k + 1];
      return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, angle: Math.atan2(b.y - a.y, b.x - a.x) };
    }
    d -= lens[k];
  }
  const a = route[route.length - 2] ?? route[0], b = route[route.length - 1];
  return { x: b.x, y: b.y, angle: Math.atan2(b.y - a.y, b.x - a.x) };
}
