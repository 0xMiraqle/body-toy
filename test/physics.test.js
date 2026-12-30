import test from 'node:test';
import assert from 'node:assert/strict';
import { Physics, frequency, REACH } from '../src/physics.js';

const still = (o) => new Physics({ breathe: false, ...o });

// Pull both sides down together (the coupler cancels out) and time the swings.
function measure(size) {
  const p = still({ size, wobble: 40 }); // almost no damping
  for (const s of p.sides) s.y = 20;
  const dt = 0.001, hits = [];
  let prev = 20;
  for (let t = 0; t < 8; t += dt) {
    p.step(dt);
    const y = p.sides[0].y;
    if (prev < 0 && y >= 0) hits.push(t);
    prev = y;
  }
  return (hits.length - 1) / (hits.at(-1) - hits[0]);
}

test('bigger swings slower: 1.55 Hz at size 1.00, 1.34 Hz at 1.25', () => {
  assert.equal(frequency({ size: 1 }).toFixed(2), '1.55');
  assert.equal(frequency({ size: 1.25 }).toFixed(2), '1.34');
});

test('the simulation swings at the frequency the formula promises', () => {
  for (const size of [0.75, 1, 1.25, 1.45]) assert.ok(Math.abs(measure(size) - frequency({ size })) < 0.02, `size ${size}`);
});

test('a poke settles back to rest', () => {
  const p = still();
  p.poke(0, 1, 1);
  p.update(0.1);
  assert.ok(Math.hypot(p.sides[0].x, p.sides[0].y) > 5);
  for (let i = 0; i < 600; i++) p.update(1 / 60);
  for (const s of p.sides) assert.ok(Math.hypot(s.x, s.y) < 0.05);
});

test('poking one side drags the other along', () => {
  const p = still();
  p.poke(0, 1, 0);
  p.update(0.15);
  assert.ok(Math.abs(p.sides[1].x) > 0.5);
});

test('displacement never leaves the limit, whatever you throw at it', () => {
  const p = still({ size: 1.45, wobble: 2.2 });
  for (let i = 0; i < 300; i++) {
    p.shake(i % 2 ? 4000 : -4000, 3000);
    p.update(0.05);
    for (const s of p.sides) assert.ok(Math.hypot(s.x, s.y) <= REACH * 1.45 + 1e-6);
  }
});

test('a zero, negative or NaN frame time changes nothing', () => {
  const p = still();
  p.poke(1, 1, 1);
  const before = JSON.stringify(p.sides);
  for (const dt of [0, -1, NaN]) p.update(dt);
  assert.equal(JSON.stringify(p.sides), before);
});

test('she breathes when nobody touches her', () => {
  const p = new Physics({ random: () => 0.5 });
  let most = 0;
  for (let i = 0; i < 300; i++) { p.update(1 / 60); most = Math.max(most, Math.abs(p.sides[0].y)); }
  assert.ok(most > 0.01 && most < 10);
});
