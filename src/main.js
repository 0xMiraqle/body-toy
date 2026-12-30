import { Physics, frequency } from './physics.js';
import { Renderer } from './renderer.js';
import { LOOKS, SCENES } from './presets.js';

const $ = (id) => document.getElementById(id);
const stage = $('body');
const physics = new Physics({ breathe: !matchMedia('(prefers-reduced-motion: reduce)').matches });
const toy = { physics, look: LOOKS[0], boinks: 0, paused: false, tick, LOOKS, SCENES };
window.booby = toy; // poke it from the console: booby.physics.hop(900)

try {
  toy.renderer = new Renderer({ background: $('bg'), body: stage, overlay: $('fx') });
  await Promise.all([toy.renderer.load(), toy.renderer.setScene(SCENES[0])]);
} catch (e) {
  $('hint').textContent = e.message;
  throw e;
}
const view = toy.renderer;

/* loop */
let last = performance.now();
function tick(dt) {
  physics.update(dt);
  view.draw(physics, toy.look, dt);
  $('boinks').textContent = toy.boinks.toLocaleString('en-US');
  $('jiggles').textContent = physics.jiggles.toLocaleString('en-US');
  $('hz').textContent = frequency(physics).toFixed(2);
  $('bpm').textContent = Math.round(physics.idle.bpm);
}
requestAnimationFrame(function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (dt > 0 && !toy.paused) tick(dt);
});
addEventListener('resize', () => view.resize());

/* sound */
let audio = null;
function boing(strength) {
  if (!audio) return;
  const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
  o.frequency.setValueAtTime(300 / Math.sqrt(physics.size), t);
  o.frequency.exponentialRampToValueAtTime(70, t + 0.35);
  g.gain.setValueAtTime(0.12 + strength * 0.2, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
  o.connect(g).connect(audio.destination);
  o.start(t); o.stop(t + 0.42);
}

/* input */
let down = null;
stage.addEventListener('pointerdown', (e) => {
  askMotion();
  $('hint').classList.add('off');
  const [x, y] = view.toImage(e.clientX, e.clientY), i = view.hit(x, y, physics);
  down = { x, y, i, t: performance.now() };
  if (i < 0) return;
  const s = physics.sides[i];
  down.sx = s.x; down.sy = s.y;
  physics.grab = { i, x: s.x, y: s.y };
  stage.setPointerCapture(e.pointerId);
});
stage.addEventListener('pointermove', (e) => {
  if (!physics.grab || !down) return;
  const [x, y] = view.toImage(e.clientX, e.clientY);
  physics.grab.x = down.sx + view.toUnits(x - down.x) * 0.6;
  physics.grab.y = down.sy + view.toUnits(y - down.y) * 0.6;
});
stage.addEventListener('pointerup', (e) => {
  if (!down) return;
  const [x, y] = view.toImage(e.clientX, e.clientY);
  const tap = Math.hypot(x - down.x, y - down.y) * view.scale < 12 && performance.now() - down.t < 300;
  physics.grab = null;
  if (tap && down.i >= 0) {
    const [cx, cy] = view.centre(down.i, physics);
    physics.poke(down.i, cx - x, cy - y);
    view.ripples.push({ x, y, t: 0 });
    boing(0.7);
    toy.boinks++;
  } else if (tap) hop(260);
  else if (down.i >= 0) { toy.boinks++; boing(0.5); }
  down = null;
});
stage.addEventListener('pointercancel', () => { physics.grab = null; down = null; });
function hop(power) { physics.hop(power); boing(0.6); toy.boinks++; }

addEventListener('devicemotion', (e) => {
  const a = e.accelerationIncludingGravity;
  if (a && Math.hypot(a.x, a.y) > 14) physics.shake(-a.x * 14, a.y * 10);
});
let asked = false;
function askMotion() { // iOS only hands out the accelerometer after a tap
  if (asked) return;
  asked = true;
  globalThis.DeviceMotionEvent?.requestPermission?.().catch(() => {});
}

/* controls */
function chips(id, list, pick) {
  list.forEach((item, i) => {
    const b = document.createElement('button');
    b.textContent = item.name;
    b.setAttribute('aria-pressed', String(i === 0));
    b.onclick = () => {
      for (const x of $(id).children) x.setAttribute('aria-pressed', String(x === b));
      pick(item);
    };
    $(id).append(b);
  });
}
chips('looks', LOOKS, (l) => { toy.look = l; physics.shake(0, -160); });
chips('scenes', SCENES, (s) => view.setScene(s));
for (const key of ['size', 'bounce', 'wobble']) {
  $(key).oninput = (e) => { physics[key] = +e.target.value; if (key === 'size') physics.shake(0, -160); };
}
$('hop').onclick = () => hop(520);
$('sound').onclick = (e) => {
  audio = audio ? (audio.close(), null) : new AudioContext();
  e.target.setAttribute('aria-pressed', String(!!audio));
  boing(0.4);
};
document.documentElement.dataset.ready = 'true';
