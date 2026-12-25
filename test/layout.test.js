import test from 'node:test';
import assert from 'node:assert/strict';
import { FURNITURE, PLANTS, PLAYER_RADIUS, ROOMS, START, WALLS, colliders, roomAt, wallBoxes } from '../src/layout.js';
import { isBlocked, moveCircle } from '../src/collision.js';

const rects = colliders();
const STEP = 0.05;
const NX = Math.round(10 / STEP);
const NZ = Math.round(7 / STEP);

function flood(radius) {
  const free = (i, j) => !isBlocked(i * STEP, j * STEP, radius, rects);
  const seen = new Set();
  const queue = [[Math.round(START.x / STEP), Math.round(START.z / STEP)]];
  assert.ok(free(...queue[0]), 'start is blocked');
  seen.add(queue[0].join());
  while (queue.length) {
    const [i, j] = queue.pop();
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
      const k = `${a},${b}`;
      if (a < 0 || b < 0 || a > NX || b > NZ || seen.has(k) || !free(a, b)) continue;
      seen.add(k);
      queue.push([a, b]);
    }
  }
  return { seen, free };
}

test('rooms cover exactly 70 m2', () => {
  const area = ROOMS.reduce((s, r) => s + (r.x[1] - r.x[0]) * (r.z[1] - r.z[0]), 0);
  assert.ok(Math.abs(area - 70) < 1e-6);
});

test('80 cm wide paths reach every room', () => {
  const { seen } = flood(0.395); // 1 cm grid tolerance
  const reached = new Set([...seen].map((k) => {
    const [i, j] = k.split(',').map(Number);
    return roomAt(i * STEP, j * STEP)?.id;
  }));
  for (const r of ROOMS) assert.ok(reached.has(r.id), `cannot reach ${r.id}`);
});

test('every standable spot is reachable', () => {
  const { seen, free } = flood(PLAYER_RADIUS);
  const lost = [];
  for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) {
    if (free(i, j) && !seen.has(`${i},${j}`)) lost.push([(i * STEP).toFixed(2), (j * STEP).toFixed(2)]);
  }
  assert.deepEqual(lost, []);
});

test('furniture does not intersect walls', () => {
  const walls = WALLS.flatMap(wallBoxes);
  const hit = (a, b) => ['x', 'y', 'z'].every((k) => a[k][0] < b[k][1] - 1e-6 && a[k][1] > b[k][0] + 1e-6);
  for (const item of FURNITURE) {
    assert.ok(!walls.some((w) => hit(item, w)), `${item.name} intersects a wall`);
  }
});

test('every plant and vase rests on furniture', () => {
  for (const { at: [x, y, z], radius = 0.065 } of PLANTS) {
    const r = radius * 0.72;
    assert.ok(FURNITURE.some((f) => Math.abs(f.y[1] - y) < 1e-6
      && x - r >= f.x[0] && x + r <= f.x[1] && z - r >= f.z[0] && z + r <= f.z[1]), `floating at ${x}, ${z}`);
  }
});

test('long random walk never clips or escapes', () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let p = { x: START.x, z: START.z };
  let a = 0;
  for (let i = 0; i < 100000; i++) {
    if (i % 40 === 0) a = rnd() * Math.PI * 2;
    const d = i % 500 === 0 ? 1.5 : 0.05; // occasional frame spike
    p = moveCircle(p, Math.cos(a) * d, Math.sin(a) * d, PLAYER_RADIUS, rects);
    assert.ok(!isBlocked(p.x, p.z, PLAYER_RADIUS - 2e-3, rects), `inside an object at ${p.x}, ${p.z}`);
    assert.ok(roomAt(p.x, p.z), `outside at ${p.x}, ${p.z}`);
  }
});
