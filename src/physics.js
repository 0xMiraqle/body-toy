// Two damped springs, a weak coupler and a body that hops. No rendering in here,
// so it runs in Node too (see test/physics.test.js).

export const K = 95;        // stiffness at size 1
export const DAMPING = 3.4;
export const COUPLING = 18; // how much the two sides drag each other along
export const REACH = 62;    // hard limit on displacement, scaled by size
export const SUBSTEP = 0.002;

const TAU = Math.PI * 2;

export function stiffness({ size = 1, bounce = 1 } = {}) {
  return (K * bounce) / Math.pow(size, 1.3);
}

// Natural frequency in Hz. Size 1.00 gives 1.55, size 1.25 gives 1.34.
export function frequency(params) {
  return Math.sqrt(stiffness(params)) / TAU;
}

export class Physics {
  constructor({ size = 1, bounce = 1, wobble = 1, breathe = true, random = Math.random } = {}) {
    Object.assign(this, { size, bounce, wobble, breathe, random });
    this.sides = [0, 1].map(() => ({ x: 0, y: 0, vx: 0, vy: 0, last: 0 }));
    this.body = { y: 0, vy: 0, ay: 0 };
    this.charm = { a: 0, va: 0 };
    this.grab = null; // { i, x, y }: a side being dragged and its target
    this.jiggles = 0;
    this.idle = {
      t: 0, phase: 0, breath: 0, sway: 0, armL: [0, 0], armR: [0, 0],
      excite: 0, bpm: 68, beat: 0, gestures: [], next: 2.2, prev: null,
    };
  }

  // Advance by dt seconds, split into substeps so a slow frame stays stable.
  update(dt) {
    if (!(dt > 0)) return;
    const n = Math.max(1, Math.ceil(dt / SUBSTEP));
    for (let i = 0; i < n; i++) this.step(dt / n);
  }

  step(dt) {
    const [swayAcc, breathAcc] = this.stepIdle(dt);
    const k = stiffness(this), c = DAMPING / this.wobble, max = REACH * this.size;
    for (let i = 0; i < 2; i++) {
      const s = this.sides[i], o = this.sides[1 - i];
      let ax = -k * s.x - c * s.vx + COUPLING * (o.x - s.x) * 0.5 - swayAcc * 0.55;
      let ay = -k * s.y - c * s.vy + COUPLING * (o.y - s.y) * 0.5 - this.body.ay * 0.9 + breathAcc * 1.4;
      if (this.grab && this.grab.i === i) {
        ax += (this.grab.x - s.x) * 160 - s.vx * 6;
        ay += (this.grab.y - s.y) * 160 - s.vy * 6;
      }
      // Semi-implicit Euler: velocity first, then position. Keeps the energy honest.
      s.vx += ax * dt; s.vy += ay * dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
      const d = Math.hypot(s.x, s.y);
      if (d > max) { s.x *= max / d; s.y *= max / d; }
      if (Math.sign(s.vy) !== Math.sign(s.last) && Math.abs(s.y) > 5) this.jiggles++;
      s.last = s.vy;
    }
    const b = this.body, before = b.vy;
    b.vy += (-140 * b.y - 9 * b.vy) * dt;
    b.y += b.vy * dt;
    b.ay = (b.vy - before) / dt;

    const gx = (this.sides[0].vx + this.sides[1].vx) / 2, gy = (this.sides[0].vy + this.sides[1].vy) / 2;
    const p = this.charm, sin = Math.sin(p.a);
    p.va += (-30 * sin - 1.6 * p.va - gx * 0.02 + sin * gy * 0.004 - b.ay * 0.0006 * sin) * dt;
    p.a += p.va * dt;
  }

  // Breathing, weight shifting and small arm gestures. Returns the accelerations
  // the springs feel, so standing still is never fully still.
  stepIdle(dt) {
    const A = this.idle, on = this.breathe ? 1 : 0;
    A.t += dt;
    A.excite = Math.max(0, A.excite - dt * 0.07);
    A.bpm += (68 + 64 * A.excite - A.bpm) * Math.min(1, dt * 0.8);
    A.beat += (dt * A.bpm) / 60;
    A.phase += dt * TAU * (0.23 + 0.3 * A.excite);
    const breath = (Math.sin(A.phase) + 0.25 * Math.sin(2 * A.phase - 0.6)) * on;
    const sway = (4.2 * Math.sin(A.t * 0.82) + 2 * Math.sin(A.t * 1.9 + 1.3) + 1.2 * Math.sin(A.t * 3.1 + 0.4)) * on;

    if (on && A.t > A.next) {
      const r = this.random;
      A.gestures.push({ t0: A.t, dur: 1.4 + r() * 0.9, side: r() < 0.5 ? 0 : 1, dx: (r() * 2 - 1) * 16, dy: -6 - r() * 12 });
      A.next = A.t + 3.2 + r() * 3.5;
    }
    const g = [[0, 0], [0, 0]];
    A.gestures = A.gestures.filter((q) => {
      const p = (A.t - q.t0) / q.dur;
      if (p >= 1) return false;
      const e = Math.sin(Math.PI * p) ** 2;
      g[q.side][0] += q.dx * e; g[q.side][1] += q.dy * e;
      return true;
    });
    A.armL = [(3.5 * Math.sin(A.t * 0.9) + 2.2 * Math.sin(A.t * 2.3 + 1)) * on + g[0][0] - sway * 0.3, (2.5 * Math.sin(A.t * 0.7 + 2) + breath * 2.5) * on + g[0][1]];
    A.armR = [(3.5 * Math.sin(A.t * 0.8 + 2.4) + 2.2 * Math.sin(A.t * 2 + 0.3)) * on + g[1][0] - sway * 0.3, (2.5 * Math.sin(A.t * 0.75 + 0.7) + breath * 2.5) * on + g[1][1]];

    // Second derivatives by finite differences. The first two steps only prime them.
    const p = A.prev;
    const vb = p ? (breath - p.breath) / dt : 0, vs = p ? (sway - p.sway) / dt : 0;
    const ready = p && p.primed;
    const out = ready ? [(vs - p.vs) / dt, (vb - p.vb) / dt] : [0, 0];
    A.prev = { breath, sway, vb, vs, primed: !!p };
    A.breath = breath * (1 + 0.6 * A.excite);
    A.sway = sway;
    return out;
  }

  // Tap: push side i away from the touch point. (dx, dy) points from touch to centre.
  poke(i, dx, dy, strength = 0.7) {
    const d = Math.hypot(dx, dy) || 1, k = (420 + 380 * strength) * Math.sqrt(this.size), s = this.sides[i];
    s.vx += (dx / d) * k * 0.8;
    s.vy += (dy / d) * k - 120;
    this.sides[1 - i].vy += (dy / d) * k * 0.25;
    this.excite(0.11);
  }

  hop(power = 520) { this.body.vy -= power; this.excite(0.08); }

  // Accelerometer or a scripted shake.
  shake(ax, ay) { for (const s of this.sides) { s.vx += ax; s.vy += ay; } }

  excite(a) { this.idle.excite = Math.min(1, this.idle.excite + a); }
}
