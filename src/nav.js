// Grid path finding over the floor plan, for the cat and the guided tour.
const CELL = 0.05;
const NX = 201;
const NZ = 141;

export const CAT_RADIUS = 0.14;

const gap = (x, z, rects) => {
  let best = 9;
  for (const r of rects) {
    const dx = x - Math.min(Math.max(x, r.x[0]), r.x[1]);
    const dz = z - Math.min(Math.max(z, r.z[0]), r.z[1]);
    const d = Math.hypot(dx, dz);
    if (d < best) best = d;
  }
  return best;
};

export class Nav {
  constructor(rects, radius = CAT_RADIUS) {
    this.radius = radius;
    this.base = rects;
    this.extra = new Map();
    this.clear = new Float32Array(NX * NZ);
    this.rebuild();
  }

  // Closed doors and drawn curtains block the way for a while.
  block(name, rect) {
    if (rect) this.extra.set(name, rect);
    else this.extra.delete(name);
    this.rebuild();
  }

  rebuild() {
    this.rects = [...this.base, ...this.extra.values()];
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) this.clear[j * NX + i] = gap(i * CELL, j * CELL, this.rects);
  }

  clearance(x, z) {
    return gap(x, z, this.rects);
  }

  // Interpolated clearance: cheap enough for path checks every frame.
  quick(x, z) {
    const u = Math.min(NX - 1.001, Math.max(0, x / CELL));
    const v = Math.min(NZ - 1.001, Math.max(0, z / CELL));
    const i = u | 0;
    const j = v | 0;
    const [a, b, k] = [u - i, v - j, j * NX + i];
    const c = this.clear;
    return (c[k] * (1 - a) + c[k + 1] * a) * (1 - b) + (c[k + NX] * (1 - a) + c[k + NX + 1] * a) * b;
  }

  nearest(x, z, limit = 0.5, radius = this.radius) {
    const ci = Math.round(x / CELL);
    const cj = Math.round(z / CELL);
    const span = Math.ceil(limit / CELL);
    let best = -1;
    let bestD = limit * limit + 1e-6;
    for (let j = Math.max(0, cj - span); j <= Math.min(NZ - 1, cj + span); j++) {
      for (let i = Math.max(0, ci - span); i <= Math.min(NX - 1, ci + span); i++) {
        if (this.clear[j * NX + i] < radius) continue;
        const d = (i * CELL - x) ** 2 + (j * CELL - z) ** 2;
        if (d < bestD) {
          bestD = d;
          best = j * NX + i;
        }
      }
    }
    return best;
  }

  sees(ax, az, bx, bz, radius) {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.04);
    for (let k = 0; k <= n; k++) {
      const t = n ? k / n : 0;
      if (this.quick(ax + (bx - ax) * t, az + (bz - az) * t) < radius) return false;
    }
    return true;
  }

  point(cell) {
    return { x: (cell % NX) * CELL, z: ((cell / NX) | 0) * CELL };
  }

  // Returns points from start to goal, or null when there is no way.
  path(from, to) {
    const start = this.nearest(from.x, from.z);
    const goal = this.nearest(to.x, to.z);
    if (start < 0 || goal < 0) return null;
    const cost = new Float32Array(NX * NZ).fill(Infinity);
    const prev = new Int32Array(NX * NZ).fill(-1);
    const gi = goal % NX;
    const gj = (goal / NX) | 0;
    const heap = [[0, start]];
    cost[start] = 0;
    const push = (item) => {
      let i = heap.push(item) - 1;
      while (i) {
        const p = (i - 1) >> 1;
        if (heap[p][0] <= heap[i][0]) break;
        [heap[p], heap[i]] = [heap[i], heap[p]];
        i = p;
      }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ;) {
          let c = 2 * i + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
          if (heap[i][0] <= heap[c][0]) break;
          [heap[c], heap[i]] = [heap[i], heap[c]];
          i = c;
        }
      }
      return top;
    };
    const done = new Uint8Array(NX * NZ);
    while (heap.length) {
      const [, c] = pop();
      if (c === goal) break;
      if (done[c]) continue;
      done[c] = 1;
      const i = c % NX;
      const j = (c / NX) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const a = i + di;
        const b = j + dj;
        if (a < 0 || b < 0 || a >= NX || b >= NZ) continue;
        const n = b * NX + a;
        const free = this.clear[n];
        if (free < this.radius) continue;
        const tight = Math.max(0, (this.radius + 0.16 - free) / 0.16);
        const g = cost[c] + Math.hypot(di, dj) * (1 + 3 * tight * tight);
        if (g < cost[n]) {
          cost[n] = g;
          prev[n] = c;
          push([g + Math.hypot(a - gi, b - gj), n]);
        }
      }
    }
    if (cost[goal] === Infinity) return null;
    const cells = [];
    for (let c = goal; c >= 0; c = prev[c]) cells.push(c);
    cells.reverse();
    return this.simplify(cells);
  }

  simplify(cells) {
    const at = (c) => this.point(c);
    const points = [at(cells[0])];
    for (let k = 0; k < cells.length - 1;) {
      const a = at(cells[k]);
      let next = k + 1;
      let room = this.clear[cells[k]];
      for (let m = k + 1; m < cells.length; m++) {
        room = Math.min(room, this.clear[cells[m]]);
        const b = at(cells[m]);
        if (this.sees(a.x, a.z, b.x, b.z, Math.min(this.radius + 0.08, room - 0.004))) next = m;
        else if (m - next > 12) break;
      }
      points.push(at(cells[next]));
      k = next;
    }
    // Round the corners where there is space.
    const out = [points[0]];
    for (let k = 1; k < points.length - 1; k++) {
      const [a, b, c] = [points[k - 1], points[k], points[k + 1]];
      const la = Math.hypot(a.x - b.x, a.z - b.z);
      const lc = Math.hypot(c.x - b.x, c.z - b.z);
      const cut = Math.min(0.14, la * 0.45, lc * 0.45);
      const p = { x: b.x + ((a.x - b.x) / la) * cut, z: b.z + ((a.z - b.z) / la) * cut };
      const q = { x: b.x + ((c.x - b.x) / lc) * cut, z: b.z + ((c.z - b.z) / lc) * cut };
      if (cut > 0.02 && this.sees(p.x, p.z, q.x, q.z, this.radius - 0.015)) {
        for (const t of [0, 0.25, 0.5, 0.75, 1]) {
          const u = 1 - t;
          out.push({ x: u * u * p.x + 2 * u * t * b.x + t * t * q.x, z: u * u * p.z + 2 * u * t * b.z + t * t * q.z });
        }
      } else out.push(b);
    }
    if (points.length > 1) out.push(points.at(-1));
    return out;
  }
}
