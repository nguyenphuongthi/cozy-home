import test from 'node:test';
import assert from 'node:assert/strict';
import { Clock } from '../src/clock.js';

function fakeLighting() {
  return {
    hour: 0, rainTarget: 0, state: { dark: 0 }, on: {},
    setLamp(name, on) { this.on[name] = on; },
  };
}

test('lamps follow dusk and dawn', () => {
  const l = fakeLighting();
  const clock = new Clock(l);
  clock.update(0.1, 'living');
  assert.equal(l.on.living, undefined);
  l.state.dark = 0.9;
  clock.update(0.1, 'living');
  assert.equal(l.on.living, true);
  l.setLamp('living', false); // the wall switch wins until morning
  clock.update(0.1, 'living');
  assert.equal(l.on.living, false);
  l.state.dark = 0;
  clock.update(0.1, 'living');
  assert.equal(l.on.master, false);
  assert.equal(l.on.kitchen, true);
});

test('bathroom light follows the visitor', () => {
  const l = fakeLighting();
  const clock = new Clock(l);
  clock.update(0.1, 'wc');
  assert.equal(l.on.bath, true);
  for (let i = 0; i < 60; i++) clock.update(0.1, 'living');
  assert.equal(l.on.bath, false);
});

test('a chosen time of day is reached and kept', () => {
  const l = fakeLighting();
  const clock = new Clock(l);
  clock.setMode('night');
  for (let i = 0; i < 600; i++) clock.update(1 / 30, 'living');
  assert.ok(Math.abs(l.hour - 21.5) < 0.05, `hour is ${l.hour}`);
});
