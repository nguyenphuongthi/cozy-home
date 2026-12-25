import test from 'node:test';
import assert from 'node:assert/strict';
import { FURNITURE, ROOMS, WALLS, roomAt, wallBoxes } from '../src/layout.js';
import { BODY, CatBrain, SPOTS, catColliders } from '../src/catBrain.js';
import { Nav } from '../src/nav.js';

const make = () => new Nav(catColliders(FURNITURE, WALLS.flatMap(wallBoxes)));

function generator(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

test('the cat can reach every spot and room', () => {
  const nav = make();
  const start = { x: SPOTS.rug.at[0], z: SPOTS.rug.at[1] };
  for (const [name, s] of Object.entries(SPOTS)) {
    assert.ok(nav.clearance(...s.at) >= 0.24, `${name} is too tight: ${nav.clearance(...s.at).toFixed(2)}`);
    assert.ok(nav.path(start, { x: s.at[0], z: s.at[1] }), `no path to ${name}`);
  }
  const rooms = new Set(Object.values(SPOTS).map((s) => roomAt(...s.at).id));
  for (const r of ROOMS) assert.ok(rooms.has(r.id), `never visits ${r.id}`);
});

// Exact distances, independent of the grid the cat uses.
const fits = (cat) => BODY.every(([o, r]) => cat.nav.clearance(cat.x + Math.sin(cat.heading) * o, cat.z + Math.cos(cat.heading) * o) >= r - 0.002);

function simulate(seed, minutes, context) {
  const cat = new CatBrain(make(), { random: generator(seed) });
  const seen = { rooms: new Set(), poses: new Set(), bad: [], frames: 0 };
  const dt = 1 / 30;
  for (let t = 0; t < minutes * 60; t += dt) {
    cat.update(dt, context(t, cat));
    seen.frames++;
    seen.poses.add(cat.pose);
    assert.ok(Number.isFinite(cat.x + cat.y + cat.z + cat.heading), 'position is a number');
    if (cat.y > 0.001 || cat.air) continue;
    seen.rooms.add(roomAt(cat.x, cat.z)?.id);
    if (!fits(cat)) seen.bad.push([cat.x.toFixed(2), cat.z.toFixed(2), cat.heading.toFixed(1), cat.steps[0]?.type].join(' '));
  }
  return seen;
}

const report = (bad) => [...new Set(bad.map((b) => b.split(' ').map((v) => (Number.isNaN(+v) ? v : (+v).toFixed(1))).join(' ')))].slice(0, 12).join('\n');

for (const seed of [3, 11, 42]) {
  test(`daily life stays clear of furniture (seed ${seed})`, () => {
    const s = simulate(seed, 90, (t) => ({ hour: (8 + t / 40) % 24 }));
    assert.ok(s.bad.length < s.frames * 0.0005, `${s.bad.length} clipped frames\n${report(s.bad)}`);
    assert.equal(s.rooms.size, ROOMS.length);
    for (const p of ['sit', 'sleep', 'lick', 'eat', 'loaf', 'stretch']) assert.ok(s.poses.has(p), `never does ${p}`);
  });
}

test('chasing a light dot stays clear of furniture', () => {
  const rnd = generator(5);
  let dot = null;
  const s = simulate(9, 12, (t) => {
    if (!dot || rnd() < 0.012) dot = { x: 0.2 + rnd() * 9.6, z: 0.2 + rnd() * 6.6 };
    return { hour: 15, laser: Math.floor(t / 60) % 3 === 2 ? null : dot };
  });
  assert.ok(s.poses.has('pounce'), 'never pounces');
  assert.ok(s.bad.length < s.frames * 0.002, `${s.bad.length} clipped frames of ${s.frames}\n${report(s.bad)}`);
});

test('coming to the visitor works from anywhere', () => {
  const rnd = generator(21);
  const nav = make();
  const cat = new CatBrain(nav, { random: rnd });
  let arrived = 0;
  for (let k = 0; k < 40; k++) {
    let v;
    do v = { x: rnd() * 10, z: rnd() * 7, still: true }; while (nav.clearance(v.x, v.z) < 0.3);
    cat.call();
    for (let t = 0; t < 45; t += 1 / 30) {
      cat.update(1 / 30, { hour: 10, visitor: v });
      if (cat.pose === 'rub' && !cat.wanted) {
        assert.ok(Math.hypot(cat.x - v.x, cat.z - v.z) < 0.8, 'rubs away from the visitor');
        arrived++;
        break;
      }
    }
  }
  assert.ok(arrived >= 38, `arrived ${arrived} of 40`);
});

test('a closed door blocks the way but never traps the logic', () => {
  const nav = make();
  nav.block('bedroom', { x: [3.75, 3.85], z: [2.6, 3.4] });
  assert.equal(nav.path({ x: 4.75, z: 2.3 }, { x: 2.45, z: 2.3 }), null);
  const cat = new CatBrain(nav, { random: generator(8) });
  for (let t = 0; t < 1200; t += 1 / 30) {
    cat.update(1 / 30, { hour: 23 });
    assert.notEqual(roomAt(cat.x, cat.z)?.id, 'master');
  }
});

test('a click between two frames still makes it meow', () => {
  const cat = new CatBrain(make(), { random: generator(5) });
  cat.call();
  cat.update(1 / 30, {});
  assert.ok(cat.events.includes('meow'));
});
